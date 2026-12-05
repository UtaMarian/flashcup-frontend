import { useState, useEffect } from "react";
import { ChevronRight, Lock, Sparkles, Clock, Zap } from "lucide-react";
import { api } from "../../lib/api";
import { C, font, mono, Badge, Card, normalizeTeam, fmtDate, fmtDateShort, fmtTime, Tabs, COVERS, COMPETITION_META, ScoreBoxes, fmtCompact, RESOURCE_ICON, ResourceIcon, Skeleton, SkeletonMatchRow, isDerbyPair, LivePill } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import { OPEN_WINDOW_MS } from "./Stadium.jsx";

/* ---------------------------------------------------------
   PLAYER MATCHES — the "Meciuri" screen for player/manager roles.
   Only their team's fixtures (league + its cups), grouped by
   calendar day (matches sharing a day sit side by side), never
   by matchday. Three tabs: Jucate / Deschise (open now) / Toate.
   A compact header previews the next fixture with a shortcut
   straight into the stadium choreography editor.
--------------------------------------------------------- */

const DAY_MS = 24 * 60 * 60 * 1000;

function dayKey(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function fmtDayLabel(iso) {
  const now = new Date();
  const k = dayKey(iso);
  if (k === dayKey(now)) return "Azi";
  if (k === dayKey(new Date(now.getTime() + DAY_MS))) return "Mâine";
  if (k === dayKey(new Date(now.getTime() - DAY_MS))) return "Ieri";
  const s = new Date(iso).toLocaleDateString("ro-RO", { weekday: "long", day: "numeric", month: "long" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** A fixture is "open" once it's within the choreography window (or played). */
const isMatchOpen = (m) =>
  m.status === "PLAYED" ||
  new Date(m.scheduledAt).getTime() - Date.now() <= OPEN_WINDOW_MS;

/** Level in a small framed chip with the level icon — sits at the outer end of
 *  a team name, roughly half the name's height. */
function LevelChip({ n }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-sm shrink-0 leading-none"
      style={{ height: 21, padding: "0 6px", border: `1px solid ${C.amber}80`, background: `${C.amber}22` }}
      title={`Nivel ${n}`}
    >
      <ResourceIcon cell={RESOURCE_ICON.LEVEL} size={13} />
      <span className="text-[12px] font-bold tabular-nums" style={{ color: C.amber, ...mono }}>{n}</span>
    </span>
  );
}

/** [lvl name crest] · [center glyph] · [crest name lvl] — the trio centred as
 *  one group. Level chips (preview only) sit on the outer flank of each team,
 *  mirrored. When `onTeamClick` is given each team side becomes its own link
 *  (crest + name) that stops propagation, so a clickable card can still route
 *  the teams to their club page. */
function FixtureRow({ home, away, center, crest = 42, homeLevel = null, awayLevel = null, onTeamClick }) {
  const { t } = useI18n();
  const nm = (team) => team?.name || t("stad.tbd");
  const side = (team, chip, isHome) => {
    const cls = `min-w-0 flex items-center gap-2 ${isHome ? "flex-row-reverse" : ""}`;
    const inner = (
      <>
        <Badge team={team} size={crest} />
        <span className="truncate text-sm font-bold uppercase tracking-wide" style={{ color: C.chalk, ...font }}>{nm(team)}</span>
        {chip}
      </>
    );
    return onTeamClick && team?.id ? (
      <button
        type="button"
        className={`${cls} cursor-pointer transition-opacity hover:opacity-70`}
        onClick={(e) => { e.stopPropagation(); onTeamClick(team.id); }}
      >
        {inner}
      </button>
    ) : (
      <div className={cls}>{inner}</div>
    );
  };
  return (
    <div className="flex items-center justify-center gap-3 md:gap-4">
      {side(home, homeLevel != null && <LevelChip n={homeLevel} />, true)}
      {center}
      {side(away, awayLevel != null && <LevelChip n={awayLevel} />, false)}
    </div>
  );
}

/** VS glyph for a scheduled fixture / score plate for a played one. */
function MatchCenter({ m, played }) {
  if (played) {
    return (
      <div className="flex flex-col items-center gap-1 shrink-0">
        <ScoreBoxes home={m.homeGoals} away={m.awayGoals} size={30} />
        {m.penaltyScore && (
          <span className="text-[9px] uppercase tracking-wide" style={{ color: C.mist, ...mono }}>pen. {m.penaltyScore}</span>
        )}
      </div>
    );
  }
  return (
    <div
      className="shrink-0 flex items-center justify-center rounded-lg"
      style={{ width: 34, height: 34, background: `${C.amber}1F`, border: `1px solid ${C.amber}66` }}
    >
      <span className="text-[11px] font-black tracking-wider" style={{ color: C.amber, ...font }}>VS</span>
    </div>
  );
}

/** Fantasy-styled fixture card. The whole card links to the match (stadium /
 *  report); the two team sides link to their club page instead. */
function MatchCard({ m, onOpenMatch, onOpenClub }) {
  const { t } = useI18n();
  const meta = COMPETITION_META[m._comp] || COMPETITION_META.LIGA;
  const compLabel = COMPETITION_META[m._comp] ? t(`comp.${m._comp}`) : t("comp.LIGA");
  const played = m.status === "PLAYED";
  const open = isMatchOpen(m);
  const home = normalizeTeam(m.homeTeam);
  const away = normalizeTeam(m.awayTeam);
  const hi = m.homeInfluence || 0;
  const ai = m.awayInfluence || 0;
  const totInf = hi + ai;
  const opensDate = new Date(new Date(m.scheduledAt).getTime() - OPEN_WINDOW_MS);
  const go = () => onOpenMatch(m.id);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={go}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } }}
      className="group relative rounded-xl overflow-hidden cursor-pointer transition-transform hover:-translate-y-px focus:outline-hidden"
      style={{ background: C.ink, border: `1px solid ${meta.accent}44`, boxShadow: "0 6px 20px rgba(11,20,32,0.22)" }}
    >
      <div className="absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(120% 100% at 0% 0%, ${meta.accent}3D, transparent 55%)` }} />
      <div className="absolute inset-0 pointer-events-none" style={{ background: "linear-gradient(115deg, transparent 42%, rgba(255,255,255,0.05) 50%, transparent 58%)" }} />
      <div className="absolute left-0 inset-y-0 w-[3px]" style={{ background: meta.accent, boxShadow: `0 0 14px ${meta.accent}` }} />
      <div
        className="absolute inset-0 pointer-events-none opacity-0 group-hover:opacity-100 group-focus:opacity-100 transition-opacity"
        style={{ background: `${meta.accent}12`, boxShadow: `inset 0 0 0 1px ${meta.accent}` }}
      />

      <div className="relative px-4 py-3 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-sm shrink-0" style={{ background: meta.accent, color: "#fff", ...font }}>
              {compLabel}
            </span>
            {isDerbyPair(m.homeTeam, m.awayTeam) && (
              <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-sm shrink-0" style={{ background: C.red, color: "#fff", ...font }} title={t("derby.badge")}>Derby</span>
            )}
            {m.bracketRound && (
              <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-sm shrink-0" style={{ background: "rgba(255,255,255,0.10)", color: C.chalk, ...font }}>
                {t(`bracket.${m.bracketRound}`)}
              </span>
            )}
          </div>
          <span className="text-[9px] font-bold uppercase tracking-widest shrink-0 inline-flex items-center gap-1" style={{ color: open && !played ? C.amber : C.mist, ...font }}>
            {m.status === "LIVE"
              ? <LivePill small />
              : played
              ? t("pm.tabPlayed")
              : open
                ? <><Zap size={10} /> {t("pm.openNow")}</>
                : <><Lock size={10} /> {t("pm.opensOn", { date: fmtDateShort(opensDate) })}</>}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="shrink-0 inline-flex items-center gap-1.5 text-xs w-[52px]" style={{ color: C.mist, ...mono }}>
            <Clock size={12} /> {fmtTime(m.scheduledAt)}
          </span>
          <div className="flex-1 min-w-0">
            <FixtureRow home={home} away={away} onTeamClick={onOpenClub} center={<MatchCenter m={m} played={played} />} />
          </div>
          <ChevronRight size={18} className="shrink-0 opacity-40 group-hover:opacity-80 transition-opacity" color={C.mist} />
        </div>

        {!played && totInf > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-[9px] font-bold uppercase tracking-widest shrink-0" style={{ color: C.amber, ...mono }}>+{fmtCompact(hi)}</span>
            <div className="flex-1 h-1.5 rounded-full overflow-hidden flex" style={{ background: "rgba(255,255,255,0.08)" }}>
              <div style={{ width: `${(hi / totInf) * 100}%`, background: C.amber }} />
              <div style={{ width: `${(ai / totInf) * 100}%`, background: "#5C7D9E" }} />
            </div>
            <span className="text-[9px] font-bold uppercase tracking-widest shrink-0" style={{ color: "#8FB2D4", ...mono }}>+{fmtCompact(ai)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

/** Compact header preview of the next fixture — crests, kickoff, squad levels,
 *  crowd influence, and a shortcut into the choreography editor. */
function NextMatchPreview({ fixture, onOpenMatch }) {
  const { t } = useI18n();
  const [rich, setRich] = useState(null);

  useEffect(() => {
    setRich(null);
    if (!fixture?.id) return;
    let alive = true;
    api.getMatch(fixture.id).then(({ match }) => { if (alive) setRich(match); }).catch(() => {});
    return () => { alive = false; };
  }, [fixture?.id]);

  const m = rich || fixture;
  const home = normalizeTeam(m.homeTeam);
  const away = normalizeTeam(m.awayTeam);
  const open = isMatchOpen(m);
  const hl = rich ? rich.homeTotalLevel : null;
  const al = rich ? rich.awayTotalLevel : null;
  const hi = m.homeInfluence || 0;
  const ai = m.awayInfluence || 0;

  return (
    <div className="rounded-lg px-3.5 py-3 flex flex-col gap-2.5" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.10)" }}>
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-widest inline-flex items-center gap-1.5" style={{ color: C.mist, ...font }}>
          <Sparkles size={11} color={C.amber} /> {t("pm.nextMatch")}
        </span>
        <span className="text-[10px] uppercase tracking-widest" style={{ color: C.amber, ...mono }}>{fmtDate(m.scheduledAt)}</span>
      </div>

      <FixtureRow
        home={home}
        away={away}
        crest={40}
        homeLevel={hl}
        awayLevel={al}
        center={
          <div className="shrink-0 flex items-center justify-center rounded-lg" style={{ width: 32, height: 32, background: `${C.amber}1F`, border: `1px solid ${C.amber}66` }}>
            <span className="text-[10px] font-black tracking-wider" style={{ color: C.amber, ...font }}>VS</span>
          </div>
        }
      />

      <div className="flex items-center gap-2.5">
        <span className="text-[11px] font-bold tabular-nums shrink-0" style={{ color: C.amber, ...mono }}>+{fmtCompact(hi)}</span>
        <div className="flex-1 h-2 rounded-full overflow-hidden flex" style={{ background: "rgba(255,255,255,0.08)" }}>
          <div style={{ width: `${hi + ai > 0 ? (hi / (hi + ai)) * 100 : 50}%`, background: C.amber }} />
          <div style={{ width: `${hi + ai > 0 ? (ai / (hi + ai)) * 100 : 50}%`, background: "#5C7D9E" }} />
        </div>
        <span className="text-[11px] font-bold tabular-nums shrink-0" style={{ color: "#8FB2D4", ...mono }}>+{fmtCompact(ai)}</span>
      </div>

      <div className="flex items-center justify-between gap-3 pt-0.5">
        <span className="text-[9px] font-bold uppercase tracking-[0.2em]" style={{ color: C.mist, ...font }}>
          {t("vs.influence")}
          {!open && <span style={{ color: "rgba(245,247,242,0.5)" }}> · {t("pm.opensOn", { date: fmtDateShort(new Date(new Date(m.scheduledAt).getTime() - OPEN_WINDOW_MS)) })}</span>}
        </span>
        <button
          onClick={() => onOpenMatch(m.id)}
          className="px-3.5 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wide inline-flex items-center gap-1.5 transition-opacity hover:opacity-90"
          style={{ background: C.amber, color: C.ink, ...font }}
        >
          <Sparkles size={12} /> {t("pm.addChoreo")}
        </button>
      </div>
    </div>
  );
}

export function PlayerMatches({ team, onOpenMatch, onOpenClub }) {
  const { t } = useI18n();
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("deschise");

  // Every match of the team this season, in every competition — league,
  // national cup, continental cups and both supercups (GET /teams/:id/matches).
  useEffect(() => {
    if (!team?.id) { setLoading(false); return; }
    setLoading(true);
    api.getTeamMatches(team.id)
      .then(({ matches }) => setMatches(matches.map(m => ({ ...m, _comp: m.league?.type || "LIGA" }))))
      .catch(() => setMatches([]))
      .finally(() => setLoading(false));
  }, [team?.id]);

  if (!team) return <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("squad.noTeam")}</p></Card>;
  if (loading) {
    return (
      <div className="flex flex-col gap-5">
        <span className="sr-only" role="status" aria-live="polite">{t("common.loading")}</span>
        <div className="rounded-xl p-4 flex items-center justify-between gap-3" style={{ background: C.ink }} aria-hidden="true">
          <div className="flex flex-col gap-2">
            <Skeleton dark w={100} h={10} />
            <Skeleton dark w={140} h={18} />
          </div>
          <Skeleton dark w={44} h={44} rounded={999} />
        </div>
        <div className="flex gap-2" aria-hidden="true">
          <Skeleton w={90} h={30} rounded={8} />
          <Skeleton w={90} h={30} rounded={8} />
          <Skeleton w={90} h={30} rounded={8} />
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {[0, 1, 2, 3].map(i => (
            <div key={i} className="rounded-xl p-4 flex flex-col gap-3" style={{ background: C.ink }} aria-hidden="true">
              <Skeleton dark w={70} h={10} />
              <SkeletonMatchRow dark />
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (!team.league) return <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("pm.noLeague")}</p></Card>;

  const played = matches.filter(m => m.status === "PLAYED");
  // LIVE matches stay in the open list (with a LIVE tag) until their final whistle.
  const scheduled = matches.filter(m => m.status === "SCHEDULED" || m.status === "LIVE");
  const openNow = scheduled.filter(isMatchOpen);
  const nextFixture = scheduled[0] || null;

  const view =
    tab === "jucate" ? [...played].reverse()
    : tab === "deschise" ? openNow
    : matches;

  // Group the visible, date-sorted list into runs of the same calendar day.
  const groups = [];
  view.forEach(m => {
    const k = dayKey(m.scheduledAt);
    const last = groups[groups.length - 1];
    if (last && last.key === k) last.items.push(m);
    else groups.push({ key: k, iso: m.scheduledAt, items: [m] });
  });

  const emptyMsg = tab === "deschise" ? t("pm.noOpenMatches") : t("pm.noneInCategory");

  return (
    <div className="flex flex-col gap-5">
      {/* compact header + next-fixture preview */}
      <div className="relative rounded-xl overflow-hidden">
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `linear-gradient(105deg, rgba(11,20,32,0.95), rgba(11,20,32,0.55)), url(${COVERS.stadion})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        />
        <div className="relative z-10 p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[10px] uppercase tracking-[0.22em]" style={{ color: C.amber, fontWeight: 700, ...font }}>{team.league.name}</div>
              <h2 className="text-xl md:text-2xl font-bold uppercase" style={{ color: C.chalk, ...font, letterSpacing: 0.5 }}>{t("nav.match")}</h2>
            </div>
            <Badge team={normalizeTeam(team)} size={44} />
          </div>
          {nextFixture
            ? <NextMatchPreview fixture={nextFixture} onOpenMatch={onOpenMatch} />
            : <div className="text-xs" style={{ color: "rgba(245,247,242,0.6)", ...font }}>{t("pm.seasonDone")}</div>}
        </div>
      </div>

      <Tabs
        tabs={[
          { id: "jucate", label: t("pm.tabPlayed") },
          { id: "deschise", label: t("pm.tabOpen") },
          { id: "toate", label: t("pm.tabAll") },
        ]}
        active={tab}
        onChange={setTab}
      />

      <div key={tab} className="flex flex-col gap-6 fl-anim-tab">
        {groups.length === 0 && <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{emptyMsg}</p></Card>}
        {groups.map(g => (
          <div key={g.key} className="flex flex-col gap-2.5">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold uppercase tracking-widest" style={{ color: C.slate, ...font }}>{fmtDayLabel(g.iso)}</span>
              <span className="h-px flex-1" style={{ background: C.line }} />
              <span className="text-[10px] uppercase tracking-widest" style={{ color: C.mist, ...mono }}>
                {g.items.length} {g.items.length === 1 ? "meci" : "meciuri"}
              </span>
            </div>
            <div className={`grid gap-3 ${g.items.length > 1 ? "md:grid-cols-2" : ""}`}>
              {g.items.map(m => <MatchCard key={m.id} m={m} onOpenMatch={onOpenMatch} onOpenClub={onOpenClub} />)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
