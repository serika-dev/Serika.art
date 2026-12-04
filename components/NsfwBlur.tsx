'use client';

import { useSyncExternalStore } from 'react';
import { getRatingsFromCookie } from '@/lib/ratingPreferences';
import { cn } from '@/lib/utils';

/**
 * Blurs non-Safe artwork unless the visitor has that rating turned on in their
 * settings (the ratings cookie). Used where NSFW work is shown rather than
 * hidden: artist directory covers and artist pages. Feeds hide it instead.
 *
 * Starts blurred so nothing explicit flashes before the setting is read.
 */
// The ratings cookie only changes on the settings page, which reloads views
const noSubscribe = () => () => {};

const RATING_NAMES: Record<string, string> = { sensitive: 'Sensitive', questionable: 'Questionable', explicit: 'Explicit' };

export default function NsfwBlur({
  rating,
  children,
  className,
  label = true,
}: {
  rating: string | null | undefined;
  children: React.ReactNode;
  className?: string;
  /** Explain the blur over it (the chip always; the how-to when there's room). */
  label?: boolean;
}) {
  const gated = !!rating && rating !== 'safe';
  // The visitor's ratings: empty on the server and the first client render
  // (so it starts blurred), then their setting
  const ratings = useSyncExternalStore(
    noSubscribe,
    () => (getRatingsFromCookie() as string[]).join(','),
    () => ''
  );
  const allowed = gated && ratings.split(',').includes(rating!);

  if (!gated || allowed) return <div className={cn('relative h-full w-full', className)}>{children}</div>;

  return (
    <div className={cn('relative h-full w-full overflow-hidden', className)}>
      <div className="h-full w-full scale-110 blur-xl" aria-hidden>
        {children}
      </div>
      {label && (
        <span className="@container pointer-events-none absolute inset-0 flex items-center justify-center p-2">
          <span className="flex max-w-full flex-col items-center gap-1 rounded-xl bg-black/60 px-2.5 py-1 text-center text-white/90 backdrop-blur-sm @[10rem]:px-3 @[10rem]:py-2">
            <span className="text-[11px] font-semibold">
              {rating === 'sensitive' ? 'Sensitive' : 'NSFW'}
              <span className="hidden font-normal text-white/70 @[10rem]:inline">
                {' · '}
                {ratings === '' || ratings === 'safe' ? 'Safe mode is on' : `${RATING_NAMES[rating!] ?? 'This rating'} is off`}
              </span>
            </span>
            <span className="hidden text-[10px] leading-snug text-white/70 @[10rem]:block">
              Turn on {RATING_NAMES[rating!] ?? 'this rating'} in Settings to see it unblurred
            </span>
          </span>
        </span>
      )}
    </div>
  );
}
