import { query } from '@/lib/db';
import { castVote, type VoteType } from '@/lib/votes';

// Votes and favorites, shared by the website's buttons and the API, so the
// denormalized counters on images always move the same way.

/** Sets the user's vote ('' removes it) and keeps images.upvotes/downvotes in step. */
export async function voteOnImage(userId: string, imageDbId: number, type: VoteType | '') {
  const { previous, current } = await castVote(userId, imageDbId, type);

  if (previous !== current) {
    if (previous && current) {
      const decCol = previous === 'upvote' ? 'upvotes' : 'downvotes';
      const incCol = current === 'upvote' ? 'upvotes' : 'downvotes';
      await query(
        `UPDATE images SET ${decCol} = GREATEST(${decCol} - 1, 0), ${incCol} = ${incCol} + 1 WHERE id = $1`,
        [imageDbId]
      );
    } else if (previous) {
      const col = previous === 'upvote' ? 'upvotes' : 'downvotes';
      await query(`UPDATE images SET ${col} = GREATEST(${col} - 1, 0) WHERE id = $1`, [imageDbId]);
    } else if (current) {
      const col = current === 'upvote' ? 'upvotes' : 'downvotes';
      await query(`UPDATE images SET ${col} = ${col} + 1 WHERE id = $1`, [imageDbId]);
    }
  }

  const updated = await query(`SELECT upvotes, downvotes FROM images WHERE id = $1`, [imageDbId]);
  return {
    userVote: current,
    upvotes: updated.rows[0]?.upvotes || 0,
    downvotes: updated.rows[0]?.downvotes || 0,
  };
}

/** Adds or removes a favorite. Idempotent: the counter only moves when the row actually changes. */
export async function setFavorite(userId: string, imageDbId: number, favorited: boolean) {
  if (favorited) {
    const res = await query(
      `INSERT INTO favorites (user_id, image_id, created_at) VALUES ($1, $2, NOW())
       ON CONFLICT (user_id, image_id) DO NOTHING RETURNING id`,
      [userId, imageDbId]
    );
    if (res.rowCount) await query(`UPDATE images SET favorites = favorites + 1 WHERE id = $1`, [imageDbId]);
  } else {
    const res = await query(`DELETE FROM favorites WHERE user_id = $1 AND image_id = $2 RETURNING id`, [userId, imageDbId]);
    if (res.rowCount) await query(`UPDATE images SET favorites = GREATEST(favorites - 1, 0) WHERE id = $1`, [imageDbId]);
  }
  const updated = await query(`SELECT favorites FROM images WHERE id = $1`, [imageDbId]);
  return { favorited, favorites: updated.rows[0]?.favorites || 0 };
}
