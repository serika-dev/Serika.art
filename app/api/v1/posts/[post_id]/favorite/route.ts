import { NextRequest } from 'next/server';
import { validateApiKey, apiResponse, apiError } from '@/lib/apiAuth';
import { findVisibleImage } from '@/lib/apiPosts';
import { setFavorite } from '@/lib/postActions';

// POST /api/v1/posts/:post_id/favorite adds the key owner's favorite, DELETE removes it.
// Both are idempotent: repeating one changes nothing.
async function handle(request: NextRequest, params: Promise<{ post_id: string }>, favorited: boolean) {
  try {
    const validation = await validateApiKey(request, ['favorites:write'], 'write');
    if (!validation.valid) return apiError(validation.error!, validation.statusCode!, 'UNAUTHORIZED');

    const postId = parseInt((await params).post_id, 10);
    if (!Number.isInteger(postId) || postId < 1) return apiError('post_id must be a positive number', 400, 'INVALID_ID');

    const userId = validation.apiKey!.user_id;
    const image = await findVisibleImage('post_id', postId, userId);
    if (!image) return apiError('Post not found', 404, 'NOT_FOUND');

    const result = await setFavorite(userId, image.id, favorited);
    return apiResponse({ post_id: postId, ...result });
  } catch (error) {
    console.error('API v1 favorite error:', error);
    return apiError('Internal server error', 500, 'INTERNAL_ERROR');
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ post_id: string }> }) {
  return handle(request, params, true);
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ post_id: string }> }) {
  return handle(request, params, false);
}
