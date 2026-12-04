import { NextRequest } from 'next/server';
import { query } from '@/lib/db';
import { validateApiKey, apiResponse, apiError } from '@/lib/apiAuth';
import { LIST_COLUMNS, intParam, listItem, tagsFor } from '@/lib/apiPosts';

// GET /api/v1/me/favorites - the key owner's favorites, newest first.
// Favorites are private on the site, so there is no endpoint for other people's.
export async function GET(request: NextRequest) {
  try {
    const validation = await validateApiKey(request, ['favorites:read']);
    if (!validation.valid) return apiError(validation.error!, validation.statusCode!, 'UNAUTHORIZED');

    const sp = request.nextUrl.searchParams;
    const limit = intParam(sp.get('limit'), 20, { max: 100 });
    const cursor = sp.get('cursor') === null ? null : intParam(sp.get('cursor'), 0, { min: 0 });
    const userId = validation.apiKey!.user_id;

    const res = await query(
      `SELECT ${LIST_COLUMNS}, f.id AS favorite_id, f.created_at AS favorited_at
       FROM favorites f
       JOIN images i ON i.id = f.image_id
       WHERE f.user_id = $1 AND i.deleted = FALSE AND (i.unlisted = FALSE OR i.user_id = $1)
         ${cursor !== null ? 'AND f.id < $3' : ''}
       ORDER BY f.id DESC
       LIMIT $2`,
      cursor !== null ? [userId, limit, cursor] : [userId, limit]
    );
    const tags = await tagsFor(res.rows.map((r) => r.id));
    const data = res.rows.map((r) => ({ ...listItem(r, tags.get(r.id) || []), favorited_at: r.favorited_at }));
    return apiResponse(data, {
      pagination: { limit, next_cursor: res.rows.length === limit ? res.rows[res.rows.length - 1].favorite_id : null },
    });
  } catch (error) {
    console.error('API v1 me favorites error:', error);
    return apiError('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
