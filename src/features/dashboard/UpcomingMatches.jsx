import { useEffect, useState } from "react";
import { Swords, ChevronRight, Clock, Play } from "lucide-react";
import { C, font, mono, Badge, normalizeTeam } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import grassArt from "../../img_background/grass.webp";

// The next-match block sits on turf (same grass as the Season Pass tiles),
// washed dark enough for white text.
const PITCH_BG = `radial-gradient(120% 80% at 50% 0%, rgba(255,255,255,0.10), transparent 60%), linear-gradient(180deg, rgba(4,26,12,0.30) 0%, rgba(3,20,9,0.72) 100%), url(${grassArt}) center / 240px auto repeat, #24713A`;

/* ---------------------------------------------------------
   UPCOMING MATCHES (dashboard rail).

   The next match is the hero of the card: both crests, home/away,
   competition, a live countdown (or a pulsing LIVE tag) and one
   clear "go to the match" button. The ones after it follow as a
   compact fixture list with a calendar chip per row.
--------------------------------------------------------- */

const LOCALES = { ro: "ro-RO", en: "en-GB", es: "es-ES", fr: "fr-FR", pt: "pt-PT", ru: "ru-RU", tr: "tr-TR", zh: "zh-CN", ja: "ja-JP" };

/** "2d 4h" / "3h 12m" / "12m" until `iso`, or null when it is due. */
function countdown(iso, now) {
  const ms = new Date(iso).getTime() - now;
  if (ms <= 0) return null;
  const m = Math.floor(ms / 60000);
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m % 60}m`;
  return `${Math.max(1, m)}m`;
}

function useNow(ms = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

function CompetitionTag({ league }) {
  const { t } = useI18n();
  if (!league?.type) return null;
  const cup = league.type !== "LIGA";
  return (
    <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider whitespace-nowrap"
      style={{ background: cup ? "rgba(242,169,59,0.16)" : "rgba(255,255,255,0.08)", color: cup ? C.amber : "rgba(245,247,242,0.7)", ...font }}>
      {cup ? t(`comp.${league.type}`) : (league.name || t(`comp.${league.type}`))}
    </span>
  );
}

function VenueTag({ home }) {
  const { t } = useI18n();
  const accent = home ? "#3FBF73" : "#E2675C";
  return (
    <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
      style={{ background: `${accent}22`, color: accent, border: `1px solid ${accent}55`, ...font }}>
      {home ? t("umc.home") : t("umc.away")}
    </span>
  );
}

function Side({ team, label, onOpen }) {
  const { t } = useI18n();
  return (
    <button type="button" onClick={onOpen} disabled={!onOpen}
      className="min-w-0 flex-1 flex flex-col items-center gap-2 text-center group/side">
      <span className="rounded-xl p-1.5" style={{ background: "rgba(6,18,10,0.45)", boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.14)" }}>
        <Badge team={normalizeTeam(team)} size={52} />
      </span>
      <span className="w-full text-sm font-bold leading-tight line-clamp-2 group-hover/side:underline" style={{ color: C.chalk, textShadow: "0 1px 3px rgba(0,0,0,0.7)", ...font }}>
        {team?.name || t("umc.tbd")}
      </span>
      {label}
    </button>
  );
}

function NextMatch({ match, team, now, onOpenMatch, onOpenClub }) {
  const { t, lang } = useI18n();
  const home = match.homeTeamId === team.id;
  const opp = home ? match.awayTeam : match.homeTeam;
  const mine = home ? match.homeTeam : match.awayTeam;
  const live = match.status === "LIVE";
  const left = countdown(match.scheduledAt, now);
  const when = new Date(match.scheduledAt).toLocaleString(LOCALES[lang] || "ro-RO", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="relative rounded-xl p-4 overflow-hidden" style={{ background: PITCH_BG, border: "1px solid rgba(255,255,255,0.12)" }}>
      {/* chalk: halfway line and centre circle behind the "VS" */}
      <div aria-hidden="true" className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2" style={{ background: "rgba(255,255,255,0.13)" }} />
      <div aria-hidden="true" className="absolute left-1/2 rounded-full" style={{ top: 92, width: 96, height: 96, transform: "translate(-50%, -50%)", border: "2px solid rgba(255,255,255,0.13)" }} />
      <div className="relative flex items-center justify-between gap-2 mb-3">
        <span className="text-[10px] font-bold uppercase tracking-[0.2em]" style={{ color: C.amber, ...font }}>{t("umc.next")}</span>
        <CompetitionTag league={match.league} />
      </div>

      <div className="relative flex items-start gap-2">
        <Side team={mine || team} label={<VenueTag home={home} />} />
        <div className="shrink-0 flex flex-col items-center gap-1.5 pt-4 w-[84px]">
          <span className="text-lg font-black tracking-wider" style={{ color: "rgba(245,247,242,0.9)", textShadow: "0 1px 3px rgba(0,0,0,0.6)", ...font }}>VS</span>
          {live ? (
            <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase" style={{ background: "#D8483D", color: "#fff", ...font }}>
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" /> {t("umc.live")}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap" style={{ background: "rgba(6,18,10,0.72)", color: C.amber, border: "1px solid rgba(242,169,59,0.45)", ...mono }}>
              <Clock size={11} /> {left || t("umc.startingNow")}
            </span>
          )}
        </div>
        <Side team={opp} label={<span className="h-[20px]" />} onOpen={opp ? () => onOpenClub?.(opp.id) : undefined} />
      </div>

      <div className="relative mt-3 text-center text-xs capitalize font-semibold" style={{ color: "rgba(245,247,242,0.88)", textShadow: "0 1px 2px rgba(0,0,0,0.6)", ...font }}>{when}</div>

      <button type="button" onClick={() => onOpenMatch(match.id)}
        className="relative mt-3 w-full inline-flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-bold uppercase tracking-wider transition-transform hover:scale-[1.01] active:scale-[0.99]"
        style={{ background: live ? "#D8483D" : `linear-gradient(135deg, ${C.amber}, ${C.amberDeep})`, color: live ? "#fff" : C.ink, ...font }}>
        <Play size={14} fill="currentColor" /> {live ? t("umc.watchLive") : t("umc.open")}
      </button>
    </div>
  );
}

function FixtureRow({ match, team, onOpenMatch }) {
  const { t, lang } = useI18n();
  const home = match.homeTeamId === team.id;
  const opp = home ? match.awayTeam : match.homeTeam;
  const d = new Date(match.scheduledAt);
  const loc = LOCALES[lang] || "ro-RO";
  return (
    <button type="button" onClick={() => onOpenMatch(match.id)}
      className="group w-full flex items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[rgba(255,255,255,0.06)]">
      <span className="shrink-0 flex flex-col items-center justify-center rounded-lg leading-none" style={{ width: 44, height: 44, background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.08)" }}>
        <span className="text-[9px] font-bold uppercase" style={{ color: C.amber, ...font }}>{d.toLocaleDateString(loc, { month: "short" }).replace(".", "")}</span>
        <span className="text-base font-bold mt-0.5" style={{ color: C.chalk, ...mono }}>{d.getDate()}</span>
      </span>
      <Badge team={normalizeTeam(opp)} size={28} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold truncate" style={{ color: C.chalk, ...font }}>{opp?.name || t("umc.tbd")}</span>
        <span className="flex items-center gap-1.5 text-[11px] mt-0.5" style={{ color: "rgba(245,247,242,0.6)", ...mono }}>
          {d.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" })}
          <span style={{ color: home ? "#3FBF73" : "#E2675C", ...font, fontWeight: 700 }}>· {home ? t("umc.homeAbbr") : t("umc.awayAbbr")}</span>
          {match.league?.type && match.league.type !== "LIGA" && <span className="truncate" style={{ color: C.amber, ...font }}>· {t(`comp.${match.league.type}`)}</span>}
        </span>
      </span>
      <ChevronRight size={16} color="rgba(245,247,242,0.4)" className="shrink-0 transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}

export default function UpcomingMatchesCard({ fixtures, team, onOpenMatch, onOpenClub, onSeeAll }) {
  const { t } = useI18n();
  const now = useNow();
  const [next, ...rest] = fixtures;
  return (
    <section className="rounded-2xl overflow-hidden" style={{ background: "#0B1420", boxShadow: "0 10px 30px -14px rgba(11,20,32,0.6)" }}>
      <header className="flex items-center justify-between gap-2 px-4 pt-4 pb-3">
        <h3 className="flex items-center gap-2.5 text-sm font-bold uppercase tracking-[0.14em] whitespace-nowrap" style={{ color: C.chalk, ...font }}>
          <span className="inline-flex items-center justify-center rounded-lg" style={{ width: 28, height: 28, background: `linear-gradient(135deg, ${C.amber}, ${C.amberDeep})` }}>
            <Swords size={15} color={C.ink} strokeWidth={2.6} />
          </span>
          {t("umc.title")}
        </h3>
      </header>
      <div className="px-3 pb-3">
        {!next ? (
          <div className="rounded-xl px-4 py-6 text-center text-sm" style={{ background: "rgba(255,255,255,0.04)", color: "rgba(245,247,242,0.6)", ...font }}>{t("umc.none")}</div>
        ) : (
          <>
            <NextMatch match={next} team={team} now={now} onOpenMatch={onOpenMatch} onOpenClub={onOpenClub} />
            {rest.length > 0 && (
              <div className="mt-2">
                <div className="px-2.5 pt-2 pb-1 text-[10px] font-bold uppercase tracking-[0.2em]" style={{ color: "rgba(245,247,242,0.45)", ...font }}>{t("umc.later")}</div>
                {rest.map(m => <FixtureRow key={m.id} match={m} team={team} onOpenMatch={onOpenMatch} />)}
              </div>
            )}
          </>
        )}
        <button type="button" onClick={onSeeAll}
          className="mt-2 w-full inline-flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-bold uppercase tracking-[0.16em] transition-colors hover:bg-[rgba(242,169,59,0.10)]"
          style={{ color: C.amber, border: "1px solid rgba(242,169,59,0.35)", ...font }}>
          {t("umc.allMatches")} <ChevronRight size={13} />
        </button>
      </div>
    </section>
  );
}
