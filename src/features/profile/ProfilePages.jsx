import React, { useState, useEffect, useCallback } from "react";
import { ChevronLeft, Users, Gauge, Clock } from "lucide-react";
import { api } from "../../lib/api";
import {
  C, font, mono, Badge, Pill, Card, SectionTitle, normalizeTeam, fmtCompact,
  positionGroup, PositionBadge, orderSquad, FlagIcon, TROPHY_META,
  CoverHeader, LeagueLinkEyebrow, IconStat, Tabs, TabSwap, COVERS, RESOURCE_ICON, ResourceIcon,
  trophyScopeLabel, Loader, LevelBadge, LoginSignal,
  BallIcon, GoalsBadge, InfluenceIcon, MvpBadge, MvpIcon, BotBadge, PlayerNameLink,
} from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import { ShareButton } from "../share/ShareButton.jsx";
import { authorityTier } from "../manager/Authority.jsx";
import TrophyCabinet, { trophyPiece } from "./TrophyCabinet.jsx";
const POS_GROUP_KEYS = ["ALL", "GK", "DEF", "MID", "FWD"];

/**
 * Trophy cabinet — walnut case with glass shelves, spotlights and a brass
 * plate under every trophy (season / date / placement on hover). Shared by
 * the club page, the player page and "Echipa mea".
 */
export function TrophyCase({ trophies }) {
  const { t } = useI18n();
  return <TrophyCabinet pieces={trophies.map(tr => trophyPiece(tr, t))} emptyText={t("pp.trophyCaseEmpty")} />;
}

/* ---------------------------------------------------------
   SQUAD TABLE — shared by the club page + "Echipa mea"
--------------------------------------------------------- */
function SquadRow({ p, onOpenPlayer }) {
  const { t } = useI18n();
  const influence = Math.round(p.seasonInfluence || 0);
  return (
    <tr style={{ borderBottom: `1px solid ${C.line}` }} className="hover:bg-black/1.5">
      <td className="px-4 py-2.5">
        <PlayerNameLink player={p} onOpen={onOpenPlayer} className="font-semibold" style={{ color: p.isBot ? C.ink : C.turf, ...font }}>
          <FlagIcon nationality={p.nationality} />{p.firstName} {p.lastName}
        </PlayerNameLink>
      </td>
      <td className="px-4 py-2.5"><PositionBadge pos={p.position} /></td>
      <td className="px-3 py-2.5 text-center"><GoalsBadge goals={p.seasonGoals} title={t("mt.thGoals")} /></td>
      <td className="px-3 py-2.5 text-center"><MvpBadge count={p.seasonMvps} title={t("mt.thMvps")} /></td>
      <td className="px-3 py-2.5 text-center whitespace-nowrap" title={t("mt.thInfluence")}>
        {influence > 0 && <span className="inline-flex items-center gap-1" style={mono}>{fmtCompact(influence)}<InfluenceIcon size={16} /></span>}
      </td>
      <td className="px-3 py-2.5 text-center"><LevelBadge level={p.level} size={24} /></td>
      <td className="px-3 py-2.5 text-center">{p.isBot ? <BotBadge /> : <LoginSignal lastLoginAt={p.lastLoginAt} />}</td>
    </tr>
  );
}

function SquadGroupHeader({ label, count }) {
  return (
    <tr style={{ background: "#F7F8F6" }}>
      <td colSpan={7} className="px-4 py-1.5 text-[11px] font-bold uppercase tracking-widest" style={{ color: C.slate, ...font }}>
        {label} <span style={{ color: C.mist }}>· {count}</span>
      </td>
    </tr>
  );
}

