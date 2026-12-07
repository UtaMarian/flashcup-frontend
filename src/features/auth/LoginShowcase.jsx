import { useEffect, useState } from "react";
import { X, Lock, ChevronRight } from "lucide-react";
import { api } from "../../lib/api";
import {
  C, font, mono, Badge, normalizeTeam, LivePill, LeagueFlag, InfluenceIcon,
  TROPHY_META, fmtCompact, fmtTime, ModalShell,
} from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import "./loginAmbience.css";

/*
 * LOGIN SHOWCASE — what a visitor sees beside the login form:
 *   · top 5 teams of the season's influence ranking
 *   · 3 random matches of the day (time / LIVE minute / score)
 *   · every trophy a team can win
 * Everything is clickable, but opens a "sign in to see this" dialog.
 */

/** Team trophies, by prestige; `scale` sizes the art on the shelf. */
export const TEAM_TROPHIES = [
  { type: "CUPA_CAMPIONILOR", scale: 1 },
  { type: "CUPA_INTERNATIONALA", scale: 0.94 },
  { type: "LIGA", scale: 0.92 },
  { type: "CUPA_INTERNA", scale: 0.84 },
  { type: "SUPERCUPA_INTERNATIONALA", scale: 0.82 },
  { type: "SUPERCUPA_NATIONALA", scale: 0.76 },
];

/*
 * Night-match lighting behind the whole login page (fixed, non-interactive):
 * pitch glow, two floodlights, a slow light sweep, dust in the beams, vignette.
 * Styles: loginAmbience.css.
 */
const DUST = Array.from({ length: 14 }, (_, i) => ({
  left: `${(i * 53 + 7) % 100}%`,
  dx: `${((i * 37) % 80) - 40}px`,
  dur: `${14 + ((i * 7) % 12)}s`,
  delay: `${-((i * 3.1) % 20)}s`,
  size: 2 + (i % 3),
}));

export function LoginAmbience() {
  return (
    <div className="ls-ambience" aria-hidden="true">
      <div className="ls-pitch-glow" />
      <div className="ls-flood left" />
      <div className="ls-flood right" />
      <div className="ls-lamp left" />
      <div className="ls-lamp right" />
      <div className="ls-sweep" />
      {DUST.map((d, i) => (
        <span key={i} className="ls-dust" style={{ left: d.left, width: d.size, height: d.size, animationDuration: d.dur, animationDelay: d.delay, "--dx": d.dx }} />
      ))}
      <div className="ls-vignette" />
    </div>
  );
}

const PODIUM = { 1: "#F2C94C", 2: "#C9D1D9", 3: "#D08B4C" };
const MATCH_POLL_MS = 30000;

/** Loads the public showcase data; matches refresh every 30 s (live scores). */
export function useShowcase() {
  const [influence, setInfluence] = useState(null); // null = loading
  const [matches, setMatches] = useState(null);

  useEffect(() => {
    let alive = true;
    api.getTeamInfluenceBoard()
      .then(d => alive && setInfluence((d?.teams || []).slice(0, 5)))
      .catch(() => alive && setInfluence([]));

    const loadMatches = () => api.getTodayMatches()
      .then(d => alive && setMatches(d?.matches || []))
      .catch(() => alive && setMatches(m => m || []));
    loadMatches();
    const id = setInterval(loadMatches, MATCH_POLL_MS);
    return () => { alive = false; clearInterval(id); };
  }, []);

  return { influence, matches };
}

/* ------------------------------ pieces ------------------------------ */

function SectionHead({ title, sub }) {
  return (
    <div className="mb-3">
      <div className="text-[11px] font-bold uppercase tracking-[0.22em]" style={{ color: C.amber, ...font }}>{title}</div>
      {sub && <div className="text-xs mt-0.5" style={{ color: C.mist, ...font }}>{sub}</div>}
    </div>
  );
}

function RowSkeleton({ rows, h = 40 }) {
  return Array.from({ length: rows }).map((_, i) => (
    <div key={i} className="rounded-lg animate-pulse" style={{ height: h, background: "rgba(255,255,255,0.05)" }} />
  ));
}

function EmptyLine({ children }) {
  return <p className="text-xs py-3" style={{ color: C.mist, ...font }}>{children}</p>;
}

