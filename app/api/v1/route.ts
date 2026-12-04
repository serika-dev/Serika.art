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
      posts: {
        get: 'GET /api/v1/posts/:post_id',
        comments: 'GET /api/v1/posts/:post_id/comments',
        favorite: 'POST|DELETE /api/v1/posts/:post_id/favorite',
        vote: 'POST /api/v1/posts/:post_id/vote',
      },
      images: {
        list: 'GET /api/v1/images',
        get: 'GET /api/v1/images/:id',
        delete: 'DELETE /api/v1/images/:id',
        similar: 'GET /api/v1/images/:id/similar',
        autotag: 'POST /api/v1/images/:id/autotag',
        batch: 'POST /api/v1/batch/images',
      },
      search: { query: 'GET /api/v1/search' },
      comments: { recent: 'GET /api/v1/comments' },
      trending: { get: 'GET /api/v1/trending' },
      random: {
        metadata: 'GET /api/v1/random',
        image: 'GET /api/v1/random/:width/:height/image.png',
      },
      tags: {
        list: 'GET /api/v1/tags',
        get: 'GET /api/v1/tags/:name',
        autocomplete: 'GET /api/v1/tags/autocomplete',
        related: 'GET /api/v1/tags/:name/related',
      },
      artists: {
        list: 'GET /api/v1/artists',
        get: 'GET /api/v1/artists/:name',
      },
      users: {
        list: 'GET /api/v1/users',
        get: 'GET /api/v1/users/:id_or_username',
        uploads: 'GET /api/v1/users/:id_or_username/uploads',
      },
      account: {
        me: 'GET /api/v1/me',
        favorites: 'GET /api/v1/me/favorites',
        rate_limit: 'GET /api/v1/rate_limit',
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
    // Per account (shared by all its keys), following its rank or Serika+ plan; expensive
    // endpoints also have their own bucket. GET /api/v1/rate_limit shows live usage.
    rate_limits: {
      member: '60 requests/minute',
      serika_plus: '120 requests/minute',
      moderator: '180 requests/minute',
      admin: '1000 requests/minute',
      owner: '10000 requests/minute',
    },
  });
}
