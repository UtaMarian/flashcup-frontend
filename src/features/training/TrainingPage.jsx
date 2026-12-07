// Lazy-loaded page, split out of App.jsx so it isn't part of the initial bundle.
import React, { useState, useEffect, useCallback, useRef } from "react";
import { Dumbbell, Zap, Play, Check, ShieldCheck, RefreshCw, Target, Handshake, Sparkles, Volume2, VolumeX } from "lucide-react";
import { playSound, useSoundMuted } from "../../lib/sound";
import TimingDrill from "./TimingDrill.jsx";
import TraitsPanel from "./TraitsPanel.jsx";
import { api } from "../../lib/api";
import { C, font, mono, ATTRIBUTE_MAX, SectionTitle } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import { useCountUp, DUR, EASE, useReducedMotion } from "../../lib/motion";
import { DRILLS } from "./drills";
import { attrTier, attrTierRatio, prestigeTier } from "./xpMath";

/* Drill card photos — dropped into src/img_training/ by the user; the page
   still builds and runs (gradient placeholder) while the folder is empty. */
const DRILL_IMG_FILES = import.meta.glob("../../img_training/*.{jpg,jpeg,png,webp,avif}", { eager: true, import: "default" });

function drillImg(id) {
  const hit = Object.entries(DRILL_IMG_FILES).find(
    ([p]) => p.split("/").pop().replace(/\.[^.]+$/, "") === id
  );
  return hit ? hit[1] : null;
}

const DRILL_ICON = { speed: Zap, technique: Sparkles, passing: Handshake, physical: Dumbbell, defense: ShieldCheck, attack: Target };

// Level-up celebration (gsap + canvas-confetti) — off the critical path,
// only pulled in the first time a training session crosses a level.
const LevelUpBurst = React.lazy(() => import("./LevelUpBurst.jsx"));

/* ---------------------------------------------------------
   TRAINING — wired to POST /api/players/me/train

   Same logic as before: a serialized queue keeps the API calls
   in order (energy / XP stay correct) while every card reacts on
   its own. The only motion is the bar/number growth after a
   session; "Sesiune rapidă" turns even that off (instant). A
   crossed level still fires <LevelUpBurst> (unless fast mode).
--------------------------------------------------------- */
const TRAIN_ENERGY_COST = 10;

const TRAIN_XP_GAIN = 80;

const DAILY_KEY = "fl_trainDaily";

const DAILY_TARGET = 5;

const TIER_DARK = "#0C1A26";

const PANEL_DARK = { background: "radial-gradient(150% 100% at 50% -10%, #12283A 0%, #0A1826 55%, #08131F 100%)" };

function todayKey() { return new Date().toISOString().slice(0, 10); }

function readDailyCount() {
  try {
    const raw = JSON.parse(localStorage.getItem(DAILY_KEY) || "{}");
    return raw.date === todayKey() ? (raw.count || 0) : 0;
  } catch { return 0; }
}

function writeDailyCount(n) {
  try { localStorage.setItem(DAILY_KEY, JSON.stringify({ date: todayKey(), count: Math.max(0, n) })); } catch { /* ignore */ }
}

/** Segmented energy meter (10 blocks), matching the reference mock. */
function EnergyMeter({ energy, accent }) {
  const blocks = Array.from({ length: 10 });
  return (
    <div className="flex gap-1">
      {blocks.map((_, i) => {
        const fill = Math.max(0, Math.min(1, energy / 10 - i));
        return (
          <div key={i} className="relative h-6 flex-1 overflow-hidden rounded-[3px]" style={{ background: "rgba(255,255,255,0.06)" }}>
            <div className="absolute inset-y-0 left-0 rounded-[3px]" style={{ width: `${fill * 100}%`, background: energy < 20 ? C.red : accent }} />
          </div>
        );
      })}
    </div>
  );
}

