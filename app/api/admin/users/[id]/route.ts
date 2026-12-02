import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { STAFF_ADMIN_URL, STAFF_MANAGED_MESSAGE } from '@/lib/staff';

/**
 * Ranks can no longer be changed here: moderators and admins are managed on serika.moe
 * (Admin → Staff), and the owner is set with SERIKA_ART_OWNER_ID.
 */
export async function PATCH() {
  const user = await getCurrentUser();
  if (!user || (user.rank !== 'admin' && user.rank !== 'owner')) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 403 });
  }
  return NextResponse.json({ success: false, error: STAFF_MANAGED_MESSAGE, manageUrl: STAFF_ADMIN_URL }, { status: 403 });
}
