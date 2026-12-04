import { NextResponse } from 'next/server';

// GET /api/v1 - API index/info. Keep in step with app/api-docs/endpoints.ts.
export async function GET() {
  return NextResponse.json({
    name: 'SerikaART API',
    version: '1.0.0',
    description: 'Public API for Serika image platform',
    documentation: 'https://serika.art/api-docs',
    terms: 'https://serika.art/api-terms',
    endpoints: {
      images: {
        list: 'GET /api/v1/images',
        get: 'GET /api/v1/images/:id',
        delete: 'DELETE /api/v1/images/:id',
        similar: 'GET /api/v1/images/:id/similar',
        autotag: 'POST /api/v1/images/:id/autotag',
        batch: 'POST /api/v1/batch/images',
      },
      search: { query: 'GET /api/v1/search' },
      trending: { get: 'GET /api/v1/trending' },
      random: {
        metadata: 'GET /api/v1/random',
        image: 'GET /api/v1/random/:width/:height/image.png',
      },
      tags: {
        list: 'GET /api/v1/tags',
        get: 'GET /api/v1/tags/:name',
      },
      users: {
        list: 'GET /api/v1/users',
        get: 'GET /api/v1/users/:id_or_username',
      },
      upload: { create: 'POST /api/v1/upload' },
      autotag: { predict: 'POST /api/v1/autotag' },
      stats: { get: 'GET /api/v1/stats' },
    },
    authentication: {
      methods: ['Authorization: Bearer <api_key>', 'X-API-Key: <api_key>'],
      key_format: 'sk_serika_*',
      manage_keys: 'https://serika.art/api-keys',
    },
    // Each key's limit is set when it is created (default 60), up to its owner's rank cap
    rate_limits: {
      default: '60 requests/minute',
      user_max: '60 requests/minute',
      moderator_max: '120 requests/minute',
      admin_max: '1000 requests/minute',
      owner_max: '10000 requests/minute',
    },
  });
}
