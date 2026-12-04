import { query } from '@/lib/db';
import { swrCached } from '@/lib/swrCache';
import { SHOWCASE_MAX_SUGGESTIVE, SUGGESTIVE_THRESHOLD } from '@/lib/ratingRules';

// Cover art for directory cards (artists, tags): three random posts per tag,
// chosen fresh each day.
//
// Each card starts at a random point in the tag's posts (seeded by the date,
// so every visitor gets the same picks all day and pages stay cacheable) and
// looks at the posts around it. Safe posts are preferred, avoiding suggestive tags and high
// suggestive scores, with at most one image per source artwork (pages of one
// pixiv/X post look alike). A tag with no Safe post there uses its other posts
// instead; cards blur those unless the visitor's rating settings allow them.

/** Posts read around the random starting point. */
export const COVER_SCAN = 300;
/** Safe candidates kept from those before picking three. */
export const COVER_WINDOW = 30;

// Tags that make a Safe post a poor cover (still Safe, but suggestive). A
// preference, never a hard filter.
const RISKY_TAGS = [
  'large_breasts', 'huge_breasts', 'cleavage', 'nipples', 'covered_nipples', 'swimsuit', 'bikini',
  'one-piece_swimsuit', 'underwear', 'panties', 'pantyshot', 'bra', 'lingerie', 'thong', 'ass', 'ass_focus',
  'breast_focus', 'nude', 'completely_nude', 'bottomless', 'topless', 'spread_legs', 'playboy_bunny', 'leotard',
  'highleg', 'sideboob', 'underboob', 'groin', 'cameltoe', 'garter_straps', 'fishnets', 'skirt_lift', 'bondage',
  'partially_visible_vulva', 'sexually_suggestive', 'crotch', 'see-through',
];

export async function riskyTagIds(): Promise<number[]> {
  return swrCached('covers:risky-tag-ids:v1', { freshSeconds: 86400, maxAgeSeconds: 7 * 86400 }, async () => {
    const res = await query<{ id: number }>(`SELECT id FROM tags WHERE name = ANY($1)`, [RISKY_TAGS]);
    return res.rows.map((r) => r.id);
  });
}

// Source links that point at one page of a multi-page post (pixiv _p2, X /photo/2)
const PAGE_SUFFIX = `(_p[0-9]+(_master[0-9]+|_square[0-9]+)?(\\.[A-Za-z0-9]+)?|/photo/[0-9]+)(\\?.*)?$`;

/** Today's seed (UTC date), so covers change daily and are the same for everyone. */
export function coverSeed(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/** The posts around a random point in the tag (wrapping round to the start). */
function candidates(rowAlias: string, gate = ''): string {
  return `(
    SELECT u.image_id FROM (
      (SELECT image_id FROM image_tags WHERE ${gate} tag_id = ${rowAlias}.id AND image_id >= piv.pivot ORDER BY image_id LIMIT ${COVER_SCAN})
      UNION ALL
      (SELECT image_id FROM image_tags WHERE ${gate} tag_id = ${rowAlias}.id AND image_id < piv.pivot ORDER BY image_id LIMIT ${COVER_SCAN})
    ) u
    ORDER BY (u.image_id < piv.pivot), u.image_id
    LIMIT ${COVER_SCAN}
  )`;
}

/**
 * LATERAL joins adding covers for each row of `rowAlias` (its tag id column is
 * `rowAlias.id`). `riskyParam` is the `$n` placeholder holding riskyTagIds().
 * Select:
 *   COALESCE(c.thumbs, f.thumbs) AS thumbs,
 *   CASE WHEN c.thumbs IS NULL THEN f.worst WHEN c.risky THEN 'sensitive' END AS nsfw_rating
 */
export function coverJoins(rowAlias: string, riskyParam: string, seed = coverSeed()): string {
  // Only digits and dashes reach the SQL
  const day = seed.replace(/[^0-9-]/g, '');
  const rand = (expr: string) => `(hashtext(${expr} || ':${day}')::bigint & 2147483647)`;
  return `
    LEFT JOIN LATERAL (
      SELECT m.lo + ${rand(`${rowAlias}.id::text`)} % (m.hi - m.lo + 1) AS pivot
      FROM (SELECT MIN(image_id) AS lo, MAX(image_id) AS hi FROM image_tags WHERE tag_id = ${rowAlias}.id) m
    ) piv ON TRUE
    LEFT JOIN LATERAL (
      SELECT array_agg(x.thumbnail_url ORDER BY x.risky, x.bucket, x.shuffle) AS thumbs,
             -- every pick has a suggestive tag: Safe, but shown blurred like Sensitive
             bool_and(x.risky) AS risky
      FROM (
        SELECT d.thumbnail_url, d.risky, d.bucket, d.shuffle FROM (
          SELECT DISTINCT ON (z.work) z.* FROM (
            SELECT i.thumbnail_url,
                   EXISTS (SELECT 1 FROM image_tags r WHERE r.image_id = cand.image_id AND r.tag_id = ANY(${riskyParam}::int[]) AND r.tag_id <> ${rowAlias}.id) AS risky,
                   -- borderline suggestive scores last; plainly fine and not-yet-checked count the same
                   CASE WHEN (i.metadata->>'suggestive') IS NULL OR (i.metadata->>'suggestive')::float8 < ${SHOWCASE_MAX_SUGGESTIVE} THEN 0 ELSE 1 END AS bucket,
                   ${rand('cand.image_id::text')} AS shuffle,
                   CASE
                     WHEN COALESCE(NULLIF(i.source, ''), i.metadata->>'source', '') ~ '${PAGE_SUFFIX}'
                       THEN regexp_replace(COALESCE(NULLIF(i.source, ''), i.metadata->>'source'), '${PAGE_SUFFIX}', '')
                     ELSE i.id::text
                   END AS work
            FROM ${candidates(rowAlias)} cand
            JOIN images i ON i.id = cand.image_id
            WHERE i.deleted = FALSE AND i.unlisted = FALSE AND i.rating = 'safe'
              AND ((i.metadata->>'suggestive') IS NULL OR (i.metadata->>'suggestive')::float8 < ${SUGGESTIVE_THRESHOLD})
            LIMIT ${COVER_WINDOW}
          ) z
          ORDER BY z.work, z.risky, z.bucket, z.shuffle
        ) d
        ORDER BY d.risky, d.bucket, d.shuffle
        LIMIT 3
      ) x
    ) c ON TRUE
    -- No usable Safe post: the tag's other posts, mildest first (shown blurred
    -- unless the visitor allows that rating)
    LEFT JOIN LATERAL (
      SELECT array_agg(y.thumbnail_url ORDER BY y.severity, y.shuffle) AS thumbs,
             (ARRAY['sensitive', 'questionable', 'explicit'])[MAX(y.severity)] AS worst
      FROM (
        SELECT i.thumbnail_url,
               CASE i.rating WHEN 'sensitive' THEN 1 WHEN 'questionable' THEN 2 ELSE 3 END AS severity,
               ${rand('cand.image_id::text')} AS shuffle
        FROM ${candidates(rowAlias, 'c.thumbs IS NULL AND')} cand
        JOIN images i ON i.id = cand.image_id
        WHERE i.deleted = FALSE AND i.unlisted = FALSE AND i.rating <> 'safe'
        ORDER BY 2, 3
        LIMIT 3
      ) y
    ) f ON TRUE`;
}
