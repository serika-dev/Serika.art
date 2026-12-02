/**
 * Who is staff on Serika.art.
 *
 * Moderators and admins come from the serika.moe staff directory (Admin → Staff, product `art`):
 * the `admin` role (`*`) is an admin here, `moderator` (permission `moderate`) a moderator.
 * `owner` is the product owner (SERIKA_ART_OWNER_ID) and always has full access.
 * users.rank is kept in step with the directory; it only decides on its own while the directory
 * has never loaded in this process (see lib/serika-staff.ts).
 */
import {
  getStaffDirectory,
  hasStaffPermission,
  isStaffAdmin,
  STAFF_ADMIN_URL,
  STAFF_MANAGED_MESSAGE,
  type StaffAccess,
  type StaffDirectory,
} from './serika-staff';

export { STAFF_ADMIN_URL, STAFF_MANAGED_MESSAGE };

export type UserRank = 'user' | 'moderator' | 'admin' | 'owner';
export const USER_RANKS: UserRank[] = ['user', 'moderator', 'admin', 'owner'];

/** The Serika Account id of Serika.art's owner. */
export const DEFAULT_OWNER_ID = '692ad0df032c62f79b57a08d';
export const ownerId = () => process.env.SERIKA_ART_OWNER_ID || DEFAULT_OWNER_ID;
export const isOwner = (userId: string | null | undefined) => !!userId && userId === ownerId();

export const isModeratorRank = (rank: string | null | undefined) => rank === 'moderator' || rank === 'admin' || rank === 'owner';
export const isAdminRank = (rank: string | null | undefined) => rank === 'admin' || rank === 'owner';

/** The rank a directory entry gives (null = not staff). */
export function rankFromAccess(access: StaffAccess | null | undefined): Exclude<UserRank, 'owner'> {
  if (isStaffAdmin(access)) return 'admin';
  if (access && (access.roles.includes('moderator') || hasStaffPermission(access, 'moderate'))) return 'moderator';
  return 'user';
}

const asRank = (r: unknown): UserRank => (USER_RANKS.includes(r as UserRank) ? (r as UserRank) : 'user');

/**
 * Someone's rank: owner, else what the staff directory says. `storedRank` (users.rank, read from the
 * database when not given) is only used while the directory has never loaded.
 */
export async function getUserRank(userId: string | null | undefined, storedRank?: string | null): Promise<UserRank> {
  if (!userId) return 'user';
  if (isOwner(userId)) return 'owner';
  const dir = await getStaffDirectory();
  if (dir) {
    await syncStoredRanks(dir);
    return rankFromAccess(dir.members.get(userId));
  }
  if (storedRank === undefined) {
    const { query } = await import('./db');
    storedRank = (await query(`SELECT rank FROM users WHERE id = $1`, [userId])).rows[0]?.rank ?? null;
  }
  return asRank(storedRank);
}

/** Whether the staff directory has loaded (so users.rank should follow it). */
export async function directoryLoaded() {
  return !!(await getStaffDirectory());
}

let syncedSignature = '';

/** Copies the directory into users.rank (owner stays owner) and clears anyone no longer listed. */
export async function syncStoredRanks(dir: StaffDirectory) {
  const key = `${ownerId()}|${dir.signature}`;
  if (key === syncedSignature) return;
  syncedSignature = key;
  const admins: string[] = [];
  const moderators: string[] = [];
  for (const m of dir.members.values()) {
    const rank = rankFromAccess(m);
    if (rank === 'admin') admins.push(m.accountsId);
    else if (rank === 'moderator') moderators.push(m.accountsId);
  }
  try {
    const { query } = await import('./db');
    const owner = ownerId();
    await query(`UPDATE users SET rank = 'owner', updated_at = NOW() WHERE id = $1 AND rank <> 'owner'`, [owner]);
    await query(`UPDATE users SET rank = 'admin', updated_at = NOW() WHERE id = ANY($1::text[]) AND id <> $2 AND rank <> 'admin'`, [admins, owner]);
    await query(`UPDATE users SET rank = 'moderator', updated_at = NOW() WHERE id = ANY($1::text[]) AND id <> $2 AND rank <> 'moderator'`, [moderators, owner]);
    await query(
      `UPDATE users SET rank = 'user', updated_at = NOW() WHERE rank <> 'user' AND id <> $1 AND NOT (id = ANY($2::text[]))`,
      [owner, [...admins, ...moderators]]
    );
  } catch (e) {
    syncedSignature = '';
    console.warn('[serika-staff] Could not copy staff ranks into users.rank:', (e as Error).message);
  }
}
