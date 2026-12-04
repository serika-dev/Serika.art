import axios from 'axios';
import { NextRequest } from 'next/server';
import { cacheGet, cacheSet, getRedis } from '@/lib/db';
import { getUserRank } from '@/lib/staff';

// API rate limits, Danbooru style: every request counts against the account's
// overall per-minute limit, and the expensive endpoints also have a smaller
// bucket of their own. Limits belong to the account, not the key, so making
// more keys doesn't buy more requests.

export type ApiTier = 'user' | 'premium' | 'moderator' | 'admin' | 'owner';
export const API_TIERS: ApiTier[] = ['user', 'premium', 'moderator', 'admin', 'owner'];

export const TIER_LABELS: Record<ApiTier, string> = {
  user: 'Member',
  premium: 'Serika+',
  moderator: 'Moderator',
  admin: 'Admin',
  owner: 'Owner',
};

/** Requests per minute across the whole API. */
export const TIER_LIMITS: Record<ApiTier, number> = {
  user: 60,
  premium: 120,
  moderator: 180,
  admin: 1000,
  owner: 10000,
};

export type ApiBucket =
  | 'search'
  | 'similar'
  | 'batch'
  | 'random'
  | 'comments'
  | 'write'
  | 'autotag'
  | 'upload'
  | 'delete';

export const BUCKETS: Record<ApiBucket, { label: string; limits: Record<ApiTier, number> }> = {
  search: { label: 'Text search (q, /search)', limits: { user: 30, premium: 40, moderator: 60, admin: 300, owner: 3000 } },
  similar: { label: 'Similar images', limits: { user: 30, premium: 40, moderator: 60, admin: 300, owner: 3000 } },
  batch: { label: 'Bulk fetch', limits: { user: 20, premium: 30, moderator: 45, admin: 200, owner: 2000 } },
  random: { label: 'Random images', limits: { user: 60, premium: 80, moderator: 120, admin: 600, owner: 6000 } },
  comments: { label: 'Comments', limits: { user: 60, premium: 80, moderator: 120, admin: 600, owner: 6000 } },
  write: { label: 'Votes, favorites and edits', limits: { user: 30, premium: 40, moderator: 60, admin: 300, owner: 3000 } },
  autotag: { label: 'Autotagger', limits: { user: 15, premium: 20, moderator: 30, admin: 120, owner: 1200 } },
  upload: { label: 'Uploads', limits: { user: 10, premium: 15, moderator: 20, admin: 100, owner: 1000 } },
  delete: { label: 'Deletes', limits: { user: 10, premium: 15, moderator: 20, admin: 100, owner: 1000 } },
};

/** Public endpoints (no key) are limited per IP address. */
export const PUBLIC_LIMITS = {
  'public-image': 60, // random image stream: resizes a full-size image per call
  'public-read': 120, // stats, users list
} as const;
export type PublicBucket = keyof typeof PUBLIC_LIMITS;

// ── Tier lookup ───────────────────────────────────────────────────────────

const ACCOUNTS_URL = process.env.ACCOUNTS_URL || 'https://accounts.serika.dev';
const ACCOUNTS_INTERNAL_KEY = process.env.ACCOUNTS_INTERNAL_KEY || '';

async function isPremium(userId: string): Promise<boolean> {
  try {
    const res = await axios.post(
      `${ACCOUNTS_URL}/internal/get-user`,
      { id: userId },
      { headers: { 'x-service-key': ACCOUNTS_INTERNAL_KEY, 'Content-Type': 'application/json' }, timeout: 3000 }
    );
    return !!res.data?.user?.isPremium;
  } catch {
    return false;
  }
}

/** The account's API tier, cached for 10 minutes (staff rank, then Serika+). */
export async function getApiTier(userId: string): Promise<ApiTier> {
  const key = `api:tier:${userId}`;
  const cached = await cacheGet(key).catch(() => null);
  if (cached && (API_TIERS as string[]).includes(cached)) return cached as ApiTier;
  const rank = await getUserRank(userId);
  const tier: ApiTier = rank !== 'user' ? rank : (await isPremium(userId)) ? 'premium' : 'user';
  await cacheSet(key, tier, 600).catch(() => {});
  return tier;
}

