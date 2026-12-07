import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  MessageCircle, Send, Trash2, UserPlus, UserX, Check, X, Clock, ChevronLeft, Gift, Copy, Link2, UserCheck, MailCheck, Info, Image as ImageIcon,
} from "lucide-react";
import { api } from "../../lib/api";
import {
  C, font, mono, Card, CoverHeader, Tabs, TabSwap, COVERS, Loader, ConfirmModal,
  ErrorNote, initials, FlagIcon, PositionBadge, fmtDateShort,
} from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import { useShare, ShareNetworks, ShareHint, ShareDialog } from "../share/ShareButton.jsx";

/* --------------------------------------------------------------------------
   Small helpers
-------------------------------------------------------------------------- */
function fmtWhen(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return fmtDateShort(iso);
}

function PersonAvatar({ user, size = 40 }) {
  const dim = { width: size, height: size, fontSize: Math.round(size * 0.36) };
  if (user?.avatarUrl) {
    return <img src={user.avatarUrl} alt="" className="rounded-full object-cover shrink-0" style={dim} />;
  }
  const bg = user?.team?.colorHex || C.slate;
  return (
    <div
      className="rounded-full flex items-center justify-center font-bold shrink-0"
      style={{ ...dim, background: bg, color: "#fff", ...font }}
    >
      {initials(`${user?.firstName || "?"} ${user?.lastName || ""}`)}
    </div>
  );
}

function fullName(u) {
  return `${u?.firstName || ""} ${u?.lastName || ""}`.trim() || "—";
}

/* --------------------------------------------------------------------------
   FRIEND ACTION BUTTON — shared with the player profile page
   `status`: "none" | "outgoing" | "incoming" | "friends" | "self" | null
-------------------------------------------------------------------------- */
export function FriendActionButton({ status, busy, onAdd, onAccept, onRemove, size = "md" }) {
  const { t } = useI18n();
  const pad = size === "sm" ? "px-2.5 py-1.5 text-[11px]" : "px-3 py-2 text-xs";
  const base = `inline-flex items-center gap-1.5 rounded-lg font-bold uppercase tracking-wide transition-colors disabled:opacity-50 ${pad}`;
  if (!status || status === "self") return null;

  if (status === "friends") {
    return (
      <button onClick={onRemove} disabled={busy} className={base} style={{ background: "rgba(255,255,255,0.10)", color: C.chalk }}>
        <UserX size={14} /> {t("friends.remove")}
      </button>
    );
  }
  if (status === "outgoing") {
    return (
      <button onClick={onRemove} disabled={busy} className={base} style={{ background: "rgba(255,255,255,0.10)", color: "rgba(245,247,242,0.75)" }}>
        <Clock size={14} /> {t("friends.requested")}
      </button>
    );
  }
  if (status === "incoming") {
    return (
      <button onClick={onAccept} disabled={busy} className={base} style={{ background: C.amber, color: C.ink }}>
        <Check size={14} /> {t("friends.acceptRequest")}
      </button>
    );
  }
  return (
    <button onClick={onAdd} disabled={busy} className={base} style={{ background: C.amber, color: C.ink }}>
      <UserPlus size={14} /> {t("friends.add")}
    </button>
  );
}

