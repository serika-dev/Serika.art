import { NextRequest } from 'next/server';
import { query } from '@/lib/db';
import { validateApiKey, apiResponse, apiError } from '@/lib/apiAuth';
import { LIST_COLUMNS, findUser, intParam, listItem, tagsFor } from '@/lib/apiPosts';

// GET /api/v1/users/:id/uploads - someone's public posts, newest first, cursor-paged.
// Keyset on (created_at, post_id) so it stays fast even for the import account's millions of posts.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const validation = await validateApiKey(request, ['users:read']);
    if (!validation.valid) return apiError(validation.error!, validation.statusCode!, 'UNAUTHORIZED');

    const user = await findUser((await params).id);
    if (!user) return apiError('User not found', 404, 'NOT_FOUND');

    const sp = request.nextUrl.searchParams;
    const limit = intParam(sp.get('limit'), 20, { max: 100 });
    const cursor = sp.get('cursor') === null ? null : intParam(sp.get('cursor'), 0, { min: 0 });

    const values: unknown[] = [user.id, limit];
    let after = '';
    if (cursor !== null) {
      values.push(cursor);
      after = `AND (i.created_at, i.sequential_id) < (SELECT c.created_at, c.sequential_id FROM images c WHERE c.sequential_id = $3)`;
    }
    const res = await query(
      `SELECT ${LIST_COLUMNS} FROM images i
       WHERE i.user_id = $1 AND i.deleted = FALSE AND i.unlisted = FALSE ${after}
       ORDER BY i.created_at DESC, i.sequential_id DESC
       LIMIT $2`,
      values
    );
    const tags = await tagsFor(res.rows.map((r) => r.id));
    return apiResponse(
      res.rows.map((r) => listItem(r, tags.get(r.id) || [])),
      {
        user: { id: user.id, username: user.username },
        pagination: { limit, next_cursor: res.rows.length === limit ? res.rows[res.rows.length - 1].sequential_id : null },
      }
    );
  } catch (error) {
    console.error('API v1 user uploads error:', error);
    return apiError('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
