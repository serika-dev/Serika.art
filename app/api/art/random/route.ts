import { NextResponse } from 'next/server';
import { cacheGet, query } from '@/lib/db';
import { randomRows } from '@/lib/imageSearch';
import { swrCached } from '@/lib/swrCache';
import { NO_STORE_HEADERS } from '@/lib/cacheHeaders';
import { parseExclude, pickArt } from '@/lib/randomArt';
import { isAutotaggerConfigured, type RatingScores } from '@/lib/autotagger';
import { checkPostRating } from '@/lib/autotagApply';
import { isShowcaseSafe } from '@/lib/ratingCheck';

// GET /api/art/random – a random safe, hand-made, high-res post with a known
// artist, for the artwork pane on the login/contact/DMCA pages.
//
// Picked from a pool of POOL_SIZE posts that rotates every few hours rather than
// from all 3M posts: the resized versions of a pooled image are generated once
// and then served from Cloudflare's cache, instead of every visit resizing a
// brand-new multi-MB original. New pools are pre-warmed at the common widths.
//
// Only posts the tagger is sure are plainly safe (lib/ratingCheck.ts): "safe"
// alone isn't enough, since uploaders often rate suggestive art safe. Candidates
// the tagger hasn't seen yet are checked while the pool is built.
//
// No repeats: the last RECENT_SIZE posts this server handed out are skipped, and
// callers can pass ?exclude=1,2,3 (post ids the viewer saw lately) on top.

interface Art {
  post_id: number;
  url: string;
  thumbnail_url: string;
  width: number;
  height: number;
  artist: string;
}

const POOL_SIZE = 96;
const MIN_POOL = 24;
const RECENT_SIZE = 32;
const MAX_CHECKS = 400; // tagger calls per pool build (each ~1–5 s; runs in the background)
const POOL_KEY = 'art:pool:v4';
const OLD_POOL_KEY = 'art:pool:v3'; // served while the first v4 pool (with CLIP's suggestive check) is built
const SITE_URL = 'https://serika.art';
// Widths the browser picks for the art pane (next.config deviceSizes ≥ 1080)
const WARM_WIDTHS = [1080, 1200, 1536, 1920];

async function buildPool(): Promise<Art[]> {
  // 1. Candidates from a page sample, filtered on image columns only (cheap)
  const candidates = await randomRows<{ id: number; sequential_id: number; url: string; thumbnail_url: string; width: number; height: number; rating_scores: RatingScores | null; suggestive: number | null }>({
    select: `i.id, i.sequential_id, i.url, i.thumbnail_url, i.width, i.height, i.metadata->'ratingScores' AS rating_scores,
      (i.metadata->>'suggestive')::float8 AS suggestive`,
    where: `i.deleted = FALSE AND i.unlisted = FALSE AND i.rating = 'safe' AND i.is_ai_generated = FALSE
      AND i.width >= 1200 AND i.height > 0
      AND (i.width::float / i.height::float) BETWEEN 0.9 AND 2.2`,
    params: [],
    limit: POOL_SIZE * 6,
    fullScanFallback: false,
  });
  if (candidates.length === 0) return [];

  // 2. Their artist tags by image id (index lookups only); keep posts with one
  const artists = await query<{ image_id: number; name: string }>(
    `SELECT DISTINCT ON (it.image_id) it.image_id, t.name
     FROM image_tags it JOIN tags t ON t.id = it.tag_id
     WHERE it.image_id = ANY($1::int[]) AND t.type = 'artist'
     ORDER BY it.image_id, t.count DESC`,
    [candidates.map((c) => c.id)]
  );
  const artistOf = new Map(artists.rows.map((r) => [r.image_id, r.name]));

  // Separate samples can return the same post twice
  const unique = Array.from(new Map(candidates.map((c) => [c.id, c])).values());

  // 3. Keep the ones the tagger is sure are plainly safe, checking new ones now
  const tagger = isAutotaggerConfigured();
  const safe: typeof unique = [];
  let checks = 0;
  for (const c of unique) {
    if (safe.length >= POOL_SIZE) break;
    if (!artistOf.has(c.id)) continue;
    let scores = c.rating_scores;
    let suggestive = c.suggestive;
    if ((!scores || suggestive === null) && tagger && checks < MAX_CHECKS) {
      checks++;
      try {
        ({ ratingScores: scores, suggestive } = await checkPostRating({ id: c.id, url: c.url, thumbnailUrl: c.thumbnail_url }));
      } catch {
        continue;
      }
    }
    // Without a tagger at all, fall back to the rating alone
    if (isShowcaseSafe(scores, suggestive) || (!tagger && !scores)) safe.push(c);
  }

  // Too few (e.g. the tagger is mid-deploy without its CLIP model): don't cache
  // this, keep serving the previous pool
  if (tagger && safe.length < MIN_POOL) throw new Error(`Only ${safe.length} showcase-safe posts found`);

  const pool = safe
    .map((c) => ({
      post_id: c.sequential_id,
      url: c.url,
      thumbnail_url: c.thumbnail_url,
      width: c.width,
      height: c.height,
      artist: artistOf.get(c.id)!.replace(/_/g, ' '),
    }));
  warm(pool).catch(() => {});
  return pool;
}

// Request each pooled image through the public optimizer URL once, so the
// origin and Cloudflare already hold the resized WebP when visitors arrive.
async function warm(pool: Art[]) {
  for (const art of pool) {
    for (const w of WARM_WIDTHS) {
      await fetch(`${SITE_URL}/_next/image?url=${encodeURIComponent(art.url)}&w=${w}&q=75`, {
        headers: { Accept: 'image/avif,image/webp,image/*,*/*;q=0.8' },
        signal: AbortSignal.timeout(30000),
      })
        .then((r) => r.arrayBuffer())
        .catch(() => {});
    }
  }
}

// The first build after a change checks a few hundred posts with the tagger
// (minutes): until it is done, serve the previous pool instead of waiting.
async function currentPool(): Promise<Art[]> {
  const pool = () => swrCached(POOL_KEY, { freshSeconds: 6 * 3600, maxAgeSeconds: 2 * 86400 }, buildPool);
  if (await cacheGet(POOL_KEY)) return pool();
  const building = pool(); // shared by every request while it runs
  building.catch(() => {});
  const old = await cacheGet(OLD_POOL_KEY);
  try {
    const value = old ? (JSON.parse(old).value as Art[]) : [];
    return value.length ? value : await building;
  } catch {
    return building;
  }
}

// Post ids served lately by this instance, newest last
const recent: number[] = [];

export async function GET(request: Request) {
  try {
    const pool = await currentPool();
    const art = pickArt(pool, parseExclude(new URL(request.url).searchParams.get('exclude')), recent);
    if (art) {
      recent.push(art.post_id);
      if (recent.length > Math.min(RECENT_SIZE, Math.floor(pool.length / 2))) recent.shift();
    }
    if (!art) return NextResponse.json({ success: false }, { status: 404, headers: NO_STORE_HEADERS });
    return NextResponse.json({ success: true, ...art }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    console.error('Random art error:', error);
    return NextResponse.json({ success: false }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
