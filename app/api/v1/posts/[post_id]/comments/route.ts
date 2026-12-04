import { NextRequest } from 'next/server';
import { query } from '@/lib/db';
import { validateApiKey, apiResponse, apiError } from '@/lib/apiAuth';
import { findVisibleImage, intParam } from '@/lib/apiPosts';

// GET /api/v1/posts/:post_id/comments - a post's comments, cursor-paged by comment id
export async function GET(request: NextRequest, { params }: { params: Promise<{ post_id: string }> }) {
  try {
    const validation = await validateApiKey(request, ['comments:read'], 'comments');
    if (!validation.valid) return apiError(validation.error!, validation.statusCode!, 'UNAUTHORIZED');

    const postId = parseInt((await params).post_id, 10);
    if (!Number.isInteger(postId) || postId < 1) return apiError('post_id must be a positive number', 400, 'INVALID_ID');

    const sp = request.nextUrl.searchParams;
    const limit = intParam(sp.get('limit'), 50, { max: 100 });
    const newest = sp.get('order') === 'newest';
    const cursor = sp.get('cursor') === null ? null : intParam(sp.get('cursor'), 0, { min: 0 });

    const image = await findVisibleImage('post_id', postId, validation.apiKey!.user_id);
    if (!image) return apiError('Post not found', 404, 'NOT_FOUND');

    const res = await query(
      `SELECT c.id, c.user_id, c.username, c.avatar_url, c.rank, c.content, c.parent_id, c.as_artist,
              t.name AS artist_tag, c.created_at, c.updated_at
       FROM comments c
       LEFT JOIN tags t ON t.id = c.artist_tag_id
       WHERE c.image_id = $1 ${cursor !== null ? `AND c.id ${newest ? '<' : '>'} $3` : ''}
       ORDER BY c.id ${newest ? 'DESC' : 'ASC'}
       LIMIT $2`,
      cursor !== null ? [image.id, limit, cursor] : [image.id, limit]
    );

    const comments = res.rows.map((c) => ({
      id: c.id,
      post_id: image.sequential_id,
      parent_id: c.parent_id ?? null,
      body: c.content,
      user: { id: c.user_id, username: c.username, avatar_url: c.avatar_url || null, rank: c.rank || 'user' },
      as_artist: c.as_artist ? c.artist_tag ?? true : false,
      created_at: c.created_at,
      updated_at: c.updated_at,
    }));
    return apiResponse(comments, {
      pagination: { limit, order: newest ? 'newest' : 'oldest', next_cursor: comments.length === limit ? comments[comments.length - 1].id : null },
    });
  } catch (error) {
    console.error('API v1 post comments error:', error);
    return apiError('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
