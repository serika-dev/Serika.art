import type { Rating } from '@/lib/contentFilters';

// The rules behind lib/ratingCheck.ts, kept free of database imports.
//
// Two signals come from the autotagger service:
// - ratingScores: the WD tagger's rating confidences. It learned Danbooru's
//   ratings, whose "sensitive" also covers fights, kisses and comic pages, so
//   it is only trusted for questionable/explicit, and for picking showcase art.
// - suggestive: a 0–1 score from CLIP and a small probe trained on Danbooru's
//   general vs questionable posts (autotagger/clip_probe.json). On 176
//   hand-checked posts Danbooru rates "sensitive", 0.65 caught 41 of 51
//   suggestive ones and moved 1 of 89 plainly fine ones.

type RatingScores = Record<Rating, number>;

/** At or above this suggestive score a safe post becomes sensitive. */
export const SUGGESTIVE_THRESHOLD = parseFloat(process.env.SUGGESTIVE_THRESHOLD || '0.65');

/** Whether stored safe posts are moved to sensitive automatically (on unless RATING_AUTO_RAISE=false). */
export const AUTO_RAISE = process.env.RATING_AUTO_RAISE !== 'false';

/**
 * The rating suggested for a new post: questionable/explicit when the WD tagger
 * is fairly sure (≥ 0.6 together), sensitive when CLIP finds it suggestive,
 * otherwise safe. Null when there is nothing to go on.
 */
export function suggestedRating(scores: RatingScores | null, suggestive: number | null = null): Rating | null {
  if (!scores && suggestive === null) return null;
  if (scores) {
    if (scores.explicit >= 0.6) return 'explicit';
    if (scores.questionable + scores.explicit >= 0.6) return 'questionable';
  }
  if (suggestive !== null && suggestive >= SUGGESTIVE_THRESHOLD) return 'sensitive';
  return 'safe';
}

/** How sure the suggestion is, for the upload form's "Suggested: … (90%)". */
export function suggestionConfidence(value: Rating, scores: RatingScores | null, suggestive: number | null): number {
  if (value === 'sensitive') return suggestive ?? 0;
  if (value === 'safe') return suggestive !== null ? 1 - suggestive : scores?.safe ?? 0;
  return scores?.[value] ?? 0;
}

/**
 * What a stored post rated `current` should become, or null to leave it. Only
 * safe posts are moved, and only to sensitive: questionable/explicit stay a
 * human call (or Danbooru's, for imports).
 */
export function raisedRating(current: Rating, suggestive: number | null | undefined): Rating | null {
  if (current !== 'safe' || typeof suggestive !== 'number') return null;
  return suggestive >= SUGGESTIVE_THRESHOLD ? 'sensitive' : null;
}

/**
 * Sign-in artwork and other showcase spots only use posts at least this sure to
 * be safe. Plainly safe art mostly scores 0.75–0.9 with WD v3.
 */
export const SHOWCASE_SAFE_SCORE = parseFloat(process.env.SHOWCASE_SAFE_SCORE || '0.75');
/** ...and with a suggestive score below this (plainly fine art is mostly under 0.05). */
export const SHOWCASE_MAX_SUGGESTIVE = parseFloat(process.env.SHOWCASE_MAX_SUGGESTIVE || '0.2');

/** True when the post is plainly safe enough for a showcase spot. Needs both scores. */
export function isShowcaseSafe(scores: Partial<RatingScores> | null | undefined, suggestive: number | null | undefined): boolean {
  return (
    typeof scores?.safe === 'number' &&
    scores.safe >= SHOWCASE_SAFE_SCORE &&
    typeof suggestive === 'number' &&
    suggestive < SHOWCASE_MAX_SUGGESTIVE
  );
}
