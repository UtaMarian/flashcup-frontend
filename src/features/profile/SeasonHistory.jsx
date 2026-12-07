/* ---------------------------------------------------------
   SEASON HISTORY — a compact table for a club and for a player: one row
   per season (championship, final place as a medal, key numbers, what the
   season led to, the trophies won), expanding into the full detail. The
   newest PAGE seasons show first; the rest behind "show all", so 50+
   seasons stay short.
--------------------------------------------------------- */
import React, { useState } from "react";
import {
  Trophy, TrendingUp, TrendingDown, Star, Globe, Shirt, Sparkles, Crown,
  Target, Shield, CalendarRange, Award, ChevronDown,
} from "lucide-react";
import {
  C, font, mono, Badge, normalizeTeam, fmtCompact, LeagueFlag, BallIcon, InfluenceIcon, trophyScopeLabel,
} from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import { ratingColor } from "../../lib/matchRatings";
import { TrophyArt } from "./TrophyCabinet.jsx";
import { ShareButton } from "../share/ShareButton.jsx";

const PERSONAL = new Set(["MVP_LIGA", "GHETA_AUR"]);
const PAGE = 10;

const MEDAL = {
  1: { bg: "linear-gradient(145deg, #FCE38A 0%, #F2A93B 55%, #C77E12 100%)", ink: "#4A2E00", ring: "#F7D27A" },
  2: { bg: "linear-gradient(145deg, #F4F6F3 0%, #C9CFC8 55%, #9AA39B 100%)", ink: "#2E3530", ring: "#DDE1DB" },
  3: { bg: "linear-gradient(145deg, #F1C9A0 0%, #C98B54 55%, #8E5A2E 100%)", ink: "#3A2210", ring: "#E3B58A" },
};

const byNewest = (a, b) => b - a;

/** Groups trophies by seasonNumber. */
function trophiesBySeason(trophies = []) {
  const map = new Map();
  for (const tr of trophies) {
    if (tr.seasonNumber == null) continue;
    if (!map.has(tr.seasonNumber)) map.set(tr.seasonNumber, []);
    map.get(tr.seasonNumber).push(tr);
  }
  return map;
}

/* ---------- small building blocks ---------- */

/** Final place as a podium medal (1-3) or a neutral disc. */
function PlaceMedal({ pos, size = 46, label = true }) {
  const { t } = useI18n();
  if (pos == null) return null;
  const m = MEDAL[pos];
  return (
    <div className="flex flex-col items-center shrink-0" title={t("sh.placeN", { n: pos })}>
      <span className="rounded-full flex items-center justify-center font-extrabold"
        style={{
          width: size, height: size, fontSize: size * 0.4, ...mono,
          background: m ? m.bg : "#F1F3EF", color: m ? m.ink : C.ink,
          boxShadow: m ? `0 0 0 3px ${m.ring}55, 0 4px 10px -4px rgba(11,20,32,0.35)` : `inset 0 0 0 1.5px ${C.line}`,
        }}>
        {pos === 1 ? <Crown size={size * 0.46} strokeWidth={2.4} /> : pos}
      </span>
      {label && (
        <span className="text-[9px] uppercase tracking-widest font-bold mt-1" style={{ color: m ? C.amberDeep : C.slate, ...font }}>
          {pos === 1 ? t("sh.champion") : t("sh.place")}
        </span>
      )}
    </div>
  );
}

const CHIP_TONES = {
  green: { bg: "#E4F1E9", fg: C.turf },
  red: { bg: "#F6E1DF", fg: C.red },
  blue: { bg: "#E3ECF8", fg: "#2B5C9E" },
  amber: { bg: "#FCEED2", fg: C.amberDeep },
  slate: { bg: "#EEF0ED", fg: C.slate },
};

function Chip({ icon: Icon, tone = "slate", children }) {
  const c = CHIP_TONES[tone];
  return (
    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wide leading-tight sm:whitespace-nowrap"
      style={{ background: c.bg, color: c.fg, ...font }}>
      {Icon && <Icon size={12} strokeWidth={2.6} />}{children}
    </span>
  );
}

