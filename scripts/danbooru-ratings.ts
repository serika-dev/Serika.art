// Re-rates posts imported from Danbooru with Danbooru's own rating.
//
// Asks Danbooru for the current rating of every safe post that came from it
// (metadata.danbooruId, or a "danbooru-<id>.<ext>" filename), 200 at a time.
// Questionable/explicit ones are raised (ratingRaisedFrom is kept). Danbooru's
// "sensitive" is too broad to act on (fights, kisses, comic pages), so those
// only get metadata.danbooruRating = 's' as a hint: the rating-check worker
// runs the tagger on them first. Ratings are never lowered.
//
//   bun --env-file=.env.local scripts/danbooru-ratings.ts            # dry run: counts only
//   bun --env-file=.env.local scripts/danbooru-ratings.ts --apply    # write
//   ... --from=<image id>   resume after that id (the cursor is also kept in counters)

import pg from 'pg';

const APPLY = process.argv.includes('--apply');
const fromArg = process.argv.find((a) => a.startsWith('--from='));
const DANBOORU = 'https://danbooru.donmai.us';
const USER = process.env.DANBOORU_USERNAME || '';
const KEY = process.env.DANBOORU_API_KEY || '';
const ROWS_PER_SCAN = 20000;
const PARALLEL = Number(process.env.DANBOORU_PARALLEL || 4); // Danbooru requests in flight
const IDS_PER_REQUEST = 200;
const CURSOR = 'danbooruRatingCursor';

const RATING: Record<string, string> = { q: 'questionable', e: 'explicit' };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const db = new pg.Pool({ connectionString: process.env.POSTGRES_URL, max: 2, statement_timeout: 120000 });

async function danbooruRatings(ids: number[]): Promise<Map<number, string>> {
  const url = `${DANBOORU}/posts.json?limit=${IDS_PER_REQUEST}&only=id,rating&tags=id:${ids.join(',')}`;
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'SerikaArt/1.0 (serika.art rating sync)', ...(KEY ? { Authorization: `Basic ${btoa(`${USER}:${KEY}`)}` } : {}) },
      signal: AbortSignal.timeout(30000),
    }).catch((err) => err as Error);
    if (res instanceof Response && res.ok) {
      const posts = (await res.json()) as { id: number; rating: string }[];
      return new Map(posts.map((p) => [p.id, p.rating]));
    }
    const why = res instanceof Response ? `HTTP ${res.status}` : res.message;
    if (attempt >= 8) throw new Error(`Danbooru keeps failing: ${why}`);
    const wait = Math.min(60000, 2000 * 2 ** attempt);
    console.warn(`  Danbooru ${why}, retrying in ${wait / 1000}s`);
    await sleep(wait);
  }
}

async function main() {
  const saved = await db.query(`SELECT value FROM counters WHERE name = $1`, [CURSOR]);
  let cursor = fromArg ? Number(fromArg.split('=')[1]) : APPLY ? Number(saved.rows[0]?.value ?? 0) : 0;
  const max = Number((await db.query(`SELECT COALESCE(MAX(id), 0) AS max FROM images`)).rows[0].max);
  console.log(`${APPLY ? 'APPLYING' : 'Dry run'} from image id ${cursor} to ${max}`);

  const totals = { checked: 0, hinted: 0, questionable: 0, explicit: 0, missing: 0 };
  const started = Date.now();
  while (cursor < max) {
    const rows = await db.query<{ id: number; danbooru_id: string }>(
      `SELECT id, COALESCE(metadata->>'danbooruId', substring(original_filename from '^danbooru-([0-9]+)\\.')) AS danbooru_id
       FROM images
       WHERE id > $1 AND id <= $1 + $2 AND rating = 'safe' AND deleted = FALSE
         AND (metadata ? 'danbooruId' OR original_filename LIKE 'danbooru-%')
       ORDER BY id`,
      [cursor, ROWS_PER_SCAN]
    );
    const posts = rows.rows
      .map((r) => ({ id: r.id, danbooruId: Number(r.danbooru_id) }))
      .filter((p) => Number.isSafeInteger(p.danbooruId) && p.danbooruId > 0);

    // Ask Danbooru about 200 posts per request, PARALLEL requests at a time
    const chunks: (typeof posts)[] = [];
    for (let i = 0; i < posts.length; i += IDS_PER_REQUEST) chunks.push(posts.slice(i, i + IDS_PER_REQUEST));
    const answers: Map<number, string>[] = new Array(chunks.length);
    let next = 0;
    await Promise.all(
      Array.from({ length: Math.min(PARALLEL, chunks.length) }, async () => {
        while (next < chunks.length) {
          const n = next++;
          answers[n] = await danbooruRatings([...new Set(chunks[n].map((p) => p.danbooruId))]);
        }
      })
    );
    const changes = { ids: [] as number[], danbooru: [] as string[], rating: [] as string[] };
    for (let c = 0; c < chunks.length; c++) {
      const ratings = answers[c];
      for (const p of chunks[c]) {
        const r = ratings.get(p.danbooruId);
        totals.checked++;
        if (!r) totals.missing++;
        else if (r === 's') {
          totals.hinted++;
          changes.ids.push(p.id);
          changes.danbooru.push(r);
          changes.rating.push('safe');
        } else if (RATING[r]) {
          totals[RATING[r] as 'questionable' | 'explicit']++;
          changes.ids.push(p.id);
          changes.danbooru.push(r);
          changes.rating.push(RATING[r]);
        }
      }
    }
    {
      if (APPLY && changes.ids.length) {
        await db.query(
          `UPDATE images i
           SET rating = u.rating,
               metadata = COALESCE(i.metadata, '{}'::jsonb) || jsonb_build_object('danbooruRating', u.dr)
                 || CASE WHEN u.rating <> i.rating THEN jsonb_build_object('ratingRaisedFrom', i.rating) ELSE '{}'::jsonb END
           FROM UNNEST($1::int[], $2::text[], $3::text[]) AS u(id, dr, rating)
           WHERE i.id = u.id AND i.rating = 'safe'`,
          [changes.ids, changes.danbooru, changes.rating]
        );
      }
    }

    cursor += ROWS_PER_SCAN;
    if (APPLY) {
      await db.query(
        `INSERT INTO counters (name, value) VALUES ($1, $2) ON CONFLICT (name) DO UPDATE SET value = EXCLUDED.value`,
        [CURSOR, cursor]
      );
    }
    const mins = ((Date.now() - started) / 60000).toFixed(1);
    console.log(`id ${cursor}/${max} · ${mins} min · checked ${totals.checked} · sensitive hints ${totals.hinted} · questionable ${totals.questionable} · explicit ${totals.explicit} · gone from Danbooru ${totals.missing}`);
    if (!APPLY && totals.checked >= 20000) {
      console.log('Dry run stops after 20,000 posts (a sample); run with --apply for all of them.');
      break;
    }
  }
  console.log('Done', totals);
  await db.end();
}

main().catch(async (err) => {
  console.error(err);
  await db.end();
  process.exit(1);
});
