import { NextRequest } from 'next/server';
import { query } from '@/lib/db';
import { validateApiKey, apiResponse, apiError } from '@/lib/apiAuth';
import { publicImageFilter } from '@/lib/contentFilters';
import { swr } from '@/lib/apiCache';

// Below this many posts it is cheapest to read every post with the tag and
// sort them; above it, walk the most-upvoted posts and stop at the first 5
// with the tag. (Either way round, the wrong choice can take tens of seconds.)
const SMALL_TAG = 20_000;

// GET /api/v1/tags/[name] - Get tag details
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const validation = await validateApiKey(request, ['tags:read']);
    if (!validation.valid) {
      return apiError(validation.error!, validation.statusCode!, 'UNAUTHORIZED');
    }

    const { name } = await params;
    const tagName = name.toLowerCase().trim();

    const tagResult = await query(`SELECT id, name, type, count, created_at FROM tags WHERE name = $1`, [tagName]);

    if (tagResult.rows.length === 0) {
      return apiError('Tag not found', 404, 'NOT_FOUND');
    }

    const tag = tagResult.rows[0];
    const count = Number(tag.count) || 0;

    const samples = await swr(`api:v1:tag-samples:${tag.id}`, 1800, async () => {
      const sql =
        count <= SMALL_TAG
          ? `WITH tagged AS MATERIALIZED (
               SELECT image_id FROM image_tags WHERE tag_id = $1 LIMIT ${SMALL_TAG * 2}
             )
             SELECT i.id, i.thumbnail_url, i.url, i.rating
             FROM tagged JOIN images i ON i.id = tagged.image_id
             WHERE i.rating = 'safe' AND i.${publicImageFilter()}
             ORDER BY i.upvotes DESC
             LIMIT 5`
          : `SELECT i.id, i.thumbnail_url, i.url, i.rating
             FROM images i
             WHERE i.rating = 'safe' AND i.${publicImageFilter()}
               AND EXISTS (SELECT 1 FROM image_tags it WHERE it.image_id = i.id AND it.tag_id = $1)
             ORDER BY i.upvotes DESC
             LIMIT 5`;
      const res = await query(sql, [tag.id]);
      return res.rows.map((img) => ({
        id: String(img.id),
        thumbnail_url: img.thumbnail_url || img.url,
        rating: img.rating,
      }));
    });

    return apiResponse({
      id: String(tag.id),
      name: tag.name,
      type: tag.type,
      // The stored counter (kept up to date on every tag change). Counting
      // live took 45 s+ for tags on millions of posts.
      count,
      created_at: tag.created_at,
      sample_images: samples,
    });
  } catch (error) {
    console.error('API v1 tag detail error:', error);
    return apiError('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
