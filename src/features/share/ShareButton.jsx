import { useState, useEffect, useMemo, useRef } from "react";
import { Share2, Link as LinkIcon, Check, Download, X, Facebook, Twitter, Send, MessageCircle, MoreHorizontal, Instagram } from "lucide-react";
import { api, apiUrl } from "../../lib/api";
import { C, font, ModalShell } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";

/* ---------------------------------------------------------
   SHARE — a match, a club, a player, a trophy, a season, a
   Season Pass, a winning prediction or an invite, on social networks.
   The link points at the API's share page (/api/share/:type/:id):
   link-preview crawlers get Open Graph tags with a server-rendered
   1200×630 card; people are redirected into the game. The sharer's
   invite code rides along (?ref=), so sign-ups from a share are
   credited to them. For an invite, :id is the code itself. The card
   speaks the sharer's language (?lang=, the game's current language).

   WhatsApp, Facebook, X and Telegram take the link through their
   share URLs. Discord and Instagram have none: Discord gets the
   message + link on the clipboard, Instagram gets the card as an
   image (native share sheet on phones, a download elsewhere).
--------------------------------------------------------- */

// Absolute API base, also when the app talks to a relative "/api" (Docker).
const API_ABS = new URL(apiUrl(""), window.location.origin).toString().replace(/\/+$/, "");

// The invite code is the same for the whole session — ask once.
let refPromise = null;
export function myRefCode() {
  if (!refPromise) refPromise = api.getReferralInfo().then(r => r?.code || null).catch(() => { refPromise = null; return null; });
  return refPromise;
}

export function shareLinks(type, id, ref, lang) {
  const page = `${API_ABS}/share/${type}/${encodeURIComponent(id)}`;
  const qs = new URLSearchParams();
  // An invite link carries the code in its path already.
  if (ref && type !== "invite") qs.set("ref", ref);
  if (lang && lang !== "ro") qs.set("lang", lang);
  const q = qs.toString();
  return {
    url: q ? `${page}?${q}` : page,
    image: lang && lang !== "ro" ? `${page}.png?lang=${lang}` : `${page}.png`,
  };
}

async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = value;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch { /* ignore */ }
    ta.remove();
  }
}

function DiscordIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20.32 4.37A19.8 19.8 0 0 0 15.4 2.85a.07.07 0 0 0-.08.04c-.21.38-.45.87-.61 1.25a18.3 18.3 0 0 0-5.49 0 12.6 12.6 0 0 0-.62-1.25.08.08 0 0 0-.08-.04 19.7 19.7 0 0 0-4.92 1.52.07.07 0 0 0-.03.03C.53 9.05-.32 13.58.1 18.06a.08.08 0 0 0 .03.06 19.9 19.9 0 0 0 6 3.03.08.08 0 0 0 .08-.03c.46-.63.87-1.3 1.23-2a.08.08 0 0 0-.04-.11 13.1 13.1 0 0 1-1.87-.89.08.08 0 0 1-.01-.13l.37-.29a.07.07 0 0 1 .08-.01c3.93 1.79 8.18 1.79 12.07 0a.07.07 0 0 1 .08.01l.37.29a.08.08 0 0 1-.01.13c-.6.35-1.22.65-1.87.89a.08.08 0 0 0-.04.11c.36.7.78 1.36 1.23 2a.08.08 0 0 0 .08.03 19.8 19.8 0 0 0 6.01-3.03.08.08 0 0 0 .03-.06c.5-5.18-.84-9.67-3.55-13.66a.06.06 0 0 0-.03-.03ZM8.02 15.33c-1.18 0-2.16-1.09-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.33-.96 2.42-2.16 2.42Zm7.97 0c-1.18 0-2.15-1.09-2.15-2.42 0-1.33.95-2.42 2.15-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.33-.95 2.42-2.16 2.42Z" />
    </svg>
  );
}

/**
 * Everything a share UI needs for one card: the link (with the sharer's
 * code), the image, and the actions. `ready` is false while the invite
 * code is still being fetched — links aren't final yet.
 */
