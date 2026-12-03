// Counts a view when a post's card has been on screen in a feed.
//
// Each post counts once per tab (remembered in sessionStorage), and the ids are
// sent in batches so a scrolled feed costs a request every few seconds rather
// than one per card. Opening the post itself is counted separately.

const SEEN_KEY = 'serika:previewViews';
const FLUSH_MS = 3000;
const MAX_BATCH = 100;

let seen: Set<number> | null = null;
const pending = new Set<number>();
let timer: ReturnType<typeof setTimeout> | null = null;

function seenSet(): Set<number> {
  if (seen) return seen;
  try {
    seen = new Set(JSON.parse(sessionStorage.getItem(SEEN_KEY) || '[]'));
  } catch {
    seen = new Set();
  }
  return seen;
}

function remember() {
  try {
    // Newest 2000 are plenty to stop recounts while scrolling back and forth
    sessionStorage.setItem(SEEN_KEY, JSON.stringify([...seenSet()].slice(-2000)));
  } catch {
    // Private mode or full storage: posts may count again after a reload
  }
}

function flush() {
  if (timer) clearTimeout(timer);
  timer = null;
  while (pending.size) {
    const ids = [...pending].slice(0, MAX_BATCH);
    ids.forEach((id) => pending.delete(id));
    const body = JSON.stringify({ ids });
    const sent =
      typeof navigator !== 'undefined' &&
      navigator.sendBeacon?.('/api/images/views', new Blob([body], { type: 'application/json' }));
    if (!sent) {
      fetch('/api/images/views', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
      }).catch(() => {});
    }
  }
}

if (typeof window !== 'undefined') {
  // Send what's queued when the tab is hidden or closed
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });
}

export function countPreviewView(sequentialId: number | undefined) {
  if (!sequentialId || !Number.isInteger(sequentialId)) return;
  const s = seenSet();
  if (s.has(sequentialId)) return;
  s.add(sequentialId);
  remember();
  pending.add(sequentialId);
  if (pending.size >= MAX_BATCH) flush();
  else if (!timer) timer = setTimeout(flush, FLUSH_MS);
}
