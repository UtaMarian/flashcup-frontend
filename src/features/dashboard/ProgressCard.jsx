import { Dumbbell, ChevronRight } from "lucide-react";
import { C, font, mono, LevelBadge, ResourceIcon, RESOURCE_ICON } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";

/* ---------------------------------------------------------
   PROGRESS (dashboard rail) — the player's level and energy at a
   glance, and what they can do with them right now.

   XP: level badge + a thick bar with the XP still missing.
   Energy: one segment per training session it pays for (10 EN
   each, like TrainingPage), so "3 trainings left" is visible
   without reading numbers. The CTA goes to training.
--------------------------------------------------------- */

const TRAIN_ENERGY_COST = 10;
const MAX_ENERGY = 100;

export default function ProgressCard({ user, progression, onTrain }) {
  const { t } = useI18n();
  const level = progression?.level ?? user.level;
  const into = progression?.xpIntoLevel ?? 0;
  const need = progression?.xpForNextLevel ?? null;
  const pct = need ? Math.min(100, (into / need) * 100) : 100;
  const energy = Math.max(0, user.energy ?? 0);
  const sessions = Math.floor(energy / TRAIN_ENERGY_COST);
  const segments = Math.max(MAX_ENERGY, energy) / TRAIN_ENERGY_COST;

  return (
    <div className="rounded-xl bg-white overflow-hidden" style={{ border: `1px solid ${C.line}`, boxShadow: "0 1px 2px rgba(11,20,32,0.04)" }}>
      <div className="px-5 pt-5 pb-4">
        <h2 className="text-lg font-bold uppercase tracking-wide mb-4" style={{ color: C.ink, ...font }}>{t("dash.progress")}</h2>

        {/* XP */}
        <div className="flex items-center gap-3.5">
          <LevelBadge level={level} size={54} />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-base font-bold" style={{ color: C.ink, ...font }}>{t("dash.levelN", { n: level })}</span>
              <span className="text-[11px] tabular-nums" style={{ color: C.slate, ...mono }}>
                {into.toLocaleString()}{need ? ` / ${need.toLocaleString()} XP` : " XP"}
              </span>
            </div>
            <div className="mt-1.5 h-2.5 rounded-full overflow-hidden" style={{ background: "#EEF1EC" }}>
              <div className="h-full rounded-full" style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${C.amber}, ${C.amberDeep})`, transition: "width 500ms cubic-bezier(.22,1,.36,1)" }} />
            </div>
            <div className="mt-1 text-[11px]" style={{ color: C.slate, ...font }}>
              {need ? t("dash.xpToNext", { n: (need - into).toLocaleString(), next: level + 1 }) : t("dash.maxLevel")}
            </div>
          </div>
        </div>

        {/* Energy */}
        <div className="mt-5">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 text-sm font-bold" style={{ color: C.ink, ...font }}>
              <ResourceIcon cell={RESOURCE_ICON.ENERGY} size={18} /> {t("dash.energy")}
            </span>
            <span className="text-[11px] tabular-nums" style={{ color: C.slate, ...mono }}>{energy} / {MAX_ENERGY}</span>
          </div>
          <div className="flex gap-1" aria-hidden="true">
            {Array.from({ length: segments }, (_, i) => {
              const fill = Math.max(0, Math.min(1, (energy - i * TRAIN_ENERGY_COST) / TRAIN_ENERGY_COST));
              return (
                <span key={i} className="flex-1 h-2.5 rounded-sm overflow-hidden" style={{ background: "#EEF1EC" }}>
                  <span className="block h-full" style={{ width: `${fill * 100}%`, background: fill === 1 ? C.turf : "#8FCBA5" }} />
                </span>
              );
            })}
          </div>
          <div className="mt-1 text-[11px]" style={{ color: sessions ? C.turf : C.slate, ...font, fontWeight: sessions ? 700 : 400 }}>
            {sessions ? t("dash.trainingsLeft", { n: sessions }) : t("dash.noTrainings")}
          </div>
        </div>
      </div>

      <button type="button" onClick={onTrain}
        className="w-full flex items-center justify-between gap-2 px-5 py-3 text-sm font-bold uppercase tracking-wide transition-colors hover:brightness-110"
        style={{ background: C.turf, color: "#fff", ...font }}>
        <span className="inline-flex items-center gap-2"><Dumbbell size={16} /> {t("dash.goTraining")}</span>
        <ChevronRight size={16} />
      </button>
    </div>
  );
}
