import { NextRequest } from 'next/server';
import { validateApiKey, apiResponse, apiError } from '@/lib/apiAuth';
import { imageDetail } from '@/lib/apiPosts';

// GET /api/v1/posts/:post_id - a post by the number in its URL (serika.art/image/<post_id>)
export async function GET(request: NextRequest, { params }: { params: Promise<{ post_id: string }> }) {
  try {
    const validation = await validateApiKey(request, ['images:read']);
    if (!validation.valid) return apiError(validation.error!, validation.statusCode!, 'UNAUTHORIZED');

    const postId = parseInt((await params).post_id, 10);
    if (!Number.isInteger(postId) || postId < 1) return apiError('post_id must be a positive number', 400, 'INVALID_ID');

    const post = await imageDetail('post_id', postId, validation.apiKey!.user_id);
    if (!post) return apiError('Post not found', 404, 'NOT_FOUND');
    return apiResponse(post);
  } catch (error) {
    console.error('API v1 post error:', error);
    return apiError('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