/** What the season led to: movement, continental ticket, cup run. */
function OutcomeChips({ record }) {
  const { t } = useI18n();
  if (!record) return null;
  const chips = [];
  if (record.movement === "PROMOTED") chips.push(<Chip key="m" icon={TrendingUp} tone="green">{t("sh.promoted")}</Chip>);
  if (record.movement === "RELEGATED") chips.push(<Chip key="m" icon={TrendingDown} tone="red">{t("sh.relegated")}</Chip>);
  if (record.qualification === "CHAMPIONS") chips.push(<Chip key="q" icon={Star} tone="blue">{t("sh.qualCL")}</Chip>);
  if (record.qualification === "INTERNATIONAL") chips.push(<Chip key="q" icon={Globe} tone="amber">{t("sh.qualIC")}</Chip>);
  if (record.cupResult) chips.push(<Chip key="c" icon={record.cupResult === "WINNER" ? Trophy : Shield} tone={record.cupResult === "WINNER" ? "amber" : "slate"}>{t(`cup.${record.cupResult}`)}</Chip>);
  return chips.length ? <div className="flex flex-wrap gap-1.5">{chips}</div> : null;
}

function Stat({ icon, label, value, accent, sub }) {
  return (
    <div className="rounded-xl px-3 py-2.5 flex flex-col gap-1 min-w-0" style={{ background: "#F7F8F6", border: `1px solid ${C.line}` }}>
      <div className="flex items-center gap-1.5 min-w-0" style={{ color: C.turf }}>
        <span className="shrink-0 flex items-center">{icon}</span>
        <span className="text-[10px] uppercase tracking-wider font-bold truncate" style={{ color: C.slate, ...font }}>{label}</span>
      </div>
      <div className="text-lg font-extrabold leading-tight tabular-nums whitespace-nowrap" style={{ color: accent || C.ink, ...mono }}>
        {value}{sub && <span className="ml-1 text-[11px] font-semibold" style={{ color: C.slate }}>{sub}</span>}
      </div>
    </div>
  );
}

/** Wins / draws / losses as one proportional bar. */
function WdlBar({ w = 0, d = 0, l = 0 }) {
  const { t } = useI18n();
  const total = w + d + l;
  if (!total) return null;
  const seg = [["w", w, C.turf], ["d", d, "#B7C0B9"], ["l", l, C.red]];
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex h-2 rounded-full overflow-hidden" style={{ background: "#EEF0ED" }}>
        {seg.map(([k, v, color]) => v > 0 && <span key={k} style={{ width: `${(v / total) * 100}%`, background: color }} />)}
      </div>
      <div className="flex items-center gap-3 text-[11px] font-bold" style={{ ...mono }}>
        <span style={{ color: C.turf }}>{w} {t("sh.w")}</span>
        <span style={{ color: C.slate }}>{d} {t("sh.d")}</span>
        <span style={{ color: C.red }}>{l} {t("sh.l")}</span>
      </div>
    </div>
  );
}

/** The trophies won in one season, as a lit shelf. */
function SeasonTrophies({ trophies }) {
  const { t } = useI18n();
  if (!trophies?.length) return null;
  return (
    <div className="rounded-xl px-3 py-2.5 flex flex-wrap items-end gap-x-4 gap-y-3"
      style={{ background: "linear-gradient(180deg, #FFF8EA 0%, #FCEED2 100%)", border: "1px solid #F3DDAE" }}>
      <span className="self-center inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.18em] font-bold mr-1" style={{ color: C.amberDeep, ...font }}>
        <Award size={14} /> {trophies.length === 1 ? t("sh.trophy1") : t("sh.trophiesN", { n: trophies.length })}
      </span>
      {trophies.map(tr => (
        <div key={tr.id} className="flex items-end gap-2 min-w-0" title={trophyScopeLabel(tr, t)}>
          <span className="shrink-0 fl-trophy-float" style={{ filter: "drop-shadow(0 3px 5px rgba(120,80,10,0.35))" }}>
            <TrophyArt type={tr.competitionType} tier={tr.tier} h={40} />
          </span>
          <span className="text-xs font-bold leading-tight max-w-[150px]" style={{ color: C.ink, ...font }}>{trophyScopeLabel(tr, t)}</span>
        </div>
      ))}
    </div>
  );
}

