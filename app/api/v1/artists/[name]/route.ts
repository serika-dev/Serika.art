import { NextRequest } from 'next/server';
import { validateApiKey, apiResponse, apiError } from '@/lib/apiAuth';
import { getArtistProfile } from '@/lib/artistProfile';

// GET /api/v1/artists/:name - what the public artist page shows
export async function GET(request: NextRequest, { params }: { params: Promise<{ name: string }> }) {
  try {
    const validation = await validateApiKey(request, ['tags:read']);
    if (!validation.valid) return apiError(validation.error!, validation.statusCode!, 'UNAUTHORIZED');

    const profile = await getArtistProfile((await params).name);
    if (!profile) return apiError('Artist not found', 404, 'NOT_FOUND');
    const { tag, artist } = profile;

    return apiResponse({
      name: tag.name,
      post_count: tag.count,
      verified: !!artist.verified,
      claimed_by: artist.claimedByUsername || null,
      avatar_url: artist.avatarUrl || null,
      banner_url: artist.bannerUrl || null,
      bio: artist.bio || null,
      socials: artist.socials || {},
      url: `https://serika.art/artist/${encodeURIComponent(tag.name)}`,
      posts_url: `https://serika.art/api/v1/images?tags=${encodeURIComponent(tag.name)}`,
    });
  } catch (error) {
    console.error('API v1 artist error:', error);
    return apiError('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