export function TopInfluence({ rows, onLocked }) {
  const { t } = useI18n();
  const max = rows?.[0]?.influence || 1;
  return (
    <div className="ls-glass rounded-xl p-4 h-full">
      <SectionHead title={t("ls.top")} sub={t("ls.topSub")} />
      <div className="flex flex-col gap-1.5">
        {rows === null ? <RowSkeleton rows={5} /> : rows.length === 0 ? <EmptyLine>{t("ls.noInfluence")}</EmptyLine> : rows.map(r => (
          <button key={r.team?.id || r.rank} type="button" onClick={() => r.team && onLocked({ kind: "team", row: r })}
            className={`group flex items-center gap-3 px-2.5 py-2 rounded-lg text-left transition-colors hover:bg-white/[0.06] ${r.rank === 1 ? "ls-leader" : ""}`}>
            <span className="w-5 text-center text-sm font-bold" style={{ ...mono, color: PODIUM[r.rank] || C.mist }}>{r.rank}</span>
            <Badge team={normalizeTeam(r.team)} size={28} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold truncate" style={{ color: C.chalk, ...font }}>{r.team?.name || "—"}</div>
              <div className="mt-1 h-1 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.08)" }}>
                <div className="ls-bar h-full rounded-full" style={{ boxShadow: "0 0 8px rgba(242,169,59,0.45)", width: `${Math.max(6, (r.influence / max) * 100)}%`, background: `linear-gradient(90deg, ${C.amberDeep}, ${C.amber})` }} />
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-sm font-bold shrink-0" style={{ ...mono, color: C.amber }}>
              {fmtCompact(r.influence)} <InfluenceIcon size={16} />
            </span>
            <ChevronRight size={14} color={C.mist} className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
          </button>
        ))}
      </div>
    </div>
  );
}

