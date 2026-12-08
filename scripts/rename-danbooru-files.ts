// Gives imported posts UUID filenames everywhere, so nothing about a post says
// "danbooru-<post id>". Newest posts first, resumable.
//
// For each post whose url, thumbnail_url or original_filename mentions danbooru:
//   - copies the image to uploads/<uuid>.<ext> and the thumbnail to
//     thumbnails/<uuid>.<ext> (server-side B2 copies, nothing is downloaded)
//   - points the post at the copies, sets original_filename to "<uuid>.<ext>",
//     keeps the uuid in metadata.fileId and the Danbooru id in
//     metadata.danbooruId (the import checks rely on it once the filename is gone)
//   - repoints image_samples rows that used the original file as their sample
// Posts whose files were already renamed only get their original_filename fixed.
//
// The old objects are kept (cached pages and shared links keep working); their
// keys are appended to renamed-danbooru-files.log so they can be removed later.
// Progress is saved in renamed-danbooru-files.cursor; rerunning continues there.
//
//   bun --env-file=.env.local scripts/rename-danbooru-files.ts                  # dry run, 20 posts
//   bun --env-file=.env.local scripts/rename-danbooru-files.ts --apply          # everything
//   ... --limit=100      stop after this many posts
//   ... --parallel=256   concurrent posts (default 128; B2 throttles copies past ~250)
//   ... --batch=5000     posts per batch (cursor saved after each)
//   ... --ids=12,34      only these posts (by images.id); ignores the cursor
//   ... --restart        ignore the saved cursor and start from the newest post

import { randomUUID } from 'crypto';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'fs';
import pg from 'pg';
import { CopyObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { FetchHttpHandler } from '@smithy/fetch-http-handler';
import { b2KeyFromUrl } from '../lib/b2';

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const APPLY = process.argv.includes('--apply');
const LIMIT = Number(arg('limit') ?? (APPLY ? Infinity : 20));
const PARALLEL = Number(arg('parallel') ?? 128);
const IDS = arg('ids')?.split(',').map(Number).filter(Number.isInteger) ?? null;
const BATCH = Number(arg('batch') ?? 5000); // each batch waits for its slowest post, so keep them big
const LOG = 'renamed-danbooru-files.log';
const CURSOR = 'renamed-danbooru-files.cursor';
const bucket = process.env.B2_BUCKET_NAME!;

// Own client on fetch: under Bun the app's https.Agent client funnels every
// request through a handful of sockets, so copies queued up at ~40 posts/s
const b2Client = new S3Client({
  region: process.env.B2_ENDPOINT!.replace('s3.', '').replace('.backblazeb2.com', ''),
  endpoint: `https://${process.env.B2_ENDPOINT}`,
  credentials: { accessKeyId: process.env.B2_KEY_ID!, secretAccessKey: process.env.B2_APPLICATION_KEY! },
  requestHandler: new FetchHttpHandler({ requestTimeout: 120000 }),
});

const db = new pg.Pool({ connectionString: process.env.POSTGRES_URL, max: Math.min(PARALLEL, 16) });

type Row = { id: number; url: string; thumbnail_url: string | null; original_filename: string | null; file_id: string | null; danbooru_id: string | null };

const MATCH = `(url LIKE '%danbooru-%' OR thumbnail_url LIKE '%danbooru-%' OR original_filename LIKE '%danbooru%')`;
const COLUMNS = `id, url, thumbnail_url, original_filename, metadata->>'fileId' AS file_id, metadata->>'danbooruId' AS danbooru_id`;

type AwsError = { name?: string; message?: string; $metadata?: { httpStatusCode?: number } };
const isMissing = (err: unknown) => {
  const e = err as AwsError;
  return e?.$metadata?.httpStatusCode === 404 || e?.name === 'NoSuchKey';
};

async function copy(fromKey: string, toKey: string) {
  for (let attempt = 1; ; attempt++) {
    try {
      await b2Client.send(
        new CopyObjectCommand({
          Bucket: bucket,
          CopySource: encodeURI(`${bucket}/${fromKey}`),
          Key: toKey,
          CacheControl: 'public, max-age=31536000',
          MetadataDirective: 'COPY',
        })
      );
      return;
    } catch (err) {
      if (isMissing(err) || attempt >= 5) throw err;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt)); // B2 503 "slow down" and blips
    }
  }
}

const withKey = (url: string, key: string) => `${new URL(url).origin}/${key}`;
const extOf = (key: string) => (key.match(/\.([a-z0-9]+)$/i)?.[1] || 'jpg').toLowerCase();
const isDanbooruUrl = (url: string | null) => !!url && url.includes('danbooru-') && /^https?:\/\//.test(url);

let renamedFiles = 0;
let fixedNames = 0;
let missing = 0;

