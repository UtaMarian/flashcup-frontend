/**
 * Minimal Server-Sent Events client over fetch().
 *
 * Why not EventSource: it can't send an Authorization header, so the JWT
 * would have to ride in the URL (and end up in proxy/server logs). fetch()
 * streams the response body just as well.
 *
 * openEventStream(url, { headers, onEvent(name, data), onOpen, onFatal, onFallback })
 *   - reconnects on network drops with backoff (server's `retry:` hint first);
 *   - onFatal(status) for 401/403/404 — no point retrying;
 *   - onFallback() after repeated failures (or a 429 / no stream support),
 *     so the caller can switch to plain polling;
 *   - returns close().
 */
const MAX_FAILURES = 3;
const MAX_BACKOFF_MS = 30000;

export function openEventStream(url, { headers = {}, onEvent, onOpen, onFatal, onFallback } = {}) {
  let closed = false;
  let controller = null;
  let failures = 0;
  let retryMs = 3000;
  let timer = null;

  const supported = typeof ReadableStream !== "undefined" && typeof TextDecoder !== "undefined";
  if (!supported) {
    queueMicrotask(() => onFallback?.());
    return () => {};
  }

  const scheduleReconnect = () => {
    if (closed) return;
    failures += 1;
    if (failures >= MAX_FAILURES) { closed = true; onFallback?.(); return; }
    const delay = Math.min(MAX_BACKOFF_MS, retryMs * 2 ** (failures - 1));
    timer = setTimeout(connect, delay);
  };

  async function connect() {
    if (closed) return;
    controller = new AbortController();
    let res;
    try {
      res = await fetch(url, { headers: { Accept: "text/event-stream", ...headers }, signal: controller.signal, cache: "no-store" });
    } catch {
      if (!closed) scheduleReconnect();
      return;
    }
    if ([401, 403, 404].includes(res.status)) { closed = true; onFatal?.(res.status); return; }
    if (res.status === 429 || !res.ok || !res.body || !(res.headers.get("content-type") || "").includes("text/event-stream")) {
      closed = true;
      onFallback?.();
      return;
    }

    failures = 0;
    onOpen?.();
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n?/g, "\n");
        let sep;
        while ((sep = buffer.indexOf("\n\n")) !== -1) {
          const block = buffer.slice(0, sep);
          buffer = buffer.slice(sep + 2);
          let event = "message";
          const data = [];
          for (const line of block.split("\n")) {
            if (!line || line.startsWith(":")) continue;
            const i = line.indexOf(":");
            const field = i === -1 ? line : line.slice(0, i);
            const val = i === -1 ? "" : line.slice(i + 1).replace(/^ /, "");
            if (field === "event") event = val;
            else if (field === "data") data.push(val);
            else if (field === "retry" && /^\d+$/.test(val)) retryMs = Number(val);
          }
          if (!data.length) continue;
          let parsed;
          try { parsed = JSON.parse(data.join("\n")); } catch { parsed = data.join("\n"); }
          if (event === "end") { closed = true; onEvent?.(event, parsed); controller.abort(); return; }
          onEvent?.(event, parsed);
        }
      }
    } catch {
      // aborted or connection dropped — handled below
    }
    if (!closed) scheduleReconnect();
  }

  connect();
  return () => {
    closed = true;
    clearTimeout(timer);
    controller?.abort();
  };
}
