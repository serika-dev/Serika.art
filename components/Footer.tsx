import Link from 'next/link';
import StatusBadge from '@/components/StatusBadge';
import { APP_VERSION } from '@/lib/version';

type FooterLink = { label: string; href: string; external?: boolean };

const LINKS: FooterLink[] = [
  { label: 'Posts', href: '/posts' },
  { label: 'Tags', href: '/tags' },
  { label: 'Artists', href: '/artists' },
  { label: 'API', href: '/api-docs' },
  { label: 'Changelog', href: '/changelog' },
  { label: 'Android app', href: '/android-app' },
  { label: 'Tagging guidelines', href: '/guidelines/tagging' },
  { label: 'Contact', href: '/contact' },
  { label: 'Report a bug', href: 'https://issues.serika.dev/issues/new?project=serika-art', external: true },
];

const LEGAL: FooterLink[] = [
  { label: 'Terms', href: 'https://serika.dev/terms', external: true },
  { label: 'Privacy', href: 'https://serika.dev/privacy', external: true },
  { label: 'DMCA', href: '/dmca' },
];

function FooterAnchor({ link, className }: { link: FooterLink; className: string }) {
  return link.external ? (
    <a href={link.href} target="_blank" rel="noopener noreferrer" className={className}>
      {link.label}
    </a>
  ) : (
    <Link href={link.href} className={className}>
      {link.label}
    </Link>
  );
}

// Two slim rows: site links, then copyright, version, status and legal.
export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-auto border-t border-white/[0.06] bg-background px-4">
      <div className="mx-auto max-w-7xl">
        <nav aria-label="Footer" className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 py-3 sm:justify-start">
          {LINKS.map((link) => (
            <FooterAnchor
              key={link.label}
              link={link}
              className="py-1 text-[13px] text-zinc-400 transition-colors hover:text-white"
            />
          ))}
        </nav>

        <div className="flex flex-col items-center gap-2 border-t border-white/[0.06] py-3 text-xs text-zinc-500 sm:flex-row sm:justify-between">
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <span>
              © {year} <span className="text-zinc-300">Serika</span>
            </span>
            <Link
              href="/changelog"
              title="What's new"
              className="rounded-md border border-white/10 px-1.5 py-0.5 font-mono text-[11px] text-zinc-400 transition-colors hover:border-violet-400/50 hover:text-violet-300"
            >
              v{APP_VERSION}
            </Link>
            <StatusBadge size="sm" />
          </div>
          <div className="flex items-center gap-4">
            {LEGAL.map((link) => (
              <FooterAnchor key={link.label} link={link} className="transition-colors hover:text-zinc-200" />
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
