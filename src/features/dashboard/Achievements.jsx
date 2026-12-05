import { useEffect, useMemo, useRef, useState } from "react";
import {
  Target, Handshake, Shirt, Medal, TrendingUp, Trophy, Ticket, Megaphone, Flame, Crown, Lock, Radio, Mic2, Check, Gift,
} from "lucide-react";
import { api } from "../../lib/api";
import { C, font, mono, Card, ResourceIcon, RESOURCE_ICON, fmtCompact, fmtDate } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import { playSound } from "../../lib/sound";

/* ---------------------------------------------------------
   ACHIEVEMENTS — die-cut sticker badges.
   Data: [{ key, stat, min, tier, reward:{cash,tokens}, value,
            unlockedAt, rewardClaimedAt }] (achievementsService).
   Label  = `ach.<family>` with {n} = threshold.
   Hover  = `ach.desc.<family>` + progress + reward.
--------------------------------------------------------- */

// key prefix → icon, accent colour, display group
const FAMILY = [
  ["LEVEL", { icon: TrendingUp, color: "#1F9D55", group: "PRESTIGE" }],
  ["GOALS", { icon: Target, color: "#EF4444", group: "PITCH" }],
  ["ASSISTS", { icon: Handshake, color: "#7C5CFF", group: "PITCH" }],
  ["MATCHES", { icon: Shirt, color: "#3B82F6", group: "PITCH" }],
  ["MVP", { icon: Medal, color: "#F2A93B", group: "PITCH" }],
  ["TROPHY", { icon: Trophy, color: "#D9962B", group: "PITCH" }],
  ["CHOREO", { icon: Megaphone, color: "#EC4899", group: "STANDS" }],
  ["CHANT", { icon: Mic2, color: "#E5484D", group: "STANDS" }],
  ["LIVE", { icon: Radio, color: "#0EA5E9", group: "STANDS" }],
  ["PRED_WON", { icon: Ticket, color: "#14B8A6", group: "STANDS" }],
  ["STREAK", { icon: Flame, color: "#F97316", group: "STANDS" }],
  ["MANAGER", { icon: Crown, color: "#0B1420", group: "STANDS" }],
];
const GROUPS = ["PRESTIGE", "PITCH", "STANDS"];

export function familyOf(key) {
  const hit = FAMILY.find(([prefix]) => key === prefix || key.startsWith(`${prefix}_`));
  return hit ? { name: hit[0], ...hit[1] } : { name: key, icon: Medal, color: C.slate, group: "STANDS" };
}

// Sticker face per tier. LEGEND is a slowly shifting holographic foil.
const TIER_STYLE = {
  BRONZE: { face: "radial-gradient(circle at 30% 25%, #F3C48E 0%, #C98A4B 45%, #8C5A2B 100%)", ink: "#4A2C10", ring: "#E9B27A" },
  SILVER: { face: "radial-gradient(circle at 30% 25%, #FFFFFF 0%, #D5DBE2 45%, #8E98A4 100%)", ink: "#2B3440", ring: "#E6EAEE" },
  GOLD: { face: "radial-gradient(circle at 30% 25%, #FFF4C2 0%, #F5C542 45%, #B8860B 100%)", ink: "#4A3500", ring: "#FFE38A" },
  LEGEND: {
    face: "linear-gradient(115deg, #FF6FD8, #7C5CFF, #22D3EE, #A3E635, #FFB020, #FF6FD8)",
    ink: "#1A1030", ring: "#F0E6FF", holo: true,
  },
};

/** Stable small tilt per badge — stickers never sit perfectly straight. */
function tiltOf(key) {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return ((h % 13) - 6) * 0.9; // -5.4° … +5.4°
}

