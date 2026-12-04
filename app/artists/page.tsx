import type { Metadata } from 'next';
import Link from 'next/link';
import { BadgeCheck, ChevronLeft, ChevronRight, Palette, Search, UserCheck, X } from 'lucide-react';
import { query } from '@/lib/db';
import { swrCached } from '@/lib/swrCache';
import { displayTag } from '@/lib/seo';
import { cn } from '@/lib/utils';
import { SHOWCASE_MAX_SUGGESTIVE, SUGGESTIVE_THRESHOLD } from '@/lib/ratingRules';

export const metadata: Metadata = {
  title: 'Artists – Browse Every Artist on Serika Booru',
  description:
    'Browse every artist on Serika.art: search by name, filter claimed and verified artist profiles, and jump straight to their artwork.',
  alternates: { canonical: 'https://serika.art/artists' },
};

interface Props {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

type Status = 'all' | 'claimed' | 'verified' | 'unclaimed';
type Sort = 'posts' | 'name';

interface ArtistRow {
  name: string;
  count: number;
  verified: boolean | null;
  claimed_by_username: string | null;
  avatar_url: string | null;
  bio: string | null;
  thumbs: string[] | null;
  /** True when the covers had to come from Sensitive posts (no Safe ones). */
  sensitive: boolean;
}

const PER_PAGE = 48;
const RECENT = 24; // newest Safe posts per artist considered for covers

// Tags that make a Safe post a poor cover (still Safe, but suggestive). Covers
// prefer posts with none of them; it's a preference, never a hard filter.
const RISKY_TAGS = [
  'large_breasts', 'huge_breasts', 'cleavage', 'nipples', 'covered_nipples', 'swimsuit', 'bikini',
  'one-piece_swimsuit', 'underwear', 'panties', 'pantyshot', 'bra', 'lingerie', 'thong', 'ass', 'ass_focus',
  'breast_focus', 'nude', 'completely_nude', 'bottomless', 'topless', 'spread_legs', 'playboy_bunny', 'leotard',
  'highleg', 'sideboob', 'underboob', 'groin', 'cameltoe', 'garter_straps', 'fishnets', 'skirt_lift', 'bondage',
  'partially_visible_vulva', 'sexually_suggestive', 'crotch', 'see-through',
];

async function riskyTagIds(): Promise<number[]> {
  return swrCached('artists:risky-tag-ids:v1', { freshSeconds: 86400, maxAgeSeconds: 7 * 86400 }, async () => {
    const res = await query<{ id: number }>(`SELECT id FROM tags WHERE name = ANY($1)`, [RISKY_TAGS]);
    return res.rows.map((r) => r.id);
  });
}
const MAX_PAGE = 500; // deeper than this, search or jump by letter
const LETTERS = ['0', ...'abcdefghijklmnopqrstuvwxyz'];
const STATUSES: { id: Status; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'claimed', label: 'Claimed' },
  { id: 'verified', label: 'Verified' },
  { id: 'unclaimed', label: 'Unclaimed' },
];

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || '';

