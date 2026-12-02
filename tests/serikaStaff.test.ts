// The serika.moe staff directory client and the rank it gives (no network, no database).
// Run: bun --no-env-file test tests   (or: node --experimental-strip-types --test tests/)
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  __resetStaffDirectory,
  getStaffAccess,
  getStaffDirectory,
  hasStaffPermission,
  isStaffAdmin,
  staffDirectoryUrl,
} from '../lib/serika-staff';
import { getUserRank, isAdminRank, isModeratorRank, isOwner, rankFromAccess, DEFAULT_OWNER_ID } from '../lib/staff';

const MOD_ID = '6620f0c2a1b2c3d4e5f60718';
const ADMIN_ID = '6620f0c2a1b2c3d4e5f60719';
const LIST = {
  product: 'art',
  roles: { admin: ['*'], moderator: ['moderate'] },
  staff: [
    { accountsId: MOD_ID, email: 'mod@serika.moe', username: 'Mod', roles: ['moderator'], permissions: ['moderate'] },
    { accountsId: ADMIN_ID, email: 'admin@serika.moe', username: 'Admin', roles: ['admin'], permissions: ['*'] },
  ],
  generatedAt: '2026-12-02T10:00:00.000Z',
};

let clock = 1_000_000;
let calls: { url: string; auth: string | null }[] = [];
let respond: () => Promise<Response> = async () => Response.json(LIST);
const realFetch = globalThis.fetch;
const realWarn = console.warn;
let warnings: string[] = [];

const flush = async () => {
  for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
};

beforeEach(() => {
  clock = 1_000_000;
  calls = [];
  warnings = [];
  respond = async () => Response.json(LIST);
  process.env.SERIKA_STAFF_KEY = 'test-key';
  delete process.env.SERIKA_STAFF_URL;
  delete process.env.SERIKA_ART_OWNER_ID;
  __resetStaffDirectory(() => clock);
  console.warn = (...args: unknown[]) => void warnings.push(args.join(' '));
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), auth: new Headers(init?.headers).get('authorization') });
    return respond();
  }) as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = realFetch;
  console.warn = realWarn;
});

test('reads the product list with the Bearer key', async () => {
  assert.equal(staffDirectoryUrl(), 'https://serika.moe/api/internal/staff/art');
  const access = await getStaffAccess(MOD_ID);
  assert.deepEqual(access, { roles: ['moderator'], permissions: ['moderate'] });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].auth, 'Bearer test-key');
});

test('anyone not in the list is not staff, and the fallback is ignored once loaded', async () => {
  const fallback = () => ({ roles: ['admin'], permissions: ['*'] });
  assert.equal(await getStaffAccess('someone-else', fallback), null);
});

test('caches the list for 60 seconds', async () => {
  await getStaffDirectory();
  clock += 59_000;
  await getStaffDirectory();
  assert.equal(calls.length, 1);
  clock += 2_000;
  await getStaffDirectory();
  await flush();
  assert.equal(calls.length, 2);
});

test('keeps the last good list when a refresh fails, for up to 24 hours', async () => {
  await getStaffDirectory();
  respond = async () => new Response('down', { status: 503 });
  clock += 61_000;
  assert.ok(await getStaffAccess(MOD_ID));
  await flush();
  assert.ok(await getStaffAccess(MOD_ID), 'still staff after the failed refresh');
  assert.equal(warnings.length, 1);

  clock += 24 * 60 * 60_000;
  assert.equal(await getStaffAccess(MOD_ID), null, 'a list older than 24 hours makes nobody staff');
  assert.equal(await getStaffAccess(MOD_ID, () => ({ roles: ['admin'], permissions: ['*'] })), null, 'no fallback once loaded');
});

test('falls back to the local check only when the list never loaded', async () => {
  respond = async () => {
    throw new Error('connect ECONNREFUSED');
  };
  const local = { roles: ['moderator'], permissions: ['moderate'] };
  assert.equal(await getStaffDirectory(), null);
  assert.deepEqual(await getStaffAccess(MOD_ID, () => local), local);
  assert.equal(await getStaffAccess(MOD_ID), null);
  assert.equal(warnings.length, 1, 'warns once');
});

test('falls back when SERIKA_STAFF_KEY is not set, without calling serika.moe', async () => {
  delete process.env.SERIKA_STAFF_KEY;
  assert.deepEqual(await getStaffAccess(MOD_ID, () => ({ roles: [], permissions: ['x'] })), { roles: [], permissions: ['x'] });
  assert.equal(calls.length, 0);
});

test("'*' grants every permission", () => {
  const admin = { roles: ['admin'], permissions: ['*'] };
  const mod = { roles: ['moderator'], permissions: ['moderate'] };
  assert.equal(hasStaffPermission(admin, 'moderate'), true);
  assert.equal(hasStaffPermission(admin, 'anything.else'), true);
  assert.equal(hasStaffPermission(mod, 'moderate'), true);
  assert.equal(hasStaffPermission(mod, 'anything.else'), false);
  assert.equal(hasStaffPermission(null, 'moderate'), false);
  assert.equal(isStaffAdmin(admin), true);
  assert.equal(isStaffAdmin(mod), false);
});

test('ranks come from the directory: admin, moderator, or user', async () => {
  assert.equal(rankFromAccess(await getStaffAccess(ADMIN_ID)), 'admin');
  assert.equal(rankFromAccess(await getStaffAccess(MOD_ID)), 'moderator');
  assert.equal(rankFromAccess(await getStaffAccess('someone-else')), 'user');
  assert.equal(isModeratorRank(rankFromAccess(await getStaffAccess(MOD_ID))), true);
  assert.equal(isAdminRank(rankFromAccess(await getStaffAccess(MOD_ID))), false);
  assert.equal(isAdminRank(rankFromAccess(await getStaffAccess(ADMIN_ID))), true);
});

test('the product owner keeps full access, and can be moved with SERIKA_ART_OWNER_ID', async () => {
  assert.equal(isOwner(DEFAULT_OWNER_ID), true);
  assert.equal(await getUserRank(DEFAULT_OWNER_ID), 'owner');
  assert.equal(isAdminRank(await getUserRank(DEFAULT_OWNER_ID)), true);
  process.env.SERIKA_ART_OWNER_ID = ADMIN_ID;
  assert.equal(isOwner(DEFAULT_OWNER_ID), false);
  assert.equal(isOwner(ADMIN_ID), true);
});
