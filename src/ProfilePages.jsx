import React, { useState, useEffect, useCallback } from "react";
import { ChevronLeft, Users, Target, Zap, Swords, Handshake, TrendingUp, MessageCircle, Gauge } from "lucide-react";
import { api } from "./lib/api";
import { FriendActionButton } from "./Social.jsx";
import {
  C, font, mono, Badge, Pill, Card, SectionTitle, Bar, normalizeTeam, fmtDateShort, fmtCompact,
  positionGroup, VALID_POSITIONS, PositionBadge, orderSquad, initials, FlagIcon, TROPHY_META, TRAIT_LIST, ATTRIBUTE_MAX,
  CoverHeader, LeagueLinkEyebrow, IconStat, Tabs, TabSwap, COVERS, RESOURCE_ICON, ResourceIcon, MvpMedal, MvpLigaTrophy,
  trophyScopeLabel, trophyPlaceLabel, LeagueFlag, Loader,
} from "./ui.jsx";
import AchievementGrid, { PrestigeCrest } from "./Achievements.jsx";
import { TraitPill, parseTraits } from "./training/TraitsPanel.jsx";
import { useI18n } from "./i18n.jsx";
import { authorityTier } from "./Authority.jsx";
import { PlayerCardView } from "./PlayerCard.jsx";

const FLAGGED_TROPHY_TYPES = new Set(["LIGA", "CUPA_INTERNA", "MVP_LIGA", "SUPERCUPA_NATIONALA", "GHETA_AUR"]);
const POS_GROUP_KEYS = ["ALL", "GK", "DEF", "MID", "FWD"];

/**
 * Trophy shelf — the whole (uncropped) trophy, its type/scope caption below,
 * and season / date / placement on hover. Shared by the club page and the
 * player page.
 */
