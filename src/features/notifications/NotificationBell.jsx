import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router";
import { Bell, CheckCheck } from "lucide-react";
import { api } from "../../lib/api";
import { setVisibleInterval } from "../../lib/poll";
import { C, font, mono } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";

/* ---------------------------------------------------------
   NAVBAR BELL — the in-app notification inbox. Every notification the
   backend or the worker sends (transfer offers, manager elected, kickoff
   reminders…) is stored server-side and listed here, whether or not the
   browser has Web Push enabled.
--------------------------------------------------------- */

const PAGE = 30;
const POLL_MS = 30000;

function timeAgo(iso, lang) {
  const sec = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
  const abs = Math.abs(sec);
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
  if (abs < 60) return rtf.format(sec, "second");
  if (abs < 3600) return rtf.format(Math.round(sec / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(sec / 3600), "hour");
  if (abs < 7 * 86400) return rtf.format(Math.round(sec / 86400), "day");
  return new Date(iso).toLocaleDateString(lang, { day: "numeric", month: "short" });
}

/**
 * Server-sent text is stored in Romanian; notifications whose tag carries
 * enough to rebuild them are shown in the player's language instead.
 * Weekly invite nudge: `invite-weekly:<week>:<variant>:<tokens>:<cash>`.
 */
function localize(n, t, lang) {
  const m = /^invite-weekly:[^:]+:(\d+):(\d+):(\d+)$/.exec(n.tag || "");
  if (!m) return n;
  const key = `notif.invite.v${m[1]}`;
  const vars = { n: Number(m[2]).toLocaleString(lang), c: Number(m[3]).toLocaleString(lang) };
  const title = t(`${key}.title`, vars);
  if (title === `${key}.title`) return n;
  return { ...n, title, body: t(`${key}.body`, vars) };
}

export function NotificationBell() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState(null); // null = not loaded yet
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const refreshCount = useCallback(() => {
    api.notificationsUnreadCount().then(r => setUnread(r.count || 0)).catch(() => {});
  }, []);

  const loadList = useCallback((before) => {
    setLoading(true);
    setError(false);
    return api.notifications({ limit: PAGE, before })
      .then(r => {
        setItems(prev => (before && prev ? [...prev, ...r.notifications] : r.notifications));
        setHasMore(!!r.hasMore);
        setUnread(r.unread || 0);
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);

  // Badge: poll while the tab is visible, plus an instant refresh when the
  // service worker reports an incoming push.
  useEffect(() => {
    refreshCount();
    return setVisibleInterval(refreshCount, POLL_MS);
  }, [refreshCount]);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (e) => {
      if (e.data?.type !== "fl:notification") return;
      refreshCount();
      if (open) loadList();
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [refreshCount, loadList, open]);

  // Fresh list every time the panel opens.
  useEffect(() => { if (open) loadList(); }, [open, loadList]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const markAll = () => {
    const now = new Date().toISOString();
    setItems(list => list?.map(n => (n.readAt ? n : { ...n, readAt: now })));
    setUnread(0);
    api.markAllNotificationsRead().catch(refreshCount);
  };

  const openItem = (n) => {
    if (!n.readAt) {
      const now = new Date().toISOString();
      setItems(list => list?.map(x => (x.id === n.id ? { ...x, readAt: now } : x)));
      setUnread(u => Math.max(0, u - 1));
      api.markNotificationRead(n.id).then(r => setUnread(r.unread || 0)).catch(() => {});
    }
    if (n.url && n.url.startsWith("/")) {
      setOpen(false);
      navigate(n.url);
    }
  };

  return (
    <div className="relative shrink-0">
      <button
        onClick={() => setOpen(v => !v)}
        aria-label={unread ? t("notif.titleUnread", { n: unread }) : t("notif.title")}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={t("notif.title")}
        className="relative w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors"
        style={{ background: open ? C.amber : "rgba(255,255,255,0.10)", color: open ? C.ink : C.chalk }}
      >
        <Bell size={16} />
        {unread > 0 && (
          <span
            className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full flex items-center justify-center text-[10px] font-bold"
            style={{ background: C.red, color: "#fff", border: "2px solid #0B1420", ...mono }}
          >
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div
            role="dialog"
            aria-label={t("notif.title")}
            className="fixed left-2 right-2 top-14 sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 rounded-xl overflow-hidden z-50 flex flex-col max-h-[75vh]"
            style={{ background: C.ink, border: "1px solid rgba(255,255,255,0.12)", boxShadow: "0 14px 30px rgba(0,0,0,0.45)" }}
          >
            <div className="flex items-center gap-2 px-3.5 py-2.5 shrink-0" style={{ borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
              <span className="text-sm font-bold" style={{ color: C.chalk, ...font }}>{t("notif.title")}</span>
              {unread > 0 && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full" style={{ background: "rgba(196,72,60,0.25)", color: "#F0A79D", ...mono }}>{unread}</span>
              )}
              {unread > 0 && (
                <button
                  onClick={markAll}
                  className="ml-auto flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-md transition-colors hover:bg-white/5"
                  style={{ color: C.amber, ...font }}
                >
                  <CheckCheck size={13} /> {t("notif.markAll")}
                </button>
              )}
            </div>

            <div className="overflow-y-auto">
              {items === null && loading && (
                <div className="px-4 py-8 text-center text-xs" style={{ color: C.mist, ...font }}>{t("notif.loading")}</div>
              )}
              {items === null && error && (
                <div className="px-4 py-8 text-center text-xs" style={{ color: "#E88B7D", ...font }}>{t("notif.error")}</div>
              )}
              {items?.length === 0 && (
                <div className="px-4 py-10 flex flex-col items-center gap-2 text-center">
                  <Bell size={22} color={C.slate} />
                  <div className="text-xs" style={{ color: C.mist, ...font }}>{t("notif.empty")}</div>
                </div>
              )}
              {items?.map(raw => {
                const n = localize(raw, t, lang);
                const isUnread = !n.readAt;
                return (
                  <button
                    key={n.id}
                    onClick={() => openItem(n)}
                    className="w-full text-left flex gap-2.5 px-3.5 py-3 transition-colors hover:bg-white/5"
                    style={{ borderBottom: "1px solid rgba(255,255,255,0.05)", background: isUnread ? "rgba(242,169,59,0.07)" : "transparent", cursor: n.url || isUnread ? "pointer" : "default" }}
                  >
                    <span className="mt-1.5 w-2 h-2 rounded-full shrink-0" style={{ background: isUnread ? C.amber : "transparent" }} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        <span className="text-[13px] font-bold truncate" style={{ color: isUnread ? C.chalk : C.mist, ...font }}>{n.title}</span>
                        <span className="ml-auto text-[10px] shrink-0 tabular-nums" style={{ color: C.slate, ...mono }}>{timeAgo(n.createdAt, lang)}</span>
                      </span>
                      {n.body && (
                        <span className="block text-xs mt-0.5 leading-snug" style={{ color: isUnread ? "#C9D3CC" : C.mist, ...font }}>{n.body}</span>
                      )}
                    </span>
                  </button>
                );
              })}
              {items?.length > 0 && hasMore && (
                <button
                  onClick={() => loadList(items[items.length - 1].createdAt)}
                  disabled={loading}
                  className="w-full py-2.5 text-xs font-semibold transition-colors hover:bg-white/5 disabled:opacity-60"
                  style={{ color: C.amber, ...font }}
                >
                  {loading ? t("notif.loading") : t("notif.more")}
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
