import { useEffect, useState } from "react";
import { Gauge, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { api } from "../../lib/api";
import { C, font, mono, Card, fmtCompact, fmtDateShort } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";

/* ---------------------------------------------------------
   MANAGER AUTHORITY — 0-100 score (authorityService.js).
   Tiers: CRISIS < 20 ≤ SHAKY < 40 ≤ STABLE < 70 ≤ HIGH.
   Colour carries the tier, but the tier name is always
   printed next to it, so it is never colour-alone.
--------------------------------------------------------- */

export const AUTH_TIER_COLOR = { HIGH: C.turf, STABLE: "#3A5A8C", SHAKY: C.amberDeep, CRISIS: C.red };

export function authorityTier(v) {
  if (v >= 70) return "HIGH";
  if (v >= 40) return "STABLE";
  if (v >= 20) return "SHAKY";
  return "CRISIS";
}

/** Horizontal meter with the 20 / 40 / 70 thresholds marked. */
export function AuthorityMeter({ value, height = 10 }) {
  const tier = authorityTier(value);
  return (
    <div className="relative" style={{ height: height + 14 }}>
      <div className="absolute left-0 right-0 top-0 rounded-full overflow-hidden" style={{ height, background: "#E4E7E0" }}>
        <div className="h-full rounded-full" style={{ width: `${Math.max(2, value)}%`, background: AUTH_TIER_COLOR[tier], transition: "width .5s cubic-bezier(.22,1,.36,1)" }} />
      </div>
      {[20, 40, 70].map(x => (
        <div key={x} className="absolute top-0" style={{ left: `${x}%` }}>
          <div style={{ width: 2, height, background: C.paper, transform: "translateX(-1px)" }} />
          <div className="text-[10px] -translate-x-1/2 mt-0.5" style={{ color: C.slate, ...mono }}>{x}</div>
        </div>
      ))}
    </div>
  );
}

function DeltaIcon({ d }) {
  if (d > 0) return <TrendingUp size={14} color={C.turf} />;
  if (d < 0) return <TrendingDown size={14} color={C.red} />;
  return <Minus size={14} color={C.slate} />;
}

/**
 * Full card for the manager panel / club page. Loads its own data.
 * `compact` hides the history list (club page sidebar use).
 */
export function AuthorityCard({ teamId, compact = false, refreshKey }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!teamId) return;
    api.getTeamAuthority(teamId).then(({ authority }) => setData(authority)).catch(() => setData(null));
  }, [teamId, refreshKey]);

  if (!data || !data.manager) return null;
  const tier = data.tier;
  const color = AUTH_TIER_COLOR[tier];

  const reasonText = (l) => {
    const label = l.reason === "SEASON_BONUS" ? fmtCompact(Number(l.label) || 0) : (l.label || "—");
    const s = t(`auth.reason.${l.reason}`, { label });
    return s === `auth.reason.${l.reason}` ? l.reason : s;
  };

  return (
    <Card>
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-2">
          <Gauge size={18} color={color} />
          <h3 className="font-bold uppercase text-sm" style={{ color: C.ink, ...font }}>{t("auth.title")}</h3>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-bold leading-none" style={{ color: C.ink, ...mono }}>{data.value}</span>
          <span className="text-xs" style={{ color: C.slate, ...mono }}>/100</span>
          <span className="ml-1 px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wide" style={{ background: `${color}1A`, color, ...font }}>
            {t(`auth.tier.${tier}`)}
          </span>
        </div>
      </div>

      <div className="mt-4"><AuthorityMeter value={data.value} /></div>

      <p className="text-sm mt-2" style={{ color: C.ink, ...font }}>{t(`auth.effect.${tier}`)}</p>
      <p className="text-xs mt-1" style={{ color: C.slate, ...font }}>{t("auth.howTo")}</p>

      {!compact && (
        <div className="mt-4 pt-3" style={{ borderTop: `1px solid ${C.line}` }}>
          <div className="text-[11px] font-bold uppercase tracking-widest mb-2" style={{ color: C.slate, ...font }}>{t("auth.history")}</div>
          {data.log.length === 0 && <p className="text-sm" style={{ color: C.slate, ...font }}>{t("auth.noHistory")}</p>}
          <ul className="flex flex-col">
            {data.log.slice(0, 8).map(l => (
              <li key={l.id} className="flex items-center gap-2 py-1.5 text-sm" style={{ borderBottom: `1px solid ${C.line}` }}>
                <DeltaIcon d={l.delta} />
                <span className="flex-1 min-w-0 truncate" style={{ color: C.ink, ...font }}>{reasonText(l)}</span>
                <span className="font-bold w-10 text-right" style={{ color: l.delta > 0 ? C.turf : l.delta < 0 ? C.red : C.slate, ...mono }}>
                  {l.delta > 0 ? `+${l.delta}` : l.delta === 0 ? "·" : `−${Math.abs(l.delta)}`}
                </span>
                <span className="text-xs w-12 text-right" style={{ color: C.slate, ...mono }}>{l.value}</span>
                <span className="text-xs w-14 text-right hidden sm:inline" style={{ color: C.slate, ...mono }}>{fmtDateShort(l.createdAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
