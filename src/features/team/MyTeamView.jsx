import React, { useState, useEffect } from "react";
import { Users, Clock } from "lucide-react";
import { api } from "../../lib/api";
import { C, font, mono, PositionBadge, orderSquad, normalizeTeam, Badge, Card, SectionTitle, fmtCompact, FlagIcon, RESOURCE_ICON, IconStat, CoverHeader, LeagueLinkEyebrow, Tabs, TabSwap, COVERS, LoginSignal, Skeleton, SkeletonRows, PitchFormation, LevelBadge, BallIcon, GoalsBadge, InfluenceIcon, MvpBadge, MvpIcon, BotBadge, PlayerNameLink } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import { ShareButton } from "../share/ShareButton.jsx";
import { TrophyCase, SeasonHistoryTable } from "../../app/lazyPages.js";

/* ---------------------------------------------------------
   ECHIPA MEA — read-only view styled after the Manager screen:
   pitch with the saved Prim 11, squad table (goals / assists /
   matches / level / activity), tactics. No editing controls.
   Reads straight from the `team` payload (GET /api/teams/:id,
   which already carries players + lineup + kit colours).
--------------------------------------------------------- */
function tacLabel(t, kind, val) {
  if (!val) return "—";
  const key = `tac.${kind}.${val}`;
  const out = t(key);
  return out === key ? val : out;
}

