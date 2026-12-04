import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import crypto from 'crypto';
import { consume, getApiTier, type ApiBucket, type ApiTier, type LimitState } from '@/lib/apiRateLimits';

export interface ApiKey {
  id: number;
  user_id: string;
  username: string;
  name: string;
  key_hash: string;
  permissions: ApiPermission[];
  rate_limit: number;
  usage_count: number;
  last_used_at?: Date;
  expires_at?: Date;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

export type ApiPermission =
  | 'images:read'
  | 'images:write'
  | 'images:delete'
  | 'tags:read'
  | 'tags:write'
  | 'users:read'
  | 'random:read'
  | 'comments:read'
  | 'votes:write'
  | 'favorites:read'
  | 'favorites:write'
  | 'upload';

export const ALL_PERMISSIONS: ApiPermission[] = [
  'images:read',
  'images:write',
  'images:delete',
  'tags:read',
  'tags:write',
  'users:read',
  'random:read',
  'comments:read',
  'votes:write',
  'favorites:read',
  'favorites:write',
  'upload',
];

export const DEFAULT_PERMISSIONS: ApiPermission[] = [
  'images:read',
  'tags:read',
  'users:read',
  'random:read',
  'comments:read',
  'favorites:read',
];

// Generate a secure API key
export function generateApiKey(): string {
  const prefix = 'sk_serika_';
  const randomPart = crypto.randomBytes(32).toString('hex');
  return `${prefix}${randomPart}`;
}

// Hash API key for storage
export function hashApiKey(key: string): string {
  return crypto.createHash('sha256').update(key).digest('hex');
}

// Validate API key and check permissions
export async function validateApiKey(
  request: NextRequest,
  requiredPermissions: ApiPermission[] = [],
  /** The endpoint's own rate-limit bucket, on top of the account-wide limit. */
  bucket?: ApiBucket
): Promise<{
  valid: boolean;
  apiKey?: ApiKey;
  error?: string;
  statusCode?: number;
  tier?: ApiTier;
  rateLimit?: LimitState;
}> {
  // Get API key from header
  const authHeader = request.headers.get('Authorization');
  const apiKeyHeader = request.headers.get('X-API-Key');

  let keyValue: string | null = null;

  if (authHeader?.startsWith('Bearer ')) {
    keyValue = authHeader.substring(7);
  } else if (apiKeyHeader) {
    keyValue = apiKeyHeader;
  }

  if (!keyValue) {
    return {
      valid: false,
      error: 'API key required. Provide via Authorization: Bearer <key> or X-API-Key header',
      statusCode: 401,
    };
  }

  // Validate key format
  if (!keyValue.startsWith('sk_serika_')) {
    return {
      valid: false,
      error: 'Invalid API key format',
      statusCode: 401,
    };
  }

  const keyHash = hashApiKey(keyValue);

  const result = await query(
    `SELECT * FROM api_keys WHERE key_hash = $1 AND is_active = TRUE`,
    [keyHash]
  );

  if (result.rows.length === 0) {
    return {
      valid: false,
      error: 'Invalid or inactive API key',
      statusCode: 401,
    };
  }

  const apiKey = result.rows[0] as ApiKey;

  // Check expiration
  if (apiKey.expires_at && new Date() > new Date(apiKey.expires_at)) {
    return {
      valid: false,
      error: 'API key has expired',
      statusCode: 401,
    };
  }

  // Check permissions first, so refused requests don't use up the limit
  for (const permission of requiredPermissions) {
    if (!apiKey.permissions.includes(permission)) {
      return {
        valid: false,
        error: `Missing required permission: ${permission}`,
        statusCode: 403,
      };
    }
  }

  // Rate limits belong to the account (shared by all its keys) and follow its
  // current rank or Serika+ plan
  const tier = await getApiTier(apiKey.user_id);
  const rl = await consume(apiKey.user_id, tier, bucket);
  if (!rl.allowed) {
    const which = rl.state.bucket === 'all' ? 'Rate limit' : `Rate limit for ${rl.state.bucket}`;
    return {
      valid: false,
      error: `${which} exceeded (${rl.state.limit}/min). Try again in ${rl.state.reset} seconds`,
      statusCode: 429,
      tier,
      rateLimit: rl.state,
    };
  }

  // Update usage stats (fire-and-forget)
  query(
    `UPDATE api_keys SET usage_count = usage_count + 1, last_used_at = NOW() WHERE id = $1`,
    [apiKey.id]
  ).catch(() => {});

  return { valid: true, apiKey, tier, rateLimit: rl.state };
}

// Middleware helper for API routes
export async function withApiAuth(
  request: NextRequest,
  requiredPermissions: ApiPermission[],
  handler: (request: NextRequest, apiKey: ApiKey) => Promise<NextResponse>
): Promise<NextResponse> {
  const validation = await validateApiKey(request, requiredPermissions);

  if (!validation.valid) {
    return NextResponse.json(
      {
        success: false,
        error: validation.error,
        code: validation.statusCode === 429 ? 'RATE_LIMITED' : 'UNAUTHORIZED',
      },
      { status: validation.statusCode }
    );
  }

  return handler(request, validation.apiKey!);
}

// Create API response with standard format
export function apiResponse<T>(data: T, meta?: Record<string, any>) {
  return NextResponse.json({
    success: true,
    data,
    meta: {
      timestamp: new Date().toISOString(),
      ...meta,
    },
  });
}

// Create API error response
export function apiError(error: string, statusCode: number = 400, code?: string) {
  // Routes pass every failed key check as UNAUTHORIZED; give rate limits and
  // missing scopes the codes the docs promise
  if (code === 'UNAUTHORIZED' && statusCode === 429) code = 'RATE_LIMITED';
  else if (code === 'UNAUTHORIZED' && statusCode === 403) code = 'FORBIDDEN';
  // Rate-limit messages carry the wait; expose it the standard way too
  const wait = statusCode === 429 ? error.match(/in (\d+) seconds/)?.[1] : undefined;
  return NextResponse.json(
    {
      success: false,
      error,
      code: code || 'ERROR',
    },
    { status: statusCode, ...(wait && { headers: { 'Retry-After': wait } }) }
  );
}
