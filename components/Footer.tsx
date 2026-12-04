import Link from 'next/link';
import FooterJoin from '@/components/FooterJoin';
import StatusBadge from '@/components/StatusBadge';
import { APP_VERSION } from '@/lib/version';

type FooterLink = { label: string; href: string; external?: boolean };

const GROUPS: { title: string; links: FooterLink[] }[] = [
  {
    title: 'Browse',
    links: [
      { label: 'Posts', href: '/posts' },
      { label: 'Tags', href: '/tags' },
      { label: 'Artists', href: '/artists' },
    ],
  },
  {
    title: 'Build',
    links: [
      { label: 'API', href: '/api-docs' },
      { label: 'Changelog', href: '/changelog' },
      { label: 'Android app', href: '/android-app' },
    ],
  },
  {
    title: 'Help',
    links: [
      { label: 'Tagging guidelines', href: '/guidelines/tagging' },
      { label: 'Report a bug', href: 'https://issues.serika.dev/issues/new?project=serika-art', external: true },
      { label: 'Contact', href: '/contact' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Terms', href: 'https://serika.dev/terms', external: true },
      { label: 'Privacy', href: 'https://serika.dev/privacy', external: true },
      { label: 'DMCA', href: '/dmca' },
    ],
  },
];

const linkClass = 'inline-block py-1 text-sm text-zinc-300 transition-colors hover:text-white';

export default function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="mt-auto border-t border-border/40 bg-background/95 px-4 backdrop-blur">
      <div className="mx-auto max-w-7xl">
        <div className="border-b border-zinc-800/80 py-6 sm:py-8">
          <FooterJoin />
        </div>

        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-6 gap-y-5 py-6 sm:grid-cols-4">
          {GROUPS.map((group) => (
            <div key={group.title}>
              <p className="mb-1.5 text-xs font-medium uppercase tracking-wider text-zinc-500">{group.title}</p>
              <ul>
                {group.links.map((link) => (
                  <li key={link.label}>
                    {link.external ? (
                      <a href={link.href} target="_blank" rel="noopener noreferrer" className={linkClass}>
                        {link.label}
                      </a>
                    ) : (
                      <Link href={link.href} className={linkClass}>
                        {link.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="flex flex-col items-center gap-3 border-t border-zinc-800/80 py-4 sm:flex-row sm:justify-between">
          <p className="text-xs text-zinc-500 sm:text-sm">
            © {currentYear} Serika{' '}
            <span aria-hidden>·</span>{' '}
            <Link href="/changelog" className="font-mono transition-colors hover:text-foreground" title="What's new">
              v{APP_VERSION}
            </Link>
          </p>
          <StatusBadge />
        </div>
      </div>
    </footer>
  );
}