function LeagueLine({ league, className = "" }) {
  const { t } = useI18n();
  if (!league) return null;
  return (
    <span className={`inline-flex items-center gap-1.5 min-w-0 ${className}`}>
      {league.flag && <LeagueFlag flag={league.flag} size={16} />}
      <span className="truncate font-bold" style={{ color: C.ink, ...font }}>{league.name}</span>
      {league.tier > 1 && (
        <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase" style={{ background: "#EEF0ED", color: C.slate, ...font }}>
          {t("comp.tierN", { n: league.tier })}
        </span>
      )}
    </span>
  );
}

function SummaryTile({ icon, label, value }) {
  return (
    <div className="rounded-xl px-3 py-2.5 flex items-center gap-2.5" style={{ background: C.ink }}>
      <span className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: "rgba(242,169,59,0.14)", color: C.amber }}>{icon}</span>
      <div className="min-w-0">
        <div className="text-[10px] uppercase tracking-wider font-bold leading-tight" style={{ color: C.mist, ...font }}>{label}</div>
        <div className="text-lg font-extrabold leading-tight tabular-nums" style={{ color: C.chalk, ...mono }}>{value}</div>
      </div>
    </div>
  );
}

function Empty({ children }) {
  return (
    <div className="rounded-2xl px-5 py-8 flex flex-col items-center gap-2 text-center" style={{ background: "#F7F8F6", border: `1px dashed ${C.line}` }}>
      <CalendarRange size={26} color={C.mist} />
      <span className="text-sm" style={{ color: C.slate, ...font }}>{children}</span>
    </div>
  );
}

/* ---------- table building blocks ---------- */

const MARK = {
  PROMOTED: { icon: TrendingUp, bg: "#E4F1E9", fg: C.turf, key: "sh.promoted" },
  RELEGATED: { icon: TrendingDown, bg: "#F6E1DF", fg: C.red, key: "sh.relegated" },
  CHAMPIONS: { icon: Star, bg: "#E3ECF8", fg: "#2B5C9E", key: "sh.qualCL" },
  INTERNATIONAL: { icon: Globe, bg: "#FCEED2", fg: C.amberDeep, key: "sh.qualIC" },
  CUP: { icon: Trophy, bg: "#FCEED2", fg: C.amberDeep, key: "cup.WINNER" },
};

/** Icon-only outcome markers for a table row (labels on hover; full chips when expanded). */
function OutcomeMarks({ record }) {
  const { t } = useI18n();
  if (!record) return null;
  const keys = [
    record.movement === "PROMOTED" || record.movement === "RELEGATED" ? record.movement : null,
    record.qualification || null,
    record.cupResult === "WINNER" ? "CUP" : null,
  ].filter(Boolean);
  if (!keys.length) return null;
  return (
    <span className="inline-flex items-center gap-1">
      {keys.map(k => {
        const m = MARK[k];
        const Icon = m.icon;
        return (
          <span key={k} title={t(m.key)} aria-label={t(m.key)} className="w-6 h-6 rounded-md inline-flex items-center justify-center" style={{ background: m.bg, color: m.fg }}>
            <Icon size={13} strokeWidth={2.6} />
          </span>
        );
      })}
    </span>
  );
}

/** Up to three small trophies, overlapping, plus a count. */
function MiniTrophies({ trophies }) {
  const { t } = useI18n();
  if (!trophies?.length) return <span className="text-xs" style={{ color: C.mist, ...mono }}>—</span>;
  return (
    <span className="inline-flex items-center gap-1.5" title={trophies.map(tr => trophyScopeLabel(tr, t)).join(" · ")}>
      <span className="inline-flex items-end">
        {trophies.slice(0, 3).map((tr, i) => (
          <span key={tr.id} className="shrink-0" style={{ marginLeft: i ? -8 : 0, filter: "drop-shadow(0 2px 3px rgba(120,80,10,0.35))" }}>
            <TrophyArt type={tr.competitionType} tier={tr.tier} h={26} />
          </span>
        ))}
      </span>
      {trophies.length > 1 && <span className="text-xs font-extrabold" style={{ color: C.amberDeep, ...mono }}>×{trophies.length}</span>}
    </span>
  );
}

