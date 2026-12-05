import React, { useState, useEffect, useMemo, useRef } from "react";
import gsap from "gsap";
import { Play, Pause, RotateCcw, Volume2, VolumeX, Star } from "lucide-react";
import {
  C, font, mono, Badge, GridCells, HOME_BLUE, AWAY_RED, COVERS, fmtCompact, PositionBadge,
} from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import { useReducedMotion } from "../../lib/motion";
import { matchCommentary } from "../../lib/matchCommentary";
import { computeRatings, fieldedPlayers, ratingColor, applyStoredRatings } from "../../lib/matchRatings";
import { playSound, startAmbience, stopAmbience, useSoundMuted } from "../../lib/sound";
import PitchReplay, { EVENT_EMOJI } from "./matchday/PitchReplay.jsx";
import PenaltyShootout, { kicksFromScore } from "./matchday/PenaltyShootout.jsx";

const LIVE_WINDOW_MS = 3 * 60 * 1000; // confirmed with the user: ~2-3 minutes
const MINUTE_SECONDS = 1; // 1 simulated minute ≈ 1 real second
const HALFTIME_PAUSE_MS = 2000;
const CELEBRATION_MS = 2500;

const KICK_INTERVAL_MS = 1500; // one shootout kick revealed every 1.5s
const RATINGS_SHOWN = 11;

const EVENT_WEIGHT = { GOAL: 5, CHANCE: 3, SHOT: 1.5, CORNER: 1, PENALTY_MISS: 2 };
// Crowd / referee reaction as the replay clock passes each event type.
const EVENT_SOUND = { GOAL: "goal", SHOT: "ooh", CHANCE: "ooh", PENALTY_MISS: "ooh", CARD: "card", RED_CARD: "card" };

function EventBadge({ type, color }) {
  return (
    <span
      aria-hidden="true"
      className="shrink-0 inline-flex items-center justify-center rounded-full mt-0.5"
      style={{ width: 22, height: 22, fontSize: 12, lineHeight: 1, background: `${color}26`, border: `1px solid ${color}55` }}
    >
      {EVENT_EMOJI[type] || "⚽"}
    </span>
  );
}

/** Stable-per-match "stoppage time" (1-4 extra minutes at the end) so it
 *  doesn't reshuffle every re-render/scrub — derived from the match id. */
function stoppageFor(matchId) {
  let h = 0;
  for (let i = 0; i < matchId.length; i++) h = (h * 31 + matchId.charCodeAt(i)) >>> 0;
  return 1 + (h % 4);
}

function clockLabel(minute) {
  if (minute <= 90) return `${Math.floor(minute)}'`;
  return `90+${Math.max(1, Math.floor(minute - 90))}'`;
}

/** One burst of small particles flying outward from a point — used on goals. */
function ParticleBurst({ color, count = 14 }) {
  const particles = useMemo(() => Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    const dist = 60 + Math.random() * 60;
    return { tx: Math.cos(angle) * dist, ty: Math.sin(angle) * dist, delay: Math.random() * 0.15 };
  }), [count]);
  return (
    <div className="absolute inset-0 pointer-events-none flex items-center justify-center" aria-hidden="true">
      {particles.map((p, i) => (
        <span
          key={i}
          className="fl-anim-burst absolute w-2 h-2 rounded-full"
          style={{ background: color, "--tx": `${p.tx}px`, "--ty": `${p.ty}px`, animationDelay: `${p.delay}s` }}
        />
      ))}
    </div>
  );
}

/** Minimal football glyph — matches the ball icon used by ui.jsx's Loader,
 *  duplicated locally (small, self-contained) to avoid coupling this
 *  animation's markup to that component. */
function FootballGlyph({ size = 26 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" style={{ filter: "drop-shadow(0 3px 5px rgba(0,0,0,0.45))" }}>
      <circle cx="16" cy="16" r="15" fill="#F5F7F2" stroke="#0B1420" strokeWidth="1.5" />
      <path d="M16 7l5 3.6-1.9 5.9h-6.2L11 10.6 16 7zm0 4.2l-2.4 1.8.9 2.9h3l.9-2.9L16 11.2z" fill="#0B1420" />
    </svg>
  );
}

/** A goal frame + net mesh, with the ball flying in and the net rippling on
 *  impact — GSAP timeline, since this is the one animation on this screen
 *  that genuinely needs a sequenced tween rather than a CSS keyframe. */
