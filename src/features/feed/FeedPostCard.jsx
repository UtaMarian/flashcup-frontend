import { useState } from "react";
import { X, MessageCircle, ThumbsUp, ThumbsDown, Trash2, Send } from "lucide-react";
import { api } from "../../lib/api";
import backgroundLogin from "../../img_background/background_login.webp";
import backgroundApp from "../../img_background/background_app.webp";
import { C, font, mono, initials, fmtDate, Pill, Card, ErrorNote, postFont, TROPHY_META, trophyScopeLabel } from "../../ui.jsx";
import { ShareButton } from "../share/ShareButton.jsx";
import { useI18n } from "../../i18n.jsx";

/** Deterministic per-post pick between the two app background images — same post always gets the same one. */
function pickBanner(id) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) % 2;
  return hash === 0 ? backgroundApp : backgroundLogin;
}

/** Celebratory club-feed banner for a TROPHY-type post — see seasonService.js closeOneLeague. */
export function TrophyBanner({ post }) {
  const { t } = useI18n();
  const type = TROPHY_META[post.trophy?.competitionType] ? post.trophy.competitionType : "LIGA";
  const meta = TROPHY_META[type];
  return (
    <div
      className="relative rounded-xl overflow-hidden p-6 flex items-center gap-5"
      style={{
        backgroundImage: `linear-gradient(110deg, rgba(11,20,32,0.82), rgba(11,20,32,0.4)), url(${pickBanner(post.id)})`,
        backgroundSize: "cover", backgroundPosition: "center",
      }}
    >
      <div className="fl-trophy fl-trophy-glow shrink-0">
        <img src={meta.image} alt={t(`trophy.${type}.label`)} className="fl-anim-trophy-in fl-trophy-float w-20 h-20 rounded-lg object-cover" style={{ boxShadow: "0 4px 16px rgba(0,0,0,0.4)" }} />
      </div>
      <div className="min-w-0">
        <div className="text-[11px] uppercase tracking-widest font-bold mb-1" style={{ color: C.amber, ...font }}>{t("feed.trophyWon")} · {t(`trophy.${type}.label`)}</div>
        <div className="text-base font-bold" style={{ color: C.chalk, ...font }}>{post.text}</div>
        {t(`trophy.${type}.desc`) !== `trophy.${type}.desc` && (
          <div className="text-xs mt-1" style={{ color: C.mist, ...font }}>{t(`trophy.${type}.desc`)}</div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <span className="text-[11px]" style={{ color: C.mist, ...mono }}>{fmtDate(post.createdAt)}</span>
          {post.trophy?.id && (
            <ShareButton variant="dark" type="trophy" id={post.trophy.id}
              text={t("share.text.trophy", { name: trophyScopeLabel(post.trophy, t) })} />
          )}
        </div>
      </div>
    </div>
  );
}

function ReactionButton({ icon: Icon, count, active, tone, onClick, disabled }) {
  const color = active ? (tone === "up" ? C.turf : C.red) : C.slate;
  const bg = active ? (tone === "up" ? "#E4F1E9" : "#F6E1DF") : "#F1F3F0";
  return (
    <button onClick={onClick} disabled={disabled}
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold transition-colors disabled:opacity-50"
      style={{ background: bg, color, ...postFont }}>
      <Icon size={13} /> {count}
    </button>
  );
}

export function FeedPostCard({ post, currentUser, onChanged }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const isAuthor = post.author?.id === currentUser.id;
  const canModerate = currentUser.role?.toLowerCase() === "manager";
  const comments = post.comments || [];

  const react = async (value) => {
    setBusy(true); setError("");
    try {
      const next = post.myReaction === value ? 0 : value;
      const res = await api.reactToPost(post.id, next);
      onChanged({ ...post, likes: res.likes, dislikes: res.dislikes, myReaction: res.myReaction });
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const addComment = async () => {
    if (!draft.trim()) return;
    setBusy(true); setError("");
    try {
      const { comment } = await api.addComment(post.id, draft.trim());
      onChanged({ ...post, comments: [...comments, comment] });
      setDraft(""); setOpen(true);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const removeComment = async (cid) => {
    setBusy(true); setError("");
    try {
      await api.deleteComment(post.id, cid);
      onChanged({ ...post, comments: comments.filter(c => c.id !== cid) });
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const removePost = async () => {
    setBusy(true); setError("");
    try { await api.deletePost(post.id); onChanged(null); }
    catch (e) { setError(e.message); setBusy(false); }
  };

  return (
    <Card>
      <div className="flex items-center gap-3 mb-3">
        <div className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
          style={{ background: post.author?.role === "MANAGER" ? C.amber : C.pitch, color: post.author?.role === "MANAGER" ? C.ink : C.chalk, ...postFont }}>
          {initials(`${post.author?.firstName || "?"} ${post.author?.lastName || ""}`)}
        </div>
        <div className="min-w-0">
          <div className="text-sm font-bold flex items-center gap-2" style={{ color: C.ink, ...postFont }}>
            {post.author?.firstName} {post.author?.lastName}
            {post.author?.role === "MANAGER" && <Pill tone="amber">{t("role.MANAGER")}</Pill>}
          </div>
          <div className="text-xs" style={{ color: C.slate, ...mono }}>{fmtDate(post.createdAt)}</div>
        </div>
        {isAuthor && (
          <button onClick={removePost} disabled={busy} className="ml-auto p-1.5 rounded-md hover:bg-black/5" title={t("feed.deletePost")}>
            <Trash2 size={15} color={C.slate} />
          </button>
        )}
      </div>

      <p className="text-[15px] leading-relaxed whitespace-pre-wrap" style={{ color: C.ink, ...postFont }}>{post.text}</p>

      {error && <div className="mt-2"><ErrorNote>{error}</ErrorNote></div>}

      <div className="flex items-center gap-2 mt-3 pt-3" style={{ borderTop: `1px solid ${C.line}` }}>
        <ReactionButton icon={ThumbsUp} count={post.likes} active={post.myReaction === 1} tone="up" onClick={() => react(1)} disabled={busy} />
        <ReactionButton icon={ThumbsDown} count={post.dislikes} active={post.myReaction === -1} tone="down" onClick={() => react(-1)} disabled={busy} />
        <button onClick={() => setOpen(o => !o)} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold"
          style={{ background: "#F1F3F0", color: C.slate, ...postFont }}>
          <MessageCircle size={13} /> {comments.length}
        </button>
      </div>

      {(open || comments.length > 0) && (
        <div className="mt-3 flex flex-col gap-2.5">
          {comments.map(c => (
            <div key={c.id} className="flex gap-2.5">
              <div className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0" style={{ background: "#EEF0ED", color: C.slate, ...postFont }}>
                {initials(`${c.author.firstName} ${c.author.lastName}`)}
              </div>
              <div className="flex-1 rounded-lg px-3 py-2" style={{ background: "#F7F8F6" }}>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold" style={{ color: C.ink, ...postFont }}>{c.author.firstName} {c.author.lastName}</span>
                  <span className="text-[10px]" style={{ color: C.mist, ...mono }}>{fmtDate(c.createdAt)}</span>
                  {(c.author.id === currentUser.id || canModerate) && (
                    <button onClick={() => removeComment(c.id)} disabled={busy} className="ml-auto" title={t("feed.deleteComment")}><X size={12} color={C.slate} /></button>
                  )}
                </div>
                <p className="text-sm mt-0.5 whitespace-pre-wrap" style={{ color: C.ink, ...postFont }}>{c.text}</p>
              </div>
            </div>
          ))}
          <div className="flex gap-2">
            <input value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === "Enter") addComment(); }}
              placeholder={t("feed.commentPlaceholder")} className="flex-1 text-sm outline-hidden px-3 py-2 rounded-lg" style={{ border: `1px solid ${C.line}`, ...postFont }} />
            <button onClick={addComment} disabled={busy || !draft.trim()} className="px-3 rounded-lg disabled:opacity-40 flex items-center justify-center" style={{ background: C.turf, color: C.chalk }}>
              <Send size={15} />
            </button>
          </div>
        </div>
      )}
    </Card>
  );
}

export function FeedEventRow({ icon: Icon, accent, tint, title, detail, at }) {
  return (
    <div className="rounded-xl p-4 flex items-center gap-3" style={{ background: tint, border: `1px solid ${C.line}` }}>
      <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: accent }}>
        <Icon size={17} color="#fff" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-bold truncate" style={{ color: C.ink, ...postFont }}>{title}</div>
        <div className="text-xs truncate" style={{ color: C.slate, ...postFont }}>{detail}</div>
      </div>
      <span className="text-[11px] shrink-0" style={{ color: C.mist, ...mono }}>{fmtDate(at)}</span>
    </div>
  );
}