/* --------------------------------------------------------------------------
   CONVERSATION LIST (left pane on desktop / full list on mobile)
-------------------------------------------------------------------------- */
function ConversationList({ conversations, activeId, onSelect, loading }) {
  const { t } = useI18n();
  if (loading) return <div className="p-6"><Loader label={t("common.loading")} /></div>;
  if (conversations.length === 0) {
    return (
      <div className="p-6 text-sm text-center" style={{ color: C.slate, ...font }}>
        {t("chat.noConversations")}
      </div>
    );
  }
  return (
    <div className="flex flex-col">
      {conversations.map((c) => {
        const active = c.user.id === activeId;
        return (
          <button
            key={c.user.id}
            onClick={() => onSelect(c.user.id)}
            className="flex items-center gap-3 px-3 py-3 text-left transition-colors"
            style={{ background: active ? "rgba(242,169,59,0.12)" : "transparent", borderBottom: `1px solid ${C.line}` }}
          >
            <PersonAvatar user={c.user} size={40} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold truncate" style={{ color: C.ink, ...font }}>{fullName(c.user)}</span>
                <span className="ml-auto text-[10px] shrink-0" style={{ color: C.slate, ...mono }}>{fmtWhen(c.lastAt)}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs truncate" style={{ color: c.unread ? C.ink : C.slate, ...font, fontWeight: c.unread ? 700 : 400 }}>
                  {c.lastMessage ? `${c.lastMessage.mine ? `${t("chat.youPrefix")} ` : ""}${c.lastMessage.body}` : ""}
                </span>
                {c.unread > 0 && (
                  <span className="ml-auto shrink-0 min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center text-[10px] font-bold" style={{ background: C.amber, color: C.ink, ...mono }}>
                    {c.unread > 9 ? "9+" : c.unread}
                  </span>
                )}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

/* --------------------------------------------------------------------------
   THREAD (right pane) — header + message bubbles + composer
-------------------------------------------------------------------------- */
function Thread({ me, peer, onOpenPlayer, onBackMobile, onDeleted, onSent, onRead }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [sendPulse, setSendPulse] = useState(false);
  const scrollRef = useRef(null);
  const baseCountRef = useRef(null); // messages present on first load — those don't animate

  const load = useCallback(() => {
    setError("");
    api.chatConversation(peer.id)
      .then((d) => { setData(d); onRead?.(); })
      .catch((e) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peer.id]);

  useEffect(() => { setData(null); baseCountRef.current = null; load(); }, [load]);

  useEffect(() => {
    if (data && baseCountRef.current === null) baseCountRef.current = data.messages.length;
  }, [data]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [data?.messages?.length]);

  const send = async () => {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setSendPulse(true);
    setTimeout(() => setSendPulse(false), 340);
    try {
      const { message } = await api.chatSend(peer.id, body);
      setData((d) => ({ ...d, messages: [...(d?.messages || []), message] }));
      setDraft("");
      onSent?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setSending(false);
    }
  };

  const clearConversation = async () => {
    setConfirmClear(false);
    try {
      await api.chatDeleteConversation(peer.id);
      onDeleted?.(peer.id);
    } catch (e) {
      setError(e.message);
    }
  };

  const person = data?.user || peer;

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* header */}
      <div className="flex items-center gap-3 px-4 py-3 shrink-0" style={{ borderBottom: `1px solid ${C.line}` }}>
        <button onClick={onBackMobile} className="md:hidden -ml-1 p-1 rounded-sm" style={{ color: C.slate }} aria-label={t("chat.back")}>
          <ChevronLeft size={20} />
        </button>
        <button onClick={() => onOpenPlayer?.(person.id)} className="flex items-center gap-3 min-w-0 hover:opacity-80">
          <PersonAvatar user={person} size={38} />
          <div className="min-w-0 text-left">
            <div className="text-sm font-bold truncate flex items-center gap-1.5" style={{ color: C.ink, ...font }}>
              <FlagIcon nationality={person.nationality} size={13} />
              {fullName(person)}
            </div>
            <div className="text-[11px] truncate flex items-center gap-1.5" style={{ color: C.slate, ...font }}>
              {person.position && <PositionBadge pos={person.position} size="xs" />}
              {person.team?.name || t("chat.freeAgent")}
            </div>
          </div>
        </button>
        <button
          onClick={() => setConfirmClear(true)}
          className="ml-auto shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wide"
          style={{ background: "#FBEAE7", color: C.red, ...font }}
          title={t("chat.deleteConversation")}
        >
          <Trash2 size={13} /> <span className="hidden sm:inline">{t("chat.deleteConversation")}</span>
        </button>
      </div>

      {/* messages */}
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto px-4 py-4 flex flex-col gap-2" style={{ background: "#F7F8F6" }}>
        {error && <ErrorNote>{error}</ErrorNote>}
        {!data && !error && <Loader label={t("common.loading")} />}
        {data && data.messages.length === 0 && (
          <div className="m-auto text-sm text-center" style={{ color: C.slate, ...font }}>{t("chat.threadEmpty")}</div>
        )}
        {data?.messages.map((m, idx) => (
          <div key={m.id} className={`flex ${m.mine ? "justify-end" : "justify-start"} ${baseCountRef.current !== null && idx >= baseCountRef.current ? "fl-anim-msg-in" : ""}`}>
            <div
              className="max-w-[78%] px-3 py-2 rounded-2xl text-sm"
              style={{
                background: m.mine ? C.turf : "#fff",
                color: m.mine ? "#fff" : C.ink,
                border: m.mine ? "none" : `1px solid ${C.line}`,
                borderBottomRightRadius: m.mine ? 4 : 16,
                borderBottomLeftRadius: m.mine ? 16 : 4,
                ...font,
              }}
            >
              <span className="whitespace-pre-wrap wrap-break-word">{m.body}</span>
              <span className="block text-[10px] mt-1 text-right" style={{ color: m.mine ? "rgba(255,255,255,0.7)" : C.slate, ...mono }}>
                {fmtWhen(m.createdAt)}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* composer */}
      <div className="flex items-end gap-2 px-3 py-3 shrink-0" style={{ borderTop: `1px solid ${C.line}` }}>
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          rows={1}
          placeholder={t("chat.composerPlaceholder")}
          className="flex-1 resize-none rounded-xl px-3 py-2 text-sm max-h-32"
          style={{ border: `1px solid ${C.line}`, color: C.ink, ...font, outline: "none" }}
        />
        <button
          onClick={send}
          disabled={sending || !draft.trim()}
          className="shrink-0 w-10 h-10 rounded-xl flex items-center justify-center disabled:opacity-40 transition-transform active:scale-95"
          style={{ background: C.amber, color: C.ink }}
          aria-label={t("chat.send")}
        >
          <Send size={17} className={sendPulse ? "fl-anim-send-whoosh" : ""} />
        </button>
      </div>

      {confirmClear && (
        <ConfirmModal
          title={t("chat.deleteConversation")}
          confirmLabel={t("chat.deleteConfirmBtn")}
          onCancel={() => setConfirmClear(false)}
          onConfirm={clearConversation}
        >
          {t("chat.deleteConfirm", { name: fullName(person) })}
        </ConfirmModal>
      )}
    </div>
  );
}

/* --------------------------------------------------------------------------
   FRIENDS PANEL
-------------------------------------------------------------------------- */
function FriendRow({ entry, onOpenPlayer, right }) {
  const u = entry.user;
  return (
    <div className="flex items-center gap-3 px-3 py-2.5 rounded-lg" style={{ background: "#F7F8F6" }}>
      <button onClick={() => onOpenPlayer?.(u.id)} className="flex items-center gap-3 min-w-0 hover:opacity-80">
        <PersonAvatar user={u} size={38} />
        <div className="min-w-0 text-left">
          <div className="text-sm font-bold truncate flex items-center gap-1.5" style={{ color: C.ink, ...font }}>
            <FlagIcon nationality={u.nationality} size={12} />{fullName(u)}
          </div>
          <div className="text-[11px] truncate flex items-center gap-1.5" style={{ color: C.slate, ...font }}>
            {u.position && <PositionBadge pos={u.position} size="xs" />}
            {u.team?.name || "—"} · Nv. {u.level}
          </div>
        </div>
      </button>
      <div className="ml-auto shrink-0 flex items-center gap-1.5">{right}</div>
    </div>
  );
}

function FriendsPanel({ data, loading, onMessage, onOpenPlayer, onChanged }) {
  const { t } = useI18n();
  const [busyId, setBusyId] = useState(null);
  const [confirmRemove, setConfirmRemove] = useState(null);
  const [error, setError] = useState("");

  const act = async (id, fn) => {
    setBusyId(id); setError("");
    try { await fn(); onChanged?.(); }
    catch (e) { setError(e.message); }
    finally { setBusyId(null); }
  };

  if (loading) return <Card><Loader label={t("common.loading")} /></Card>;

  const { friends = [], incoming = [], outgoing = [] } = data || {};

  return (
    <div className="flex flex-col gap-5">
      {error && <ErrorNote>{error}</ErrorNote>}

      {incoming.length > 0 && (
        <Card>
          <div className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: C.slate, ...font }}>
            {t("friends.incoming")} <span style={{ color: C.mist }}>· {incoming.length}</span>
          </div>
          <div className="flex flex-col gap-2">
            {incoming.map((e) => (
              <FriendRow key={e.user.id} entry={e} onOpenPlayer={onOpenPlayer} right={
                <>
                  <button
                    onClick={() => act(e.user.id, () => api.chatAcceptFriend(e.user.id))}
                    disabled={busyId === e.user.id}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold uppercase disabled:opacity-50"
                    style={{ background: C.turf, color: "#fff", ...font }}
                  >
                    <Check size={13} /> {t("friends.accept")}
                  </button>
                  <button
                    onClick={() => act(e.user.id, () => api.chatRemoveFriend(e.user.id))}
                    disabled={busyId === e.user.id}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold uppercase disabled:opacity-50"
                    style={{ border: `1px solid ${C.line}`, color: C.ink, ...font }}
                  >
                    <X size={13} /> {t("friends.decline")}
                  </button>
                </>
              } />
            ))}
          </div>
        </Card>
      )}

      <Card>
        <div className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: C.slate, ...font }}>
          {t("friends.yours")} <span style={{ color: C.mist }}>· {friends.length}</span>
        </div>
        {friends.length === 0 ? (
          <p className="text-sm" style={{ color: C.slate, ...font }}>{t("friends.empty")}</p>
        ) : (
          <div className="flex flex-col gap-2">
            {friends.map((e) => (
              <FriendRow key={e.user.id} entry={e} onOpenPlayer={onOpenPlayer} right={
                <>
                  <button
                    onClick={() => onMessage(e.user)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold uppercase"
                    style={{ background: C.amber, color: C.ink, ...font }}
                  >
                    <MessageCircle size={13} /> {t("friends.message")}
                  </button>
                  <button
                    onClick={() => setConfirmRemove(e.user)}
                    disabled={busyId === e.user.id}
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold uppercase disabled:opacity-50"
                    style={{ border: `1px solid ${C.line}`, color: C.red, ...font }}
                    title={t("friends.remove")}
                  >
                    <UserX size={13} />
                  </button>
                </>
              } />
            ))}
          </div>
        )}
      </Card>

      {outgoing.length > 0 && (
        <Card>
          <div className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: C.slate, ...font }}>
            {t("friends.outgoing")} <span style={{ color: C.mist }}>· {outgoing.length}</span>
          </div>
          <div className="flex flex-col gap-2">
            {outgoing.map((e) => (
              <FriendRow key={e.user.id} entry={e} onOpenPlayer={onOpenPlayer} right={
                <button
                  onClick={() => act(e.user.id, () => api.chatRemoveFriend(e.user.id))}
                  disabled={busyId === e.user.id}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold uppercase disabled:opacity-50"
                  style={{ border: `1px solid ${C.line}`, color: C.ink, ...font }}
                >
                  <X size={13} /> {t("friends.cancel")}
                </button>
              } />
            ))}
          </div>
        </Card>
      )}

      <p className="text-xs px-1" style={{ color: C.slate, ...font }}>{t("friends.addHint")}</p>

      {confirmRemove && (
        <ConfirmModal
          title={t("friends.remove")}
          confirmLabel={t("friends.remove")}
          onCancel={() => setConfirmRemove(null)}
          onConfirm={() => { const u = confirmRemove; setConfirmRemove(null); act(u.id, () => api.chatRemoveFriend(u.id)); }}
        >
          {t("friends.removeConfirm", { name: fullName(confirmRemove) })}
        </ConfirmModal>
      )}
    </div>
  );
}

/* --------------------------------------------------------------------------
   INVITE PANEL — referral link + who you've brought in
-------------------------------------------------------------------------- */
function StatBox({ label, value, accent }) {
  return (
    <div className="rounded-xl px-3 py-3 text-center" style={{ background: "#F7F8F6", border: `1px solid ${C.line}` }}>
      <div className="text-xl font-bold" style={{ color: accent ? C.turf : C.ink, ...mono }}>{value}</div>
      <div className="text-[10px] uppercase tracking-widest mt-0.5" style={{ color: C.slate, ...font }}>{label}</div>
    </div>
  );
}

/** The invite link (with a link preview card), the networks, and the card itself. */
function InviteShare({ code, focusKey = null }) {
  const { t } = useI18n();
  const share = useShare({ type: "invite", id: code, text: t("inv.shareText") });
  const [preview, setPreview] = useState(false);
  const boxRef = useRef(null);
  const [glow, setGlow] = useState(false);

  // Opened from the weekly invite notification: bring the share buttons into view and pulse them.
  useEffect(() => {
    if (!focusKey || !boxRef.current) return undefined;
    boxRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    setGlow(true);
    const id = setTimeout(() => setGlow(false), 2400);
    return () => clearTimeout(id);
  }, [focusKey]);

  return (
    <div ref={boxRef} className={`mt-4 flex flex-col gap-3 rounded-xl transition-shadow duration-500`}
      style={glow ? { outline: `3px solid ${C.amber}`, outlineOffset: 8, boxShadow: "0 0 28px 8px rgba(242,169,0,0.35)" } : undefined}>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          readOnly
          value={share.url}
          onFocus={(e) => e.target.select()}
          className="flex-1 rounded-lg px-3 py-2 text-sm min-w-0"
          style={{ border: `1px solid ${C.line}`, color: C.ink, background: "#F7F8F6", ...mono }}
        />
        <button
          onClick={share.copy}
          className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wide"
          style={{ background: share.copied ? C.turf : C.amber, color: share.copied ? "#fff" : C.ink, ...font }}
        >
          {share.copied ? <><Check size={14} /> {t("inv.copied")}</> : <><Copy size={14} /> {t("inv.copy")}</>}
        </button>
      </div>
      <div className="flex items-center justify-between gap-2 flex-wrap text-[11px]" style={{ color: C.slate, ...font }}>
        <span>{t("inv.code")}: <b className="text-sm tracking-widest" style={{ color: C.ink, ...mono }}>{code}</b></span>
        <button onClick={() => setPreview(true)} className="inline-flex items-center gap-1 font-bold uppercase tracking-wide hover:underline" style={{ color: C.turf }}>
          <ImageIcon size={13} /> {t("inv.seeCard")}
        </button>
      </div>

      <div className="text-xs font-bold uppercase tracking-widest mt-1" style={{ color: C.slate, ...font }}>{t("inv.shareOn")}</div>
      <ShareNetworks share={share} tone="light" />
      <ShareHint share={share} tone="light" />

      {preview && <ShareDialog type="invite" id={code} text={t("inv.shareText")} onClose={() => setPreview(false)} />}
    </div>
  );
}

/** "How it works" — the referral rules in plain words, for the player. */
function InviteHowTo({ vars }) {
  const { t } = useI18n();
  const steps = [
    { icon: Link2, title: t("inv.how.s1"), body: t("inv.how.s1b", vars) },
    { icon: UserCheck, title: t("inv.how.s2"), body: t("inv.how.s2b", vars) },
    { icon: MailCheck, title: t("inv.how.s3"), body: t("inv.how.s3b", vars) },
  ];
  const tips = ["inv.tip.anyShare", "inv.tip.instagram", "inv.tip.discord", "inv.tip.oauth", "inv.tip.rules"];
  return (
    <Card>
      <div className="text-xs font-bold uppercase tracking-widest mb-4" style={{ color: C.slate, ...font }}>{t("inv.how.title")}</div>
      <ol className="grid sm:grid-cols-3 gap-3">
        {steps.map((s, i) => {
          const Icon = s.icon;
          return (
            <li key={i} className="relative rounded-xl p-3.5 flex flex-col gap-2" style={{ background: "#F7F8F6", border: `1px solid ${C.line}` }}>
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0" style={{ background: C.ink, color: C.amber, ...mono }}>{i + 1}</span>
                <Icon size={16} color={C.turf} />
                <span className="text-sm font-bold" style={{ color: C.ink, ...font }}>{s.title}</span>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: C.slate, ...font }}>{s.body}</p>
            </li>
          );
        })}
      </ol>

      <div className="mt-4 rounded-xl p-3.5" style={{ background: "#FFF9EE", border: `1px solid #F3DDB0` }}>
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest mb-2" style={{ color: C.amberDeep, ...font }}>
          <Info size={14} /> {t("inv.tip.title")}
        </div>
        <ul className="flex flex-col gap-1.5">
          {tips.map(k => (
            <li key={k} className="text-xs leading-relaxed flex gap-2" style={{ color: C.ink, ...font }}>
              <span style={{ color: C.amberDeep }}>•</span><span>{t(k, vars)}</span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

function InvitePanel({ onOpenPlayer, focusKey = null }) {
  const { t, lang } = useI18n();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.getReferralInfo().then(setData).catch((e) => setError(e.message));
  }, []);

  const fmt = (n) => Number(n || 0).toLocaleString(lang);

  if (error) return <Card><ErrorNote>{error}</ErrorNote></Card>;
  if (!data) return <Card><Loader label={t("common.loading")} /></Card>;

  const vars = { n: data.rewardTokens, c: fmt(data.rewardCash), code: data.code };

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0" style={{ background: "#EEF6F1" }}>
            <Gift size={20} color={C.turf} />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold" style={{ color: C.ink, ...font }}>{t("inv.headline", vars)}</div>
            <p className="text-xs mt-1" style={{ color: C.slate, ...font }}>{t("inv.explainer", vars)}</p>
          </div>
        </div>
        <InviteShare code={data.code} focusKey={focusKey} />
      </Card>

      <InviteHowTo vars={vars} />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatBox label={t("inv.joined")} value={data.totals.joined} />
        <StatBox label={t("inv.confirmed")} value={data.totals.confirmed} />
        <StatBox label={t("inv.tokensEarned")} value={data.totals.tokensEarned} accent />
        <StatBox label={t("inv.cashEarned")} value={fmt(data.totals.cashEarned)} accent />
      </div>

      <Card>
        <div className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: C.slate, ...font }}>{t("inv.invitedList")}</div>
        {data.invited.length === 0 ? (
          <p className="text-sm" style={{ color: C.slate, ...font }}>{t("inv.noneYet")}</p>
        ) : (
          <div className="flex flex-col gap-2">
            {data.invited.map((iv) => (
              <div key={iv.id} className="flex items-center gap-3 px-3 py-2.5 rounded-lg" style={{ background: "#F7F8F6" }}>
                <PersonAvatar user={{ firstName: iv.name, lastName: "", avatarUrl: iv.avatarUrl }} size={34} />
                <button onClick={() => onOpenPlayer?.(iv.id)} className="text-sm font-bold truncate hover:opacity-80" style={{ color: C.ink, ...font }}>{iv.name}</button>
                <span
                  className="ml-auto shrink-0 px-2 py-1 rounded-full text-[10px] font-bold uppercase"
                  style={iv.status === "COMPLETED" ? { background: "#E5F3EC", color: C.turf } : { background: "#FBF1DD", color: C.amberDeep }}
                >
                  {iv.status === "COMPLETED" ? t("inv.stConfirmed", { n: iv.rewardTokens, c: fmt(iv.rewardCash) }) : t("inv.stPending")}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

/* --------------------------------------------------------------------------
   SOCIAL PAGE — shell with Messages / Friends / Invite tabs
-------------------------------------------------------------------------- */
const entryTab = (entry) => (entry === "friends" || entry === "invite" ? entry : "messages");

export default function SocialPage({ me, entry = "chat", entryKey = null, peerId = null, onOpenPlayer, onOpenClub, onActivity }) {
  const { t } = useI18n();
  const [tab, setTab] = useState(entryTab(entry));

  const [conversations, setConversations] = useState([]);
  const [convLoading, setConvLoading] = useState(true);
  const [selected, setSelected] = useState(null); // peer user object (partial ok, needs id)

  const [friends, setFriends] = useState(null);
  const [friendsLoading, setFriendsLoading] = useState(true);

  const loadConversations = useCallback(() => {
    return api.chatConversations()
      .then(({ conversations }) => setConversations(conversations))
      .catch(() => {})
      .finally(() => setConvLoading(false));
  }, []);

  const loadFriends = useCallback(() => {
    setFriendsLoading(true);
    return api.chatFriends()
      .then((d) => setFriends(d))
      .catch(() => {})
      .finally(() => setFriendsLoading(false));
  }, []);

  useEffect(() => { loadConversations(); loadFriends(); }, [loadConversations, loadFriends]);

  // React to the entry point (topbar chat icon vs sidebar "Prieteni" vs the invite notification).
  useEffect(() => { setTab(entryTab(entry)); }, [entry, entryKey]);

  // Open a specific conversation when asked (from a profile "message" button).
  // `peerId` may be a string id or a `{ id, at }` object (the `at` nonce lets
  // the same peer re-trigger this effect).
  useEffect(() => {
    const id = typeof peerId === "string" ? peerId : peerId?.id;
    if (!id) return;
    setTab("messages");
    setSelected({ id });
  }, [peerId]);

  const openConversation = (user) => {
    setTab("messages");
    setSelected(typeof user === "string" ? { id: user } : user);
  };

  const afterThreadActivity = () => {
    loadConversations();
    onActivity?.();
  };

  const afterThreadRead = () => {
    loadConversations();
    onActivity?.();
  };

  const onConversationDeleted = (id) => {
    setSelected(null);
    setConversations((cs) => cs.filter((c) => c.user.id !== id));
    onActivity?.();
  };

  const tabs = [
    { id: "messages", label: t("chat.tabMessages") },
    { id: "friends", label: t("chat.tabFriends") + (friends?.incoming?.length ? ` (${friends.incoming.length})` : "") },
    { id: "invite", label: t("chat.tabInvite") },
  ];

  return (
    <div className="flex flex-col gap-6">
      <CoverHeader image={COVERS.stadion} eyebrow={t("chat.eyebrow")} title={t("chat.title")} dense />

      <Tabs tabs={tabs} active={tab} onChange={setTab} />

      <TabSwap k={tab} className="flex flex-col gap-6">
      {tab === "messages" && (
        <Card style={{ padding: 0, overflow: "hidden" }}>
          <div className="grid md:grid-cols-[300px_1fr]" style={{ height: "min(70vh, 620px)" }}>
            {/* list — hidden on mobile when a thread is open */}
            <div className={`min-h-0 overflow-y-auto ${selected ? "hidden md:block" : "block"}`} style={{ borderRight: `1px solid ${C.line}` }}>
              <ConversationList
                conversations={conversations}
                activeId={selected?.id}
                onSelect={(id) => openConversation(id)}
                loading={convLoading}
              />
            </div>
            {/* thread */}
            <div className={`min-h-0 ${selected ? "block" : "hidden md:block"}`}>
              {selected ? (
                <Thread
                  key={selected.id}
                  me={me}
                  peer={selected}
                  onOpenPlayer={onOpenPlayer}
                  onBackMobile={() => setSelected(null)}
                  onDeleted={onConversationDeleted}
                  onSent={afterThreadActivity}
                  onRead={afterThreadRead}
                />
              ) : (
                <div className="h-full flex flex-col items-center justify-center gap-3 p-8 text-center">
                  <MessageCircle size={40} color={C.mist} />
                  <p className="text-sm" style={{ color: C.slate, ...font }}>{t("chat.pickConversation")}</p>
                </div>
              )}
            </div>
          </div>
        </Card>
      )}

      {tab === "friends" && (
        <FriendsPanel
          data={friends}
          loading={friendsLoading}
          onMessage={(user) => openConversation(user)}
          onOpenPlayer={onOpenPlayer}
          onChanged={() => { loadFriends(); onActivity?.(); }}
        />
      )}

      {tab === "invite" && <InvitePanel onOpenPlayer={onOpenPlayer} focusKey={entryKey} />}
      </TabSwap>
    </div>
  );
}
