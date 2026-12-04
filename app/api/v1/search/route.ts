import { NextRequest } from 'next/server';
import { query as dbQuery } from '@/lib/db';
import { validateApiKey, apiResponse, apiError } from '@/lib/apiAuth';
import { publicImageFilter, ratingFilter } from '@/lib/contentFilters';
import { swr } from '@/lib/apiCache';

type SearchResults = {
  images?: unknown[];
  tags?: unknown[];
  users?: unknown[];
};

async function searchImages(text: string, ratings: string[], limit: number) {
  // Find matching tags first (trigram index on tags.name)
  const matchingTagsResult = await dbQuery(`SELECT id FROM tags WHERE name ILIKE $1 LIMIT 100`, [`%${text}%`]);
  const tagIds = matchingTagsResult.rows.map((t) => t.id);

  const whereClauses: string[] = [publicImageFilter()];
  const queryParams: unknown[] = [];
  let paramIndex = 1;

  // Match by tag, description or username
  const orClauses: string[] = [];
  if (tagIds.length > 0) {
    orClauses.push(`i.id IN (SELECT image_id FROM image_tags WHERE tag_id = ANY($${paramIndex}))`);
    queryParams.push(tagIds);
    paramIndex++;
  }
  orClauses.push(`i.description ILIKE $${paramIndex}`);
  queryParams.push(`%${text}%`);
  paramIndex++;
  orClauses.push(`i.username ILIKE $${paramIndex}`);
  queryParams.push(`%${text}%`);
  paramIndex++;
  whereClauses.push(`(${orClauses.join(' OR ')})`);

  const rFilter = ratingFilter(ratings, paramIndex);
  if (rFilter) {
    whereClauses.push(`i.${rFilter.clause}`);
    queryParams.push(...rFilter.params);
    paramIndex += rFilter.params.length;
  }

  const imagesResult = await dbQuery(
    `SELECT i.id, i.sequential_id, i.url, i.thumbnail_url, i.width, i.height, i.rating, i.upvotes, i.views
     FROM images i
     WHERE ${whereClauses.join(' AND ')}
     ORDER BY i.upvotes DESC
     LIMIT $${paramIndex}`,
    [...queryParams, limit]
  );
  const images = imagesResult.rows;
  if (images.length === 0) return [];

  const tagsResult = await dbQuery(
    `SELECT it.image_id, t.name
     FROM image_tags it
     JOIN tags t ON t.id = it.tag_id
     WHERE it.image_id = ANY($1)`,
    [images.map((img) => img.id)]
  );
  const tagsByImage = new Map<number, string[]>();
  for (const row of tagsResult.rows) {
    const list = tagsByImage.get(row.image_id) || [];
    list.push(row.name);
    tagsByImage.set(row.image_id, list);
  }

  return images.map((img) => ({
    id: String(img.id),
    dbid: String(img.id),
    post_id: img.sequential_id,
    url: img.url,
    thumbnail_url: img.thumbnail_url,
    width: img.width,
    height: img.height,
    rating: img.rating,
    tags: (tagsByImage.get(img.id) || []).slice(0, 5),
    stats: { upvotes: img.upvotes || 0, views: img.views || 0 },
  }));
}

async function searchTags(text: string, limit: number) {
  const tagsResult = await dbQuery(
    `SELECT id, name, type, count FROM tags WHERE name ILIKE $1 ORDER BY count DESC LIMIT $2`,
    [`%${text}%`, limit]
  );
  return tagsResult.rows.map((tag) => ({ id: String(tag.id), name: tag.name, type: tag.type, count: tag.count || 0 }));
}

async function searchUsers(text: string, limit: number) {
  const usersResult = await dbQuery(
    `SELECT id, username, avatar_url, rank FROM users WHERE username ILIKE $1 LIMIT $2`,
    [`%${text}%`, limit]
  );
  return usersResult.rows.map((user) => ({
    id: user.id,
    username: user.username,
    avatar_url: user.avatar_url || null,
    rank: user.rank,
  }));
}

// GET /api/v1/search - Search across images, tags, and users
export async function GET(request: NextRequest) {
  try {
    const validation = await validateApiKey(request, ['images:read'], 'search');
    if (!validation.valid) {
      return apiError(validation.error!, validation.statusCode!, 'UNAUTHORIZED');
    }

    const searchParams = request.nextUrl.searchParams;
    const query = searchParams.get('q');
    const type = searchParams.get('type') || 'all'; // all, images, tags, users
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') || '10') || 10));
    const ratings = searchParams.get('ratings')?.split(',').filter(Boolean) || [];

    if (!query || query.length < 2) {
      return apiError('Query must be at least 2 characters', 400, 'INVALID_QUERY');
    }
    const text = query;

    // The three sections run side by side, and identical searches share one
    // answer for two minutes
    const key = `api:v1:search:${type}:${limit}:${[...ratings].sort().join(',')}:${text.toLowerCase().slice(0, 200)}`;
    const results = await swr<SearchResults>(key, 120, async () => {
      const want = (t: string) => type === 'all' || type === t;
      const [images, tags, users] = await Promise.all([
        want('images') ? searchImages(text, ratings, limit) : undefined,
        want('tags') ? searchTags(text, limit) : undefined,
        want('users') ? searchUsers(text, limit) : undefined,
      ]);
      return {
        ...(images && { images }),
        ...(tags && { tags }),
        ...(users && { users }),
      };
    });

    return apiResponse(results, { query, type });
  } catch (error) {
    console.error('API v1 search error:', error);
    return apiError('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
