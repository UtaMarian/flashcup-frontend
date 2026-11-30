/**
 * Like setInterval, but for API polling: ticks are skipped while the tab is
 * hidden (no background traffic from forgotten tabs), and when the tab becomes
 * visible again `fn` runs immediately if its last run is older than `ms`.
 * Returns a stop() function.
 */
export function setVisibleInterval(fn, ms) {
  let last = Date.now();
  const run = () => { last = Date.now(); fn(); };
  const id = setInterval(() => { if (!document.hidden) run(); }, ms);
  const onVisible = () => { if (!document.hidden && Date.now() - last >= ms) run(); };
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    clearInterval(id);
    document.removeEventListener("visibilitychange", onVisible);
  };
}
