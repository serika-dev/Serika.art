import type { Metadata } from 'next';
import Link from 'next/link';
import { Lock, Globe, KeyRound, Gauge, AlertTriangle, ShieldCheck, Zap, BookOpen, Ban } from 'lucide-react';
import { endpoints, type Endpoint, type Param } from './endpoints';
import DocsNav, { type NavGroup } from '@/components/docs/DocsNav';
import { CodePanel } from '@/components/docs/CodePanel';
import { codeExamples } from '@/components/docs/examples';
import { cn } from '@/lib/utils';
import { API_TIERS, TIER_LABELS, TIER_LIMITS, BUCKETS } from '@/lib/apiRateLimits';

export const metadata: Metadata = {
  title: 'API Reference',
  description: 'Serika.art REST API: images, tags, users, random images, uploads and the autotagger.',
  alternates: { canonical: 'https://serika.art/api-docs' },
};

const GROUPS: { title: string; ids: string[] }[] = [
  { title: 'Posts', ids: ['get-post', 'post-comments', 'favorite-post', 'vote-post'] },
  { title: 'Images', ids: ['list-images', 'get-image', 'batch-images', 'similar-images', 'delete-image'] },
  { title: 'Discover', ids: ['search', 'trending', 'list-comments'] },
  { title: 'Upload & tagging', ids: ['upload', 'autotag', 'image-autotag'] },
  { title: 'Tags', ids: ['list-tags', 'get-tag', 'tag-autocomplete', 'related-tags'] },
  { title: 'Artists', ids: ['list-artists', 'get-artist'] },
  { title: 'Users', ids: ['list-users', 'get-user', 'user-uploads'] },
  { title: 'Account', ids: ['me', 'me-favorites', 'rate-limit-status'] },
  { title: 'Random', ids: ['random', 'random-image'] },
  { title: 'Platform', ids: ['stats', 'api-index'] },
];

const GUIDE: { id: string; label: string }[] = [
  { id: 'introduction', label: 'Introduction' },
  { id: 'endpoints', label: 'All endpoints' },
  { id: 'authentication', label: 'Authentication' },
  { id: 'rate-limits', label: 'Rate limits' },
  { id: 'permissions', label: 'Permissions' },
  { id: 'errors', label: 'Errors' },
  { id: 'terms', label: 'Terms of use' },
];

const methodStyle: Record<string, string> = {
  GET: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30',
  POST: 'bg-sky-500/15 text-sky-300 ring-sky-500/30',
  PUT: 'bg-amber-500/15 text-amber-300 ring-amber-500/30',
  PATCH: 'bg-amber-500/15 text-amber-300 ring-amber-500/30',
  DELETE: 'bg-rose-500/15 text-rose-300 ring-rose-500/30',
};

const QUICKSTART_CURL = `curl -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  "https://serika.art/api/v1/images?tags=landscape&limit=5"`;

const QUICKSTART_RESPONSE = `{
  "success": true,
  "data": [
    { "post_id": 3086270, "url": "https://cdn.serika.art/uploads/….jpg", "rating": "safe", … }
  ],
  "meta": { "pagination": { "page": 1, "limit": 5, "has_next": true, "next_cursor": 3086266 } }
}`;

const byId = new Map(endpoints.map((e) => [e.id, e]));

const STATUS_TEXT: Record<number, string> = {
  400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 422: 'Unprocessable Entity',
  429: 'Too Many Requests', 500: 'Internal Server Error', 502: 'Bad Gateway', 503: 'Service Unavailable',
};
const DEFAULT_CODE: Record<number, string> = {
  400: 'INVALID_REQUEST', 401: 'UNAUTHORIZED', 403: 'FORBIDDEN', 404: 'NOT_FOUND', 422: 'INVALID_IMAGE',
  429: 'RATE_LIMITED', 500: 'INTERNAL_ERROR', 502: 'FETCH_FAILED', 503: 'AUTOTAGGER_UNAVAILABLE',
};
const PUBLIC_IP_LIMITED = new Set(['stats', 'list-users', 'random-image']);

function errorBody(status: number, code: string, message: string, headers: string[] = []) {
  return [`HTTP/1.1 ${status} ${STATUS_TEXT[status] ?? ''}`.trim(), 'Content-Type: application/json', ...headers, '',
    JSON.stringify({ success: false, error: message, code }, null, 2)].join('\n');
}