function GoalNetHit({ replayKey }) {
  const netRef = useRef(null);
  const ballRef = useRef(null);

  useEffect(() => {
    if (!netRef.current || !ballRef.current) return;
    const tl = gsap.timeline();
    tl.set(ballRef.current, { x: 0, y: -74, opacity: 0, scale: 0.6, rotate: 0 })
      .to(ballRef.current, { opacity: 1, y: 6, scale: 1, rotate: 300, duration: 0.38, ease: "power2.in" })
      .to(netRef.current, { scaleY: 1.14, scaleX: 0.9, duration: 0.11, ease: "power1.out", transformOrigin: "50% 100%" }, "-=0.03")
      .to(netRef.current, { scaleY: 1, scaleX: 1, duration: 0.55, ease: "elastic.out(1, 0.35)" })
      .to(ballRef.current, { opacity: 0, duration: 0.3 }, "-=0.35");
    return () => tl.kill();
  }, [replayKey]);

  return (
    <div className="relative" style={{ width: 148, height: 108 }} aria-hidden="true">
      <div
        ref={netRef}
        className="absolute inset-x-2 bottom-0"
        style={{
          height: 88,
          borderLeft: "3px solid rgba(255,255,255,0.9)",
          borderRight: "3px solid rgba(255,255,255,0.9)",
          borderTop: "3px solid rgba(255,255,255,0.9)",
          backgroundImage:
            "repeating-linear-gradient(45deg, rgba(255,255,255,0.45) 0 1px, transparent 1px 9px)," +
            "repeating-linear-gradient(-45deg, rgba(255,255,255,0.45) 0 1px, transparent 1px 9px)",
        }}
      />
      <div ref={ballRef} className="absolute left-1/2" style={{ top: 30, marginLeft: -13 }}>
        <FootballGlyph size={26} />
      </div>
    </div>
  );
}

function GoalOverlay({ event, homeTeam, awayTeam, isHome }) {
  const { t } = useI18n();
  const team = isHome ? homeTeam : awayTeam;
  const color = isHome ? HOME_BLUE : AWAY_RED;
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center pointer-events-none">
      {/* Solid backdrop for the full celebration — without it, the ticker
          text behind shows through once the transient color flash below
          fades out after ~0.9s, well before the celebration itself ends. */}
      <div className="absolute inset-0" style={{ background: "rgba(11,20,32,0.72)" }} />
      <div className="fl-anim-goal-flash absolute inset-0" style={{ background: `radial-gradient(circle, ${color}55, transparent 70%)` }} />
      <GoalNetHit replayKey={event.id} />
      <div className="relative flex flex-col items-center gap-1.5 -mt-1">
        <ParticleBurst color={color} />
        <div className="fl-anim-crest-slam relative"><Badge team={team} size={56} /></div>
        <div className="fl-anim-pop px-4 py-1 rounded-full text-lg font-bold uppercase tracking-widest" style={{ background: color, color: "#fff", ...font }}>
          {t("md.evt.GOAL")}
        </div>
        {event.scorer && (
          <div className="fl-anim-pop text-sm font-bold text-center px-4" style={{ color: C.chalk, ...font, textShadow: "0 2px 8px rgba(0,0,0,0.6)" }}>
            {event.scorer.firstName} {event.scorer.lastName}
          </div>
        )}
      </div>
    </div>
  );
}

function CenterBanner({ children }) {
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none">
      <div className="fl-anim-pop px-6 py-2.5 rounded-full text-sm font-bold uppercase tracking-[0.25em]" style={{ background: "rgba(11,20,32,0.85)", color: C.chalk, border: "1px solid rgba(255,255,255,0.2)", ...font }}>
        {children}
      </div>
    </div>
  );
}

// Compact home/away comparison bar for the live header — same data as
// Stadium's VersusPanel (influence, total level), restyled for the dark
// header so it isn't duplicated further down the page once a match is played.
function StatCompareRow({ label, home, away }) {
  const total = (home + away) || 1;
  const homePct = Math.max(4, Math.min(96, (home / total) * 100));
  return (
    <div>
      <div className="flex items-end justify-between mb-1">
        <span className="text-sm font-bold tabular-nums" style={{ ...mono, color: HOME_BLUE }}>{fmtCompact(home)}</span>
        <span className="text-[9px] uppercase tracking-[0.22em]" style={{ color: "rgba(245,247,242,0.45)", ...font }}>{label}</span>
        <span className="text-sm font-bold tabular-nums" style={{ ...mono, color: AWAY_RED }}>{fmtCompact(away)}</span>
      </div>
      <div className="relative h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.12)" }}>
        <div className="absolute inset-y-0 left-0" style={{ width: `${homePct}%`, background: HOME_BLUE }} />
        <div className="absolute inset-y-0 right-0" style={{ width: `${100 - homePct}%`, background: AWAY_RED }} />
      </div>
    </div>
  );
}

