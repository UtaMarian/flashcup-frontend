import React, { useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { C, font, FORMATIONS, GridCells, HOME_BLUE, AWAY_RED, positionGroup } from "../../../ui.jsx";

/* ---------------------------------------------------------
   PITCH REPLAY — top-down pitch for Match Day Live.

   The match is already fully resolved when this renders (see
   matchService.js), and all it stores is a list of events:
   minute / type / team / player. So nothing here is "tracked" —
   the ball and the 22 dots are a pure function of the replay
   clock: an idle wander through midfield, pulled toward a spot
   that fits each event (goal mouth, corner flag, penalty spot…)
   as its minute approaches. Being a pure function of the minute
   is what makes pause, scrub and replay work for free.

   Home attacks left → right. Coordinates are percentages of the
   pitch box (x across, y down).
--------------------------------------------------------- */

export const EVENT_EMOJI = { GOAL: "⚽", SHOT: "🧤", CHANCE: "🔥", CORNER: "🚩", CARD: "🟨", RED_CARD: "🟥", PENALTY_MISS: "❌" };

const BUILD_UP = 1.3;  // minutes of approach before an event
const HOLD = 0.45;     // minutes the ball stays on the spot
const RECOVER = 0.9;   // minutes to drift back into open play
const DEFAULT_FORMATION = "4-4-2";
const GROUP_ORDER = { GK: 0, DEF: 1, MID: 2, FWD: 3 };

function hashStr(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);

/** Where the ball ends up for an event, from the home side's point of view (attacking right). */
function eventSpot(event) {
  const h = hashStr(event.id || `${event.type}-${event.minute}`);
  const side = h % 2 ? 1 : -1;
  switch (event.type) {
    case "GOAL": return { x: 98.6, y: event.detail === "PENALTY" ? 50 + side * 4 : 50 + side * (2 + (h % 5)) };
    case "SHOT": return { x: 94.5, y: 50 + side * (h % 7) };
    case "CHANCE": return { x: 99.4, y: 50 + side * (13 + (h % 6)) };
    case "CORNER": return { x: 98.6, y: side > 0 ? 97 : 3 };
    case "PENALTY_MISS": return { x: 88.5, y: 50 };
    case "CARD":
    case "RED_CARD": return { x: 34 + (h % 28), y: 18 + (h % 64) };
    default: return { x: 50, y: 50 };
  }
}

/** Open-play drift — a few out-of-phase sines, seeded per match so two matches don't move alike. */
function wander(minute, seed) {
  return {
    x: 50 + 15 * Math.sin(minute * 1.7 + seed) + 8 * Math.sin(minute * 0.61 + seed * 2.3),
    y: 50 + 25 * Math.sin(minute * 1.13 + seed * 1.7) + 9 * Math.sin(minute * 2.9 + seed),
  };
}

/** 0..1 — how strongly `event` owns the ball at `minute`. */
function eventPull(event, minute) {
  const d = minute - event.minute;
  if (d < -BUILD_UP || d > HOLD + RECOVER) return 0;
  if (d < 0) return smooth(1 + d / BUILD_UP);
  if (d <= HOLD) return 1;
  return smooth(1 - (d - HOLD) / RECOVER);
}

function ballState(timeline, minute, seed, homeTeamId) {
  const idle = wander(minute, seed);
  let active = null, pull = 0;
  for (const e of timeline) {
    const p = eventPull(e, minute);
    if (p > pull) { pull = p; active = e; }
  }
  if (!active) return { x: idle.x, y: idle.y, active: null, pull: 0 };
  const spot = eventSpot(active);
  const tx = active.teamId === homeTeamId ? spot.x : 100 - spot.x;
  return { x: lerp(idle.x, tx, pull), y: lerp(idle.y, spot.y, pull), active, pull };
}

/**
 * Eleven base positions for one side. Uses the saved Prim 11 when it's
 * complete; otherwise spreads the squad over a default shape (the whole
 * roster "plays" in that case — the pitch just shows eleven of them).
 */
function buildSide(lineup, squad, isHome) {
  const slots = lineup?.slots || [];
  const complete = slots.length === 11 && slots.every(s => s.player) && FORMATIONS[lineup.formation];
  const rows = FORMATIONS[complete ? lineup.formation : DEFAULT_FORMATION];

  let players;
  if (complete) {
    players = slots.map(s => s.player);
  } else {
    // Seat each player in a slot of his own line first (a striker must never
    // end up in goal just because the squad is short), then let whoever is
    // left take the outfield slots still open, back to front.
    const pool = [...(squad || [])].sort(
      (a, b) => (GROUP_ORDER[positionGroup(a.position)] ?? 2) - (GROUP_ORDER[positionGroup(b.position)] ?? 2)
    );
    const flat = rows.flat();
    players = flat.map((pos) => {
      const i = pool.findIndex(p => positionGroup(p.position) === positionGroup(pos));
      return i === -1 ? null : pool.splice(i, 1)[0];
    });
    for (let i = 1; i < players.length && pool.length; i++) {
      if (!players[i]) players[i] = pool.shift();
    }
  }

  const n = rows.length;
  let cursor = 0;
  return rows.flatMap((row, ri) => row.map((pos, ci) => {
    const x = 6 + ri * (37 / (n - 1));
    const y = row.length === 1 ? 50 : 14 + ci * (72 / (row.length - 1));
    const player = players[cursor++] || null;
    return {
      key: `${isHome ? "h" : "a"}${cursor}`,
      player,
      isKeeper: ri === 0,
      x: isHome ? x : 100 - x,
      y: isHome ? y : 100 - y,
    };
  }));
}

function PitchLines() {
  const line = "rgba(255,255,255,0.5)";
  const box = { position: "absolute", border: `1.5px solid ${line}` };
  return (
    <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
      <div style={{ ...box, inset: "3% 1.5%" }} />
      <div style={{ position: "absolute", left: "50%", top: "3%", bottom: "3%", width: 1.5, marginLeft: -0.75, background: line }} />
      <div style={{ ...box, left: "50%", top: "50%", height: "30%", aspectRatio: "1", transform: "translate(-50%,-50%)", borderRadius: "50%" }} />
      <div style={{ ...box, left: "1.5%", top: "24%", bottom: "24%", width: "13%", borderLeft: "none" }} />
      <div style={{ ...box, right: "1.5%", top: "24%", bottom: "24%", width: "13%", borderRight: "none" }} />
      <div style={{ ...box, left: "1.5%", top: "38%", bottom: "38%", width: "5%", borderLeft: "none" }} />
      <div style={{ ...box, right: "1.5%", top: "38%", bottom: "38%", width: "5%", borderRight: "none" }} />
      {/* goals */}
      <div style={{ position: "absolute", left: 0, top: "43%", bottom: "43%", width: "1.5%", background: "rgba(255,255,255,0.75)", borderRadius: "2px 0 0 2px" }} />
      <div style={{ position: "absolute", right: 0, top: "43%", bottom: "43%", width: "1.5%", background: "rgba(255,255,255,0.75)", borderRadius: "0 2px 2px 0" }} />
    </div>
  );
}

function Dot({ x, y, color, active, label, isKeeper }) {
  return (
    <div
      className="absolute"
      style={{ left: `${x}%`, top: `${y}%`, transform: "translate(-50%,-50%)", zIndex: active ? 6 : 4 }}
    >
      <div
        className="rounded-full"
        style={{
          width: "clamp(8px, 2.1cqw, 15px)", aspectRatio: "1",
          background: isKeeper ? C.amber : color,
          border: "1.5px solid rgba(255,255,255,0.9)",
          boxShadow: active ? `0 0 0 3px ${color}66, 0 2px 6px rgba(0,0,0,0.5)` : "0 1px 3px rgba(0,0,0,0.45)",
        }}
      />
      {active && label && (
        <div
          className="absolute left-1/2 whitespace-nowrap px-1.5 py-0.5 rounded-sm font-bold"
          style={{
            bottom: "calc(100% + 3px)", transform: "translateX(-50%)",
            fontSize: "clamp(8px, 1.9cqw, 11px)", lineHeight: 1.1,
            background: "rgba(11,20,32,0.85)", color: C.chalk, ...font,
          }}
        >
          {label}
        </div>
      )}
    </div>
  );
}

/** One end of the stand: a banked block of supporters holding up their side's choreographies. */
function Stand({ color, choreographies, standRef, align }) {
  return (
    <div
      ref={standRef}
      className="relative flex-1 min-w-0 flex items-end gap-1.5 overflow-hidden px-2 pt-2 pb-1.5"
      style={{
        justifyContent: align,
        minHeight: 54,
        // rows of heads: a dot lattice tinted in the side's colour
        backgroundImage:
          `radial-gradient(circle at 50% 40%, ${color}cc 0 1.6px, transparent 2px), ` +
          `radial-gradient(circle at 50% 40%, rgba(245,247,242,0.5) 0 1.4px, transparent 1.8px), ` +
          `linear-gradient(180deg, rgba(11,20,32,0.92), ${color}3d)`,
        backgroundSize: "9px 8px, 9px 8px, 100% 100%",
        backgroundPosition: "0 0, 4.5px 4px, 0 0",
      }}
    >
      {choreographies.map(c => (
        <div
          key={c.id}
          className="pr-tifo shrink-0"
          style={{ width: "clamp(52px, 26%, 104px)", containerType: "inline-size", boxShadow: "0 3px 10px rgba(0,0,0,0.5)" }}
        >
          <GridCells grid={c.grid} fluid cellClassName="pr-tifo-cell" />
        </div>
      ))}
    </div>
  );
}

export default function PitchReplay({
  match, minute, timeline, celebration,
  homeChoreo = [], awayChoreo = [], reducedMotion = false,
}) {
  const seed = useMemo(() => (hashStr(match.id) % 628) / 100, [match.id]);
  const homeSide = useMemo(() => buildSide(match.homeLineup, match.homeSquad, true), [match.homeLineup, match.homeSquad]);
  const awaySide = useMemo(() => buildSide(match.awayLineup, match.awaySquad, false), [match.awayLineup, match.awaySquad]);

  // Biggest three banners per side, parsed once.
  const topTifos = (list) => [...list]
    .sort((a, b) => (b.influence || 0) - (a.influence || 0))
    .slice(0, 3)
    .map(c => { try { return { id: c.id, grid: JSON.parse(c.cellsJson) }; } catch { return null; } })
    .filter(Boolean);
  const homeTifos = useMemo(() => topTifos(homeChoreo), [homeChoreo]);
  const awayTifos = useMemo(() => topTifos(awayChoreo), [awayChoreo]);

  const homeStandRef = useRef(null);
  const awayStandRef = useRef(null);

  // Goal → the scoring side's end of the stand jumps, and its banners
  // ripple column by column (a Mexican wave across each tifo).
  // Keyed on the last goal seen rather than on `celebration` itself: the
  // full-card goal overlay covers the pitch for ~2.5s, so the stand keeps
  // going for a couple of seconds after that overlay lifts.
  const celebrationId = celebration?.id;
  const celebrationHome = celebration ? celebration.teamId === match.homeTeamId : null;
  const [wave, setWave] = useState(null);
  useEffect(() => {
    if (celebrationId) setWave({ id: celebrationId, home: celebrationHome });
  }, [celebrationId, celebrationHome]);

  useEffect(() => {
    if (!wave || reducedMotion) return;
    const stand = wave.home ? homeStandRef.current : awayStandRef.current;
    if (!stand) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(stand,
        { y: 0 },
        { y: -3, duration: 0.16, ease: "sine.inOut", yoyo: true, repeat: 27, clearProps: "transform" }
      );
      stand.querySelectorAll(".pr-tifo").forEach((tifo) => {
        const cells = tifo.querySelectorAll(".pr-tifo-cell");
        if (!cells.length) return;
        gsap.fromTo(cells,
          { y: 0 },
          {
            y: -5, duration: 0.2, ease: "sine.out", yoyo: true, repeat: 19,
            stagger: { each: 0.035, grid: [Math.round(cells.length / 10), 10], axis: "x", from: "start" },
            clearProps: "transform",
          }
        );
      });
    }, stand);
    return () => ctx.revert();
  }, [wave, reducedMotion]);

  const ball = ballState(timeline, minute, seed, match.homeTeamId);
  const active = ball.active;
  const activeIsHome = active ? active.teamId === match.homeTeamId : false;
  const showLabel = active && ball.pull > 0.55;

  // The whole shape slides with play; the player on the ball runs onto it,
  // whoever set it up tags along, and each keeper shuffles across his line.
  const shift = (ball.x - 50) * 0.14;
  const place = (p, isHome) => {
    let x = p.x, y = p.y;
    if (p.isKeeper) {
      y = 50 + (ball.y - 50) * 0.16;
    } else {
      x += shift;
      y += (ball.y - 50) * 0.06;
    }
    const mine = active && activeIsHome === isHome && p.player;
    const onBall = mine && active.scorerId === p.player.id;
    const support = mine && active.assistId === p.player.id;
    if (onBall) {
      const back = isHome ? -1.6 : 1.6;
      x = lerp(x, ball.x + back, ball.pull * 0.92);
      y = lerp(y, ball.y, ball.pull * 0.92);
    } else if (support) {
      x = lerp(x, ball.x + (isHome ? -11 : 11), ball.pull * 0.6);
      y = lerp(y, ball.y + (p.y > 50 ? 12 : -12), ball.pull * 0.4);
    }
    return { x: Math.max(1.5, Math.min(98.5, x)), y: Math.max(4, Math.min(96, y)), onBall };
  };

  // A player shown a red card leaves the pitch from that minute on.
  const sentOff = new Set(
    timeline.filter(e => e.type === "RED_CARD" && e.scorerId && minute > e.minute + HOLD).map(e => e.scorerId)
  );
  const present = (p) => !p.player || !sentOff.has(p.player.id);

  const goalFlash = celebration ? (celebrationHome ? "right" : "left") : null;

  return (
    <div className="rounded-lg overflow-hidden" style={{ border: "1px solid rgba(255,255,255,0.14)" }}>
      {/* the stand, banked back away from the touchline */}
      <div style={{ perspective: 520, background: "#0B1420" }}>
        <div className="flex" style={{ transform: "rotateX(16deg)", transformOrigin: "50% 100%" }}>
          <Stand color={HOME_BLUE} choreographies={homeTifos} standRef={homeStandRef} align="flex-start" />
          <div style={{ width: 2, background: "rgba(245,247,242,0.25)" }} />
          <Stand color={AWAY_RED} choreographies={awayTifos} standRef={awayStandRef} align="flex-end" />
        </div>
      </div>

      <div
        className="relative w-full"
        style={{
          aspectRatio: "2 / 1", containerType: "inline-size",
          background: "repeating-linear-gradient(90deg, #2f7d43 0 8.33%, #2a733c 8.33% 16.66%)",
        }}
      >
        <PitchLines />

        {goalFlash && !reducedMotion && (
          <div
            className="fl-anim-goal-flash absolute inset-y-0 pointer-events-none"
            style={{
              [goalFlash]: 0, width: "38%",
              background: `linear-gradient(${goalFlash === "right" ? 270 : 90}deg, rgba(255,255,255,0.5), transparent)`,
            }}
          />
        )}

        {homeSide.filter(present).map(p => {
          const at = place(p, true);
          return <Dot key={p.key} x={at.x} y={at.y} color={HOME_BLUE} isKeeper={p.isKeeper} active={at.onBall} label={at.onBall && showLabel ? p.player.lastName || p.player.firstName : null} />;
        })}
        {awaySide.filter(present).map(p => {
          const at = place(p, false);
          return <Dot key={p.key} x={at.x} y={at.y} color={AWAY_RED} isKeeper={p.isKeeper} active={at.onBall} label={at.onBall && showLabel ? p.player.lastName || p.player.firstName : null} />;
        })}

        {/* ball */}
        <div
          className="absolute rounded-full"
          style={{
            left: `${ball.x}%`, top: `${ball.y}%`, zIndex: 7,
            width: "clamp(6px, 1.5cqw, 11px)", aspectRatio: "1",
            transform: `translate(-50%,-50%) scale(${1 + ball.pull * 0.25})`,
            background: "#F5F7F2", border: "1px solid #0B1420",
            boxShadow: "0 2px 4px rgba(0,0,0,0.55)",
          }}
        />

        {/* what just happened, pinned beside the ball */}
        {showLabel && (
          <div
            className="absolute flex items-center justify-center rounded-full pointer-events-none"
            style={{
              left: `${Math.max(6, Math.min(94, ball.x))}%`, top: `${ball.y > 76 ? ball.y - 17 : ball.y + 13}%`,
              transform: "translate(-50%,-50%)", zIndex: 8,
              width: "clamp(18px, 4.6cqw, 28px)", aspectRatio: "1", fontSize: "clamp(10px, 2.5cqw, 15px)", lineHeight: 1,
              background: "rgba(11,20,32,0.82)", border: `1.5px solid ${activeIsHome ? HOME_BLUE : AWAY_RED}`,
              opacity: Math.min(1, (ball.pull - 0.55) * 4),
            }}
            aria-hidden="true"
          >
            {EVENT_EMOJI[active.type] || "⚽"}
          </div>
        )}
      </div>
    </div>
  );
}
