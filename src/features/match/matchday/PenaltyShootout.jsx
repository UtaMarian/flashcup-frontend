import React, { useEffect, useRef } from "react";
import gsap from "gsap";
import { Check, X } from "lucide-react";
import { C, font, mono, Badge, HOME_BLUE, AWAY_RED } from "../../../ui.jsx";
import { useI18n } from "../../../i18n.jsx";

/* ---------------------------------------------------------
   PENALTY SHOOTOUT — kick-by-kick reveal for a knockout tie.
   `kicks` is the stored order ({ side, scored, player }); `step`
   is how many of them the replay has revealed so far. The parent
   (MatchDayLive) owns the pacing — this only draws state `step`
   and animates the kick that was just revealed.
--------------------------------------------------------- */

function hashStr(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/**
 * Shootouts played before the kick order was stored only kept the final
 * score ("4-3"). Rebuilds a plausible five-round order from it — stable per
 * match, anonymous takers — so those ties still get a reveal.
 */
export function kicksFromScore(penaltyScore, matchId) {
  const m = /^(\d+)-(\d+)$/.exec(penaltyScore || "");
  if (!m) return [];
  const goals = { HOME: Number(m[1]), AWAY: Number(m[2]) };
  const rounds = Math.max(5, goals.HOME, goals.AWAY);
  const scoredRounds = (side) => new Set(
    Array.from({ length: rounds }, (_, i) => i)
      .sort((a, b) => hashStr(`${matchId}${side}${a}`) - hashStr(`${matchId}${side}${b}`))
      .slice(0, goals[side])
  );
  const home = scoredRounds("HOME");
  const away = scoredRounds("AWAY");
  const kicks = [];
  for (let i = 0; i < rounds; i++) {
    kicks.push({ side: "HOME", scored: home.has(i), player: null });
    kicks.push({ side: "AWAY", scored: away.has(i), player: null });
  }
  return kicks;
}

/** The goal mouth: the keeper dives, the ball either beats him or doesn't. */
function KickView({ kick, index, reducedMotion }) {
  const ballRef = useRef(null);
  const keeperRef = useRef(null);
  const netRef = useRef(null);

  const hasKick = !!kick;
  const scored = !!kick?.scored;
  useEffect(() => {
    if (!hasKick || !ballRef.current || !keeperRef.current) return;
    const dir = index % 2 ? 1 : -1;          // which side the taker goes
    const saved = !scored && index % 3 !== 0; // a miss is either saved or off target
    const ballX = scored ? dir * 50 : saved ? dir * 34 : dir * 92;
    const ballY = scored ? -66 : saved ? -52 : -84;
    const keeperX = scored ? -dir * 30 : saved ? dir * 32 : dir * 12;

    if (reducedMotion) {
      gsap.set(ballRef.current, { x: ballX, y: ballY, scale: 0.6, opacity: 1 });
      gsap.set(keeperRef.current, { x: keeperX, rotate: keeperX > 0 ? 24 : -24 });
      return;
    }
    const tl = gsap.timeline();
    tl.set(ballRef.current, { x: 0, y: 0, scale: 1, opacity: 1 })
      .set(keeperRef.current, { x: 0, rotate: 0 })
      .to(ballRef.current, { x: ballX, y: ballY, scale: 0.6, duration: 0.34, ease: "power2.out" }, 0.12)
      .to(keeperRef.current, { x: keeperX, rotate: keeperX > 0 ? 24 : -24, duration: 0.3, ease: "power2.out" }, 0.16);
    if (scored && netRef.current) {
      tl.to(netRef.current, { scaleY: 1.1, duration: 0.1, transformOrigin: "50% 100%" }, 0.44)
        .to(netRef.current, { scaleY: 1, duration: 0.5, ease: "elastic.out(1, 0.35)" });
    }
    return () => tl.kill();
  }, [hasKick, scored, index, reducedMotion]);

  return (
    <div className="relative mx-auto" style={{ width: 220, height: 116 }} aria-hidden="true">
      <div
        ref={netRef}
        className="absolute left-1/2"
        style={{
          top: 6, width: 168, height: 62, marginLeft: -84,
          borderLeft: "3px solid rgba(255,255,255,0.9)", borderRight: "3px solid rgba(255,255,255,0.9)", borderTop: "3px solid rgba(255,255,255,0.9)",
          backgroundImage:
            "repeating-linear-gradient(45deg, rgba(255,255,255,0.35) 0 1px, transparent 1px 8px)," +
            "repeating-linear-gradient(-45deg, rgba(255,255,255,0.35) 0 1px, transparent 1px 8px)",
        }}
      />
      <div style={{ position: "absolute", left: 0, right: 0, top: 68, height: 2, background: "rgba(255,255,255,0.35)" }} />
      <div
        ref={keeperRef}
        className="absolute left-1/2 rounded-md"
        style={{ top: 30, width: 16, height: 38, marginLeft: -8, background: C.amber, border: "1.5px solid rgba(11,20,32,0.7)", transformOrigin: "50% 100%" }}
      />
      <div
        ref={ballRef}
        className="absolute left-1/2 rounded-full"
        style={{ top: 98, width: 16, height: 16, marginLeft: -8, background: "#F5F7F2", border: "1.5px solid #0B1420", boxShadow: "0 3px 5px rgba(0,0,0,0.5)", opacity: kick ? 1 : 0.9 }}
      />
    </div>
  );
}

function KickMarks({ kicks, revealed, color }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {kicks.map((k, i) => {
        const shown = k.index < revealed;
        const latest = k.index === revealed - 1;
        return (
          <span
            key={i}
            className={`inline-flex items-center justify-center rounded-full ${latest ? "fl-anim-pop" : ""}`}
            style={{
              width: 22, height: 22,
              background: !shown ? "transparent" : k.scored ? "#1F9D55" : "#C4483C",
              border: `1.5px solid ${!shown ? "rgba(245,247,242,0.3)" : "transparent"}`,
              boxShadow: latest ? `0 0 0 3px ${color}55` : "none",
            }}
          >
            {shown && (k.scored ? <Check size={13} color="#fff" strokeWidth={3.2} /> : <X size={13} color="#fff" strokeWidth={3.2} />)}
          </span>
        );
      })}
    </div>
  );
}

