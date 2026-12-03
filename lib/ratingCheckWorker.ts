import { getImportPool, importQuery } from '@/lib/db';
import { AutotaggerUnavailableError, UnreadableImageError, isAutotaggerConfigured } from '@/lib/autotagger';
import { checkPostSuggestive, markRatingCheckSkipped } from '@/lib/autotagApply';

// Background rating check (lib/ratingCheck.ts): scores public posts rated safe
// with CLIP's suggestive check (metadata.suggestive) and moves suggestive ones
// to sensitive (unless RATING_AUTO_RAISE=false). Of the posts imported from
// Danbooru only the ones Danbooru rates "sensitive" (metadata.danbooruRating =
// 's', a broad label: fights, kisses and comic pages too) are checked;
// Danbooru's "general" is trusted.
//
// Newest first: each batch first takes posts added since the pass began (so
// new uploads are checked within minutes), then continues down the backlog.
// Resumable, one worker across all processes, paced. Enabled with RATING_CHECK=true.

const LOCK_KEY = 72419641778;
const CURSOR = 'suggestiveCheckCursor'; // the backlog: checks ids below this; 0 = start from the newest
const TOP = 'suggestiveCheckTop'; // newest id when the pass began; posts above it are checked first
const PROCESSED = 'suggestiveCheckProcessed';
const RAISED = 'suggestiveCheckRaised';
const BATCH = 48;
const CONCURRENCY = Math.max(1, parseInt(process.env.RATING_CHECK_CONCURRENCY || '4', 10));
const SCAN_WINDOW = 20000;
const PAUSE_BETWEEN_BATCHES_MS = parseInt(process.env.RATING_CHECK_DELAY_MS || '200', 10);
const RESCAN_AFTER_MS = 6 * 60 * 60 * 1000;
const LOCK_RETRY_MS = 5 * 60 * 1000;
const TAGGER_DOWN_RETRY_MS = 60 * 1000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let started = false;

export function startRatingCheckWorker(): void {
  if (started || !isAutotaggerConfigured()) return;
  started = true;
  run().catch((err) => console.error('[rating-check] Worker stopped:', err));
}

async function setCounter(name: string, value: number, add = false) {
  await importQuery(
    `INSERT INTO counters (name, value) VALUES ($1, $2)
     ON CONFLICT (name) DO UPDATE SET value = ${add ? 'counters.value + EXCLUDED.value' : 'EXCLUDED.value'}`,
    [name, value]
  );
}

export async function getRatingCheckStatus() {
  const res = await importQuery<{ name: string; value: number }>(
    `SELECT name, value FROM counters WHERE name = ANY($1::text[])`,
    [[CURSOR, TOP, PROCESSED, RAISED]]
  );
  const values = Object.fromEntries(res.rows.map((r) => [r.name, Number(r.value)]));
  return {
    enabled: process.env.RATING_CHECK === 'true',
    cursor: values[CURSOR] ?? 0,
    processed: values[PROCESSED] ?? 0,
    raised: values[RAISED] ?? 0,
  };
}

async function run() {
  for (;;) {
    const client = await getImportPool().connect();
    let locked = false;
    try {
      locked = (await client.query(`SELECT pg_try_advisory_lock(${LOCK_KEY}) AS ok`)).rows[0].ok;
      if (locked) {
        console.log('[rating-check] Started');
        await loop();
      }
    } catch (err) {
      console.error('[rating-check] Error, restarting soon:', err);
    } finally {
      if (locked) await client.query(`SELECT pg_advisory_unlock(${LOCK_KEY})`).catch(() => {});
      client.release();
    }
    await sleep(LOCK_RETRY_MS);
  }
}

const CANDIDATE = `i.deleted = FALSE AND i.unlisted = FALSE AND i.rating = 'safe'
  AND NOT (COALESCE(i.metadata, '{}'::jsonb) ? 'suggestiveCheckedAt')
  AND (
    i.metadata->>'danbooruRating' = 's'
    OR (NOT (COALESCE(i.metadata, '{}'::jsonb) ? 'danbooruId') AND COALESCE(i.original_filename, '') NOT LIKE 'danbooru-%')
  )`;

type Post = { id: number; url: string; thumbnail_url: string | null };

/** Move the backlog cursor on, unless someone reset it while the batch ran (then theirs wins). */
async function advanceCursor(from: number, to: number) {
  await importQuery(`UPDATE counters SET value = $2 WHERE name = $3 AND value = $1`, [from, to, CURSOR]);
}

async function readCounter(name: string): Promise<number> {
  const res = await importQuery(`SELECT value FROM counters WHERE name = $1`, [name]);
  return Number(res.rows[0]?.value ?? 0);
}

async function checkAll(posts: Post[]) {
  // CONCURRENCY tagger calls at a time
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, posts.length) }, async () => {
      while (next < posts.length) {
        await checkOne(posts[next++]);
      }
    })
  );
}

async function loop() {
  for (;;) {
    let cursor = await readCounter(CURSOR);
    let top = await readCounter(TOP);
    if (cursor <= 0) {
      const max = await importQuery(`SELECT COALESCE(MAX(id), 0) + 1 AS max FROM images`);
      cursor = Number(max.rows[0].max);
      top = cursor - 1;
      await setCounter(CURSOR, cursor);
      await setCounter(TOP, top);
    }

    // New posts since the pass began
    const fresh = await importQuery<Post>(
      `SELECT i.id, i.url, i.thumbnail_url FROM images i
       WHERE i.id > $1 AND ${CANDIDATE}
       ORDER BY i.id DESC LIMIT $2`,
      [top, BATCH]
    );
    if (fresh.rows.length > 0) {
      await checkAll(fresh.rows);
      if (fresh.rows.length < BATCH) await setCounter(TOP, fresh.rows[0].id);
      await sleep(PAUSE_BETWEEN_BATCHES_MS);
      continue;
    }

    const batch = await importQuery<Post>(
      `SELECT i.id, i.url, i.thumbnail_url
       FROM images i
       WHERE i.id < $1 AND i.id >= $1 - $3 AND ${CANDIDATE}
       ORDER BY i.id DESC
       LIMIT $2`,
      [cursor, BATCH, SCAN_WINDOW]
    );

    if (batch.rows.length === 0) {
      if (cursor - SCAN_WINDOW > 0) {
        await advanceCursor(cursor, cursor - SCAN_WINDOW);
        continue;
      }
      console.log('[rating-check] Reached the oldest post, rescanning later');
      await setCounter(CURSOR, 0);
      await sleep(RESCAN_AFTER_MS);
      continue;
    }

    await checkAll(batch.rows);
    await advanceCursor(cursor, batch.rows[batch.rows.length - 1].id);
    await sleep(PAUSE_BETWEEN_BATCHES_MS);
  }
}

async function checkOne(post: Post) {
  for (;;) {
    try {
      const { raised } = await checkPostSuggestive({ id: post.id, url: post.url, thumbnailUrl: post.thumbnail_url });
      await setCounter(PROCESSED, 1, true);
      if (raised) await setCounter(RAISED, 1, true);
      return;
    } catch (err: unknown) {
      if (err instanceof AutotaggerUnavailableError) {
        // Tagger down or overloaded: wait and retry the same post
        await sleep(TAGGER_DOWN_RETRY_MS);
        continue;
      }
      const reason = err instanceof UnreadableImageError ? 'unreadable' : err instanceof Error ? err.message : String(err);
      await markRatingCheckSkipped(post.id, reason).catch(() => {});
      await setCounter(PROCESSED, 1, true);
      return;
    }
  }
}
