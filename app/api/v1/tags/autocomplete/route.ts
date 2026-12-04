import { NextRequest } from 'next/server';
import { query } from '@/lib/db';
import { validateApiKey, apiResponse, apiError } from '@/lib/apiAuth';
import { intParam } from '@/lib/apiPosts';
import { swr } from '@/lib/apiCache';

// GET /api/v1/tags/autocomplete?q= - tag suggestions: names starting with q first
// (most used first), then names containing it
export async function GET(request: NextRequest) {
  try {
    const validation = await validateApiKey(request, ['tags:read']);
    if (!validation.valid) return apiError(validation.error!, validation.statusCode!, 'UNAUTHORIZED');

    const sp = request.nextUrl.searchParams;
    const q = (sp.get('q') || '').trim().toLowerCase().replace(/\s+/g, '_');
    const limit = intParam(sp.get('limit'), 10, { max: 20 });
    if (!q) return apiError('q is required', 400, 'INVALID_QUERY');
    if (q.length > 100) return apiError('q is too long', 400, 'INVALID_QUERY');
    const like = q.replace(/[\\%_]/g, (c) => `\\${c}`);

    const tags = await swr(`api:v1:tag-ac:${limit}:${q}`, 600, async () => {
      const prefix = await query(
        `SELECT name, type, count FROM tags WHERE name LIKE $1 ESCAPE '\\' ORDER BY count DESC LIMIT $2`,
        [`${like}%`, limit]
      );
      let rows = prefix.rows;
      if (rows.length < limit && q.length >= 2) {
        const more = await query(
          `SELECT name, type, count FROM tags WHERE name LIKE $1 ESCAPE '\\' AND name NOT LIKE $2 ESCAPE '\\'
           ORDER BY count DESC LIMIT $3`,
          [`%${like}%`, `${like}%`, limit - rows.length]
        );
        rows = [...rows, ...more.rows];
      }
      return rows.map((t) => ({ name: t.name, type: t.type, count: t.count }));
    });
    return apiResponse(tags, { query: q });
  } catch (error) {
    console.error('API v1 tag autocomplete error:', error);
    return apiError('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
