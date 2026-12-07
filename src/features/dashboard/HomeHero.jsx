import { useEffect, useState } from "react";
import { Users, Newspaper, Trophy, ChevronRight } from "lucide-react";
import { api } from "../../lib/api";
import { C, font, Badge, IconStat, COVERS, RESOURCE_ICON, TROPHY_META, trophyScopeLabel } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";

/* ---------------------------------------------------------
   HOME BANNER — who you play for and how the season is going.

   Left: the club crest, season + league, a greeting and the
   quick stats. Right: a trophy shelf with what the club has won
   THIS season (GET /teams/:id/profile → trophies filtered by
   currentSeasonNumber); empty, it shows ghost trophies to aim for.
   Clicking the shelf opens the club's full trophy case (My team).
--------------------------------------------------------- */

function useSeasonTrophies(teamId) {
  const [state, setState] = useState({ season: null, trophies: null });
  useEffect(() => {
    if (!teamId) return undefined;
    let alive = true;
    api.getTeamProfile(teamId)
      .then((p) => {
        if (!alive) return;
        const season = p.currentSeasonNumber ?? null;
        const trophies = season == null ? [] : (p.trophies || []).filter(tr => tr.seasonNumber === season);
        setState({ season, trophies });
      })
      .catch(() => alive && setState({ season: null, trophies: [] }));
    return () => { alive = false; };
  }, [teamId]);
  return state;
}

function TrophyShelf({ season, trophies, onOpen }) {
  const { t } = useI18n();
  const loading = trophies === null;
  const won = trophies || [];
  return (
    <button type="button" onClick={onOpen}
      className="group w-full md:w-[300px] shrink-0 rounded-xl text-left transition-colors"
      style={{ background: "rgba(7,12,20,0.55)", border: "1px solid rgba(242,169,59,0.28)", backdropFilter: "blur(4px)" }}>
      <div className="flex items-center justify-between gap-2 px-3.5 pt-3">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em]" style={{ color: C.amber, ...font }}>
          <Trophy size={12} /> {season != null ? t("home.seasonTrophies", { n: season }) : t("home.trophies")}
        </span>
        {won.length > 0 && (
          <span className="text-[11px] font-bold rounded-full px-2 py-0.5" style={{ background: C.amber, color: C.ink, ...font }}>×{won.length}</span>
        )}
      </div>

      <div className="flex items-end gap-2 px-3.5 pt-2 overflow-x-auto" style={{ minHeight: 78 }}>
        {loading ? null : won.length ? won.map(tr => {
          const meta = TROPHY_META[tr.competitionType] || TROPHY_META.LIGA;
          const label = trophyScopeLabel(tr, t);
          return (
            <img key={tr.id} src={meta.image} alt={label} title={label} draggable={false}
              className="fl-trophy shrink-0" style={{ height: 70, width: "auto", filter: "drop-shadow(0 4px 8px rgba(0,0,0,0.55))" }} />
          );
        }) : ["LIGA", "CUPA_INTERNA", "CUPA_CAMPIONILOR"].map(type => (
          <img key={type} src={TROPHY_META[type].image} alt="" draggable={false}
            className="shrink-0" style={{ height: 58, width: "auto", filter: "grayscale(1) brightness(0.45)", opacity: 0.55 }} />
        ))}
      </div>
      {/* shelf */}
      <div className="mx-2.5 h-1.5 rounded-full" style={{ background: "linear-gradient(90deg, rgba(242,169,59,0.15), rgba(242,169,59,0.55), rgba(242,169,59,0.15))" }} />

      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-[11px]" style={{ color: "rgba(245,247,242,0.72)", ...font }}>
        <span className="min-w-0">{loading ? " " : won.length ? won.map(tr => trophyScopeLabel(tr, t)).join(" · ") : t("home.noTrophies")}</span>
        <ChevronRight size={14} className="shrink-0 transition-transform group-hover:translate-x-0.5" color={C.amber} />
      </div>
    </button>
  );
}

export default function HomeHero({ team, user, progression, activityCount, onOpenTeam }) {
  const { t } = useI18n();
  const { season, trophies } = useSeasonTrophies(team.id);
  const league = team.league?.name;
  return (
    <div className="relative rounded-2xl overflow-hidden">
      <div aria-hidden="true" className="absolute inset-0"
        style={{ backgroundImage: `url(${COVERS.echipa})`, backgroundSize: "cover", backgroundPosition: "center" }} />
      <div aria-hidden="true" className="absolute inset-0"
        style={{ background: `radial-gradient(70% 120% at 0% 0%, ${team.color}55 0%, transparent 60%), linear-gradient(100deg, rgba(8,13,22,0.94) 0%, rgba(8,13,22,0.8) 50%, rgba(8,13,22,0.6) 100%)` }} />

      <div className="relative z-10 p-5 md:p-6 flex flex-col md:flex-row md:items-center gap-5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-4">
            <span className="rounded-2xl p-1.5 shrink-0" style={{ background: "rgba(255,255,255,0.08)", boxShadow: `0 0 0 2px ${team.color}88, 0 8px 24px -8px rgba(0,0,0,0.6)` }}>
              <Badge team={team} size={64} />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-[0.22em] truncate" style={{ color: C.amber, ...font }}>
                {[season != null ? t("dash.season", { n: season }) : null, league].filter(Boolean).join(" · ")}
              </div>
              <h1 className="text-2xl md:text-3xl font-bold uppercase leading-tight truncate" style={{ color: C.chalk, ...font, letterSpacing: 0.5 }}>{team.name}</h1>
              <div className="text-sm mt-0.5" style={{ color: "rgba(245,247,242,0.7)", ...font }}>{t("home.hello", { name: user.firstName })}</div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-x-7 gap-y-3">
            <IconStat dark iconCell={RESOURCE_ICON.LEVEL} label={t("dash.stat.level")} value={progression?.level ?? user.level} />
            <IconStat dark icon={Users} label={t("dash.stat.teammates")} value={team.players.length} />
            <IconStat dark icon={Newspaper} label={t("dash.stat.activity10")} value={activityCount} />
          </div>
        </div>

        <TrophyShelf season={season} trophies={trophies} onOpen={onOpenTeam} />
      </div>
    </div>
  );
}