/** Every response an endpoint can give: its success example, its own errors, and the shared key/limit errors. */
function responseSamples(e: Endpoint): { label: string; code: string }[] {
  const out: { status: number; code: string; text: string }[] = [];
  for (const err of e.errorCodes ?? []) {
    const m = /^([A-Z_]{3,})(?:,\s*[A-Z_]{3,})*(?:\s+or\s+[A-Z_]{3,})?:\s*(.+)$/.exec(err.meaning);
    const code = m ? m[1] : DEFAULT_CODE[err.code] ?? 'ERROR';
    const message = (m ? m[2] : err.meaning).replace(/^\w/, (c) => c.toUpperCase());
    out.push({ status: err.code, code, text: errorBody(err.code, code, message) });
  }
  if (e.auth) {
    out.push({ status: 401, code: 'UNAUTHORIZED', text: errorBody(401, 'UNAUTHORIZED', 'Invalid or inactive API key') });
    if (e.permission && !out.some((o) => o.status === 403)) {
      const scope = e.permission.split(' ')[0];
      out.push({ status: 403, code: 'FORBIDDEN', text: errorBody(403, 'FORBIDDEN', `Missing required permission: ${scope}`) });
    }
    out.push({ status: 429, code: 'RATE_LIMITED', text: errorBody(429, 'RATE_LIMITED', 'Rate limit exceeded (60/min). Try again in 31 seconds', ['Retry-After: 31']) });
  } else if (PUBLIC_IP_LIMITED.has(e.id)) {
    const limit = e.id === 'random-image' ? 60 : 120;
    out.push({
      status: 429,
      code: 'RATE_LIMITED',
      text: e.id === 'random-image'
        ? ['HTTP/1.1 429 Too Many Requests', 'Content-Type: text/plain', 'Retry-After: 31', '', `Rate limit exceeded (${limit}/min). Try again in 31 seconds`].join('\n')
        : errorBody(429, 'RATE_LIMITED', `Rate limit exceeded (${limit}/min). Try again in 31 seconds`, ['Retry-After: 31']),
    });
  }
  // One option per status; when a status has several causes, show each one
  out.sort((a, b) => a.status - b.status);
  const byStatus = new Map<number, { code: string; text: string }[]>();
  for (const o of out) {
    const list = byStatus.get(o.status) ?? [];
    if (!list.some((x) => x.code === o.code)) list.push(o);
    byStatus.set(o.status, list);
  }
  return [
    { label: '200', code: e.responseExample },
    ...[...byStatus].map(([status, list]) => ({
      label: String(status),
      code: list.length === 1 ? list[0].text : list.map((x) => `# ${x.code}\n${x.text}`).join('\n\n'),
    })),
  ];
}
const grouped = GROUPS.map((g) => ({ title: g.title, items: g.ids.map((id) => byId.get(id)).filter(Boolean) as Endpoint[] }));
// Anything added to endpoints.ts but not placed in a group still shows up
const ungrouped = endpoints.filter((e) => !GROUPS.some((g) => g.ids.includes(e.id)));
if (ungrouped.length) grouped.push({ title: 'More', items: ungrouped });

const listImages = byId.get('list-images');
const quickstart = listImages ? codeExamples({ ...listImages, curlExample: QUICKSTART_CURL }) : null;

const navGroups: NavGroup[] = [
  { title: 'Guide', items: GUIDE },
  ...grouped.map((g) => ({ title: g.title, items: g.items.map((e) => ({ id: e.id, label: e.title, method: e.method })) })),
];

function Path({ path }: { path: string }) {
  return (
    <code className="break-all font-mono text-sm text-zinc-200">
      {path.split(/(:[a-z_]+)/i).map((part, i) =>
        part.startsWith(':') ? <span key={i} className="text-violet-300">{part}</span> : part
      )}
    </code>
  );
}