/** Circular XP ring around the level number. */
function LevelRing({ level, ratio }) {
  const R = 34;
  const CIRC = 2 * Math.PI * R;
  return (
    <div className="relative h-24 w-24 shrink-0">
      <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
        <circle cx="40" cy="40" r={R} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="6" />
        <circle
          cx="40" cy="40" r={R} fill="none" stroke={C.amber} strokeWidth="6" strokeLinecap="round"
          strokeDasharray={CIRC}
          strokeDashoffset={CIRC * (1 - ratio)}
          style={{ transition: `stroke-dashoffset ${DUR.slow}ms ${EASE.out}` }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-3xl font-bold" style={{ color: C.chalk, ...mono }}>
        {level}
      </div>
    </div>
  );
}

/** One drill card — photo banner + live attribute stat. The number/bar move
    optimistically the moment you click (parent applies a pending delta); this
    card just reacts to `value` changing and never blocks on the request. */
function DrillCard({ drill, value, energy, busy, error, onTrain }) {
  const { t } = useI18n();
  const animatedValue = useCountUp(value, { duration: DUR.slow });
  const prevValueRef = useRef(value);
  const [gainKey, setGainKey] = useState(null);
  const [shakeNonce, setShakeNonce] = useState(0);
  const atMax = value >= ATTRIBUTE_MAX;
  const accent = drill.accentColor;
  const Icon = DRILL_ICON[drill.id] || Dumbbell;
  const img = drillImg(drill.id);
  const tierPct = attrTierRatio(value, ATTRIBUTE_MAX) * 100;

  useEffect(() => {
    if (value > prevValueRef.current) setGainKey(Date.now());
    prevValueRef.current = value;
  }, [value]);
  useEffect(() => {
    if (!gainKey) return;
    const tm = setTimeout(() => setGainKey(null), 1100);
    return () => clearTimeout(tm);
  }, [gainKey]);
  useEffect(() => {
    if (error) setShakeNonce(n => n + 1);
  }, [error]);

  const disabled = energy < TRAIN_ENERGY_COST || atMax;
  const status = atMax ? t("train.status.max") : value < 40 ? t("train.status.raw") : t("train.status.growing");

  return (
    <div
      key={shakeNonce}
      className={`fl-ts-card relative flex flex-col overflow-hidden rounded-xl ${error ? "fl-anim-shake" : ""} ${gainKey ? "fl-anim-ts-glow" : ""}`}
      style={{ background: TIER_DARK, border: `1px solid ${accent}33`, "--glow": accent }}
    >
      {/* photo banner */}
      <div className="relative w-full overflow-hidden" style={{ aspectRatio: "16 / 9", background: `linear-gradient(150deg, ${accent}44, ${accent}11 60%, ${TIER_DARK})` }}>
        {img && <img src={img} alt="" className="h-full w-full object-cover" loading="lazy" />}
        <div className="absolute inset-0" style={{ background: `linear-gradient(to top, ${TIER_DARK} 2%, transparent 60%)` }} />
        <div className="absolute left-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full" style={{ background: accent, color: "#0A1826" }}>
          <Icon size={16} />
        </div>
        <div className="absolute right-2.5 top-2.5 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide" style={{ background: "rgba(8,19,31,0.7)", color: accent, ...font }}>
          {status}
        </div>
      </div>

      {/* stat block */}
      <div className="flex flex-col gap-2.5 p-4 pt-3">
        <div className="flex items-end justify-between">
          <span className="text-[11px] uppercase tracking-widest" style={{ color: C.mist, ...font }}>{t(`attr.${drill.traitKey}`)}</span>
          <span className="text-[10px]" style={{ color: "rgba(255,255,255,0.35)", ...mono }}>T{attrTier(value)}</span>
        </div>
        {/* what this attribute does on match day (utils/matchSim.js) */}
        <div className="-mt-1.5 text-[11px] leading-snug" style={{ color: accent, ...font }}>{t(`attrfx.${drill.traitKey}`)}</div>
        <div className="relative text-4xl font-bold leading-none" style={{ color: C.chalk, fontVariantNumeric: "tabular-nums", ...mono }}>
          {Math.round(animatedValue)}
          {gainKey && (
            <span key={gainKey} className="fl-anim-rise pointer-events-none absolute -top-1 left-full ml-2 text-base font-bold" style={{ color: accent, ...mono }}>
              +1
            </span>
          )}
        </div>

        <div>
          <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: "rgba(255,255,255,0.08)" }}>
            <div
              className="h-full rounded-full"
              style={{ width: `${tierPct}%`, background: accent, transition: `width ${DUR.slow}ms ${EASE.out}` }}
            />
          </div>
          <div className="mt-1 flex justify-between text-[10px]" style={{ color: "rgba(255,255,255,0.4)", ...mono }}>
            <span>{value} / {ATTRIBUTE_MAX}</span>
            <span>+1 · {TRAIN_ENERGY_COST} EN</span>
          </div>
        </div>

        <button
          onClick={onTrain}
          disabled={disabled}
          className="relative mt-1 flex h-9 items-center justify-center gap-2 overflow-hidden rounded-lg text-[11px] font-bold uppercase tracking-wide transition-opacity disabled:opacity-30 active:scale-[0.98]"
          style={{ background: atMax ? C.turf : accent, color: "#0A1826", ...font }}
        >
          {busy && (
            <span className="fl-anim-charge pointer-events-none absolute inset-y-0 left-0 w-1/2" style={{ background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.6), transparent)" }} />
          )}
          {busy ? <RefreshCw size={13} className="animate-spin" /> : atMax ? <Check size={13} /> : <Play size={12} />}
          {atMax ? t("train.status.max") : t("train.trainAction")}
        </button>

        {error && <div className="text-[11px]" style={{ color: "#F5A9A0", ...font }}>{error}</div>}
      </div>
    </div>
  );
}

