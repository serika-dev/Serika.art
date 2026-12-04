import Link from 'next/link';
import { ChevronLeft, ChevronRight, Hash, Search, X } from 'lucide-react';
import { query } from '@/lib/db';
import { swrCached } from '@/lib/swrCache';
import { displayTag } from '@/lib/seo';
import { cn } from '@/lib/utils';
import { coverJoins, coverSeed, riskyTagIds } from '@/lib/tagCovers';
import CoverMosaic from '@/components/CoverMosaic';

// Metadata lives in layout.tsx.

interface Props {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

type TagType = 'general' | 'character' | 'copyright' | 'artist' | 'meta';
type Filter = 'all' | TagType;
type Sort = 'posts' | 'name' | 'newest';

interface TagRow {
  id: number;
  name: string;
  type: TagType;
  count: number;
  thumbs: string[] | null;
  /** Set when the covers aren't Safe (no Safe post): the most explicit rating among them. */
  nsfw_rating: string | null;
}

const PER_PAGE = 48;
const MAX_PAGE = 500; // deeper than this, search or jump by letter
const LETTERS = ['0', ...'abcdefghijklmnopqrstuvwxyz'];

// The site's tag colours (posts sidebar, upload form)
const TYPES: { id: TagType; label: string; dot: string; text: string }[] = [
  { id: 'general', label: 'General', dot: 'bg-sky-400', text: 'text-sky-300' },
  { id: 'character', label: 'Characters', dot: 'bg-emerald-400', text: 'text-emerald-300' },
  { id: 'copyright', label: 'Series', dot: 'bg-violet-400', text: 'text-violet-300' },
  { id: 'artist', label: 'Artists', dot: 'bg-rose-400', text: 'text-rose-300' },
  { id: 'meta', label: 'Meta', dot: 'bg-amber-400', text: 'text-amber-300' },
];
const TYPE_BY_ID = Object.fromEntries(TYPES.map((t) => [t.id, t])) as Record<TagType, (typeof TYPES)[number]>;
const SORTS: [Sort, string][] = [
  ['posts', 'Most posts'],
  ['name', 'A–Z'],
  ['newest', 'Newest'],
];

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || '';
const fmt = (n: number) => Number(n).toLocaleString('en-US');

/** Tag counts per type, refreshed hourly. */
async function tagStats(): Promise<Record<Filter, number>> {
  return swrCached('tags:directory:stats:v1', { freshSeconds: 3600, maxAgeSeconds: 7 * 86400 }, async () => {
    const res = await query<{ type: string; n: string }>(`SELECT type, COUNT(*) AS n FROM tags WHERE count > 0 GROUP BY type`);
    const out: Record<Filter, number> = { all: 0, general: 0, character: 0, copyright: 0, artist: 0, meta: 0 };
    for (const r of res.rows) {
      if (r.type in out) out[r.type as TagType] = Number(r.n);
      out.all += Number(r.n);
    }
    return out;
  });
}

/** One page of tags with covers (see lib/tagCovers.ts). Cached per filter for 10 minutes. */
async function tagPage(o: { type: Filter; sort: Sort; q: string; letter: string; page: number }) {
  const key = `tags:directory:v8:${coverSeed()}:${o.type}:${o.sort}:${o.letter}:${o.page}:${o.q}`;
  return swrCached(key, { freshSeconds: 600, maxAgeSeconds: 86400 }, async () => {
    const where = ['t.count > 0'];
    const values: unknown[] = [];
    if (o.type !== 'all') {
      values.push(o.type);
      where.push(`t.type = $${values.length}`);
    }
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

    const orderInner = o.sort === 'name' ? 't.name' : o.sort === 'newest' ? 't.id DESC' : 't.count DESC, t.name';
    const orderOuter = o.sort === 'name' ? 't.name' : o.sort === 'newest' ? 't.id DESC' : 't.count DESC, t.name';

    // Pick the page first, then look covers up for just those rows
    const res = await query<TagRow>(
      `WITH page AS MATERIALIZED (
         SELECT t.id, t.name, t.type, t.count FROM tags t
         WHERE ${where.join(' AND ')}
         ORDER BY ${orderInner}
         LIMIT $${limitIdx} OFFSET $${limitIdx + 1}
       )
       SELECT t.id, t.name, t.type, t.count,
              COALESCE(c.thumbs, f.thumbs) AS thumbs,
              CASE WHEN c.thumbs IS NULL THEN f.worst WHEN c.risky THEN 'sensitive' END AS nsfw_rating
       FROM page t
       ${coverJoins('t', `$${riskyIdx}`)}
       ORDER BY ${orderOuter}`,
      values
    );
    return { rows: res.rows.slice(0, PER_PAGE), hasNext: res.rows.length > PER_PAGE };
  });
}

const tagHref = (t: { name: string; type: TagType }) =>
  t.type === 'artist' ? `/artist/${encodeURIComponent(t.name)}` : `/posts?tags=${encodeURIComponent(t.name)}`;

export default async function TagsPage({ searchParams }: Props) {
  const params = await searchParams;
  const rawType = first(params.type) as Filter;
  const type: Filter = rawType === 'all' || TYPES.some((t) => t.id === rawType) ? rawType || 'all' : 'all';
  const rawSort = first(params.sort) as Sort;
  const sort: Sort = SORTS.some(([id]) => id === rawSort) ? rawSort : 'posts';
  const q = first(params.q).trim().toLowerCase().replace(/\s+/g, '_').slice(0, 80);
  const rawLetter = first(params.letter).toLowerCase();
  const letter = LETTERS.includes(rawLetter) ? rawLetter : '';
  const page = Math.min(MAX_PAGE, Math.max(1, parseInt(first(params.page) || '1', 10) || 1));

  const [stats, result] = await Promise.all([
    tagStats().catch(() => ({ all: 0, general: 0, character: 0, copyright: 0, artist: 0, meta: 0 }) as Record<Filter, number>),
    tagPage({ type, sort, q, letter, page }).catch(() => ({ rows: [] as TagRow[], hasNext: false })),
  ]);

  const href = (over: Partial<{ type: Filter; sort: Sort; q: string; letter: string; page: number }>) => {
    const next = { type, sort, q, letter, page: 1, ...over };
    const sp = new URLSearchParams();
    if (next.type !== 'all') sp.set('type', next.type);
    if (next.sort !== 'posts') sp.set('sort', next.sort);
    if (next.q) sp.set('q', next.q);
    if (next.letter) sp.set('letter', next.letter);
    if (next.page > 1) sp.set('page', String(next.page));
    const s = sp.toString();
    return `/tags${s ? `?${s}` : ''}`;
  };

  const ranked = sort === 'posts' && !q && !letter && page === 1;

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12 lg:px-8">
      {/* Header */}
      <header className="mb-8 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="mb-2 text-sm font-semibold text-violet-300">Directory</p>
          <h1 className="text-4xl font-black tracking-tight sm:text-5xl">Tags</h1>
          <p className="mt-3 max-w-xl text-muted-foreground">
            {fmt(stats.all)} tags for characters, series, artists and everything in between. Pick one to see its posts.
          </p>
        </div>
        <form action="/tags" className="relative w-full lg:w-96">
          {type !== 'all' && <input type="hidden" name="type" value={type} />}
          {sort !== 'posts' && <input type="hidden" name="sort" value={sort} />}
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            name="q"
            defaultValue={q.replace(/_/g, ' ')}
            placeholder={`Search ${fmt(stats.all)} tags…`}
            aria-label="Search tags"
            className="h-11 w-full rounded-xl border border-border/60 bg-card/60 pl-10 pr-10 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-violet-400/40"
          />
          {q && (
            <Link href={href({ q: '' })} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground hover:bg-card hover:text-foreground">
              <X className="h-4 w-4" />
            </Link>
          )}
        </form>
      </header>

      {/* Type filters + sort */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label="Tag type" className="flex flex-wrap gap-1.5">
          {[{ id: 'all' as Filter, label: 'All', dot: '' }, ...TYPES].map((t) => {
            const active = type === t.id;
            return (
              <Link
                key={t.id}
                href={href({ type: t.id })}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors',
                  active ? 'border-foreground bg-foreground text-background' : 'border-border/60 text-muted-foreground hover:border-foreground/40 hover:text-foreground'
                )}
              >
                {t.dot && <span className={cn('h-2 w-2 rounded-full', t.dot)} aria-hidden />}
                {t.label}
                <span className={cn('tabular-nums text-xs', active ? 'text-background/70' : 'text-muted-foreground/70')}>{fmt(stats[t.id])}</span>
              </Link>
            );
          })}
        </nav>
        <div className="flex items-center gap-1 text-sm" role="group" aria-label="Sort">
          <span className="mr-1 text-muted-foreground">Sort</span>
          {SORTS.map(([id, label]) => (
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
            <Hash className="h-6 w-6 text-violet-300" />
          </div>
          <h2 className="font-semibold">No tags found</h2>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">Try another spelling, or clear the filters. Tags use underscores, like long_hair.</p>
          {(type !== 'all' || q || letter) && (
            <Link href="/tags" className="mt-5 text-sm font-medium text-violet-300 hover:text-violet-200">
              Show all tags
            </Link>
          )}
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {result.rows.map((t, i) => {
            const meta = TYPE_BY_ID[t.type] ?? TYPE_BY_ID.general;
            return (
              <li key={t.id}>
                <Link
                  href={tagHref(t)}
                  // 48 cards would each prefetch a full page and queue clicks behind them
                  prefetch={false}
                  className="group block overflow-hidden rounded-2xl border border-border/40 bg-card/40 transition-all hover:-translate-y-0.5 hover:border-violet-400/40 hover:bg-card hover:shadow-xl hover:shadow-violet-500/5"
                >
                  <div className="aspect-[16/10] overflow-hidden bg-muted">
                    <CoverMosaic
                      thumbs={(t.thumbs ?? []).filter(Boolean)}
                      alt={displayTag(t.name)}
                      rating={t.nsfw_rating}
                      placeholder={<Hash className="h-8 w-8 text-violet-300/60" aria-hidden />}
                    />
                  </div>
                  <div className="px-3.5 pb-3.5 pt-3 sm:px-4">
                    <h2 className="truncate font-semibold capitalize transition-colors group-hover:text-violet-200">{displayTag(t.name)}</h2>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                      <span className={cn('inline-flex items-center gap-1.5', meta.text)}>
                        <span className={cn('h-1.5 w-1.5 rounded-full', meta.dot)} aria-hidden />
                        {meta.label.replace(/s$/, '')}
                      </span>
                      <span className="tabular-nums">{fmt(t.count)} posts</span>
                      {ranked && i < 3 && <span className="font-medium text-amber-300/90">#{i + 1}</span>}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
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
        <p className="mt-3 text-center text-sm text-muted-foreground">Looking for something further in? Search or jump to a letter.</p>
      )}

      <p className="mt-16 text-sm text-muted-foreground">
        Not sure how a tag should be used?{' '}
        <Link href="/guidelines/tagging" className="text-foreground underline-offset-4 hover:underline">
          Read the tagging guidelines
        </Link>
        .
      </p>
    </div>
  );
}
