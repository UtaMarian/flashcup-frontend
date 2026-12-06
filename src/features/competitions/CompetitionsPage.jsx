// Lazy-loaded page, split out of App.jsx so it isn't part of the initial bundle.
import { useState, useEffect, useMemo } from "react";
import { ChevronDown, ArrowUpRight, Megaphone } from "lucide-react";
import { api } from "../../lib/api";
import { useCached, prefetch, invalidate } from "../../lib/cache";
import { C, font, mono, FormStrip, normalizeTeam, fmtDate, fmtDateShort, Badge, Pill, Dropdown, Card, ErrorNote, PrizeInfoHover, fmtCompact, FlagIcon, TROPHY_META, CoverHeader, Tabs, TabSwap, COVERS, LeagueFlag, Loader, Skeleton, TeamLink, LivePill, BotBadge } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";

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

// Global (season-wide) competitions get a distinctive look in the dropdown.
const GLOBAL_COMP_STYLE = {
  CUPA_CAMPIONILOR: { bg: "linear-gradient(100deg, #0E1B3D 0%, #2B4C8C 100%)", ink: "#F5D27A" },
  CUPA_INTERNATIONALA: { bg: "linear-gradient(100deg, #0F3B2A 0%, #1F6F4A 100%)", ink: "#E7F5EC" },
  SUPERCUPA_INTERNATIONALA: { bg: "linear-gradient(100deg, #2E1A52 0%, #6A4CA6 100%)", ink: "#F1E9FF" },
};

const LIST_TTL = 15000;

// League pyramid: championships grouped by country (in the order the
// countries first appear), top flight first.
const leagueTier = (l) => l.tier ?? l.division?.tier ?? 1;
const leagueCountry = (l) => l.countryCode || l.flag || l.id;
function sortPyramid(ligas) {
  const order = new Map();
  for (const l of ligas) if (!order.has(leagueCountry(l))) order.set(leagueCountry(l), order.size);
  return [...ligas].sort((a, b) => order.get(leagueCountry(a)) - order.get(leagueCountry(b)) || leagueTier(a) - leagueTier(b));
}

// Standings row zones, by priority: promotion / relegation (pyramid), then
// the continental places counted from 1st.
const ZONE_BG = { up: "#E3ECF8", down: "#F6E1DF", cl: "#F3FAF6", ic: "#FCEED2" };
const ZONE_BAR = { up: "#2B5C9E", down: C.red, cl: C.turf, ic: C.amberDeep };
function standingsZone(i, n, league) {
  const up = league.promotionSlots || 0, down = league.relegationSlots || 0;
  const cl = league.qualifyChampionsSlots || 0, ic = league.qualifyInternationalSlots || 0;
  if (i < up) return "up";
  if (down && i >= n - down) return "down";
  if (i < cl) return "cl";
  if (i < cl + ic) return "ic";
  return null;
}
const fetchLeagueMatches = (id) => () => api.getLeagueMatches(id).then(r => r.matches);
const fetchStandings = (id) => () => api.getStandings(id).then(r => r.standings);

/** Remembered two-way view switch (e.g. Clasament | Meciuri). */
function useViewPref(name, fallback) {
  const key = `flashcup.view.${name}`;
  const [v, setV] = useState(() => { try { return localStorage.getItem(key) || fallback; } catch { return fallback; } });
  const set = (next) => { setV(next); try { localStorage.setItem(key, next); } catch { /* storage blocked */ } };
  return [v, set];
}

