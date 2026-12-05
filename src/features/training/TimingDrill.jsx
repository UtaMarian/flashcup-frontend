import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { C, font, mono, Portal } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import { playSound } from "../../lib/sound";
import { attrTier } from "./xpMath";

/* ---------------------------------------------------------
   TIMING DRILL — the training mini-game.

   A marker sweeps back and forth along a bar; stop it inside
   the target zone. Dead centre is a PERFECT (+25% XP), the
   wider band a GOOD (+10% XP), anything else still counts as
   a normal session — a miss never costs the player anything
   beyond the bonus.

   The sweep gets faster and the zone narrower as the trained
   attribute climbs its tiers, so the drill keeps pace with the
   player. Stop with the button, a tap on the bar, Space or Enter.
--------------------------------------------------------- */

const PERFECT_HALF = 0.035;
const RESULT_MS = 750;

export default function TimingDrill({ drill, value, label, onResult, onCancel }) {
  const { t } = useI18n();
  const tier = attrTier(value);

  // One round's layout — fixed for the lifetime of this modal.
  const round = useMemo(() => ({
    center: 0.22 + Math.random() * 0.56,
    goodHalf: Math.max(0.07, 0.135 - tier * 0.006),
    speed: 0.55 + tier * 0.06, // full sweeps per second
    phase: Math.random(),
  }), [tier]);

  const [result, setResult] = useState(null); // "perfect" | "good" | "miss"
  const markerRef = useRef(null);
  const posRef = useRef(0);
  const rafRef = useRef(null);
  const doneRef = useRef(false);

  useEffect(() => {
    const start = performance.now();
    const tick = (now) => {
      const cycles = ((now - start) / 1000) * round.speed + round.phase;
      const frac = cycles % 2;
      const pos = frac <= 1 ? frac : 2 - frac; // ping-pong 0..1
      posRef.current = pos;
      if (markerRef.current) markerRef.current.style.left = `${pos * 100}%`;
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [round]);

  const stop = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    cancelAnimationFrame(rafRef.current);
    const off = Math.abs(posRef.current - round.center);
    const quality = off <= PERFECT_HALF ? "perfect" : off <= round.goodHalf ? "good" : "miss";
    setResult(quality);
    playSound(quality === "perfect" ? "perfect" : quality === "good" ? "train" : "denied");
    setTimeout(() => onResult(quality), RESULT_MS);
  }, [round, onResult]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); stop(); }
      else if (e.key === "Escape" && !doneRef.current) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stop, onCancel]);

  const accent = drill.accentColor;
  const resultColor = result === "perfect" ? C.amber : result === "good" ? "#5FD08C" : "#E88B7D";
  const pct = (v) => `${v * 100}%`;

  return (
    <Portal>
      <div
        className="fixed inset-0 flex items-center justify-center p-4"
        style={{ zIndex: 90, background: "rgba(5,12,20,0.78)" }}
        onClick={() => { if (!doneRef.current) onCancel(); }}
        role="dialog"
        aria-modal="true"
        aria-label={label}
      >
        <div
          className="fl-anim-pop w-full max-w-md rounded-2xl p-5"
          style={{ background: C.ink, border: `1px solid ${accent}55`, boxShadow: `0 20px 60px -20px ${accent}` }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-baseline justify-between mb-1">
            <span className="text-lg font-bold uppercase" style={{ color: C.chalk, ...font }}>{label}</span>
            <span className="text-[11px]" style={{ color: "rgba(255,255,255,0.45)", ...mono }}>T{tier}</span>
          </div>
          <p className="text-xs mb-5" style={{ color: "rgba(255,255,255,0.6)", ...font }}>{t("drill.hint")}</p>

          {/* the bar — tapping it stops the marker too */}
          <div
            className="relative h-12 rounded-lg cursor-pointer select-none"
            style={{ background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.1)" }}
            onPointerDown={stop}
          >
            <div className="absolute inset-y-0 rounded-sm" style={{ left: pct(round.center - round.goodHalf), width: pct(round.goodHalf * 2), background: `${accent}55` }} />
            <div className="absolute inset-y-0" style={{ left: pct(round.center - PERFECT_HALF), width: pct(PERFECT_HALF * 2), background: C.amber, boxShadow: `0 0 14px ${C.amber}` }} />
            <div
              ref={markerRef}
              className="absolute top-[-5px] bottom-[-5px] rounded-full"
              style={{ left: "0%", width: 5, marginLeft: -2.5, background: "#fff", boxShadow: "0 0 10px rgba(255,255,255,0.9)" }}
            />
          </div>

          <div className="h-9 mt-4 flex items-center justify-center" aria-live="assertive">
            {result ? (
              <span key={result} className="fl-anim-pop text-xl font-bold uppercase tracking-widest" style={{ color: resultColor, ...font }}>
                {t(`drill.${result}`)}
              </span>
            ) : (
              <button
                onClick={stop}
                autoFocus
                className="px-8 py-2.5 rounded-lg text-sm font-bold uppercase tracking-widest"
                style={{ background: accent, color: "#0A1826", ...font }}
              >
                {t("drill.stop")}
              </button>
            )}
          </div>

          <div className="mt-3 flex justify-center gap-4 text-[10px] uppercase tracking-wider" style={{ color: "rgba(255,255,255,0.45)", ...font }}>
            <span><span style={{ color: C.amber }}>■</span> {t("drill.legendPerfect")}</span>
            <span><span style={{ color: accent, opacity: 0.5 }}>■</span> {t("drill.legendGood")}</span>
          </div>
        </div>
      </div>
    </Portal>
  );
}