/** The round die-cut sticker itself (no text). */
export function Sticker({ achievement, size = 68, animate = false }) {
  const fam = familyOf(achievement.key);
  const Icon = fam.icon;
  const got = !!achievement.unlockedAt;
  const tier = TIER_STYLE[achievement.tier] || TIER_STYLE.BRONZE;
  const pct = Math.round((Math.min(achievement.value, achievement.min) / achievement.min) * 100);

  return (
    <div
      className={`relative shrink-0 ${got && animate ? "fl-sticker-peel" : ""}`}
      style={{ width: size, height: size, "--fl-tilt": `${got ? tiltOf(achievement.key) : 0}deg`, transform: `rotate(${got ? tiltOf(achievement.key) : 0}deg)` }}
    >
      {/* Locked: progress ring around a grey silhouette. */}
      {!got && (
        <div
          className="absolute inset-0 rounded-full"
          style={{ background: `conic-gradient(${fam.color} ${pct * 3.6}deg, #E4E7E0 0deg)` }}
        />
      )}
      <div
        className="absolute rounded-full flex items-center justify-center overflow-hidden"
        style={{
          inset: got ? 0 : 4,
          background: got ? tier.face : "#F1F2EF",
          backgroundSize: tier.holo && got ? "200% 200%" : undefined,
          animation: tier.holo && got ? "fl-holo 6s linear infinite" : undefined,
          border: got ? `${Math.max(3, size * 0.06)}px solid #fff` : "none",
          boxShadow: got ? "0 3px 8px rgba(11,20,32,0.28), inset 0 -3px 6px rgba(0,0,0,0.18)" : "inset 0 1px 3px rgba(0,0,0,0.08)",
        }}
      >
        {/* Accent disc in the family colour */}
        <div
          className="rounded-full flex items-center justify-center"
          style={{
            width: "58%", height: "58%",
            background: got ? fam.color : "#E4E7E0",
            boxShadow: got ? `0 0 0 2px ${tier.ring}, 0 2px 4px rgba(0,0,0,0.25)` : "none",
          }}
        >
          {got ? <Icon size={size * 0.3} color="#fff" strokeWidth={2.4} /> : <Lock size={size * 0.24} color="#A7ADA4" />}
        </div>
        {/* Gloss highlight */}
        {got && <div className="absolute pointer-events-none rounded-full" style={{ top: "6%", left: "14%", width: "48%", height: "26%", background: "linear-gradient(180deg, rgba(255,255,255,0.75), rgba(255,255,255,0))", transform: "rotate(-18deg)" }} />}
      </div>
      {/* Threshold ribbon */}
      <span
        className="absolute left-1/2 -translate-x-1/2 px-1.5 rounded-full font-bold leading-none"
        style={{
          bottom: -4, fontSize: Math.max(9, size * 0.15), paddingTop: 2, paddingBottom: 2,
          background: got ? "#fff" : "#E4E7E0", color: got ? tier.ink : C.slate,
          border: got ? `1.5px solid ${tier.ring}` : "none", boxShadow: got ? "0 1px 3px rgba(0,0,0,0.2)" : "none", ...mono,
        }}
      >
        {achievement.key === "MANAGER" ? "★" : fmtCompact(achievement.min)}
      </span>
    </div>
  );
}

function RewardChips({ reward, dim = false }) {
  if (!reward) return null;
  return (
    <span className="inline-flex items-center gap-2" style={{ opacity: dim ? 0.55 : 1 }}>
      {reward.cash > 0 && <span className="inline-flex items-center gap-1 text-xs font-bold" style={mono}><ResourceIcon cell={RESOURCE_ICON.CASH} size={12} />{fmtCompact(reward.cash)}</span>}
      {reward.tokens > 0 && <span className="inline-flex items-center gap-1 text-xs font-bold" style={mono}><ResourceIcon cell={RESOURCE_ICON.TOKENS} size={13} />{reward.tokens}</span>}
    </span>
  );
}

