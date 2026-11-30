// Lazy-loaded page, split out of App.jsx so it isn't part of the initial bundle.
import { useState, useEffect, useMemo, useCallback } from "react";
import { ChevronDown, ArrowUpRight, Megaphone } from "lucide-react";
import { api } from "./lib/api";
import { C, font, mono, FormStrip, normalizeTeam, fmtDate, fmtDateShort, Badge, Pill, Dropdown, Card, ErrorNote, PrizeInfoHover, fmtCompact, FlagIcon, TROPHY_META, CoverHeader, Tabs, TabSwap, COVERS, LeagueFlag, Loader, Skeleton, TeamLink, LivePill } from "./ui.jsx";
import { useI18n } from "./i18n.jsx";

/* ---------------------------------------------------------
   COMPETITIONS — real leagues/standings/matches
--------------------------------------------------------- */
const BRACKET_ROUND_ORDER = ["PRELIMINARY", "R64", "R32", "R16", "QF", "SF", "F"];

// Cup tabs — all national now, scoped to the selected LIGA (matched by
// parentLeagueId). The continental competitions moved into the competition
// dropdown (GLOBAL_COMP_TYPES) instead of being tabs.
const TAB_CUP_TYPE = {
  cupaInterna: "CUPA_INTERNA",
  supercupaNationala: "SUPERCUPA_NATIONALA",
};

const PER_LEAGUE_CUP_TABS = new Set(["cupaInterna", "supercupaNationala"]);

// Season-wide competitions picked from the dropdown (not tabs). Selecting one
// hides the tab bar and shows only its bracket.
const GLOBAL_COMP_TYPES = ["CUPA_CAMPIONILOR", "CUPA_INTERNATIONALA", "SUPERCUPA_INTERNATIONALA"];