export default function PenaltyShootout({ kicks, step, homeTeam, awayTeam, reducedMotion }) {
  const { t } = useI18n();
  const indexed = kicks.map((k, index) => ({ ...k, index }));
  const homeKicks = indexed.filter(k => k.side === "HOME");
  const awayKicks = indexed.filter(k => k.side === "AWAY");
  const revealed = indexed.slice(0, step);
  const homeScore = revealed.filter(k => k.side === "HOME" && k.scored).length;
  const awayScore = revealed.filter(k => k.side === "AWAY" && k.scored).length;

  const current = step > 0 ? indexed[step - 1] : null;
  const done = step >= kicks.length;
  const winner = done ? (homeScore > awayScore ? homeTeam : awayTeam) : null;
  const currentColor = current?.side === "AWAY" ? AWAY_RED : HOME_BLUE;
  const taker = current?.player ? `${current.player.firstName} ${current.player.lastName}` : null;

  return (
    <div className="fl-anim-pop rounded-xl p-4" style={{ background: "rgba(11,20,32,0.72)", border: "1px solid rgba(255,255,255,0.14)" }}>
      <div className="flex items-center justify-between gap-3 mb-3">
        <span className="text-xs font-bold uppercase tracking-widest" style={{ color: C.amber, ...font }}>{t("md.pens")}</span>
        <span className="text-xl font-bold tabular-nums" style={{ color: C.chalk, ...mono }}>{homeScore} – {awayScore}</span>
      </div>

      <KickView kick={current} index={current ? current.index : 0} reducedMotion={reducedMotion} />

      <div className="text-center mt-1 mb-3" style={{ minHeight: 22 }} aria-live="polite">
        {winner ? (
          <span className="fl-anim-pop inline-block px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider" style={{ background: C.amber, color: C.ink, ...font }}>
            {t("md.pensWinner", { team: winner?.name || "" })}
          </span>
        ) : current ? (
          <span key={current.index} className="fl-anim-pop inline-block text-xs font-bold" style={{ color: C.chalk, ...font }}>
            <span style={{ color: currentColor }}>●</span>{" "}
            {taker ? `${taker} — ` : ""}
            <span style={{ color: current.scored ? "#5FD08C" : "#E88B7D" }}>{t(current.scored ? "md.pensScored" : "md.pensMissed")}</span>
          </span>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2.5">
          <Badge team={homeTeam} size={24} />
          <KickMarks kicks={homeKicks} revealed={step} color={HOME_BLUE} />
        </div>
        <div className="flex items-center gap-2.5">
          <Badge team={awayTeam} size={24} />
          <KickMarks kicks={awayKicks} revealed={step} color={AWAY_RED} />
        </div>
      </div>
    </div>
  );
}