function Params({ title, params }: { title: string; params: Param[] }) {
  return (
    <div>
      <h4 className="mb-2 text-sm font-semibold">{title}</h4>
      <div className="divide-y divide-border/40 rounded-xl border border-border/40">
        {params.map((p) => (
          <div key={p.name} className="px-4 py-3">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <code className="font-mono text-sm font-semibold text-foreground">{p.name}</code>
              <span className="font-mono text-xs text-muted-foreground">{p.type}</span>
              {p.required && <span className="text-[11px] font-semibold uppercase tracking-wide text-rose-400">required</span>}
              {p.default && <span className="text-xs text-muted-foreground">default <code className="font-mono">{p.default}</code></span>}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{p.description}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function EndpointSection({ endpoint }: { endpoint: Endpoint }) {
  const examples = codeExamples(endpoint);
  const paramsTitle = endpoint.method === 'GET' || endpoint.method === 'DELETE' ? 'Parameters' : 'Path & query parameters';
  return (
    <section id={endpoint.id} className="scroll-mt-24 border-t border-border/40 py-12 first:border-t-0">
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <div>
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <span className={cn('rounded-md px-2 py-0.5 font-mono text-xs font-bold ring-1 ring-inset', methodStyle[endpoint.method])}>{endpoint.method}</span>
              <Path path={endpoint.path} />
            </div>
            <h2 className="text-2xl font-bold tracking-tight">
              <a href={`#${endpoint.id}`} className="hover:underline">{endpoint.title}</a>
            </h2>
            <p className="mt-2 text-muted-foreground">{endpoint.description}</p>
          </div>

          <div className="flex flex-wrap gap-2 text-xs font-medium">
            {endpoint.auth ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-1 text-amber-300 ring-1 ring-inset ring-amber-500/20">
                <Lock className="h-3 w-3" /> API key
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-emerald-300 ring-1 ring-inset ring-emerald-500/20">
                <Globe className="h-3 w-3" /> Public
              </span>
            )}
            {endpoint.permission && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1 font-mono text-muted-foreground ring-1 ring-inset ring-border/50">
                {endpoint.permission}
              </span>
            )}
          </div>

          {endpoint.longDescription && <p className="text-sm leading-relaxed text-foreground/80">{endpoint.longDescription}</p>}
          {endpoint.params && endpoint.params.length > 0 && <Params title={paramsTitle} params={endpoint.params} />}
          {endpoint.body && endpoint.body.length > 0 && <Params title="Request body" params={endpoint.body} />}
          {endpoint.headers && endpoint.headers.length > 0 && <Params title="Response headers" params={endpoint.headers} />}

          {endpoint.errorCodes && endpoint.errorCodes.length > 0 && (
            <div>
              <h4 className="mb-2 text-sm font-semibold">Errors</h4>
              <ul className="space-y-1.5">
                {endpoint.errorCodes.map((e) => (
                  <li key={`${e.code}-${e.meaning}`} className="flex gap-3 text-sm">
                    <code className="w-10 shrink-0 font-mono font-semibold text-rose-300">{e.code}</code>
                    <span className="text-muted-foreground">{e.meaning}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {endpoint.notes && endpoint.notes.length > 0 && (
            <div className="rounded-xl border border-border/40 bg-card/40 p-4">
              <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold"><BookOpen className="h-4 w-4 text-muted-foreground" /> Notes</h4>
              <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
                {endpoint.notes.map((n) => <li key={n}>{n}</li>)}
              </ul>
            </div>
          )}
        </div>

        <div className="min-w-0 space-y-4 xl:sticky xl:top-24 xl:self-start">
          {examples && (
            <CodePanel
              title={
                <>
                  <span className={cn('rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ring-1 ring-inset', methodStyle[endpoint.method])}>{endpoint.method}</span>
                  <span className="truncate font-mono text-zinc-300">{endpoint.path.replace('/api/v1', '') || '/'}</span>
                </>
              }
              samples={[
                { label: 'cURL', code: examples.curl },
                { label: 'JavaScript', code: examples.javascript },
                { label: 'Python', code: examples.python },
              ]}
            />
          )}
          <CodePanel title="Response" sync={false} picker="select" samples={responseSamples(endpoint)} />
        </div>
      </div>
    </section>
  );
}

function GuideSection({ id, icon: Icon, title, wide, children }: { id: string; icon: typeof Lock; title: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-border/40 py-10 first:border-t-0 first:pt-0">
      <h2 className="mb-4 flex items-center gap-2 text-xl font-bold"><Icon className="h-5 w-5 text-violet-300" /> {title}</h2>
      <div className={cn('space-y-4 text-sm leading-relaxed text-foreground/80', !wide && 'max-w-3xl')}>{children}</div>
    </section>
  );
}

const PERMISSIONS: [string, string][] = [
  ['images:read', 'List, search, fetch and batch-read images; trending; predict tags'],
  ['images:write', 'Add predicted tags to your posts (autotag with apply=true)'],
  ['images:delete', 'Delete images you own (admins: any image)'],
  ['tags:read', 'List tags, read a tag, autocomplete, related tags'],
  ['users:read', 'Read user profiles and uploads'],
  ['random:read', 'Random image metadata'],
  ['comments:read', 'Read comments'],
  ['favorites:read', 'Read favorites'],
  ['votes:write', 'Vote on posts'],
  ['favorites:write', 'Add and remove favorites'],
  ['upload', 'Upload images (moderators and above)'],
];

const ERRORS: [number, string, string][] = [
  [400, 'INVALID_ID', 'An id, after_id or before_id is not a number'],
  [400, 'INVALID_DATE', 'created_after or created_before is not a date'],
  [400, 'INVALID_CURSOR', 'cursor is not a post_id, or used with a sort other than newest, oldest, id, id_desc'],
  [400, 'INVALID_QUERY', 'Search text missing or shorter than 2 characters'],
  [400, 'INVALID_REQUEST', 'Batch body has no ids array'],
  [400, 'TOO_MANY_IDS', 'More than 100 ids in a batch'],
  [400, 'INVALID_IDS', 'None of the batch ids is a number'],
  [400, 'MISSING_FILE', 'No file (or post_id) sent'],
  [400, 'INVALID_FILE_TYPE', 'Unsupported file format'],
  [400, 'INVALID_IMAGE', 'The file is not a readable image'],
  [400, 'FILE_TOO_LARGE', 'Over 100MB for uploads, 50MB for autotag'],
  [400, 'MISSING_TAGS', 'Upload without tags (and without auto_tag)'],
  [400, 'NOT_ENOUGH_TAGS', 'Fewer than 5 distinct tags on an upload'],
  [400, 'TOO_MANY_TAGS', 'More than 100 tags on an upload'],
  [400, 'INVALID_RATING', 'Rating is not safe, sensitive, questionable or explicit'],
  [401, 'UNAUTHORIZED', 'Missing or invalid API key'],
  [403, 'FORBIDDEN', 'Key lacks the permission, or you may not act on this post'],
  [404, 'NOT_FOUND', 'No such resource'],
  [404, 'TAG_NOT_FOUND', 'A tag in your filter does not exist'],
  [429, 'RATE_LIMITED', 'Too many requests; the message says how many seconds to wait'],
  [500, 'INTERNAL_ERROR', 'Something broke on our side'],
  [502, 'FETCH_FAILED', 'A post\'s image could not be downloaded'],
  [502, 'STORAGE_REFUSED', 'The upload could not be stored, try again'],
  [503, 'AUTOTAGGER_UNAVAILABLE', 'The tagger is offline, retry later'],
];

export default function ApiDocsPage() {
  return (
    <div className="mx-auto flex max-w-[1500px] gap-10 px-4 sm:px-6 lg:px-8">
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="sk-scroll sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto py-8 pr-2">
          <DocsNav groups={navGroups} />
        </div>
      </aside>

      <main className="min-w-0 flex-1 py-10">
        <header className="mb-12">
          <p className="mb-2 text-sm font-semibold text-violet-300">API reference · v1</p>
          <h1 className="mb-6 text-4xl font-black tracking-tight sm:text-5xl">Build with Serika.art</h1>
          <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-border/40 bg-card/40 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div className="flex min-w-0 flex-col justify-center gap-5 p-6 sm:p-8">
              <div>
                <h2 className="text-lg font-semibold">Quickstart</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Search and fetch millions of tagged artworks, upload posts, and run the autotagger from your own apps and bots.
                  Make a key, send it as a header, and you&apos;re in.
                </p>
              </div>
              <ol className="space-y-2 text-sm">
                {['Create a key on the API keys page', 'Send it as Authorization: Bearer …', 'Read the terms: no AI training'].map((step, i) => (
                  <li key={step} className="flex items-center gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-500/15 font-mono text-xs font-semibold text-violet-200">{i + 1}</span>
                    <span className="text-foreground/80">{step}</span>
                  </li>
                ))}
              </ol>
              <div className="flex flex-wrap gap-3">
                <Link href="/api-keys" className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500">
                  <KeyRound className="h-4 w-4" /> Get an API key
                </Link>
                <a href="#endpoints" className="inline-flex items-center gap-2 rounded-xl border border-border/50 px-4 py-2.5 text-sm font-semibold hover:bg-card">
                  <Zap className="h-4 w-4" /> Browse endpoints
                </a>
              </div>
            </div>
            {quickstart && (
              <div className="flex min-w-0 flex-col justify-center gap-3 border-t border-border/40 bg-black/20 p-3 sm:p-4 xl:border-l xl:border-t-0">
                <CodePanel
                  title="Your first request"
                  samples={[
                    { label: 'cURL', code: quickstart.curl },
                    { label: 'JavaScript', code: quickstart.javascript },
                    { label: 'Python', code: quickstart.python },
                  ]}
                />
                <CodePanel
                  title={
                    <>
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden />
                      <span className="font-mono text-zinc-300">200 OK</span>
                    </>
                  }
                  samples={[{ label: 'JSON', code: QUICKSTART_RESPONSE }]}
                />
              </div>
            )}
          </div>
        </header>

        <details className="mb-10 rounded-xl border border-border/40 bg-card/40 p-4 lg:hidden">
          <summary className="cursor-pointer text-sm font-semibold">Browse endpoints</summary>
          <div className="mt-4">
            <DocsNav groups={navGroups} />
          </div>
        </details>

        <GuideSection id="introduction" icon={Zap} title="Introduction">
          <p>
            All endpoints live under <code className="rounded bg-muted px-1.5 py-0.5 font-mono">https://serika.art/api/v1</code> and return JSON wrapped
            as <code className="rounded bg-muted px-1.5 py-0.5 font-mono">{'{ "success": true, "data": …, "meta": { "timestamp": … } }'}</code> (the users
            list and the API index are the exceptions). Uploads and autotagging take multipart form data; everything else takes query
            parameters or JSON.
          </p>
          <p>
            Posts have two numbers: <code className="rounded bg-muted px-1.5 py-0.5 font-mono">post_id</code>, the one in site URLs
            (serika.art/image/3086270), and <code className="rounded bg-muted px-1.5 py-0.5 font-mono">id</code> (also sent
            as <code className="rounded bg-muted px-1.5 py-0.5 font-mono">dbid</code>). Each endpoint says which one it takes.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            {[['Base URL', 'https://serika.art/api/v1'], ['Format', 'application/json'], ['Tags', 'Danbooru-style, e.g. long_hair']].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-border/40 bg-card/40 p-3">
                <p className="text-xs text-muted-foreground">{k}</p>
                <p className="mt-1 break-all font-mono text-sm">{v}</p>
              </div>
            ))}
          </div>
        </GuideSection>

        <GuideSection id="endpoints" icon={BookOpen} title="All endpoints" wide>
          <div className="grid gap-4 lg:grid-cols-2">
            {grouped.map((group) => (
              <div key={group.title} className="overflow-hidden rounded-xl border border-border/40">
                <p className="border-b border-border/40 bg-card/40 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{group.title}</p>
                <ul className="divide-y divide-border/30">
                  {group.items.map((e) => (
                    <li key={e.id}>
                      <a href={`#${e.id}`} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-card/60">
                        <span className={cn('w-14 shrink-0 rounded px-1.5 py-0.5 text-center font-mono text-[10px] font-bold ring-1 ring-inset', methodStyle[e.method])}>{e.method}</span>
                        <code className="min-w-0 flex-1 truncate font-mono text-xs text-foreground/90">{e.path.replace('/api/v1', '') || '/'}</code>
                        <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">{e.title}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </GuideSection>

        <GuideSection id="authentication" icon={KeyRound} title="Authentication">
          <p>
            Create a key on the <Link href="/api-keys" className="text-violet-300 hover:underline">API keys page</Link> and send it with every request.
            Keep it secret: it acts as your account.
          </p>
          <CodePanel samples={[{ label: 'Header', code: 'Authorization: Bearer sk_serika_YOUR_API_KEY\n# or\nX-API-Key: sk_serika_YOUR_API_KEY' }]} />
        </GuideSection>

        <GuideSection id="rate-limits" icon={Gauge} title="Rate limits">
          <p>
            Limits belong to your account, not to a key: all your keys share them, and they follow your rank or Serika+ plan
            automatically. Every request counts against your account&apos;s per-minute limit, and expensive endpoints also count against a
            smaller limit of their own, like on Danbooru. Windows are fixed minutes.
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {API_TIERS.map((t) => (
              <div key={t} className="rounded-xl border border-border/40 bg-card/40 p-3">
                <p className="text-xs text-muted-foreground">{TIER_LABELS[t]}</p>
                <p className="mt-1 text-xl font-bold tabular-nums">{TIER_LIMITS[t].toLocaleString('en-US')}<span className="text-xs font-normal text-muted-foreground"> /min</span></p>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto rounded-xl border border-border/40">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="bg-card/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium">Endpoint limit</th>
                  {API_TIERS.map((t) => <th key={t} className="px-3 py-2 text-right font-medium">{TIER_LABELS[t]}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {Object.entries(BUCKETS).map(([id, b]) => (
                  <tr key={id}>
                    <td className="px-4 py-2">{b.label}</td>
                    {API_TIERS.map((t) => <td key={t} className="px-3 py-2 text-right tabular-nums text-muted-foreground">{b.limits[t].toLocaleString('en-US')}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Going over returns <code className="rounded bg-muted px-1.5 py-0.5 font-mono">429 RATE_LIMITED</code> with a{' '}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono">Retry-After</code> header in seconds; the message names the limit you hit.
            Check where you stand any time with <a href="#rate-limit-status" className="text-violet-300 hover:underline">GET /rate_limit</a>.
            The public endpoints are limited per IP address instead: 60 a minute for the random image stream, 120 for stats and the users list.
          </p>
        </GuideSection>

        <GuideSection id="permissions" icon={ShieldCheck} title="Permissions">
          <p>Each key has scopes. New keys get the read scopes; pick more when creating it. A request missing a scope gets <code className="rounded bg-muted px-1.5 py-0.5 font-mono">403 FORBIDDEN</code>.</p>
          <div className="divide-y divide-border/40 rounded-xl border border-border/40">
            {PERMISSIONS.map(([scope, what]) => (
              <div key={scope} className="flex gap-4 px-4 py-2.5">
                <code className="w-32 shrink-0 font-mono text-violet-300">{scope}</code>
                <span className="text-muted-foreground">{what}</span>
              </div>
            ))}
          </div>
        </GuideSection>

        <GuideSection id="errors" icon={AlertTriangle} title="Errors">
          <p>Errors use HTTP status codes plus a machine-readable <code className="rounded bg-muted px-1.5 py-0.5 font-mono">code</code>:</p>
          <CodePanel samples={[{ label: 'JSON', code: '{\n  "success": false,\n  "error": "Human-readable message",\n  "code": "ERROR_CODE"\n}' }]} />
          <div className="divide-y divide-border/40 rounded-xl border border-border/40">
            {ERRORS.map(([status, code, meaning]) => (
              <div key={code} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-4 gap-y-0.5 px-4 py-2.5 sm:grid-cols-[2.5rem_13rem_minmax(0,1fr)]">
                <code className={cn('font-mono font-semibold', status >= 500 ? 'text-rose-400' : 'text-amber-300')}>{status}</code>
                <code className="break-all font-mono text-xs leading-5">{code}</code>
                <span className="col-start-2 text-muted-foreground sm:col-start-auto">{meaning}</span>
              </div>
            ))}
          </div>
        </GuideSection>

        <GuideSection id="terms" icon={Ban} title="Terms of use">
          <p>
            Using the API means agreeing to the <Link href="/api-terms" className="text-violet-300 hover:underline">API terms</Link>.
            The short version:
          </p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong className="text-foreground">No AI training.</strong> Nothing from the API (images, tags or any other data) may be used
              to train or fine-tune a model or to build a dataset for one. Keys used for this are revoked.
            </li>
            <li>Link back to the post on Serika.art and keep the artist tags with it.</li>
            <li>Don&apos;t mirror the site or get around rate limits.</li>
          </ul>
        </GuideSection>

        {grouped.map((group) => (
          <div key={group.title} className="mt-6">
            <h2 className="border-t border-border/40 pt-10 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{group.title}</h2>
            {group.items.map((endpoint) => <EndpointSection key={endpoint.id} endpoint={endpoint} />)}
          </div>
        ))}
      </main>
    </div>
  );
}
