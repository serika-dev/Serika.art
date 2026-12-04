'use client';

import { useState } from 'react';
import { Search, X } from 'lucide-react';
import { SOCIAL_GROUPS, platformByKey, platformForUrl } from '@/lib/artistSocials';
import { cn } from '@/lib/utils';

/**
 * Every link platform, grouped, each with its icon tile and a URL field.
 * Filled links are marked; the filter narrows the list by platform name.
 * A link left in the wrong field moves to its own platform on blur.
 */
export default function SocialLinksEditor({
  value,
  onChange,
}: {
  value: Record<string, string | undefined>;
  onChange: (next: Record<string, string | undefined>) => void;
}) {
  const [filter, setFilter] = useState('');
  const q = filter.trim().toLowerCase();
  const filled = Object.values(value).filter((v) => v && v.trim()).length;

  const set = (key: string, url: string) => onChange({ ...value, [key]: url });

  // On leaving a field: a link that belongs to another platform moves there
  // when that one is free (e.g. an Instagram URL typed into Website)
  const settle = (key: string) => {
    const url = (value[key] || '').trim();
    const own = platformForUrl(url);
    if (own && own.key !== key && !value[own.key]?.trim() && /^https?:\/\/[^/]+\/./i.test(url)) {
      onChange({ ...value, [own.key]: url, [key]: '' });
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{filled === 0 ? 'No links yet' : `${filled} link${filled === 1 ? '' : 's'} added`}</span>
        <span>Paste full URLs</span>
      </div>
      <label className="relative block">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Find a platform…"
          aria-label="Find a platform"
          className="h-8 w-full rounded-lg border border-zinc-700 bg-zinc-950/60 pl-8 pr-2 text-sm placeholder:text-muted-foreground focus:border-primary/60 focus:outline-none"
        />
      </label>

      <div className="max-h-[34rem] space-y-4 overflow-y-auto pr-1 [scrollbar-width:thin]">
        {SOCIAL_GROUPS.map((group) => {
          const platforms = group.keys
            .map((k) => platformByKey(k)!)
            .filter((p) => !q || p.label.toLowerCase().includes(q) || p.key.includes(q));
          if (platforms.length === 0) return null;
          return (
            <section key={group.label}>
              <h4 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{group.label}</h4>
              <div className="space-y-1.5">
                {platforms.map((p) => {
                  const v = value[p.key] || '';
                  const has = v.trim() !== '';
                  return (
                    <div
                      key={p.key}
                      className={cn(
                        'group flex items-center gap-2 rounded-lg border p-1 transition-colors',
                        has ? 'border-primary/30 bg-primary/5' : 'border-transparent hover:border-zinc-800'
                      )}
                    >
                      <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-white', p.color)} title={p.label}>
                        <p.icon className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <label htmlFor={`social-${p.key}`} className="block text-[11px] font-medium leading-none text-zinc-300">{p.label}</label>
                        <input
                          id={`social-${p.key}`}
                          type="url"
                          inputMode="url"
                          value={v}
                          onChange={(e) => set(p.key, e.target.value)}
                          onBlur={() => settle(p.key)}
                          placeholder={p.placeholder}
                          className="mt-1 h-6 w-full truncate bg-transparent text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
                        />
                      </div>
                      {has ? (
                        <button
                          type="button"
                          onClick={() => onChange({ ...value, [p.key]: '' })}
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-60 hover:bg-zinc-800 hover:text-white hover:opacity-100"
                          aria-label={`Remove ${p.label} link`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      ) : (
                        <span className="w-6 shrink-0" />
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
        {q && SOCIAL_GROUPS.every((g) => g.keys.every((k) => !platformByKey(k)!.label.toLowerCase().includes(q) && !k.includes(q))) && (
          <p className="py-4 text-center text-xs text-muted-foreground">No platform matches “{filter}”</p>
        )}
      </div>
    </div>
  );
}
