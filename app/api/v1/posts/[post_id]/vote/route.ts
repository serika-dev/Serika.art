import { NextRequest } from 'next/server';
import { query } from '@/lib/db';
import { validateApiKey, apiResponse, apiError } from '@/lib/apiAuth';
import { findVisibleImage } from '@/lib/apiPosts';
import { voteOnImage } from '@/lib/postActions';
import { getUserVote } from '@/lib/votes';

const SCORES: Record<number, 'upvote' | 'downvote' | ''> = { 1: 'upvote', [-1]: 'downvote', 0: '' };

// POST /api/v1/posts/:post_id/vote  {"score": 1 | -1 | 0}
// Sets the key owner's vote (0 removes it). Unlike the site's buttons, sending
// the same score twice keeps the vote instead of toggling it off.
export async function POST(request: NextRequest, { params }: { params: Promise<{ post_id: string }> }) {
  try {
    const validation = await validateApiKey(request, ['votes:write'], 'write');
    if (!validation.valid) return apiError(validation.error!, validation.statusCode!, 'UNAUTHORIZED');

    const postId = parseInt((await params).post_id, 10);
    if (!Number.isInteger(postId) || postId < 1) return apiError('post_id must be a positive number', 400, 'INVALID_ID');

    let score: unknown;
    try {
      ({ score } = await request.json());
    } catch {
      return apiError('Body must be JSON like {"score": 1}', 400, 'INVALID_REQUEST');
    }
    if (typeof score !== 'number' || !(score in SCORES)) {
      return apiError('score must be 1 (upvote), -1 (downvote) or 0 (remove)', 400, 'INVALID_REQUEST');
    }
    const wanted = SCORES[score];

    const userId = validation.apiKey!.user_id;
    const image = await findVisibleImage('post_id', postId, userId);
    if (!image) return apiError('Post not found', 404, 'NOT_FOUND');

    const current = await getUserVote(userId, image.id);
    let result: { userVote: string | null; upvotes: number; downvotes: number };
    if ((current ?? '') === wanted) {
      const counts = await query(`SELECT upvotes, downvotes FROM images WHERE id = $1`, [image.id]);
      result = { userVote: current, upvotes: counts.rows[0]?.upvotes || 0, downvotes: counts.rows[0]?.downvotes || 0 };
    } else {
      result = await voteOnImage(userId, image.id, wanted);
    }

    return apiResponse({
      post_id: postId,
      score: result.userVote === 'upvote' ? 1 : result.userVote === 'downvote' ? -1 : 0,
      upvotes: result.upvotes,
      downvotes: result.downvotes,
    });
  } catch (error) {
    console.error('API v1 vote error:', error);
    return apiError('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
