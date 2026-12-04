'use client';

import { useEffect, useState } from 'react';
import { Check, ChevronDown, Copy } from 'lucide-react';
import { Highlight } from '@/components/docs/Highlight';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

export function CopyButton({ text, className }: { text: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label="Copy to clipboard"
      onClick={() => {
        navigator.clipboard.writeText(text).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className={cn('rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-white/10 hover:text-zinc-100', className)}
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
}

/** Green for success, blue for rate limits and other "try again later" answers, red for errors. */
function StatusDot({ status }: { status: string }) {
  const code = parseInt(status, 10);
  const tone =
    code >= 200 && code < 300
      ? 'bg-emerald-400'
      : code === 429 || code === 408 || code === 503 || code === 504
        ? 'bg-sky-400'
        : 'bg-rose-400';
  return <span className={cn('h-2 w-2 shrink-0 rounded-full', tone)} aria-hidden />;
}

const LANG_KEY = 'serika_docs_lang';
const LANG_EVENT = 'serika-docs-lang';

/** Code block with language tabs; the chosen language is shared by every panel on the page. */
export function CodePanel({
  title,
  samples,
  className,
  sync = true,
  picker = 'tabs',
}: {
  title?: React.ReactNode;
  samples: { label: string; code: string }[];
  className?: string;
  /** Share the chosen tab with every other synced panel (languages); off for response tabs */
  sync?: boolean;
  /** 'select' shows a dropdown instead of tabs (for long lists like response statuses) */
  picker?: 'tabs' | 'select';
}) {
  const [lang, setLang] = useState(samples[0].label);

  // Remember the language and keep every panel on the page in sync
  useEffect(() => {
    if (!sync) return;
    const apply = (value: string | null) => value && samples.some((s) => s.label === value) && setLang(value);
    try { apply(localStorage.getItem(LANG_KEY)); } catch {}
    const onChange = (e: Event) => apply((e as CustomEvent<string>).detail);
    window.addEventListener(LANG_EVENT, onChange);
    return () => window.removeEventListener(LANG_EVENT, onChange);
  }, [samples, sync]);

  const choose = (value: string) => {
    setLang(value);
    if (!sync) return;
    try { localStorage.setItem(LANG_KEY, value); } catch {}
    window.dispatchEvent(new CustomEvent(LANG_EVENT, { detail: value }));
  };
  const current = samples.find((s) => s.label === lang) ?? samples[0];

  return (
    <div className={cn('overflow-hidden rounded-xl border border-white/10 bg-[#0d0d10]', className)}>
      <div className="flex items-center gap-1 overflow-x-auto border-b border-white/10 px-2 py-1.5">
        {title && <span className="flex min-w-0 shrink-0 items-center gap-2 whitespace-nowrap px-2 text-xs font-medium text-zinc-500">{title}</span>}
        {samples.length > 1 && picker === 'select' && (
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Response status"
              className="flex items-center gap-2 rounded-md bg-white/10 py-1 pl-2.5 pr-2 font-mono text-xs font-medium text-white outline-none transition-colors hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-violet-400/50"
            >
              <StatusDot status={current.label} />
              {current.label}
              <ChevronDown className="h-3 w-3 text-zinc-400" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-[7rem]">
              {samples.map((s) => (
                <DropdownMenuItem key={s.label} onSelect={() => choose(s.label)} className="gap-2 font-mono text-xs">
                  <StatusDot status={s.label} />
                  {s.label}
                  {s.label === current.label && <Check className="ml-auto h-3 w-3 text-zinc-400" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {samples.length > 1 && picker === 'tabs' && samples.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => choose(s.label)}
            className={cn(
              'shrink-0 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
              s.label === current.label ? 'bg-white/10 text-white' : 'text-zinc-500 hover:text-zinc-300'
            )}
          >
            {s.label}
          </button>
        ))}
        <CopyButton text={current.code} className="sticky right-0 ml-auto shrink-0 bg-[#0d0d10]" />
      </div>
      <pre className="max-h-[480px] overflow-auto p-4 text-[13px] leading-relaxed text-zinc-300">
        <code><Highlight code={current.code} /></code>
      </pre>
    </div>
  );
}