function ViewSwitch({ value, onChange, options }) {
  return (
    <div className="inline-flex p-0.5 rounded-lg" role="tablist" style={{ background: "#EDEEEB" }}>
      {options.map(o => {
        const on = o.id === value;
        return (
          <button key={o.id} role="tab" aria-selected={on} onClick={() => onChange(o.id)}
            className="px-3 py-1.5 rounded-md text-xs font-bold uppercase tracking-wide transition-all"
            style={{ background: on ? C.paper : "transparent", color: on ? C.ink : C.slate, boxShadow: on ? "0 1px 3px rgba(11,20,32,0.12)" : "none", ...font }}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Collapsible match groups — league rounds ("Etapa 3") or cup rounds
 * ("Sferturi"). Opens the latest played group and the next scheduled one.
 */
function RoundGroups({ groups, onOpenMatch, onOpenClub, loading }) {
  const { t } = useI18n();
  const groupKey = groups.map(g => g.key).join(",");
  const [open, setOpen] = useState(() => new Set());
  useEffect(() => {
    const next = new Set();
    const withPlayed = groups.filter(g => g.matches.some(m => m.status === "PLAYED"));
    const withUpcoming = groups.filter(g => g.matches.some(m => m.status === "SCHEDULED" || m.status === "LIVE"));
    if (withPlayed.length) next.add(withPlayed[withPlayed.length - 1].key);
    if (withUpcoming.length) next.add(withUpcoming[0].key);
    if (next.size === 0 && groups.length) next.add(groups[0].key);
    setOpen(next);
  }, [groupKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (key) => setOpen(prev => {
    const next = new Set(prev);
    next.has(key) ? next.delete(key) : next.add(key);
    return next;
  });

  if (loading) {
    return (
      <div className="flex flex-col gap-3" aria-hidden="true">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="rounded-xl px-4 py-3 flex items-center justify-between" style={{ border: `1px solid ${C.line}`, background: "#F7F8F6" }}>
            <Skeleton w={90} h={12} /><Skeleton w={60} h={16} rounded={6} />
          </div>
        ))}
      </div>
    );
  }
  if (groups.length === 0) {
    return <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("comp.noMatches")}</p></Card>;
  }

  return (
    <div className="flex flex-col gap-3">
      {groups.map(g => {
        const isOpen = open.has(g.key);
        const playedCount = g.matches.filter(m => m.status === "PLAYED").length;
        const allPlayed = playedCount === g.matches.length;
        const live = g.matches.some(m => m.status === "LIVE");
        return (
          <div key={g.key} className="rounded-xl overflow-hidden" style={{ border: `1px solid ${C.line}` }}>
            <button onClick={() => toggle(g.key)} className="w-full flex items-center justify-between gap-3 px-4 py-3" style={{ background: "#F7F8F6" }}>
              <span className="flex items-center gap-2 min-w-0">
                <span className="text-sm font-bold uppercase tracking-wide" style={{ color: C.ink, ...font }}>{g.label}</span>
                {g.sub && <span className="text-[11px] truncate" style={{ color: C.slate, ...mono }}>{g.sub}</span>}
                {live && <LivePill small />}
              </span>
              <div className="flex items-center gap-3 shrink-0">
                <Pill tone={allPlayed ? "green" : "slate"}>{t("comp.playedCount", { n: playedCount, total: g.matches.length })}</Pill>
                <ChevronDown size={16} color={C.slate} style={{ transform: isOpen ? "rotate(180deg)" : "none", transition: "transform 150ms" }} />
              </div>
            </button>
            {isOpen && (
              <div className="flex flex-col">
                {g.matches.map(m => {
                  const ready = m.homeTeam && m.awayTeam;
                  return (
                    <div
                      key={m.id}
                      onClick={ready ? () => onOpenMatch?.(m.id) : undefined}
                      className={`flex items-center gap-2 px-4 py-2.5 transition-colors ${ready ? "cursor-pointer hover:bg-black/2" : ""}`}
                      style={{ borderTop: `1px solid ${C.line}` }}
                    >
                      <div className="flex-1 flex items-center justify-end gap-2 min-w-0">
                        {m.homeTeam
                          ? <TeamLink team={m.homeTeam} size={20} onClick={onOpenClub} nameStyle={{ fontSize: 13 }} />
                          : <span className="text-xs font-semibold" style={{ color: C.slate, ...font }}>{t("comp.tbd")}</span>}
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
                        {m.awayTeam
                          ? <TeamLink team={m.awayTeam} size={20} onClick={onOpenClub} nameStyle={{ fontSize: 13 }} />
                          : <span className="text-xs font-semibold" style={{ color: C.slate, ...font }}>{t("comp.tbd")}</span>}
                      </div>
                      <ArrowUpRight size={14} color={ready ? C.mist : "transparent"} className="shrink-0" />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

const dayRange = (ms) => {
  if (!ms.length) return "";
  const days = [...new Set(ms.map(m => fmtDateShort(m.scheduledAt)))];
  return days.length === 1 ? days[0] : `${days[0]} – ${days[days.length - 1]}`;
};

function Competitions({ isAdmin, team, initialLeagueId, onOpenClub, onOpenMatch, onOpenPlayer }) {
  const { t } = useI18n();
  const [tab, setTab] = useState("liga");
  const [selectedId, setSelectedId] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const [leagueView, setLeagueView] = useViewPref("league", "table");
  const [cupView, setCupView] = useViewPref("cup", "bracket");

  // Slim league list + current season: cached for the whole session, so
  // coming back to Competitions renders instantly.
  const { data: leagues = [], loading: leaguesLoading } = useCached("leagues:slim", () => api.listLeagues(true).then(r => r.leagues), { ttl: 60000 });
  const { data: currentSeason = null } = useCached("season:current", () => api.getCurrentSeason().then(r => r.season), { ttl: 60000 });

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
  const ligaLeagues = sortPyramid(leagues.filter(l => l.type === "LIGA" && inCurrentSeason(l)));
  const globalComps = leagues
    .filter(l => GLOBAL_COMP_TYPES.includes(l.type) && inCurrentSeason(l))
    .sort((a, b) => GLOBAL_COMP_TYPES.indexOf(a.type) - GLOBAL_COMP_TYPES.indexOf(b.type));

  // Initial pick: an explicitly requested league, then the player's own
  // team's league, then the most recent season's LIGA.
  useEffect(() => {
    if (selectedId || !leagues.length) return;
    const wanted = initialLeagueId && leagues.find(l => l.id === initialLeagueId);
    const own = team?.league?.id && leagues.find(l => l.id === team.league.id && l.type === "LIGA");
    const mostRecent = [...leagues].filter(l => l.type === "LIGA").sort((a, b) => (b.seasonNumber || 0) - (a.seasonNumber || 0))[0];
    const first = wanted || own || mostRecent;
    if (first) setSelectedId(first.id);
  }, [leagues]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-open on a specific league whenever the caller changes the request.
  useEffect(() => {
    if (!initialLeagueId || !leagues.some(l => l.id === initialLeagueId)) return;
    setSelectedId(initialLeagueId);
    setTab("liga");
  }, [initialLeagueId]); // eslint-disable-line react-hooks/exhaustive-deps

  const selected = leagues.find(l => l.id === selectedId) || null;
  const isGlobalComp = !!selected && GLOBAL_COMP_TYPES.includes(selected.type);
  const activeLeague = selected && selected.type === "LIGA" ? selected : null;
  const leagueId = activeLeague?.id || ""; // LIGA-scoped children read this

  // National cup / supercup belong to the league's country (league pyramid:
  // one cup for every division of a country); older ones to the league itself.
  const cupFor = (type) => activeLeague && leagues.find(l => l.type === type && (
    (activeLeague.countryCode && l.countryCode === activeLeague.countryCode && l.seasonNumber === activeLeague.seasonNumber)
    || l.parentLeagueId === leagueId));
  const cupLeague = isGlobalComp ? selected : PER_LEAGUE_CUP_TABS.has(tab) ? cupFor(TAB_CUP_TYPE[tab]) : null;

  const showLeague = tab === "liga" && !isGlobalComp && !!leagueId;
  const { data: standings = null } = useCached(showLeague ? `standings:${leagueId}` : null, fetchStandings(leagueId), { ttl: LIST_TTL });
  const { data: matches, loading: matchesLoading } = useCached(showLeague ? `lmatches:${leagueId}` : null, fetchLeagueMatches(leagueId), { ttl: LIST_TTL });
  const { data: cupMatches = [], loading: cupLoading, reload: reloadCup } = useCached(cupLeague ? `lmatches:${cupLeague.id}` : null, fetchLeagueMatches(cupLeague?.id), { ttl: LIST_TTL });

  // Warm everything one click away while the browser is idle: the other
  // view of this league, its national cups, and the continental cups.
  useEffect(() => {
    if (!leagueId) return;
    prefetch(`standings:${leagueId}`, fetchStandings(leagueId), { ttl: LIST_TTL });
    prefetch(`lmatches:${leagueId}`, fetchLeagueMatches(leagueId), { ttl: LIST_TTL });
    for (const type of Object.values(TAB_CUP_TYPE)) {
      const c = cupFor(type);
      if (c) prefetch(`lmatches:${c.id}`, fetchLeagueMatches(c.id), { ttl: LIST_TTL });
    }
    for (const g of globalComps) prefetch(`lmatches:${g.id}`, fetchLeagueMatches(g.id), { ttl: LIST_TTL });
  }, [leagueId, leagues.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const simulateCupMatch = async (id) => {
    setError(""); setBusyId(id);
    try {
      await api.simulateMatch(id);
      invalidate("lmatches:");
      invalidate("standings:");
      reloadCup();
    } catch (e) { setError(e.message); } finally { setBusyId(null); }
  };

  const compLabel = l => l.type === "LIGA" ? `${l.name} (${t(`status.${l.status}`)})` : l.name;
  // Continental competitions first, visually set apart; then the championships.
  const dropdownOptions = [...globalComps, ...ligaLeagues];
  const byId = Object.fromEntries(dropdownOptions.map(l => [l.id, l]));
  const labels = Object.fromEntries(dropdownOptions.map(l => [l.id, compLabel(l)]));
  const renderCompOption = (id) => {
    const l = byId[id];
    if (!l) return labels[id] ?? id;
    const trophy = GLOBAL_COMP_STYLE[l.type] && TROPHY_META[l.type]?.image;
    return (
      <span className="inline-flex items-center gap-2">
        {trophy
          ? <img src={trophy} alt="" className="h-5 w-auto object-contain" style={{ filter: "drop-shadow(0 1px 2px rgba(0,0,0,0.4))" }} />
          : <LeagueFlag flag={l.flag} size={16} />}
        <span>{compLabel(l)}</span>
      </span>
    );
  };
  const globalStyle = (id) => {
    const s = GLOBAL_COMP_STYLE[byId[id]?.type];
    return s ? { background: s.bg, color: s.ink, boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.12)" } : null;
  };
  const lastGlobal = globalComps.length ? [globalComps[globalComps.length - 1].id] : [];
  // A separator after the continental cups and after each country's divisions.
  const dividers = [...lastGlobal, ...ligaLeagues
    .filter((l, i) => i < ligaLeagues.length - 1 && leagueCountry(ligaLeagues[i + 1]) !== leagueCountry(l))
    .map(l => l.id)];
  const cl = activeLeague?.qualifyChampionsSlots || 0;
  const ic = activeLeague?.qualifyInternationalSlots || 0;
  const places = (a, b) => a === b ? t("comp.pz.place", { n: a }) : t("comp.pz.places", { a, b });
  const leaguePrizeRows = !activeLeague ? [] : [
    [t("comp.pz.champion"), t("comp.pz.championV")],
    ...(cl >= 2 ? [[t("comp.pz.cl", { p: places(2, cl) }), t("comp.pz.clV")]] : []),
    // The champion always takes the winner prize, even when it qualifies.
    ...(cl + ic >= Math.max(cl + 1, 2) ? [[t("comp.pz.ic", { p: places(Math.max(cl + 1, 2), cl + ic) }), t("comp.pz.icV")]] : []),
    [t("comp.pz.rest"), t("comp.pz.restV")],
    ...((activeLeague.prizePercent ?? 100) !== 100 ? [[t("comp.pz.share"), t("comp.pz.shareV", { p: activeLeague.prizePercent })]] : []),
  ];

  const cupRounds = BRACKET_ROUND_ORDER
    .map(name => ({ name, matches: cupMatches.filter(m => m.bracketRound === name) }))
    .filter(r => r.matches.length > 0);
  const cupGroups = cupRounds.map(r => ({ key: r.name, label: t(`bracket.${r.name}`), sub: dayRange(r.matches), matches: r.matches }));
  const leagueGroups = useMemo(() => {
    const byRound = new Map();
    for (const m of matches || []) {
      if (!byRound.has(m.round)) byRound.set(m.round, []);
      byRound.get(m.round).push(m);
    }
    return [...byRound.entries()].sort((a, b) => a[0] - b[0])
      .map(([round, ms]) => ({ key: String(round), label: t("comp.round", { n: round }), sub: dayRange(ms), matches: ms }));
  }, [matches, t]);

  if (leaguesLoading) return <Loader />;

  return (
    <div className="flex flex-col gap-6">
      <CoverHeader
        dense
        image={COVERS.campionat}
        eyebrow={currentSeason ? t("auth.seasonN", { n: currentSeason.number }) : t("nav.competitions")}
        title={t("nav.competitions")}
        right={dropdownOptions.length > 0
          ? <Dropdown value={selectedId} options={dropdownOptions.map(l => l.id)} onChange={setSelectedId} labels={labels}
              renderOption={renderCompOption} optionStyle={globalStyle} buttonStyle={globalStyle} dividerAfter={dividers} />
          : null}
      />

      {!isGlobalComp && <Tabs tabs={tabs} active={tab} onChange={setTab} />}

      <TabSwap k={isGlobalComp ? `g:${selectedId}` : tab} className="flex flex-col gap-6">
      {ligaLeagues.length === 0 && !isGlobalComp && <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("comp.noChampionship")}</p></Card>}

      {tab === "liga" && !isGlobalComp && activeLeague && (
        <div className="flex flex-col gap-4">
          {activeLeague.status === "DRAFT" && (
            <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("comp.draftBefore")} <b>{t("status.DRAFT")}</b> {t("comp.draftAfter")}</p></Card>
          )}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <h3 className="font-bold uppercase inline-flex items-center gap-2" style={{ color: C.ink, ...font }}>
              <LeagueFlag flag={activeLeague.flag} size={18} /> {activeLeague.name}
              {leagueTier(activeLeague) > 1 && <Pill tone="slate">{t("comp.tierN", { n: leagueTier(activeLeague) })}</Pill>}
            </h3>
            <ViewSwitch value={leagueView} onChange={setLeagueView}
              options={[{ id: "table", label: t("comp.view.table") }, { id: "matches", label: t("comp.view.matches") }]} />
          </div>

          {leagueView === "table" ? (
          <Card style={{ padding: 0 }}>
            <div className="px-5 py-4 flex items-center justify-between flex-wrap gap-2" style={{ borderBottom: `1px solid ${C.line}` }}>
              <h3 className="font-bold uppercase text-sm" style={{ color: C.ink, ...font }}>{t("comp.standings")}</h3>
              <div className="flex items-center gap-3">
                <span className="hidden sm:flex items-center gap-2 flex-wrap">
                  {activeLeague.promotionSlots > 0 && <Pill tone="blue">{t("comp.promotion", { n: activeLeague.promotionSlots })}</Pill>}
                  {cl > 0 && <Pill tone="green">{t("comp.qualChampions", { n: cl })}</Pill>}
                  {ic > 0 && <Pill tone="amber">{t("comp.qualInternational", { n: ic })}</Pill>}
                  {activeLeague.relegationSlots > 0 && <Pill tone="red">{t("comp.relegation", { n: activeLeague.relegationSlots })}</Pill>}
                </span>
                <PrizeInfoHover title={t("comp.prizesLeague")} rows={leaguePrizeRows} />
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
                  const zone = standingsZone(i, standings.length, activeLeague);
                  return (
                  <tr key={row.team.id} style={{ borderTop: `1px solid ${C.line}`, background: zone ? ZONE_BG[zone] : "transparent" }}>
                    <td className="px-4 py-2.5" style={{ ...mono, boxShadow: zone ? `inset 3px 0 0 ${ZONE_BAR[zone]}` : "none" }}>{i + 1}</td>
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
          ) : (
            <RoundGroups groups={leagueGroups} loading={matchesLoading} onOpenMatch={onOpenMatch} onOpenClub={onOpenClub} />
          )}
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
                <div className="flex items-center gap-3">
                  <ViewSwitch value={cupView} onChange={setCupView}
                    options={[{ id: "bracket", label: t("comp.view.bracket") }, { id: "matches", label: t("comp.view.matches") }]} />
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
              </div>
            {cupView === "matches" ? (
              <RoundGroups groups={cupGroups} loading={cupLoading} onOpenMatch={onOpenMatch} onOpenClub={onOpenClub} />
            ) : cupLoading ? (
              <div className="flex gap-6 overflow-hidden" aria-hidden="true">
                {[0, 1, 2].map(i => (
                  <div key={i} className="flex flex-col gap-4" style={{ width: 240 }}>
                    <Skeleton w={80} h={12} />
                    <Skeleton w={240} h={74} rounded={12} />
                    <Skeleton w={240} h={74} rounded={12} />
                  </div>
                ))}
              </div>
            ) : (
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
                                <div key={side} className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-sm" style={{ background: played && ((side === "home" ? m.homeGoals : m.awayGoals) > (side === "home" ? m.awayGoals : m.homeGoals)) ? "#F3FAF6" : "transparent" }}>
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
                                className="w-full mt-2 px-2 py-1.5 rounded-sm text-[10px] font-bold uppercase" style={{ background: C.turf, color: C.chalk, ...font, opacity: busyId === m.id ? 0.5 : 1 }}>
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
            )}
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
  const { data = null, error: err } = useCached(`board:players:${leagueId}`, () => api.getLeagueInfluenceBoard(leagueId), { ttl: 20000 });
  const error = err?.message || "";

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
  const { data = null, error: err } = useCached(`board:scorers:${leagueId}`, () => api.getLeagueTopScorers(leagueId), { ttl: 20000 });
  const error = err?.message || "";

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
                  {row.user?.isBot ? (
                    <span className="font-semibold inline-flex items-center gap-1.5" style={{ color: C.ink, ...font }}>
                      {row.user.nationality && <FlagIcon nationality={row.user.nationality} size={13} />}
                      {row.user.firstName} {row.user.lastName}
                      <BotBadge />
                    </span>
                  ) : row.user ? (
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
  const { data = null, error: err } = useCached("board:teams", () => api.getTeamInfluenceBoard(), { ttl: 20000 });
  const error = err?.message || "";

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
