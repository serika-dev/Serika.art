'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { Paintbrush, X } from 'lucide-react';

export const SERIKA_PLACE_URL = 'https://place.serika.dev';

/** Bump this to show the banner again to everyone who dismissed it. */
const STORAGE_KEY = 'serika-place-banner-dismissed';
const HIDE_ATTR = 'data-hide-place-banner';
const CHANGE_EVENT = 'serika-place-banner-change';

/**
 * Runs before paint, so a dismissed banner never flashes in on load. The
 * component below also reads the stored choice itself: React drops attributes
 * it didn't render from <html> whenever it re-renders the page shell, which
 * used to bring the banner back.
 */
const SCRIPT = `(function(){try{if(localStorage.getItem(${JSON.stringify(STORAGE_KEY)}))document.documentElement.setAttribute(${JSON.stringify(HIDE_ATTR)},'')}catch(e){}})();`;

function readDismissed(): boolean {
  try {
    return !!localStorage.getItem(STORAGE_KEY);
  } catch {
    return false;
  }
}

function subscribe(onChange: () => void) {
  const onStorage = (e: StorageEvent) => e.key === STORAGE_KEY && onChange();
  window.addEventListener('storage', onStorage); // other tabs
  window.addEventListener(CHANGE_EVENT, onChange); // this tab
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

/** Thin strip above the navbar inviting people to draw on SerikaPlace. Dismissible per browser. */
export default function SerikaPlaceBanner() {
  // Server and first client render agree (not dismissed); the stored value applies right after
  const dismissed = useSyncExternalStore(subscribe, readDismissed, () => false);

  useEffect(() => {
    if (dismissed) document.documentElement.setAttribute(HIDE_ATTR, '');
  }, [dismissed]);

  const dismiss = useCallback(() => {
    document.documentElement.setAttribute(HIDE_ATTR, '');
    try {
      localStorage.setItem(STORAGE_KEY, '1');
    } catch {
      // Private mode: hidden for this page view only
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />
      <style>{`html[${HIDE_ATTR}] #serika-place-banner{display:none}`}</style>
      {!dismissed && (
        <div
          id="serika-place-banner"
          className="relative border-b border-violet-400/20 bg-gradient-to-r from-violet-500/15 via-fuchsia-500/10 to-violet-500/15"
        >
          <a
            href={SERIKA_PLACE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex min-h-10 items-center justify-center gap-2 px-12 py-2 text-center text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400/50"
          >
            <Paintbrush className="h-4 w-4 shrink-0 text-violet-300" aria-hidden />
            <span>
              <span className="font-bold">SerikaPlace</span> is live! Come draw something on{' '}
              <span className="font-bold text-violet-300 underline-offset-4 group-hover:underline">
                place.serika.dev
              </span>
            </span>
          </a>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss SerikaPlace banner"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </>
  );
}