function SeasonNum({ n, inProgress, highlight }) {
  const { t } = useI18n();
  return (
    <span className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl inline-flex items-center justify-center text-sm sm:text-base font-extrabold"
      style={{
        background: highlight ? "linear-gradient(160deg, #1B2A3A 0%, #0B1420 100%)" : "linear-gradient(160deg, #18382A 0%, #0A2A1C 100%)",
        color: C.chalk, boxShadow: highlight ? `inset 0 0 0 1.5px ${C.amber}` : "none", ...mono,
      }}
      title={t("pp.seasonN", { n })}>
      {n}
      {inProgress && (
        <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full" style={{ background: "#3BD07F", border: "2px solid #fff" }} title={t("sh.inProgress")} />
      )}
    </span>
  );
}

function HeaderCell({ children, className = "" }) {
  return <span className={`text-[10px] uppercase tracking-widest font-bold ${className}`} style={{ color: C.slate, ...font }}>{children}</span>;
}

function NumCell({ children, className = "", color }) {
  return <span className={`text-sm font-bold tabular-nums ${className}`} style={{ color: color || C.ink, ...mono }}>{children}</span>;
}

/**
 * The table shell: a header row, one clickable row per season expanding into
 * `detail`, and the "show all" toggle past PAGE seasons. `cols` = grid
 * template classes (mobile + sm:), shared by the header and the rows.
 */
