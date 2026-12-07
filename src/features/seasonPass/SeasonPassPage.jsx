import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Check, Lock, Gift, Zap, Clock, LogIn, ListChecks, CalendarCheck, Shirt, Trophy, Goal, Footprints, Medal, Target, ChevronsUp, History,
} from "lucide-react";
import { Navigate } from "react-router";
import { api } from "../../lib/api";
import { playSound } from "../../lib/sound";
import { C, ResourceIcon, RESOURCE_ICON, fmtCompact, fmtDateShort, Skeleton, ModalShell, ErrorNote } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import SeasonPassBadge from "./SeasonPassBadge.jsx";
import { ShareButton } from "../share/ShareButton.jsx";
import ballArt from "../../img_background/soccer_ball.webp";
import grassArt from "../../img_background/grass.webp";
import passPointsIcon from "../../img_background/pass_points.webp";
import xpIcon from "../../img_background/xp_icon.webp";
import bannerArt from "../../img_background/season_pass_banner.webp";
import "../../styles/seasonPass.css";

/* ---------------------------------------------------------
   SEASON PASS — a free reward track that lasts one season.
   GET /api/season-pass/me, POST /api/season-pass/:id/claim.
   Points (PP) come from playing (login, missions, matches,
   goals, MVP, predictions, level-ups — no daily cap, see
   backend services/seasonPassService.js). Every 100 PP opens
   a level whose reward is collected here; the last level is
   the trophy-cabinet distinction.

   The levels are laid out as a snake (rows alternate direction)
   so each tile touches its neighbours, and the line between them
   fills up with the player's points; the ball marks where they are.
--------------------------------------------------------- */

const DISPLAY = { fontFamily: "'Teko', 'Arial Narrow', sans-serif", letterSpacing: "0.02em", lineHeight: 1 };
const TEXT = { fontFamily: "'Oswald', 'Arial Narrow', sans-serif" };

const DAILY_SOURCES = ["LOGIN", "MISSION_DAILY", "MATCH", "WIN", "GOAL", "ASSIST", "MVP", "PREDICTION", "LEVEL_UP"];
const SOURCE_ICON = {
  LOGIN: LogIn, MISSION_DAILY: ListChecks, MISSION_WEEKLY: CalendarCheck, MATCH: Shirt, WIN: Trophy,
  GOAL: Goal, ASSIST: Footprints, MVP: Medal, PREDICTION: Target, LEVEL_UP: ChevronsUp,
};

const clamp01 = (n) => Math.max(0, Math.min(1, n));

/** The Season Pass points icon (purple ticket, 125×96). `size` is its height. */
export function PPIcon({ size = 20, className = "" }) {
  return (
    <img src={passPointsIcon} alt="PP" title="Season Pass points" draggable={false}
      className={`inline-block shrink-0 ${className}`} style={{ width: Math.round(size * 1.3), height: size, verticalAlign: "middle" }} />
  );
}

/** A translated sentence with every "PP" replaced by the badge icon. */
function WithPP({ text, size = 18 }) {
  const parts = String(text).split(/(?<![A-Za-z])PP(?![A-Za-z])/);
  return (
    <span className="inline-flex items-center gap-1 flex-wrap">
      {parts.map((part, i) => (
        <React.Fragment key={i}>
          {part}
          {i < parts.length - 1 && <PPIcon size={size} />}
        </React.Fragment>
      ))}
    </span>
  );
}

/** The XP icon (gold hexagon, 86×96). `size` is its height. */
export function XPIcon({ size = 20 }) {
  return (
    <img src={xpIcon} alt="XP" title="XP" draggable={false}
      className="inline-block shrink-0" style={{ width: Math.round(size * 0.9), height: size, verticalAlign: "middle" }} />
  );
}

