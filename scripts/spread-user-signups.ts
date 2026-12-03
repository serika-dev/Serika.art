// Spreads out sign-up dates that a database issue piled onto a few days.
//
// Every user created on one of the --days (default: 2026-05-16 and 2026-05-28)
// who has posts signs up shortly (up to an hour) before their first post or
// comment, whichever came first. Users without posts get a random created_at
// between the site launch (--start, default 2025-08-01) and now, never after
// their first comment.
// The old values are written to users-created-at-backup.json first.
//
//   bun --env-file=.env.local scripts/spread-user-signups.ts            # dry run
//   bun --env-file=.env.local scripts/spread-user-signups.ts --apply
//   ... --days=2026-05-16,2026-05-28
//   ... --start=2025-08-01   earliest random sign-up date
//   ... --restore   put the backed-up dates back

import { existsSync, readFileSync, writeFileSync } from 'fs';
import pg from 'pg';

const APPLY = process.argv.includes('--apply');
const RESTORE = process.argv.includes('--restore');
const DAYS = (process.argv.find((a) => a.startsWith('--days='))?.split('=')[1] ?? '2026-05-16,2026-05-28').split(',');
const START = process.argv.find((a) => a.startsWith('--start='))?.split('=')[1] ?? '2025-08-01';
const BACKUP = 'users-created-at-backup.json';

const db = new pg.Pool({ connectionString: process.env.POSTGRES_URL, max: 2 });

type Row = { id: string; created_at: Date; updated_at: Date; first_post: Date | null; first_comment: Date | null };

async function restore() {
  const saved: { id: string; created_at: string; updated_at: string }[] = JSON.parse(readFileSync(BACKUP, 'utf-8'));
  await db.query(
    `UPDATE users u SET created_at = b.created_at, updated_at = b.updated_at
       FROM jsonb_to_recordset($1::jsonb) AS b(id text, created_at timestamptz, updated_at timestamptz)
      WHERE u.id = b.id`,
    [JSON.stringify(saved)]
  );
  console.log(`Restored ${saved.length} users`);
}

async function main() {
  if (RESTORE) return restore();

  const { rows } = await db.query<Row>(
    `SELECT u.id, u.created_at, u.updated_at,
            (SELECT min(created_at) FROM images WHERE user_id = u.id) AS first_post,
            (SELECT min(created_at) FROM comments WHERE user_id = u.id) AS first_comment
       FROM users u
      WHERE (u.created_at AT TIME ZONE 'UTC')::date = ANY($1::date[])`,
    [DAYS]
  );
  const start = Date.parse(`${START}T00:00:00Z`);
  if (Number.isNaN(start)) throw new Error(`--start=${START} is not a date`);
  const end = Date.now();

  let fromPosts = 0;
  const moves = rows.map((r) => {
    const post = r.first_post?.getTime();
    const comment = r.first_comment?.getTime();
    let t: Date;
    if (post) {
      fromPosts++;
      t = new Date(Math.min(post, comment ?? post) - Math.random() * 60 * 60 * 1000);
    } else {
      const latest = comment && comment > start && comment < end ? comment : end;
      t = new Date(start + Math.random() * (latest - start));
    }
    return { id: r.id, created_at: t.toISOString(), updated_at: new Date(Math.max(r.updated_at.getTime(), t.getTime())).toISOString() };
  });

  const perMonth = new Map<string, number>();
  for (const m of moves) perMonth.set(m.created_at.slice(0, 7), (perMonth.get(m.created_at.slice(0, 7)) ?? 0) + 1);
  console.log(`${APPLY ? 'Moving' : 'Dry run:'} ${moves.length} users: ${fromPosts} to their first post, the rest random from ${new Date(start).toISOString().slice(0, 10)} to now`);
  console.log([...perMonth].sort().map(([m, n]) => `  ${m}  ${n}`).join('\n'));
  if (!APPLY) return;

  if (existsSync(BACKUP)) throw new Error(`${BACKUP} already exists; move it away first so the original dates are not lost`);
  writeFileSync(
    BACKUP,
    JSON.stringify(rows.map((r) => ({ id: r.id, created_at: r.created_at.toISOString(), updated_at: r.updated_at.toISOString() })))
  );
  const res = await db.query(
    `UPDATE users u SET created_at = m.created_at, updated_at = m.updated_at
       FROM jsonb_to_recordset($1::jsonb) AS m(id text, created_at timestamptz, updated_at timestamptz)
      WHERE u.id = m.id`,
    [JSON.stringify(moves)]
  );
  console.log(`Updated ${res.rowCount} users; old dates in ${BACKUP}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.end());
