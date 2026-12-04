import type { Metadata } from 'next';
import { readFileSync } from 'fs';
import path from 'path';
import Link from 'next/link';
import { parseChangelog, stripEmptyHeadings, type ChangelogSection } from '@/lib/changelog';
import { APP_VERSION, BUILD_COMMIT_URL, BUILD_SHA } from '@/lib/version';

export const metadata: Metadata = {
  title: "What's new",
  description: 'Every change to Serika.art and the Serika Booru Android app, release by release.',
  alternates: { canonical: 'https://serika.art/changelog' },
};

// Built once per deploy: the changelog only changes with the code
export const dynamic = 'force-static';

const CATEGORY_DOT: Record<string, string> = {
  Features: 'bg-violet-400',
  Changes: 'bg-sky-400',
  'Bug Fixes': 'bg-emerald-400',
  Performance: 'bg-amber-400',
  Security: 'bg-rose-400',
  Removed: 'bg-zinc-500',
};

function loadSections(): ChangelogSection[] {
  try {
    return parseChangelog(readFileSync(path.join(process.cwd(), 'CHANGELOG.md'), 'utf8'))
      .map((s) => ({ ...s, body: stripEmptyHeadings(s.body) }))
      .filter((s) => s.body);
  } catch {
    return [];
  }
}

/** Inline markdown: **bold**, `code` and [links](url). Everything else is plain text. */
function Inline({ text }: { text: string }) {
  const parts: React.ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    if (m[1] !== undefined) parts.push(<strong key={m.index} className="font-semibold text-foreground">{m[1]}</strong>);
    else if (m[2] !== undefined) parts.push(<code key={m.index} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">{m[2]}</code>);
    else
      parts.push(
        <a key={m.index} href={m[4]} className="text-violet-300 underline-offset-4 hover:underline">
          {m[3]}
        </a>
      );
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

function SectionBody({ body }: { body: string }) {
  const blocks: React.ReactNode[] = [];
  let bullets: string[] = [];
  let heading: string | null = null;
  const flush = () => {
    if (!bullets.length) return;
    blocks.push(
      <div key={blocks.length} className="mt-6 first:mt-0">
        {heading && (
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <span className={`h-2 w-2 rounded-full ${CATEGORY_DOT[heading] ?? 'bg-zinc-500'}`} aria-hidden />
            {heading}
          </h3>
        )}
        <ul className="space-y-2.5">
          {bullets.map((b, i) => (
            <li key={i} className="text-[15px] leading-relaxed text-foreground/75">
              <Inline text={b} />
            </li>
          ))}
        </ul>
      </div>
    );
    bullets = [];
  };
  for (const line of body.split('\n')) {
    const h = line.match(/^###\s+(.+?)\s*$/);
    if (h) {
      flush();
      heading = h[1];
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      bullets.push(line.replace(/^\s*[-*]\s+/, ''));
      continue;
    }
    if (bullets.length && /^\s{2,}\S/.test(line)) {
      bullets[bullets.length - 1] += ` ${line.trim()}`;
      continue;
    }
    if (line.trim() && !/^\*\*Tag:\*\*/.test(line)) {
      flush();
      blocks.push(
        <p key={blocks.length} className="mb-4 text-[15px] text-muted-foreground">
          <Inline text={line.trim()} />
        </p>
      );
    }
  }
  flush();
  return <>{blocks}</>;
}

const prettyDate = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export default function ChangelogPage() {
  const sections = loadSections();
  return (
    <main className="mx-auto max-w-4xl px-4 pb-20 pt-10 sm:px-6 sm:pt-16">
      <header className="mb-12">
        <p className="mb-2 text-sm font-semibold text-violet-300">Changelog</p>
        <h1 className="text-4xl font-black tracking-tight sm:text-5xl">What&apos;s new</h1>
        <p className="mt-3 max-w-xl text-muted-foreground">
          Every change to Serika.art and the Android app. You&apos;re on{' '}
          {BUILD_COMMIT_URL ? (
            <a href={BUILD_COMMIT_URL} className="font-mono text-foreground underline-offset-4 hover:underline">
              v{APP_VERSION} ({BUILD_SHA})
            </a>
          ) : (
            <span className="font-mono text-foreground">v{APP_VERSION}</span>
          )}
          .
        </p>
      </header>

      {sections.length === 0 ? (
        <p className="text-muted-foreground">The changelog isn&apos;t available right now.</p>
      ) : (
        <ol className="space-y-14">
          {sections.map((s) => {
            const id = s.unreleased ? 'unreleased' : s.version ? `v${s.version}` : s.title.toLowerCase().replace(/\W+/g, '-');
            return (
              <li key={s.title} id={id} className="grid scroll-mt-24 gap-4 md:grid-cols-[10rem_minmax(0,1fr)] md:gap-10">
                <div className="md:sticky md:top-24 md:self-start">
                  <a href={`#${id}`} className="font-mono text-lg font-semibold hover:text-violet-300">
                    {s.unreleased ? 'Coming next' : s.version ? `v${s.version}` : s.title}
                  </a>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {s.unreleased ? 'Live on the site, not yet in a release' : s.date ? prettyDate(s.date) : ''}
                  </p>
                  {s.version === APP_VERSION && (
                    <span className="mt-2 inline-block rounded-md border border-violet-400/40 px-1.5 py-0.5 text-[11px] font-medium text-violet-300">
                      Current
                    </span>
                  )}
                </div>
                <div className="min-w-0 border-t border-border/40 pt-6 md:border-l md:border-t-0 md:pl-10 md:pt-0">
                  <SectionBody body={s.body} />
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <p className="mt-16 text-sm text-muted-foreground">
        Building something?{' '}
        <Link href="/api-docs" className="text-foreground underline-offset-4 hover:underline">
          See the API docs
        </Link>
        .
      </p>
    </main>
  );
}
