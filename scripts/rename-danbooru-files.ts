// Gives imported posts UUID filenames on the CDN, so their URLs no longer say
// "danbooru-<post id>". Newest posts first.
//
// For each post whose url contains "danbooru-": copies the image to
// uploads/<uuid>.<ext> and the thumbnail to thumbnails/<uuid>.jpg, then points
// the post at the copies and records metadata.fileId. The old objects are kept
// (links people already shared keep working); their keys are written to
// renamed-danbooru-files.log so they can be removed later.
//
//   bun --env-file=.env.local scripts/rename-danbooru-files.ts                 # dry run
//   bun --env-file=.env.local scripts/rename-danbooru-files.ts --apply         # newest 1000
//   ... --limit=5000   how many of the newest posts to look at
//   ... --ids=12,34    only these posts (by images.id), whatever their age

import { randomUUID } from 'crypto';
import { appendFileSync } from 'fs';
import pg from 'pg';
import { CopyObjectCommand } from '@aws-sdk/client-s3';
import { b2Client, b2KeyFromUrl } from '../lib/b2';

const APPLY = process.argv.includes('--apply');
const LIMIT = Number(process.argv.find((a) => a.startsWith('--limit='))?.split('=')[1] ?? 1000);
const IDS = process.argv.find((a) => a.startsWith('--ids='))?.slice(6).split(',').map(Number).filter(Number.isInteger) ?? null;
const PARALLEL = 8;
const LOG = 'renamed-danbooru-files.log';
const bucket = process.env.B2_BUCKET_NAME!;

const db = new pg.Pool({ connectionString: process.env.POSTGRES_URL, max: 4 });

type Row = { id: number; url: string; thumbnail_url: string | null };

async function copy(fromKey: string, toKey: string) {
  await b2Client.send(
    new CopyObjectCommand({
      Bucket: bucket,
      CopySource: encodeURI(`${bucket}/${fromKey}`),
      Key: toKey,
      CacheControl: 'public, max-age=31536000',
      MetadataDirective: 'COPY',
    })
  );
}

function withKey(url: string, key: string) {
  const u = new URL(url);
  return `${u.origin}/${key}`;
}

async function rename(row: Row) {
  const fileId = randomUUID();
  const mainKey = b2KeyFromUrl(row.url);
  const ext = mainKey.split('.').pop()!.toLowerCase();
  const newMainKey = `uploads/${fileId}.${ext}`;
  const thumbKey = row.thumbnail_url?.includes('danbooru-') ? b2KeyFromUrl(row.thumbnail_url) : null;
  const newThumbKey = thumbKey ? `thumbnails/${fileId}.jpg` : null;

  if (!APPLY) return;
  await copy(mainKey, newMainKey);
  if (thumbKey && newThumbKey) await copy(thumbKey, newThumbKey);

  const res = await db.query(
    `UPDATE images
        SET url = $2, thumbnail_url = $3,
            metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('fileId', $4::text)
      WHERE id = $1 AND url = $5`,
    [row.id, withKey(row.url, newMainKey), newThumbKey ? withKey(row.thumbnail_url!, newThumbKey) : row.thumbnail_url, fileId, row.url]
  );
  if (res.rowCount !== 1) throw new Error(`post ${row.id} changed while renaming; copies left at ${newMainKey}`);
  appendFileSync(LOG, [mainKey, thumbKey].filter(Boolean).join('\n') + '\n');
}

async function main() {
  const { rows } = IDS
    ? await db.query<Row>(
        `SELECT id, url, thumbnail_url FROM images WHERE id = ANY($1::int[]) AND url LIKE '%danbooru-%' ORDER BY id DESC`,
        [IDS]
      )
    : await db.query<Row>(
        `SELECT id, url, thumbnail_url FROM (SELECT id, url, thumbnail_url FROM images ORDER BY id DESC LIMIT $1) x
          WHERE url LIKE '%danbooru-%' ORDER BY id DESC`,
        [LIMIT]
      );
  console.log(`${APPLY ? 'Renaming' : 'Dry run:'} ${rows.length} ${IDS ? `of ${IDS.length} listed` : `of the newest ${LIMIT}`} posts`);

  let next = 0, done = 0, failed = 0;
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      while (next < rows.length) {
        const row = rows[next++];
        try {
          await rename(row);
          if (++done % 100 === 0) console.log(`  ${done}/${rows.length}`);
        } catch (err: any) {
          failed++;
          console.error(`  post ${row.id}: ${err?.message || err}`);
        }
      }
    })
  );
  console.log(`Done: ${done} renamed, ${failed} failed${APPLY ? `; old keys in ${LOG}` : ''}`);
  await db.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
