import { importQuery } from '@/lib/db';
import type { Rating } from '@/lib/contentFilters';
import type { RatingScores } from '@/lib/autotagger';
import { AUTO_RAISE, raisedRating } from '@/lib/ratingRules';

export { raisedRating, isShowcaseSafe, SHOWCASE_SAFE_SCORE, RAISE_BELOW_SAFE_SCORE } from '@/lib/ratingRules';

// Second opinion on "safe": the tagger's rating confidence is stored on every
// post it looks at (metadata.ratingScores), and a post rated safe that the
// tagger finds clearly suggestive is moved to sensitive (or higher). Uploaders
// often pick "safe" for anything that isn't explicit; this catches that
// without lists of tags or images. Ratings are only ever raised automatically,
// and a post is checked once, so a moderator's correction sticks.

/** Store the tagger's rating scores on a post and raise its rating if needed. Returns the new rating, if it changed. */
export async function recordRatingScores(imageId: number, scores: RatingScores | null): Promise<Rating | null> {
  const res = await importQuery<{ rating: Rating }>(
    `SELECT rating FROM images WHERE id = $1`,
    [imageId]
  );
  const current = res.rows[0]?.rating;
  if (!current) return null;
  const raised = AUTO_RAISE ? raisedRating(current, scores) : null;
  await importQuery(
    `UPDATE images
     SET metadata = COALESCE(metadata, '{}'::jsonb)
           || jsonb_build_object('ratingScores', $2::jsonb, 'ratingCheckedAt', NOW())
           || CASE WHEN $3::text IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('ratingRaisedFrom', rating) END,
         rating = COALESCE($3::text, rating),
         updated_at = CASE WHEN $3::text IS NULL THEN updated_at ELSE NOW() END
     WHERE id = $1`,
    [imageId, JSON.stringify(scores ?? {}), raised]
  );
  return raised;
}
