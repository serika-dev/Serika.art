// Builds the /api/images query string for the posts grid. Shared by the client
// (PostsPageClient) and the server-rendered first page (app/posts/page.tsx) so
// the server can tell whether the data it rendered matches what the client
// would have fetched.
import { normalizeRatingPreference, normalizeRatings } from '@/lib/contentFilters';

export const DEFAULT_POSTS_PER_PAGE = 24;
export const RATINGS_COOKIE = 'serika_ratings2';
/** Saved before the sensitive rating existed; read when there is no RATINGS_COOKIE. */
export const LEGACY_RATINGS_COOKIE = 'serika_ratings';

export function buildImagesQuery({
  page,
  limit,
  sort,
  tags,
  ratings,
  hideAI,
  uploader,
}: {
  page: number;
  limit: number;
  sort: string;
  tags: string[];
  ratings: string[];
  hideAI: boolean;
  uploader: string;
}): string {
  const tagsParam = tags.length ? `&tags=${tags.map((t) => encodeURIComponent(t)).join(',')}` : '';
  const hideAIParam = hideAI ? '&hideAI=true' : '';
  const uploaderParam = uploader ? `&username=${encodeURIComponent(uploader)}` : '';
  return `page=${page}&limit=${limit}&sort=${sort}${tagsParam}&ratings=${ratings.join(',')}${hideAIParam}${uploaderParam}`;
}

function decodeCookie(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Same parsing as lib/ratingPreferences getRatingsFromCookie, for raw cookie
 * values. The legacy cookie was saved before the sensitive rating existed.
 */
export function parseRatingsCookie(value: string | undefined, legacyValue?: string | undefined): string[] {
  if (value) return normalizeRatings(decodeCookie(value).split(','), ['safe']);
  if (legacyValue) return normalizeRatingPreference(decodeCookie(legacyValue).split(','), ['safe']);
  return ['safe'];
}