/** cash / tokens / energy / XP of a reward. Pass `compact` to shrink combos so they fit a tile. */
export function RewardChips({ reward, size = 30, fontSize = 28, color = C.chalk, gap = "gap-3", compact = false }) {
  const kinds = ["cash", "tokens", "energy", "xp"].filter(k => reward[k]);
  if (compact && kinds.length > 1) { size = Math.round(size * 0.8); fontSize = Math.round(fontSize * 0.82); gap = "gap-x-2.5 gap-y-1"; }
  const chip = (key, icon, value) => (
    <span key={key} className="inline-flex items-center gap-1.5 whitespace-nowrap" style={{ color, ...DISPLAY, fontSize, fontWeight: 600 }}>
      <span style={{ transform: "translateY(-1px)" }}>+{fmtCompact(value)}</span>
      {icon}
    </span>
  );
  const ICONS = {
    cash: <ResourceIcon cell={RESOURCE_ICON.CASH} size={size} />,
    tokens: <ResourceIcon cell={RESOURCE_ICON.TOKENS} size={size} />,
    energy: <ResourceIcon cell={RESOURCE_ICON.ENERGY} size={size} />,
    xp: <XPIcon size={size} />,
  };
  return (
    <span className={`inline-flex items-center ${gap} flex-wrap justify-center`}>
      {kinds.map(k => chip(k, ICONS[k], reward[k]))}
    </span>
  );
}

function Bar({ pct, h = 8, track = "rgba(245,247,242,0.14)", fill = C.amber }) {
  return (
    <div className="rounded-full overflow-hidden" style={{ height: h, background: track }}>
      <div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: fill, transition: "width 420ms cubic-bezier(.22,1,.36,1)" }} />
    </div>
  );
}

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setW(el.clientWidth);
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/* ---------------- hero ---------------- */

function Hero({ pass, rules, busy, onCollectAll, userId }) {
  const { t } = useI18n();
  const max = rules.ppPerLevel * rules.levelCount;
  const done = pass.points >= max;
  const into = pass.points - pass.level * rules.ppPerLevel;
  const active = pass.status === "ACTIVE";
  return (
    <div className="relative rounded-xl overflow-hidden" style={{ background: "#07090E" }}>
      {/* The banner, darkened — strongest on the left where the text sits. */}
      <div aria-hidden="true" className="absolute inset-0"
        style={{ background: `url(${bannerArt}) 62% center / cover no-repeat` }} />
      <div aria-hidden="true" className="absolute inset-0"
        style={{ background: "linear-gradient(90deg, rgba(5,7,12,0.94) 0%, rgba(5,7,12,0.84) 38%, rgba(5,7,12,0.55) 70%, rgba(5,7,12,0.45) 100%), linear-gradient(0deg, rgba(5,7,12,0.55), rgba(5,7,12,0) 45%)" }} />
      <div className="relative z-10 p-5 sm:p-6 flex gap-5 items-center">
        <div className="min-w-0 flex-1">
          <div className="uppercase tracking-[0.22em]" style={{ color: C.amber, ...DISPLAY, fontSize: 18, fontWeight: 500 }}>
            {t("sp.eyebrow", { n: pass.seasonNumber })}
          </div>
          <h2 className="uppercase" style={{ color: C.chalk, ...DISPLAY, fontSize: 46, fontWeight: 600 }}>{t("sp.title")}</h2>
          <p className="text-sm mt-1 mb-4 max-w-md" style={{ color: "rgba(245,247,242,0.72)", ...TEXT, fontWeight: 400 }}>{t("sp.subtitle")}</p>

          <div className="flex items-baseline gap-3 flex-wrap mb-2">
            <span style={{ color: C.chalk, ...DISPLAY, fontSize: 40, fontWeight: 600 }}>{t("sp.levelOf", { n: pass.level, total: rules.levelCount })}</span>
            <span className="inline-flex items-center gap-1.5" style={{ color: C.amber, ...DISPLAY, fontSize: 30, fontWeight: 500 }}>{pass.points} <PPIcon size={30} /></span>
          </div>
          <Bar pct={done ? 100 : (into / rules.ppPerLevel) * 100} h={10} />
          <div className="text-sm mt-1.5" style={{ color: "rgba(245,247,242,0.75)", ...TEXT }}>
            {done ? t("sp.maxed") : <WithPP text={t("sp.toNext", { n: rules.ppPerLevel - into })} />}
          </div>

          {active && (
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full ps-2.5 pe-3 py-1 text-sm"
              style={{ color: "rgba(245,247,242,0.92)", background: "rgba(63,165,106,0.2)", border: "1px solid rgba(63,165,106,0.5)", ...TEXT }}>
              <Clock size={13} /> <WithPP text={t("sp.today", { n: pass.today })} size={16} />
            </div>
          )}

          {userId && pass.level > 0 && (
            <div className="mt-3">
              <ShareButton type="pass" id={userId} variant="dark" label={t("share.passButton")}
                text={done ? t("share.text.passDone", { n: pass.seasonNumber }) : t("share.text.pass", { level: pass.level })} />
            </div>
          )}

          {pass.unclaimed > 0 && (
            <button onClick={onCollectAll} disabled={busy}
              className="fl-anim-pop mt-5 px-6 pt-2.5 pb-1.5 rounded-lg uppercase disabled:opacity-50"
              style={{ background: C.amber, color: C.ink, ...DISPLAY, fontSize: 24, fontWeight: 600 }}>
              {busy ? "…" : t("sp.collectAll", { n: pass.unclaimed })}
            </button>
          )}
        </div>
        <div className="hidden sm:block shrink-0">
          <SeasonPassBadge season={pass.seasonNumber} width={160} className={done ? "fl-trophy-float" : ""}
            style={{ filter: done ? "none" : "grayscale(0.85) brightness(0.7)", opacity: done ? 1 : 0.85 }} />
        </div>
      </div>
    </div>
  );
}