export function useShare({ type, id, text }) {
  const { t, lang } = useI18n();
  const isInvite = type === "invite";
  const [ref, setRef] = useState(isInvite ? id : undefined); // undefined = still asking
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [hint, setHint] = useState(null);
  const timer = useRef(null);

  useEffect(() => {
    if (isInvite) return undefined;
    let alive = true;
    myRefCode().then(code => { if (alive) setRef(code); });
    return () => { alive = false; };
  }, [isInvite]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const { url, image } = useMemo(() => shareLinks(type, id, ref, lang), [type, id, ref, lang]);
  const message = text || t("share.defaultText");
  const ready = ref !== undefined;
  const fileName = `flashcup-${type}-${id}.png`;

  const flashHint = (h) => {
    setHint(h);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setHint(null), 7000);
  };

  const fetchImage = async () => {
    const res = await fetch(image);
    if (!res.ok) throw new Error(String(res.status));
    return res.blob();
  };

  const saveBlob = (blob) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const copy = async () => {
    await copyText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const download = async () => {
    setBusy(true);
    try { saveBlob(await fetchImage()); }
    catch { window.open(image, "_blank", "noopener"); }
    finally { setBusy(false); }
  };

  /** The card as a file when the platform accepts files (Instagram, stories…), otherwise the link. */
  const imageFile = async () => {
    try {
      const blob = await fetchImage();
      const file = new File([blob], `flashcup-${type}.png`, { type: "image/png" });
      return navigator.canShare?.({ files: [file] }) ? file : null;
    } catch { return null; }
  };

  const canNative = typeof navigator !== "undefined" && !!navigator.share;
  const nativeShare = async () => {
    setBusy(true);
    try {
      const file = await imageFile();
      await navigator.share({ title: "Flash Cup", text: message, url, ...(file ? { files: [file] } : {}) });
    } catch { /* cancelled */ }
    finally { setBusy(false); }
  };

  // Discord has no share URL: the message and link go to the clipboard, ready to paste.
  const discord = async () => {
    await copyText(`${message} ${url}`);
    window.open("https://discord.com/channels/@me", "_blank", "noopener");
    flashHint(t("share.hint.discord"));
  };

  // Instagram only takes images: phones get the share sheet with the card
  // (pick Instagram there); elsewhere the card downloads and the link is copied.
  const instagram = async () => {
    setBusy(true);
    try {
      const file = canNative ? await imageFile() : null;
      if (file) {
        await copyText(url);
        try { await navigator.share({ files: [file], text: message }); } catch { /* cancelled */ }
        flashHint(t("share.hint.instagramPhone"));
      } else {
        try { saveBlob(await fetchImage()); } catch { window.open(image, "_blank", "noopener"); }
        await copyText(url);
        flashHint(t("share.hint.instagram"));
      }
    } finally {
      setBusy(false);
    }
  };

  const enc = encodeURIComponent;
  const networks = [
    { key: "whatsapp", label: "WhatsApp", icon: MessageCircle, bg: "#25D366", href: `https://wa.me/?text=${enc(`${message} ${url}`)}` },
    { key: "facebook", label: "Facebook", icon: Facebook, bg: "#1877F2", href: `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}` },
    { key: "instagram", label: "Instagram", icon: Instagram, bg: "linear-gradient(45deg, #F58529, #DD2A7B 50%, #8134AF 80%, #515BD4)", onClick: instagram },
    { key: "discord", label: "Discord", icon: DiscordIcon, bg: "#5865F2", onClick: discord },
    { key: "x", label: "X", icon: Twitter, bg: "#0F1419", href: `https://twitter.com/intent/tweet?text=${enc(message)}&url=${enc(url)}` },
    { key: "telegram", label: "Telegram", icon: Send, bg: "#229ED9", href: `https://t.me/share/url?url=${enc(url)}&text=${enc(message)}` },
  ];

  return { url, image, message, ready, busy, copied, hint, networks, copy, download, canNative, nativeShare };
}

/** The row of network buttons. `tone`: "dark" (in the dialog) | "light" (on white cards). */
export function ShareNetworks({ share, tone = "dark" }) {
  const dark = tone === "dark";
  const off = !share.ready || share.busy;
  return (
    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
      {share.networks.map(n => {
        const Icon = n.icon;
        const body = (
          <>
            <span className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: n.bg, color: "#fff" }}>
              <Icon size={18} />
            </span>
            <span className="text-[11px] font-semibold" style={{ color: dark ? C.chalk : C.ink, ...font }}>{n.label}</span>
          </>
        );
        const cls = "flex flex-col items-center gap-1.5 py-2.5 rounded-xl transition-transform hover:scale-[1.03]";
        const style = { background: dark ? "rgba(255,255,255,0.05)" : "#F7F8F6", pointerEvents: off ? "none" : undefined, opacity: off ? 0.6 : 1 };
        return n.href ? (
          <a key={n.key} href={n.href} target="_blank" rel="noopener noreferrer" aria-disabled={off} className={cls} style={style}>{body}</a>
        ) : (
          <button key={n.key} type="button" onClick={n.onClick} disabled={off} className={cls} style={style}>{body}</button>
        );
      })}
    </div>
  );
}

