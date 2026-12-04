import { Palette } from 'lucide-react';
import NsfwBlur from '@/components/NsfwBlur';
import { cn } from '@/lib/utils';

/**
 * Up to three cover thumbnails for a directory card: one large, two stacked.
 * Covers that aren't Safe (a tag with no Safe posts) are blurred unless the
 * visitor's rating settings allow them; no covers shows a placeholder.
 */
export default function CoverMosaic({
  thumbs,
  alt,
  rating = null,
  placeholder,
}: {
  thumbs: string[];
  alt: string;
  /** The most explicit rating among the covers when they aren't Safe. */
  rating?: string | null;
  placeholder?: React.ReactNode;
}) {
  if (thumbs.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-violet-500/25 via-fuchsia-500/10 to-transparent">
        {placeholder ?? <Palette className="h-8 w-8 text-violet-300/60" aria-hidden />}
      </div>
    );
  }
  const [a, b, c] = thumbs;
  /* eslint-disable @next/next/no-img-element */
  const grid = (
    <div className={cn('grid h-full w-full gap-0.5', thumbs.length >= 2 ? 'grid-cols-[2fr_1fr]' : 'grid-cols-1')}>
      <img
        src={a}
        alt={alt}
        loading="lazy"
        decoding="async"
        className="h-full w-full object-cover text-transparent transition-transform duration-500 group-hover:scale-105"
      />
      {b && (
        <div className={cn('grid gap-0.5', c ? 'grid-rows-2' : 'grid-rows-1')}>
          <img src={b} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover text-transparent" />
          {c && <img src={c} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover text-transparent" />}
        </div>
      )}
    </div>
  );
  /* eslint-enable @next/next/no-img-element */
  return rating && rating !== 'safe' ? <NsfwBlur rating={rating}>{grid}</NsfwBlur> : grid;
}