/* ---------------- the track ---------------- */

/** One level: a turf tile. `next` = the level the player is working toward. */
function LevelTile({ lvl, next, into, ppPerLevel, busy, onClaim }) {
  const { t } = useI18n();
  const claimable = lvl.reached && !lvl.claimed;
  const state = claimable ? "is-claimable" : lvl.claimed ? "is-claimed" : next ? "is-next" : lvl.reached ? "" : "is-locked";
  return (
    <div className={`sp-tile ${state} flex flex-col items-center text-center px-3 pt-2.5 pb-3 gap-2`} style={{ minHeight: 156 }}>
      <div className="flex items-center justify-between w-full" style={{ height: 30 }}>
        <span className="uppercase" style={{ ...DISPLAY, fontSize: 22, fontWeight: 600, color: claimable ? "#FFD27A" : C.chalk }}>
          {t("sp.level", { n: lvl.level })}
        </span>
        <span className="inline-flex items-center justify-center rounded-full" style={{ width: 24, height: 24, background: "rgba(11,20,32,0.35)" }}>
          {lvl.claimed ? <Check size={14} color="#8BE0A8" strokeWidth={3} /> : !lvl.reached ? <Lock size={12} color={C.chalk} /> : <Gift size={13} color="#FFD27A" />}
        </span>
      </div>

      <div className="flex-1 flex items-center justify-center">
        <RewardChips reward={lvl} compact />
      </div>

      {claimable ? (
        <button onClick={() => onClaim(lvl.level)} disabled={busy}
          className="w-full pt-1.5 pb-0.5 rounded-md uppercase disabled:opacity-50"
          style={{ background: C.amber, color: C.ink, ...DISPLAY, fontSize: 20, fontWeight: 600, boxShadow: "0 2px 0 #B8781C" }}>
          {busy ? "…" : t("sp.collect")}
        </button>
      ) : next ? (
        <div className="w-full">
          <div className="flex justify-between gap-1.5 mb-1" style={{ ...DISPLAY, fontSize: 17, color: C.chalk }}>
            <span className="uppercase">{t("sp.next")}</span>
            <span className="inline-flex items-center gap-1">{into}/{ppPerLevel} <PPIcon size={18} /></span>
          </div>
          <Bar pct={(into / ppPerLevel) * 100} h={6} track="rgba(11,20,32,0.35)" />
        </div>
      ) : (
        <span className="w-full pt-1 uppercase" style={{ ...DISPLAY, fontSize: 19, color: lvl.claimed ? "#8BE0A8" : "rgba(245,247,242,0.85)" }}>
          {lvl.claimed ? t("sp.collected") : t("sp.locked")}
        </span>
      )}
    </div>
  );
}