async function rename(row: Row) {
  const moveMain = isDanbooruUrl(row.url);
  const moveThumb = isDanbooruUrl(row.thumbnail_url);
  // Already-renamed posts keep the uuid their files have
  const keptId = !moveMain ? row.url.match(/\/([0-9a-f-]{36})\.[a-z0-9]+$/i)?.[1] ?? row.file_id : null;
  const fileId = keptId || randomUUID();

  const mainKey = moveMain ? b2KeyFromUrl(row.url) : null;
  const thumbKey = moveThumb ? b2KeyFromUrl(row.thumbnail_url!) : null;
  const newMainKey = mainKey ? `uploads/${fileId}.${extOf(mainKey)}` : null;
  const newThumbKey = thumbKey ? `thumbnails/${fileId}.${extOf(thumbKey)}` : null;
  const newUrl = newMainKey ? withKey(row.url, newMainKey) : row.url;
  const newThumb = newThumbKey ? withKey(row.thumbnail_url!, newThumbKey) : row.thumbnail_url;
  const newName = `${fileId}.${extOf(newUrl)}`;
  const danbooruId = row.danbooru_id ?? (row.original_filename || row.url).match(/danbooru-(\d+)/)?.[1] ?? null;

  if (!APPLY) {
    console.log(`  ${row.id}: ${row.url}\n     → ${newUrl}\n     thumb → ${newThumb}\n     name ${row.original_filename} → ${newName}, danbooruId ${danbooruId}`);
    return;
  }

  try {
    await Promise.all([
      mainKey && newMainKey ? copy(mainKey, newMainKey) : null,
      thumbKey && newThumbKey ? copy(thumbKey, newThumbKey) : null,
    ]);
  } catch (err) {
    if (isMissing(err)) {
      // The file is gone from the bucket; leave the post for remove-broken-images
      missing++;
      return;
    }
    throw err;
  }

  const meta: Record<string, unknown> = { fileId };
  if (danbooruId && !row.danbooru_id) meta.danbooruId = Number(danbooruId);
  const res = await db.query(
    `WITH u AS (
       UPDATE images
          SET url = $2, thumbnail_url = $3, original_filename = $4,
              metadata = COALESCE(metadata, '{}'::jsonb) || $5::jsonb
        WHERE id = $1 AND url = $6
        RETURNING id
     ), s AS (
       UPDATE image_samples SET url = $2 WHERE image_id IN (SELECT id FROM u) AND url = $6 AND $2 <> $6
       RETURNING 1
     )
     SELECT (SELECT count(*) FROM u)::int AS n`,
    [row.id, newUrl, newThumb, newName, JSON.stringify(meta), row.url]
  );
  if (res.rows[0].n !== 1) throw new Error(`changed while renaming; copies left at ${newMainKey}`);
  if (mainKey || thumbKey) {
    renamedFiles++;
    appendFileSync(LOG, [mainKey, thumbKey].filter(Boolean).join('\n') + '\n');
  } else {
    fixedNames++;
  }
}

async function main() {
  let cursor = 2147483647; // int4 max: start above the newest post
  if (!IDS && APPLY && !process.argv.includes('--restart') && existsSync(CURSOR)) {
    cursor = Number(readFileSync(CURSOR, 'utf8').trim()) || cursor;
    console.log(`Continuing below post id ${cursor}`);
  }
  console.log(APPLY ? `Renaming (parallel ${PARALLEL})` : 'Dry run');

  let seen = 0, failed = 0;
  const started = Date.now();
  while (seen < LIMIT) {
    const { rows } = IDS
      ? await db.query<Row>(`SELECT ${COLUMNS} FROM images WHERE id = ANY($1::int[]) AND ${MATCH} ORDER BY id DESC`, [IDS])
      : await db.query<Row>(
          `SELECT ${COLUMNS} FROM images WHERE id < $1 AND ${MATCH} ORDER BY id DESC LIMIT $2`,
          [cursor, Math.min(BATCH, LIMIT - seen)]
        );
    if (rows.length === 0) break;

    let next = 0;
    await Promise.all(
      Array.from({ length: Math.min(PARALLEL, rows.length) }, async () => {
        while (next < rows.length) {
          const row = rows[next++];
          try {
            await rename(row);
          } catch (err) {
            failed++;
            console.error(`  post ${row.id}: ${(err as AwsError)?.message || err}`);
          }
        }
      })
    );
    seen += rows.length;
    cursor = rows[rows.length - 1].id;
    if (APPLY && !IDS) writeFileSync(CURSOR, String(cursor));
    if (APPLY) {
      const rate = seen / ((Date.now() - started) / 1000);
      console.log(`  ${seen} posts (${renamedFiles} moved, ${fixedNames} names fixed, ${missing} missing, ${failed} failed) · ${rate.toFixed(1)}/s · below id ${cursor}`);
    }
    if (IDS) break;
  }
  console.log(`Done: ${seen} posts, ${renamedFiles} moved, ${fixedNames} names fixed, ${missing} missing files, ${failed} failed${APPLY ? `; old keys in ${LOG}` : ''}`);
  await db.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
