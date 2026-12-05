import React, { useState, useEffect, useCallback, useRef } from "react";
import { AlertTriangle, X, GripVertical, UserMinus } from "lucide-react";
import { api } from "../../lib/api";
import {
  C, font, mono, PositionBadge,
  Card, Pill, Dropdown, PrimaryButton, ErrorNote, SuccessNote,
  FORMATIONS, TACTIC_STYLE_LABELS, TACTIC_MARKING_LABELS, TACTIC_PRESSING_LABELS, Loader,
  Jersey, PitchMarkings, Badge, normalizeTeam, fmtDateShort, tacticMatchup, FULL_FITNESS_ENERGY, PitchLevelBadge,
} from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";

/* ---------------------------------------------------------
   SCOUTING — the next opponent's last three fielded setups, and
   how the tactics currently selected in the editor fare against
   the most recent one. GET /api/manager/scouting. The matchup
   rules live in utils/tactics.js (backend) / ui.jsx tacticMatchup.
--------------------------------------------------------- */
function ScoutingPanel({ scouting, own }) {
  const { t } = useI18n();
  if (!scouting) return null;

  const label = ([kind, value]) => {
    if (kind === "style") return t(`tac.style.${value}`);
    if (kind === "press") return `${t("tac.lblPressing")} ${t(`tac.press.${value}`)}`.toLowerCase();
    return `${t("tac.lblMarking")} ${t(`tac.mark.${value}`)}`.toLowerCase();
  };

  const next = scouting.next;
  const lastSetup = scouting.recent.find(r => r.tactics)?.tactics || null;
  const verdicts = tacticMatchup(own, lastSetup);

  return (
    <div className="rounded-lg p-3.5" style={{ background: "#F7F8F6", border: `1px solid ${C.line}` }}>
      <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
        <h4 className="text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("scout.title")}</h4>
        {next ? (
          <div className="flex items-center gap-2 min-w-0">
            <Badge team={normalizeTeam(next.opponent)} size={22} />
            <span className="text-sm font-bold truncate" style={{ color: C.ink, ...font }}>{next.opponent.name}</span>
            <span className="text-[11px] whitespace-nowrap" style={{ color: C.slate, ...mono }}>
              {fmtDateShort(next.scheduledAt)} · {t(next.home ? "scout.home" : "scout.away")}
            </span>
          </div>
        ) : (
          <span className="text-xs" style={{ color: C.slate, ...font }}>{t("scout.none")}</span>
        )}
      </div>

      {next && (
        <>
          <div className="text-[10px] uppercase tracking-widest mb-1.5" style={{ color: C.slate, ...font }}>{t("scout.recent")}</div>
          {scouting.recent.length === 0 ? (
            <p className="text-xs" style={{ color: C.slate, ...font }}>{t("scout.noData")}</p>
          ) : (
            <div className="flex flex-col gap-1.5">
              {scouting.recent.map(r => (
                <div key={r.matchId} className="flex items-center gap-2 flex-wrap text-xs" style={{ color: C.ink, ...font }}>
                  <span className="w-9 shrink-0 text-center rounded-sm font-bold" style={{ background: C.ink, color: C.chalk, padding: "1px 0", ...mono }}>
                    {r.goalsFor}-{r.goalsAgainst}
                  </span>
                  <span className="truncate" style={{ color: C.slate, maxWidth: 130 }}>vs {r.against?.name || "?"}</span>
                  {r.tactics ? (
                    <span className="flex items-center gap-1 flex-wrap">
                      <Pill tone="slate">{r.tactics.formation}</Pill>
                      <Pill tone="green">{t(`tac.style.${r.tactics.style}`)}</Pill>
                      <Pill tone="slate">{t(`tac.mark.${r.tactics.marking}`)}</Pill>
                      <Pill tone="slate">{t("tac.lblPressing")}: {t(`tac.press.${r.tactics.pressing}`)}</Pill>
                    </span>
                  ) : (
                    <span style={{ color: C.slate }}>{t("scout.noLineup")}</span>
                  )}
                </div>
              ))}
            </div>
          )}

          {lastSetup && (
            <div className="mt-3 pt-3" style={{ borderTop: `1px solid ${C.line}` }}>
              <div className="text-[10px] uppercase tracking-widest mb-1.5" style={{ color: C.slate, ...font }}>{t("scout.vsLast")}</div>
              {verdicts.length === 0 ? (
                <p className="text-xs" style={{ color: C.slate, ...font }}>{t("scout.neutral")}</p>
              ) : (
                <div className="flex flex-col gap-1">
                  {verdicts.map((v, i) => (
                    <div key={i} className="flex items-start gap-1.5 text-xs font-semibold" style={{ color: v.good ? C.turf : C.red, ...font }}>
                      <span aria-hidden="true">{v.good ? "▲" : "▼"}</span>
                      <span>{t(v.good ? "scout.adv" : "scout.dis", { a: label(v.mine), b: label(v.theirs) })}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function flattenFormation(formation) {
  return FORMATIONS[formation].flat();
}

/**
 * Re-seats the current starters in a new formation instead of emptying the
 * pitch: first every slot whose position matches a starter's own position,
 * then the remaining starters fill the remaining slots in order.
 */
function reseat(nextFormation, prevSlots, playerById) {
  const positions = flattenFormation(nextFormation);
  const left = prevSlots.map(s => s.playerId).filter(Boolean);
  const out = positions.map(position => ({ position, playerId: null }));
  out.forEach((slot) => {
    const i = left.findIndex(id => playerById[id]?.position === slot.position);
    if (i >= 0) slot.playerId = left.splice(i, 1)[0];
  });
  out.forEach((slot) => { if (!slot.playerId && left.length) slot.playerId = left.shift(); });
  return out;
}

const DRAG_MIME = "application/x-flashcup-player";

/* ---------------------------------------------------------
   PRIM 11 — squad (drag source) + interactive pitch + tactics.
   GET/PUT /api/manager/lineup, GET /api/teams/:id/profile (squad pool).

   Layout: [squad | pitch] on top, tactics & roles under them, then
   `children` (authority, colours…). The squad list itself is rendered by
   the parent through `renderSquad(dnd)`, which receives everything it needs
   to make its rows draggable and to act as a "send to bench" drop zone.
--------------------------------------------------------- */
export default function Lineup({ team, renderSquad, children, view = "all" }) {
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
  const [scouting, setScouting] = useState(null);
  const [roles, setRoles] = useState({ captainId: null, penaltyTakerId: null, cornerTakerId: null });
  const [openSlot, setOpenSlot] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [savedSnap, setSavedSnap] = useState("");
  // Drag state: { playerId, fromSlot|null } while a player is being dragged.
  const [drag, setDrag] = useState(null);
  const [overSlot, setOverSlot] = useState(null);
  const [overBench, setOverBench] = useState(false);

  const snapshot = (s) => JSON.stringify(s);
  const current = { formation, playerIds: slots.map(s => s.playerId), style, marking, pressing, ...roles };
  const dirty = !loading && savedSnap !== "" && snapshot(current) !== savedSnap;

  const load = useCallback(() => {
    if (!team?.id) return;
    setLoading(true);
    setError("");
    Promise.all([api.getLineup(), api.getTeamProfile(team.id)])
      .then(([lineupRes, profileRes]) => {
        const l = lineupRes.lineup;
        const nextSlots = l.slots.map(s => ({ position: s.position, playerId: s.player?.id || null }));
        const nextRoles = { captainId: l.captainId || null, penaltyTakerId: l.penaltyTakerId || null, cornerTakerId: l.cornerTakerId || null };
        setFormation(l.formation);
        setSlots(nextSlots);
        setStyle(l.style);
        setMarking(l.marking);
        setPressing(l.pressing);
        setRoles(nextRoles);
        setSavedSnap(snapshot({ formation: l.formation, playerIds: nextSlots.map(s => s.playerId), style: l.style, marking: l.marking, pressing: l.pressing, ...nextRoles }));
        setSquad(profileRes.squad.filter(p => p.role === "PLAYER" || p.role === "MANAGER"));
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
    // Scouting is a nice-to-have next to the editor — never block it on this.
    api.getScouting().then(setScouting).catch(() => setScouting(null));
  }, [team?.id]);

  useEffect(load, [load]);

  // Close the slot menu on Escape.
  useEffect(() => {
    if (openSlot == null) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setOpenSlot(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openSlot]);

  const playerById = Object.fromEntries(squad.map(p => [p.id, p]));

  const changeFormation = (next) => {
    setFormation(next);
    setSlots(prev => reseat(next, prev, playerById));
    setOpenSlot(null);
  };

  /**
   * Put `playerId` into `target`. If the player already sits in another slot
   * the two swap places; otherwise whoever held `target` goes to the bench.
   */
  const placePlayer = (target, playerId) => {
    setSlots(prev => {
      const from = prev.findIndex(s => s.playerId === playerId);
      if (from === target) return prev;
      return prev.map((s, i) => {
        if (i === target) return { ...s, playerId };
        if (i === from) return { ...s, playerId: prev[target].playerId };
        return s;
      });
    });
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
      await api.saveLineup(current);
      setSavedSnap(snapshot(current));
      setSuccess(true);
      setTimeout(() => setSuccess(false), 2500);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  /* ---- drag & drop ---- */
  const startDrag = (e, playerId, fromSlot = null) => {
    if (!playerById[playerId]) { e.preventDefault(); return; }
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData(DRAG_MIME, playerId);
    e.dataTransfer.setData("text/plain", playerId); // Firefox needs some data to start a drag
    setDrag({ playerId, fromSlot });
    setOpenSlot(null);
  };
  const endDrag = () => { setDrag(null); setOverSlot(null); setOverBench(false); };
  const isPlayerDrag = (e) => !!drag || Array.from(e.dataTransfer?.types || []).includes(DRAG_MIME);

  const slotDropProps = (slotIndex) => ({
    onDragOver: (e) => { if (!isPlayerDrag(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (overSlot !== slotIndex) setOverSlot(slotIndex); },
    onDragLeave: () => setOverSlot(o => (o === slotIndex ? null : o)),
    onDrop: (e) => {
      e.preventDefault();
      const id = drag?.playerId || e.dataTransfer.getData(DRAG_MIME);
      if (id && playerById[id]) placePlayer(slotIndex, id);
      endDrag();
    },
  });

  const usedIds = new Set(slots.map(s => s.playerId).filter(Boolean));
  const slotOf = (id) => slots.findIndex(s => s.playerId === id);

  // Everything the parent's squad list needs to take part in drag & drop.
  const squadDnd = {
    loading,
    liveLineup: { playerIds: slots.map(s => s.playerId) },
    isStarter: (id) => usedIds.has(id),
    canDrag: (id) => !!playerById[id],
    dragging: drag,
    rowProps: (id) => (playerById[id] ? {
      draggable: true,
      onDragStart: (e) => startDrag(e, id, usedIds.has(id) ? slotOf(id) : null),
      onDragEnd: endDrag,
      style: { cursor: "grab", opacity: drag?.playerId === id ? 0.45 : 1 },
    } : {}),
    // Dropping a pitch player back on the squad list takes him out of the XI.
    dropZoneProps: {
      onDragOver: (e) => { if (drag?.fromSlot == null) return; e.preventDefault(); e.dataTransfer.dropEffect = "move"; setOverBench(true); },
      onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOverBench(false); },
      onDrop: (e) => { e.preventDefault(); if (drag?.fromSlot != null) clearSlot(drag.fromSlot); endDrag(); },
    },
    benchDropActive: drag?.fromSlot != null,
    overBench,
    removeFromXI: (id) => { const i = slotOf(id); if (i >= 0) clearSlot(i); },
  };

  if (!team) return null;

  const energyById = Object.fromEntries((scouting?.fitness || []).map(f => [f.id, f.energy]));
  // Role pickers list the eleven starters; a role whose holder has left the XI reads as unassigned.
  const starterIds = slots.map(s => s.playerId).filter(Boolean);
  const roleLabels = Object.fromEntries([["", t("lu.noRole")], ...starterIds.map(id => [id, playerById[id] ? `${playerById[id].firstName} ${playerById[id].lastName}` : "?"])]);
  const roleValue = (id) => (id && usedIds.has(id) ? id : "");
  const setRole = (key) => (id) => setRoles(r => ({ ...r, [key]: id || null }));
  const isTired = (id) => energyById[id] != null && energyById[id] < FULL_FITNESS_ENERGY;
  // Live total level of whoever is on the pitch right now (updates while editing).
  const xiLevel = starterIds.reduce((sum, id) => sum + (playerById[id]?.level || 0), 0);
  const squadLevel = squad.reduce((sum, p) => sum + (p.level || 0), 0);
  const bench = squad.filter(p => !usedIds.has(p.id)).sort((a, b) => b.level - a.level || a.lastName.localeCompare(b.lastName));

  let cursor = 0;
  const rows = (FORMATIONS[formation] || FORMATIONS["4-4-2"]).map(row => {
    const rowSlots = row.map((pos, i) => ({ slotIndex: cursor + i, position: pos }));
    cursor += row.length;
    return rowSlots;
  });

  const saveBar = (
    <div className="flex items-center gap-2">
      {dirty && <span className="text-[10px] font-bold uppercase px-2 py-1 rounded-full" style={{ background: "#FBF1DD", color: C.amberDeep, ...font }}>{t("lu.unsaved")}</span>}
      <PrimaryButton onClick={save} disabled={saving || loading}>{saving ? t("lu.saving") : t("lu.save")}</PrimaryButton>
    </div>
  );

  const pitchCard = (
    <Card>
      <div className="flex items-center justify-between mb-3 flex-wrap gap-3">
        <h3 className="font-bold uppercase text-sm" style={{ color: C.ink, ...font }}>{t("lu.pitchTitle")}</h3>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[10px] uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("lu.formation")}</span>
          <Dropdown value={formation} options={Object.keys(FORMATIONS)} onChange={changeFormation} />
          {saveBar}
        </div>
      </div>
      <p className="text-[11px] mb-3" style={{ color: C.slate, ...font }}>{t("lu.dragHint")}</p>

      {error && <div className="mb-3"><ErrorNote>{error}</ErrorNote></div>}
      {success && <div className="mb-3"><SuccessNote>{t("lu.saved")}</SuccessNote></div>}

      {loading ? <Loader /> : (
        <>
          <div
            className="relative w-full flex flex-col-reverse justify-around pt-14 pb-4"
            style={{ background: "#6aa63c", border: "1px solid #4e8a2c", borderRadius: 8, aspectRatio: "4/5" }}
            onClick={(e) => { if (e.target === e.currentTarget) setOpenSlot(null); }}
          >
            <div className="absolute inset-0 pointer-events-none rounded-lg overflow-hidden" style={{ background: "repeating-linear-gradient(180deg,#6fab40 0 9%,#649f39 9% 18%)" }} />
            <PitchMarkings />
            {/* Same total-level chip as the read-only pitch (Echipa mea), live while editing. */}
            <div title={t("lu.xiLevelTip", { n: starterIds.length, s: squadLevel })}>
              <PitchLevelBadge value={xiLevel} label={t("mt.teamRatingShort")} />
            </div>
            {rows.map((row, ri) => (
              <div key={ri} className="relative flex justify-center gap-2 sm:gap-4 px-2 sm:px-4" style={{ zIndex: row.some(s => s.slotIndex === openSlot) ? 30 : 10 }}>
                {row.map(({ slotIndex, position }) => {
                  const pid = slots[slotIndex]?.playerId;
                  return (
                    <SlotTile
                      key={slotIndex}
                      position={position}
                      player={pid ? playerById[pid] : null}
                      energy={pid ? energyById[pid] : null}
                      teamColor={team.color}
                      teamColor2={team.color2}
                      open={openSlot === slotIndex}
                      openUpward={ri >= rows.length / 2}
                      dropActive={!!drag}
                      dropOver={overSlot === slotIndex}
                      dragging={drag?.fromSlot === slotIndex}
                      dropProps={slotDropProps(slotIndex)}
                      dragProps={pid ? {
                        draggable: true,
                        onDragStart: (e) => startDrag(e, pid, slotIndex),
                        onDragEnd: endDrag,
                      } : {}}
                      onToggle={() => setOpenSlot(o => o === slotIndex ? null : slotIndex)}
                      onClose={() => setOpenSlot(null)}
                      onClear={() => clearSlot(slotIndex)}
                      benchPlayers={bench}
                      starters={slots.map((s, i) => ({ slotIndex: i, position: s.position, player: s.playerId ? playerById[s.playerId] : null }))
                        .filter(s => s.player && s.slotIndex !== slotIndex)}
                      energyById={energyById}
                      onPick={(playerId) => placePlayer(slotIndex, playerId)}
                    />
                  );
                })}
              </div>
            ))}
          </div>

          <p className="mt-2 text-[11px]" style={{ color: C.slate, ...font }}>{t("lu.fitnessNote")}</p>

          <div className="mt-4">
            <h4 className="text-xs uppercase tracking-widest mb-2" style={{ color: C.slate, ...font }}>{t("lu.bench", { n: bench.length })}</h4>
            <div className="flex flex-wrap gap-1.5">
              {bench.map(p => (
                <div
                  key={p.id}
                  draggable
                  onDragStart={(e) => startDrag(e, p.id, null)}
                  onDragEnd={endDrag}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-md select-none"
                  style={{ background: "#F7F8F6", border: `1px solid ${C.line}`, cursor: "grab", opacity: drag?.playerId === p.id ? 0.45 : 1 }}
                  title={t("lu.dragOne")}
                >
                  <GripVertical size={12} color={C.mist} />
                  <PositionBadge pos={p.position} size="xs" />
                  <span className="text-xs font-semibold" style={{ color: C.ink, ...font }}>{p.firstName} {p.lastName}</span>
                  <span className="text-xs" style={mono}>{p.level}</span>
                  {isTired(p.id) && <span className="text-[10px] font-bold" style={{ color: C.amber, ...mono }} title={t("scout.lowEnergy", { n: energyById[p.id] })}>⚡{energyById[p.id]}</span>}
                </div>
              ))}
              {bench.length === 0 && <span className="text-xs" style={{ color: C.slate, ...font }}>{t("lu.allInXI")}</span>}
            </div>
          </div>
        </>
      )}
    </Card>
  );

  const tacticsCard = !loading && (
    <Card>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <h3 className="font-bold uppercase text-sm" style={{ color: C.ink, ...font }}>{t("lu.tacticsTitle")}</h3>
        {saveBar}
      </div>
      <div className="grid sm:grid-cols-3 gap-3 mb-5">
        <TacticRow label={t("lu.styleLabel")} value={style} options={TAC_STYLE_LBL} onChange={setStyle} />
        <TacticRow label={t("tac.lblMarking")} value={marking} options={TAC_MARK_LBL} onChange={setMarking} />
        <TacticRow label={t("tac.lblPressing")} value={pressing} options={TAC_PRESS_LBL} onChange={setPressing} />
      </div>
      <h4 className="text-xs uppercase tracking-widest mb-1" style={{ color: C.slate, ...font }}>{t("lu.roles")}</h4>
      <p className="text-[11px] mb-3" style={{ color: C.slate, ...font }}>{t("lu.rolesHint")}</p>
      <div className="grid sm:grid-cols-3 gap-3 mb-5">
        <TacticRow label={t("lu.captain")} value={roleValue(roles.captainId)} options={roleLabels} onChange={setRole("captainId")} />
        <TacticRow label={t("lu.penaltyTaker")} value={roleValue(roles.penaltyTakerId)} options={roleLabels} onChange={setRole("penaltyTakerId")} />
        <TacticRow label={t("lu.cornerTaker")} value={roleValue(roles.cornerTakerId)} options={roleLabels} onChange={setRole("cornerTakerId")} />
      </div>
      <ScoutingPanel scouting={scouting} own={{ style, marking, pressing }} />
    </Card>
  );

  const showPitch = view !== "tactics";
  const showTactics = view !== "pitch";
  return (
    <div className="flex flex-col gap-6 fl-anim-tab" key={view}>
      {showPitch && (
        <div className="grid xl:grid-cols-[1.05fr_1fr] gap-6 items-start">
          {renderSquad ? renderSquad(squadDnd) : null}
          {pitchCard}
        </div>
      )}
      {showTactics && tacticsCard}
      {showTactics && children}
    </div>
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

/** One row in the slot menu: a player you can put on this post. */
function PickRow({ p, post, energy, hint, onClick }) {
  const { t } = useI18n();
  const fits = p.position === post;
  return (
    <button onClick={onClick} className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-black/5">
      <PositionBadge pos={p.position} size="xs" />
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold truncate" style={{ color: C.ink, ...font }}>{p.firstName} {p.lastName}</span>
        {hint && <span className="block text-[10px] truncate" style={{ color: C.slate, ...font }}>{hint}</span>}
      </span>
      {!fits && <AlertTriangle size={11} color={C.amberDeep} title={t("lu.outOfPos")} />}
      {energy != null && energy < FULL_FITNESS_ENERGY && <span className="text-[10px] font-bold" style={{ color: C.amberDeep, ...mono }}>⚡{energy}</span>}
      <span className="text-[10px] font-bold w-7 text-right" style={{ color: C.slate, ...mono }}>{p.level}</span>
    </button>
  );
}

function SlotTile({
  position, player, energy = null, teamColor, teamColor2, open, openUpward,
  dropActive, dropOver, dragging, dropProps, dragProps,
  onToggle, onClose, onClear, benchPlayers, starters, energyById, onPick,
}) {
  const { t } = useI18n();
  const ref = useRef(null);
  const mismatched = player && player.position !== position;

  // Click outside closes the menu.
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open, onClose]);

  // Best fits first: own position, then level.
  const byFit = (a, b) => ((a.position === position ? 0 : 1) - (b.position === position ? 0 : 1)) || (b.level - a.level);
  const benchSorted = [...benchPlayers].sort(byFit);
  const startersSorted = [...starters].sort((a, b) => byFit(a.player, b.player));

  return (
    <div ref={ref} className="relative flex flex-col items-center gap-1" style={{ width: 78 }} {...dropProps}>
      <div
        role="button"
        tabIndex={0}
        onClick={onToggle}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onToggle(); } }}
        {...dragProps}
        className="relative flex flex-col items-center gap-0.5 rounded-lg px-1 py-1 transition-all"
        style={{
          cursor: player ? "grab" : "pointer",
          opacity: dragging ? 0.4 : 1,
          outline: dropOver ? `2px solid ${C.amber}` : dropActive ? "2px dashed rgba(255,255,255,0.55)" : open ? "2px solid rgba(255,255,255,0.9)" : "2px solid transparent",
          background: dropOver ? "rgba(242,169,59,0.25)" : open ? "rgba(11,20,32,0.25)" : "transparent",
        }}
        title={player ? t("lu.slotTip") : t("lu.emptySlot")}
      >
        <div className="flex items-center justify-center" style={{ opacity: player ? 1 : 0.45 }}>
          <Jersey primary={teamColor || C.turf} secondary={teamColor2 || "#FFFFFF"} size={36} />
        </div>
        {mismatched && (
          <div className="absolute -top-1 -right-1 w-4 h-4 rounded-full flex items-center justify-center" style={{ background: C.amber }} title={t("lu.outOfPos")}>
            <AlertTriangle size={10} color={C.ink} strokeWidth={3} />
          </div>
        )}
        {player ? (
          <>
            <span className="text-[10px] font-bold max-w-[74px] truncate" style={{ color: C.chalk, textShadow: "0 1px 2px rgba(0,0,0,0.7)", ...font }}>{player.lastName}</span>
            <span className="flex items-center gap-0.5">
              <PositionBadge pos={position} size="xs" />
              {mismatched && <PositionBadge pos={player.position} size="xs" />}
            </span>
            <span className="text-[9px]" style={{ color: C.amber, ...mono }}>{t("stad.lvlAbbr", { n: player.level })}</span>
            {energy != null && energy < FULL_FITNESS_ENERGY && (
              <span className="text-[9px] font-bold px-1 rounded-sm" style={{ background: "rgba(11,20,32,0.75)", color: C.amber, ...mono }} title={t("scout.lowEnergy", { n: energy })}>⚡{energy}</span>
            )}
          </>
        ) : (
          <>
            <span className="text-[10px] font-bold" style={{ color: "rgba(255,255,255,0.85)", ...font }}>{t("lu.emptySlot")}</span>
            <PositionBadge pos={position} size="xs" />
          </>
        )}
      </div>

      {open && (
        <div
          className={`absolute z-40 w-64 rounded-lg overflow-hidden ${openUpward ? "bottom-full mb-1" : "top-full mt-1"}`}
          style={{ background: C.paper, boxShadow: "0 10px 28px rgba(11,20,32,0.35)", border: `1px solid ${C.line}` }}
        >
          <div className="flex items-center justify-between gap-2 px-3 py-2" style={{ borderBottom: `1px solid ${C.line}`, background: "#F7F8F6" }}>
            <span className="min-w-0 text-[11px] font-bold inline-flex items-center gap-1.5" style={{ color: C.ink, ...font }}>
              <PositionBadge pos={position} size="xs" />
              <span className="truncate">{player ? `${player.firstName} ${player.lastName}` : t("lu.emptySlot")}</span>
            </span>
            <button onClick={onClose} className="shrink-0" aria-label={t("common.close")}><X size={14} color={C.slate} /></button>
          </div>

          {player && (
            <button onClick={onClear} className="w-full flex items-center gap-2 px-3 py-2 text-xs font-bold uppercase hover:bg-black/5" style={{ color: C.red, borderBottom: `1px solid ${C.line}`, ...font }}>
              <UserMinus size={13} /> {t("lu.removeFromXI")}
            </button>
          )}

          <div className="max-h-72 overflow-y-auto">
            <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-widest" style={{ color: C.slate, ...font }}>
              {player ? t("lu.replaceWith") : t("lu.putIn")} · {benchSorted.length}
            </div>
            {benchSorted.length === 0 && <div className="px-3 pb-2 text-xs" style={{ color: C.slate, ...font }}>{t("lu.noPlayer")}</div>}
            {benchSorted.map(p => (
              <PickRow key={p.id} p={p} post={position} energy={energyById[p.id]} onClick={() => onPick(p.id)} />
            ))}

            {startersSorted.length > 0 && (
              <>
                <div className="px-3 pt-3 pb-1 text-[10px] font-bold uppercase tracking-widest" style={{ color: C.slate, borderTop: `1px solid ${C.line}`, ...font }}>
                  {player ? t("lu.swapWith") : t("lu.moveHere")}
                </div>
                {startersSorted.map(s => (
                  <PickRow
                    key={s.player.id}
                    p={s.player}
                    post={position}
                    energy={energyById[s.player.id]}
                    hint={t("lu.nowAt", { pos: s.position })}
                    onClick={() => onPick(s.player.id)}
                  />
                ))}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