// ── Counting ──────────────────────────────────────────────────────────────

export interface LimitState {
  bucket: string;
  limit: number;
  used: number;
  remaining: number;
  /** Seconds until the window resets. */
  reset: number;
}

const WINDOW_MS = 60_000;
const memory = new Map<string, { count: number; expiresAt: number }>();

/** Adds one request to a fixed one-minute window and returns the new count. */
async function hit(key: string, windowEnd: number): Promise<number> {
  const r = getRedis();
  if (r) {
    try {
      const res = await r.multi().incr(key).pexpireat(key, windowEnd + 1000).exec();
      const count = Number(res?.[0]?.[1]);
      if (Number.isFinite(count)) return count;
    } catch {
      // fall through to memory
    }
  }
  const now = Date.now();
  const entry = memory.get(key);
  if (!entry || entry.expiresAt < now) {
    if (memory.size > 20_000) memory.clear();
    memory.set(key, { count: 1, expiresAt: windowEnd });
    return 1;
  }
  entry.count++;
  return entry.count;
}

async function peek(key: string): Promise<number> {
  const r = getRedis();
  if (r) {
    try {
      return Number(await r.get(key)) || 0;
    } catch {
      // fall through
    }
  }
  const entry = memory.get(key);
  return entry && entry.expiresAt >= Date.now() ? entry.count : 0;
}

function windowNow() {
  const now = Date.now();
  const start = Math.floor(now / WINDOW_MS) * WINDOW_MS;
  return { start, end: start + WINDOW_MS, reset: Math.max(1, Math.ceil((start + WINDOW_MS - now) / 1000)) };
}

/**
 * Counts one request for the account against its overall limit and, if given,
 * the endpoint's bucket. Returns the tightest state; allowed=false when either
 * limit is used up.
 */
export async function consume(
  userId: string,
  tier: ApiTier,
  bucket?: ApiBucket
): Promise<{ allowed: boolean; state: LimitState }> {
  const w = windowNow();
  const checks: { name: string; limit: number }[] = [{ name: 'all', limit: TIER_LIMITS[tier] }];
  if (bucket) checks.push({ name: bucket, limit: BUCKETS[bucket].limits[tier] });

  const counts = await Promise.all(checks.map((c) => hit(`rl:${userId}:${c.name}:${w.start}`, w.end)));
  const states = checks.map((c, i) => ({
    bucket: c.name,
    limit: c.limit,
    used: counts[i],
    remaining: Math.max(0, c.limit - counts[i]),
    reset: w.reset,
  }));
  const over = states.find((s) => s.used > s.limit);
  // Report the bucket closest to running out
  const tightest = over ?? states.reduce((a, b) => (b.remaining < a.remaining ? b : a));
  return { allowed: !over, state: tightest };
}

/** Current usage of every bucket for an account, without counting a request. */
export async function usage(userId: string, tier: ApiTier): Promise<LimitState[]> {
  const w = windowNow();
  const names = [{ name: 'all', limit: TIER_LIMITS[tier] }, ...Object.entries(BUCKETS).map(([name, b]) => ({ name, limit: b.limits[tier] }))];
  const used = await Promise.all(names.map((n) => peek(`rl:${userId}:${n.name}:${w.start}`)));
  return names.map((n, i) => ({
    bucket: n.name,
    limit: n.limit,
    used: used[i],
    remaining: Math.max(0, n.limit - used[i]),
    reset: w.reset,
  }));
}

/** Per-IP limit for public endpoints. Returns null when allowed, else seconds to wait. */
export async function consumePublic(request: NextRequest, bucket: PublicBucket): Promise<number | null> {
  const ip =
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    request.headers.get('x-real-ip') ||
    'unknown';
  const w = windowNow();
  const count = await hit(`rl:ip:${ip}:${bucket}:${w.start}`, w.end);
  return count > PUBLIC_LIMITS[bucket] ? w.reset : null;
}