function Training({ user, progression, onUpdate, onNavigate }) {
  const { t } = useI18n();
  const [rowErrors, setRowErrors] = useState({});
  const [muted, toggleMuted] = useSoundMuted();
  const reducedMotion = useReducedMotion();
  const [activeDrill, setActiveDrill] = useState(null); // drill whose timing mini-game is open
  const [quick, setQuick] = useState(() => { try { return localStorage.getItem("fl_quick_train") === "1"; } catch { return false; } });
  const toggleQuick = () => setQuick(q => { try { localStorage.setItem("fl_quick_train", q ? "0" : "1"); } catch { /* storage blocked */ } return !q; });
  const [levelUp, setLevelUp] = useState(null);       // { level, accent }
  const [daily, setDaily] = useState(readDailyCount);
  const [pendingCount, setPendingCount] = useState({}); // field -> in-flight optimistic +1s
  const queueRef = useRef([]);
  const runningRef = useRef(false);
  const beforeLevelRef = useRef({});                  // key -> level before the queued call (level-up detection)

  const lvl = progression?.level ?? user.level;
  const levelRef = useRef(lvl);
  useEffect(() => { levelRef.current = lvl; }, [lvl]);

  const applyPending = useCallback((field, delta) => {
    setPendingCount(prev => {
      const n = { ...prev };
      n[field] = Math.max(0, (n[field] || 0) + delta);
      if (!n[field]) delete n[field];
      return n;
    });
  }, []);

  // Optimistic view — every value on the page reflects the clicks already made,
  // before the server has confirmed them. The server stays the source of truth
  // and reconciles on each response (or reverts the delta on error).
  const pendingTotal = Object.values(pendingCount).reduce((a, b) => a + b, 0);
  const dispValue = (field) => Math.min(ATTRIBUTE_MAX, (user[field] || 0) + (pendingCount[field] || 0));
  const dispEnergy = Math.max(0, user.energy - TRAIN_ENERGY_COST * pendingTotal);
  const xpInto = progression?.xpIntoLevel ?? 0;
  const xpNext = progression?.xpForNextLevel ?? null;
  const dispXpInto = xpNext ? Math.min(xpNext, xpInto + TRAIN_XP_GAIN * pendingTotal) : xpInto;
  const dispRatio = xpNext ? Math.min(1, dispXpInto / xpNext) : 1;
  const avg = Math.round(DRILLS.reduce((s, d) => s + dispValue(d.field), 0) / DRILLS.length);
  let weak = null;
  for (const d of DRILLS) {
    const v = dispValue(d.field);
    if (!weak || v < weak.value) weak = { drill: d, value: v };
  }
  const tierName = t(`train.tier${prestigeTier(lvl)}`);

  // The queue keeps the API calls serialized (so the server applies them in
  // order) — but the click handler never awaits it, so the UI is never blocked.
  const processQueue = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    while (queueRef.current.length) {
      const { key, field, quality } = queueRef.current.shift();
      const before = beforeLevelRef.current[key];
      try {
        const { user: u, progression: p } = await api.train(key, quality || undefined);
        onUpdate(u, p);                 // server truth replaces the optimistic value…
        applyPending(field, -1);        // …and the matching pending +1 is retired
        setRowErrors(prev => (prev[key] ? { ...prev, [key]: null } : prev));
        if (p && before != null && p.level > before) {
          const d = DRILLS.find(x => x.traitKey === key);
          setLevelUp(prev => prev || { level: p.level, accent: d ? d.accentColor : C.amber });
          playSound("levelUp");
        }
      } catch (e) {
        applyPending(field, -1);        // revert the optimistic bump
        setDaily(prev => { const n = Math.max(0, prev - 1); writeDailyCount(n); return n; });
        setRowErrors(prev => ({ ...prev, [key]: e.message }));
      }
    }
    runningRef.current = false;
  }, [onUpdate, applyPending]);

  // `quality` ("perfect" | "good") comes from the timing mini-game and earns
  // bonus XP; `silent` skips the click when the mini-game already made a sound.
  const trainOne = useCallback((drill, quality = null, silent = false) => {
    const { field, traitKey: key } = drill;
    if ((user[field] || 0) + (pendingCount[field] || 0) >= ATTRIBUTE_MAX) return;
    if (dispEnergy < TRAIN_ENERGY_COST) { playSound("denied"); return; }
    if (!silent) playSound("train");
    setRowErrors(prev => (prev[key] ? { ...prev, [key]: null } : prev));
    beforeLevelRef.current[key] = levelRef.current;
    applyPending(field, +1);                                   // visuals happen now…
    setDaily(prev => { const n = prev + 1; writeDailyCount(n); return n; });
    queueRef.current.push({ key, field, quality });
    processQueue();                                            // …request goes out after
  }, [user, pendingCount, dispEnergy, applyPending, processQueue]);

  const lowEnergy = dispEnergy < TRAIN_ENERGY_COST;

  // A click on a drill opens the timing mini-game — unless the player chose
  // quick mode (or asked the OS for reduced motion), where it trains directly.
  const startDrill = (drill) => {
    if (quick || reducedMotion) { trainOne(drill); return; }
    if ((user[drill.field] || 0) + (pendingCount[drill.field] || 0) >= ATTRIBUTE_MAX) return;
    if (lowEnergy) { playSound("denied"); return; }
    setActiveDrill(drill);
  };

  return (
    <div className="flex flex-col gap-6">
      <SectionTitle eyebrow={t("train.eyebrow")} title={t("nav.training")} />

      <div className="rounded-2xl p-5 sm:p-7" style={PANEL_DARK}>
        {/* header row */}
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="flex items-center gap-4 rounded-xl p-4" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}>
            <LevelRing level={lvl} ratio={dispRatio} />
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-widest" style={{ color: C.mist, ...font }}>{t("train.generalLevel")}</div>
              <div className="text-lg font-bold uppercase" style={{ color: C.chalk, ...font }}>{tierName}</div>
              <div className="text-xs" style={{ color: "rgba(255,255,255,0.5)", ...mono }}>{dispXpInto} / {xpNext ?? "—"} XP</div>
              {xpNext != null && (
                <div className="mt-0.5 text-[11px] font-bold" style={{ color: C.amber, ...font }}>
                  {t("train.xpToNext").replace("{n}", String(Math.max(0, xpNext - dispXpInto)))}
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl p-4" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}>
            <div className="mb-2 flex items-baseline justify-between">
              <span className="text-[10px] uppercase tracking-widest" style={{ color: C.mist, ...font }}>{t("dash.energy")}</span>
              <span className="text-xl font-bold" style={{ color: C.chalk, fontVariantNumeric: "tabular-nums", ...mono }}>{dispEnergy}<span className="text-xs" style={{ color: "rgba(255,255,255,0.4)" }}>/100</span></span>
            </div>
            <EnergyMeter energy={dispEnergy} accent={C.turf} />
            <p className="mt-2 text-[11px]" style={{ color: "rgba(255,255,255,0.45)", ...font }}>{t("train.costNote")}</p>
            <p className="mt-1 text-[11px]" style={{ color: dispEnergy < 60 ? C.amber : "rgba(255,255,255,0.45)", ...font }}>{t("train.fitnessNote")}</p>
          </div>

          <div className="rounded-xl p-4" style={{ background: "rgba(255,255,255,0.03)", border: `1px solid ${C.amber}33` }}>
            <div className="text-[10px] uppercase tracking-widest" style={{ color: C.amber, ...font }}>{t("train.coachTip")}</div>
            <p className="mt-1 text-sm leading-snug" style={{ color: "rgba(255,255,255,0.8)", ...font }}>{t("train.tipBody")}</p>
            {weak && (
              <div className="mt-2 text-[11px] font-bold" style={{ color: weak.drill.accentColor, ...font }}>
                {t("train.priority").replace("{a}", t(`attr.${weak.drill.traitKey}`)).replace("{v}", String(weak.value))}
              </div>
            )}
          </div>
        </div>

        {/* daily objective */}
        <div className="mt-4 flex items-center gap-4 rounded-xl px-4 py-3" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}>
          <span className="text-[10px] uppercase tracking-widest" style={{ color: C.amber, ...font }}>{t("train.dailyGoal")}</span>
          <div className="h-2 flex-1 overflow-hidden rounded-full" style={{ background: "rgba(255,255,255,0.08)" }}>
            <div className="h-full rounded-full" style={{ width: `${Math.min(100, (daily / DAILY_TARGET) * 100)}%`, background: `linear-gradient(90deg, ${C.amber}, ${C.amberDeep})`, transition: `width ${DUR.slow}ms ${EASE.out}` }} />
          </div>
          <span className="text-[11px]" style={{ color: "rgba(255,255,255,0.55)", ...mono }}>
            {Math.min(daily, DAILY_TARGET)} / {DAILY_TARGET} {t("train.drillsShort")}
          </span>
        </div>

        {/* drills */}
        <div className="mb-4 mt-7 flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
          <h3 className="text-xl font-bold uppercase" style={{ color: C.chalk, ...font, letterSpacing: 0.5 }}>{t("train.drillsTitle")}</h3>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="text-[11px] uppercase tracking-widest" style={{ color: C.mist, ...font }}>{t("train.avgOverall")} {avg}</span>
            <button
              onClick={toggleQuick}
              className="rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider"
              style={{ background: quick ? C.amber : "rgba(255,255,255,0.08)", color: quick ? C.ink : C.mist, ...font }}
              title={t("train.quickHint")}
              aria-pressed={quick}
            >
              {t("train.quick")}
            </button>
            <button
              onClick={toggleMuted}
              className="flex h-8 w-8 items-center justify-center rounded-full"
              style={{ background: "rgba(255,255,255,0.08)", color: muted ? "rgba(255,255,255,0.4)" : C.chalk }}
              title={t(muted ? "md.soundOff" : "md.soundOn")}
              aria-label={t(muted ? "md.soundOff" : "md.soundOn")}
              aria-pressed={!muted}
            >
              {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
            </button>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {DRILLS.map(drill => (
            <DrillCard
              key={drill.id}
              drill={drill}
              value={dispValue(drill.field)}
              energy={dispEnergy}
              busy={(pendingCount[drill.field] || 0) > 0}
              error={rowErrors[drill.traitKey]}
              onTrain={() => startDrill(drill)}
            />
          ))}
        </div>

        <TraitsPanel user={user} level={lvl} onUserUpdated={(u) => onUpdate(u, progression)} />

        {lowEnergy && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3" style={{ background: "rgba(196,72,60,0.12)", border: `1px solid ${C.red}44` }}>
            <p className="text-xs" style={{ color: "rgba(255,255,255,0.7)", ...font }}>{t("train.costNote")}</p>
            {onNavigate && (
              <button onClick={() => onNavigate("shop")} className="text-xs font-bold uppercase" style={{ color: C.amber, ...font }}>
                {t("page.shop")}
              </button>
            )}
          </div>
        )}
      </div>

      {activeDrill && (
        <TimingDrill
          drill={activeDrill}
          value={dispValue(activeDrill.field)}
          label={t(`attr.${activeDrill.traitKey}`)}
          onCancel={() => setActiveDrill(null)}
          onResult={(quality) => {
            const drill = activeDrill;
            setActiveDrill(null);
            trainOne(drill, quality === "miss" ? null : quality, true);
          }}
        />
      )}

      {levelUp && (
        <React.Suspense fallback={null}>
          <LevelUpBurst
            level={levelUp.level}
            accent={levelUp.accent}
            labels={{ levelUp: t("train.levelUp") }}
            onDone={() => setLevelUp(null)}
          />
        </React.Suspense>
      )}
    </div>
  );
}

export default Training;
