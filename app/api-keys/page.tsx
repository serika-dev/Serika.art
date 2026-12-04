'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowUpRight, BookOpen, Check, Copy, KeyRound, Loader2, Lock, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

interface ApiKey {
  _id: string;
  name: string;
  permissions: string[];
  rateLimit: number;
  usageCount: number;
  lastUsedAt?: string;
  expiresAt?: string;
  isActive: boolean;
  createdAt: string;
}

interface LimitState {
  bucket: string;
  limit: number;
  used: number;
  remaining: number;
  reset: number;
}

interface Account {
  tier: string;
  tierLabel: string;
  limit: number;
  tiers: { tier: string; label: string; limit: number }[];
  buckets: { id: string; label: string; limit: number }[];
  usage: LimitState[];
  canUpload: boolean;
  canDelete: boolean;
}

// Scopes grouped the way people think about them
const SCOPE_GROUPS: { title: string; scopes: { id: string; label: string; note?: string }[] }[] = [
  {
    title: 'Read',
    scopes: [
      { id: 'images:read', label: 'Images and posts', note: 'list, search, fetch, trending, autotag' },
      { id: 'tags:read', label: 'Tags' },
      { id: 'users:read', label: 'Users' },
      { id: 'comments:read', label: 'Comments' },
      { id: 'favorites:read', label: 'Favorites' },
      { id: 'random:read', label: 'Random images' },
    ],
  },
  {
    title: 'Write',
    scopes: [
      { id: 'votes:write', label: 'Vote on posts' },
      { id: 'favorites:write', label: 'Add and remove favorites' },
      { id: 'images:write', label: 'Add predicted tags to your posts' },
    ],
  },
  {
    title: 'Restricted',
    scopes: [
      { id: 'upload', label: 'Upload images', note: 'moderators and above' },
      { id: 'images:delete', label: 'Delete images', note: 'admins only' },
    ],
  },
];

const READ_ONLY = ['images:read', 'tags:read', 'users:read', 'random:read', 'comments:read', 'favorites:read'];
const READ_WRITE = [...READ_ONLY, 'votes:write', 'favorites:write', 'images:write'];
type Preset = 'read' | 'readwrite' | 'custom';