function SeasonTable({ items, cols, header, renderRow, renderDetail, rowKey, highlight }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(() => new Set(items.length ? [rowKey(items[0])] : []));
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, PAGE);
  const toggle = (k) => setOpen(prev => { const next = new Set(prev); next.has(k) ? next.delete(k) : next.add(k); return next; });

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl overflow-hidden" style={{ border: `1px solid ${C.line}` }}>
        <div className={`grid ${cols} items-center gap-x-3 px-3 sm:px-4 py-2.5`} style={{ background: "#F7F8F6", borderBottom: `1px solid ${C.line}` }}>
          {header}
        </div>
        <ul>
          {shown.map((item, i) => {
            const k = rowKey(item);
            const isOpen = open.has(k);
            const lit = highlight(item);
            return (
              <li key={k} style={{ borderTop: i ? `1px solid ${C.line}` : "none" }}>
                <button type="button" onClick={() => toggle(k)} aria-expanded={isOpen}
                  className={`w-full grid ${cols} items-center gap-x-3 px-3 sm:px-4 py-2.5 text-left transition-colors hover:bg-[#F7F8F6]`}
                  style={{ background: isOpen ? "#F7F8F6" : lit ? "linear-gradient(90deg, #FFF8EA 0%, #FFFFFF 45%)" : "#fff" }}>
                  {renderRow(item)}
                  <ChevronDown size={16} color={C.slate} className="justify-self-end"
                    style={{ transform: isOpen ? "rotate(180deg)" : "none", transition: "transform 150ms" }} />
                </button>
                {isOpen && (
                  <div className="px-3 sm:px-4 pb-4 pt-1 flex flex-col gap-3.5" style={{ background: "#F7F8F6" }}>
                    {renderDetail(item)}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      {items.length > PAGE && (
        <button type="button" onClick={() => setAll(v => !v)}
          className="self-center inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold uppercase tracking-wide transition-colors hover:bg-[#E7EAE4]"
          style={{ background: "#EEF0ED", color: C.ink, ...font }}>
          {all ? t("sh.showLess") : t("sh.showAll", { n: items.length })}
          <ChevronDown size={14} style={{ transform: all ? "rotate(180deg)" : "none" }} />
        </button>
      )}
    </div>
  );
}

/* ---------- club ---------- */

// Mobile: season · championship (+ outcome marks) · place · trophies · chevron.
// Desktop adds MJ, points, goals and a separate outcome column.
const TEAM_COLS = "grid-cols-[36px_minmax(0,1fr)_34px_auto_16px] sm:grid-cols-[40px_minmax(0,1.6fr)_44px_40px_44px_64px_minmax(72px,0.8fr)_minmax(80px,1fr)_16px]";

export function TeamSeasonHistory({ seasonRecords = [], trophies = [], teamName = "" }) {
  const { t } = useI18n();
  if (!seasonRecords.length) return <Empty>{t("pp.noSeasons")}</Empty>;

  const teamTrophies = trophiesBySeason(trophies.filter(tr => !PERSONAL.has(tr.competitionType)));
  const records = [...seasonRecords].sort((a, b) => byNewest(a.seasonNumber, b.seasonNumber));
  const titles = records.filter(r => r.finalPosition === 1).length;
  const best = Math.min(...records.map(r => r.finalPosition ?? Infinity));
  const promotions = records.filter(r => r.movement === "PROMOTED").length;
  const trophyCount = [...teamTrophies.values()].reduce((s, l) => s + l.length, 0);
  const wonIn = (r) => teamTrophies.get(r.seasonNumber) || [];

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <SummaryTile icon={<CalendarRange size={16} />} label={t("sh.sum.seasons")} value={records.length} />
        <SummaryTile icon={<Crown size={16} />} label={t("sh.sum.titles")} value={titles} />
        <SummaryTile icon={<Trophy size={16} />} label={t("sh.sum.trophies")} value={trophyCount} />
        {promotions > 0
          ? <SummaryTile icon={<TrendingUp size={16} />} label={t("sh.sum.promotions")} value={promotions} />
          : <SummaryTile icon={<Target size={16} />} label={t("sh.sum.best")} value={Number.isFinite(best) ? `#${best}` : "—"} />}
      </div>

      <SeasonTable
        items={records}
        cols={TEAM_COLS}
        rowKey={r => r.id}
        highlight={r => wonIn(r).length > 0}
        header={<>
          <HeaderCell>{t("sh.col.season")}</HeaderCell>
          <HeaderCell>{t("sh.col.league")}</HeaderCell>
          <HeaderCell className="text-center">{t("sh.col.place")}</HeaderCell>
          <HeaderCell className="hidden sm:block text-right">{t("sh.col.mp")}</HeaderCell>
          <HeaderCell className="hidden sm:block text-right">{t("sh.col.pts")}</HeaderCell>
          <HeaderCell className="hidden sm:block text-right">{t("sh.col.goals")}</HeaderCell>
          <HeaderCell className="hidden sm:block">{t("sh.col.outcome")}</HeaderCell>
          <HeaderCell>{t("sh.col.trophies")}</HeaderCell>
          <span />
        </>}
        renderRow={r => {
          const played = r.wins != null ? r.wins + r.draws + r.losses : null;
          return <>
            <SeasonNum n={r.seasonNumber} highlight={wonIn(r).length > 0} />
            <span className="flex flex-col gap-1 min-w-0">
              <LeagueLine league={{ name: r.leagueName, tier: r.tier }} className="text-sm" />
              <span className="sm:hidden"><OutcomeMarks record={r} /></span>
            </span>
            <span className="flex justify-center"><PlaceMedal pos={r.finalPosition} size={30} label={false} /></span>
            <NumCell className="hidden sm:block text-right">{played ?? "—"}</NumCell>
            <NumCell className="hidden sm:block text-right">{r.points ?? "—"}</NumCell>
            <NumCell className="hidden sm:block text-right" color={C.slate}>{r.goalsFor != null ? `${r.goalsFor}:${r.goalsAgainst}` : "—"}</NumCell>
            <span className="hidden sm:block"><OutcomeMarks record={r} /></span>
            <MiniTrophies trophies={wonIn(r)} />
          </>;
        }}
        renderDetail={r => {
          const played = r.wins != null ? r.wins + r.draws + r.losses : null;
          const shareKey = r.finalPosition === 1 ? "share.text.champion"
            : r.movement === "PROMOTED" ? "share.text.promoted" : "share.text.season";
          return <>
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <OutcomeChips record={r} />
              {r.finalPosition != null && (
                <ShareButton type="season" id={r.id} className="ml-auto"
                  label={t("share.seasonButton")}
                  text={t(shareKey, { name: teamName, league: r.leagueName, n: r.seasonNumber })} />
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <Stat icon={<Shirt size={16} />} label={t("sh.mp")} value={played ?? "—"} />
              <Stat icon={<Target size={16} />} label={t("sh.pts")} value={r.points ?? "—"} />
              <Stat icon={<BallIcon size={16} />} label={t("sh.goals")} value={r.goalsFor != null ? `${r.goalsFor}:${r.goalsAgainst}` : "—"} />
              <Stat icon={<InfluenceIcon size={18} />} label={t("sh.influence")} value={fmtCompact(r.totalInfluence || 0)} />
            </div>
            {(played || r.starPlayerName) && (
              <div className="grid sm:grid-cols-[1fr_auto] items-center gap-3">
                <WdlBar w={r.wins || 0} d={r.draws || 0} l={r.losses || 0} />
                {r.starPlayerName && (
                  <span className="inline-flex items-center gap-1.5 text-xs min-w-0" style={{ color: C.slate, ...font }}>
                    <Sparkles size={14} color={C.amberDeep} />
                    {t("sh.star")}: <b className="truncate" style={{ color: C.ink }}>{r.starPlayerName}</b>
                  </span>
                )}
              </div>
            )}
            <SeasonTrophies trophies={wonIn(r)} />
          </>;
        }}
      />
    </div>
  );
}

/* ---------- player ---------- */

// Mobile: season · club · goals · trophies · chevron. Desktop adds place,
// matches, assists and average rating.
const PLAYER_COLS = "grid-cols-[36px_minmax(0,1fr)_40px_auto_16px] sm:grid-cols-[40px_minmax(0,1.8fr)_44px_44px_44px_44px_52px_minmax(80px,1fr)_16px]";

/** One season row for a player = the club with most appearances; totals across clubs.
 *  Seasons played before match ratings existed have no appearances on record
 *  (shown as "—"), only goals and assists. */
function seasonTotals(s) {
  const main = s.clubs[0];
  const apps = s.clubs.reduce((n, c) => n + c.apps, 0);
  const rated = s.clubs.filter(c => c.avgRating != null);
  const ratedApps = rated.reduce((n, c) => n + c.apps, 0);
  return {
    main, apps,
    goals: s.clubs.reduce((n, c) => n + c.goals, 0),
    assists: s.clubs.reduce((n, c) => n + c.assists, 0),
    avg: ratedApps ? rated.reduce((n, c) => n + c.avgRating * c.apps, 0) / ratedApps : null,
  };
}

export function PlayerSeasonHistory({ seasons = [], trophies = [], onOpenClub }) {
  const { t } = useI18n();
  if (!seasons.length) return <Empty>{t("sh.noPlayerSeasons")}</Empty>;

  const bySeason = trophiesBySeason(trophies);
  const wonIn = (s) => bySeason.get(s.seasonNumber) || [];
  const total = seasons.reduce((acc, s) => {
    for (const c of s.clubs) { acc.apps += c.apps; acc.goals += c.goals; acc.assists += c.assists; }
    return acc;
  }, { apps: 0, goals: 0, assists: 0 });

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <SummaryTile icon={<CalendarRange size={16} />} label={t("sh.sum.seasons")} value={seasons.length} />
        <SummaryTile icon={<Shirt size={16} />} label={t("sh.mp")} value={total.apps} />
        <SummaryTile icon={<BallIcon size={16} />} label={t("sh.goals")} value={total.goals} />
        <SummaryTile icon={<Trophy size={16} />} label={t("sh.sum.trophies")} value={trophies.filter(tr => tr.seasonNumber != null).length} />
      </div>

      <SeasonTable
        items={seasons}
        cols={PLAYER_COLS}
        rowKey={s => s.seasonNumber}
        highlight={s => wonIn(s).length > 0}
        header={<>
          <HeaderCell>{t("sh.col.season")}</HeaderCell>
          <HeaderCell>{t("sh.col.club")}</HeaderCell>
          <HeaderCell className="hidden sm:block text-center">{t("sh.col.place")}</HeaderCell>
          <HeaderCell className="hidden sm:block text-right">{t("sh.col.mp")}</HeaderCell>
          <HeaderCell className="text-right">{t("sh.col.gls")}</HeaderCell>
          <HeaderCell className="hidden sm:block text-right">{t("sh.col.ast")}</HeaderCell>
          <HeaderCell className="hidden sm:block text-right">{t("sh.col.avg")}</HeaderCell>
          <HeaderCell>{t("sh.col.trophies")}</HeaderCell>
          <span />
        </>}
        renderRow={s => {
          const x = seasonTotals(s);
          return <>
            <SeasonNum n={s.seasonNumber} inProgress={s.inProgress} highlight={wonIn(s).length > 0} />
            <span className="flex items-center gap-2 min-w-0">
              {x.main.team && <Badge team={normalizeTeam(x.main.team)} size={28} />}
              <span className="flex flex-col min-w-0">
                <span className="text-sm font-bold truncate" style={{ color: C.ink, ...font }}>
                  {x.main.team?.name || "—"}
                  {s.clubs.length > 1 && <span className="ml-1 text-[11px] font-semibold" style={{ color: C.slate }}>{t("sh.moreClubs", { n: s.clubs.length - 1 })}</span>}
                </span>
                {x.main.league && (
                  <span className="inline-flex items-center gap-1 text-[11px] truncate" style={{ color: C.slate, ...font }}>
                    {x.main.league.flag && <LeagueFlag flag={x.main.league.flag} size={12} />}
                    <span className="truncate">{x.main.league.name}</span>
                  </span>
                )}
              </span>
            </span>
            <span className="hidden sm:flex justify-center"><PlaceMedal pos={x.main.record?.finalPosition} size={28} label={false} /></span>
            <NumCell className="hidden sm:block text-right">{x.apps || "—"}</NumCell>
            <NumCell className="text-right">{x.goals}</NumCell>
            <NumCell className="hidden sm:block text-right">{x.assists}</NumCell>
            <NumCell className="hidden sm:block text-right" color={x.avg != null ? ratingColor(x.avg) : C.mist}>{x.avg != null ? x.avg.toFixed(1) : "—"}</NumCell>
            <MiniTrophies trophies={wonIn(s)} />
          </>;
        }}
        renderDetail={s => <>
          {s.inProgress && (
            <span className="self-start inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.18em] font-bold" style={{ color: C.turf, ...font }}>
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: "#3BD07F" }} /> {t("sh.inProgress")}
            </span>
          )}
          {s.clubs.map((c, ci) => (
            <div key={c.team?.id || ci} className={`flex flex-col gap-3 ${ci > 0 ? "pt-3.5" : ""}`} style={ci > 0 ? { borderTop: `1px dashed ${C.line}` } : undefined}>
              {s.clubs.length === 1 ? <OutcomeChips record={c.record} /> : (
              <div className="flex items-start gap-3">
                <div className="flex-1 min-w-0 flex flex-col gap-1">
                  {c.team && (
                    <button onClick={() => onOpenClub?.(c.team.id)} className="self-start text-sm font-extrabold uppercase hover:underline truncate max-w-full text-left" style={{ color: C.ink, ...font }}>
                      {c.team.name}
                    </button>
                  )}
                  <LeagueLine league={c.league} className="text-xs" />
                  <div className="mt-1"><OutcomeChips record={c.record} /></div>
                </div>
                <PlaceMedal pos={c.record?.finalPosition} size={40} />
              </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <Stat icon={<Shirt size={16} />} label={t("sh.mp")} value={c.apps || "—"} />
                <Stat icon={<BallIcon size={16} />} label={t("sh.goals")} value={c.goals} />
                <Stat icon={<Sparkles size={16} />} label={t("sh.assists")} value={c.assists} />
                <Stat icon={<Star size={16} />} label={t("sh.avg")}
                  value={c.avgRating != null ? c.avgRating.toFixed(1) : "—"}
                  accent={c.avgRating != null ? ratingColor(c.avgRating) : undefined}
                  sub={c.bestRating != null ? `↑${c.bestRating.toFixed(1)}` : null} />
              </div>
            </div>
          ))}
          <SeasonTrophies trophies={wonIn(s)} />
        </>}
      />
    </div>
  );
}
