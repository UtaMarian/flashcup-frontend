// Lazy-loaded page, split out of App.jsx so it isn't part of the initial bundle.
import { useState, useEffect, useCallback } from "react";
import { Play, Swords } from "lucide-react";
import { api } from "./lib/api";
import { C, font, mono, fmtDate, Dropdown, Card, SectionTitle, ErrorNote, SuccessNote, ConfirmModal, TeamLink } from "./ui.jsx";
import { useI18n } from "./i18n.jsx";

/* ---------------------------------------------------------
   MATCHES — real matches; admin can force-simulate
--------------------------------------------------------- */
function MatchSimulation({ team, isAdmin, onOpenMatch, onOpenClub }) {
  const { t } = useI18n();
  const [leagues, setLeagues] = useState([]);
  const [leagueId, setLeagueId] = useState("");
  const [matches, setMatches] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const [matchDetail, setMatchDetail] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [simBusy, setSimBusy] = useState(false);
  const [confirmSim, setConfirmSim] = useState(false);

  useEffect(() => {
    api.listLeagues().then(({ leagues }) => {
      setLeagues(leagues);
      const initial = team?.league?.id || leagues[0]?.id || "";
      setLeagueId(initial);
    });
  }, [team?.league?.id]);

  const reload = useCallback(() => {
    if (!leagueId) return;
    api.getLeagueMatches(leagueId).then(({ matches }) => setMatches(matches)).catch(() => setMatches([]));
  }, [leagueId]);

  useEffect(() => { reload(); }, [reload]);

  const toggleExpand = async (m) => {
    if (expanded === m.id) { setExpanded(null); setMatchDetail(null); return; }
    setExpanded(m.id);
    try {
      const { match } = await api.getMatch(m.id);
      setMatchDetail(match);
    } catch { setMatchDetail(null); }
  };

  const simulate = async (id) => {
    setError(""); setDone(""); setBusyId(id);
    try {
      await api.simulateMatch(id);
      reload();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const currentLeague = leagues.find(l => l.id === leagueId);

  const runSimulateLeague = async () => {
    setConfirmSim(false);
    setError(""); setDone(""); setSimBusy(true);
    try {
      const { simulated, remaining } = await api.simulateLeague(leagueId);
      if (simulated === 0 && remaining === 0) setDone(t("mm.simLeagueNone"));
      else if (remaining > 0) setDone(t("mm.simLeaguePartial", { n: simulated, r: remaining }));
      else setDone(t("mm.simLeagueDone", { n: simulated }));
      reload();
    } catch (e) {
      setError(e.message);
    } finally {
      setSimBusy(false);
    }
  };

  const labels = Object.fromEntries(leagues.map(l => [l.id, `${l.name} (${t(`status.${l.status}`)})`]));
  const played = matches.filter(m => m.status === "PLAYED");
  // LIVE matches can be fast-forwarded to the final whistle from here too.
  const scheduled = matches.filter(m => (m.status === "SCHEDULED" || m.status === "LIVE") && m.homeTeamId && m.awayTeamId);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <SectionTitle eyebrow={t("mm.eyebrow")} title={t("nav.match")} />
        <div className="flex items-center gap-2 flex-wrap">
          {leagues.length > 0 && <Dropdown value={leagueId} options={leagues.map(l => l.id)} onChange={setLeagueId} labels={labels} />}
          {isAdmin && leagueId && scheduled.length > 0 && (
            <button
              onClick={() => setConfirmSim(true)}
              disabled={simBusy}
              className="px-3.5 py-2 rounded-lg text-xs font-bold uppercase tracking-wide inline-flex items-center gap-1.5 disabled:opacity-50"
              style={{ background: C.turf, color: C.chalk, ...font }}
            >
              <Play size={13} /> {simBusy ? t("mm.simulateLeagueBusy") : t("mm.simulateLeague")}
            </button>
          )}
        </div>
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}
      {done && <SuccessNote>{done}</SuccessNote>}

      {confirmSim && (
        <ConfirmModal
          title={t("mm.simLeagueTitle")}
          confirmLabel={t("mm.simulateLeague")}
          onConfirm={runSimulateLeague}
          onCancel={() => setConfirmSim(false)}
        >
          {t("mm.simLeagueBody", { league: currentLeague?.name || "", n: scheduled.length })}
        </ConfirmModal>
      )}

      {!isAdmin && (
        <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("mm.playerNote")}</p></Card>
      )}

      <Card>
        <h3 className="font-bold uppercase mb-4 text-sm" style={{ color: C.ink, ...font }}>{t("mm.scheduled")}</h3>
        <div className="flex flex-col gap-2">
          {scheduled.length === 0 && <span className="text-sm" style={{ color: C.slate, ...font }}>{t("mm.noScheduled")}</span>}
          {scheduled.map(m => (
            <div key={m.id} className="flex items-center justify-between px-3 py-2.5 rounded-lg gap-3 flex-wrap" style={{ background: "#F7F8F6" }}>
              <span className="text-sm font-semibold inline-flex items-center gap-2" style={{ color: C.ink, ...font }}>
                <TeamLink team={m.homeTeam} size={18} onClick={onOpenClub} nameStyle={{ fontSize: 13 }} />
                <span style={{ color: C.slate }}>vs</span>
                <TeamLink team={m.awayTeam} size={18} onClick={onOpenClub} nameStyle={{ fontSize: 13 }} />
              </span>
              <div className="flex items-center gap-3">
                <span className="text-xs" style={{ color: C.slate, ...mono }}>{fmtDate(m.scheduledAt)}</span>
                {onOpenMatch && (
                  <button onClick={() => onOpenMatch(m.id)} className="px-3 py-1.5 rounded text-xs font-bold uppercase" style={{ border: `1px solid ${C.line}`, color: C.ink, ...font }}>
                    {t("mm.stadium")}
                  </button>
                )}
                {isAdmin && (
                  <button onClick={() => simulate(m.id)} disabled={busyId === m.id}
                    className="px-3 py-1.5 rounded text-xs font-bold uppercase" style={{ background: C.turf, color: C.chalk, ...font, opacity: busyId === m.id ? 0.5 : 1 }}>
                    {busyId === m.id ? "…" : t("mm.simulateNow")}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <h3 className="font-bold uppercase mb-4 text-sm" style={{ color: C.ink, ...font }}>{t("mm.played")}</h3>
        <div className="flex flex-col gap-2">
          {played.length === 0 && <span className="text-sm" style={{ color: C.slate, ...font }}>{t("mm.noPlayed")}</span>}
          {played.map(m => (
            <div key={m.id} className="rounded-lg" style={{ background: "#F7F8F6" }}>
              <div onClick={() => toggleExpand(m)} className="w-full flex items-center justify-between gap-2 px-3 py-2.5 cursor-pointer">
                <div className="flex-1 flex justify-end min-w-0">
                  <TeamLink team={m.homeTeam} size={18} onClick={onOpenClub} nameStyle={{ fontSize: 13 }} />
                </div>
                <span className="text-sm font-bold px-2 flex items-center gap-2 shrink-0" style={mono}>
                  {m.homeGoals} – {m.awayGoals}
                  {m.penaltyScore && <span className="text-[10px] font-normal" style={{ color: C.slate, ...font }}>(pen. {m.penaltyScore})</span>}
                </span>
                <div className="flex-1 min-w-0">
                  <TeamLink team={m.awayTeam} size={18} onClick={onOpenClub} nameStyle={{ fontSize: 13 }} />
                </div>
                {onOpenMatch && (
                  <button onClick={(e) => { e.stopPropagation(); onOpenMatch(m.id); }} className="shrink-0 px-2.5 py-1 rounded text-[10px] font-bold uppercase" style={{ border: `1px solid ${C.line}`, color: C.ink, ...font }}>
                    {t("mm.viewMatch")}
                  </button>
                )}
              </div>
              {expanded === m.id && matchDetail && (
                <div className="px-4 pb-3 pt-1 flex flex-col gap-1.5" style={{ borderTop: `1px solid ${C.line}` }}>
                  {matchDetail.events.filter(e => e.type === "GOAL").length === 0 && <span className="text-xs" style={{ color: C.slate }}>{t("mm.noEvents")}</span>}
                  {matchDetail.events.filter(e => e.type === "GOAL").map(e => (
                    <div key={e.id} className="flex items-center gap-2 text-xs" style={{ color: C.ink, ...font }}>
                      <Swords size={12} color={e.teamId === m.homeTeamId ? C.turf : C.red} />
                      <span style={mono}>{e.minute}'</span>
                      {t("mm.goal")} — {e.scorer ? `${e.scorer.firstName} ${e.scorer.lastName}` : "?"}
                      {e.assistBy && <span style={{ color: C.slate }}> ({t("mm.assistBy", { name: `${e.assistBy.firstName} ${e.assistBy.lastName}` })})</span>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export default MatchSimulation;
