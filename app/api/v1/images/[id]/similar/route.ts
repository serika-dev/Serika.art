import { NextRequest } from 'next/server';
import { query } from '@/lib/db';
import { validateApiKey, apiResponse, apiError } from '@/lib/apiAuth';
import { swr } from '@/lib/apiCache';

// How the candidates are found. Joining on every shared tag would walk millions
// of rows for tags like 1girl, so only the source's rarest tags are used (they
// say the most about it) and each contributes its newest posts, which bounds
// the work to TAGS × PER_TAG rows whatever the tags are.
const TAGS = 10;
const PER_TAG = 1000;
// Tags on more posts than this match nearly everything and are skipped
const MAX_TAG_COUNT = 500_000;

type SimilarRow = {
  id: number;
  sequential_id: number;
  url: string;
  thumbnail_url: string;
  width: number;
  height: number;
  rating: string;
  is_ai_generated: boolean;
  upvotes: number;
  downvotes: number;
  favorites: number;
  views: number;
  shared_tags: string;
};

// GET /api/v1/images/:id/similar - Get similar images based on tags
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const validation = await validateApiKey(request, ['images:read'], 'similar');
    if (!validation.valid) {
      return apiError(validation.error!, validation.statusCode!, 'UNAUTHORIZED');
    }

    const { id } = await params;
    const searchParams = request.nextUrl.searchParams;
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') || '10') || 10));

    const imageId = parseInt(id, 10);
    if (isNaN(imageId)) {
      return apiError('Invalid image ID format', 400, 'INVALID_ID');
    }

    // Find the source image to check existence and rating
    const sourceImageResult = await query(
      `SELECT rating FROM images WHERE id = $1 AND deleted = FALSE AND unlisted = FALSE`,
      [imageId]
    );

    if (sourceImageResult.rows.length === 0) {
      return apiError('Image not found', 404, 'NOT_FOUND');
    }

    const rating: string = sourceImageResult.rows[0].rating;

    // Similar posts barely change; share the answer for an hour
    const data = await swr(`api:v1:similar:${imageId}:${limit}`, 3600, async () => {
      const similarResult = await query<SimilarRow>(
        `WITH src AS (
           SELECT t.id
           FROM image_tags it
           JOIN tags t ON t.id = it.tag_id
           WHERE it.image_id = $1 AND t.count BETWEEN 2 AND ${MAX_TAG_COUNT}
           ORDER BY t.count ASC
           LIMIT ${TAGS}
         ),
         cand AS (
           SELECT c.image_id, COUNT(*) AS shared_tags
           FROM src
           CROSS JOIN LATERAL (
             SELECT x.image_id FROM image_tags x
             WHERE x.tag_id = src.id AND x.image_id <> $1
             ORDER BY x.image_id DESC
             LIMIT ${PER_TAG}
           ) c
           GROUP BY c.image_id
         )
         SELECT i.id, i.sequential_id, i.url, i.thumbnail_url, i.width, i.height, i.rating,
                i.is_ai_generated, i.upvotes, i.downvotes, i.favorites, i.views, cand.shared_tags
         FROM cand
         JOIN images i ON i.id = cand.image_id
         WHERE i.deleted = FALSE AND i.unlisted = FALSE AND i.rating = $2
         ORDER BY cand.shared_tags DESC, i.upvotes DESC
         LIMIT $3`,
        [imageId, rating, limit]
      );

      const similarImages = similarResult.rows;
      if (similarImages.length === 0) return { similar: [], count: 0 };

      // Fetch tags in one batch
      const tagsResult = await query(
        `SELECT it.image_id, t.name, t.type
         FROM image_tags it
         JOIN tags t ON t.id = it.tag_id
         WHERE it.image_id = ANY($1)`,
        [similarImages.map((img) => img.id)]
      );

      const tagsByImage = new Map<number, { name: string; type: string }[]>();
      for (const row of tagsResult.rows) {
        const list = tagsByImage.get(row.image_id) || [];
        list.push({ name: row.name, type: row.type });
        tagsByImage.set(row.image_id, list);
      }

      const similar = similarImages.map((img) => ({
        id: String(img.id),
        dbid: String(img.id),
        post_id: img.sequential_id,
        sequential_id: img.sequential_id,
        url: img.url,
        thumbnail_url: img.thumbnail_url,
        width: img.width,
        height: img.height,
        rating: img.rating,
        is_ai_generated: img.is_ai_generated || false,
        shared_tags: parseInt(img.shared_tags, 10),
        tags: (tagsByImage.get(img.id) || []).slice(0, 10),
        stats: {
          upvotes: img.upvotes || 0,
          downvotes: img.downvotes || 0,
          favorites: img.favorites || 0,
          views: img.views || 0,
        },
      }));
      return { similar, count: similar.length };
    });

    return apiResponse({ source_id: id, ...data });
  } catch (error) {
    console.error('API Error:', error);
    return apiError('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
