import { NextRequest } from 'next/server';
import { query } from '@/lib/db';
import { validateApiKey, apiResponse, apiError } from '@/lib/apiAuth';
import { intParam } from '@/lib/apiPosts';

// GET /api/v1/artists - artist profiles (claimed or edited artist tags), most posts first
export async function GET(request: NextRequest) {
  try {
    const validation = await validateApiKey(request, ['tags:read']);
    if (!validation.valid) return apiError(validation.error!, validation.statusCode!, 'UNAUTHORIZED');

    const sp = request.nextUrl.searchParams;
    const limit = intParam(sp.get('limit'), 50, { max: 100 });
    const page = intParam(sp.get('page'), 1, { max: 200 });
    const q = (sp.get('q') || '').trim().toLowerCase().replace(/\s+/g, '_');
    const verifiedOnly = sp.get('verified') === 'true';

    const where: string[] = [];
    const values: unknown[] = [];
    if (q) {
      values.push(`%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
      where.push(`a.tag_name ILIKE $${values.length} ESCAPE '\\'`);
    }
    if (verifiedOnly) where.push('a.verified = TRUE');
    values.push(limit, (page - 1) * limit);

    const res = await query(
      `SELECT a.tag_name, a.verified, a.claimed_by_username, a.avatar_url, a.bio, a.socials, t.count, t.type
       FROM artists a
       JOIN tags t ON t.id = a.tag_id
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY t.count DESC, a.tag_name
       LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values
    );
    return apiResponse(
      res.rows.map((a) => ({
        name: a.tag_name,
        post_count: a.count,
        verified: a.verified,
        claimed_by: a.claimed_by_username || null,
        avatar_url: a.avatar_url || null,
        bio: a.bio || null,
        socials: a.socials || {},
        url: `https://serika.art/artist/${encodeURIComponent(a.tag_name)}`,
      })),
      { pagination: { page, limit, has_next: res.rows.length === limit } }
    );
  } catch (error) {
    console.error('API v1 artists error:', error);
    return apiError('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
