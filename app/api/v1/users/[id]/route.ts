import { NextRequest } from 'next/server';
import { query } from '@/lib/db';
import { validateApiKey, apiResponse, apiError } from '@/lib/apiAuth';
import { swr } from '@/lib/apiCache';

// GET /api/v1/users/[id] - Get user public profile (by ID or username)
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const validation = await validateApiKey(request, ['users:read']);
    if (!validation.valid) {
      return apiError(validation.error!, validation.statusCode!, 'UNAUTHORIZED');
    }

    const { id } = await params;

    // By id or username in one round trip; an exact id match wins
    const userResult = await query(
      `SELECT id, username, avatar_url, rank, created_at FROM users
       WHERE id = $1 OR LOWER(username) = LOWER($1)
       ORDER BY (id = $1) DESC
       LIMIT 1`,
      [id]
    );

    if (userResult.rows.length === 0) {
      return apiError('User not found', 404, 'NOT_FOUND');
    }

    const user = userResult.rows[0];

    // Totals over every public post. For the shared import account that is
    // millions of rows (~3 s), so they are cached: fresh for 10 minutes,
    // served stale for up to a week while one background run refreshes them.
    const stats = await swr(
      `api:v1:user-stats:${user.id}`,
      600,
      async () => {
        const res = await query(
          `SELECT COUNT(*) as image_count,
                  COALESCE(SUM(upvotes), 0) as total_upvotes,
                  COALESCE(SUM(views), 0) as total_views
           FROM images
           WHERE user_id = $1 AND deleted = FALSE AND unlisted = FALSE`,
          [user.id]
        );
        return res.rows[0] as { image_count: string; total_upvotes: string; total_views: string };
      },
      7 * 24 * 3600
    );

    const formattedUser = {
      id: user.id,
      username: user.username,
      avatar_url: user.avatar_url || null,
      rank: user.rank,
      stats: {
        images: parseInt(stats.image_count, 10),
        total_upvotes: parseInt(stats.total_upvotes, 10),
        total_views: parseInt(stats.total_views, 10),
      },
      created_at: user.created_at,
    };

    return apiResponse(formattedUser);
  } catch (error: any) {
    console.error('API v1 user error:', error);
    return apiError('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
