/* ---------------------------------------------------------
   LevelUpBurst — the rare, ~3s celebration when a train() call
   crosses a level. Separate from TrainingScene on purpose.

   freeze 200ms -> radial flash -> confetti -> level number
   (elastic scale 0.5 -> 1.3 -> 1) -> SVG shockwave ring.

   - the single <canvas> is mounted only while this component is,
     and torn down with it (confetti.reset() on unmount)
   - non-skippable for the first 10 levels; hold-to-skip after
   - prefers-reduced-motion => static badge + 150ms fade, no canvas
--------------------------------------------------------- */
import { useEffect, useRef, useState, useCallback } from "react";
import gsap from "gsap";
import confetti from "canvas-confetti";
import { useReducedMotion } from "../../lib/motion";

export default function LevelUpBurst({ level = 1, accent = "#F2A93B", labels = {}, onDone }) {
  const reduced = useReducedMotion();
  const rootRef = useRef(null);
  const canvasRef = useRef(null);
  const tlRef = useRef(null);
  const doneRef = useRef(false);
  const [held, setHeld] = useState(false);

  const skippable = !reduced && level > 10;

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    onDone && onDone();
  }, [onDone]);

  useEffect(() => {
    if (reduced) {
      const t = window.setTimeout(finish, 900);
      return () => window.clearTimeout(t);
    }

    let fire = null;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ onComplete: finish });
      tlRef.current = tl;

      // freeze
      tl.to({}, { duration: 0.2 });

      // radial flash
      tl.fromTo(".fl-lu-flash", { opacity: 0, scale: 0.2 }, { opacity: 0.9, scale: 1.4, duration: 0.18, ease: "power2.out" })
        .to(".fl-lu-flash", { opacity: 0, duration: 0.5, ease: "power2.in" }, ">-0.05");

      // confetti (custom canvas so it dies with this component)
      tl.call(() => {
        if (!canvasRef.current) return;
        fire = confetti.create(canvasRef.current, { resize: true, useWorker: false });
        fire({ particleCount: 60, spread: 70, startVelocity: 42, origin: { x: 0.5, y: 0.55 }, colors: [accent, "#ffffff", "#F5F7F2"] });
      }, null, 0.2);

      // shockwave ring
      tl.fromTo(".fl-lu-wave", { scale: 0.1, opacity: 0.7 }, { scale: 2.4, opacity: 0, duration: 0.7, ease: "power2.out" }, 0.2);

      // level number
      tl.fromTo(
        ".fl-lu-num",
        { scale: 0.5, autoAlpha: 0 },
        { scale: 1.3, autoAlpha: 1, duration: 0.4, ease: "back.out(2)" },
        0.28
      )
        .to(".fl-lu-num", { scale: 1, duration: 0.5, ease: "elastic.out(1, 0.4)" })
        .to(".fl-lu-label", { autoAlpha: 1, y: 0, duration: 0.3 }, "<0.1")
        .to({}, { duration: 0.8 }); // hold before dismiss

      if (level > 10) tl.timeScale(1);
    }, rootRef.current);

    return () => {
      ctx.revert();
      try {
        if (fire && fire.reset) fire.reset();
        confetti.reset();
      } catch {
        /* no-op */
      }
      tlRef.current = null;
    };
  }, [reduced, level, accent, finish]);

  const setSkip = (on) => {
    if (!skippable) return;
    setHeld(on);
    tlRef.current && tlRef.current.timeScale(on ? 6 : 1);
  };

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-70 flex items-center justify-center"
      style={{ background: "rgba(6,18,12,0.72)", backdropFilter: "blur(2px)" }}
      role={skippable ? "button" : undefined}
      tabIndex={skippable ? 0 : undefined}
      onPointerDown={() => setSkip(true)}
      onPointerUp={() => setSkip(false)}
      onPointerLeave={() => held && setSkip(false)}
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) {
          e.preventDefault();
          setSkip(true);
        }
      }}
      onKeyUp={(e) => {
        if (e.key === " " || e.key === "Enter") setSkip(false);
      }}
    >
      {!reduced && <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />}

      <div className="relative flex flex-col items-center">
        {!reduced && (
          <>
            <div
              className="fl-lu-flash pointer-events-none absolute h-64 w-64 rounded-full"
              style={{ background: `radial-gradient(circle, ${accent} 0%, transparent 70%)`, opacity: 0 }}
            />
            <svg className="fl-lu-wave pointer-events-none absolute h-72 w-72" viewBox="0 0 100 100">
              <circle cx="50" cy="50" r="46" fill="none" stroke={accent} strokeWidth="3" />
            </svg>
          </>
        )}

        <div
          className="fl-lu-num flex h-28 w-28 items-center justify-center rounded-full text-5xl font-bold"
          style={{
            background: "#0B1420",
            border: `3px solid ${accent}`,
            color: "#F5F7F2",
            fontFamily: "ui-monospace, Menlo, monospace",
            boxShadow: `0 0 48px -6px ${accent}`,
            opacity: reduced ? 1 : 0,
          }}
        >
          {level}
        </div>
        <div
          className="fl-lu-label mt-4 text-sm font-bold uppercase tracking-[0.3em]"
          style={{ color: accent, opacity: reduced ? 1 : 0, transform: reduced ? "none" : "translateY(8px)" }}
        >
          {labels.levelUp ? labels.levelUp.replace("{n}", String(level)) : `Level ${level}`}
        </div>
      </div>
    </div>
  );
}