/** What Discord / Instagram need the player to do next. */
export function ShareHint({ share, tone = "dark" }) {
  if (!share.hint) return null;
  const dark = tone === "dark";
  return (
    <div role="status" className="rounded-xl px-3 py-2 text-xs fl-anim-pop"
      style={{ background: dark ? "rgba(242,169,59,0.14)" : "#FFF6E6", border: `1px solid ${dark ? "rgba(242,169,59,0.4)" : C.amber}`, color: dark ? C.chalk : C.ink, ...font }}>
      {share.hint}
    </div>
  );
}

/**
 * Button + dialog. `type`: "match" | "team" | "player" | "trophy" | "season"
 * | "pass" | "prediction" | "invite"; `text`: the message that goes with the
 * link; `variant`: "light" (on white pages) | "dark"; `iconOnly` for tight rows.
 */
export function ShareButton({ type, id, text, variant = "light", iconOnly = false, label, className = "" }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const dark = variant === "dark";
  const caption = label || t("share.button");
  return (
    <>
      <button
        onClick={(e) => { e.stopPropagation(); setOpen(true); }}
        aria-label={caption}
        title={caption}
        className={`inline-flex items-center gap-1.5 ${iconOnly ? "p-1.5" : "px-3 py-1.5"} rounded-full text-xs font-bold uppercase tracking-wide transition-colors ${dark ? "hover:bg-white/15" : "hover:bg-black/5"} ${className}`}
        style={{
          background: dark ? "rgba(255,255,255,0.10)" : C.paper,
          border: `1px solid ${dark ? "rgba(255,255,255,0.16)" : C.line}`,
          color: dark ? C.chalk : C.ink,
          ...font,
        }}
      >
        <Share2 size={14} /> {!iconOnly && caption}
      </button>
      {/* React events bubble out of the modal's portal: keep them inside (rows and cards around may be clickable). */}
      {open && (
        <span onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
          <ShareDialog type={type} id={id} text={text} onClose={() => setOpen(false)} />
        </span>
      )}
    </>
  );
}

export function ShareDialog({ type, id, text, onClose }) {
  const { t } = useI18n();
  const share = useShare({ type, id, text });
  const [imgState, setImgState] = useState("loading");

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
                src={share.image}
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

          <ShareNetworks share={share} />
          <ShareHint share={share} />

          <div className="flex items-center gap-2 rounded-xl px-3 py-2" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.09)" }}>
            <LinkIcon size={14} color={C.mist} className="shrink-0" />
            <span className="flex-1 min-w-0 truncate text-xs" style={{ color: C.mist, ...font }}>{share.url}</span>
            <button
              onClick={share.copy}
              disabled={!share.ready}
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold disabled:opacity-60"
              style={{ background: share.copied ? "#2FA36B" : C.amber, color: share.copied ? "#fff" : C.ink, ...font }}
            >
              {share.copied ? <><Check size={13} /> {t("share.copied")}</> : t("share.copy")}
            </button>
          </div>

          <div className="flex gap-2">
            <button
              onClick={share.download}
              disabled={share.busy}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold uppercase disabled:opacity-60 hover:bg-white/10"
              style={{ background: "rgba(255,255,255,0.06)", color: C.chalk, ...font }}
            >
              <Download size={14} /> {t("share.download")}
            </button>
            {share.canNative && (
              <button
                onClick={share.nativeShare}
                disabled={share.busy || !share.ready}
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
