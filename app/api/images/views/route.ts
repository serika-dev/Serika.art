import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { NO_STORE_HEADERS } from '@/lib/cacheHeaders';

const MAX_IDS = 100;

// Views from feed previews: lib/previewViews.ts sends the sequential ids of
// posts whose cards were on screen, in batches.
export async function POST(request: NextRequest) {
  let ids: number[];
  try {
    const body = await request.json();
    ids = [...new Set<number>((Array.isArray(body?.ids) ? body.ids : []).map(Number))].filter(
      (id) => Number.isInteger(id) && id > 0
    );
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid body' }, { status: 400, headers: NO_STORE_HEADERS });
  }
  if (ids.length === 0 || ids.length > MAX_IDS) {
    return NextResponse.json(
      { success: false, error: `Send 1-${MAX_IDS} ids` },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    await query(`UPDATE images SET views = views + 1 WHERE sequential_id = ANY($1::int[])`, [ids]);
    return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    console.error('Error counting preview views:', error);
    return NextResponse.json({ success: false }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