/** The line from level `from` to the next one: track, amber fill and (if the player is here) the ball. */
function Link({ dir, fill, ball }) {
  const cls = dir === "down" ? "is-v" : `is-h ${dir === "right" ? "to-right" : "to-left"}`;
  const pct = `${fill * 100}%`;
  const fillStyle = dir === "down" ? { height: pct } : { width: pct };
  const ballStyle = dir === "down" ? { top: pct } : dir === "right" ? { left: pct } : { right: pct };
  return (
    <div className={`sp-link ${cls}`} aria-hidden="true">
      <div className="sp-fill" style={fillStyle} />
      {ball && <div className="sp-ball" style={ballStyle}><img src={ballArt} alt="" draggable={false} /></div>}
    </div>
  );
}

/** The last level — the distinction plus its resources. */
function FinalTile({ lvl, season, completed, busy, onClaim }) {
  const { t } = useI18n();
  const claimable = lvl.reached && !lvl.claimed;
  return (
    <div className="rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-4"
      style={{ background: "linear-gradient(120deg, #2A2410, #0B1420)", border: `2px solid ${C.amber}`, boxShadow: claimable ? "0 0 24px rgba(242,169,59,0.5)" : "none" }}>
      <SeasonPassBadge season={season} width={130} className={completed ? "fl-trophy-float" : ""}
        style={{ filter: completed ? "none" : "grayscale(1) brightness(0.55)" }} />
      <div className="flex-1 min-w-0 text-center sm:text-left">
        <div className="uppercase" style={{ color: C.amber, ...DISPLAY, fontSize: 22, fontWeight: 500 }}>{t("sp.level", { n: lvl.level })} · {t("sp.final")}</div>
        <div className="mt-1" style={{ color: C.chalk, ...TEXT, fontSize: 18, fontWeight: 500 }}>{t("sp.finalDesc")}</div>
        <div className="mt-2 flex justify-center sm:justify-start"><RewardChips reward={lvl} size={36} fontSize={34} /></div>
      </div>
      <div className="shrink-0 w-full sm:w-auto">
        {claimable ? (
          <button onClick={() => onClaim(lvl.level)} disabled={busy}
            className="w-full sm:w-auto px-6 pt-2.5 pb-1.5 rounded-lg uppercase disabled:opacity-50"
            style={{ background: C.amber, color: C.ink, ...DISPLAY, fontSize: 24, fontWeight: 600 }}>
            {busy ? "…" : t("sp.collect")}
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 uppercase" style={{ color: lvl.claimed ? C.amber : C.mist, ...DISPLAY, fontSize: 22 }}>
            {lvl.claimed ? <><Check size={16} /> {t("sp.collected")}</> : <><Lock size={15} /> {t("sp.locked")}</>}
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Levels 1..N-1 as a snake: row 0 left→right, row 1 right→left, … Every
 * tile links to the next level — sideways inside a row, down at a row's end
 * (and from the last tile down to the final prize).
 */
function Track({ pass, rules, busy, onClaim }) {
  const [ref, w] = useWidth();
  const cols = w >= 860 ? 5 : w >= 620 ? 4 : w >= 430 ? 3 : 2;
  const gap = cols <= 2 ? 22 : 30;
  const levels = pass.levels.slice(0, -1);
  const last = pass.levels[pass.levels.length - 1];
  const pp = rules.ppPerLevel;
  const maxed = pass.points >= pp * rules.levelCount;
  const into = pass.points - pass.level * pp;

  const rows = [];
  for (let i = 0; i < levels.length; i += cols) rows.push(levels.slice(i, i + cols));

  const linkFor = (level) => clamp01((pass.points - level * pp) / pp);

  return (
    <div ref={ref} className="sp-root" style={{ "--sp-gap": `${gap}px`, "--sp-row-gap": `${gap}px`, "--sp-grass": `url(${grassArt})` }}>
      {w > 0 && rows.map((row, r) => {
        const rtl = r % 2 === 1;
        return (
          <div key={r} className="sp-row" style={{ flexDirection: rtl ? "row-reverse" : "row" }}>
            {row.map((lvl, i) => {
              const endOfRow = i === row.length - 1;
              const dir = endOfRow ? "down" : rtl ? "left" : "right";
              const fill = linkFor(lvl.level);
              const ball = !maxed && pass.level === lvl.level;
              return (
                <div key={lvl.level} className="sp-cell" style={{ width: `calc((100% - ${cols - 1} * var(--sp-gap)) / ${cols})` }}>
                  <Link dir={dir} fill={fill} ball={ball} />
                  <LevelTile lvl={lvl} next={!maxed && lvl.level === pass.level + 1} into={into} ppPerLevel={pp}
                    busy={busy === lvl.level} onClaim={onClaim} />
                </div>
              );
            })}
          </div>
        );
      })}
      {last && w > 0 && (
        <div style={{ marginTop: "var(--sp-row-gap)" }}>
          <FinalTile lvl={last} season={pass.seasonNumber} completed={!!pass.completedAt} busy={busy === last.level} onClaim={onClaim} />
        </div>
      )}
    </div>
  );
}

/* ---------------- side panels ---------------- */

function SourceRow({ k, src }) {
  const { t } = useI18n();
  const Icon = SOURCE_ICON[k] || Zap;
  return (
    <div className="sp-src">
      <span className="shrink-0 inline-flex items-center justify-center rounded-full" style={{ width: 34, height: 34, background: "rgba(242,169,59,0.16)", border: "1px solid rgba(242,169,59,0.4)" }}>
        <Icon size={17} color={C.amber} />
      </span>
      <span className="flex-1 min-w-0" style={{ ...TEXT, fontSize: 15, color: C.chalk }}>{t(`sp.src.${k}`)}</span>
      <span className="shrink-0 inline-flex items-center gap-1 rounded-full ps-2.5 pe-1 py-0.5" style={{ background: "rgba(11,20,32,0.55)", border: "1px solid rgba(242,169,59,0.5)", color: C.amber, ...DISPLAY, fontSize: 22, fontWeight: 600 }}>
        <span style={{ transform: "translateY(1px)" }}>+{src.points}</span> <PPIcon size={24} />
      </span>
    </div>
  );
}

/** "How to earn points" — a tactics board: daily sources and the weekly one. No cap. */
function HowToEarn({ pass, rules }) {
  const { t } = useI18n();
  const active = pass.status === "ACTIVE";
  return (
    <div className="sp-board p-5">
      <div className="flex items-end justify-between gap-3 mb-1">
        <h3 className="uppercase" style={{ ...DISPLAY, fontSize: 32, fontWeight: 600, color: C.chalk }}>{t("sp.howTitle")}</h3>
        <PPIcon size={40} className="mb-0.5" />
      </div>

      <div className="flex items-center justify-between mt-3 mb-2">
        <span className="uppercase tracking-widest" style={{ ...DISPLAY, fontSize: 18, color: "rgba(245,247,242,0.7)" }}>{t("sp.dailyGroup")}</span>
        {active && (
          <span className="uppercase" style={{ ...DISPLAY, fontSize: 18, color: "#8BE0A8" }}><WithPP text={t("sp.todayShort", { n: pass.today })} size={16} /></span>
        )}
      </div>
      <div className="flex flex-col gap-2">
        {DAILY_SOURCES.filter(k => rules.sources[k]).map(k => <SourceRow key={k} k={k} src={rules.sources[k]} />)}
      </div>

      {rules.sources.MISSION_WEEKLY && (
        <>
          <div className="mt-5 mb-2">
            <span className="uppercase tracking-widest" style={{ ...DISPLAY, fontSize: 18, color: "rgba(245,247,242,0.7)" }}>{t("sp.weeklyGroup")}</span>
          </div>
          <SourceRow k="MISSION_WEEKLY" src={rules.sources.MISSION_WEEKLY} />
        </>
      )}
    </div>
  );
}

/** Latest grants. Long labels are cut to one line; hover (or tap) shows them whole. */
function Recent({ recent }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(null);
  return (
    <div className="rounded-xl bg-white p-5" style={{ border: `1px solid ${C.line}` }}>
      <h3 className="uppercase flex items-center gap-2 mb-3" style={{ ...DISPLAY, fontSize: 30, fontWeight: 600, color: C.ink }}>
        <History size={20} color={C.turf} /> {t("sp.recent")}
      </h3>
      {!recent.length ? (
        <span style={{ ...TEXT, fontSize: 15, color: C.slate }}>{t("sp.recentEmpty")}</span>
      ) : (
        <div className="flex flex-col">
          {recent.map((r, i) => {
            const Icon = SOURCE_ICON[r.source] || Zap;
            const label = t(`sp.src.${r.source}`);
            return (
              <div key={i} className="flex items-start gap-2.5 py-2" style={{ borderTop: i ? `1px solid ${C.line}` : "none" }}>
                <Icon size={16} color={C.turf} className="shrink-0 mt-0.5" />
                <span
                  title={label}
                  onClick={() => setOpen(open === i ? null : i)}
                  className={`flex-1 min-w-0 cursor-default ${open === i ? "whitespace-normal break-words" : "truncate hover:whitespace-normal hover:break-words"}`}
                  style={{ ...TEXT, fontSize: 15, color: C.ink }}
                >
                  {label}
                </span>
                <span className="shrink-0 text-[11px] pt-0.5" style={{ color: C.slate, ...TEXT }}>{fmtDateShort(r.createdAt)}</span>
                <span className="shrink-0 inline-flex items-center gap-1" style={{ ...DISPLAY, fontSize: 22, fontWeight: 600, color: C.turf }}>+{r.points} <PPIcon size={20} /></span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ---------------- collect modal ---------------- */

/** Modal after a collect: what was paid, and the distinction when the pass is complete. */
export function ClaimModal({ result, onClose, onOpenProfile, userId }) {
  const { t } = useI18n();
  const final = result.final;
  return (
    <ModalShell onClose={onClose} align="center">
      <div className="w-full max-w-sm rounded-2xl overflow-hidden fl-anim-pop text-center" style={{ background: C.ink }} onClick={e => e.stopPropagation()}>
        <div className="pt-6 px-6">
          {final ? (
            <SeasonPassBadge season={result.seasonNumber} width={180} className="fl-trophy-float" />
          ) : (
            <img src={ballArt} alt="" className="mx-auto" style={{ width: 56, height: 56 }} />
          )}
          <div className="uppercase tracking-[0.2em] mt-3" style={{ color: C.amber, ...DISPLAY, fontSize: 26, fontWeight: 600 }}>
            {final ? t("sp.completedTitle") : t("sp.rewardTitle")}
          </div>
          {final && <p className="mt-2" style={{ color: C.chalk, ...TEXT, fontSize: 15 }}>{t("sp.completedBody", { n: result.seasonNumber })}</p>}
          <div className="my-5 flex justify-center"><RewardChips reward={result.reward} size={40} fontSize={38} gap="gap-4" /></div>
        </div>
        <div className="px-6 pb-6 flex flex-col gap-2">
          {final && userId && (
            <div className="flex justify-center mb-1">
              <ShareButton type="pass" id={userId} variant="dark" label={t("share.passButton")}
                text={t("share.text.passDone", { n: result.seasonNumber })} />
            </div>
          )}
          {final && onOpenProfile && (
            <button onClick={onOpenProfile} className="w-full pt-2.5 pb-1.5 rounded-lg uppercase" style={{ background: "transparent", color: C.amber, border: `1px solid ${C.amber}`, ...DISPLAY, fontSize: 22 }}>
              {t("sp.seeCabinet")}
            </button>
          )}
          <button onClick={onClose} className="w-full pt-2.5 pb-1.5 rounded-lg uppercase" style={{ background: C.amber, color: C.ink, ...DISPLAY, fontSize: 22, fontWeight: 600 }}>{t("sp.continue")}</button>
        </div>
      </div>
    </ModalShell>
  );
}

/* ---------------- page ---------------- */

export default function SeasonPassPage({ userId, onUserChanged, onOpenProfile }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(null); // level number | "all"
  const [result, setResult] = useState(null);

  const load = useCallback(() => {
    return api.getSeasonPass().then(setData).catch(e => setError(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  const claim = async (which) => {
    const pass = data?.pass;
    if (!pass) return;
    setBusy(which); setError("");
    try {
      const out = await api.claimSeasonPass(pass.id, which === "all" ? "all" : [which]);
      playSound("perfect");
      setResult({ reward: out.reward, final: out.levels.includes(data.rules.levelCount), seasonNumber: pass.seasonNumber });
      await load();
      onUserChanged?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };

  if (!data && !error) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton h={220} rounded={12} />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
          {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} h={150} rounded={14} />)}
        </div>
      </div>
    );
  }

  const pass = data?.pass;
  // No pass launched yet (it starts with a new season): nothing to show, so a
  // direct link to /season-pass goes home instead of revealing the feature.
  if (!pass && !error) return <Navigate to="/" replace />;
  if (!pass) {
    return (
      <div className="rounded-xl bg-white p-6" style={{ border: `1px solid ${C.line}` }}>
        <h2 className="uppercase mb-3" style={{ ...DISPLAY, fontSize: 36, fontWeight: 600, color: C.ink }}>{t("sp.title")}</h2>
        {error ? <ErrorNote>{error}</ErrorNote> : <p style={{ ...TEXT, fontSize: 15, color: C.slate }}>{t("sp.none")}</p>}
      </div>
    );
  }

  const rules = data.rules;

  return (
    <div className="flex flex-col gap-5">
      <Hero pass={pass} rules={rules} busy={busy === "all"} onCollectAll={() => claim("all")} userId={userId} />

      {pass.status !== "ACTIVE" && (
        <div className="rounded-xl px-4 py-3" style={{ background: "#FFF6E6", border: `1px solid ${C.amber}`, color: C.ink, ...TEXT, fontSize: 15 }}>
          {t("sp.closed", { n: pass.seasonNumber })}
        </div>
      )}
      {error && <ErrorNote>{error}</ErrorNote>}

      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 min-w-0">
          <Track pass={pass} rules={rules} busy={busy} onClaim={claim} />
        </div>
        <div className="flex flex-col gap-5">
          <HowToEarn pass={pass} rules={rules} />
          <Recent recent={pass.recent || []} />
        </div>
      </div>

      {result && (
        <ClaimModal result={result} userId={userId} onClose={() => setResult(null)}
          onOpenProfile={onOpenProfile ? () => { setResult(null); onOpenProfile(); } : null} />
      )}
    </div>
  );
}
