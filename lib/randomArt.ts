// Picking for /api/art/random without showing the same artwork twice in a row.

const MAX_EXCLUDE = 50;

/** Post ids from ?exclude=1,2,3 (the ones a viewer saw lately), capped and sanitised. */
export function parseExclude(value: string | null): Set<number> {
  const ids = (value ?? '')
    .split(',')
    .slice(0, MAX_EXCLUDE)
    .map((v) => Number(v))
    .filter((n) => Number.isSafeInteger(n) && n > 0);
  return new Set(ids);
}

/**
 * A random post that is neither in `exclude` nor in `served` (handed out lately,
 * newest last). The rules loosen only when the pool is too small to honour them,
 * and the post served last is never picked again while there is any other.
 */
export function pickArt<T extends { post_id: number }>(pool: T[], exclude: Set<number>, served: number[]): T | undefined {
  const lately = new Set(served);
  const last = served[served.length - 1];
  for (const allowed of [
    (a: T) => !exclude.has(a.post_id) && !lately.has(a.post_id),
    (a: T) => !exclude.has(a.post_id) && a.post_id !== last,
    (a: T) => a.post_id !== last,
    () => true,
  ]) {
    const options = pool.filter(allowed);
    if (options.length > 0) return options[Math.floor(Math.random() * options.length)];
  }
  return undefined;
}
