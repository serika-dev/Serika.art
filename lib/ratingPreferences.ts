// Cookie-based rating preferences management
import { normalizeRatings, isRating, type Rating } from '@/lib/contentFilters';
import { parseRatingsCookie, RATINGS_COOKIE, LEGACY_RATINGS_COOKIE } from '@/lib/postsQuery';

export type { Rating };

const DEFAULT_RATINGS: Rating[] = ['safe'];

function readCookie(name: string): string | undefined {
  for (const cookie of document.cookie.split(';')) {
    const [key, value] = cookie.trim().split('=');
    if (key === name && value) return value;
  }
  return undefined;
}

// Get ratings from cookie
export function getRatingsFromCookie(): Rating[] {
  if (typeof document === 'undefined') return DEFAULT_RATINGS;
  return normalizeRatings(parseRatingsCookie(readCookie(RATINGS_COOKIE), readCookie(LEGACY_RATINGS_COOKIE)), DEFAULT_RATINGS);
}

// Set ratings cookie (expires in 1 year)
export function setRatingsCookie(ratings: Rating[]): void {
  if (typeof document === 'undefined') return;

  const validRatings = normalizeRatings(ratings.filter(isRating), []);
  if (validRatings.length === 0) return;

  const expires = new Date();
  expires.setFullYear(expires.getFullYear() + 1);

  document.cookie = `${RATINGS_COOKIE}=${encodeURIComponent(validRatings.join(','))};expires=${expires.toUTCString()};path=/;SameSite=Lax`;
}

// Toggle a rating and return new ratings array (in the usual order)
export function toggleRating(currentRatings: Rating[], rating: Rating): Rating[] {
  const newRatings = currentRatings.includes(rating)
    ? currentRatings.filter((r) => r !== rating)
    : [...currentRatings, rating];
  // Must keep at least one rating
  return newRatings.length === 0 ? currentRatings : normalizeRatings(newRatings);
}
