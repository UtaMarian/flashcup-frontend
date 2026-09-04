import React, { useState, useEffect, useCallback } from "react";
import { Shirt, AlertTriangle, X } from "lucide-react";
import { api } from "./lib/api";
import {
  C, font, mono, positionGroup, PositionBadge, positionColor,
  Card, Pill, Dropdown, PrimaryButton, ErrorNote, SuccessNote,
  FORMATIONS, TACTIC_STYLE_LABELS, TACTIC_MARKING_LABELS, TACTIC_PRESSING_LABELS, Loader,
} from "./ui.jsx";
import { useI18n } from "./i18n.jsx";

function flattenFormation(formation) {
  return FORMATIONS[formation].flat();
}

/* ---------------------------------------------------------
   PRIM 11 — formation picker + interactive pitch + tactics.
   GET/PUT /api/manager/lineup, GET /api/teams/:id/profile (squad pool).
--------------------------------------------------------- */
export default function Lineup({ team }) {
  const { t } = useI18n();
  const TAC_STYLE_LBL = Object.fromEntries(Object.keys(TACTIC_STYLE_LABELS).map(k => [k, t(`tac.style.${k}`)]));
  const TAC_MARK_LBL = Object.fromEntries(Object.keys(TACTIC_MARKING_LABELS).map(k => [k, t(`tac.mark.${k}`)]));
  const TAC_PRESS_LBL = Object.fromEntries(Object.keys(TACTIC_PRESSING_LABELS).map(k => [k, t(`tac.press.${k}`)]));
  const [loading, setLoading] = useState(true);
  const [formation, setFormation] = useState("4-4-2");
  const [slots, setSlots] = useState([]); // [{ position, playerId }]
  const [style, setStyle] = useState("ECHILIBRAT");
  const [marking, setMarking] = useState("ZONAL");
  const [pressing, setPressing] = useState("MEDIU");
  const [squad, setSquad] = useState([]);
  const [openSlot, setOpenSlot] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const load = useCallback(() => {
    if (!team?.id) return;
    setLoading(true);
    setError("");
    Promise.all([api.getLineup(), api.getTeamProfile(team.id)])
      .then(([lineupRes, profileRes]) => {
        setFormation(lineupRes.lineup.formation);
        setSlots(lineupRes.lineup.slots.map(s => ({ position: s.position, playerId: s.player?.id || null })));
        setStyle(lineupRes.lineup.style);
        setMarking(lineupRes.lineup.marking);
        setPressing(lineupRes.lineup.pressing);
        setSquad(profileRes.squad.filter(p => p.role === "PLAYER" || p.role === "MANAGER"));
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [team?.id]);

  useEffect(load, [load]);

  const changeFormation = (next) => {
    setFormation(next);
    setSlots(flattenFormation(next).map(position => ({ position, playerId: null })));
    setOpenSlot(null);
  };

  const assign = (slotIndex, playerId) => {
    setSlots(prev => prev.map((s, i) => {
      if (i === slotIndex) return { ...s, playerId };
      if (playerId && s.playerId === playerId) return { ...s, playerId: null }; // auto-vacate elsewhere
      return s;
    }));
    setOpenSlot(null);
  };

  const clearSlot = (slotIndex) => {
    setSlots(prev => prev.map((s, i) => i === slotIndex ? { ...s, playerId: null } : s));
    setOpenSlot(null);
  };

  const save = async () => {
    setSaving(true);
    setError("");
    setSuccess(false);
    try {
      await api.saveLineup({ formation, playerIds: slots.map(s => s.playerId), style, marking, pressing });
      setSuccess(true);
      setTimeout(() => setSuccess(false), 2500);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  if (!team) return null;
  if (loading) return <Card><Loader /></Card>;

  const playerById = Object.fromEntries(squad.map(p => [p.id, p]));
  const usedIds = new Set(slots.map(s => s.playerId).filter(Boolean));
  const bench = squad.filter(p => !usedIds.has(p.id));

  let cursor = 0;
  const rows = FORMATIONS[formation].map(row => {
    const rowSlots = row.map((pos, i) => ({ slotIndex: cursor + i, position: pos }));
    cursor += row.length;
    return rowSlots;
  });

  return (
    <Card>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <h3 className="font-bold uppercase text-sm" style={{ color: C.ink, ...font }}>{t("lu.title")}</h3>
        <div className="flex items-center gap-3">
          <Dropdown value={formation} options={Object.keys(FORMATIONS)} onChange={changeFormation} />
          <PrimaryButton onClick={save} disabled={saving}>{saving ? t("lu.saving") : t("lu.save")}</PrimaryButton>
        </div>
      </div>

      {error && <div className="mb-3"><ErrorNote>{error}</ErrorNote></div>}
      {success && <div className="mb-3"><SuccessNote>{t("lu.saved")}</SuccessNote></div>}

      <div className="flex flex-col gap-6">
        <div
          className="relative w-full rounded-xl flex flex-col-reverse justify-around py-4"
          style={{ background: `linear-gradient(180deg, ${C.pitch}, ${C.pitchDeep})`, aspectRatio: "16/12" }}
        >
          <div className="absolute inset-0 opacity-20 pointer-events-none rounded-xl overflow-hidden" style={{ border: "2px solid #fff", margin: 16 }} />
          {rows.map((row, ri) => (
            <div key={ri} className="relative flex justify-center gap-4 flex-wrap px-4">
              {row.map(({ slotIndex, position }) => (
                <SlotTile
                  key={slotIndex}
                  slotIndex={slotIndex}
                  position={position}
                  player={slots[slotIndex]?.playerId ? playerById[slots[slotIndex].playerId] : null}
                  teamColor={team.color}
                  open={openSlot === slotIndex}
                  openUpward={ri < rows.length / 2}
                  onToggle={() => setOpenSlot(o => o === slotIndex ? null : slotIndex)}
                  onClear={() => clearSlot(slotIndex)}
                  candidates={squad.filter(p => !usedIds.has(p.id) || slots[slotIndex]?.playerId === p.id)}
                  onAssign={(playerId) => assign(slotIndex, playerId)}
                />
              ))}
            </div>
          ))}
        </div>

        <div>
          <h4 className="text-xs uppercase tracking-widest mb-3" style={{ color: C.slate, ...font }}>{t("lu.tactics")}</h4>
          <div className="grid sm:grid-cols-3 gap-3">
            <TacticRow label={t("lu.styleLabel")} value={style} options={TAC_STYLE_LBL} onChange={setStyle} />
            <TacticRow label={t("tac.lblMarking")} value={marking} options={TAC_MARK_LBL} onChange={setMarking} />
            <TacticRow label={t("tac.lblPressing")} value={pressing} options={TAC_PRESS_LBL} onChange={setPressing} />
          </div>
        </div>

        <div>
          <h4 className="text-xs uppercase tracking-widest mb-3" style={{ color: C.slate, ...font }}>{t("lu.bench", { n: bench.length })}</h4>
          <div className="flex flex-wrap gap-1.5">
            {bench.map(p => (
              <div key={p.id} className="flex items-center gap-2 px-2.5 py-1.5 rounded-md" style={{ background: "#F7F8F6" }}>
                <PositionBadge pos={p.position} size="xs" />
                <span className="text-xs font-semibold" style={{ color: C.ink, ...font }}>{p.firstName} {p.lastName}</span>
                <span className="text-xs" style={mono}>{p.level}</span>
              </div>
            ))}
            {bench.length === 0 && <span className="text-xs" style={{ color: C.slate, ...font }}>{t("lu.allInXI")}</span>}
          </div>
        </div>
      </div>
    </Card>
  );
}

function TacticRow({ label, value, options, onChange }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs uppercase tracking-wide" style={{ color: C.slate, ...font }}>{label}</span>
      <Dropdown value={value} options={Object.keys(options)} labels={options} onChange={onChange} />
    </div>
  );
}

function SlotTile({ slotIndex, position, player, teamColor, open, openUpward, onToggle, onClear, candidates, onAssign }) {
  const { t } = useI18n();
  const mismatched = player && player.position !== position;
  const sorted = [...candidates].sort((a, b) => {
    const aMatch = a.position === position ? 0 : 1;
    const bMatch = b.position === position ? 0 : 1;
    return aMatch - bMatch || a.lastName.localeCompare(b.lastName);
  });

  return (
    <div className="relative flex flex-col items-center gap-1">
      <button onClick={onToggle} className="relative flex flex-col items-center gap-0.5">
        <div
          className="w-10 h-10 rounded-full flex items-center justify-center"
          style={{ background: player ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.06)", border: `1.5px dashed ${player ? "transparent" : "rgba(255,255,255,0.3)"}` }}
        >
          <Shirt size={20} color={player ? positionColor(position).bg : "rgba(255,255,255,0.4)"} strokeWidth={2.2} />
        </div>
        {mismatched && (
          <div className="absolute -top-1 -right-1 w-4 h-4 rounded-full flex items-center justify-center" style={{ background: C.amber }} title={t("lu.outOfPos")}>
            <AlertTriangle size={10} color={C.ink} strokeWidth={3} />
          </div>
        )}
        {player ? (
          <>
            <span className="text-[10px] font-bold" style={{ color: C.chalk, ...font }}>{player.lastName}</span>
            <span className="flex items-center gap-0.5">
              <PositionBadge pos={position} size="xs" />
              {mismatched && <PositionBadge pos={player.position} size="xs" />}
            </span>
            <span className="text-[9px]" style={{ color: C.amber, ...mono }}>{t("stad.lvlAbbr", { n: player.level })}</span>
          </>
        ) : (
          <PositionBadge pos={position} size="xs" />
        )}
      </button>

      {open && (
        <div
          className={`absolute z-30 w-48 rounded-lg overflow-hidden ${openUpward ? "bottom-full mb-1" : "top-full mt-1"}`}
          style={{ background: C.paper, boxShadow: "0 8px 20px rgba(11,20,32,0.3)" }}
        >
          <div className="flex items-center justify-between px-3 py-2" style={{ borderBottom: `1px solid ${C.line}` }}>
            <span className="text-[10px] font-bold uppercase inline-flex items-center gap-1.5" style={{ color: C.slate, ...font }}>{t("lu.postLabel")} <PositionBadge pos={position} size="xs" /></span>
            {player && (
              <button onClick={onClear} className="flex items-center gap-1 text-[10px] font-bold uppercase" style={{ color: C.red, ...font }}>
                <X size={11} /> {t("lu.clearSlot")}
              </button>
            )}
          </div>
          <div className="max-h-52 overflow-y-auto">
            {sorted.length === 0 && <div className="px-3 py-3 text-xs" style={{ color: C.slate, ...font }}>{t("lu.noPlayer")}</div>}
            {sorted.map(p => (
              <button
                key={p.id}
                onClick={() => onAssign(p.id)}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-black/[0.03]"
              >
                <span className="text-xs font-semibold truncate" style={{ color: C.ink, ...font }}>{p.firstName} {p.lastName}</span>
                <span className="flex items-center gap-1 shrink-0">
                  <PositionBadge pos={p.position} size="xs" />
                  <span className="text-[10px] font-bold" style={{ color: C.slate, ...mono }}>{p.level}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