/** Wiki bios use DText ("h4. Title", [[links]], "text":url); show them as plain text. */
const plainBio = (bio: string) =>
  bio
    .replace(/\bh[1-6]\.\s*/g, '')
    .replace(/(^|\s)#{1,6}\s+/g, '$1')
    .replace(/\[\[([^\]|]+)\|?([^\]]*)\]\]/g, (_, a, b) => (b || a).replace(/_/g, ' '))
    .replace(/"([^"]+)":\S+/g, '$1')
    .replace(/\[\/?(?:b|i|u|s|spoiler|quote|code|expand)[^\]]*\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
const fmt = (n: number) => Number(n).toLocaleString('en-US');

/** Directory totals, refreshed every hour (counting 330k artist tags takes ~0.5 s). */
async function directoryStats() {
  return swrCached('artists:directory:stats:v1', { freshSeconds: 3600, maxAgeSeconds: 7 * 86400 }, async () => {
    const [tags, profiles] = await Promise.all([
      query<{ n: string }>(`SELECT COUNT(*) AS n FROM tags WHERE type = 'artist' AND count > 0`),
      query<{ claimed: string; verified: string }>(
        `SELECT COUNT(*) FILTER (WHERE a.claimed_by_user_id IS NOT NULL) AS claimed,
                COUNT(*) FILTER (WHERE a.verified) AS verified
         FROM artists a JOIN tags t ON t.id = a.tag_id WHERE t.count > 0`
      ),
    ]);
    const all = Number(tags.rows[0]?.n) || 0;
    const claimed = Number(profiles.rows[0]?.claimed) || 0;
    return { all, claimed, verified: Number(profiles.rows[0]?.verified) || 0, unclaimed: Math.max(0, all - claimed) };
  });
}

/**
 * One page of artists with up to three covers each, from their Safe posts
 * (preferring ones the suggestive check found plainly fine); only artists with
 * no usable Safe post fall back to Sensitive ones (shown blurred).
 * Questionable and Explicit posts are never covers.
 * Cached per filter for 10 minutes.
 */
async function artistPage(o: { status: Status; sort: Sort; q: string; letter: string; page: number }) {
  const key = `artists:directory:v4:${o.status}:${o.sort}:${o.letter}:${o.page}:${o.q}`;
  return swrCached(key, { freshSeconds: 600, maxAgeSeconds: 86400 }, async () => {
    const where = [`t.type = 'artist'`, `t.count > 0`];
    const values: unknown[] = [];
    if (o.status === 'claimed') where.push('a.claimed_by_user_id IS NOT NULL');
    if (o.status === 'verified') where.push('a.verified = TRUE');
    if (o.status === 'unclaimed') where.push('a.claimed_by_user_id IS NULL');
    if (o.q) {
      values.push(`%${o.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
      where.push(`t.name LIKE $${values.length} ESCAPE '\\'`);
    }
    if (o.letter === '0') where.push(`t.name !~ '^[a-z]'`);
    else if (o.letter) {
      values.push(o.letter, String.fromCharCode(o.letter.charCodeAt(0) + 1));
      where.push(`t.name >= $${values.length - 1} AND t.name < $${values.length}`);
    }
    values.push(PER_PAGE + 1, (o.page - 1) * PER_PAGE);
    const limitIdx = values.length - 1;
    values.push(await riskyTagIds().catch(() => [] as number[]));
    const riskyIdx = values.length;

    // Pick the page first, then look covers up for just those rows (with the
    // lookups in the same query, every skipped row of a deep page paid for them)
    const order = o.sort === 'name' ? 'name' : 'count DESC, name';
    const res = await query<ArtistRow>(
      `WITH page AS MATERIALIZED (
         SELECT t.id, t.name, t.count, a.verified, a.claimed_by_username, a.avatar_url, a.bio
         FROM tags t
         LEFT JOIN artists a ON a.tag_id = t.id
         WHERE ${where.join(' AND ')}
         ORDER BY ${o.sort === 'name' ? 't.name' : 't.count DESC, t.name'}
         LIMIT $${limitIdx} OFFSET $${limitIdx + 1}
       )
       SELECT t.name, t.count, t.verified, t.claimed_by_username, t.avatar_url, t.bio,
              COALESCE(c.thumbs, f.thumbs) AS thumbs,
              (c.thumbs IS NULL AND f.thumbs IS NOT NULL) AS sensitive
       FROM page t
       LEFT JOIN LATERAL (
         -- Among the newest ${RECENT} Safe posts: ones without suggestive tags first;
         -- within those, ones the suggestive check scored as plainly fine, then
         -- unchecked ones, then borderline ones
         SELECT array_agg(x.thumbnail_url) AS thumbs FROM (
           SELECT z.thumbnail_url FROM (
             SELECT i.thumbnail_url, it.image_id, (i.metadata->>'suggestive')::float8 AS suggestive,
                    EXISTS (SELECT 1 FROM image_tags r WHERE r.image_id = it.image_id AND r.tag_id = ANY($${riskyIdx}::int[])) AS risky
             FROM image_tags it
             JOIN images i ON i.id = it.image_id
             WHERE it.tag_id = t.id AND i.deleted = FALSE AND i.unlisted = FALSE AND i.rating = 'safe'
             ORDER BY it.image_id DESC
             LIMIT ${RECENT}
           ) z
           WHERE z.suggestive IS NULL OR z.suggestive < ${SUGGESTIVE_THRESHOLD}
           ORDER BY z.risky, CASE WHEN z.suggestive < ${SHOWCASE_MAX_SUGGESTIVE} THEN 0 WHEN z.suggestive IS NULL THEN 1 ELSE 2 END, z.image_id DESC
           LIMIT 3
         ) x
       ) c ON TRUE
       -- Fallback, only looked at when the artist has no Safe post
       LEFT JOIN LATERAL (
         SELECT array_agg(y.thumbnail_url) AS thumbs FROM (
           SELECT i.thumbnail_url FROM image_tags it
           JOIN images i ON i.id = it.image_id
           WHERE c.thumbs IS NULL
             AND it.tag_id = t.id AND i.deleted = FALSE AND i.unlisted = FALSE AND i.rating = 'sensitive'
           ORDER BY it.image_id DESC
           LIMIT 3
         ) y
       ) f ON TRUE
       ORDER BY ${order}`,
      values
    );
    return { rows: res.rows.slice(0, PER_PAGE), hasNext: res.rows.length > PER_PAGE };
  });
}

function Covers({ thumbs, name, sensitive }: { thumbs: string[]; name: string; sensitive: boolean }) {
  if (thumbs.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-violet-500/25 via-fuchsia-500/10 to-transparent">
        <Palette className="h-8 w-8 text-violet-300/60" aria-hidden />
      </div>
    );
  }
  const [a, b, c] = thumbs;
  /* eslint-disable @next/next/no-img-element */
  return (
    <div className="relative h-full w-full">
    <div className={cn('grid h-full w-full gap-0.5', thumbs.length >= 2 ? 'grid-cols-[2fr_1fr]' : 'grid-cols-1', sensitive && 'scale-110 blur-xl')}>
      <img src={a} alt={`Art by ${name}`} loading="lazy" decoding="async" className="h-full w-full object-cover text-transparent transition-transform duration-500 group-hover:scale-105" />
      {b && (
        <div className={cn('grid gap-0.5', c ? 'grid-rows-2' : 'grid-rows-1')}>
          <img src={b} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover text-transparent" />
          {c && <img src={c} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover text-transparent" />}
        </div>
      )}
    </div>
    {sensitive && (
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white/90 backdrop-blur-sm">Sensitive</span>
      </span>
    )}
    </div>
  );
  /* eslint-enable @next/next/no-img-element */
}

export default async function ArtistsPage({ searchParams }: Props) {
  const params = await searchParams;
  const rawStatus = first(params.status) as Status;
  const status: Status = STATUSES.some((s) => s.id === rawStatus) ? rawStatus : 'all';
  const sort: Sort = first(params.sort) === 'name' ? 'name' : 'posts';
  const q = first(params.q).trim().toLowerCase().replace(/\s+/g, '_').slice(0, 80);
  const rawLetter = first(params.letter).toLowerCase();
  const letter = LETTERS.includes(rawLetter) ? rawLetter : '';
  const page = Math.min(MAX_PAGE, Math.max(1, parseInt(first(params.page) || '1', 10) || 1));

  const [stats, result] = await Promise.all([
    directoryStats().catch(() => ({ all: 0, claimed: 0, verified: 0, unclaimed: 0 })),
    artistPage({ status, sort, q, letter, page }).catch(() => ({ rows: [] as ArtistRow[], hasNext: false })),
  ]);

  const href = (over: Partial<{ status: Status; sort: Sort; q: string; letter: string; page: number }>) => {
    const next = { status, sort, q, letter, page: 1, ...over };
    const sp = new URLSearchParams();
    if (next.status !== 'all') sp.set('status', next.status);
    if (next.sort !== 'posts') sp.set('sort', next.sort);
    if (next.q) sp.set('q', next.q);
    if (next.letter) sp.set('letter', next.letter);
    if (next.page > 1) sp.set('page', String(next.page));
    const s = sp.toString();
    return `/artists${s ? `?${s}` : ''}`;
  };

  const counts: Record<Status, number> = stats;
  const filtered = status !== 'all' || q || letter;

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12 lg:px-8">
      {/* Header */}
      <header className="mb-8 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="mb-2 text-sm font-semibold text-violet-300">Directory</p>
          <h1 className="text-4xl font-black tracking-tight sm:text-5xl">Artists</h1>
          <p className="mt-3 max-w-xl text-muted-foreground">
            {fmt(stats.all)} artists, from household names to someone&apos;s first upload. Search, filter, or jump to a letter.
          </p>
        </div>
        <form action="/artists" className="relative w-full lg:w-96">
          {status !== 'all' && <input type="hidden" name="status" value={status} />}
          {sort !== 'posts' && <input type="hidden" name="sort" value={sort} />}
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            name="q"
            defaultValue={q.replace(/_/g, ' ')}
            placeholder={`Search ${fmt(stats.all)} artists…`}
            aria-label="Search artists"
            className="h-11 w-full rounded-xl border border-border/60 bg-card/60 pl-10 pr-10 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-violet-400/40"
          />
          {q && (
            <Link href={href({ q: '' })} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground hover:bg-card hover:text-foreground">
              <X className="h-4 w-4" />
            </Link>
          )}
        </form>
      </header>

      {/* Filters */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label="Filter artists" className="flex flex-wrap gap-1.5">
          {STATUSES.map((s) => {
            const active = status === s.id;
            return (
              <Link
                key={s.id}
                href={href({ status: s.id })}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors',
                  active ? 'border-foreground bg-foreground text-background' : 'border-border/60 text-muted-foreground hover:border-foreground/40 hover:text-foreground'
                )}
              >
                {s.id === 'verified' && <BadgeCheck className={cn('h-3.5 w-3.5', active ? '' : 'text-sky-400')} aria-hidden />}
                {s.id === 'claimed' && <UserCheck className={cn('h-3.5 w-3.5', active ? '' : 'text-violet-300')} aria-hidden />}
                {s.label}
                <span className={cn('tabular-nums text-xs', active ? 'text-background/70' : 'text-muted-foreground/70')}>{fmt(counts[s.id])}</span>
              </Link>
            );
          })}
        </nav>
        <div className="flex items-center gap-1 text-sm" role="group" aria-label="Sort">
          <span className="mr-1 text-muted-foreground">Sort</span>
          {(
            [
              ['posts', 'Most posts'],
              ['name', 'A–Z'],
            ] as [Sort, string][]
          ).map(([id, label]) => (
            <Link
              key={id}
              href={href({ sort: id })}
              aria-current={sort === id ? 'true' : undefined}
              className={cn('rounded-lg px-2.5 py-1 font-medium transition-colors', sort === id ? 'bg-card text-foreground' : 'text-muted-foreground hover:text-foreground')}
            >
              {label}
            </Link>
          ))}
        </div>
      </div>

      {/* A–Z */}
      <nav aria-label="Jump to letter" className="mb-8 flex gap-1 overflow-x-auto pb-1">
        <Link
          href={href({ letter: '' })}
          className={cn('shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors', !letter ? 'bg-card text-foreground' : 'text-muted-foreground hover:text-foreground')}
        >
          Any
        </Link>
        {LETTERS.map((l) => (
          <Link
            key={l}
            href={href({ letter: l })}
            className={cn(
              'w-7 shrink-0 rounded-md py-1 text-center font-mono text-xs font-semibold uppercase transition-colors',
              letter === l ? 'bg-violet-500 text-white' : 'text-muted-foreground hover:bg-card hover:text-foreground'
            )}
          >
            {l === '0' ? '#' : l}
          </Link>
        ))}
      </nav>

      {/* Grid */}
      {result.rows.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-border/60 px-6 py-16 text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/15">
            {status === 'claimed' || status === 'verified' ? <UserCheck className="h-6 w-6 text-violet-300" /> : <Palette className="h-6 w-6 text-violet-300" />}
          </div>
          <h2 className="font-semibold">
            {status === 'claimed' || status === 'verified' ? `No ${status} artists${q || letter ? ' match' : ' yet'}` : 'No artists found'}
          </h2>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            {status === 'claimed' || status === 'verified'
              ? 'Artists can claim their page from their profile here to add links, a bio and a verified badge.'
              : 'Try another spelling, or clear the filters.'}
          </p>
          {filtered && (
            <Link href="/artists" className="mt-5 text-sm font-medium text-violet-300 hover:text-violet-200">
              Show all artists
            </Link>
          )}
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {result.rows.map((a, i) => (
            <li key={a.name}>
              <Link
                href={`/artist/${encodeURIComponent(a.name)}`}
                className="group block overflow-hidden rounded-2xl border border-border/40 bg-card/40 transition-all hover:-translate-y-0.5 hover:border-violet-400/40 hover:bg-card hover:shadow-xl hover:shadow-violet-500/5"
              >
                <div className="aspect-[16/10] overflow-hidden bg-muted">
                  <Covers thumbs={(a.thumbs ?? []).filter(Boolean)} name={displayTag(a.name)} sensitive={!!a.sensitive} />
                </div>
                <div className="relative px-3.5 pb-3.5 pt-3 sm:px-4">
                  {a.avatar_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={a.avatar_url}
                      alt=""
                      loading="lazy"
                      className="absolute -top-6 left-3.5 h-11 w-11 rounded-full border-2 border-background object-cover sm:left-4"
                    />
                  )}
                  <div className={cn(a.avatar_url && 'pt-5')}>
                    <h2 className="flex items-center gap-1.5 font-semibold">
                      <span className="truncate capitalize transition-colors group-hover:text-violet-200">{displayTag(a.name)}</span>
                      {a.verified && <BadgeCheck className="h-4 w-4 shrink-0 text-sky-400" aria-label="Verified" />}
                    </h2>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                      <span className="tabular-nums">{fmt(a.count)} posts</span>
                      {sort === 'posts' && !q && !letter && status === 'all' && page === 1 && i < 3 && (
                        <span className="font-medium text-amber-300/90">#{i + 1}</span>
                      )}
                      {a.claimed_by_username && <span className="truncate">@{a.claimed_by_username}</span>}
                    </p>
                    {a.bio && plainBio(a.bio) && <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{plainBio(a.bio)}</p>}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {/* Paging */}
      {(page > 1 || result.hasNext) && (
        <nav className="mt-10 flex items-center justify-center gap-2" aria-label="Pagination">
          <Link
            href={href({ page: page - 1 })}
            aria-disabled={page <= 1}
            className={cn('inline-flex h-10 items-center gap-1 rounded-xl border border-border/50 px-4 text-sm font-medium hover:bg-card', page <= 1 && 'pointer-events-none opacity-40')}
          >
            <ChevronLeft className="h-4 w-4" /> Previous
          </Link>
          <span className="px-3 text-sm tabular-nums text-muted-foreground">Page {page}</span>
          <Link
            href={href({ page: page + 1 })}
            aria-disabled={!result.hasNext || page >= MAX_PAGE}
            className={cn(
              'inline-flex h-10 items-center gap-1 rounded-xl border border-border/50 px-4 text-sm font-medium hover:bg-card',
              (!result.hasNext || page >= MAX_PAGE) && 'pointer-events-none opacity-40'
            )}
          >
            Next <ChevronRight className="h-4 w-4" />
          </Link>
        </nav>
      )}
      {page >= MAX_PAGE && result.hasNext && (
        <p className="mt-3 text-center text-sm text-muted-foreground">Looking for someone further in? Search or jump to a letter.</p>
      )}

      {/* Claim CTA */}
      <section className="mt-16 flex flex-col items-start gap-4 rounded-2xl border border-border/40 bg-gradient-to-br from-violet-500/10 via-transparent to-transparent p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div>
          <h2 className="text-lg font-semibold">Is one of these you?</h2>
          <p className="mt-1 max-w-lg text-sm text-muted-foreground">
            Open your artist page and claim it to add a bio, your links and commission info, and get a verified badge.
          </p>
        </div>
        <Link href={href({ status: 'unclaimed', q: '', letter: '' })} className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-foreground px-4 py-2.5 text-sm font-semibold text-background hover:opacity-90">
          Find your page <ChevronRight className="h-4 w-4" />
        </Link>
      </section>
    </div>
  );
}