export function MyTeamView({ team, loading, onOpenPlayer, onOpenCompetitions }) {
  const { t } = useI18n();
  const busy = loading || !team;
  const [tab, setTab] = useState("echipa");
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    if (!team?.id) { setProfile(null); return; }
    if (tab === "echipa" || profile) return;
    api.getTeamProfile(team.id).then(setProfile).catch(() => {});
  }, [tab, team?.id, profile]);

  if (!loading && !team) {
    return <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("squad.noTeam")}</p></Card>;
  }

  const players = team?.players || [];
  const lineup = team?.lineup || null;
  const { starters, bench } = orderSquad(players, lineup);
  const totalLevel = players.reduce((s, p) => s + (p.level || 0), 0);
  const badgeTeam = team ? normalizeTeam(team) : null;

  const iconTh = (Icon, label) => (
    <th className="px-3 py-3 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }} title={label}>
      <span className="inline-flex items-center justify-center"><Icon size={14} color={C.amberDeep} /></span>
    </th>
  );

  const groupHeader = (label, count) => (
    <tr key={`h-${label}`} style={{ background: "#F7F8F6" }}>
      <td colSpan={7} className="px-4 py-1.5 text-[11px] font-bold uppercase tracking-widest" style={{ color: C.slate, ...font }}>
        {label} <span style={{ color: C.mist }}>· {count}</span>
      </td>
    </tr>
  );

  const row = (p, idx) => (
    <tr key={p.id} style={{ borderBottom: `1px solid ${C.line}`, background: idx % 2 ? "#FAF9F4" : C.paper }} className="hover:bg-black/1.5">
      <td className="px-4 py-2.5 font-semibold">
        <PlayerNameLink player={p} onOpen={onOpenPlayer} style={{ color: p.isBot ? C.ink : C.turf, ...font }}>
          <FlagIcon nationality={p.nationality} />{p.firstName} {p.lastName}
        </PlayerNameLink>
      </td>
      <td className="px-3 py-2.5"><PositionBadge pos={p.position} /></td>
      <td className="px-3 py-2.5 text-center"><GoalsBadge goals={p.seasonGoals} title={t("mt.thGoals")} /></td>
      <td className="px-3 py-2.5 text-center"><MvpBadge count={p.seasonMvps} title={t("mt.thMvps")} /></td>
      <td className="px-3 py-2.5 text-center whitespace-nowrap" title={t("mt.thInfluence")}>{Math.round(p.seasonInfluence || 0) > 0 && <span className="inline-flex items-center gap-1" style={mono}>{fmtCompact(Math.round(p.seasonInfluence))}<InfluenceIcon size={16} /></span>}</td>
      <td className="px-3 py-2.5 text-center">
        <LevelBadge level={p.level} size={24} />
      </td>
      <td className="px-3 py-2.5 text-center">{p.isBot ? <BotBadge /> : <LoginSignal lastLoginAt={p.lastLoginAt} />}</td>
    </tr>
  );

  return (
    <div className="flex flex-col gap-6">
      {busy ? (
        <Card><Skeleton w={240} h={26} /><div className="mt-3"><Skeleton w={150} h={12} /></div></Card>
      ) : (
        <CoverHeader
          image={COVERS.echipa}
          eyebrow={<LeagueLinkEyebrow league={team.league} onOpen={onOpenCompetitions} fallback={t("dash.noLeague")} />}
          title={team.name}
          right={(
            <div className="flex flex-col items-end gap-2">
              <Badge team={badgeTeam} size={56} />
              <ShareButton type="team" id={team.id} variant="dark" text={t("share.text.myTeam", { name: team.name })} />
            </div>
          )}
        >
          <IconStat dark iconCell={RESOURCE_ICON.LEVEL} label={t("vs.totalLevel")} value={totalLevel} />
          <IconStat dark icon={Users} label={t("dash.players")} value={players.length} />
          <IconStat dark iconCell={RESOURCE_ICON.CASH} label={t("pp.clubBudget")} value={fmtCompact(team.budget ?? 0)} />
        </CoverHeader>
      )}

      {!busy && (
        <Tabs
          tabs={[
            { id: "echipa", label: t("mt.tabTeam") },
            { id: "trofee", label: t("pp.tabTrophies") },
            { id: "istoric", label: t("pp.tabSeasons") },
          ]}
          active={tab}
          onChange={setTab}
        />
      )}

      <TabSwap k={busy ? "loading" : tab} className="flex flex-col gap-6">
      {tab === "trofee" && (
        <Card>
          <SectionTitle eyebrow={t("pp.trophyEyebrow")} title={t("pp.tabTrophies")} />
          {profile
            ? <React.Suspense fallback={<SkeletonRows rows={4} />}><TrophyCase trophies={profile.trophies || []} /></React.Suspense>
            : <SkeletonRows rows={4} />}
        </Card>
      )}

      {tab === "istoric" && (
        <Card>
          <SectionTitle title={t("pp.seasonHistory")} />
          {profile
            ? <React.Suspense fallback={<SkeletonRows rows={4} />}><SeasonHistoryTable seasonRecords={profile.seasonRecords || []} trophies={profile.trophies || []} teamName={team.name} /></React.Suspense>
            : <SkeletonRows rows={4} />}
        </Card>
      )}

      {(busy || tab === "echipa") && (
      <div className="grid xl:grid-cols-[1.05fr_1fr] gap-6 items-start">
        <Card style={{ padding: 0 }}>
          <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: `1px solid ${C.line}` }}>
            <h3 className="font-bold uppercase text-sm" style={{ color: C.ink, ...font }}>{t("mt.lotTitle")}</h3>
            {!busy && <span className="text-xs" style={{ color: C.slate, ...font }}>{t("mt.playersCount", { n: players.length })}</span>}
          </div>
          {busy ? (
            <div className="p-5">
              <SkeletonRows rows={9} cols={[{ w: "32%" }, { w: "9%" }, { w: "7%" }, { w: "7%" }, { w: "7%" }, { w: "20%" }, { w: "9%" }]} />
            </div>
          ) : (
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
                    {iconTh(Clock, t("mt.thActive"))}
                  </tr>
                </thead>
                <tbody>
                  {[
                    starters.length > 0 && groupHeader(t("mt.starters"), starters.length),
                    ...starters.map((p, i) => row(p, i)),
                    bench.length > 0 && groupHeader(starters.length ? t("mt.bench") : t("mt.squadNoXI"), bench.length),
                    ...bench.map((p, i) => row(p, i)),
                  ]}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <h3 className="font-bold uppercase text-sm mb-3" style={{ color: C.ink, ...font }}>{t("mt.prim11Title")}</h3>
          <PitchFormation
            lineup={lineup}
            squad={players}
            primary={team?.color || C.turf}
            secondary={team?.color2 || "#FFFFFF"}
            loading={busy}
          />
          <div className="mt-4">
            <h4 className="text-xs uppercase tracking-widest mb-2" style={{ color: C.slate, ...font }}>{t("lu.tactics")}</h4>
            {busy ? (
              <div className="grid grid-cols-3 gap-2"><Skeleton h={46} /><Skeleton h={46} /><Skeleton h={46} /></div>
            ) : lineup && lineup.style ? (
              <div className="grid grid-cols-3 gap-2">
                {[
                  [t("tac.lblStyle"), tacLabel(t, "style", lineup.style)],
                  [t("tac.lblMarking"), tacLabel(t, "mark", lineup.marking)],
                  [t("tac.lblPressing"), tacLabel(t, "press", lineup.pressing)],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-md px-2 py-2 text-center" style={{ background: "#14181C" }}>
                    <div className="text-[9px] uppercase tracking-widest" style={{ color: "rgba(255,255,255,0.55)", ...font }}>{k}</div>
                    <div className="text-xs font-bold mt-0.5" style={{ color: "#fff", ...font }}>{v}</div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm" style={{ color: C.slate, ...font }}>{t("mt.noTactics")}</p>
            )}
          </div>
        </Card>
      </div>
      )}
      </TabSwap>
    </div>
  );
}