function LeagueRounds({ matches, onOpenMatch, onOpenClub }) {
  const { t } = useI18n();
  const rounds = useMemo(() => {
    const byRound = new Map();
    for (const m of matches) {
      if (!byRound.has(m.round)) byRound.set(m.round, []);
      byRound.get(m.round).push(m);
    }
    return [...byRound.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([round, ms]) => ({ round, matches: ms }));
  }, [matches]);

  const roundKey = rounds.map(r => r.round).join(",");
  const [open, setOpen] = useState(() => new Set());
  useEffect(() => {
    const next = new Set();
    const withPlayed = rounds.filter(r => r.matches.some(m => m.status === "PLAYED"));
    const withScheduled = rounds.filter(r => r.matches.some(m => m.status === "SCHEDULED"));
    if (withPlayed.length) next.add(withPlayed[withPlayed.length - 1].round);
    if (withScheduled.length) next.add(withScheduled[0].round);
    if (next.size === 0 && rounds.length) next.add(rounds[0].round);
    setOpen(next);
  }, [roundKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (round) => setOpen(prev => {
    const next = new Set(prev);
    next.has(round) ? next.delete(round) : next.add(round);
    return next;
  });

  if (rounds.length === 0) {
    return <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("comp.noMatches")}</p></Card>;
  }

  return (
    <div className="flex flex-col gap-3">
      {rounds.map(r => {
        const isOpen = open.has(r.round);
        const playedCount = r.matches.filter(m => m.status === "PLAYED").length;
        const allPlayed = playedCount === r.matches.length;
        return (
          <div key={r.round} className="rounded-xl overflow-hidden" style={{ border: `1px solid ${C.line}` }}>
            <button onClick={() => toggle(r.round)} className="w-full flex items-center justify-between px-4 py-3" style={{ background: "#F7F8F6" }}>
              <span className="text-sm font-bold uppercase tracking-wide" style={{ color: C.ink, ...font }}>{t("comp.round", { n: r.round })}</span>
              <div className="flex items-center gap-3">
                <Pill tone={allPlayed ? "green" : "slate"}>{t("comp.playedCount", { n: playedCount, total: r.matches.length })}</Pill>
                <ChevronDown size={16} color={C.slate} style={{ transform: isOpen ? "rotate(180deg)" : "none", transition: "transform 150ms" }} />
              </div>
            </button>
            {isOpen && (
              <div className="flex flex-col">
                {r.matches.map(m => (
                  <div
                    key={m.id}
                    onClick={() => onOpenMatch?.(m.id)}
                    className="flex items-center gap-2 px-4 py-2.5 cursor-pointer transition-colors hover:bg-black/[0.02]"
                    style={{ borderTop: `1px solid ${C.line}` }}
                  >
                    <div className="flex-1 flex items-center justify-end gap-2 min-w-0">
                      <TeamLink team={m.homeTeam} size={20} onClick={onOpenClub} nameStyle={{ fontSize: 13 }} />
                    </div>
                    <div className="shrink-0 text-center" style={{ minWidth: 96 }}>
                      {m.status === "LIVE" ? (
                        <LivePill />
                      ) : m.status === "PLAYED" ? (
                        <span className="text-sm font-bold" style={mono}>
                          {m.homeGoals} – {m.awayGoals}
                          {m.penaltyScore && <span className="block text-[9px] font-normal" style={{ color: C.slate }}>pen. {m.penaltyScore}</span>}
                        </span>
                      ) : (
                        <span className="text-[11px]" style={{ color: C.slate, ...mono }}>{fmtDateShort(m.scheduledAt)}</span>
                      )}
                    </div>
                    <div className="flex-1 flex items-center gap-2 min-w-0">
                      <TeamLink team={m.awayTeam} size={20} onClick={onOpenClub} nameStyle={{ fontSize: 13 }} />
                    </div>
                    <ArrowUpRight size={14} color={C.mist} className="shrink-0" />
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Competitions({ isAdmin, team, initialLeagueId, onOpenClub, onOpenMatch, onOpenPlayer }) {
  const { t } = useI18n();
  const [tab, setTab] = useState("liga");
  const [leagues, setLeagues] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [standings, setStandings] = useState(null);
  const [matches, setMatches] = useState([]);
  const [cupMatches, setCupMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const [currentSeason, setCurrentSeason] = useState(null);

  useEffect(() => {
    api.getCurrentSeason().then(({ season }) => setCurrentSeason(season)).catch(() => {});
  }, []);

  const tabs = [
    { id: "liga", label: t("comp.tab.liga") },
    { id: "cupaInterna", label: t("comp.tab.cupaInterna") },
    { id: "supercupaNationala", label: t("comp.tab.supercupaNationala") },
    { id: "marcatori", label: t("comp.tab.marcatori") },
    { id: "clasamentJucatori", label: t("comp.tab.clasamentJucatori") },
    { id: "clasamentEchipe", label: t("comp.tab.clasamentEchipe") },
  ];

  // Players only ever browse the current season's competitions — past
  // seasons' leagues live on in the DB (for TeamSeasonRecord/archive), but
  // stay out of this dropdown once a new season starts.
  const inCurrentSeason = l => !currentSeason || l.seasonNumber === currentSeason.number;
  const ligaLeagues = leagues.filter(l => l.type === "LIGA" && inCurrentSeason(l));
  // Season-wide continental competitions live in the same dropdown now.
  const globalComps = leagues
    .filter(l => GLOBAL_COMP_TYPES.includes(l.type) && inCurrentSeason(l))
    .sort((a, b) => GLOBAL_COMP_TYPES.indexOf(a.type) - GLOBAL_COMP_TYPES.indexOf(b.type));

  useEffect(() => {
    api.listLeagues().then(({ leagues }) => {
      setLeagues(leagues);
      // Prefer an explicitly requested league (opened from a club header's
      // league link), then the player's own team's league, then the most
      // recent season's LIGA (never a stale, already-closed one).
      const wanted = initialLeagueId && leagues.find(l => l.id === initialLeagueId);
      const own = team?.league?.id && leagues.find(l => l.id === team.league.id && l.type === "LIGA");
      const mostRecent = [...leagues].filter(l => l.type === "LIGA").sort((a, b) => (b.seasonNumber || 0) - (a.seasonNumber || 0))[0];
      const first = wanted || own || mostRecent;
      if (first && !selectedId) setSelectedId(first.id);
    }).finally(() => setLoading(false));
  }, []);

  // Re-open on a specific league whenever the caller changes the request
  // (e.g. navigating from one club header to Competitions again).
  useEffect(() => {
    if (!initialLeagueId || !leagues.length) return;
    if (!leagues.some(l => l.id === initialLeagueId)) return;
    setSelectedId(initialLeagueId);
    setTab("liga");
  }, [initialLeagueId, leagues]);

  const selected = leagues.find(l => l.id === selectedId) || null;
  const isGlobalComp = !!selected && GLOBAL_COMP_TYPES.includes(selected.type);
  const activeLeague = selected && selected.type === "LIGA" ? selected : null;
  const leagueId = activeLeague?.id || ""; // LIGA-scoped children read this

  useEffect(() => {
    if (!leagueId || tab !== "liga") return;
    setStandings(null); // show the skeleton while this league's table loads
    api.getStandings(leagueId).then(({ standings }) => setStandings(standings)).catch(() => setStandings([]));
    api.getLeagueMatches(leagueId).then(({ matches }) => setMatches(matches)).catch(() => setMatches([]));
  }, [leagueId, tab]);

  // A dropdown-selected continental comp shows its own bracket; otherwise the
  // Cupa Națională / Supercupa Națională tabs show the LIGA's national knockout.
  const cupLeague = isGlobalComp
    ? selected
    : PER_LEAGUE_CUP_TABS.has(tab)
      ? leagues.find(l => l.type === TAB_CUP_TYPE[tab] && l.parentLeagueId === leagueId)
      : null;

  const reloadCup = useCallback(() => {
    if (!cupLeague) { setCupMatches([]); return; }
    api.getLeagueMatches(cupLeague.id).then(({ matches }) => setCupMatches(matches)).catch(() => setCupMatches([]));
  }, [cupLeague?.id]);

  useEffect(() => { reloadCup(); }, [reloadCup]);

  const simulateCupMatch = async (id) => {
    setError(""); setBusyId(id);
    try {
      await api.simulateMatch(id);
      reloadCup();
    } catch (e) { setError(e.message); } finally { setBusyId(null); }
  };

  const compLabel = l => l.type === "LIGA" ? `${l.name} (${t(`status.${l.status}`)})` : l.name;
  const dropdownOptions = [...ligaLeagues, ...globalComps];
  const labels = Object.fromEntries(dropdownOptions.map(l => [l.id, compLabel(l)]));

  const cupRounds = BRACKET_ROUND_ORDER
    .map(name => ({ name, matches: cupMatches.filter(m => m.bracketRound === name) }))
    .filter(r => r.matches.length > 0);

  if (loading) return <Loader />;

  return (
    <div className="flex flex-col gap-6">
      <CoverHeader
        dense
        image={COVERS.campionat}
        eyebrow={currentSeason ? t("auth.seasonN", { n: currentSeason.number }) : t("nav.competitions")}
        title={t("nav.competitions")}
        right={dropdownOptions.length > 0
          ? <Dropdown value={selectedId} options={dropdownOptions.map(l => l.id)} onChange={setSelectedId} labels={labels} />
          : null}
      />

      {!isGlobalComp && <Tabs tabs={tabs} active={tab} onChange={setTab} />}

      <TabSwap k={isGlobalComp ? `g:${selectedId}` : tab} className="flex flex-col gap-6">
      {ligaLeagues.length === 0 && !isGlobalComp && <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("comp.noChampionship")}</p></Card>}

      {tab === "liga" && activeLeague && (
        <div className="flex flex-col gap-6">
          {activeLeague.status === "DRAFT" && (
            <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("comp.draftBefore")} <b>{t("status.DRAFT")}</b> {t("comp.draftAfter")}</p></Card>
          )}
          <Card style={{ padding: 0 }}>
            <div className="px-5 py-4 flex items-center justify-between flex-wrap gap-2" style={{ borderBottom: `1px solid ${C.line}` }}>
              <h3 className="font-bold uppercase inline-flex items-center gap-2" style={{ color: C.ink, ...font }}>
                <LeagueFlag flag={activeLeague.flag} size={18} /> {activeLeague.name} · {t("comp.standings")}
              </h3>
              <div className="flex items-center gap-3">
                <span className="hidden sm:flex items-center gap-3">
                  <Pill tone="green">{t("comp.qualChampions", { n: activeLeague.qualifyChampionsSlots })}</Pill>
                  <Pill tone="amber">{t("comp.qualInternational", { n: activeLeague.qualifyInternationalSlots })}</Pill>
                </span>
                <PrizeInfoHover
                  title={t("comp.prizesLeague")}
                  rows={[
                    [t("comp.pz.champion"), t("comp.pz.championV")],
                    [t("comp.pz.cl", { x: 1 + activeLeague.qualifyChampionsSlots }), t("comp.pz.clV")],
                    [t("comp.pz.ic", { a: 2 + activeLeague.qualifyChampionsSlots, b: 1 + activeLeague.qualifyChampionsSlots + activeLeague.qualifyInternationalSlots }), t("comp.pz.icV")],
                    [t("comp.pz.rest"), t("comp.pz.restV")],
                  ]}
                />
              </div>
            </div>
            <div className="overflow-x-auto">
            <table className="w-full text-sm" style={{ minWidth: 620 }}>
              <thead>
                <tr style={{ background: C.ink }}>
                  {[t("comp.th.pos"), t("comp.th.team"), t("comp.th.form"), t("comp.th.mp"), t("comp.th.w"), t("comp.th.d"), t("comp.th.l"), t("comp.th.gd"), t("comp.th.pts")].map((h, hi) => (
                    <th key={hi} className="text-left px-4 py-2.5 text-xs uppercase tracking-widest" style={{ color: C.chalk, ...font }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {standings === null && Array.from({ length: 8 }, (_, i) => (
                  <tr key={`sk-${i}`} style={{ borderTop: `1px solid ${C.line}` }} aria-hidden="true">
                    <td className="px-4 py-2.5"><Skeleton w={16} h={11} /></td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <Skeleton w={22} h={22} rounded={999} />
                        <Skeleton w="60%" h={11} />
                      </div>
                    </td>
                    <td className="px-4 py-2.5"><Skeleton w={80} h={11} /></td>
                    <td className="px-4 py-2.5"><Skeleton w={18} h={11} /></td>
                    <td className="px-4 py-2.5"><Skeleton w={18} h={11} /></td>
                    <td className="px-4 py-2.5"><Skeleton w={18} h={11} /></td>
                    <td className="px-4 py-2.5"><Skeleton w={18} h={11} /></td>
                    <td className="px-4 py-2.5"><Skeleton w={24} h={11} /></td>
                    <td className="px-4 py-2.5"><Skeleton w={24} h={11} /></td>
                  </tr>
                ))}
                {standings !== null && standings.map((row, i) => {
                  const championsEnd = activeLeague.qualifyChampionsSlots;
                  const internationalEnd = championsEnd + activeLeague.qualifyInternationalSlots;
                  const rowBg = i < championsEnd ? "#F3FAF6" : i < internationalEnd ? "#FCEED2" : "transparent";
                  return (
                  <tr key={row.team.id} style={{ borderTop: `1px solid ${C.line}`, background: rowBg }}>
                    <td className="px-4 py-2.5" style={mono}>{i + 1}</td>
                    <td className="px-4 py-2.5">
                      <button onClick={() => onOpenClub(row.team.id)} className="font-semibold flex items-center gap-2 hover:underline" style={{ color: C.ink, ...font }}>
                        <Badge team={normalizeTeam(row.team)} size={22} />{row.team.name}
                      </button>
                    </td>
                    <td className="px-4 py-2.5"><FormStrip results={row.form} size={18} /></td>
                    <td className="px-4 py-2.5" style={mono}>{row.mj}</td>
                    <td className="px-4 py-2.5" style={mono}>{row.v}</td>
                    <td className="px-4 py-2.5" style={mono}>{row.e}</td>
                    <td className="px-4 py-2.5" style={mono}>{row.inf}</td>
                    <td className="px-4 py-2.5" style={mono}>{row.gd > 0 ? `+${row.gd}` : row.gd}</td>
                    <td className="px-4 py-2.5 font-bold" style={mono}>{row.pct}</td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </Card>

          <LeagueRounds matches={matches} onOpenMatch={onOpenMatch} onOpenClub={onOpenClub} />
        </div>
      )}

      {(isGlobalComp || TAB_CUP_TYPE[tab]) && (
        <div className="flex flex-col gap-4">
          {error && <ErrorNote>{error}</ErrorNote>}
          {!isGlobalComp && PER_LEAGUE_CUP_TABS.has(tab) && !activeLeague && <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("comp.chooseLeagueFirst")}</p></Card>}
          {(isGlobalComp || activeLeague) && !cupLeague && (
            <Card><p className="text-sm" style={{ color: C.slate, ...font }}>
              {tab === "cupaInterna" ? t("comp.cupInternaNotGen")
                : tab === "supercupaNationala" ? t("comp.supercupNotGen")
                : t("comp.cupSeasonNotGen")}
            </p></Card>
          )}
          {cupLeague && (
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <h3 className="font-bold uppercase inline-flex items-center gap-2" style={{ color: C.ink, ...font }}>
                  <LeagueFlag flag={cupLeague.flag} size={18} /> {cupLeague.name}
                </h3>
                <PrizeInfoHover
                  title={t("comp.prizesFor", { name: cupLeague.name })}
                  rows={cupLeague.type === "CUPA_INTERNA" ? [
                    [t("comp.pz.cupWinner"), t("comp.pz.cupWinnerV")],
                    [t("comp.pz.cupFinalist"), t("comp.pz.cupFinalistV")],
                    [t("comp.pz.cupSemi"), t("comp.pz.cupSemiV")],
                    [t("comp.pz.cupQuarter"), t("comp.pz.cupQuarterV")],
                  ] : (cupLeague.type === "SUPERCUPA_NATIONALA" || cupLeague.type === "SUPERCUPA_INTERNATIONALA") ? [
                    [t("comp.pz.supercupWinner"), t("comp.pz.supercupWinnerV")],
                  ] : [
                    [t("comp.pz.qualify"), cupLeague.type === "CUPA_CAMPIONILOR" ? t("comp.pz.qualifyCLV") : t("comp.pz.qualifyICV")],
                  ]}
                />
              </div>
            <div className="overflow-x-auto pb-2">
              <div className="flex gap-6" style={{ minWidth: cupRounds.length * 260 }}>
                {cupRounds.map(round => (
                  <div key={round.name} className="flex flex-col gap-4" style={{ width: 240 }}>
                    <div className="h-16 flex items-end justify-center">
                      {round.name === "F" && (TROPHY_META[cupLeague.type]?.image) && (
                        <img
                          src={TROPHY_META[cupLeague.type].image}
                          alt={t(`trophy.${cupLeague.type}.label`)}
                          className="h-16 w-auto object-contain fl-anim-trophy-in fl-trophy-float"
                          style={{ filter: "drop-shadow(0 4px 10px rgba(11,20,32,0.28))" }}
                          title={t("comp.trophyTitle", { name: cupLeague.name })}
                        />
                      )}
                    </div>
                    <div className="text-xs uppercase tracking-widest font-bold text-center" style={{ color: C.amberDeep, ...font }}>
                      {t(`bracket.${round.name}`)}
                    </div>
                    <div className="flex flex-col gap-4 justify-around flex-1">
                      {round.matches.map(m => {
                        const ready = m.homeTeamId && m.awayTeamId;
                        const played = m.status === "PLAYED";
                        const linkable = ready && onOpenMatch;
                        return (
                          <div
                            key={m.id}
                            onClick={linkable ? () => onOpenMatch(m.id) : undefined}
                            style={{ cursor: linkable ? "pointer" : "default" }}
                          >
                          <Card style={{ padding: 12 }}>
                            <div className="flex flex-col gap-1.5">
                              {[["home", m.homeTeam], ["away", m.awayTeam]].map(([side, teamObj]) => (
                                <div key={side} className="flex items-center justify-between gap-2 px-2 py-1.5 rounded" style={{ background: played && ((side === "home" ? m.homeGoals : m.awayGoals) > (side === "home" ? m.awayGoals : m.homeGoals)) ? "#F3FAF6" : "transparent" }}>
                                  {teamObj
                                    ? <TeamLink team={teamObj} size={16} onClick={onOpenClub} nameStyle={{ fontSize: 12 }} />
                                    : <span className="text-xs font-semibold truncate" style={{ color: C.slate, ...font }}>{t("comp.tbd")}</span>}
                                  {played && <span className="text-xs font-bold" style={mono}>{side === "home" ? m.homeGoals : m.awayGoals}</span>}
                                </div>
                              ))}
                            </div>
                            {played && m.penaltyScore && (
                              <div className="text-[10px] text-center mt-1.5" style={{ color: C.slate, ...font }}>pen. {m.penaltyScore}</div>
                            )}
                            {!played && (
                              <div className="text-[10px] text-center mt-1.5" style={{ color: C.slate, ...font }}>{fmtDate(m.scheduledAt)}</div>
                            )}
                            {isAdmin && !played && ready && (
                              <button onClick={(e) => { e.stopPropagation(); simulateCupMatch(m.id); }} disabled={busyId === m.id}
                                className="w-full mt-2 px-2 py-1.5 rounded text-[10px] font-bold uppercase" style={{ background: C.turf, color: C.chalk, ...font, opacity: busyId === m.id ? 0.5 : 1 }}>
                                {busyId === m.id ? "…" : t("comp.simulate")}
                              </button>
                            )}
                          </Card>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            </div>
          )}
        </div>
      )}

      {!isGlobalComp && tab === "marcatori" && !activeLeague && (
        <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("comp.chooseLeagueRight")}</p></Card>
      )}
      {!isGlobalComp && tab === "marcatori" && activeLeague && (
        <LeagueTopScorers leagueId={leagueId} onOpenClub={onOpenClub} onOpenPlayer={onOpenPlayer} />
      )}

      {!isGlobalComp && tab === "clasamentJucatori" && !activeLeague && (
        <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("comp.chooseLeagueRight")}</p></Card>
      )}
      {!isGlobalComp && tab === "clasamentJucatori" && activeLeague && (
        <LeagueInfluenceBoard leagueId={leagueId} onOpenClub={onOpenClub} />
      )}

      {!isGlobalComp && tab === "clasamentEchipe" && <GlobalTeamInfluenceBoard onOpenClub={onOpenClub} />}
      </TabSwap>
    </div>
  );
}

/* ---------------------------------------------------------
   INFLUENCE LEADERBOARDS — stats-only tables (Competiții)
--------------------------------------------------------- */
const PODIUM_TINT = { 1: "#FCEED2", 2: "#EEF0ED", 3: "#F3E7DA" };

const PODIUM_INK = { 1: C.amberDeep, 2: C.slate, 3: "#9C6B3E" };

function InfluencePrizeBar({ prizes, unit }) {
  const { t } = useI18n();
  if (!prizes?.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[10px] uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("comp.seasonEndPrizes")}</span>
      {prizes.map(p => (
        <span key={p.rank} className="text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ background: PODIUM_TINT[p.rank], color: PODIUM_INK[p.rank], ...font }}>
          {t("comp.placePrize", { rank: p.rank, cash: fmtCompact(p.cash) })}{p.tokens ? ` · ${p.tokens} ${unit}` : ""}
        </span>
      ))}
    </div>
  );
}

function LeagueInfluenceBoard({ leagueId, onOpenClub }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null); setError("");
    api.getLeagueInfluenceBoard(leagueId).then(setData).catch(e => setError(e.message));
  }, [leagueId]);

  if (error) return <Card><p className="text-sm" style={{ color: C.red, ...font }}>{error}</p></Card>;
  if (!data) return <Loader />;

  const { league, players, prizes } = data;

  return (
    <Card style={{ padding: 0 }}>
      <div className="px-5 py-4 flex items-center justify-between flex-wrap gap-3" style={{ borderBottom: `1px solid ${C.line}` }}>
        <h3 className="font-bold uppercase inline-flex items-center gap-2" style={{ color: C.ink, ...font }}>
          <LeagueFlag flag={league.flag} size={18} /> {league.name} · {t("comp.playerInfluenceRanking")}
        </h3>
        <InfluencePrizeBar prizes={prizes} unit="tokens" />
      </div>
      {players.length === 0 ? (
        <p className="text-sm px-5 py-6" style={{ color: C.slate, ...font }}>{t("comp.noPlayerInfluence")}</p>
      ) : (
        <div className="overflow-x-auto">
        <table className="w-full text-sm" style={{ minWidth: 520 }}>
          <thead>
            <tr>
              {[t("comp.th.pos"), t("comp.th.player"), t("comp.th.team"), t("comp.th.influence")].map((h, hi) => (
                <th key={hi} className="text-left px-4 py-2 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {players.map(row => (
              <tr key={row.user?.id || row.rank} style={{ borderTop: `1px solid ${C.line}`, background: PODIUM_TINT[row.rank] || "transparent" }}>
                <td className="px-4 py-2.5 font-bold" style={{ ...mono, color: PODIUM_INK[row.rank] || C.ink }}>{row.rank}</td>
                <td className="px-4 py-2.5">
                  <span className="font-semibold inline-flex items-center gap-1.5" style={{ color: C.ink, ...font }}>
                    {row.user?.nationality && <FlagIcon nationality={row.user.nationality} size={13} />}
                    {row.user ? `${row.user.firstName} ${row.user.lastName}` : "—"}
                    {row.user && <span className="text-[10px]" style={{ color: C.slate }}>{t("comp.lvlAbbr", { n: row.user.level })}</span>}
                  </span>
                </td>
                <td className="px-4 py-2.5">
                  {row.team ? (
                    <button onClick={() => onOpenClub(row.team.id)} className="inline-flex items-center gap-2 hover:underline" style={{ color: C.ink, ...font }}>
                      <Badge team={normalizeTeam(row.team)} size={20} />{row.team.name}
                    </button>
                  ) : "—"}
                </td>
                <td className="px-4 py-2.5 font-bold" style={{ ...mono, color: C.turf }}>
                  <span className="inline-flex items-center gap-1.5">{fmtCompact(row.influence)} <Megaphone size={13} color={C.turf} /></span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}
    </Card>
  );
}

function LeagueTopScorers({ leagueId, onOpenClub, onOpenPlayer }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null); setError("");
    api.getLeagueTopScorers(leagueId).then(setData).catch(e => setError(e.message));
  }, [leagueId]);

  if (error) return <Card><p className="text-sm" style={{ color: C.red, ...font }}>{error}</p></Card>;
  if (!data) return <Loader />;

  const { league, scorers } = data;

  return (
    <Card style={{ padding: 0 }}>
      <div className="px-5 py-4 flex items-center justify-between flex-wrap gap-3" style={{ borderBottom: `1px solid ${C.line}` }}>
        <h3 className="font-bold uppercase inline-flex items-center gap-2" style={{ color: C.ink, ...font }}>
          <LeagueFlag flag={league?.flag} size={18} /> {league?.name} · {t("comp.topScorersRanking")}
        </h3>
        <span className="inline-flex items-center gap-1.5 text-[11px]" style={{ color: C.slate, ...font }}>
          <img src={TROPHY_META.GHETA_AUR.image} alt="" className="h-5 w-auto object-contain" />
          {t("comp.goldenBootNote")}
        </span>
      </div>
      {scorers.length === 0 ? (
        <p className="text-sm px-5 py-6" style={{ color: C.slate, ...font }}>{t("comp.noScorers")}</p>
      ) : (
        <div className="overflow-x-auto">
        <table className="w-full text-sm" style={{ minWidth: 480 }}>
          <thead>
            <tr>
              {[t("comp.th.pos"), t("comp.th.player"), t("comp.th.team"), t("comp.th.g"), t("comp.th.a")].map((h, hi) => (
                <th key={hi} className="text-left px-4 py-2 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {scorers.map(row => (
              <tr key={row.user?.id || row.rank} style={{ borderTop: `1px solid ${C.line}`, background: PODIUM_TINT[row.rank] || "transparent" }}>
                <td className="px-4 py-2.5 font-bold" style={{ ...mono, color: PODIUM_INK[row.rank] || C.ink }}>{row.rank}</td>
                <td className="px-4 py-2.5">
                  {row.user ? (
                    <button onClick={() => onOpenPlayer?.(row.user.id)} className="font-semibold inline-flex items-center gap-1.5 hover:underline" style={{ color: C.ink, ...font }}>
                      {row.user.nationality && <FlagIcon nationality={row.user.nationality} size={13} />}
                      {row.user.firstName} {row.user.lastName}
                      <span className="text-[10px]" style={{ color: C.slate }}>{t("comp.lvlAbbr", { n: row.user.level })}</span>
                    </button>
                  ) : "—"}
                </td>
                <td className="px-4 py-2.5">
                  {row.team ? (
                    <button onClick={() => onOpenClub(row.team.id)} className="inline-flex items-center gap-2 hover:underline" style={{ color: C.ink, ...font }}>
                      <Badge team={normalizeTeam(row.team)} size={20} />{row.team.name}
                    </button>
                  ) : "—"}
                </td>
                <td className="px-4 py-2.5 font-bold" style={{ ...mono, color: C.ink }}>{row.goals}</td>
                <td className="px-4 py-2.5" style={{ ...mono, color: C.slate }}>{row.assists}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}
    </Card>
  );
}

function GlobalTeamInfluenceBoard({ onOpenClub }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.getTeamInfluenceBoard().then(setData).catch(e => setError(e.message));
  }, []);

  if (error) return <Card><p className="text-sm" style={{ color: C.red, ...font }}>{error}</p></Card>;
  if (!data) return <Loader />;

  const { season, teams, prizes } = data;

  return (
    <Card style={{ padding: 0 }}>
      <div className="px-5 py-4 flex items-center justify-between flex-wrap gap-3" style={{ borderBottom: `1px solid ${C.line}` }}>
        <h3 className="font-bold uppercase" style={{ color: C.ink, ...font }}>
          {t("comp.globalTeamInfluence")}{season ? ` · ${t("dash.season", { n: season.number })}` : ""}
        </h3>
        <InfluencePrizeBar prizes={prizes} unit="tokens" />
      </div>
      {teams.length === 0 ? (
        <p className="text-sm px-5 py-6" style={{ color: C.slate, ...font }}>{t("comp.noTeamInfluence")}</p>
      ) : (
        <div className="overflow-x-auto">
        <table className="w-full text-sm" style={{ minWidth: 420 }}>
          <thead>
            <tr>
              {[t("comp.th.pos"), t("comp.th.team"), t("comp.th.influence")].map((h, hi) => (
                <th key={hi} className="text-left px-4 py-2 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {teams.map(row => (
              <tr key={row.team?.id || row.rank} style={{ borderTop: `1px solid ${C.line}`, background: PODIUM_TINT[row.rank] || "transparent" }}>
                <td className="px-4 py-2.5 font-bold" style={{ ...mono, color: PODIUM_INK[row.rank] || C.ink }}>{row.rank}</td>
                <td className="px-4 py-2.5">
                  {row.team ? (
                    <button onClick={() => onOpenClub(row.team.id)} className="inline-flex items-center gap-2 font-semibold hover:underline" style={{ color: C.ink, ...font }}>
                      <Badge team={normalizeTeam(row.team)} size={22} />{row.team.name}
                    </button>
                  ) : "—"}
                </td>
                <td className="px-4 py-2.5 font-bold" style={{ ...mono, color: C.turf }}>
                  <span className="inline-flex items-center gap-1.5">{fmtCompact(row.influence)} <Megaphone size={13} color={C.turf} /></span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}
    </Card>
  );
}

export default Competitions;
