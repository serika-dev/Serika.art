import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import {
  generateApiKey,
  hashApiKey,
  ALL_PERMISSIONS,
  DEFAULT_PERMISSIONS,
  ApiPermission,
} from '@/lib/apiAuth';
import { getApiTier, TIER_LIMITS, TIER_LABELS, BUCKETS, usage } from '@/lib/apiRateLimits';
import { API_TERMS_VERSION } from '@/lib/apiTerms';

// GET - List user's API keys
export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Authentication required' },
        { status: 401 }
      );
    }

    const result = await query(
      `SELECT id, user_id, username, name, permissions, rate_limit, usage_count,
              last_used_at, expires_at, is_active, created_at, updated_at, terms_accepted_at
       FROM api_keys
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [user.id]
    );

    // Limits belong to the account and follow its rank / Serika+ plan
    const tier = await getApiTier(user.id);
    const current = await usage(user.id, tier);

    const keys = result.rows.map(k => ({
      _id: String(k.id),
      id: k.id,
      userId: k.user_id,
      username: k.username,
      name: k.name,
      permissions: k.permissions,
      rateLimit: TIER_LIMITS[tier],
      usageCount: k.usage_count,
      termsAcceptedAt: k.terms_accepted_at,
      lastUsedAt: k.last_used_at,
      expiresAt: k.expires_at,
      isActive: k.is_active,
      createdAt: k.created_at,
      updatedAt: k.updated_at,
    }));

    return NextResponse.json({
      success: true,
      keys,
      account: {
        tier,
        tierLabel: TIER_LABELS[tier],
        limit: TIER_LIMITS[tier],
        tiers: Object.entries(TIER_LIMITS).map(([t, limit]) => ({ tier: t, label: TIER_LABELS[t as keyof typeof TIER_LABELS], limit })),
        buckets: Object.entries(BUCKETS).map(([id, b]) => ({ id, label: b.label, limit: b.limits[tier] })),
        usage: current,
        termsVersion: API_TERMS_VERSION,
        canUpload: ['moderator', 'admin', 'owner'].includes(tier),
        canDelete: ['admin', 'owner'].includes(tier),
      },
    });
  } catch (error: any) {
    console.error('Error listing API keys:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to list API keys' },
      { status: 500 }
    );
  }
}

// POST - Create new API key
export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Authentication required' },
        { status: 401 }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ success: false, error: 'Invalid request body' }, { status: 400 });
    }
    const {
      name = 'API Key',
      permissions = DEFAULT_PERMISSIONS,
      expiresIn, // in days
      acceptTerms,
    } = body as { name?: string; permissions?: string[]; expiresIn?: number; acceptTerms?: boolean };

    // Every key is made by someone who has agreed to the current API terms
    if (acceptTerms !== true) {
      return NextResponse.json(
        { success: false, error: 'You need to agree to the API terms to create a key', code: 'TERMS_REQUIRED' },
        { status: 400 }
      );
    }

    // Validate name
    if (!name || typeof name !== 'string' || name.length > 100) {
      return NextResponse.json(
        { success: false, error: 'Invalid key name' },
        { status: 400 }
      );
    }

    // Validate permissions
    if (!Array.isArray(permissions)) {
      return NextResponse.json({ success: false, error: 'Invalid permissions' }, { status: 400 });
    }
    const validPermissions = permissions.filter((p: string) =>
      ALL_PERMISSIONS.includes(p as ApiPermission)
    );

    // Get user details
    const userRank = user.rank || 'user';

    // Only moderators+ can get upload permission via API
    if (validPermissions.includes('upload') && !['moderator', 'admin', 'owner'].includes(userRank)) {
      return NextResponse.json(
        { success: false, error: 'Insufficient privileges for upload permission' },
        { status: 403 }
      );
    }

    // Only admins+ can get delete permission
    if (validPermissions.includes('images:delete') && !['admin', 'owner'].includes(userRank)) {
      return NextResponse.json(
        { success: false, error: 'Insufficient privileges for delete permission' },
        { status: 403 }
      );
    }

    // Limit number of API keys per user
    const existingCountResult = await query(
      `SELECT COUNT(*) as count FROM api_keys WHERE user_id = $1`,
      [user.id]
    );
    const existingCount = parseInt(existingCountResult.rows[0].count, 10);

    const maxKeys = userRank === 'owner' ? 50 : userRank === 'admin' ? 20 : 5;
    if (existingCount >= maxKeys) {
      return NextResponse.json(
        { success: false, error: `Maximum of ${maxKeys} API keys allowed` },
        { status: 400 }
      );
    }

    // Generate key
    const apiKey = generateApiKey();
    const keyHash = hashApiKey(apiKey);

    // Calculate expiration
    let expiresAt: Date | null = null;
    if (expiresIn && typeof expiresIn === 'number' && expiresIn > 0) {
      expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + expiresIn);
    }

    // Requests per minute come from the account's tier at request time; the
    // column only records what it was when the key was made
    const tier = await getApiTier(user.id);

    const keyResult = await query(
      `INSERT INTO api_keys (user_id, username, name, key_hash, permissions, rate_limit,
                            usage_count, expires_at, is_active, created_at, updated_at,
                            terms_accepted_at, terms_version)
       VALUES ($1, $2, $3, $4, $5, $6, 0, $7, TRUE, NOW(), NOW(), NOW(), $8)
       RETURNING *`,
      [user.id, user.username, name, keyHash, validPermissions, TIER_LIMITS[tier], expiresAt, API_TERMS_VERSION]
    );

    const keyDoc = keyResult.rows[0];

    return NextResponse.json({
      success: true,
      key: {
        _id: String(keyDoc.id),
        id: keyDoc.id,
        name: keyDoc.name,
        apiKey, // Only returned once at creation!
        permissions: keyDoc.permissions,
        rateLimit: TIER_LIMITS[tier],
        expiresAt: keyDoc.expires_at,
        createdAt: keyDoc.created_at,
      },
      message: 'Save this API key securely - it will not be shown again!',
    });
  } catch (error: any) {
    console.error('Error creating API key:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to create API key' },
      { status: 500 }
    );
  }
}

// DELETE - Revoke an API key
export async function DELETE(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Authentication required' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const keyId = searchParams.get('id');

    if (!keyId || isNaN(parseInt(keyId, 10))) {
      return NextResponse.json(
        { success: false, error: 'Invalid key ID' },
        { status: 400 }
      );
    }

    const parsedKeyId = parseInt(keyId, 10);

    // Check ownership & rank
    const keyResult = await query(`SELECT * FROM api_keys WHERE id = $1`, [parsedKeyId]);

    if (keyResult.rows.length === 0) {
      return NextResponse.json(
        { success: false, error: 'API key not found' },
        { status: 404 }
      );
    }

    const key = keyResult.rows[0];

    const userRank = user.rank || 'user';

    if (key.user_id !== user.id && !['admin', 'owner'].includes(userRank)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized to delete this key' },
        { status: 403 }
      );
    }

    await query(`DELETE FROM api_keys WHERE id = $1`, [parsedKeyId]);

    return NextResponse.json({
      success: true,
      message: 'API key revoked successfully',
    });
  } catch (error: any) {
    console.error('Error revoking API key:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to revoke API key' },
      { status: 500 }
    );
  }
}
