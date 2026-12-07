
/* ---------------------------------------------------------
   AUTH SCREEN — wired to POST /api/auth/login & /register
--------------------------------------------------------- */
/* Referral link — a visitor arriving at `?ref=CODE` has that code stashed so it
   survives the OAuth redirect, and is attached to the next sign-up. */
export function pendingRef() {
  try { return localStorage.getItem("fl_ref") || undefined; } catch { return undefined; }
}

export function captureRefFromUrl() {
  try {
    const code = new URLSearchParams(window.location.search).get("ref");
    if (code) {
      localStorage.setItem("fl_ref", code.trim().slice(0, 40));
      const url = new URL(window.location.href);
      url.searchParams.delete("ref");
      window.history.replaceState({}, "", url.pathname + url.search + url.hash);
    }
  } catch { /* ignore */ }
}

/** A code typed by hand at sign-up — kept like a link's, so OAuth sign-ups get it too. */
export function setPendingRef(code) {
  try {
    const v = String(code || "").trim().slice(0, 40);
    if (v) localStorage.setItem("fl_ref", v);
    else localStorage.removeItem("fl_ref");
  } catch { /* ignore */ }
}

export function clearPendingRef() {
  try { localStorage.removeItem("fl_ref"); } catch { /* ignore */ }
}
