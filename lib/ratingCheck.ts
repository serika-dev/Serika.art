import { importQuery } from '@/lib/db';
import type { Rating } from '@/lib/contentFilters';
import type { RatingScores } from '@/lib/autotagger';
import { AUTO_RAISE, raisedRating } from '@/lib/ratingRules';

export { raisedRating, isShowcaseSafe, SHOWCASE_SAFE_SCORE, SUGGESTIVE_THRESHOLD } from '@/lib/ratingRules';

// Second opinion on "safe": the autotagger's scores are stored on every post it
// looks at (metadata.ratingScores from the WD tagger, metadata.suggestive from
// CLIP), and a post rated safe that CLIP finds suggestive is moved to
// sensitive. Uploaders often pick "safe" for anything that isn't explicit; this
// catches that without lists of tags or images. Ratings are only ever raised
// automatically (ratingRaisedFrom keeps the old one), and a post is checked
// once, so a moderator's correction sticks.

/** Store the autotagger's scores on a post and raise its rating if needed. Returns the new rating, if it changed. */
export async function recordRatingScores(
  imageId: number,
  scores: RatingScores | null,
  suggestive: number | null
): Promise<Rating | null> {
  const res = await importQuery<{ rating: Rating }>(`SELECT rating FROM images WHERE id = $1`, [imageId]);
  const current = res.rows[0]?.rating;
  if (!current) return null;
  const raised = AUTO_RAISE ? raisedRating(current, suggestive) : null;
  await importQuery(
    `UPDATE images
     SET metadata = COALESCE(metadata, '{}'::jsonb)
           || CASE WHEN $2::jsonb IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('ratingScores', $2::jsonb, 'ratingCheckedAt', NOW()) END
           || CASE WHEN $4::float8 IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('suggestive', ROUND($4::numeric, 4), 'suggestiveCheckedAt', NOW()) END
           || CASE WHEN $3::text IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('ratingRaisedFrom', rating, 'ratingRaisedBy', 'suggestive') END,
         rating = COALESCE($3::text, rating),
         updated_at = CASE WHEN $3::text IS NULL THEN updated_at ELSE NOW() END
     WHERE id = $1`,
    [imageId, scores ? JSON.stringify(scores) : null, raised, suggestive]
  );
  return raised;
}
