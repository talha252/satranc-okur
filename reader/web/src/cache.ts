// Both URLs are intercepted on device. WebView only reads local files.
export let cached: {revision?: string; articles?: unknown[]} = {};
export let rejected = false;
export async function loadCache() {
  try {
    const snapshot = await fetch('/reader-catalog.json', { cache: 'no-store' }).then(r => r.json());
    if (typeof snapshot?.revision === 'string' && snapshot.revision && Array.isArray(snapshot.articles)) {
      cached = snapshot;
      rejected = sessionStorage.getItem('bad-catalog') === snapshot.revision;
    }
  } catch { /* First launch or missing cache. */ }
}
export function rejectCache() {
  rejected = true;
  try { sessionStorage.setItem('bad-catalog', cached.revision ?? ''); } catch { /* optional */ }
}
