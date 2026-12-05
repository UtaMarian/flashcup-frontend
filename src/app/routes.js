import { useCallback } from "react";
import { matchPath, useLocation, useNavigate } from "react-router";

/*
  URL map of the game. Screens still talk in page keys ("training", "shop",
  event meta.link …) — goPage(key) turns a key into its path, so every
  existing call site keeps working while the browser gets real URLs, deep
  links and a working Back button.

  Keep in sync with the backend's push-notification links
  (/meciuri/:id, /manager) and with public/sitemap.xml.
*/
export const PATHS = {
  dashboard: "/",
  training: "/antrenament",
  predictions: "/predictii",
  match: "/meciuri",
  stadium: "/meciuri/:matchId",
  competitions: "/competitii",
  competitionsLeague: "/competitii/:leagueId",
  team: "/echipa",
  events: "/evenimente",
  profile: "/profil",
  friends: "/prieteni",
  chat: "/mesaje",
  chatPeer: "/mesaje/:userId",
  manage: "/manager",
  shop: "/magazin",
  club: "/club/:teamId",
  playerProfile: "/jucator/:userId",
  contact: "/contact",
  privacy: "/confidentialitate",
  terms: "/termeni",
  updates: "/noutati",
  admin: "/admin",
  adminSection: "/admin/:section",
};

/** Path for a page key, filling `:params` (unknown keys fall back to "/"). */
export function pathFor(key, params = {}) {
  const pattern = PATHS[key] || "/";
  return pattern.replace(/:(\w+)/g, (_, name) => encodeURIComponent(params[name] ?? ""));
}

// Most specific first: "/meciuri/:matchId" before "/meciuri".
const MATCH_ORDER = Object.entries(PATHS)
  .sort(([, a], [, b]) => b.split("/").length - a.split("/").length || b.length - a.length);

/** The page key of a pathname (e.g. "/club/abc" → "club"), or null. */
export function pageKeyFromPath(pathname) {
  for (const [key, pattern] of MATCH_ORDER) {
    if (matchPath({ path: pattern, end: true }, pathname)) {
      if (key === "stadium") return "stadium";
      if (key === "competitionsLeague") return "competitions";
      if (key === "chatPeer") return "chat";
      if (key === "adminSection") return "admin";
      return key;
    }
  }
  return null;
}

/** navigate-by-page-key: goPage("training"), goPage("club", { teamId }). */
export function useGoPage() {
  const navigate = useNavigate();
  const location = useLocation();
  return useCallback((key, params, { replace = false, state } = {}) => {
    const to = pathFor(key, params);
    if (to === location.pathname && !state) return;
    navigate(to, { replace, state });
  }, [navigate, location.pathname]);
}

/**
 * Back for detail screens (club, player, stadium): history back when the
 * previous entry is inside the app, otherwise (deep link, new tab) to
 * `fallbackKey` so Back never leaves the game.
 */
export function useBack(fallbackKey = "dashboard") {
  const navigate = useNavigate();
  const location = useLocation();
  return useCallback(() => {
    if (location.key !== "default") navigate(-1);
    else navigate(pathFor(fallbackKey), { replace: true });
  }, [navigate, location.key, fallbackKey]);
}

/**
 * Old URLs → new ones, evaluated once at boot:
 *   #/admin/<section>   (admin hash routing)  → /admin/<section>
 *   /?shop=…            (Stripe Checkout return URLs) → /magazin?shop=…
 */
export function legacyRedirect(loc = window.location) {
  const hash = loc.hash || "";
  if (hash === "#/admin" || hash.startsWith("#/admin/")) {
    const section = hash.slice("#/admin".length + 1).split(/[/?]/)[0];
    return section ? `/admin/${section}` : "/admin";
  }
  if (loc.pathname === "/" && new URLSearchParams(loc.search).get("shop")) {
    return `/magazin${loc.search}`;
  }
  return null;
}