export function TrophyCase({ trophies }) {
  const { t } = useI18n();
  if (trophies.length === 0) return <span className="text-sm" style={{ color: C.slate, ...font }}>{t("pp.trophyCaseEmpty")}</span>;
  return (
    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5">
      {trophies.map((tr, i) => {
        const meta = TROPHY_META[tr.competitionType] || TROPHY_META.LIGA;
        const isMvpLiga = tr.competitionType === "MVP_LIGA";
        const place = trophyPlaceLabel(tr, t);
        const hover = `${t("pp.trophyHover", { n: tr.seasonNumber, date: fmtDateShort(tr.awardedAt) })}${place ? ` · ${place}` : ""}`;
        const showFlag = tr.countryCode && FLAGGED_TROPHY_TYPES.has(tr.competitionType);
        return (
          <div
            key={tr.id}
            title={hover}
            className="fl-anim-trophy-in flex flex-col items-center gap-2 p-2.5 rounded-xl"
            style={{ background: "whitesmoke", border: `1px solid ${C.line}`, animationDelay: `${Math.min(i, 12) * 55}ms` }}
          >
            <div className="fl-trophy fl-trophy-glow flex items-center justify-center overflow-hidden rounded-lg" style={{ height: 88 }}>
              {isMvpLiga
                ? <MvpLigaTrophy tier={tr.tier || 1} width={40} />
                : <img src={meta.image} alt={t(`trophy.${TROPHY_META[tr.competitionType] ? tr.competitionType : "LIGA"}.label`)} className="h-full w-auto max-w-full object-contain" style={{ filter: "drop-shadow(0 3px 6px rgba(0,0,0,0.18))" }} />}
            </div>
            <div className="text-[11px] font-bold text-center leading-tight inline-flex items-center justify-center gap-1" style={{ color: C.ink, ...font }}>
              {showFlag && <LeagueFlag flag={tr.countryCode} size={12} />}
              {trophyScopeLabel(tr, t)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------
   SQUAD TABLE — shared by the club page + "Echipa mea"
--------------------------------------------------------- */
function SquadRow({ p, onOpenPlayer }) {
  return (
    <tr style={{ borderBottom: `1px solid ${C.line}` }} className="hover:bg-black/[0.015]">
      <td className="px-4 py-2.5">
        <button onClick={() => onOpenPlayer(p.id)} className="font-semibold hover:underline flex items-center gap-1.5" style={{ color: C.turf, ...font }}>
          <FlagIcon nationality={p.nationality} />{p.firstName} {p.lastName}
        </button>
      </td>
      <td className="px-4 py-2.5"><PositionBadge pos={p.position} /></td>
      <td className="px-4 py-2.5 w-44">
        <div className="flex items-center gap-2">
          <div className="w-20"><Bar value={p.level} max={150} color={p.level > 75 ? C.turf : p.level > 30 ? C.amber : C.red} height={6} /></div>
          <span className="inline-flex items-center gap-1" style={mono}>{p.level}<ResourceIcon cell={RESOURCE_ICON.LEVEL} size={14} /></span>
        </div>
      </td>
      <td className="px-4 py-2.5">
        <span className="inline-flex items-center gap-2" style={mono}>
          <span className="inline-flex items-center gap-1"><Target size={13} color={C.slate} />{p.totalGoals}</span>
          <span style={{ color: C.line }}>·</span>
          <span className="inline-flex items-center gap-1"><Handshake size={13} color={C.slate} />{p.totalAssists}</span>
        </span>
      </td>
      <td className="px-4 py-2.5 font-bold" style={{ color: C.turf, ...mono }}>{fmtCompact(p.seasonInfluence ?? 0)}</td>
    </tr>
  );
}

function SquadGroupHeader({ label, count }) {
  return (
    <tr style={{ background: "#F7F8F6" }}>
      <td colSpan={5} className="px-4 py-1.5 text-[11px] font-bold uppercase tracking-widest" style={{ color: C.slate, ...font }}>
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
              <th className="text-left px-4 py-2.5 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>
                <span className="inline-flex items-center gap-1"><TrendingUp size={13} color={C.amberDeep} /> {t("trf.thLevel")}</span>
              </th>
              <th className="text-left px-4 py-2.5 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>
                <span className="inline-flex items-center gap-1.5">
                  <Target size={13} color={C.amberDeep} /> {t("trf.thGoals")}
                  <span style={{ color: C.line }}>/</span>
                  <Handshake size={13} color={C.amberDeep} /> {t("pp.pases")}
                </span>
              </th>
              <th className="text-left px-4 py-2.5 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>
                <span className="inline-flex items-center gap-1"><Zap size={13} color={C.amberDeep} /> {t("comp.th.influence")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {vStarters.length > 0 && <SquadGroupHeader label={t("mt.starters")} count={vStarters.length} />}
            {vStarters.map(p => <SquadRow key={p.id} p={p} onOpenPlayer={onOpenPlayer} />)}
            {vBench.length > 0 && <SquadGroupHeader label={starters.length ? t("mt.bench") : t("mt.squadNoXI")} count={vBench.length} />}
            {vBench.map(p => <SquadRow key={p.id} p={p} onOpenPlayer={onOpenPlayer} />)}
            {vStarters.length === 0 && vBench.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-sm" style={{ color: C.slate, ...font }}>{t("pp.noneOnPos")}</td></tr>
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

      <div className="text-sm" style={{ color: C.slate, ...font }}>{team.city || "—"} · {team.league?.name || t("dash.noLeague")}</div>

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
export function ClubPage({ teamId, onBack, onOpenPlayer, onOpenCompetitions }) {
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
      <button onClick={onBack} className="flex items-center gap-1.5 text-sm font-bold uppercase" style={{ color: C.slate, ...font }}>
        <ChevronLeft size={16} /> {t("pp.back")}
      </button>
      <TeamProfileView data={data} onOpenPlayer={onOpenPlayer} onOpenCompetitions={onOpenCompetitions} />
    </div>
  );
}

/* ---------------------------------------------------------
   PLAYER PROFILE PAGE
--------------------------------------------------------- */
export function PlayerProfilePage({ userId, me, onBack, onOpenClub, onMessage, onUserChanged }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [friendStatus, setFriendStatus] = useState(null);
  const [friendBusy, setFriendBusy] = useState(false);

  const canSocial = !!me?.id && me.id !== userId;

  const load = useCallback(() => {
    api.getPlayerProfile(userId).then(setData).catch(e => setError(e.message));
  }, [userId]);

  useEffect(() => { setData(null); load(); }, [load]);

  useEffect(() => {
    if (!canSocial) { setFriendStatus(null); return; }
    api.chatFriendStatus(userId).then(({ status }) => setFriendStatus(status)).catch(() => setFriendStatus(null));
  }, [userId, canSocial]);

  const friendAct = async (fn) => {
    setFriendBusy(true);
    try { const { status } = await fn(); setFriendStatus(status); }
    catch (e) { setError(e.message); }
    finally { setFriendBusy(false); }
  };

  if (error) return <ErrorPage error={error} onBack={onBack} />;
  if (!data) return <Loader full />;

  const { user, trophies, teamHistory, transfers = [], seasonStats, achievements = [], card } = data;
  const traits = Object.values(parseTraits(user.traitsJson));
  // MVP · Campionat (MVP_LIGA) and the Golden Boot (GHETA_AUR) are personal
  // awards — they belong under "Distincții", not the club-trophy cabinet.
  const PERSONAL_TROPHY_TYPES = new Set(["MVP_LIGA", "GHETA_AUR"]);
  const distinctions = trophies.filter(x => PERSONAL_TROPHY_TYPES.has(x.competitionType));
  const teamTrophies = trophies.filter(x => !PERSONAL_TROPHY_TYPES.has(x.competitionType));

  return (
    <div className="flex flex-col gap-6">
      <button onClick={onBack} className="flex items-center gap-1.5 text-sm font-bold uppercase" style={{ color: C.slate, ...font }}>
        <ChevronLeft size={16} /> {t("pp.back")}
      </button>

      <CoverHeader
        image={COVERS.echipa}
        eyebrow={user.position
          ? <span className="inline-flex items-center gap-1.5"><PositionBadge pos={user.position} size="sm" /> {VALID_POSITIONS.includes(user.position) ? t(`pos.${user.position}`) : user.position}</span>
          : t("role.PLAYER")}
        title={
          <div className="flex flex-col gap-1.5">
            <span className="inline-flex items-center gap-2.5"><FlagIcon nationality={user.nationality} size={22} />{user.firstName} {user.lastName}<PrestigeCrest achievements={achievements} size={30} /></span>
            {user.team && (
              <button
                onClick={() => onOpenClub(user.team.id)}
                title={t("pp.currentTeam")}
                className="inline-flex items-center gap-2 self-start px-2 py-1 rounded-md transition-colors hover:bg-white/10"
                style={{ background: "rgba(255,255,255,0.10)" }}
              >
                <Badge team={normalizeTeam(user.team)} size={20} />
                <span className="text-sm font-semibold normal-case" style={{ color: C.chalk, ...font, letterSpacing: 0 }}>{user.team.name}</span>
              </button>
            )}
          </div>
        }
        right={
          <div className="flex flex-col items-end gap-2.5 shrink-0">
            <div className="w-14 h-14 rounded-full flex items-center justify-center text-lg font-bold" style={{ background: "rgba(255,255,255,0.12)", color: C.chalk, ...font }}>
              {initials(`${user.firstName} ${user.lastName}`)}
            </div>
            {canSocial && (
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  onClick={() => onMessage?.(userId)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold uppercase tracking-wide transition-colors"
                  style={{ background: C.amber, color: C.ink, ...font }}
                >
                  <MessageCircle size={14} /> {t("chat.sendMessage")}
                </button>
                <FriendActionButton
                  status={friendStatus}
                  busy={friendBusy}
                  onAdd={() => friendAct(() => api.chatAddFriend(userId))}
                  onAccept={() => friendAct(() => api.chatAcceptFriend(userId))}
                  onRemove={() => friendAct(() => api.chatRemoveFriend(userId))}
                />
              </div>
            )}
          </div>
        }
      >
        <IconStat dark iconCell={RESOURCE_ICON.LEVEL} label={t("dash.stat.level")} value={user.level} />
        <IconStat dark icon={Target} label={t("pp.stat.goalsCareer")} value={user.totalGoals} />
        <IconStat dark icon={Handshake} label={t("pp.stat.assistsCareer")} value={user.totalAssists} />
        <IconStat dark icon={Swords} label={t("pp.stat.matchesCareer")} value={user.totalMatches} />
        <IconStat dark iconCell={RESOURCE_ICON.MVP} label="MVP" value={user.mvpCount ?? 0} />
      </CoverHeader>

      {card && (
        <div className="flex justify-center">
          <PlayerCardView card={card} width={260} />
        </div>
      )}

      {((user.mvpCount ?? 0) > 0 || distinctions.length > 0) && (
        <Card>
          <SectionTitle eyebrow={t("pp.distEyebrow")} title={t("pp.distinctions")} />
          {/* Distinctions read like trophies: a single row of graphics, name
              beneath each, full detail on hover. */}
          <div className="flex gap-4 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {distinctions.map((d, i) => {
              const place = trophyPlaceLabel(d, t);
              return (
                <div
                  key={d.id}
                  className="fl-anim-trophy-in flex flex-col items-center gap-2 shrink-0 text-center"
                  style={{ width: 116, animationDelay: `${i * 60}ms` }}
                  title={`${t("pp.distHover", { scope: trophyScopeLabel(d, t), n: d.seasonNumber, date: fmtDateShort(d.awardedAt) })}${place ? ` · ${place}` : ""}`}
                >
                  <div className="fl-trophy fl-trophy-glow fl-trophy-float flex items-center justify-center" style={{ height: 60 }}>
                    {d.competitionType === "GHETA_AUR"
                      ? <img src={TROPHY_META.GHETA_AUR.image} alt={t("trophy.GHETA_AUR.label")} className="w-auto object-contain" style={{ height: 56, filter: "drop-shadow(0 3px 6px rgba(0,0,0,0.22))" }} />
                      : <MvpLigaTrophy tier={d.tier || 1} width={40} />}
                  </div>
                  <div className="text-[11px] font-bold leading-tight" style={{ color: C.ink, ...font }}>{trophyScopeLabel(d, t)}</div>
                </div>
              );
            })}
            {(user.mvpCount ?? 0) > 0 && (
              <div
                className="fl-anim-trophy-in flex flex-col items-center gap-2 shrink-0 text-center"
                style={{ width: 116, animationDelay: `${distinctions.length * 60}ms` }}
                title={t("pp.mvpHover", { n: user.mvpCount, w: user.mvpCount === 1 ? t("pp.matchWordOne") : t("pp.matchWordMany") })}
              >
                <div className="fl-trophy-glow fl-trophy-float flex items-center justify-center" style={{ height: 60 }}>
                  <MvpMedal count={user.mvpCount} size={52} />
                </div>
                <div className="text-[11px] font-bold leading-tight" style={{ color: C.ink, ...font }}>
                  {t("pp.mvpOfMatch")} <span style={{ color: C.slate, ...mono }}>×{user.mvpCount}</span>
                </div>
              </div>
            )}
          </div>
        </Card>
      )}

      <Card>
        <SectionTitle eyebrow={t("pp.currentSeason")} title={t("pp.statistics")} />
        <div className="grid sm:grid-cols-2 gap-4 mb-6">
          <div className="p-4 rounded-lg" style={{ background: "#F7F8F6" }}>
            <IconStat icon={Target} label={t("trf.thGoals")} value={seasonStats.goals} />
          </div>
          <div className="p-4 rounded-lg" style={{ background: "#F7F8F6" }}>
            <IconStat icon={Handshake} label={t("trf.thAssists")} value={seasonStats.assists} />
          </div>
        </div>
        <div className="text-xs uppercase tracking-widest mb-3" style={{ color: C.slate, ...font }}>{t("train.attributes")}</div>
        <div className="flex flex-col gap-3">
          {TRAIT_LIST.map(tr => (
            <div key={tr.key} className="flex items-center gap-4">
              <div className="w-24 shrink-0 text-sm font-bold" style={{ color: C.ink, ...font }}>{t(`attr.${tr.key}`)}</div>
              <div className="flex-1"><Bar value={user[tr.field] ?? 0} max={ATTRIBUTE_MAX} color={C.turf} height={10} /></div>
              <div className="w-14 text-right text-sm font-bold" style={mono}>{user[tr.field] ?? 0}</div>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <SectionTitle title={t("ach.title")} />
        {traits.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-4">
            {traits.map(tr => <TraitPill key={tr} trait={tr} />)}
          </div>
        )}
        <AchievementGrid achievements={achievements} canClaim={!!me?.id && me.id === user.id} onClaimed={() => onUserChanged?.()} />
      </Card>

      <Card>
        <SectionTitle eyebrow={t("pp.trophyEyebrow")} title={t("pp.tabTrophies")} />
        <TrophyCase trophies={teamTrophies} />
      </Card>

      <Card>
        <SectionTitle title={t("mt.tabTransfers")} />
        {transfers.length === 0 && <span className="text-sm" style={{ color: C.slate, ...font }}>{t("pp.noTransfers")}</span>}
        <div className="flex flex-col gap-2">
          {transfers.map(tf => (
            <div key={tf.id} className="flex items-center justify-between px-3 py-2.5 rounded-lg" style={{ background: "#F7F8F6" }}>
              <div className="flex items-center gap-2 text-sm min-w-0" style={{ color: C.ink, ...font }}>
                <span className="truncate">{tf.fromTeam?.name || t("trf.freeAgent")}</span>
                <span style={{ color: C.slate }}>→</span>
                <span className="font-semibold truncate">{tf.toTeam.name}</span>
                <Pill tone={tf.fee > 0 ? "amber" : "green"}>{tf.fee > 0 ? fmtCompact(tf.fee) : t("trf.free")}</Pill>
              </div>
              <span className="text-xs shrink-0" style={{ color: C.slate, ...mono }}>{fmtDateShort(tf.createdAt)}</span>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <SectionTitle title={t("pp.teamHistory")} />
        {teamHistory.length === 0 && <span className="text-sm" style={{ color: C.slate, ...font }}>{t("pp.noHistory")}</span>}
        <div className="flex flex-col gap-2">
          {teamHistory.map(h => (
            <div key={h.id} className="flex items-center justify-between px-3 py-2.5 rounded-lg" style={{ background: "#F7F8F6" }}>
              <div className="flex items-center gap-2.5">
                <Badge team={normalizeTeam(h.team)} size={26} />
                <button onClick={() => onOpenClub(h.team.id)} className="text-sm font-semibold hover:underline" style={{ color: C.ink, ...font }}>{h.team.name}</button>
                <Pill tone={h.reason === "JOINED" ? "green" : h.reason === "TRANSFERRED" ? "amber" : "red"}>{t(`reason.${h.reason}`) === `reason.${h.reason}` ? h.reason : t(`reason.${h.reason}`)}</Pill>
              </div>
              <span className="text-xs" style={{ color: C.slate, ...mono }}>
                {fmtDateShort(h.joinedAt)} {h.leftAt ? `→ ${fmtDateShort(h.leftAt)}` : `→ ${t("pp.present")}`}
              </span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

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
