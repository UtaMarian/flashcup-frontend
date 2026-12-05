import { useState, useEffect, useMemo } from "react";
import { Share2, Link as LinkIcon, Check, Download, X, Facebook, Twitter, Send, MessageCircle, MoreHorizontal } from "lucide-react";
import { api, apiUrl } from "../../lib/api";
import { C, font, ModalShell } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";

/* ---------------------------------------------------------
   SHARE — a match, a club or a player on social networks.
   The link points at the API's share page (/api/share/:type/:id):
   link-preview crawlers get Open Graph tags with a server-rendered
   1200×630 card; people are redirected into the game. The sharer's
   invite code rides along (?ref=), so sign-ups from a share are
   credited to them.
--------------------------------------------------------- */

// Absolute API base, also when the app talks to a relative "/api" (Docker).
const API_ABS = new URL(apiUrl(""), window.location.origin).toString().replace(/\/+$/, "");

// The invite code is the same for the whole session — ask once.
let refPromise = null;
function myRefCode() {
  if (!refPromise) refPromise = api.getReferralInfo().then(r => r?.code || null).catch(() => { refPromise = null; return null; });
  return refPromise;
}

export function shareLinks(type, id, ref) {
  const page = `${API_ABS}/share/${type}/${encodeURIComponent(id)}`;
  return {
    url: ref ? `${page}?ref=${encodeURIComponent(ref)}` : page,
    image: `${page}.png`,
  };
}

/**
 * Button + dialog. `type`: "match" | "team" | "player"; `text`: the message
 * that goes with the link; `variant`: "light" (on white pages) | "dark".
 */
