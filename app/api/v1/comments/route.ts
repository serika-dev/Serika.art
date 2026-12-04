import { NextRequest } from 'next/server';
import { query } from '@/lib/db';
import { validateApiKey, apiResponse, apiError } from '@/lib/apiAuth';
import { intParam } from '@/lib/apiPosts';

// GET /api/v1/comments - the latest comments across the site, newest first, on posts the caller can see
export async function GET(request: NextRequest) {
  try {
    const validation = await validateApiKey(request, ['comments:read'], 'comments');
    if (!validation.valid) return apiError(validation.error!, validation.statusCode!, 'UNAUTHORIZED');

    const sp = request.nextUrl.searchParams;
    const limit = intParam(sp.get('limit'), 20, { max: 100 });
    const cursor = sp.get('cursor') === null ? null : intParam(sp.get('cursor'), 0, { min: 0 });

    const res = await query(
      `SELECT c.id, c.user_id, c.username, c.avatar_url, c.rank, c.content, c.parent_id, c.as_artist,
              t.name AS artist_tag, c.created_at, c.updated_at, i.sequential_id, i.thumbnail_url
       FROM comments c
       JOIN images i ON i.id = c.image_id AND i.deleted = FALSE AND i.unlisted = FALSE
       LEFT JOIN tags t ON t.id = c.artist_tag_id
       ${cursor !== null ? 'WHERE c.id < $2' : ''}
       ORDER BY c.id DESC
       LIMIT $1`,
      cursor !== null ? [limit, cursor] : [limit]
    );
    const comments = res.rows.map((c) => ({
      id: c.id,
      post_id: c.sequential_id,
      post_thumbnail_url: c.thumbnail_url,
      parent_id: c.parent_id ?? null,
      body: c.content,
      user: { id: c.user_id, username: c.username, avatar_url: c.avatar_url || null, rank: c.rank || 'user' },
      as_artist: c.as_artist ? c.artist_tag ?? true : false,
      created_at: c.created_at,
      updated_at: c.updated_at,
    }));
    return apiResponse(comments, {
      pagination: { limit, next_cursor: comments.length === limit ? comments[comments.length - 1].id : null },
    });
  } catch (error) {
    console.error('API v1 comments error:', error);
    return apiError('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
