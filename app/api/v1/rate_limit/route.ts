import { NextRequest } from 'next/server';
import { validateApiKey, apiResponse, apiError } from '@/lib/apiAuth';
import { BUCKETS, TIER_LABELS, usage } from '@/lib/apiRateLimits';

// GET /api/v1/rate_limit - where the account stands in every limit this minute.
// Counts against the account-wide limit only.
export async function GET(request: NextRequest) {
  try {
    const validation = await validateApiKey(request);
    if (!validation.valid) return apiError(validation.error!, validation.statusCode!, 'UNAUTHORIZED');
    const tier = validation.tier!;
    const states = await usage(validation.apiKey!.user_id, tier);

    return apiResponse({
      tier,
      label: TIER_LABELS[tier],
      limits: states.map((s) => ({
        bucket: s.bucket,
        label: s.bucket === 'all' ? 'All requests' : BUCKETS[s.bucket as keyof typeof BUCKETS]?.label ?? s.bucket,
        limit: s.limit,
        used: s.used,
        remaining: s.remaining,
        reset_in: s.reset,
      })),
    });
  } catch (error) {
    console.error('API v1 rate_limit error:', error);
    return apiError('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
