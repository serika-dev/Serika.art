import { NextRequest } from 'next/server';
import { query } from '@/lib/db';
import { validateApiKey, apiResponse, apiError } from '@/lib/apiAuth';
import { TIER_LABELS, TIER_LIMITS } from '@/lib/apiRateLimits';

// GET /api/v1/me - the key's owner, their API tier and limit, and the key itself
export async function GET(request: NextRequest) {
  try {
    const validation = await validateApiKey(request);
    if (!validation.valid) return apiError(validation.error!, validation.statusCode!, 'UNAUTHORIZED');
    const key = validation.apiKey!;
    const tier = validation.tier!;

    const user = (await query(`SELECT id, username, avatar_url, rank, created_at FROM users WHERE id = $1`, [key.user_id])).rows[0];

    return apiResponse({
      user: user
        ? { id: user.id, username: user.username, avatar_url: user.avatar_url || null, rank: user.rank || 'user', created_at: user.created_at }
        : { id: key.user_id, username: key.username },
      rate_limit: { tier, label: TIER_LABELS[tier], per_minute: TIER_LIMITS[tier] },
      key: {
        id: key.id,
        name: key.name,
        scopes: key.permissions,
        requests: key.usage_count,
        last_used_at: key.last_used_at ?? null,
        expires_at: key.expires_at ?? null,
        created_at: key.created_at,
      },
    });
  } catch (error) {
    console.error('API v1 me error:', error);
    return apiError('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