function MomentumBar({ pct }) {
  const { t } = useI18n();
  return (
    <div>
      <div className="text-[10px] uppercase tracking-widest mb-1 text-center" style={{ color: "rgba(245,247,242,0.55)", ...font }}>{t("md.momentum")}</div>
      <div className="relative h-2 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.12)" }}>
        <div className="absolute inset-y-0 left-0" style={{ width: `${pct}%`, background: HOME_BLUE, transition: "width 600ms ease-out" }} />
        <div className="absolute inset-y-0 right-0" style={{ width: `${100 - pct}%`, background: AWAY_RED, transition: "width 600ms ease-out" }} />
      </div>
    </div>
  );
}

function TifoPanel({ label, choreographies, tifoRef }) {
  const { t } = useI18n();
  if (!choreographies.length) return null;
  return (
    <div className="flex-1 min-w-0">
      <div className="text-[10px] uppercase tracking-widest mb-1.5" style={{ color: "rgba(245,247,242,0.55)", ...font }}>
        {label} <span style={{ color: "rgba(245,247,242,0.35)" }}>· {choreographies.length}</span>
      </div>
      <div ref={tifoRef} className="flex flex-col gap-1.5">
        {choreographies.map(c => {
          const grid = JSON.parse(c.cellsJson);
          return (
            <div key={c.id} style={{ containerType: "inline-size" }}>
              <GridCells grid={grid} fluid cellClassName="md-tifo-cell" />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TabBar({ active, onChange, tifoCount }) {
  const { t } = useI18n();
  const tabs = [
    { key: "events", label: t("md.tabEvents") },
    { key: "tifo", label: `${t("md.tabTifo")} · ${tifoCount}` },
  ];
  return (
    <div className="flex gap-1 p-0.5 rounded-lg" style={{ background: "rgba(255,255,255,0.08)" }}>
      {tabs.map(tab => (
        <button
          key={tab.key}
          onClick={() => onChange(tab.key)}
          className="flex-1 px-3 py-1.5 rounded-md text-[11px] font-bold uppercase tracking-wider transition-colors"
          style={{
            ...font,
            background: active === tab.key ? "rgba(255,255,255,0.16)" : "transparent",
            color: active === tab.key ? C.chalk : "rgba(245,247,242,0.55)",
          }}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

function EventTicker({ items, homeTeamId }) {
  const { t, lang } = useI18n();
  return (
    <div className="flex flex-col-reverse gap-2.5">
      {items.map(e => {
        const isHome = e.teamId === homeTeamId;
        const teamColor = isHome ? HOME_BLUE : AWAY_RED;
        const name = e.scorer ? `${e.scorer.firstName} ${e.scorer.lastName}` : null;
        const line = matchCommentary(e, lang);
        return (
          <div key={e.id ?? `${e.type}-${e.minute}-${e.teamId}`} className="fl-anim-pop flex items-start gap-2 text-xs leading-snug" style={{ color: C.chalk, ...font }}>
            <span className="w-8 shrink-0 text-right pt-0.5" style={mono}>{clockLabel(e.minute)}</span>
            <EventBadge type={e.type} color={teamColor} />
            {line ? (
              <span>{line}</span>
            ) : (
              <span>
                {t(e.type === "GOAL" && e.detail === "PENALTY" ? "md.evt.PENALTY_GOAL" : `md.evt.${e.type}`)}{name ? ` — ${name}` : ""}
                {e.assistBy && <span style={{ color: "rgba(245,247,242,0.6)" }}> ({t("md.assistShort", { name: `${e.assistBy.firstName} ${e.assistBy.lastName}` })})</span>}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Man of the match — the card flips in and its rating counts up from 0. */
function MotmCard({ entry, team, color, reducedMotion }) {
  const { t } = useI18n();
  const cardRef = useRef(null);
  const numRef = useRef(null);

  useEffect(() => {
    if (!cardRef.current || !numRef.current) return;
    if (reducedMotion) { numRef.current.textContent = entry.rating.toFixed(1); return; }
    const counter = { v: 0 };
    const tl = gsap.timeline();
    tl.fromTo(cardRef.current,
      { rotateY: -88, opacity: 0, scale: 0.9 },
      { rotateY: 0, opacity: 1, scale: 1, duration: 0.7, ease: "back.out(1.5)" })
      .to(counter, {
        v: entry.rating, duration: 0.9, ease: "power2.out",
        onUpdate: () => { if (numRef.current) numRef.current.textContent = counter.v.toFixed(1); },
      }, 0.25);
    return () => tl.kill();
  }, [entry.player.id, entry.rating, reducedMotion]);

  const line = [
    entry.goals ? `⚽ ${entry.goals}` : null,
    entry.assists ? `🅰️ ${entry.assists}` : null,
  ].filter(Boolean).join("   ");

  return (
    <div style={{ perspective: 700 }}>
      <div
        ref={cardRef}
        className="fl-anim-shimmer relative flex items-center gap-3 rounded-xl p-3"
        style={{ background: `linear-gradient(120deg, ${C.amber}, #F7D08A 55%, ${C.amber})`, boxShadow: "0 8px 22px rgba(242,169,59,0.3)" }}
      >
        <div className="flex flex-col items-center justify-center rounded-lg shrink-0" style={{ width: 58, height: 58, background: C.ink }}>
          <span ref={numRef} className="text-xl font-bold tabular-nums" style={{ color: C.amber, ...mono }}>{entry.rating.toFixed(1)}</span>
          <Star size={11} color={C.amber} fill={C.amber} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-bold uppercase tracking-widest" style={{ color: "rgba(11,20,32,0.65)", ...font }}>{t("md.mvp")}</div>
          <div className="text-base font-bold truncate" style={{ color: C.ink, ...font }}>{entry.player.firstName} {entry.player.lastName}</div>
          <div className="flex items-center gap-2 mt-0.5">
            <span className="w-2.5 h-2.5 rounded-full" style={{ background: color, border: "1px solid rgba(11,20,32,0.4)" }} />
            <span className="text-[11px] font-bold truncate" style={{ color: "rgba(11,20,32,0.75)", ...font }}>{team?.name}</span>
            {line && <span className="text-[11px] font-bold" style={{ color: C.ink, ...mono }}>{line}</span>}
          </div>
        </div>
        <Badge team={team} size={36} />
      </div>
    </div>
  );
}

function RatingsColumn({ team, color, entries, motmId }) {
  return (
    <div className="flex-1 min-w-0">
      <div className="flex items-center gap-1.5 mb-1.5">
        <span className="w-2 h-2 rounded-full" style={{ background: color }} />
        <span className="text-[10px] font-bold uppercase tracking-widest truncate" style={{ color: "rgba(245,247,242,0.7)", ...font }}>{team?.name}</span>
      </div>
      <div className="flex flex-col gap-1">
        {entries.map((e, i) => (
          <div key={e.player.id} className="fl-anim-pop flex items-center gap-1.5 text-xs" style={{ animationDelay: `${0.5 + i * 0.04}s`, color: C.chalk, ...font }}>
            <span className="shrink-0 text-center rounded-sm font-bold tabular-nums" style={{ width: 30, padding: "1px 0", background: ratingColor(e.rating), color: "#fff", ...mono }}>
              {e.rating.toFixed(1)}
            </span>
            <PositionBadge pos={e.player.position} size="xs" />
            <span className="truncate" style={{ fontWeight: e.player.id === motmId ? 700 : 400 }}>{e.player.lastName || e.player.firstName}</span>
            {e.player.id === motmId && <Star size={10} color={C.amber} fill={C.amber} className="shrink-0" />}
            {(e.goals > 0 || e.assists > 0) && (
              <span className="shrink-0 ml-auto" style={{ color: "rgba(245,247,242,0.65)", fontSize: 10 }}>
                {e.goals > 0 && `⚽${e.goals > 1 ? e.goals : ""}`}{e.assists > 0 && ` 🅰️${e.assists > 1 ? e.assists : ""}`}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function FullTimeCard({ match, homeTeam, awayTeam, goalEvents, ratings, reducedMotion }) {
  const { t } = useI18n();
  const motm = ratings.motm;
  const motmIsHome = motm ? motm.teamId === match.homeTeamId : false;
  return (
    <div className="fl-anim-pop rounded-xl p-4" style={{ background: "rgba(11,20,32,0.7)", border: "1px solid rgba(255,255,255,0.12)" }}>
      <div className="text-center text-xs font-bold uppercase tracking-widest mb-3" style={{ color: C.amber, ...font }}>{t("md.fulltime")}</div>
      <div className="flex flex-col gap-1.5 mb-3">
        <div className="text-[10px] uppercase tracking-widest" style={{ color: "rgba(245,247,242,0.55)", ...font }}>{t("md.scorers")}</div>
        {goalEvents.length === 0 && <span className="text-xs" style={{ color: "rgba(245,247,242,0.6)", ...font }}>{t("md.noScorers")}</span>}
        {goalEvents.map(e => (
          <div key={e.id} className="flex items-center gap-2 text-xs" style={{ color: C.chalk, ...font }}>
            <span className="w-8 shrink-0" style={mono}>{e.minute}'</span>
            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: e.teamId === match.homeTeamId ? HOME_BLUE : AWAY_RED }} />
            <span>{e.scorer ? `${e.scorer.firstName} ${e.scorer.lastName}` : e.detail === "CROWD" ? "?" : t("bot.badge")}{e.detail === "PENALTY" ? " (pen.)" : ""}</span>
            {e.assistBy && <span style={{ color: "rgba(245,247,242,0.55)" }}>({t("md.assistShort", { name: `${e.assistBy.firstName} ${e.assistBy.lastName}` })})</span>}
          </div>
        ))}
      </div>
      {motm && (
        <div className="flex flex-col gap-3 pt-3" style={{ borderTop: "1px solid rgba(255,255,255,0.12)" }}>
          <MotmCard entry={motm} team={motmIsHome ? homeTeam : awayTeam} color={motmIsHome ? HOME_BLUE : AWAY_RED} reducedMotion={reducedMotion} />
          <div className="text-[10px] uppercase tracking-widest" style={{ color: "rgba(245,247,242,0.55)", ...font }}>{t("md.ratings")}</div>
          <div className="flex gap-4">
            <RatingsColumn team={homeTeam} color={HOME_BLUE} entries={ratings.home.slice(0, RATINGS_SHOWN)} motmId={motm.player.id} />
            <RatingsColumn team={awayTeam} color={AWAY_RED} entries={ratings.away.slice(0, RATINGS_SHOWN)} motmId={motm.player.id} />
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Match Day Live — replays an already-resolved match (see matchService.js:
 * matches simulate instantly at kickoff, not gradually) as a scripted ~90
 * second timeline: kickoff tifo, ticking clock, momentum, goal celebrations,
 * halftime pause, full-time card. Autoplays as "LIVE" within a few minutes
 * of `match.simulatedAt`; otherwise starts at the final state with a
 * "watch replay" button.
 */
export default function MatchDayLive({ match, homeTeam, awayTeam }) {
  const { t } = useI18n();
  const reducedMotion = useReducedMotion();

  const stoppage = useMemo(() => stoppageFor(match.id), [match.id]);
  const totalMinutes = 90 + stoppage;

  const timeline = useMemo(
    () => [...(match.events || [])].sort((a, b) => a.minute - b.minute),
    [match.events]
  );
  const goalEvents = useMemo(() => timeline.filter(e => e.type === "GOAL"), [timeline]);

  const isLive = useMemo(() => {
    // Broadcast live already (status LIVE → PLAYED): fans just watched it
    // unfold, so don't auto-play the replay again — show the final state.
    if (!match.simulatedAt || match.liveStartedAt) return false;
    return Date.now() - new Date(match.simulatedAt).getTime() < LIVE_WINDOW_MS;
  }, [match.simulatedAt, match.liveStartedAt]);

  // Knockout tie settled on penalties → the stored kick order (or, for
  // shootouts played before it was stored, one rebuilt from the score).
  const kicks = useMemo(() => {
    if (!match.penaltyScore) return [];
    return match.penaltyKicks?.length ? match.penaltyKicks : kicksFromScore(match.penaltyScore, match.id);
  }, [match.penaltyKicks, match.penaltyScore, match.id]);
  const hasKicks = kicks.length > 0;

  const ratings = useMemo(() => applyStoredRatings(computeRatings({
    match,
    homePlayers: fieldedPlayers(match.homeLineup, match.homeSquad),
    awayPlayers: fieldedPlayers(match.awayLineup, match.awaySquad),
  }), match.playerRatings), [match]);

  const [muted, toggleMuted] = useSoundMuted();

  const startsPlaying = isLive && !reducedMotion;
  const [virtualMinute, setVirtualMinute] = useState(startsPlaying ? 0 : totalMinutes);
  const [playing, setPlaying] = useState(startsPlaying);
  const [shootoutStep, setShootoutStep] = useState(startsPlaying ? 0 : kicks.length);
  const [halftimeBanner, setHalftimeBanner] = useState(false);
  const [celebration, setCelebration] = useState(null);
  const [playKey, setPlayKey] = useState(0);
  const [activeTab, setActiveTab] = useState("events");

  const rafRef = useRef(null);
  const lastTsRef = useRef(null);
  const pauseUntilRef = useRef(0);
  const halftimeShownRef = useRef(!startsPlaying);
  const prevMinuteRef = useRef(virtualMinute);

  const kickoffKeyRef = useRef(-1);
  const everPlayedRef = useRef(false);

  const clockDone = virtualMinute >= totalMinutes;
  const finished = clockDone && shootoutStep >= kicks.length;

  // Playback clock — 1 simulated minute per real second, with a pause at 45'.
  // Once the 90 are up, a shootout (if any) takes over — see the effect below.
  useEffect(() => {
    if (!playing || clockDone) return;
    const tick = (ts) => {
      if (lastTsRef.current == null) lastTsRef.current = ts;
      const dtSeconds = (ts - lastTsRef.current) / 1000;
      lastTsRef.current = ts;

      if (performance.now() < pauseUntilRef.current) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      setVirtualMinute((m) => {
        const next = m + dtSeconds / MINUTE_SECONDS;
        if (!halftimeShownRef.current && m < 45 && next >= 45) {
          halftimeShownRef.current = true;
          pauseUntilRef.current = performance.now() + HALFTIME_PAUSE_MS;
          setHalftimeBanner(true);
          setTimeout(() => setHalftimeBanner(false), HALFTIME_PAUSE_MS);
          return 45;
        }
        if (next >= totalMinutes) {
          if (!hasKicks) setPlaying(false);
          return totalMinutes;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      lastTsRef.current = null;
    };
  }, [playing, clockDone, totalMinutes, hasKicks]);

  // Penalty shootout — after the final whistle, one kick is revealed every
  // KICK_INTERVAL_MS (pausing with the play button, like the clock).
  useEffect(() => {
    if (!playing || !hasKicks || !clockDone) return;
    if (shootoutStep >= kicks.length) { setPlaying(false); return; }
    const tm = setTimeout(() => setShootoutStep(s => s + 1), shootoutStep === 0 ? KICK_INTERVAL_MS + 500 : KICK_INTERVAL_MS);
    return () => clearTimeout(tm);
  }, [playing, hasKicks, clockDone, shootoutStep, kicks.length]);

  // Goal celebration — detects the clock crossing a goal's minute going
  // forward (not on backward scrubs). Split from the auto-hide timer below:
  // `virtualMinute` changes every animation frame, so a timeout scheduled
  // in *this* effect would get cancelled by its own cleanup on the very
  // next frame, before it ever had a chance to fire.
  // The same crossing drives the crowd — but only while actually playing,
  // so dragging the scrubber across ten events stays silent.
  useEffect(() => {
    const prev = prevMinuteRef.current;
    prevMinuteRef.current = virtualMinute;
    if (virtualMinute <= prev) return;
    const justScored = goalEvents.find(e => e.minute > prev && e.minute <= virtualMinute);
    if (justScored) setCelebration(justScored);
    if (playing) {
      const crossed = timeline.filter(e => e.minute > prev && e.minute <= virtualMinute);
      const loudest = crossed.find(e => e.type === "GOAL") || crossed.find(e => EVENT_SOUND[e.type]);
      if (loudest) playSound(EVENT_SOUND[loudest.type]);
    }
  }, [virtualMinute, goalEvents, timeline, playing]);

  /* --- sound: stadium murmur while the replay runs, whistles at the
     kickoff / half-time / full-time marks, and each shootout kick --- */
  useEffect(() => {
    if (!playing) return;
    everPlayedRef.current = true;
    startAmbience();
    return stopAmbience;
  }, [playing, muted]);

  useEffect(() => {
    if (!playing || kickoffKeyRef.current === playKey || prevMinuteRef.current > 0.5) return;
    kickoffKeyRef.current = playKey;
    playSound("kickoff");
  }, [playing, playKey]);

  useEffect(() => { if (halftimeBanner) playSound("halftime"); }, [halftimeBanner]);

  useEffect(() => { if (clockDone && everPlayedRef.current) playSound("fulltime"); }, [clockDone]);

  useEffect(() => {
    if (!playing || shootoutStep === 0) return;
    const kick = kicks[shootoutStep - 1];
    if (!kick) return;
    playSound("kick");
    playSound(shootoutStep >= kicks.length ? "goal" : kick.scored ? "cheer" : "ooh");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shootoutStep]);

  // Auto-hides the celebration a fixed time after it's set — only re-runs
  // when `celebration` itself changes (once per goal), so the timer isn't
  // fighting the clock's per-frame re-renders.
  useEffect(() => {
    if (!celebration) return;
    const tm = setTimeout(() => setCelebration(null), CELEBRATION_MS);
    return () => clearTimeout(tm);
  }, [celebration]);

  const homeChoreo = useMemo(
    () => (match.choreographies || []).filter(c => c.teamId === match.homeTeamId).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
    [match.choreographies, match.homeTeamId]
  );
  const awayChoreo = useMemo(
    () => (match.choreographies || []).filter(c => c.teamId === match.awayTeamId).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
    [match.choreographies, match.awayTeamId]
  );
  const homeTifoRef = useRef(null);
  const awayTifoRef = useRef(null);
  const tifoCount = homeChoreo.length + awayChoreo.length;

  // Tifo reveal — plays once per `playKey` (initial live mount, or clicking
  // "watch replay"), staggered so it reads like a real tifo unfurling upward.
  useEffect(() => {
    if (reducedMotion || !startsPlaying) return;
    const containers = [homeTifoRef.current, awayTifoRef.current].filter(Boolean);
    if (!containers.length) return;
    const ctx = gsap.context(() => {
      containers.forEach((el) => {
        const cells = el.querySelectorAll(".md-tifo-cell");
        if (!cells.length) return;
        gsap.fromTo(cells,
          { y: 30, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.5, ease: "power2.out", stagger: { each: 0.01, from: "end" } }
        );
      });
    });
    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playKey, reducedMotion]);

  const elapsed = useMemo(() => timeline.filter(e => e.minute <= virtualMinute), [timeline, virtualMinute]);
  const homeScore = elapsed.filter(e => e.type === "GOAL" && e.teamId === match.homeTeamId).length;
  const awayScore = elapsed.filter(e => e.type === "GOAL" && e.teamId === match.awayTeamId).length;

  const momentumPct = useMemo(() => {
    const from = Math.max(0, virtualMinute - 15);
    let home = 0, away = 0;
    for (const e of timeline) {
      if (e.minute > virtualMinute || e.minute < from) continue;
      const w = EVENT_WEIGHT[e.type];
      if (!w) continue;
      if (e.teamId === match.homeTeamId) home += w;
      else if (e.teamId === match.awayTeamId) away += w;
    }
    const total = home + away;
    if (total <= 0) return 50;
    return Math.max(8, Math.min(92, (home / total) * 100));
  }, [virtualMinute, timeline, match.homeTeamId, match.awayTeamId]);

  // Running shootout tally — only the kicks revealed so far.
  const pensHome = kicks.slice(0, shootoutStep).filter(k => k.side === "HOME" && k.scored).length;
  const pensAway = kicks.slice(0, shootoutStep).filter(k => k.side === "AWAY" && k.scored).length;

  const togglePlay = () => {
    if (finished) {
      halftimeShownRef.current = false;
      prevMinuteRef.current = 0;
      setVirtualMinute(0);
      setShootoutStep(0);
      setPlaying(true);
      setPlayKey(k => k + 1);
      return;
    }
    setPlaying(p => !p);
  };

  const onScrub = (e) => {
    setPlaying(false);
    const v = Number(e.target.value);
    if (v < prevMinuteRef.current) halftimeShownRef.current = v >= 45; // scrubbed backward past halftime
    setVirtualMinute(v);
    setShootoutStep(v >= totalMinutes ? kicks.length : 0); // the shootout only exists past the final whistle
  };

  const celebrationIsHome = celebration ? celebration.teamId === match.homeTeamId : false;

  return (
    <div
      className="relative rounded-xl overflow-hidden"
      style={{ boxShadow: "0 8px 24px rgba(11,20,32,0.18)" }}
    >
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `linear-gradient(180deg, rgba(11,20,32,0.85), rgba(11,20,32,0.92)), url(${COVERS.stadion})`,
          backgroundSize: "cover", backgroundPosition: "center",
        }}
      />
      {!reducedMotion && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
          <div className="fl-anim-drift absolute rounded-full" style={{ width: 340, height: 340, left: "-8%", top: "-20%", background: `radial-gradient(circle, ${HOME_BLUE}33, transparent 70%)`, filter: "blur(30px)" }} />
          <div className="fl-anim-drift absolute rounded-full" style={{ width: 340, height: 340, right: "-8%", top: "10%", background: `radial-gradient(circle, ${AWAY_RED}2E, transparent 70%)`, filter: "blur(30px)", animationDelay: "-7s" }} />
        </div>
      )}

      <div className="relative z-10 p-4 md:p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          {isLive && !finished ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest" style={{ background: "rgba(196,72,60,0.18)", color: "#E88B7D", ...font }}>
              <span className="fl-anim-live-dot w-1.5 h-1.5 rounded-full" style={{ background: "#E88B7D" }} /> {t("md.live")}
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest" style={{ background: "rgba(255,255,255,0.1)", color: "rgba(245,247,242,0.7)", ...font }}>
              {t("md.replay")}
            </span>
          )}
          <span className="text-2xl font-bold" style={{ ...mono, color: C.chalk }}>{clockDone ? t("md.fulltime") : clockLabel(virtualMinute)}</span>
          <div className="flex items-center gap-2">
            <button
              onClick={toggleMuted}
              className="w-9 h-9 rounded-full flex items-center justify-center"
              style={{ background: "rgba(255,255,255,0.12)", color: muted ? "rgba(245,247,242,0.5)" : C.chalk }}
              title={t(muted ? "md.soundOff" : "md.soundOn")}
              aria-label={t(muted ? "md.soundOff" : "md.soundOn")}
              aria-pressed={!muted}
            >
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <button
              onClick={togglePlay}
              className="w-9 h-9 rounded-full flex items-center justify-center"
              style={{ background: "rgba(255,255,255,0.12)", color: C.chalk }}
              title={finished ? t("md.watchReplay") : playing ? t("md.pause") : t("md.play")}
            >
              {finished ? <RotateCcw size={16} /> : playing ? <Pause size={16} /> : <Play size={16} />}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-center gap-6 md:gap-10">
          <div className="flex flex-col items-center gap-2">
            <Badge team={homeTeam} size={52} />
            <span className="text-xs font-bold text-center" style={{ color: C.chalk, ...font }}>{homeTeam ? homeTeam.name : "TBD"}</span>
          </div>
          <div className="flex flex-col items-center">
            <div className="text-4xl font-bold" style={{ ...mono, color: C.chalk }}>{homeScore} – {awayScore}</div>
            {match.isDerby && (
              <span className="mt-0.5 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider" style={{ background: "rgba(210,69,59,0.25)", color: "#F0A79F", ...font }}>{t("derby.badge")}</span>
            )}
            {clockDone && hasKicks && (
              <span className="text-xs tabular-nums" style={{ color: "rgba(245,247,242,0.7)", ...font }}>pen. {pensHome}-{pensAway}</span>
            )}
          </div>
          <div className="flex flex-col items-center gap-2">
            <Badge team={awayTeam} size={52} />
            <span className="text-xs font-bold text-center" style={{ color: C.chalk, ...font }}>{awayTeam ? awayTeam.name : "TBD"}</span>
          </div>
        </div>

        <PitchReplay
          match={match}
          minute={virtualMinute}
          timeline={timeline}
          celebration={celebration}
          homeChoreo={homeChoreo}
          awayChoreo={awayChoreo}
          reducedMotion={reducedMotion}
        />

        <MomentumBar pct={momentumPct} />

        <input
          type="range" min={0} max={totalMinutes} step={0.5} value={virtualMinute}
          onChange={onScrub}
          className="w-full"
          aria-label={t("md.momentum")}
        />

        {clockDone && hasKicks && (
          <PenaltyShootout kicks={kicks} step={shootoutStep} homeTeam={homeTeam} awayTeam={awayTeam} reducedMotion={reducedMotion} />
        )}

        <div className="flex flex-col gap-2.5">
          <StatCompareRow label={t("vs.influence")} home={match.homeInfluence || 0} away={match.awayInfluence || 0} />
          <StatCompareRow label={t("vs.totalLevel")} home={match.homeTotalLevel || 0} away={match.awayTotalLevel || 0} />
        </div>

        {tifoCount > 0 && <TabBar active={activeTab} onChange={setActiveTab} tifoCount={tifoCount} />}

        <div style={{ display: activeTab === "events" || tifoCount === 0 ? "block" : "none" }}>
          <EventTicker items={elapsed} homeTeamId={match.homeTeamId} />
        </div>
        {tifoCount > 0 && (
          <div className="flex gap-4" style={{ display: activeTab === "tifo" ? "flex" : "none" }}>
            <TifoPanel label={t("md.tifoHome")} choreographies={homeChoreo} tifoRef={homeTifoRef} />
            <TifoPanel label={t("md.tifoAway")} choreographies={awayChoreo} tifoRef={awayTifoRef} />
          </div>
        )}

        {finished && <FullTimeCard match={match} homeTeam={homeTeam} awayTeam={awayTeam} goalEvents={goalEvents} ratings={ratings} reducedMotion={reducedMotion} />}
      </div>

      {celebration && <GoalOverlay event={celebration} homeTeam={homeTeam} awayTeam={awayTeam} isHome={celebrationIsHome} />}
      {halftimeBanner && <CenterBanner>{t("md.halftime")}</CenterBanner>}
    </div>
  );
}
