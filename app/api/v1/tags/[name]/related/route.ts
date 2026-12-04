import { NextRequest } from 'next/server';
import { query } from '@/lib/db';
import { validateApiKey, apiResponse, apiError } from '@/lib/apiAuth';
import { intParam } from '@/lib/apiPosts';
import { swr } from '@/lib/apiCache';

// Co-occurrence is measured on the tag's newest public posts, which bounds the
// work whatever the tag (1girl has millions of posts)
const SAMPLE = 1000;

// GET /api/v1/tags/:name/related - tags that most often appear together with this one
export async function GET(request: NextRequest, { params }: { params: Promise<{ name: string }> }) {
  try {
    const validation = await validateApiKey(request, ['tags:read']);
    if (!validation.valid) return apiError(validation.error!, validation.statusCode!, 'UNAUTHORIZED');

    const name = (await params).name.toLowerCase().trim();
    const limit = intParam(request.nextUrl.searchParams.get('limit'), 25, { max: 100 });
    const tag = (await query(`SELECT id, name, type, count FROM tags WHERE name = $1`, [name])).rows[0];
    if (!tag) return apiError('Tag not found', 404, 'NOT_FOUND');

    const data = await swr(`api:v1:tag-related:${tag.id}`, 3600, async () => {
      const res = await query(
        `WITH sample AS (
           SELECT it.image_id FROM image_tags it
           JOIN images i ON i.id = it.image_id AND i.deleted = FALSE AND i.unlisted = FALSE
           WHERE it.tag_id = $1
           ORDER BY it.image_id DESC
           LIMIT ${SAMPLE}
         ),
         total AS (SELECT COUNT(*)::int AS n FROM sample)
         SELECT t.name, t.type, t.count, COUNT(*)::int AS together, (SELECT n FROM total) AS sample_size
         FROM image_tags it2
         JOIN sample s ON s.image_id = it2.image_id
         JOIN tags t ON t.id = it2.tag_id
         WHERE it2.tag_id <> $1
         GROUP BY t.id
         ORDER BY together DESC
         LIMIT 100`,
        [tag.id]
      );
      const sampleSize = res.rows[0]?.sample_size ?? 0;
      return {
        sample_size: sampleSize,
        related: res.rows.map((r) => ({
          name: r.name,
          type: r.type,
          count: r.count,
          together: r.together,
          frequency: sampleSize ? Math.round((r.together / sampleSize) * 1000) / 1000 : 0,
        })),
      };
    });

    return apiResponse({
      tag: { name: tag.name, type: tag.type, count: tag.count },
      sample_size: data.sample_size,
      related: data.related.slice(0, limit),
    });
  } catch (error) {
    console.error('API v1 related tags error:', error);
    return apiError('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
