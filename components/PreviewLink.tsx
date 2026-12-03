'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef, type ComponentProps, type RefObject } from 'react';
import Link from 'next/link';
import { countPreviewView } from '@/lib/previewViews';

// A thumbnail counts as a view on its post once at least half of it has been
// on screen this long (see lib/previewViews.ts for batching and dedupe)
const PREVIEW_VIEW_MS = 1000;

export function usePreviewView(ref: RefObject<HTMLElement | null>, sequentialId: number | undefined) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !sequentialId || typeof IntersectionObserver === 'undefined') return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          timer ??= setTimeout(() => {
            countPreviewView(sequentialId);
            observer.disconnect();
          }, PREVIEW_VIEW_MS);
        } else if (timer) {
          clearTimeout(timer);
          timer = null;
        }
      },
      { threshold: 0.5 }
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, [ref, sequentialId]);
}

type PreviewLinkProps = Omit<ComponentProps<typeof Link>, 'href'> & { sequentialId: number };

/** Link to a post that counts a view for it when its thumbnail is seen. Usable from server components. */
const PreviewLink = forwardRef<HTMLAnchorElement, PreviewLinkProps>(function PreviewLink(
  { sequentialId, ...props },
  forwarded
) {
  const ref = useRef<HTMLAnchorElement>(null);
  useImperativeHandle(forwarded, () => ref.current as HTMLAnchorElement);
  usePreviewView(ref, sequentialId);
  return <Link ref={ref} href={`/image/${sequentialId}`} {...props} />;
});

export default PreviewLink;
