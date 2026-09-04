/* ============================================================
   Social sign-in helpers (Google Identity Services + Facebook SDK)
   ------------------------------------------------------------
   - Client IDs come from Vite env (VITE_GOOGLE_CLIENT_ID /
     VITE_FACEBOOK_APP_ID). When an ID is missing the matching
     button is simply not shown.
   - Google: we render the official GSI button; its callback
     hands us a `credential` (an ID token JWT) which the backend
     verifies at POST /api/auth/google.
   - Facebook: FB.login() yields an access token which the
     backend verifies at POST /api/auth/facebook.
   ============================================================ */

export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";
export const FACEBOOK_APP_ID = import.meta.env.VITE_FACEBOOK_APP_ID || "";

export const googleEnabled = !!GOOGLE_CLIENT_ID;
export const facebookEnabled = !!FACEBOOK_APP_ID;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded) return resolve();
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error(`Nu s-a putut încărca ${src}`)));
      return;
    }
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.defer = true;
    s.onload = () => { s.dataset.loaded = "1"; resolve(); };
    s.onerror = () => reject(new Error(`Nu s-a putut încărca ${src}`));
    document.head.appendChild(s);
  });
}

/* ---------------- Google ---------------- */

let googleInited = false;

/**
 * Load GSI, initialize with our client id and render the official button into
 * `targetEl`. `onCredential(credentialString)` fires when the user signs in.
 * `width` (px, 200–400) lets the caller match the button to its neighbours.
 */
export async function renderGoogleButton(targetEl, onCredential, width = 280) {
  if (!googleEnabled || !targetEl) return;
  await loadScript("https://accounts.google.com/gsi/client");
  if (!window.google?.accounts?.id) throw new Error("Google Identity indisponibil.");

  if (!googleInited) {
    window.google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: (resp) => { if (resp?.credential) onCredential(resp.credential); },
      ux_mode: "popup",
    });
    googleInited = true;
  }

  targetEl.innerHTML = "";
  window.google.accounts.id.renderButton(targetEl, {
    theme: "outline",
    size: "large",
    shape: "pill",
    text: "continue_with",
    width: Math.max(200, Math.min(400, Math.round(width))),
    logo_alignment: "center",
  });
}

/* ---------------- Facebook ---------------- */

let fbInited = false;

async function ensureFacebook() {
  if (!facebookEnabled) throw new Error("Facebook login nu este configurat.");
  await loadScript("https://connect.facebook.net/en_US/sdk.js");
  if (!window.FB) throw new Error("Facebook SDK indisponibil.");
  if (!fbInited) {
    window.FB.init({ appId: FACEBOOK_APP_ID, cookie: true, xfbml: false, version: "v21.0" });
    fbInited = true;
  }
}

/** Opens the FB login popup and resolves with a short-lived access token. */
export async function facebookLogin() {
  await ensureFacebook();
  return new Promise((resolve, reject) => {
    window.FB.login((response) => {
      if (response?.authResponse?.accessToken) {
        resolve(response.authResponse.accessToken);
      } else {
        reject(new Error("Autentificarea Facebook a fost anulată."));
      }
    }, { scope: "public_profile,email" });
  });
}
