import { cacheGet, cacheSet } from '@/lib/db';

// Stale-while-revalidate cache for API answers that are expensive to compute
// but fine to be a little old (trending, profile stats, similar posts, tag
// samples). A fresh value is returned as is; a stale one is returned at once
// while a single background run refreshes it; only a cold key waits.

const inflight = new Map<string, Promise<unknown>>();

function refresh<T>(key: string, fn: () => Promise<T>, keepSeconds: number): Promise<T> {
  let run = inflight.get(key) as Promise<T> | undefined;
  if (!run) {
    run = fn()
      .then(async (value) => {
        await cacheSet(key, JSON.stringify({ at: Date.now(), value }), keepSeconds).catch(() => {});
        return value;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, run);
  }
  return run;
}

/**
 * @param freshSeconds how long a value is served without refreshing
 * @param keepSeconds how long a stale value may still be served while it refreshes
 */
export async function swr<T>(
  key: string,
  freshSeconds: number,
  fn: () => Promise<T>,
  keepSeconds = Math.max(freshSeconds * 24, 3600)
): Promise<T> {
  const raw = await cacheGet(key).catch(() => null);
  if (raw) {
    try {
      const { at, value } = JSON.parse(raw) as { at: number; value: T };
      if (Date.now() - at > freshSeconds * 1000) {
        refresh(key, fn, keepSeconds).catch(() => {}); // background; errors keep the stale value
      }
      return value;
    } catch {
      // corrupt entry: recompute below
    }
  }
  return refresh(key, fn, keepSeconds);
}
