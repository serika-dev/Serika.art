import type { Metadata } from 'next';
import Link from 'next/link';
import { API_TERMS_UPDATED } from '@/lib/apiTerms';
import { Ban, Bot, Copy, Gauge, KeyRound, UserX, EyeOff } from 'lucide-react';

export const metadata: Metadata = {
  title: 'API Terms of Use',
  description: 'The rules for using the Serika.art API, including the ban on using anything from it to train AI.',
  alternates: { canonical: 'https://serika.art/api-terms' },
};

const UPDATED = API_TERMS_UPDATED;

const SECTIONS = [
  { id: 'ai-training', label: 'AI and machine learning' },
  { id: 'allowed', label: 'What you can build' },
  { id: 'not-allowed', label: "What else isn't allowed" },
  { id: 'artists', label: "Artists' rights" },
  { id: 'enforcement', label: 'Enforcement' },
  { id: 'service', label: 'The service' },
  { id: 'contact', label: 'Questions' },
];

const BANNED = [
  { icon: Bot, label: 'AI training and datasets' },
  { icon: Copy, label: 'Mirroring the site' },
  { icon: Gauge, label: 'Dodging rate limits' },
  { icon: KeyRound, label: 'Sharing API keys' },
  { icon: UserX, label: 'Removing artist credit' },
  { icon: EyeOff, label: 'NSFW where minors can see it' },
];

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-border/40 py-8">
      <h2 className="mb-3 text-xl font-bold tracking-tight">{title}</h2>
      <div className="space-y-3 leading-relaxed text-foreground/80">{children}</div>
    </section>
  );
}

export default function ApiTermsPage() {
  return (
    <div className="mx-auto flex max-w-5xl gap-12 px-4 py-10 sm:px-6 sm:py-16">
      <aside className="hidden w-52 shrink-0 lg:block">
        <nav aria-label="On this page" className="sticky top-24">
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">On this page</p>
          <ol className="space-y-1 border-l border-border/40">
            {SECTIONS.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="-ml-px block border-l border-transparent py-1 pl-4 text-sm text-muted-foreground transition-colors hover:border-violet-400 hover:text-foreground">
                  <span className="mr-2 font-mono text-xs text-muted-foreground/60">{i + 1}</span>{s.label}
                </a>
              </li>
            ))}
          </ol>
          <Link href="/api-docs" className="mt-6 block text-sm text-violet-300 hover:underline">← API reference</Link>
        </nav>
      </aside>

    <main className="min-w-0 max-w-3xl flex-1">
      <header className="mb-8">
        <p className="mb-2 text-sm font-semibold text-violet-300">
          <Link href="/api-docs" className="hover:underline">API reference</Link> · Terms
        </p>
        <h1 className="mb-3 text-4xl font-black tracking-tight">API Terms of Use</h1>
        <p className="text-muted-foreground">Last updated {UPDATED}</p>
      </header>

      <div className="mb-8 flex gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5">
        <Ban className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" aria-hidden />
        <div>
          <p className="font-semibold text-rose-200">No AI training, of any kind</p>
          <p className="mt-1 text-sm leading-relaxed text-rose-100/80">
            Nothing you get from the Serika.art API may be used to train, fine-tune or improve an AI or machine
            learning model, or to build a dataset for one. This applies to images, thumbnails, tags, descriptions and
            every other field. Training on Serika content was already against the Serika terms of service; these terms make the rule explicit and broader. Breaking it ends your access.
          </p>
        </div>
      </div>

      <div className="mb-8">
        <p className="mb-3 text-sm font-semibold">Any of these ends your access</p>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {BANNED.map(({ icon: Icon, label }) => (
            <li key={label} className="flex items-center gap-3 rounded-xl border border-rose-500/20 bg-rose-500/[0.06] px-4 py-3 text-sm text-rose-100/90">
              <Icon className="h-4 w-4 shrink-0 text-rose-400" aria-hidden />
              {label}
            </li>
          ))}
        </ul>
      </div>

      <p className="leading-relaxed text-foreground/80">
        These terms cover every use of the Serika.art API (anything under <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-sm">serika.art/api</code>),
        with or without an API key. They add to the{' '}
        <a href="https://serika.dev/terms" target="_blank" rel="noopener noreferrer" className="text-violet-300 hover:underline">Serika terms of service</a>,
        which also apply. By creating an API key or sending a request, you agree to them. If you don&apos;t, don&apos;t use the API.
      </p>

      <Section id="ai-training" title="1. AI and machine learning">
        <p>You may not use content or data from the API, directly or indirectly, to:</p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>train, pre-train, fine-tune or otherwise improve any AI or machine learning model, including image generators, LoRAs, embeddings, hypernetworks, style or character models, and language or vision models;</li>
          <li>build, add to or sell a dataset, corpus or archive meant for any of the above;</li>
          <li>caption, label or tag training data, or evaluate, benchmark or distill a model;</li>
          <li>give, sell or license the content to anyone who will do any of these things.</li>
        </ul>
        <p>
          This holds whether the use is commercial, academic, personal or &quot;research&quot;, and whether you store the files or only
          process them on the fly. Using the autotagger to tag your own uploads on Serika.art is fine; using its output
          to label training data elsewhere is not.
        </p>
      </Section>

      <Section id="allowed" title="2. What you can build">
        <p>
          Apps, bots, galleries, browser extensions, search tools and integrations that help people find, view and share
          art on Serika.art. When you show a post, link back to its page on Serika.art and keep the artist tags with it.
        </p>
      </Section>

      <Section id="not-allowed" title="3. What else isn't allowed">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Mirroring or re-hosting the site, or bulk-downloading the archive, beyond what your app needs to show posts to its users.</li>
          <li>Getting around rate limits, for example by using several keys or accounts, rotating IPs, or scraping the website instead.</li>
          <li>Sharing, selling or publishing your API key.</li>
          <li>Removing artist names, source links or ratings, or passing work off as yours.</li>
          <li>Showing questionable or explicit posts to minors or anywhere that content isn&apos;t allowed.</li>
          <li>Uploading content you don&apos;t have the right to post, or anything that breaks the{' '}
            <Link href="/guidelines/tagging" className="text-violet-300 hover:underline">site guidelines</Link>.</li>
          <li>Anything that harms the service or its users, such as flooding it with requests.</li>
        </ul>
      </Section>

      <Section id="artists" title="4. Artists' rights">
        <p>
          The art belongs to its artists. The API gives you a way to reach it, not a licence to it. Artists can have
          their work removed through our <Link href="/dmca" className="text-violet-300 hover:underline">DMCA page</Link>,
          and once a post is removed you must stop showing it and delete any copy you kept.
        </p>
      </Section>

      <Section id="enforcement" title="5. Enforcement">
        <p>
          We watch how the API is used. If we believe you&apos;ve broken these terms, we can revoke your keys, ban your
          account and block your traffic, without notice. Training AI on API content can also infringe the artists&apos;
          copyright, and we may share evidence with them and take legal action.
        </p>
      </Section>

      <Section id="service" title="6. The service">
        <p>
          The API is free and provided as is, without guarantees of uptime or accuracy. We can change, limit or end it,
          or change these terms, at any time. When we change the terms, we update the date at the top; using the API
          afterwards means you accept the new version.
        </p>
      </Section>

      <Section id="contact" title="7. Questions">
        <p>
          Not sure whether your project is allowed? <Link href="/contact" className="text-violet-300 hover:underline">Ask us</Link> before
          you build it.
        </p>
      </Section>
    </main>
    </div>
  );
}