export function ShareButton({ type, id, text, variant = "light", className = "" }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const dark = variant === "dark";
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label={t("share.button")}
        title={t("share.button")}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wide transition-colors ${dark ? "hover:bg-white/15" : "hover:bg-black/5"} ${className}`}
        style={{
          background: dark ? "rgba(255,255,255,0.10)" : C.paper,
          border: `1px solid ${dark ? "rgba(255,255,255,0.16)" : C.line}`,
          color: dark ? C.chalk : C.ink,
          ...font,
        }}
      >
        <Share2 size={14} /> {t("share.button")}
      </button>
      {open && <ShareDialog type={type} id={id} text={text} onClose={() => setOpen(false)} />}
    </>
  );
}

function ShareDialog({ type, id, text, onClose }) {
  const { t } = useI18n();
  const [ref, setRef] = useState(undefined); // undefined = still asking
  const [imgState, setImgState] = useState("loading");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    myRefCode().then(code => { if (alive) setRef(code); });
    return () => { alive = false; };
  }, []);

  const { url, image } = useMemo(() => shareLinks(type, id, ref), [type, id, ref]);
  const message = text || t("share.defaultText");
  const enc = encodeURIComponent;

  const networks = [
    { key: "whatsapp", label: "WhatsApp", icon: MessageCircle, bg: "#25D366", href: `https://wa.me/?text=${enc(`${message} ${url}`)}` },
    { key: "facebook", label: "Facebook", icon: Facebook, bg: "#1877F2", href: `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}` },
    { key: "x", label: "X", icon: Twitter, bg: "#0F1419", href: `https://twitter.com/intent/tweet?text=${enc(message)}&url=${enc(url)}` },
    { key: "telegram", label: "Telegram", icon: Send, bg: "#229ED9", href: `https://t.me/share/url?url=${enc(url)}&text=${enc(message)}` },
  ];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); } catch { /* ignore */ }
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const fetchImage = async () => {
    const res = await fetch(image);
    if (!res.ok) throw new Error(String(res.status));
    return res.blob();
  };

  const download = async () => {
    setBusy(true);
    try {
      const blob = await fetchImage();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `flashcup-${type}-${id}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch {
      window.open(image, "_blank", "noopener");
    } finally {
      setBusy(false);
    }
  };

  // Native share sheet (mobile): the card as an image file when the platform
  // accepts files (Instagram, stories…), otherwise just the link.
  const canNative = typeof navigator !== "undefined" && !!navigator.share;
  const nativeShare = async () => {
    setBusy(true);
    try {
      let data = { title: "Flash Cup", text: message, url };
      try {
        const blob = await fetchImage();
        const file = new File([blob], `flashcup-${type}.png`, { type: "image/png" });
        if (navigator.canShare?.({ files: [file] })) data = { ...data, files: [file] };
      } catch { /* link only */ }
      await navigator.share(data);
    } catch { /* cancelled */ }
    finally { setBusy(false); }
  };

  return (
    <ModalShell onClose={onClose} align="center" z={90}>
      <div
        role="dialog"
        aria-label={t("share.title")}
        className="w-full max-w-lg rounded-2xl overflow-hidden"
        style={{ background: C.ink, border: "1px solid rgba(255,255,255,0.12)", boxShadow: "0 20px 50px rgba(0,0,0,0.5)" }}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-4 py-3" style={{ borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
          <Share2 size={16} color={C.amber} />
          <span className="text-sm font-bold uppercase tracking-wide" style={{ color: C.chalk, ...font }}>{t("share.title")}</span>
          <button onClick={onClose} aria-label={t("share.close")} className="ml-auto p-1.5 rounded-md hover:bg-white/10" style={{ color: C.mist }}>
            <X size={16} />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-4">
          <div className="relative w-full rounded-xl overflow-hidden" style={{ aspectRatio: "1200 / 630", background: "rgba(255,255,255,0.05)" }}>
            {imgState !== "error" && (
              <img
                src={image}
                alt={t("share.previewAlt")}
                onLoad={() => setImgState("ok")}
                onError={() => setImgState("error")}
                className="w-full h-full object-cover"
                style={{ opacity: imgState === "ok" ? 1 : 0, transition: "opacity 200ms" }}
              />
            )}
            {imgState !== "ok" && (
              <div className="absolute inset-0 flex items-center justify-center text-xs" style={{ color: C.mist, ...font }}>
                {imgState === "error" ? t("share.previewError") : t("share.previewLoading")}
              </div>
            )}
          </div>

          <div className="grid grid-cols-4 gap-2">
            {networks.map(n => {
              const Icon = n.icon;
              return (
                <a
                  key={n.key}
                  href={n.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-disabled={ref === undefined}
                  className="flex flex-col items-center gap-1.5 py-2.5 rounded-xl transition-transform hover:scale-[1.03]"
                  style={{ background: "rgba(255,255,255,0.05)", pointerEvents: ref === undefined ? "none" : undefined, opacity: ref === undefined ? 0.6 : 1 }}
                >
                  <span className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: n.bg, color: "#fff" }}>
                    <Icon size={18} />
                  </span>
                  <span className="text-[11px] font-semibold" style={{ color: C.chalk, ...font }}>{n.label}</span>
                </a>
              );
            })}
          </div>

          <div className="flex items-center gap-2 rounded-xl px-3 py-2" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.09)" }}>
            <LinkIcon size={14} color={C.mist} className="shrink-0" />
            <span className="flex-1 min-w-0 truncate text-xs" style={{ color: C.mist, ...font }}>{url}</span>
            <button
              onClick={copy}
              disabled={ref === undefined}
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold disabled:opacity-60"
              style={{ background: copied ? "#2FA36B" : C.amber, color: copied ? "#fff" : C.ink, ...font }}
            >
              {copied ? <><Check size={13} /> {t("share.copied")}</> : t("share.copy")}
            </button>
          </div>

          <div className="flex gap-2">
            <button
              onClick={download}
              disabled={busy}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold uppercase disabled:opacity-60 hover:bg-white/10"
              style={{ background: "rgba(255,255,255,0.06)", color: C.chalk, ...font }}
            >
              <Download size={14} /> {t("share.download")}
            </button>
            {canNative && (
              <button
                onClick={nativeShare}
                disabled={busy || ref === undefined}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold uppercase disabled:opacity-60"
                style={{ background: C.amber, color: C.ink, ...font }}
              >
                <MoreHorizontal size={14} /> {t("share.more")}
              </button>
            )}
          </div>
          <p className="text-[11px] text-center" style={{ color: C.slate, ...font }}>{t("share.refHint")}</p>
        </div>
      </div>
    </ModalShell>
  );
}
