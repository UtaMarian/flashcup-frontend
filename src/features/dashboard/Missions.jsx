import React, { useState, useEffect, useCallback } from "react";
import { Check, Target } from "lucide-react";
import { api } from "../../lib/api";
import { playSound } from "../../lib/sound";
import { C, font, mono, Card, SectionTitle, ResourceIcon, RESOURCE_ICON, fmtCompact, useCountdown, Skeleton } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";

/* ---------------------------------------------------------
   MISSIONS — daily + weekly goals with a claimable reward.
   GET /api/missions/me, POST /api/missions/:key/claim.
   Progress is tracked on the server as the player trains,
   bets, builds choreographies, plays matches (missionsService).
--------------------------------------------------------- */

function RewardChips({ reward }) {
  const chip = (cell, value) => (
    <span className="inline-flex items-center gap-0.5 text-[11px] font-bold" style={{ color: C.ink, ...mono }}>
      +{fmtCompact(value)} <ResourceIcon cell={cell} size={12} />
    </span>
  );
  return (
    <span className="inline-flex items-center gap-2">
      {reward.cash ? chip(RESOURCE_ICON.CASH, reward.cash) : null}
      {reward.tokens ? chip(RESOURCE_ICON.TOKENS, reward.tokens) : null}
      {reward.energy ? chip(RESOURCE_ICON.ENERGY, reward.energy) : null}
    </span>
  );
}

function MissionRow({ mission, busy, onClaim }) {
  const { t } = useI18n();
  const pct = Math.min(100, (mission.progress / mission.target) * 100);
  const claimable = mission.done && !mission.claimed;
  const label = t(`mis.${mission.key}`, { n: mission.target });
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="flex items-center gap-3" style={{ opacity: mission.claimed ? 0.55 : 1 }}>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          {/* Long mission names are truncated; hover (or tap, on touch screens)
              wraps them so the full text is readable, and `title` gives a tooltip. */}
          <span
            title={label}
            onClick={() => setExpanded((v) => !v)}
            className={`text-sm font-semibold min-w-0 cursor-default ${expanded ? "whitespace-normal break-words" : "truncate hover:whitespace-normal hover:break-words"}`}
            style={{ color: C.ink, ...font }}
          >
            {label}
          </span>
          <span className="text-[11px] shrink-0" style={{ color: C.slate, ...mono }}>{mission.progress}/{mission.target}</span>
        </div>
        <div className="mt-1 h-1.5 rounded-full overflow-hidden" style={{ background: "#E4E7E0" }}>
          <div className="h-full rounded-full" style={{ width: `${pct}%`, background: mission.done ? C.turf : C.amber, transition: "width 320ms cubic-bezier(.22,1,.36,1)" }} />
        </div>
      </div>
      {mission.claimed ? (
        <span className="shrink-0 inline-flex items-center justify-center rounded-full" style={{ width: 26, height: 26, background: "#E4F1E9" }}>
          <Check size={14} color={C.turf} strokeWidth={3} />
        </span>
      ) : claimable ? (
        <button
          onClick={() => onClaim(mission.key)}
          disabled={busy}
          className="fl-anim-pop shrink-0 px-3 py-1.5 rounded-md text-xs font-bold uppercase disabled:opacity-50"
          style={{ background: C.turf, color: C.chalk, ...font }}
        >
          {t("mis.claim")}
        </button>
      ) : (
        <span className="shrink-0"><RewardChips reward={mission.reward} /></span>
      )}
    </div>
  );
}

function MissionGroup({ title, group, busyKey, onClaim }) {
  const { t } = useI18n();
  const left = useCountdown(group.endsAt, { tickMs: 30000 });
  return (
    <div>
      <div className="flex items-baseline justify-between mb-2.5">
        <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: C.slate, ...font }}>{title}</span>
        <span className="text-[10px]" style={{ color: C.slate, ...mono }}>{t("mis.resetsIn", { time: left.label })}</span>
      </div>
      <div className="flex flex-col gap-3">
        {group.missions.map(m => (
          <MissionRow key={m.key} mission={m} busy={busyKey === m.key} onClaim={onClaim} />
        ))}
      </div>
    </div>
  );
}

export default function MissionsCard({ onUserChanged }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [busyKey, setBusyKey] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api.getMissions().then(setData).catch(e => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const claim = async (key) => {
    setBusyKey(key);
    setError("");
    try {
      await api.claimMission(key);
      playSound("perfect");
      load();
      onUserChanged?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyKey(null);
    }
  };

  const ready = data ? [...data.daily.missions, ...data.weekly.missions].filter(m => m.done && !m.claimed).length : 0;

  return (
    <Card>
      <SectionTitle
        title={t("mis.title")}
        right={ready > 0 ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase" style={{ background: "#E4F1E9", color: C.turf, ...font }}>
            <Target size={11} /> {t("mis.ready", { n: ready })}
          </span>
        ) : null}
      />
      {error && <p className="text-xs mb-2" style={{ color: C.red, ...font }}>{error}</p>}
      {!data ? (
        <div className="flex flex-col gap-3">
          {[0, 1, 2, 3].map(i => <Skeleton key={i} h={30} />)}
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <MissionGroup title={t("mis.daily")} group={data.daily} busyKey={busyKey} onClaim={claim} />
          <div style={{ borderTop: `1px solid ${C.line}` }} />
          <MissionGroup title={t("mis.weekly")} group={data.weekly} busyKey={busyKey} onClaim={claim} />
        </div>
      )}
    </Card>
  );
}
