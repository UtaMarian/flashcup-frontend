import { useCallback, useEffect, useState } from "react";
import { DEFAULT_ADMIN_PAGE, findAdminPage } from "./nav.js";

/*
  Hash routing for the admin panel: #/admin/<page>. The rest of the game keeps
  its in-memory page state; only the admin gets deep links, so a refresh or a
  shared link lands on the same section.
*/
export const ADMIN_HASH_PREFIX = "#/admin";

export function isAdminHash(hash = window.location.hash) {
  return hash === ADMIN_HASH_PREFIX || hash.startsWith(`${ADMIN_HASH_PREFIX}/`);
}

function pageFromHash() {
  const id = window.location.hash.slice(ADMIN_HASH_PREFIX.length + 1).split(/[/?]/)[0];
  return findAdminPage(id) ? id : DEFAULT_ADMIN_PAGE;
}

export function useAdminRoute() {
  const [page, setPage] = useState(pageFromHash);

  useEffect(() => {
    // Entering the panel without a section in the URL: write the default one.
    if (!isAdminHash() || pageFromHash() !== window.location.hash.slice(ADMIN_HASH_PREFIX.length + 1)) {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${ADMIN_HASH_PREFIX}/${pageFromHash()}`);
    }
    const onHash = () => setPage(pageFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const navigate = useCallback((id) => {
    if (!findAdminPage(id)) return;
    window.location.hash = `${ADMIN_HASH_PREFIX}/${id}`;
  }, []);

  return [page, navigate];
}

/** Drops the admin hash when leaving the panel, so the game URL stays clean. */
export function clearAdminHash() {
  if (isAdminHash()) {
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
  }
}
