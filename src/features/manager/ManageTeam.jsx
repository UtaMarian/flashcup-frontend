import React, { useState, useEffect, useCallback } from "react";
import { AlertTriangle, UserX, ArrowRightLeft, Vote, GripVertical, UserMinus } from "lucide-react";
import { AuthorityCard } from "./Authority.jsx";
import { setVisibleInterval } from "../../lib/poll";
import { api } from "../../lib/api";
import { C, font, mono, PositionBadge, orderSquad, normalizeTeam, fmtDate, Badge, Bar, Card, SectionTitle, PrimaryButton, GhostButton, ErrorNote, SuccessNote, fmtCompact, fmtExact, FlagIcon, RESOURCE_ICON, ResourceIcon, Tabs, TabSwap, LoginSignal, Loader, Jersey, LevelBadge, BallIcon, GoalsBadge, InfluenceIcon, MvpBadge, MvpIcon, BotBadge, PlayerNameLink } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import { Lineup, TransferHub } from "../../app/lazyPages.js";

/* ---------------------------------------------------------
   MANAGER ELECTION POLL — feed card (propose / vote)
--------------------------------------------------------- */
export function ManagerPollFeed({ team, onChanged }) {
  const { t } = useI18n();
  const [poll, setPoll] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [proposing, setProposing] = useState(false);
  const [candId, setCandId] = useState("");

  const load = useCallback(() => {
    if (!team?.id) return;
    api.getManagerPoll(team.id).then(({ poll }) => setPoll(poll)).catch(() => {});
  }, [team?.id]);

  useEffect(() => {
    load();
    const stopPoll = setVisibleInterval(load, 30000);
    return stopPoll;
  }, [load]);

  const act = async (fn) => {
    setBusy(true); setError("");
    try { await fn(); load(); onChanged?.(); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  if (!team) return null;
  const candidates = (team.players || []).filter(p => !p.isBot && p.role !== "MANAGER");

  if (!poll) {
    return (
      <div className="rounded-xl p-4" style={{ background: "#F1F5F9", border: `1px solid ${C.line}` }}>
        {error && <div className="mb-2"><ErrorNote>{error}</ErrorNote></div>}
        {!proposing ? (
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="text-sm" style={{ color: C.slate, ...font }}>{t("poll.none")}</div>
            <button onClick={() => setProposing(true)} className="px-3 py-1.5 rounded-md text-xs font-bold uppercase inline-flex items-center gap-1.5" style={{ background: C.ink, color: C.chalk, ...font }}>
              <Vote size={13} /> {t("poll.propose")}
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 flex-wrap">
            <select value={candId} onChange={e => setCandId(e.target.value)} className="px-3 py-2 rounded-lg text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, ...font }}>
              <option value="">{t("poll.chooseCandidate")}</option>
              {candidates.map(p => <option key={p.id} value={p.id}>{p.firstName} {p.lastName}{p.position ? ` — ${p.position}` : ""}</option>)}
            </select>
            <PrimaryButton disabled={!candId || busy} onClick={() => act(() => api.startManagerPoll(team.id, candId).then(() => { setProposing(false); setCandId(""); }))}>{t("poll.start")}</PrimaryButton>
            <GhostButton onClick={() => { setProposing(false); setError(""); }}>{t("poll.cancelPropose")}</GhostButton>
          </div>
        )}
      </div>
    );
  }

  const { yes, no, eligible } = poll.tally;
  const totalVotes = yes + no;
  const yesPct = totalVotes ? Math.round((yes / totalVotes) * 100) : 0;
  const msLeft = new Date(poll.closesAt).getTime() - Date.now();
  const hLeft = Math.max(0, Math.floor(msLeft / 3600000));
  const mLeft = Math.max(0, Math.floor((msLeft % 3600000) / 60000));
  const cand = poll.candidate;
  const nc = poll.kind === "NO_CONFIDENCE";
  const need = poll.requiredPct || 51;
  const accent = nc ? C.red : "#3A5A8C";

  return (
    <div className="rounded-xl p-5" style={{ background: nc ? "#FBEDEB" : "#EEF4FF", border: `1.5px solid ${accent}` }}>
      {error && <div className="mb-2"><ErrorNote>{error}</ErrorNote></div>}
      <div className="flex items-center gap-2 mb-2">
        <Vote size={16} color={accent} />
        <span className="text-xs font-bold uppercase tracking-widest" style={{ color: accent, ...font }}>{nc ? t("poll.headerNoConfidence") : t("poll.headerNew")}</span>
      </div>
      {nc ? (
        <>
          <div className="text-sm font-semibold" style={{ color: C.ink, ...font }}>{t("poll.ncQuestion", { name: `${cand.firstName} ${cand.lastName}` })}</div>
          <div className="text-xs mt-0.5 mb-3" style={{ color: C.slate, ...font }}>{t("poll.ncNote")}</div>
        </>
      ) : (
        <div className="text-sm font-semibold mb-3" style={{ color: C.ink, ...font }}>
          {t("poll.questionPre")} <b>{cand.firstName} {cand.lastName}</b>{cand.position ? ` (${cand.position})` : ""} {t("poll.questionPost")}
        </div>
      )}

      <div className="flex gap-2 mb-3">
        <button onClick={() => act(() => api.voteManagerPoll(team.id, "YES"))} disabled={busy}
          className="px-6 py-2 rounded-lg text-sm font-bold uppercase" style={{ background: poll.myVote === "YES" ? C.turf : "#E4F1E9", color: poll.myVote === "YES" ? C.chalk : C.turf, ...font }}>{nc ? t("poll.ncYes") : t("poll.yes")}</button>
        <button onClick={() => act(() => api.voteManagerPoll(team.id, "NO"))} disabled={busy}
          className="px-6 py-2 rounded-lg text-sm font-bold uppercase" style={{ background: poll.myVote === "NO" ? C.red : "#F6E1DF", color: poll.myVote === "NO" ? "#fff" : C.red, ...font }}>{nc ? t("poll.ncNo") : t("poll.no")}</button>
      </div>

      <Bar value={yesPct} color={yesPct >= need ? C.turf : accent} />
      <div className="flex items-center justify-between mt-1.5 text-xs flex-wrap gap-1" style={{ color: C.slate, ...font }}>
        <span style={mono}>{t("poll.tally", { yes, no, pct: yesPct, eligible })}{need > 51 ? ` · ${t("poll.needPct", { pct: need })}` : ""}</span>
        <span>{t("poll.closesIn", { h: hLeft, m: mLeft })}</span>
      </div>

      {poll.canManage && (
        <button onClick={() => act(() => api.cancelManagerPoll(team.id))} disabled={busy} className="mt-3 text-xs font-bold uppercase" style={{ color: C.red, ...font }}>{t("poll.cancel")}</button>
      )}
    </div>
  );
}

/* ---------------------------------------------------------
   TRANSFERS — player-facing feed offers + manager panel
--------------------------------------------------------- */
export function TransferOffersFeed({ onResolved }) {
  const { t } = useI18n();
  const [offers, setOffers] = useState([]);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api.myTransferOffers().then(({ offers }) => setOffers(offers)).catch(() => {});
  }, []);
  useEffect(load, [load]);

  const act = async (id, accept) => {
    setBusy(id); setError("");
    try {
      if (accept) await api.acceptTransferOffer(id);
      else await api.declineTransferOffer(id);
      load();
      onResolved?.();
    } catch (e) { setError(e.message); }
    finally { setBusy(null); }
  };

  if (offers.length === 0) return null;

  return (
    <div className="flex flex-col gap-3">
      {error && <ErrorNote>{error}</ErrorNote>}
      {offers.map(o => (
        <div key={o.id} className="rounded-xl p-5" style={{ background: "#FFF6E6", border: `1.5px solid ${C.amber}` }}>
          <div className="flex items-center gap-2 mb-2">
            <ArrowRightLeft size={16} color={C.amberDeep} />
            <span className="text-xs font-bold uppercase tracking-widest" style={{ color: C.amberDeep, ...font }}>{t("tof.newOffer")}</span>
          </div>
          <div className="flex items-center gap-3">
            <Badge team={normalizeTeam(o.toTeam)} size={40} />
            <div className="flex-1 text-sm" style={{ color: C.ink, ...font }}>
              {o.kind === "PURCHASE"
                ? <>{t("tof.purchasePre", { buyer: o.toTeam.name, seller: o.fromTeam?.name || t("tof.currentClub") })} <b className="inline-flex items-center gap-1" style={mono} title={fmtExact(o.fee)}><ResourceIcon cell={RESOURCE_ICON.CASH} size={14} />{fmtCompact(o.fee)}</b> {t("tof.purchasePost")}</>
                : <>{t("tof.join", { buyer: o.toTeam.name })}</>}
              <div className="text-xs mt-0.5" style={{ color: C.slate }}>{t("tof.fromLabel")} {o.fromManager.firstName} {o.fromManager.lastName} · {fmtDate(o.createdAt)}</div>
            </div>
          </div>
          <div className="flex gap-2 mt-3">
            <PrimaryButton onClick={() => act(o.id, true)} disabled={busy === o.id}>{busy === o.id ? "…" : t("tof.accept")}</PrimaryButton>
            <GhostButton onClick={() => act(o.id, false)} disabled={busy === o.id}>{t("tof.decline")}</GhostButton>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------
   MANAGER — kit colours (two colours, shown on player jerseys)
--------------------------------------------------------- */
function TeamColorsCard({ team, onChanged }) {
  const { t } = useI18n();
  const [c1, setC1] = useState(team?.color || C.turf);
  const [c2, setC2] = useState(team?.color2 || "#FFFFFF");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState(false);

  useEffect(() => {
    setC1(team?.color || C.turf);
    setC2(team?.color2 || "#FFFFFF");
  }, [team?.color, team?.color2]);

  const dirty = c1 !== (team?.color || C.turf) || c2 !== (team?.color2 || "#FFFFFF");

  const save = async () => {
    setBusy(true); setError(""); setOk(false);
    try {
      await api.updateTeamColors({ colorHex: c1, colorHex2: c2 });
      setOk(true);
      setTimeout(() => setOk(false), 2500);
      onChanged?.();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-5">
        <Jersey primary={c1} secondary={c2} size={54} />
        <div className="flex-1 min-w-[220px]">
          <h3 className="font-bold uppercase text-sm mb-3" style={{ color: C.ink, ...font }}>{t("mt.teamColors")}</h3>
          <div className="flex flex-wrap gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("mt.colorPrimary")}</span>
              <input type="color" value={c1} onChange={e => setC1(e.target.value)}
                className="w-16 h-10 rounded-lg cursor-pointer" style={{ border: `1px solid ${C.line}` }} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("mt.colorSecondary")}</span>
              <input type="color" value={c2} onChange={e => setC2(e.target.value)}
                className="w-16 h-10 rounded-lg cursor-pointer" style={{ border: `1px solid ${C.line}` }} />
            </label>
          </div>
        </div>
        <PrimaryButton onClick={save} disabled={busy || !dirty}>{busy ? t("lu.saving") : t("mt.saveColors")}</PrimaryButton>
      </div>
      {error && <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
      {ok && <div className="mt-3"><SuccessNote>{t("mt.colorsSaved")}</SuccessNote></div>}
    </Card>
  );
}

/* ---------------------------------------------------------
   MANAGER — GESTIONARE ECHIPĂ
--------------------------------------------------------- */
export function ManageTeam({ team, onChanged, onOpenPlayer, onOpenClub }) {
  const { t } = useI18n();
  const [toRemove, setToRemove] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("echipa");

  if (!team) return <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("squad.noTeam")}</p></Card>;
  const kickLocked = (team.managerAuthority ?? 50) < 40;

  const confirmRemove = async () => {
    setError("");
    try {
      await api.kickPlayer(toRemove.id);
      setToRemove(null);
      onChanged();
    } catch (e) { setError(e.message); }
  };

  const iconTh = (Icon, label) => (
    <th className="px-3 py-3 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }} title={label}>
      <span className="inline-flex items-center justify-center"><Icon size={14} color={C.amberDeep} /></span>
    </th>
  );

  return (
    <div className="flex flex-col gap-6">
      <SectionTitle eyebrow={t("mt.eyebrow")} title={t("nav.manage")} />
      <Tabs tabs={[{ id: "echipa", label: t("mt.tabTeam") }, { id: "tactica", label: t("mt.tabTactics") }, { id: "transferuri", label: t("mt.tabTransfers") }]} active={tab} onChange={setTab} />
      {error && <ErrorNote>{error}</ErrorNote>}

      {(tab === "transferuri" || (tab === "echipa" && toRemove)) && (
      <TabSwap k={tab} className="flex flex-col gap-6">
      {tab === "transferuri" && (
        <React.Suspense fallback={<Loader />}>
          <TransferHub onChanged={onChanged} onOpenPlayer={onOpenPlayer} onOpenClub={onOpenClub} />
        </React.Suspense>
      )}

      {tab === "echipa" && toRemove && (
        <Card style={{ borderColor: "#F0D3CF", background: "#FBEDEB" }}>
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle size={16} color={C.red} />
            <h3 className="font-bold uppercase text-sm" style={{ color: C.red, ...font }}>{t("mt.confirmKick")}</h3>
          </div>
          <p className="text-sm mb-4" style={{ color: C.ink, ...font }}>
            {t("mt.kickBody", { name: `${toRemove.firstName} ${toRemove.lastName}` })}
          </p>
          <div className="flex gap-3">
            <button onClick={confirmRemove} className="px-4 py-2 rounded-lg text-xs font-bold uppercase" style={{ background: C.red, color: "#fff", ...font }}>{t("mt.confirmKick")}</button>
            <button onClick={() => setToRemove(null)} className="px-4 py-2 rounded-lg text-xs font-bold uppercase" style={{ border: `1px solid ${C.line}`, color: C.ink, background: C.paper, ...font }}>{t("common.cancel")}</button>
          </div>
        </Card>
      )}

      </TabSwap>
      )}

      {(tab === "echipa" || tab === "tactica") && (
        <React.Suspense fallback={<Loader />}>
          {/* One Lineup instance for both tabs: "Echipă" shows squad + pitch,
              "Tactică & club" shows tactics, roles, authority and colours. */}
          <Lineup
            team={team}
            view={tab === "echipa" ? "pitch" : "tactics"}
            renderSquad={(dnd) => (
              <Card style={{ padding: 0, position: "relative" }}>
                <div {...dnd.dropZoneProps}>
                {/* Dragging a pitch player back here takes him out of the XI. */}
                {dnd.benchDropActive && (
                  <div className="absolute inset-0 z-20 rounded-xl flex items-center justify-center pointer-events-none"
                    style={{ background: dnd.overBench ? "rgba(214,69,65,0.12)" : "rgba(11,20,32,0.04)", border: `2px dashed ${dnd.overBench ? C.red : C.mist}` }}>
                    <span className="px-3 py-1.5 rounded-full text-xs font-bold uppercase inline-flex items-center gap-1.5" style={{ background: C.paper, color: dnd.overBench ? C.red : C.slate, boxShadow: "0 2px 8px rgba(0,0,0,0.12)", ...font }}>
                      <UserMinus size={13} /> {t("lu.dropToBench")}
                    </span>
                  </div>
                )}
                <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: `1px solid ${C.line}` }}>
                  <h3 className="font-bold uppercase text-sm" style={{ color: C.ink, ...font }}>{t("mt.squadTitle")}</h3>
                  <span className="text-xs" style={{ color: C.slate, ...font }}>{t("mt.playersCount", { n: team.players.length })}</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr style={{ borderBottom: `1px solid ${C.line}` }}>
                        <th className="text-left px-4 py-3 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("trf.thPlayer")}</th>
                        <th className="text-left px-3 py-3 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("trf.thPos")}</th>
                        {iconTh(BallIcon, t("mt.thGoals"))}
                        {iconTh(MvpIcon, t("mt.thMvps"))}
                        {iconTh(InfluenceIcon, t("mt.thInfluence"))}
                        <th className="px-3 py-3 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("trf.thLevel")}</th>
                        <th className="px-3 py-3 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("mt.thActive")}</th>
                        <th className="px-3 py-3" />
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const { starters, bench } = orderSquad(team.players, dnd.loading ? team.lineup : dnd.liveLineup);
                        const groupHeader = (label, count) => (
                          <tr key={`h-${label}`} style={{ background: "#F7F8F6" }}>
                            <td colSpan={8} className="px-4 py-1.5 text-[11px] font-bold uppercase tracking-widest" style={{ color: C.slate, ...font }}>
                              {label} <span style={{ color: C.mist }}>· {count}</span>
                            </td>
                          </tr>
                        );
                        const row = (p) => {
                          const drag = dnd.rowProps(p.id);
                          return (
                          <tr key={p.id} {...drag} style={{ borderBottom: `1px solid ${C.line}`, ...(drag.style || {}) }} className="hover:bg-black/1.5" title={dnd.canDrag(p.id) ? t("lu.dragOne") : undefined}>
                            <td className="px-4 py-2.5 font-semibold">
                              <span className="flex items-center gap-1.5">
                                {dnd.canDrag(p.id) && <GripVertical size={13} color={C.mist} className="shrink-0" />}
                                <PlayerNameLink player={p} onOpen={onOpenPlayer} className="whitespace-nowrap" style={{ color: p.isBot ? C.ink : C.turf, ...font }}>
                                  <FlagIcon nationality={p.nationality} />{p.firstName} {p.lastName}
                                </PlayerNameLink>
                              </span>
                            </td>
                            <td className="px-3 py-2.5"><PositionBadge pos={p.position} /></td>
                            <td className="px-3 py-2.5 text-center"><GoalsBadge goals={p.seasonGoals} title={t("mt.thGoals")} /></td>
                            <td className="px-3 py-2.5 text-center"><MvpBadge count={p.seasonMvps} title={t("mt.thMvps")} /></td>
                            <td className="px-3 py-2.5 text-center whitespace-nowrap" title={t("mt.thInfluence")}>{Math.round(p.seasonInfluence || 0) > 0 && <span className="inline-flex items-center gap-1" style={mono}>{fmtCompact(Math.round(p.seasonInfluence))}<InfluenceIcon size={16} /></span>}</td>
                            <td className="px-3 py-2.5 text-center"><LevelBadge level={p.level} size={24} /></td>
                            <td className="px-3 py-2.5 text-center">{p.isBot ? <BotBadge /> : <LoginSignal lastLoginAt={p.lastLoginAt} />}</td>
                            <td className="px-3 py-2.5 text-right">
                              <button onClick={() => setToRemove(p)} disabled={kickLocked}
                                title={kickLocked ? t("auth.kickLocked") : t("mt.kick")} className="inline-flex disabled:opacity-30 disabled:cursor-not-allowed" style={{ color: C.red }}>
                                <UserX size={16} />
                              </button>
                            </td>
                          </tr>
                          );
                        };
                        return [
                          starters.length > 0 && groupHeader(t("mt.starters"), starters.length),
                          ...starters.map(row),
                          bench.length > 0 && groupHeader(starters.length ? t("mt.bench") : t("mt.squadNoXI"), bench.length),
                          ...bench.map(row),
                        ];
                      })()}
                    </tbody>
                  </table>
                </div>
                </div>
              </Card>
            )}
          >
            <div className="grid lg:grid-cols-2 gap-6 items-start">
              <AuthorityCard teamId={team.id} refreshKey={team.managerAuthority} />
              <TeamColorsCard team={team} onChanged={onChanged} />
            </div>
          </Lineup>
        </React.Suspense>
      )}
    </div>
  );
}