const EXPIRY_OPTIONS = [
  { days: 0, label: 'Never' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
  { days: 365, label: '1 year' },
];

const fmt = (n: number) => n.toLocaleString('en-US');

function timeAgo(iso?: string): string {
  if (!iso) return 'Never';
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'Just now';
  const units: [number, string][] = [
    [60, 'minute'],
    [3600, 'hour'],
    [86400, 'day'],
    [2592000, 'month'],
    [31536000, 'year'],
  ];
  let i = units.length - 1;
  while (i > 0 && s < units[i][0]) i--;
  const n = Math.floor(s / units[i][0]);
  return `${n} ${units[i][1]}${n === 1 ? '' : 's'} ago`;
}

const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

function accessLabel(perms: string[]): string {
  const set = new Set(perms);
  if (READ_WRITE.every((p) => set.has(p)) && set.size === READ_WRITE.length) return 'Read & write';
  if (READ_ONLY.every((p) => set.has(p)) && set.size === READ_ONLY.length) return 'Read only';
  if (perms.every((p) => p.endsWith(':read'))) return `Read · ${perms.length} scopes`;
  return `${perms.length} scopes`;
}

export default function ApiKeysPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [account, setAccount] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [resetIn, setResetIn] = useState(60);

  // Create dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [preset, setPreset] = useState<Preset>('read');
  const [custom, setCustom] = useState<string[]>(READ_ONLY);
  const [expiresIn, setExpiresIn] = useState(0);
  const [agreed, setAgreed] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Revoke dialog
  const [revoking, setRevoking] = useState<ApiKey | null>(null);
  const [revokeBusy, setRevokeBusy] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) router.push('/login?returnUrl=/api-keys');
  }, [user, authLoading, router]);

  const fetchKeys = useCallback(async () => {
    try {
      const res = await fetch('/api/keys', { cache: 'no-store' });
      const data = await res.json();
      if (data.success) {
        setKeys(data.keys);
        setAccount(data.account ?? null);
      } else {
        setPageError(data.error);
      }
    } catch {
      setPageError('Could not load your API keys. Try again in a moment.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) fetchKeys();
  }, [user, fetchKeys]);

  // Count down to the next minute window, then refresh the usage figures
  useEffect(() => {
    const reset = account?.usage.find((u) => u.bucket === 'all')?.reset;
    if (reset) setResetIn(reset);
  }, [account]);
  useEffect(() => {
    if (!account) return;
    const t = setInterval(() => {
      setResetIn((s) => {
        if (s <= 1) {
          if (document.visibilityState === 'visible') fetchKeys();
          return 60;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [account, fetchKeys]);

  const permissions = useMemo(
    () => (preset === 'read' ? READ_ONLY : preset === 'readwrite' ? READ_WRITE : custom),
    [preset, custom]
  );

  const openCreate = () => {
    setName('');
    setPreset('read');
    setCustom(READ_ONLY);
    setExpiresIn(0);
    setAgreed(false);
    setCreateError(null);
    setCreateOpen(true);
  };

  const createKey = async () => {
    setCreating(true);
    setCreateError(null);
    try {
      const res = await fetch('/api/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim() || 'API key',
          permissions,
          expiresIn: expiresIn || undefined,
          acceptTerms: agreed,
        }),
      });
      const data = await res.json();
      if (!data.success) {
        setCreateError(data.error || 'Could not create the key.');
        return;
      }
      setNewKey(data.key.apiKey);
      setCopied(false);
      setCreateOpen(false);
      fetchKeys();
    } catch {
      setCreateError('Could not create the key. Check your connection and try again.');
    } finally {
      setCreating(false);
    }
  };

  const revokeKey = async () => {
    if (!revoking) return;
    setRevokeBusy(true);
    try {
      const res = await fetch(`/api/keys?id=${revoking._id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setKeys((ks) => ks.filter((k) => k._id !== revoking._id));
        setRevoking(null);
      } else {
        setPageError(data.error);
        setRevoking(null);
      }
    } catch {
      setPageError('Could not revoke the key. Try again.');
      setRevoking(null);
    } finally {
      setRevokeBusy(false);
    }
  };

  const copyKey = async () => {
    if (!newKey) return;
    await navigator.clipboard.writeText(newKey).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const toggleScope = (id: string) =>
    setCustom((cur) => (cur.includes(id) ? cur.filter((p) => p !== id) : [...cur, id]));

  if (authLoading || (user && loading)) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!user) return null;

  const overall = account?.usage.find((u) => u.bucket === 'all');
  const usedPct = overall ? Math.min(100, Math.round((overall.used / overall.limit) * 100)) : 0;

  return (
    <div className="mx-auto max-w-5xl px-4 pb-20 pt-10 sm:px-6 sm:pt-14">
      {/* Header */}
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">API keys</h1>
          <p className="mt-2 max-w-xl text-muted-foreground">
            Keys let your apps and bots use the{' '}
            <Link href="/api-docs" className="text-foreground underline underline-offset-4 hover:text-primary">
              Serika.art API
            </Link>
            . Keep them secret: a key acts as your account.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="gap-1.5" asChild>
            <Link href="/api-docs">
              <BookOpen className="h-4 w-4" /> Docs
            </Link>
          </Button>
          <Button onClick={openCreate} className="gap-1.5">
            <Plus className="h-4 w-4" /> Create key
          </Button>
        </div>
      </div>

      {pageError && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="flex-1">{pageError}</span>
          <button onClick={() => setPageError(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Newly created key: shown once */}
      {newKey && (
        <div className="mb-8 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.07] p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/15">
              <Check className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Your new key is ready</p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Copy it now and store it somewhere safe. You won&apos;t be able to see it again.
              </p>
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-border/50 bg-black/30 p-1.5 pl-3">
                <code className="min-w-0 flex-1 truncate font-mono text-sm">{newKey}</code>
                <Button size="sm" variant={copied ? 'secondary' : 'default'} onClick={copyKey}>
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              </div>
              <button onClick={() => setNewKey(null)} className="mt-3 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
                I&apos;ve saved it
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Account limits */}
      {account && overall && (
        <section className="mb-12 grid gap-px overflow-hidden rounded-2xl border border-border/50 bg-border/50 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          {/* This minute */}
          <div className="bg-background p-6 sm:p-7">
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span className="font-medium">This minute</span>
              <span className="tabular-nums">resets in {resetIn}s</span>
            </div>
            <p className="mt-3 font-semibold tabular-nums tracking-tight">
              <span className="text-5xl">{fmt(overall.used)}</span>
              <span className="text-2xl text-muted-foreground"> / {fmt(overall.limit)}</span>
            </p>
            <p className="mt-1 text-sm text-muted-foreground">requests, shared by all your keys</p>
            <div className="mt-5 grid grid-cols-[repeat(30,minmax(0,1fr))] gap-[3px]" aria-hidden>
              {Array.from({ length: 30 }, (_, i) => {
                const filled = i < Math.ceil((overall.used / overall.limit) * 30);
                return (
                  <span
                    key={i}
                    className={cn(
                      'h-6 rounded-[3px]',
                      filled ? (usedPct > 85 ? 'bg-amber-400' : 'bg-violet-400') : 'bg-muted'
                    )}
                  />
                );
              })}
            </div>
          </div>

          {/* Plan */}
          <div className="bg-background p-6 sm:p-7">
            <p className="text-sm font-medium text-muted-foreground">Your plan</p>
            <p className="mt-1 text-lg font-semibold">
              {account.tierLabel} <span className="text-muted-foreground">·</span> {fmt(account.limit)} a minute
            </p>
            <ol className="relative mt-7 flex justify-between">
              <span className="absolute left-[6px] right-[6px] top-[5px] h-px bg-border" aria-hidden />
              {account.tiers.map((t, i) => {
                const currentIndex = account.tiers.findIndex((x) => x.tier === account.tier);
                const reached = i <= currentIndex;
                const current = i === currentIndex;
                return (
                  <li key={t.tier} className={cn('relative flex flex-col', i === 0 ? 'items-start' : i === account.tiers.length - 1 ? 'items-end' : 'items-center')}>
                    <span
                      className={cn(
                        'h-[11px] w-[11px] rounded-full border-2',
                        current
                          ? 'border-violet-300 bg-violet-400 ring-4 ring-violet-400/20'
                          : reached
                            ? 'border-violet-400/60 bg-violet-400/60'
                            : 'border-border bg-background'
                      )}
                    />
                    <span className={cn('mt-2.5 text-xs', current ? 'font-medium text-foreground' : 'text-muted-foreground')}>{t.label}</span>
                    <span className={cn('text-xs tabular-nums', current ? 'text-violet-300' : 'text-muted-foreground/70')}>{fmt(t.limit)}</span>
                  </li>
                );
              })}
            </ol>
            {account.tier === 'user' && (
              <a
                href="https://accounts.serika.dev/premium"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 inline-flex items-center gap-1 text-sm font-medium text-violet-300 hover:text-violet-200"
              >
                Serika+ doubles it to 120 a minute <ArrowUpRight className="h-4 w-4" />
              </a>
            )}
          </div>

          {/* Endpoint limits */}
          <div className="bg-background p-6 sm:p-7 lg:col-span-2">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
              <p className="text-sm font-medium text-muted-foreground">Endpoint limits <span className="font-normal">· per minute</span></p>
              <p className="text-xs text-muted-foreground">Expensive endpoints also have a smaller per-minute limit of their own</p>
            </div>
            <ul className="mt-5 grid gap-x-10 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              {account.buckets.map((b) => {
                const used = account.usage.find((u) => u.bucket === b.id)?.used ?? 0;
                const pct = Math.min(100, (used / b.limit) * 100);
                return (
                  <li key={b.id}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="truncate">{b.label}</span>
                      <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
                        {fmt(used)}/{fmt(b.limit)} a min
                      </span>
                    </div>
                    <div className="mt-1.5 h-[3px] overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-violet-400" style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      )}

      {/* Keys */}
      <section>
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-lg font-semibold">Your keys</h2>
          <span className="text-sm tabular-nums text-muted-foreground">
            {keys.length} of {account?.tier === 'owner' ? 50 : account?.tier === 'admin' ? 20 : 5}
          </span>
        </div>

        {keys.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-border/60 px-6 py-14 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/15">
              <KeyRound className="h-6 w-6 text-violet-300" />
            </div>
            <p className="font-semibold">No API keys yet</p>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              Create a key to start building with posts, tags and the autotagger.
            </p>
            <Button className="mt-5" onClick={openCreate}>
              <Plus className="h-4 w-4" /> Create your first key
            </Button>
          </div>
        ) : (
          <ul className="divide-y divide-border/40 overflow-hidden rounded-2xl border border-border/50">
            {keys.map((k) => {
              const expired = !!k.expiresAt && new Date(k.expiresAt) < new Date();
              const writes = k.permissions.some((p) => !p.endsWith(':read'));
              return (
                <li key={k._id} className="flex items-center gap-4 px-4 py-4 transition-colors hover:bg-card/40 sm:px-5">
                  <div
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                      writes ? 'bg-violet-500/15 text-violet-300' : 'bg-muted text-muted-foreground'
                    )}
                  >
                    <KeyRound className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <p className="truncate font-medium">{k.name}</p>
                      <span title={k.permissions.join(', ')} className="rounded-md border border-border/60 px-1.5 py-px text-[11px] text-muted-foreground">
                        {accessLabel(k.permissions)}
                      </span>
                      {expired && <span className="text-[11px] font-medium text-destructive">Expired</span>}
                    </div>
                    <p className="mt-1 flex flex-wrap gap-x-3 text-xs leading-5 text-muted-foreground">
                      <span className="whitespace-nowrap font-mono">sk_serika_••••••</span>
                      <span className="whitespace-nowrap">Last used {timeAgo(k.lastUsedAt).toLowerCase()}</span>
                      <span className="whitespace-nowrap">{fmt(k.usageCount)} requests</span>
                      <span className="whitespace-nowrap">
                        {k.expiresAt ? `${expired ? 'Expired' : 'Expires'} ${shortDate(k.expiresAt)}` : 'No expiry'}
                      </span>
                    </p>
                  </div>
                  <button
                    onClick={() => setRevoking(k)}
                    aria-label={`Revoke ${k.name}`}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-4 text-xs text-muted-foreground">
          Using the API means agreeing to the{' '}
          <Link href="/api-terms" className="underline underline-offset-4 hover:text-foreground">
            API terms
          </Link>
          . Nothing from the API may be used to train AI.
        </p>
      </section>

      {/* Create key */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Create an API key</DialogTitle>
            <DialogDescription>
              It shares your account&apos;s {account ? fmt(account.limit) : ''} requests a minute with your other keys.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="key-name">Name</Label>
              <Input
                id="key-name"
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, 100))}
                placeholder="My Discord bot"
                autoFocus
              />
            </div>

            <div className="space-y-2">
              <Label>Access</Label>
              <div role="radiogroup" className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
                {(
                  [
                    ['read', 'Read only'],
                    ['readwrite', 'Read & write'],
                    ['custom', 'Custom'],
                  ] as [Preset, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    role="radio"
                    aria-checked={preset === id}
                    onClick={() => {
                      if (id === 'custom') setCustom(permissions);
                      setPreset(id);
                    }}
                    className={cn(
                      'rounded-md px-2 py-1.5 text-sm font-medium transition-colors',
                      preset === id ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                {preset === 'read'
                  ? 'Fetch and search posts, tags, users, comments and favorites.'
                  : preset === 'readwrite'
                    ? 'Everything in read only, plus voting, favorites and adding predicted tags to your posts.'
                    : 'Pick exactly what this key can do.'}
              </p>

              {preset === 'custom' && (
                <div className="mt-2 space-y-4 rounded-xl border border-border/50 p-4">
                  {SCOPE_GROUPS.map((g) => (
                    <div key={g.title}>
                      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">{g.title}</p>
                      <div className="space-y-2">
                        {g.scopes.map((sc) => {
                          const locked =
                            (sc.id === 'upload' && !account?.canUpload) || (sc.id === 'images:delete' && !account?.canDelete);
                          return (
                            <label
                              key={sc.id}
                              className={cn('flex items-start gap-3 text-sm', locked ? 'cursor-not-allowed opacity-50' : 'cursor-pointer')}
                            >
                              <Checkbox
                                checked={custom.includes(sc.id)}
                                disabled={locked}
                                onCheckedChange={() => toggleScope(sc.id)}
                                className="mt-0.5"
                              />
                              <span className="flex-1">
                                {sc.label}
                                {sc.note && <span className="text-muted-foreground"> · {sc.note}</span>}
                              </span>
                              {locked && <Lock className="mt-0.5 h-3.5 w-3.5 text-muted-foreground" />}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label>Expires</Label>
              <div className="flex flex-wrap gap-2">
                {EXPIRY_OPTIONS.map((o) => (
                  <button
                    key={o.days}
                    onClick={() => setExpiresIn(o.days)}
                    aria-pressed={expiresIn === o.days}
                    className={cn(
                      'rounded-lg border px-3 py-1.5 text-sm transition-colors',
                      expiresIn === o.days ? 'border-primary bg-primary/10 text-foreground' : 'border-border/60 text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border/50 bg-card/40 p-4 text-sm">
              <Checkbox checked={agreed} onCheckedChange={(v) => setAgreed(v === true)} className="mt-0.5" />
              <span className="leading-relaxed">
                I agree to the{' '}
                <Link href="/api-terms" target="_blank" className="font-medium text-primary underline underline-offset-4">
                  API Terms of Use
                </Link>
                , including that <strong>nothing from the API may be used to train AI</strong>.
              </span>
            </label>

            {createError && (
              <p className="flex items-start gap-2 text-sm text-destructive">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {createError}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button onClick={createKey} disabled={!agreed || creating || permissions.length === 0}>
              {creating && <Loader2 className="h-4 w-4 animate-spin" />}
              Create key
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Revoke */}
      <Dialog open={!!revoking} onOpenChange={(o) => !o && setRevoking(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Revoke {revoking?.name}?</DialogTitle>
            <DialogDescription>
              Apps using this key stop working right away. This can&apos;t be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRevoking(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={revokeKey} disabled={revokeBusy}>
              {revokeBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              Revoke key
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
