import type { Rating } from '@/lib/contentFilters';

// The rules behind lib/ratingCheck.ts, kept free of database imports.

type RatingScores = Record<Rating, number>;

/** Below this "safe" confidence the tagger's own pick replaces a safe rating. */
export const RAISE_BELOW_SAFE_SCORE = parseFloat(process.env.RATING_CHECK_RAISE_BELOW || '0.5');

/**
 * Whether stored posts are raised automatically. Off: the WD tagger learned
 * Danbooru's ratings, whose "sensitive" also covers comic pages, fights and
 * kisses, so it can't tell suggestive art apart on its own. Scores are still
 * stored and shown as a suggestion on upload.
 */
export const AUTO_RAISE = process.env.RATING_AUTO_RAISE === 'true';

/**
 * The rating the tagger suggests for a new post: the same rule that raises a
 * safe post after upload, so the upload form, auto_tag uploads and the check
 * afterwards always agree.
 */
export function suggestedRating(scores: RatingScores | null): Rating | null {
  if (!scores) return null;
  return raisedRating('safe', scores) ?? 'safe';
}

/**
 * Sign-in artwork and other showcase spots only use posts at least this sure to
 * be safe. Plainly safe art mostly scores 0.75–0.9 with WD v3; around 0.5 is
 * where a little cleavage or a short skirt sits.
 */
export const SHOWCASE_SAFE_SCORE = parseFloat(process.env.SHOWCASE_SAFE_SCORE || '0.75');

/**
 * What a post rated `current` should become given the tagger's scores, or null
 * to leave it. Only safe posts are raised; questionable/explicit need the
 * tagger to be fairly sure (≥ 0.6 together), otherwise it becomes sensitive.
 */
export function raisedRating(current: Rating, scores: RatingScores | null): Rating | null {
  if (current !== 'safe' || !scores) return null;
  if (scores.safe >= RAISE_BELOW_SAFE_SCORE) return null;
  const unsafe = scores.sensitive + scores.questionable + scores.explicit;
  if (unsafe <= scores.safe) return null;
  if (scores.explicit >= 0.6) return 'explicit';
  if (scores.questionable + scores.explicit >= 0.6) return 'questionable';
  return 'sensitive';
}

/** True when the tagger is sure enough the post is plainly safe for a showcase spot. */
export function isShowcaseSafe(scores: Partial<RatingScores> | null | undefined): boolean {
  return typeof scores?.safe === 'number' && scores.safe >= SHOWCASE_SAFE_SCORE;
}
