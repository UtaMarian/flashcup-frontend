import { useCallback, useEffect, useRef, useState } from "react";

/* ---------------------------------------------------------
   Tiny stale-while-revalidate cache for read-only GETs.
   - Data lives for the whole SPA session (module-level Map),
     so going back to a tab / page shows it instantly.
   - Past `ttl` the cached value is still shown immediately and
     refreshed in the background.
   - Concurrent requests for the same key share one promise.
--------------------------------------------------------- */

const store = new Map(); // key -> { data, at, promise }

export function peek(key) {
  return key ? store.get(key)?.data : undefined;
}

export function fetchCached(key, fetcher, { ttl = 30000, force = false } = {}) {
  const e = store.get(key);
  if (!force && e && e.data !== undefined && Date.now() - e.at < ttl) return Promise.resolve(e.data);
  if (e?.promise) return e.promise;
  const p = fetcher()
    .then((data) => { store.set(key, { data, at: Date.now() }); return data; })
    .catch((err) => { const cur = store.get(key); if (cur) delete cur.promise; throw err; });
  store.set(key, { ...(e || {}), promise: p });
  return p;
}

/** Warm the cache when the browser is idle (never throws). */
export function prefetch(key, fetcher, opts) {
  if (!key) return;
  const run = () => { fetchCached(key, fetcher, opts).catch(() => {}); };
  if (typeof window !== "undefined" && window.requestIdleCallback) window.requestIdleCallback(run, { timeout: 1500 });
  else setTimeout(run, 200);
}

/** Drop cached entries whose key starts with `prefix` (after a mutation). */
export function invalidate(prefix) {
  for (const k of store.keys()) if (k.startsWith(prefix)) store.delete(k);
}

/**
 * React hook: `{ data, error, loading, reload }`. `key` null/"" = idle.
 * Cached data (even stale) is returned on the first render — no spinner flash.
 */
export function useCached(key, fetcher, { ttl = 30000 } = {}) {
  const [state, setState] = useState(() => ({ key, data: peek(key), error: null }));
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    if (!key) { setState({ key, data: undefined, error: null }); return undefined; }
    let alive = true;
    setState({ key, data: peek(key), error: null });
    fetchCached(key, () => fetcherRef.current(), { ttl })
      .then((data) => { if (alive) setState({ key, data, error: null }); })
      .catch((error) => { if (alive) setState((s) => ({ ...s, error })); });
    return () => { alive = false; };
  }, [key, ttl]);

  const reload = useCallback(() => {
    if (!key) return Promise.resolve();
    return fetchCached(key, () => fetcherRef.current(), { force: true })
      .then((data) => setState({ key, data, error: null }))
      .catch((error) => setState((s) => ({ ...s, error })));
  }, [key]);

  // Never hand back another key's data during a key switch.
  const data = state.key === key ? state.data : peek(key);
  return { data, error: state.key === key ? state.error : null, loading: !!key && data === undefined, reload };
}
