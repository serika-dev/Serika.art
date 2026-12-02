// Danbooru's four levels, mildest first: safe (Danbooru "general"), sensitive
// (suggestive, not explicit), questionable, explicit. Until 2026-12 sensitive
// posts were filed as safe.
export const VALID_RATINGS = ['safe', 'sensitive', 'questionable', 'explicit'] as const;

export type Rating = (typeof VALID_RATINGS)[number];

export const DEFAULT_RATINGS: Rating[] = ['safe'];

const validRatingSet = new Set<string>(VALID_RATINGS);

export function isRating(value: unknown): value is Rating {
  return typeof value === 'string' && validRatingSet.has(value);
}

/** Valid ratings in their usual order (mildest first). */
export function normalizeRatings(
  ratings: string[],
  fallback: Rating[] = DEFAULT_RATINGS
): Rating[] {
  const chosen = new Set(ratings.filter(isRating));
  const validRatings = VALID_RATINGS.filter((r) => chosen.has(r));
  return validRatings.length > 0 ? validRatings : fallback;
}

/**
 * A viewer's saved rating preference. Anyone who shows questionable or explicit
 * posts also sees sensitive ones: preferences saved before sensitive existed had
 * those posts under safe.
 */
export function normalizeRatingPreference(
  ratings: string[],
  fallback: Rating[] = DEFAULT_RATINGS
): Rating[] {
  const chosen = normalizeRatings(ratings, fallback);
  return chosen.includes('questionable') || chosen.includes('explicit')
    ? normalizeRatings([...chosen, 'sensitive'])
    : chosen;
}

/**
 * Build a SQL WHERE fragment for rating filtering.
 * Returns { clause: string; params: any[] } or null if no filter needed.
 */
export function ratingFilter(
  ratings: string[],
  paramOffset: number = 1
): { clause: string; params: any[] } | null {
  const normalizedRatings = normalizeRatings(ratings);

  if (normalizedRatings.length === VALID_RATINGS.length) {
    return null; // no filter needed
  }

  const placeholders = normalizedRatings.map(
    (_, i) => `$${paramOffset + i}`
  );
  return {
    clause: `rating = ANY(ARRAY[${placeholders.join(',')}])`,
    params: normalizedRatings,
  };
}

/**
 * SQL WHERE fragment for public (non-deleted, non-unlisted) images.
 */
export function publicImageFilter(): string {
  return `deleted = FALSE AND unlisted = FALSE`;
}