/** One badge + its hover/tap card (title, description, progress, reward). */
function BadgeTile({ a, index, canClaim, busy, onClaim }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const fam = familyOf(a.key);
  const got = !!a.unlockedAt;
  const claimable = canClaim && got && !a.rewardClaimedAt;
  const label = t(`ach.${fam.name}`, { n: a.min });
  const pct = Math.round((Math.min(a.value, a.min) / a.min) * 100);
  const almost = !got && pct >= 60;

  // Close the tap-opened card when tapping elsewhere (touch devices).
  useEffect(() => {
    if (!open) return;
    const off = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("pointerdown", off);
    return () => document.removeEventListener("pointerdown", off);
  }, [open]);

  return (
    <div
      ref={ref}
      className="relative flex flex-col items-center gap-2 rounded-xl px-1.5 pt-3 pb-2 text-center outline-hidden"
      style={{ background: claimable ? "#FFF7E3" : "transparent", boxShadow: claimable ? `inset 0 0 0 1.5px ${C.amber}` : "none" }}
      tabIndex={0}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onClick={() => setOpen(o => !o)}
      aria-label={`${label} — ${t(`ach.desc.${fam.name}`, { n: a.min })}`}
    >
      <div style={{ filter: got ? "none" : "grayscale(0.2)", animationDelay: `${index * 0.04}s` }}>
        <Sticker achievement={a} animate />
      </div>
      <span className="text-[11px] font-bold leading-tight mt-1" style={{ color: got ? C.ink : C.slate, ...font }}>{label}</span>
      {!got && (
        <span className="text-[10px] font-semibold" style={{ color: almost ? C.amberDeep : C.mist, ...mono }}>
          {almost ? `🔥 ${a.value}/${a.min}` : `${a.value}/${a.min}`}
        </span>
      )}
      {claimable && (
        <button
          onClick={(e) => { e.stopPropagation(); onClaim(a.key); }}
          disabled={busy}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide"
          style={{ background: C.amber, color: C.ink, ...font }}
        >
          <Gift size={11} /> {t("ach.claim")}
        </button>
      )}

      {open && (
        <div
          role="tooltip"
          className="absolute z-30 left-1/2 -translate-x-1/2 w-56 rounded-xl p-3 text-left pointer-events-none"
          style={{ bottom: "calc(100% + 6px)", background: C.ink, color: C.chalk, boxShadow: "0 10px 30px rgba(11,20,32,0.35)" }}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-sm font-bold" style={font}>{label}</span>
            <span className="text-[9px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded-sm" style={{ background: "rgba(255,255,255,0.12)", ...font }}>{t(`ach.tier.${a.tier}`)}</span>
          </div>
          <p className="text-xs leading-snug mb-2" style={{ color: "rgba(245,247,242,0.78)", ...font }}>{t(`ach.desc.${fam.name}`, { n: a.min })}</p>
          {got ? (
            <div className="text-[11px] mb-2" style={{ color: "#9BE2B4", ...font }}>✓ {t("ach.unlockedOn", { date: fmtDate(a.unlockedAt) })}</div>
          ) : (
            <div className="mb-2">
              <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.15)" }}>
                <div className="h-full rounded-full" style={{ width: `${pct}%`, background: fam.color }} />
              </div>
              <div className="text-[10px] mt-1" style={{ color: "rgba(245,247,242,0.6)", ...mono }}>{a.value} / {a.min} · {pct}%</div>
            </div>
          )}
          <div className="flex items-center justify-between text-[11px]" style={{ color: "rgba(245,247,242,0.7)", ...font }}>
            <span>{t("ach.reward")}</span>
            {a.rewardClaimedAt
              ? <span className="inline-flex items-center gap-1" style={{ color: "#9BE2B4" }}><Check size={11} /> {t("ach.claimed")}</span>
              : <span style={{ color: C.chalk }}><RewardChips reward={a.reward} /></span>}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * The full sticker album, grouped (prestige / on the pitch / in the stands).
 * `canClaim` = the viewer owns this profile; `onClaimed(user)` refreshes the
 * wallet after a reward is collected.
 */
export default function AchievementGrid({ achievements = [], canClaim = false, onClaimed }) {
  const { t } = useI18n();
  const [list, setList] = useState(achievements);
  const [busy, setBusy] = useState(null);
  const [notice, setNotice] = useState(null);
  useEffect(() => setList(achievements), [achievements]);

  const groups = useMemo(() => GROUPS.map(g => ({ g, items: list.filter(a => familyOf(a.key).group === g) })).filter(x => x.items.length), [list]);
  if (!list.length) return null;
  const unlocked = list.filter(a => a.unlockedAt).length;
  const ready = canClaim ? list.filter(a => a.unlockedAt && !a.rewardClaimedAt).length : 0;

  const claim = async (key) => {
    setBusy(key); setNotice(null);
    try {
      const res = await api.claimAchievement(key);
      setList(res.achievements);
      setNotice({ ok: true, reward: res.reward });
      playSound("perfect");
      onClaimed?.(res.user, res.progression);
    } catch (e) {
      setNotice({ ok: false, text: e.message });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-xs" style={{ color: C.slate, ...font }}>{t("ach.count", { n: unlocked, total: list.length })}</span>
        <div className="flex-1 min-w-[80px] h-1.5 rounded-full overflow-hidden" style={{ background: "#E4E7E0" }}>
          <div className="h-full rounded-full" style={{ width: `${(unlocked / list.length) * 100}%`, background: `linear-gradient(90deg, ${C.turf}, ${C.amber})` }} />
        </div>
        {ready > 0 && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase" style={{ background: C.amber, color: C.ink, ...font }}>
            <Gift size={11} /> {t("ach.readyN", { n: ready })}
          </span>
        )}
      </div>
      {notice && (
        <div className="text-xs font-semibold px-3 py-2 rounded-lg inline-flex items-center gap-2 self-start" style={{ background: notice.ok ? "#E4F1E9" : "#F6E1DF", color: notice.ok ? C.turf : C.red, ...font }}>
          {notice.ok ? <>{t("ach.claimedToast")} <RewardChips reward={notice.reward} /></> : notice.text}
        </div>
      )}
      {groups.map(({ g, items }) => (
        <div key={g}>
          <div className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: C.mist, ...font }}>{t(`ach.group.${g}`)}</div>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-x-2 gap-y-3">
            {items.map((a, i) => (
              <BadgeTile key={a.key} a={a} index={i} canClaim={canClaim} busy={busy === a.key} onClaim={claim} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Highest prestige (LEVEL_*) badge unlocked — shown next to the player's name. */
export function PrestigeCrest({ achievements = [], size = 30 }) {
  const { t } = useI18n();
  const best = [...achievements].filter(a => a.key.startsWith("LEVEL_") && a.unlockedAt).sort((a, b) => b.min - a.min)[0];
  if (!best) return null;
  return (
    <span title={`${t("ach.group.PRESTIGE")} · ${t("ach.LEVEL", { n: best.min })}`} className="inline-flex">
      <Sticker achievement={best} size={size} />
    </span>
  );
}

/**
 * Dashboard nudge: rewards waiting to be claimed + the closest badges to
 * unlock, so players see exactly what to do next.
 */
export function AchievementSpotlight({ onOpenProfile, onUserChanged }) {
  const { t } = useI18n();
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    let alive = true;
    api.myAchievements().then(({ achievements }) => { if (alive) setList(achievements); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  if (!list) return null;
  const ready = list.filter(a => a.unlockedAt && !a.rewardClaimedAt);
  const next = list
    .filter(a => !a.unlockedAt && a.value > 0)
    .sort((a, b) => b.value / b.min - a.value / a.min)
    .slice(0, 3);
  if (!ready.length && !next.length) return null;

  const claim = async (key) => {
    setBusy(key);
    try {
      const res = await api.claimAchievement(key);
      setList(res.achievements);
      playSound("perfect");
      onUserChanged?.(res.user, res.progression);
    } catch { /* stays claimable; the profile page shows the error */ }
    finally { setBusy(null); }
  };

  return (
    <Card>
      <div className="flex items-center justify-between gap-2 mb-3">
        <h3 className="text-sm font-bold uppercase tracking-wide" style={{ color: C.ink, ...font }}>{t("ach.title")}</h3>
        {onOpenProfile && (
          <button onClick={onOpenProfile} className="text-[11px] font-bold uppercase underline" style={{ color: C.slate, ...font }}>{t("ach.seeAll")}</button>
        )}
      </div>
      <div className="flex flex-col gap-2.5">
        {ready.slice(0, 3).map(a => (
          <div key={a.key} className="flex items-center gap-3 rounded-lg px-2 py-1.5" style={{ background: "#FFF7E3" }}>
            <Sticker achievement={a} size={40} />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold truncate" style={{ color: C.ink, ...font }}>{t(`ach.${familyOf(a.key).name}`, { n: a.min })}</div>
              <RewardChips reward={a.reward} />
            </div>
            <button
              onClick={() => claim(a.key)}
              disabled={busy === a.key}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-bold uppercase"
              style={{ background: C.amber, color: C.ink, ...font }}
            >
              <Gift size={12} /> {t("ach.claim")}
            </button>
          </div>
        ))}
        {next.length > 0 && (
          <div className="text-[10px] font-bold uppercase tracking-widest mt-1" style={{ color: C.mist, ...font }}>{t("ach.next")}</div>
        )}
        {next.map(a => {
          const fam = familyOf(a.key);
          const pct = Math.round((a.value / a.min) * 100);
          return (
            <div key={a.key} className="flex items-center gap-3 px-2">
              <Sticker achievement={a} size={40} />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold" style={{ color: C.ink, ...font }}>{t(`ach.desc.${fam.name}`, { n: a.min })}</div>
                <div className="flex items-center gap-2 mt-1">
                  <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: "#E4E7E0" }}>
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, background: fam.color }} />
                  </div>
                  <span className="text-[10px] font-bold" style={{ color: pct >= 60 ? C.amberDeep : C.slate, ...mono }}>{a.value}/{a.min}</span>
                </div>
              </div>
              <RewardChips reward={a.reward} dim />
            </div>
          );
        })}
      </div>
    </Card>
  );
}
