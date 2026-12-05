import { api } from "./api";

/* Web Push helpers — the service worker lives at /sw.js (public/).
   States: "unsupported" (browser can't), "unavailable" (server has no VAPID
   keys), "denied" (user blocked notifications), "enabled", "disabled". */

const SW_URL = "/sw.js";

export function pushSupported() {
  return typeof window !== "undefined"
    && "serviceWorker" in navigator
    && "PushManager" in window
    && "Notification" in window;
}

/** iOS only allows Web Push from a site added to the Home Screen. */
export function needsHomeScreenInstall() {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;
  return ios && !standalone && !("PushManager" in window);
}

function urlBase64ToUint8Array(base64) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration() {
  return (await navigator.serviceWorker.getRegistration(SW_URL)) || navigator.serviceWorker.register(SW_URL);
}

let serverKey; // cached { enabled, publicKey }
async function serverConfig() {
  if (!serverKey) serverKey = await api.pushPublicKey().catch(() => ({ enabled: false, publicKey: null }));
  return serverKey;
}

export async function pushState() {
  if (!pushSupported()) return "unsupported";
  const cfg = await serverConfig();
  if (!cfg.enabled) return "unavailable";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration(SW_URL);
  const sub = reg && (await reg.pushManager.getSubscription());
  return sub && Notification.permission === "granted" ? "enabled" : "disabled";
}

/** Asks for permission, subscribes this browser and registers it with the API. */
export async function enablePush() {
  const cfg = await serverConfig();
  if (!cfg.enabled) return "unavailable";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "disabled";
  const reg = await registration();
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(cfg.publicKey) });
  }
  await api.savePushSubscription(sub.toJSON());
  return "enabled";
}

/** Unsubscribes this browser and forgets it server-side. */
export async function disablePush() {
  if (!pushSupported()) return "unsupported";
  const reg = await navigator.serviceWorker.getRegistration(SW_URL);
  const sub = reg && (await reg.pushManager.getSubscription());
  if (sub) {
    await api.deletePushSubscription(sub.endpoint).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }
  return "disabled";
}

/**
 * On logout: stop this browser from receiving the signed-out account's
 * notifications. Must run while the token is still valid.
 */
export async function forgetPushOnLogout() {
  try { await disablePush(); } catch { /* best effort */ }
}

/** Keeps an already-granted subscription registered (e.g. after the API forgot it). */
export async function refreshPushSubscription() {
  try {
    if ((await pushState()) !== "enabled") return;
    const reg = await navigator.serviceWorker.getRegistration(SW_URL);
    const sub = await reg.pushManager.getSubscription();
    if (sub) await api.savePushSubscription(sub.toJSON());
  } catch { /* best effort */ }
}
