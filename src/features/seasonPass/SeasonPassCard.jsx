import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { api } from "../../lib/api";
import { C, font, mono } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import SeasonPassBadge from "./SeasonPassBadge.jsx";
import passPointsIcon from "../../img_background/pass_points.webp";

/* ---------------------------------------------------------
   Dashboard teaser for the Season Pass: level, progress to the next
   level, today's points and how many levels wait to be collected.
   Hidden when there is no running pass.
--------------------------------------------------------- */
export default function SeasonPassCard({ onOpen }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);

  useEffect(() => { api.getSeasonPass().then(setData).catch(() => {}); }, []);

  const pass = data?.pass;
  if (!pass || pass.status !== "ACTIVE") return null;
  const { ppPerLevel, levelCount } = data.rules;
  const done = pass.level >= levelCount;
  const into = pass.points - pass.level * ppPerLevel;
  const pct = done ? 100 : (into / ppPerLevel) * 100;

  return (
    <div className="rounded-xl overflow-hidden" style={{ border: `1px solid ${C.line}`, boxShadow: "0 1px 2px rgba(11,20,32,0.04)" }}>
      <button onClick={onOpen} className="w-full text-left p-5 flex items-center gap-4"
        style={{ background: "linear-gradient(120deg, #0B1420 0%, #2A0E12 60%, #5A1414 100%)" }}>
        <SeasonPassBadge season={pass.seasonNumber} width={58}
          style={{ filter: done ? "none" : "grayscale(0.8) brightness(0.75)" }} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-widest" style={{ color: C.amber, ...font }}>{t("sp.title")}</span>
            {pass.unclaimed > 0 && (
              <span className="fl-anim-pop text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: C.amber, color: C.ink, ...mono }}>
                {t("sp.cardReady", { n: pass.unclaimed })}
              </span>
            )}
          </div>
          <div className="text-lg font-bold" style={{ color: C.chalk, ...mono }}>{t("sp.levelOf", { n: pass.level, total: levelCount })}</div>
          <div className="mt-1.5 rounded-full overflow-hidden" style={{ height: 6, background: "rgba(245,247,242,0.15)" }}>
            <div className="h-full rounded-full" style={{ width: `${pct}%`, background: C.amber }} />
          </div>
          <div className="flex items-center justify-between mt-1.5 text-[10px]" style={{ color: "rgba(245,247,242,0.75)", ...font }}>
            <span className="inline-flex items-center gap-1">{t("sp.today", { n: pass.today }).replace(/\s*PP(?![A-Za-z])/, "")} <img src={passPointsIcon} alt="PP" style={{ width: 18, height: 14 }} /></span>
            <span className="inline-flex items-center gap-0.5 font-bold uppercase" style={{ color: C.amber }}>{t("sp.cardOpen")} <ChevronRight size={12} /></span>
          </div>
        </div>
      </button>
    </div>
  );
}