function SquadTable({ squad, lineup, onOpenPlayer }) {
  const { t } = useI18n();
  const [filter, setFilter] = useState("ALL");
  const { starters, bench } = orderSquad(squad, lineup);
  const keep = (p) => filter === "ALL" || positionGroup(p.position) === filter;
  const vStarters = starters.filter(keep);
  const vBench = bench.filter(keep);
  const groupLabel = (k) => k === "ALL" ? t("pp.posAll") : t(`posgrp.${k}`);
  const iconTh = (Icon, label) => (
    <th className="px-3 py-2.5 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }} title={label}>
      <span className="inline-flex items-center justify-center"><Icon size={14} color={C.amberDeep} /></span>
    </th>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2 flex-wrap">
        {POS_GROUP_KEYS.map(k => (
          <button key={k} onClick={() => setFilter(k)}
            className="px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wide transition-colors"
            style={{ background: filter === k ? C.ink : "#EEF0ED", color: filter === k ? C.chalk : C.slate, ...font }}>
            {groupLabel(k)}
          </button>
        ))}
        <span className="ml-auto text-xs self-center" style={{ color: C.slate, ...font }}>{t("pp.playersCount", { n: squad.length })}</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr style={{ borderBottom: `1px solid ${C.line}` }}>
              <th className="text-left px-4 py-2.5 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("trf.thPlayer")}</th>
              <th className="text-left px-4 py-2.5 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("trf.thPos")}</th>
              {iconTh(BallIcon, t("mt.thGoals"))}
              {iconTh(MvpIcon, t("mt.thMvps"))}
              {iconTh(InfluenceIcon, t("mt.thInfluence"))}
              <th className="px-3 py-2.5 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("trf.thLevel")}</th>
              {iconTh(Clock, t("mt.thActive"))}
            </tr>
          </thead>
          <tbody>
            {vStarters.length > 0 && <SquadGroupHeader label={t("mt.starters")} count={vStarters.length} />}
            {vStarters.map(p => <SquadRow key={p.id} p={p} onOpenPlayer={onOpenPlayer} />)}
            {vBench.length > 0 && <SquadGroupHeader label={starters.length ? t("mt.bench") : t("mt.squadNoXI")} count={vBench.length} />}
            {vBench.map(p => <SquadRow key={p.id} p={p} onOpenPlayer={onOpenPlayer} />)}
            {vStarters.length === 0 && vBench.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-sm" style={{ color: C.slate, ...font }}>{t("pp.noneOnPos")}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SeasonHistoryTable({ seasonRecords }) {
  const { t } = useI18n();
  if (seasonRecords.length === 0) return <span className="text-sm" style={{ color: C.slate, ...font }}>{t("pp.noSeasons")}</span>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr style={{ borderBottom: `1px solid ${C.line}` }}>
            {[t("pp.sh.season"), t("pp.sh.league"), t("pp.sh.place"), t("pp.sh.mp"), t("pp.sh.w"), t("pp.sh.d"), t("pp.sh.l"), t("pp.sh.gf"), t("pp.sh.ga"), t("pp.sh.pts"), t("pp.sh.natCup"), t("pp.sh.totalInf"), t("pp.sh.star")].map((h, hi) => (
              <th key={hi} className="text-left px-4 py-2.5 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {seasonRecords.map(r => (
            <tr key={r.id} style={{ borderBottom: `1px solid ${C.line}` }}>
              <td className="px-4 py-2.5 font-bold" style={mono}>#{r.seasonNumber}</td>
              <td className="px-4 py-2.5" style={{ color: C.ink, ...font }}>{r.leagueName}</td>
              <td className="px-4 py-2.5" style={mono}>{r.finalPosition ?? "—"}</td>
              <td className="px-4 py-2.5" style={mono}>{r.wins != null ? r.wins + r.draws + r.losses : "—"}</td>
              <td className="px-4 py-2.5" style={mono}>{r.wins ?? "—"}</td>
              <td className="px-4 py-2.5" style={mono}>{r.draws ?? "—"}</td>
              <td className="px-4 py-2.5" style={mono}>{r.losses ?? "—"}</td>
              <td className="px-4 py-2.5" style={mono}>{r.goalsFor ?? "—"}</td>
              <td className="px-4 py-2.5" style={mono}>{r.goalsAgainst ?? "—"}</td>
              <td className="px-4 py-2.5 font-bold" style={mono}>{r.points ?? "—"}</td>
              <td className="px-4 py-2.5">{r.cupResult ? <Pill tone={r.cupResult === "WINNER" ? "green" : "amber"}>{t(`cup.${r.cupResult}`)}</Pill> : "—"}</td>
              <td className="px-4 py-2.5" style={mono}>{fmtCompact(r.totalInfluence)}</td>
              <td className="px-4 py-2.5" style={{ color: C.ink, ...font }}>{r.starPlayerName || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------------------------------------------------------
   TEAM PROFILE VIEW — global header + tabbed sections.
   Shared by ClubPage (any club) and the "Echipa mea" menu.
--------------------------------------------------------- */
export function TeamProfileView({ data, onOpenPlayer, onOpenCompetitions }) {
  const { t } = useI18n();
  const [tab, setTab] = useState("lot");
  const { team, totalLevel, squad, lineup, trophies, seasonRecords, manager, lastSeasonTrophies, lastSeasonNumber, influenceRank } = data;
  const badgeTeam = normalizeTeam(team);
  const budget = fmtCompact(team.budget ?? 0);
  const managerName = manager ? `${manager.firstName} ${manager.lastName}`.trim() : null;
  const lastTrophies = lastSeasonTrophies || [];

  return (
    <div className="flex flex-col gap-6">
      <div className="relative">
        <CoverHeader
          image={COVERS.echipa}
          eyebrow={<LeagueLinkEyebrow league={team.league} onOpen={onOpenCompetitions} fallback={t("dash.noLeague")} />}
          title={team.name}
          subtitle={managerName ? t("mt.managerLine", { name: managerName }) : null}
          right={
            <div className="relative shrink-0">
              <Badge team={badgeTeam} size={56} />
              {influenceRank != null && (
                <span
                  className="absolute -bottom-1.5 -right-1.5 min-w-[22px] h-[22px] px-1 rounded-full flex items-center justify-center text-[11px] font-bold"
                  style={{ background: C.amber, color: C.ink, border: `2px solid ${C.ink}`, ...mono }}
                  title={t("mt.teamRank")}
                >
                  #{influenceRank}
                </span>
              )}
            </div>
          }
        >
          <IconStat dark iconCell={RESOURCE_ICON.LEVEL} label={t("vs.totalLevel")} value={totalLevel} />
          <IconStat dark icon={Users} label={t("dash.players")} value={squad.length} />
          <IconStat dark iconCell={RESOURCE_ICON.CASH} label={t("pp.clubBudget")} value={budget} />
          {manager && team.managerAuthority != null && (
            <span title={t(`auth.effect.${authorityTier(team.managerAuthority)}`)}>
              <IconStat dark icon={Gauge} label={t("auth.short")} value={`${team.managerAuthority} · ${t(`auth.tier.${authorityTier(team.managerAuthority)}`)}`} />
            </span>
          )}
        </CoverHeader>

        {lastTrophies.length > 0 && (
          <div
            className="absolute bottom-3 right-4 z-20 hidden sm:flex items-end gap-2"
            title={t("mt.lastSeasonTrophies", { n: lastSeasonNumber ?? "" })}
          >
            {lastTrophies.slice(0, 5).map((tr, i) => (
              <img
                key={tr.id}
                src={(TROPHY_META[tr.competitionType] || TROPHY_META.LIGA).image}
                alt={trophyScopeLabel(tr, t)}
                className="w-auto object-contain fl-trophy-float"
                style={{ height: 72, filter: "drop-shadow(0 3px 7px rgba(0,0,0,0.6))", animationDelay: `${i * 320}ms` }}
              />
            ))}
            {lastTrophies.length > 5 && (
              <span className="text-sm font-bold self-center" style={{ color: C.chalk, ...mono }}>+{lastTrophies.length - 5}</span>
            )}
          </div>
        )}
      </div>

      <Tabs
        tabs={[
          { id: "lot", label: t("pp.tabSquad") },
          { id: "trofee", label: t("pp.tabTrophies") },
          { id: "istoric", label: t("pp.tabSeasons") },
        ]}
        active={tab}
        onChange={setTab}
      />

      <TabSwap k={tab} className="flex flex-col gap-6">
      {tab === "lot" && (
        <Card style={{ padding: 0 }}>
          <div className="p-5">
            {squad.length === 0
              ? <span className="text-sm" style={{ color: C.slate, ...font }}>{t("pp.emptySquad")}</span>
              : <SquadTable squad={squad} lineup={lineup} onOpenPlayer={onOpenPlayer} />}
          </div>
        </Card>
      )}

      {tab === "trofee" && (
        <Card>
          <SectionTitle eyebrow={t("pp.trophyEyebrow")} title={t("pp.tabTrophies")} />
          <TrophyCase trophies={trophies} />
        </Card>
      )}

      {tab === "istoric" && (
        <Card>
          <SectionTitle title={t("pp.seasonHistory")} />
          <SeasonHistoryTable seasonRecords={seasonRecords} />
        </Card>
      )}
      </TabSwap>
    </div>
  );
}

/* ---------------------------------------------------------
   CLUB PAGE
--------------------------------------------------------- */
export function ClubPage({ teamId, myTeamId, onBack, onOpenPlayer, onOpenCompetitions }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api.getTeamProfile(teamId).then(setData).catch(e => setError(e.message));
  }, [teamId]);

  useEffect(() => { setData(null); load(); }, [load]);

  if (error) return <ErrorPage error={error} onBack={onBack} />;
  if (!data) return <Loader full />;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <button onClick={onBack} className="flex items-center gap-1.5 text-sm font-bold uppercase" style={{ color: C.slate, ...font }}>
          <ChevronLeft size={16} /> {t("pp.back")}
        </button>
        <ShareButton type="team" id={teamId} text={t(myTeamId === teamId ? "share.text.myTeam" : "share.text.team", { name: data.team?.name || "" })} />
      </div>
      <TeamProfileView data={data} onOpenPlayer={onOpenPlayer} onOpenCompetitions={onOpenCompetitions} />
    </div>
  );
}

/* Public player profile lives in PlayerProfile.jsx; re-exported so existing imports keep working. */
export { PlayerProfilePage } from "./PlayerProfile.jsx";

function ErrorPage({ error, onBack }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-4">
      <button onClick={onBack} className="flex items-center gap-1.5 text-sm font-bold uppercase" style={{ color: C.slate, ...font }}>
        <ChevronLeft size={16} /> {t("pp.back")}
      </button>
      <Card><p className="text-sm" style={{ color: C.red, ...font }}>{error}</p></Card>
    </div>
  );
}
