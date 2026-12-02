// Picking for /api/art/random (no network, no database).
// Run: bun --no-env-file test tests   (or: node --experimental-strip-types --test tests/)
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseExclude, pickArt } from '../lib/randomArt';

const pool = Array.from({ length: 10 }, (_, i) => ({ post_id: i + 1 }));

describe('random art picking', () => {
  it('never repeats a post served lately or excluded by the viewer', () => {
    for (let run = 0; run < 500; run++) {
      const art = pickArt(pool, new Set([1, 2, 3]), [4, 5, 6])!;
      assert.ok(![1, 2, 3, 4, 5, 6].includes(art.post_id));
    }
  });

  it('serves a whole run without back-to-back repeats', () => {
    const served: number[] = [];
    for (let i = 0; i < 500; i++) {
      const art = pickArt(pool, new Set(), served.slice(-5))!;
      assert.notEqual(art.post_id, served[served.length - 1]);
      served.push(art.post_id);
    }
  });

  it('still answers when everything is excluded, avoiding the last one', () => {
    const all = new Set(pool.map((a) => a.post_id));
    for (let run = 0; run < 100; run++) assert.notEqual(pickArt(pool, all, [7])!.post_id, 7);
    assert.equal(pickArt([{ post_id: 1 }], new Set([1]), [1])!.post_id, 1);
    assert.equal(pickArt([], new Set(), []), undefined);
  });

  it('reads ?exclude= safely', () => {
    assert.deepEqual([...parseExclude('3,abc,-1,4.5,7,,9007199254740993')], [3, 7]);
    assert.equal(parseExclude(null).size, 0);
    assert.equal(parseExclude(Array.from({ length: 80 }, (_, i) => i + 1).join(',')).size, 50);
  });
});