function MatchCenter({ m }) {
  const { t } = useI18n();
  if (m.status === "SCHEDULED") {
    return <span className="text-base font-bold" style={{ ...mono, color: C.chalk }}>{fmtTime(m.scheduledAt)}</span>;
  }
  const score = (
    <span className="text-lg font-bold tracking-wider" style={{ ...mono, color: C.chalk }}>
      {m.score?.home ?? 0}<span style={{ color: C.mist }}>–</span>{m.score?.away ?? 0}
    </span>
  );
  return (
    <span className="flex flex-col items-center leading-tight gap-0.5">
      {score}
      {m.status === "LIVE" ? (
        <span className="inline-flex items-center gap-1">
          <LivePill small />
          {m.minute != null && <span className="text-[10px] font-bold" style={{ ...mono, color: "#FF8A8D" }}>{m.minute}'</span>}
        </span>
      ) : (
        <span className="text-[10px] uppercase tracking-widest" style={{ color: C.mist, ...font }}>
          {t("ls.final")}{m.penaltyScore ? ` (${m.penaltyScore})` : ""}
        </span>
      )}
    </span>
  );
}

/** Status tag shown on the league line of a compact row: LIVE + minute, or "Final". */
function MatchStatusTag({ m }) {
  const { t } = useI18n();
  if (m.status === "LIVE") {
    return (
      <span className="inline-flex items-center gap-1 shrink-0">
        <LivePill small />
        {m.minute != null && <span className="text-[10px] font-bold" style={{ ...mono, color: "#FF8A8D" }}>{m.minute}'</span>}
      </span>
    );
  }
  if (m.status === "PLAYED") {
    return (
      <span className="shrink-0 text-[9px] uppercase tracking-widest" style={{ color: C.mist, ...font }}>
        {t("ls.final")}{m.penaltyScore ? ` (${m.penaltyScore})` : ""}
      </span>
    );
  }
  return null;
}

function MatchRow({ m, onLocked }) {
  const home = normalizeTeam(m.homeTeam);
  const away = normalizeTeam(m.awayTeam);
  const live = m.status === "LIVE";
  return (
    <button type="button" onClick={() => onLocked({ kind: "match", match: m })}
      className={`w-full rounded-lg px-3 py-1.5 text-left transition-colors hover:bg-white/[0.06] ${live ? "ls-live-row" : ""}`}
      style={{ background: live ? "rgba(229,72,77,0.10)" : "rgba(255,255,255,0.03)", border: `1px solid ${live ? "rgba(229,72,77,0.35)" : "transparent"}` }}>
      <div className="flex items-center justify-between gap-2 mb-0.5">
        <span className="flex items-center gap-1.5 min-w-0 text-[9px] uppercase tracking-widest" style={{ color: C.mist, ...font }}>
          <LeagueFlag flag={m.league?.flag} size={10} /> <span className="truncate">{m.league?.name}</span>
        </span>
        <MatchStatusTag m={m} />
      </div>
      <div className="grid items-center gap-2" style={{ gridTemplateColumns: "1fr auto 1fr" }}>
        <span className="flex items-center gap-2 min-w-0 justify-end">
          <span className="text-sm font-bold truncate text-right" style={{ color: C.chalk, ...font }}>{home?.name}</span>
          <Badge team={home} size={22} />
        </span>
        <span className="min-w-[56px] text-center text-base font-bold tracking-wider leading-none" style={{ ...mono, color: C.chalk }}>
          {m.status === "SCHEDULED"
            ? fmtTime(m.scheduledAt)
            : <>{m.score?.home ?? 0}<span style={{ color: C.mist }}>–</span>{m.score?.away ?? 0}</>}
        </span>
        <span className="flex items-center gap-2 min-w-0">
          <Badge team={away} size={22} />
          <span className="text-sm font-bold truncate" style={{ color: C.chalk, ...font }}>{away?.name}</span>
        </span>
      </div>
    </button>
  );
}

export function TodayMatches({ matches, onLocked, limit = 3, compact = false }) {
  const { t } = useI18n();
  return (
    <div className={`ls-glass rounded-xl h-full ${compact ? "p-3" : "p-4"}`}>
      <SectionHead title={t("ls.today")} />
      <div className="flex flex-col gap-1.5">
        {matches === null ? <RowSkeleton rows={Math.min(limit, 3)} h={46} />
          : matches.length === 0 ? <EmptyLine>{t("ls.noMatches")}</EmptyLine>
          : matches.slice(0, limit).map(m => <MatchRow key={m.id} m={m} onLocked={onLocked} />)}
      </div>
    </div>
  );
}

/** Trophy shelf. `size` = height of the tallest trophy. */
export function TrophyShelf({ onLocked, size = 92, compact = false }) {
  const { t } = useI18n();
  return (
    <div className={`ls-glass rounded-xl ${compact ? "p-3" : "p-4 pb-3"} overflow-hidden`}>
      {/* warm light from above the cabinet */}
      <div className="absolute inset-x-0 top-0 h-2/3 pointer-events-none" style={{ background: "radial-gradient(ellipse at 50% 0%, rgba(242,169,59,0.18), transparent 70%)" }} />
      <div className="relative">
        <SectionHead title={t("ls.trophies")} sub={compact ? null : t("ls.trophiesSub")} />
        <div className={compact ? "flex items-end justify-between gap-1" : "grid grid-cols-3 xl:grid-cols-6 gap-x-2 gap-y-4 items-end"}>
          {TEAM_TROPHIES.map(({ type, scale }, i) => {
            const img = TROPHY_META[type].image;
            return (
            <button key={type} type="button" onClick={() => onLocked({ kind: "trophy", type })}
              title={t(`trophy.${type}.label`)}
              className={`ls-trophy ${compact ? "compact" : ""} group flex flex-col items-center justify-end gap-1.5 min-w-0 pt-3`}>
              <span className="ls-trophy-stage">
              <span className="ls-trophy-art" style={{ animationDelay: `${-i * 0.8}s` }}>
                <img src={img} alt={t(`trophy.${type}.label`)} draggable={false}
                  style={{ display: "block", height: Math.round(size * scale), width: "auto", maxWidth: "100%", objectFit: "contain", filter: "drop-shadow(0 6px 10px rgba(0,0,0,0.6))" }} />
                <span className="ls-glint" style={{ WebkitMaskImage: `url(${img})`, maskImage: `url(${img})`, animationDelay: `${i * 1.1}s` }} />
              </span>
              </span>
              {!compact && (
                <span className="text-[10px] leading-tight text-center font-bold uppercase tracking-wide transition-colors group-hover:text-[#F2A93B]"
                  style={{ color: C.chalk, ...font }}>{t(`trophy.${type}.label`)}</span>
              )}
            </button>
            );
          })}
        </div>
        <div className="mt-2 h-1.5 rounded-full" style={{ background: "linear-gradient(90deg, rgba(242,169,59,0.1), rgba(242,169,59,0.6), rgba(242,169,59,0.1))", boxShadow: "0 0 14px rgba(242,169,59,0.35)" }} />
      </div>
    </div>
  );
}

/* ------------------------------ locked dialog ------------------------------ */

function LockedArt({ item }) {
  const { t } = useI18n();
  if (item.kind === "trophy") {
    return (
      <div className="flex flex-col items-center gap-2">
        <img src={TROPHY_META[item.type].image} alt="" draggable={false} className="fl-trophy-float"
          style={{ height: 130, width: "auto", filter: "drop-shadow(0 10px 18px rgba(0,0,0,0.65))" }} />
        <div className="text-xl font-bold uppercase tracking-wide text-center" style={{ color: C.chalk, ...font }}>{t(`trophy.${item.type}.label`)}</div>
        <p className="text-sm text-center" style={{ color: C.mist, ...font }}>{t(`ls.trophy.${item.type}`)}</p>
      </div>
    );
  }
  if (item.kind === "team") {
    const team = normalizeTeam(item.row.team);
    return (
      <div className="flex flex-col items-center gap-2">
        <Badge team={team} size={72} />
        <div className="text-xl font-bold text-center" style={{ color: C.chalk, ...font }}>{team.name}</div>
        <div className="inline-flex items-center gap-1.5 text-sm font-bold" style={{ ...mono, color: C.amber }}>
          #{item.row.rank} · {fmtCompact(item.row.influence)} <InfluenceIcon size={16} /> <span style={{ ...font, fontWeight: 400, color: C.mist }}>{t("ls.influence")}</span>
        </div>
      </div>
    );
  }
  const m = item.match;
  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-widest" style={{ color: C.mist, ...font }}>
        <LeagueFlag flag={m.league?.flag} size={13} /> {m.league?.name}
      </div>
      <div className="grid items-center gap-3 w-full" style={{ gridTemplateColumns: "1fr auto 1fr" }}>
        <div className="flex flex-col items-center gap-1.5 min-w-0">
          <Badge team={normalizeTeam(m.homeTeam)} size={52} />
          <span className="text-sm font-bold text-center truncate max-w-full" style={{ color: C.chalk, ...font }}>{m.homeTeam?.name}</span>
        </div>
        <MatchCenter m={m} />
        <div className="flex flex-col items-center gap-1.5 min-w-0">
          <Badge team={normalizeTeam(m.awayTeam)} size={52} />
          <span className="text-sm font-bold text-center truncate max-w-full" style={{ color: C.chalk, ...font }}>{m.awayTeam?.name}</span>
        </div>
      </div>
    </div>
  );
}

function lockedMessage(item, t) {
  if (item.kind === "trophy") return t("ls.lockTrophy", { trophy: t(`trophy.${item.type}.label`) });
  if (item.kind === "team") return t("ls.lockTeam", { team: item.row.team?.name });
  const vars = { home: item.match.homeTeam?.name, away: item.match.awayTeam?.name };
  return item.match.status === "LIVE" ? t("ls.lockLive", vars) : t("ls.lockMatch", vars);
}

export function LockedModal({ item, onClose, onChoose }) {
  const { t } = useI18n();
  if (!item) return null;
  return (
    <ModalShell onClose={onClose} align="center" z={90}>
      <div onClick={e => e.stopPropagation()} role="dialog" aria-modal="true"
        className="fl-ls-pop relative w-full max-w-sm rounded-2xl p-6 pt-7"
        style={{ background: `linear-gradient(170deg, ${C.pitchDeep}, ${C.ink} 70%)`, border: "1px solid rgba(242,169,59,0.35)", boxShadow: "0 24px 60px rgba(0,0,0,0.6)" }}>
        <button type="button" onClick={onClose} aria-label={t("ls.close")} className="absolute top-3 right-3 p-1.5 rounded-md hover:bg-white/10">
          <X size={18} color={C.mist} />
        </button>

        <LockedArt item={item} />

        <div className="mt-5 flex items-start gap-2.5 rounded-lg px-3.5 py-3" style={{ background: "rgba(242,169,59,0.10)", border: "1px solid rgba(242,169,59,0.25)" }}>
          <Lock size={16} color={C.amber} className="shrink-0 mt-0.5" />
          <div>
            <div className="text-xs font-bold uppercase tracking-widest mb-0.5" style={{ color: C.amber, ...font }}>{t("ls.lockTitle")}</div>
            <p className="text-sm" style={{ color: C.chalk, ...font }}>{lockedMessage(item, t)}</p>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2">
          <button type="button" onClick={() => onChoose("register")}
            className="w-full py-3 rounded-lg text-sm font-bold uppercase tracking-wide transition-opacity hover:opacity-90"
            style={{ background: C.amber, color: C.ink, ...font }}>{t("ls.lockRegister")}</button>
          <button type="button" onClick={() => onChoose("login")}
            className="w-full py-3 rounded-lg text-sm font-bold uppercase tracking-wide transition-colors hover:bg-white/10"
            style={{ background: "rgba(255,255,255,0.05)", color: C.chalk, border: "1px solid rgba(255,255,255,0.15)", ...font }}>{t("ls.lockLogin")}</button>
        </div>
      </div>
    </ModalShell>
  );
}
