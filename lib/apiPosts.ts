import { query } from '@/lib/db';

// Shared by the v1 API routes that look posts up and format them.

/** A post the viewer may see, by internal id or by post_id. Deleted posts never; unlisted only to their uploader. */
export async function findVisibleImage(
  by: 'id' | 'post_id',
  value: number,
  viewerId: string | null
): Promise<{ id: number; sequential_id: number; rating: string; user_id: string | null } | null> {
  const col = by === 'id' ? 'id' : 'sequential_id';
  const res = await query(
    `SELECT id, sequential_id, rating, user_id FROM images
     WHERE ${col} = $1 AND deleted = FALSE AND (unlisted = FALSE OR user_id = $2)`,
    [value, viewerId]
  );
  return res.rows[0] ?? null;
}

/** Full detail for one post (the GET /images/:id shape), or null when the viewer may not see it. */
export async function imageDetail(by: 'id' | 'post_id', value: number, viewerId: string | null) {
  const col = by === 'id' ? 'i.id' : 'i.sequential_id';
  const imageResult = await query(
    `SELECT i.*, u.username as u_username,
            (SELECT COUNT(*) FROM comments c WHERE c.image_id = i.id) AS comment_count
     FROM images i
     LEFT JOIN users u ON u.id = i.user_id
     WHERE ${col} = $1 AND i.deleted = FALSE AND (i.unlisted = FALSE OR i.user_id = $2)`,
    [value, viewerId]
  );
  const image = imageResult.rows[0];
  if (!image) return null;

  const tagsResult = await query(
    `SELECT t.name, t.type FROM image_tags it JOIN tags t ON t.id = it.tag_id WHERE it.image_id = $1`,
    [image.id]
  );

  // Count the view without making the caller wait
  query(`UPDATE images SET views = views + 1 WHERE id = $1`, [image.id]).catch((err) =>
    console.error('Error incrementing view count:', err)
  );

  return {
    id: String(image.id),
    dbid: String(image.id),
    post_id: image.sequential_id,
    url: image.url,
    thumbnail_url: image.thumbnail_url,
    original_filename: image.original_filename,
    width: image.width,
    height: image.height,
    file_size: image.file_size,
    content_type: image.content_type,
    rating: image.rating,
    is_ai_generated: image.is_ai_generated,
    source: image.source || null,
    description: image.description || null,
    tags: tagsResult.rows.map((t) => ({ name: t.name, type: t.type })),
    stats: {
      upvotes: image.upvotes || 0,
      downvotes: image.downvotes || 0,
      favorites: image.favorites || 0,
      views: image.views || 0,
      score: (image.upvotes || 0) - (image.downvotes || 0),
      comments: parseInt(image.comment_count, 10) || 0,
    },
    user: {
      id: image.user_id || null,
      username: image.u_username || image.username || 'Anonymous',
    },
    created_at: image.created_at,
    updated_at: image.updated_at,
  };
}

/** Compact post shape for lists (uploads, favorites, comments' posts). */
export const LIST_COLUMNS = `i.id, i.sequential_id, i.url, i.thumbnail_url, i.width, i.height, i.rating,
  i.is_ai_generated, i.upvotes, i.downvotes, i.favorites, i.views, i.created_at`;

export function listItem(img: Record<string, any>, tags?: { name: string; type: string }[]) {
  return {
    id: String(img.id),
    dbid: String(img.id),
    post_id: img.sequential_id,
    url: img.url,
    thumbnail_url: img.thumbnail_url,
    width: img.width,
    height: img.height,
    rating: img.rating,
    is_ai_generated: img.is_ai_generated || false,
    ...(tags && { tags }),
    stats: {
      upvotes: img.upvotes || 0,
      downvotes: img.downvotes || 0,
      favorites: img.favorites || 0,
      views: img.views || 0,
    },
    created_at: img.created_at,
  };
}

/** Tags for a page of posts, in one query. */
export async function tagsFor(imageIds: number[]) {
  const map = new Map<number, { name: string; type: string }[]>();
  if (imageIds.length === 0) return map;
  const res = await query(
    `SELECT it.image_id, t.name, t.type FROM image_tags it JOIN tags t ON t.id = it.tag_id WHERE it.image_id = ANY($1::int[])`,
    [imageIds]
  );
  for (const r of res.rows) {
    const list = map.get(r.image_id) || [];
    list.push({ name: r.name, type: r.type });
    map.set(r.image_id, list);
  }
  return map;
}

/** Positive integer from a query param, or the fallback (never NaN). */
export function intParam(value: string | null, fallback: number, { min = 1, max = Infinity } = {}): number {
  const n = parseInt(value ?? '', 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** A user by id or username (exact id wins). */
export async function findUser(identifier: string) {
  const res = await query(
    `SELECT id, username, avatar_url, rank, created_at FROM users
     WHERE id = $1 OR LOWER(username) = LOWER($1)
     ORDER BY (id = $1) DESC
     LIMIT 1`,
    [identifier]
  );
  return res.rows[0] ?? null;
}
