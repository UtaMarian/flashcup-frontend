import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft, ChevronDown, MessageCircle, Target, Handshake, Swords, Trophy, BarChart3, Medal, Award,
  ArrowRightLeft, History, ArrowRight, Star, CalendarRange,
} from "lucide-react";
import { api } from "../../lib/api";
import { FriendActionButton } from "../social/Social.jsx";
import {
  C, font, mono, Badge, Pill, normalizeTeam, fmtDateShort, fmtCompact, PositionBadge, VALID_POSITIONS,
  initials, FlagIcon, ATTRIBUTE_MAX, COVERS, RESOURCE_ICON, ResourceIcon, Loader, LevelBadge,
} from "../../ui.jsx";
import AchievementGrid, { PrestigeCrest } from "../dashboard/Achievements.jsx";
import { TraitPill, parseTraits } from "../training/TraitsPanel.jsx";
import { PlayerCardView } from "./PlayerCard.jsx";
import TrophyCabinet, { trophyPiece, mvpMedalPiece, seasonPassPiece, sortPieces } from "./TrophyCabinet.jsx";
import { PlayerSeasonHistory } from "./SeasonHistory.jsx";
import { ratingColor } from "../../lib/matchRatings";
import { useI18n } from "../../i18n.jsx";
import { ShareButton } from "../share/ShareButton.jsx";

/* =========================================================
   PUBLIC PLAYER PROFILE
     hero → section nav → card + stats → personal awards →
     trophies → achievements → transfers | team history
   ========================================================= */

const PERSONAL_TROPHY_TYPES = new Set(["MVP_LIGA", "GHETA_AUR"]);

/* ---------- layout primitives ---------- */

function Section({ id, icon: Icon, title, eyebrow, count, children, className = "" }) {
  return (
    <section id={id} className={`pp-section rounded-2xl bg-white p-4 sm:p-6 ${className}`}
      style={{ border: `1px solid ${C.line}`, boxShadow: "0 1px 2px rgba(11,20,32,0.04), 0 8px 24px -12px rgba(11,20,32,0.10)" }}>
      <header className="flex items-center gap-3 mb-4 sm:mb-5">
        {Icon && (
          <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ background: "#EAF3EE", color: C.turf }}>
            <Icon size={18} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          {eyebrow && <div className="text-[10px] uppercase tracking-[0.2em] font-bold" style={{ color: C.amberDeep, ...font }}>{eyebrow}</div>}
          <h3 className="text-lg sm:text-xl font-extrabold uppercase leading-tight" style={{ color: C.ink, ...font }}>{title}</h3>
        </div>
        {count != null && (
          <span className="min-w-8 h-7 px-2.5 rounded-full inline-flex items-center justify-center text-xs font-bold" style={{ background: "#F1F3EF", color: C.slate, ...mono }}>{count}</span>
        )}
      </header>
      {children}
    </section>
  );
}

/** Clamps tall content with a fade and a "show all" toggle; no toggle when it already fits. */
function Collapsible({ maxHeight = 420, children }) {
  const { t } = useI18n();
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  const [tall, setTall] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const check = () => setTall(el.scrollHeight > maxHeight + 40);
    check();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [maxHeight]);
  const clamped = tall && !open;
  return (
    <div>
      <div className="relative overflow-hidden" style={{ maxHeight: clamped ? maxHeight : undefined }}>
        <div ref={ref}>{children}</div>
        {clamped && <div className="absolute inset-x-0 bottom-0 h-24 pointer-events-none" style={{ background: "linear-gradient(180deg, rgba(255,255,255,0), #fff)" }} />}
      </div>
      {tall && (
        <div className="flex justify-center mt-3">
          <button onClick={() => setOpen(o => !o)} aria-expanded={open}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full text-xs font-bold uppercase tracking-wide transition-colors hover:bg-[#E4EEE8]"
            style={{ background: "#F1F3EF", color: C.ink, ...font }}>
            {open ? t("pp.showLess") : t("pp.showAll")}
            <ChevronDown size={14} className="transition-transform" style={{ transform: open ? "rotate(180deg)" : "none" }} />
          </button>
        </div>
      )}
    </div>
  );
}

function EmptyLine({ children }) {
  return <div className="text-sm py-6 text-center rounded-xl" style={{ color: C.slate, background: "#F7F8F6", ...font }}>{children}</div>;
}

/** Height of the app's sticky top bar, so our own sticky nav sits right under it. */
function useTopBarHeight() {
  const [h, setH] = useState(64);
  useEffect(() => {
    const el = document.querySelector("header.sticky");
    if (!el) return undefined;
    const update = () => setH(el.offsetHeight);
    update();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return h;
}

/* ---------- hero ---------- */

function Avatar({ user, accent }) {
  return (
    <div className="relative shrink-0 self-start">
      <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full p-[3px]" style={{ background: `conic-gradient(from 210deg, ${accent}, ${C.amber}, ${accent})` }}>
        <div className="w-full h-full rounded-full overflow-hidden flex items-center justify-center text-3xl font-extrabold"
          style={{ background: "linear-gradient(160deg,#1C3B2C,#0B1420)", color: C.chalk, ...font }}>
          {user.avatarUrl
            ? <img src={user.avatarUrl} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            : initials(`${user.firstName} ${user.lastName}`)}
        </div>
      </div>
      <span className="absolute -bottom-4 left-1/2 -translate-x-1/2 inline-flex"
        style={{ filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.45))" }}>
        <LevelBadge level={user.level} size={34} color={C.ink} />
      </span>
    </div>
  );
}

function Kpi({ icon: Icon, iconCell, label, value, className = "" }) {
  return (
    <div className={`rounded-2xl px-3 py-3 sm:px-4 flex flex-col gap-1 min-w-0 transition-colors hover:bg-white/10 ${className}`}
      style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.10)", backdropFilter: "blur(6px)" }}>
      <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-bold leading-tight min-h-[2.2em] sm:min-h-0" style={{ color: "rgba(245,247,242,0.6)", ...font }}>
        {Icon ? <Icon size={12} /> : <ResourceIcon cell={iconCell} size={12} />}{label}
      </span>
      <span className="text-2xl sm:text-3xl font-extrabold leading-none tabular-nums" style={{ color: C.chalk, ...mono }}>{value}</span>
    </div>
  );
}

function Hero({ user, achievements, card, trophyCount, canSocial, onOpenClub, onMessage, friend }) {
  const { t } = useI18n();
  const team = user.team ? normalizeTeam(user.team) : null;
  const accent = team?.color || C.turf;
  return (
    <section className="relative overflow-hidden rounded-3xl" style={{ background: C.ink }}>
      <div className="absolute inset-0" style={{ backgroundImage: `url(${COVERS.echipa})`, backgroundSize: "cover", backgroundPosition: "center", opacity: 0.28 }} />
      <div className="absolute inset-0" style={{
        background: `radial-gradient(ellipse 60% 90% at 12% 10%, ${accent}66, transparent 70%), linear-gradient(180deg, rgba(11,20,32,0.35), rgba(11,20,32,0.92) 85%)`,
      }} />
      <div className="relative p-5 sm:p-8 flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row sm:items-end gap-5">
          <Avatar user={user} accent={accent} />
          <div className="flex-1 min-w-0">
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.22em] font-bold" style={{ color: C.amber, ...font }}>
              {user.position
                ? <><PositionBadge pos={user.position} size="sm" />{VALID_POSITIONS.includes(user.position) ? t(`pos.${user.position}`) : user.position}</>
                : t("role.PLAYER")}
            </div>
            <h1 className="mt-1.5 flex items-center gap-3 flex-wrap text-3xl sm:text-5xl font-extrabold uppercase leading-[0.95] tracking-tight"
              style={{ color: C.chalk, ...font }}>
              <span className="min-w-0 wrap-break-word">{user.firstName} {user.lastName}</span>
              <PrestigeCrest achievements={achievements} size={36} />
            </h1>
            <div className="mt-3 flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center h-8 px-2.5 rounded-full" style={{ background: "rgba(255,255,255,0.10)" }}>
                <FlagIcon nationality={user.nationality} size={18} />
              </span>
              {team && (
                <button onClick={() => onOpenClub(user.team.id)} title={t("pp.currentTeam")}
                  className="group inline-flex items-center gap-2 h-8 pl-1.5 pr-3 rounded-full transition-colors hover:bg-white/20"
                  style={{ background: "rgba(255,255,255,0.10)" }}>
                  <Badge team={team} size={22} />
                  <span className="text-sm font-semibold" style={{ color: C.chalk, ...font }}>{user.team.name}</span>
                  <ArrowRight size={14} className="opacity-50 transition-transform group-hover:translate-x-0.5" color={C.chalk} />
                </button>
              )}
              {card?.shirtNumber != null && (
                <span className="inline-flex items-center h-8 px-3 rounded-full text-sm font-extrabold" style={{ background: "rgba(255,255,255,0.10)", color: C.chalk, ...mono }}>
                  #{card.shirtNumber}
                </span>
              )}
            </div>
          </div>
          {canSocial && (
            <div className="flex flex-wrap gap-2 sm:justify-end">
              <button onClick={() => onMessage?.(user.id)}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold uppercase tracking-wide transition-transform hover:-translate-y-0.5"
                style={{ background: C.amber, color: C.ink, boxShadow: "0 6px 16px -6px rgba(242,169,59,0.7)", ...font }}>
                <MessageCircle size={15} /> {t("chat.sendMessage")}
              </button>
              <FriendActionButton {...friend} />
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2">
        <span className="text-[10px] uppercase tracking-[0.22em] font-bold" style={{ color: "rgba(245,247,242,0.5)", ...font }}>{t("pp.career")}</span>
        <div className="grid grid-cols-6 sm:grid-cols-5 gap-2 sm:gap-3">
          <Kpi className="col-span-2 sm:col-span-1" icon={Swords} label={t("card.apps")} value={user.totalMatches} />
          <Kpi className="col-span-2 sm:col-span-1" icon={Target} label={t("trf.thGoals")} value={user.totalGoals} />
          <Kpi className="col-span-2 sm:col-span-1" icon={Handshake} label={t("trf.thAssists")} value={user.totalAssists} />
          <Kpi className="col-span-3 sm:col-span-1" iconCell={RESOURCE_ICON.MVP} label="MVP" value={user.mvpCount ?? 0} />
          <Kpi className="col-span-3 sm:col-span-1" icon={Trophy} label={t("pp.tabTrophies")} value={trophyCount} />
        </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- sticky section nav ---------- */

function SectionNav({ items, top }) {
  const [active, setActive] = useState(items[0]?.id);
  const ids = items.map(i => i.id).join(",");
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return undefined;
    const els = ids.split(",").map(id => document.getElementById(id)).filter(Boolean);
    const obs = new IntersectionObserver(entries => {
      const visible = entries.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible[0]) setActive(visible[0].target.id);
    }, { rootMargin: `-${top + 70}px 0px -55% 0px` });
    els.forEach(el => obs.observe(el));
    return () => obs.disconnect();
  }, [ids, top]);

  const go = id => {
    const el = document.getElementById(id);
    if (!el) return;
    const y = el.getBoundingClientRect().top + window.scrollY - top - 64;
    window.scrollTo({ top: y, behavior: "smooth" });
    setActive(id);
  };

  return (
    <nav className="sticky z-20 -mx-1 px-1" style={{ top: top + 8 }}>
      <div className="flex gap-1.5 overflow-x-auto p-1.5 rounded-2xl [&::-webkit-scrollbar]:hidden"
        style={{ background: "rgba(255,255,255,0.82)", backdropFilter: "blur(10px)", border: `1px solid ${C.line}`, boxShadow: "0 6px 20px -12px rgba(11,20,32,0.25)", scrollbarWidth: "none" }}>
        {items.map(({ id, icon: Icon, label }) => {
          const on = id === active;
          return (
            <button key={id} onClick={() => go(id)}
              className="inline-flex items-center gap-1.5 shrink-0 h-9 px-3.5 rounded-xl text-xs font-bold uppercase tracking-wide transition-colors"
              style={{ background: on ? C.ink : "transparent", color: on ? C.chalk : C.slate, ...font }}>
              <Icon size={14} />{label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/* ---------- stats ---------- */

function StatTile({ label, value, sub, accent }) {
  return (
    <div className="rounded-2xl p-3.5 sm:p-4 flex flex-col gap-1" style={{ background: "#F5F7F3", border: `1px solid ${C.line}` }}>
      <span className="text-[10px] uppercase tracking-widest font-bold" style={{ color: C.slate, ...font }}>{label}</span>
      <span className="text-3xl font-extrabold leading-none tabular-nums" style={{ color: accent || C.ink, ...mono }}>{value}</span>
      {sub && <span className="text-[11px]" style={{ color: C.mist, ...font }}>{sub}</span>}
    </div>
  );
}

/** Last-5 match ratings as columns (0–10 scale), goals/assists underneath. */
function FormChart({ form }) {
  const { t } = useI18n();
  const slots = [...Array(Math.max(0, 5 - form.length)).fill(null), ...form.slice(-5)];
  return (
    <div>
      <div className="flex items-baseline justify-between mb-2">
        <span className="text-xs uppercase tracking-widest font-bold" style={{ color: C.ink, ...font }}>{t("card.form")}</span>
        <span className="text-[11px]" style={{ color: C.mist, ...font }}>{t("card.formHint")}</span>
      </div>
      <div className="grid grid-cols-5 gap-2 items-end h-32 px-1 rounded-xl"
        style={{ background: "repeating-linear-gradient(0deg, transparent 0 25%, rgba(11,20,32,0.05) 25% calc(25% + 1px))" }}>
        {slots.map((r, i) => {
          if (!r) return <div key={`e${i}`} className="h-full flex items-end"><div className="w-full h-1 rounded-full" style={{ background: C.line }} /></div>;
          const pct = Math.max(6, Math.min(100, (r.rating / 10) * 100));
          return (
            <div key={r.matchId || i} className="group h-full flex flex-col justify-end items-center gap-1"
              title={t("card.formTip", { g: r.goals, a: r.assists })}>
              <span className="text-xs font-extrabold tabular-nums" style={{ color: C.ink, ...mono }}>{r.rating.toFixed(1)}</span>
              <div className="w-full max-w-11 rounded-t-md rounded-b-xs transition-[filter] group-hover:brightness-110"
                style={{ height: `${pct}%`, background: `linear-gradient(180deg, ${ratingColor(r.rating)}, ${ratingColor(r.rating)}cc)` }} />
            </div>
          );
        })}
      </div>
      <div className="grid grid-cols-5 gap-2 mt-1.5 px-1">
        {slots.map((r, i) => (
          <div key={i} className="flex justify-center gap-1.5 text-[11px] font-bold h-4" style={{ color: C.slate, ...mono }}>
            {r?.goals > 0 && <span className="inline-flex items-center gap-0.5"><Target size={11} />{r.goals}</span>}
            {r?.assists > 0 && <span className="inline-flex items-center gap-0.5"><Handshake size={11} />{r.assists}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

const RADAR_AXES = [
  { abbr: "PAC", key: "viteza", field: "attrSpeed" },
  { abbr: "SHO", key: "atac", field: "attrAttack" },
  { abbr: "PAS", key: "pase", field: "attrPassing" },
  { abbr: "DRI", key: "tehnica", field: "attrTechnique" },
  { abbr: "DEF", key: "aparare", field: "attrDefense" },
  { abbr: "PHY", key: "fizic", field: "attrPhysical" },
];

/** Hexagon radar of the six attributes (single series, 0 → ATTRIBUTE_MAX). */
function AttributeRadar({ user }) {
  const { t } = useI18n();
  const [hover, setHover] = useState(null);
  const size = 240, cx = size / 2, cy = size / 2, R = 78;
  const pt = (i, f) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / RADAR_AXES.length;
    return [cx + Math.cos(a) * R * f, cy + Math.sin(a) * R * f];
  };
  const ring = f => RADAR_AXES.map((_, i) => pt(i, f).join(",")).join(" ");
  const vals = RADAR_AXES.map(a => Math.max(0, Math.min(ATTRIBUTE_MAX, user[a.field] ?? 0)));
  // Attributes run 0–1000 but early players sit around 30, which would draw a
  // dot. Scale to the player's best attribute (rounded up to 50) instead, and
  // say so next to the title.
  const scaleMax = Math.min(ATTRIBUTE_MAX, Math.max(50, Math.ceil((Math.max(...vals) * 1.15) / 50) * 50));
  const shape = vals.map((v, i) => pt(i, v / scaleMax).join(",")).join(" ");
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="text-xs uppercase tracking-widest font-bold" style={{ color: C.ink, ...font }}>{t("train.attributes")}</span>
        <span className="text-[11px]" style={{ color: C.mist, ...mono }}>0–{scaleMax}</span>
      </div>
      <svg viewBox={`0 0 ${size} ${size}`} className="w-full max-w-[260px] mx-auto block" role="img"
        aria-label={RADAR_AXES.map((a, i) => `${a.abbr} ${vals[i]}`).join(", ")}>
        {[0.25, 0.5, 0.75, 1].map(f => (
          <polygon key={f} points={ring(f)} fill={f === 1 ? "#F5F7F3" : "none"} stroke={C.line} strokeWidth="1" />
        ))}
        {RADAR_AXES.map((_, i) => { const [x, y] = pt(i, 1); return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke={C.line} strokeWidth="1" />; })}
        <polygon points={shape} fill={`${C.turf}33`} stroke={C.turf} strokeWidth="2" strokeLinejoin="round" />
        {RADAR_AXES.map((a, i) => {
          const [x, y] = pt(i, vals[i] / scaleMax);
          const [lx, ly] = pt(i, 1.3);
          const on = hover === i;
          return (
            <g key={a.abbr} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} style={{ cursor: "default" }}>
              <title>{`${t(`attr.${a.key}`)}: ${vals[i]} / ${ATTRIBUTE_MAX}`}</title>
              <circle cx={x} cy={y} r="12" fill="transparent" />
              <circle cx={x} cy={y} r={on ? 5.5 : 4} fill={C.turf} stroke="#fff" strokeWidth="2" />
              <text x={lx} y={ly - 5} textAnchor="middle" fontSize="11" fontWeight="800" fill={on ? C.turf : C.slate} style={font}>{a.abbr}</text>
              <text x={lx} y={ly + 9} textAnchor="middle" fontSize="11" fontWeight="800" fill={C.ink} style={mono}>{vals[i]}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function CareerRatios({ user }) {
  const { t } = useI18n();
  const m = user.totalMatches || 0;
  const per = n => (m ? (n / m).toFixed(2) : "–");
  const rows = [
    { label: t("pp.goalsPerMatch"), value: per(user.totalGoals || 0), icon: Target },
    { label: t("pp.assistsPerMatch"), value: per(user.totalAssists || 0), icon: Handshake },
    { label: t("pp.contribPerMatch"), value: per((user.totalGoals || 0) + (user.totalAssists || 0)), icon: Star },
    { label: t("pp.mvpRate"), value: m ? `${Math.round(((user.mvpCount || 0) / m) * 100)}%` : "–", iconCell: RESOURCE_ICON.MVP },
  ];
  return (
    <div>
      <span className="text-xs uppercase tracking-widest font-bold" style={{ color: C.ink, ...font }}>{t("pp.career")}</span>
      <div className="mt-2 flex flex-col">
        {rows.map(r => (
          <div key={r.label} className="flex items-center gap-3 py-2.5" style={{ borderBottom: `1px dashed ${C.line}` }}>
            <span className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: "#F1F3EF", color: C.slate }}>
              {r.icon ? <r.icon size={15} /> : <ResourceIcon cell={r.iconCell} size={16} />}
            </span>
            <span className="flex-1 text-sm" style={{ color: C.slate, ...font }}>{r.label}</span>
            <span className="text-lg font-extrabold tabular-nums" style={{ color: C.ink, ...mono }}>{r.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function CardAndStats({ user, card, seasonStats }) {
  const { t } = useI18n();
  const avg = card?.season?.avg;
  return (
    <section id="pp-stats" className="pp-section grid md:grid-cols-[minmax(0,320px)_1fr] gap-4 sm:gap-5">
      {card && (
        <div className="relative rounded-2xl flex items-center justify-center p-6 overflow-hidden"
          style={{ background: "radial-gradient(ellipse 70% 55% at 50% 30%, #1F6F4A55, transparent 70%), linear-gradient(170deg, #12301F, #0B1420)" }}>
          <div className="relative">
            <div className="absolute -bottom-4 left-1/2 -translate-x-1/2 w-[85%] h-6 rounded-[50%]" style={{ background: "radial-gradient(ellipse, rgba(0,0,0,0.6), transparent 70%)" }} />
            <div className="relative transition-transform duration-500 hover:-translate-y-1 hover:rotate-[-0.6deg]">
              <PlayerCardView card={card} width={272} attributes={user} />
            </div>
          </div>
        </div>
      )}

      <div className={`rounded-2xl bg-white p-4 sm:p-6 flex flex-col gap-6 ${card ? "" : "md:col-span-2"}`}
        style={{ border: `1px solid ${C.line}`, boxShadow: "0 1px 2px rgba(11,20,32,0.04), 0 8px 24px -12px rgba(11,20,32,0.10)" }}>
        <header className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: "#EAF3EE", color: C.turf }}><BarChart3 size={18} /></span>
          <div>
            <div className="text-[10px] uppercase tracking-[0.2em] font-bold" style={{ color: C.amberDeep, ...font }}>{t("pp.currentSeason")}</div>
            <h3 className="text-lg sm:text-xl font-extrabold uppercase leading-tight" style={{ color: C.ink, ...font }}>{t("pp.statistics")}</h3>
          </div>
        </header>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          <StatTile label={t("trf.thGoals")} value={seasonStats.goals} />
          <StatTile label={t("trf.thAssists")} value={seasonStats.assists} />
          <StatTile label={t("card.apps")} value={card?.season?.apps ?? "–"} />
          <StatTile label={t("card.seasonAvg")} value={avg != null ? avg.toFixed(1) : "–"} accent={avg != null ? ratingColor(avg) : undefined}
            sub={card?.season?.best != null ? `${t("card.best")}: ${card.season.best.toFixed(1)}` : null} />
        </div>

        {card && (card.form?.length
          ? <FormChart form={card.form} />
          : <EmptyLine>{t("pp.noForm")}</EmptyLine>)}

        <div className="grid sm:grid-cols-2 gap-6">
          <AttributeRadar user={user} />
          <CareerRatios user={user} />
        </div>
      </div>
    </section>
  );
}

/* ---------- transfers & history ---------- */

function TeamDot({ team, size = 32 }) {
  if (team) return <Badge team={normalizeTeam(team)} size={size} />;
  return <span className="rounded-full shrink-0" style={{ width: size, height: size, background: "#E9ECE6", border: `1px dashed ${C.mist}` }} />;
}

function TransferList({ transfers, onOpenClub }) {
  const { t } = useI18n();
  if (!transfers.length) return <EmptyLine>{t("pp.noTransfers")}</EmptyLine>;
  return (
    <ul className="flex flex-col gap-2.5">
      {transfers.map(tf => (
        <li key={tf.id} className="rounded-xl p-3 sm:p-3.5 flex flex-col gap-2.5 transition-colors hover:bg-[#F1F4EF]" style={{ background: "#F7F8F6", border: `1px solid ${C.line}` }}>
          <div className="flex items-center justify-between gap-2">
            <Pill tone={tf.fee > 0 ? "amber" : "green"}>{tf.fee > 0 ? fmtCompact(tf.fee) : t("trf.free")}</Pill>
            <span className="text-xs" style={{ color: C.slate, ...mono }}>{fmtDateShort(tf.createdAt)}</span>
          </div>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            <button disabled={!tf.fromTeam} onClick={() => tf.fromTeam && onOpenClub(tf.fromTeam.id)}
              className="flex items-center gap-2 min-w-0 text-left enabled:hover:underline">
              <TeamDot team={tf.fromTeam} size={28} />
              <span className="text-sm truncate" style={{ color: C.slate, ...font }}>{tf.fromTeam?.name || t("trf.freeAgent")}</span>
            </button>
            <span className="w-7 h-7 rounded-full flex items-center justify-center" style={{ background: C.ink, color: C.amber }}><ArrowRight size={14} /></span>
            <button onClick={() => onOpenClub(tf.toTeam.id)} className="flex items-center gap-2 min-w-0 justify-end text-right hover:underline">
              <span className="text-sm font-bold truncate" style={{ color: C.ink, ...font }}>{tf.toTeam.name}</span>
              <TeamDot team={tf.toTeam} size={28} />
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}

function duration(from, to, t) {
  const days = Math.max(1, Math.round((new Date(to || Date.now()) - new Date(from)) / 86400000));
  if (days < 45) return t("pp.dur.days", { n: days });
  if (days < 365) return t("pp.dur.months", { n: Math.round(days / 30) });
  return t("pp.dur.years", { n: (days / 365).toFixed(1).replace(/\.0$/, "") });
}

function TeamTimeline({ history, onOpenClub }) {
  const { t } = useI18n();
  if (!history.length) return <EmptyLine>{t("pp.noHistory")}</EmptyLine>;
  return (
    <ol className="relative flex flex-col gap-3">
      <span className="absolute left-[19px] top-3 bottom-3 w-0.5 rounded-full" style={{ background: C.line }} aria-hidden="true" />
      {history.map(h => {
        const current = !h.leftAt;
        const reason = t(`reason.${h.reason}`) === `reason.${h.reason}` ? h.reason : t(`reason.${h.reason}`);
        return (
          <li key={h.id} className="relative flex items-center gap-3">
            <span className="relative z-10 rounded-full p-0.5 shrink-0" style={{ background: current ? C.turf : "#fff", boxShadow: `0 0 0 2px ${current ? C.turf : C.line}` }}>
              <TeamDot team={h.team} size={34} />
            </span>
            <div className="flex-1 min-w-0 rounded-xl px-3 py-2.5 flex items-center gap-3 flex-wrap transition-colors hover:bg-[#F1F4EF]"
              style={{ background: current ? "#EAF3EE" : "#F7F8F6", border: `1px solid ${current ? "#CFE3D7" : C.line}` }}>
              <div className="flex-1 min-w-0">
                <button onClick={() => onOpenClub(h.team.id)} className="text-sm font-bold hover:underline truncate block max-w-full text-left" style={{ color: C.ink, ...font }}>{h.team.name}</button>
                <div className="text-[11px] mt-0.5" style={{ color: C.slate, ...mono }}>
                  {fmtDateShort(h.joinedAt)} → {h.leftAt ? fmtDateShort(h.leftAt) : t("pp.present")} · {duration(h.joinedAt, h.leftAt, t)}
                </div>
              </div>
              <Pill tone={h.reason === "JOINED" ? "green" : h.reason === "TRANSFERRED" ? "amber" : "red"}>{reason}</Pill>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/* ---------- page ---------- */

export function PlayerProfilePage({ userId, me, onBack, onOpenClub, onMessage, onUserChanged }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [friendStatus, setFriendStatus] = useState(null);
  const [friendBusy, setFriendBusy] = useState(false);
  const topBar = useTopBarHeight();


  const canSocial = !!me?.id && me.id !== userId;

  const load = useCallback(() => {
    api.getPlayerProfile(userId).then(setData).catch(e => setError(e.message));
  }, [userId]);
  useEffect(() => { setData(null); load(); }, [load]);

  useEffect(() => {
    if (!canSocial) { setFriendStatus(null); return; }
    api.chatFriendStatus(userId).then(({ status }) => setFriendStatus(status)).catch(() => setFriendStatus(null));
  }, [userId, canSocial]);

  const friendAct = async fn => {
    setFriendBusy(true);
    try { const { status } = await fn(); setFriendStatus(status); }
    catch (e) { setError(e.message); }
    finally { setFriendBusy(false); }
  };

  const split = useMemo(() => {
    const trophies = data?.trophies || [];
    return {
      distinctions: trophies.filter(x => PERSONAL_TROPHY_TYPES.has(x.competitionType)),
      teamTrophies: trophies.filter(x => !PERSONAL_TROPHY_TYPES.has(x.competitionType)),
    };
  }, [data]);

  const back = (
    <button onClick={onBack} className="self-start inline-flex items-center gap-1.5 text-sm font-bold uppercase transition-colors hover:opacity-70" style={{ color: C.slate, ...font }}>
      <ChevronLeft size={16} /> {t("pp.back")}
    </button>
  );

  if (error) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <div className="rounded-2xl bg-white p-5" style={{ border: `1px solid ${C.line}` }}><p className="text-sm" style={{ color: C.red, ...font }}>{error}</p></div>
      </div>
    );
  }
  if (!data) return <Loader full />;

  const { user, teamHistory = [], transfers = [], seasonStats, achievements = [], card, seasonHistory = [], seasonPasses = [] } = data;
  const { distinctions, teamTrophies } = split;
  const traits = Object.values(parseTraits(user.traitsJson));
  const hasAwards = (user.mvpCount ?? 0) > 0 || distinctions.length > 0 || seasonPasses.length > 0;

  const nav = [
    { id: "pp-stats", icon: BarChart3, label: t("pp.statistics") },
    ...(hasAwards ? [{ id: "pp-awards", icon: Medal, label: t("pp.distinctions") }] : []),
    { id: "pp-trophies", icon: Trophy, label: t("pp.tabTrophies") },
    { id: "pp-seasons", icon: CalendarRange, label: t("pp.seasonHistory") },
    { id: "pp-achievements", icon: Award, label: t("ach.title") },
    { id: "pp-transfers", icon: ArrowRightLeft, label: t("mt.tabTransfers") },
    { id: "pp-history", icon: History, label: t("pp.teamHistory") },
  ];

  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      <div className="flex items-center justify-between gap-3">
        {back}
        <ShareButton type="player" id={userId} text={me?.id === userId ? t("share.text.me") : t("share.text.player", { name: `${user.firstName || ""} ${user.lastName || ""}`.trim() })} />
      </div>

      <Hero
        user={user}
        achievements={achievements}
        card={card}
        trophyCount={teamTrophies.length}
        canSocial={canSocial}
        onOpenClub={onOpenClub}
        onMessage={onMessage}
        friend={{
          status: friendStatus,
          busy: friendBusy,
          onAdd: () => friendAct(() => api.chatAddFriend(userId)),
          onAccept: () => friendAct(() => api.chatAcceptFriend(userId)),
          onRemove: () => friendAct(() => api.chatRemoveFriend(userId)),
        }}
      />

      <SectionNav items={nav} top={topBar} />

      <CardAndStats user={user} card={card} seasonStats={seasonStats} />

      {hasAwards && (
        <Section id="pp-awards" icon={Medal} eyebrow={t("pp.distEyebrow")} title={t("pp.distinctions")}
          count={distinctions.length + seasonPasses.length + ((user.mvpCount ?? 0) > 0 ? 1 : 0)}>
          <TrophyCabinet
            compact
            sort={false}
            pieces={[
              ...sortPieces(distinctions.map(d => trophyPiece(d, t))),
              ...((user.mvpCount ?? 0) > 0 ? [mvpMedalPiece(user.mvpCount, t)] : []),
              ...seasonPasses.map(sp => seasonPassPiece(sp, t)),
            ]}
          />
        </Section>
      )}

      <Section id="pp-trophies" icon={Trophy} eyebrow={t("pp.trophyEyebrow")} title={t("pp.tabTrophies")} count={teamTrophies.length}>
        <TrophyCabinet pieces={teamTrophies.map(tr => trophyPiece(tr, t))} emptyText={t("pp.trophyCaseEmpty")} />
      </Section>

      <Section id="pp-seasons" icon={CalendarRange} eyebrow={t("sh.eyebrowPlayer")} title={t("pp.seasonHistory")} count={seasonHistory.length}>
        <PlayerSeasonHistory seasons={seasonHistory} trophies={data.trophies || []} onOpenClub={onOpenClub} />
      </Section>

      <Section id="pp-achievements" icon={Award} title={t("ach.title")}>
        {traits.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-4">
            {traits.map(tr => <TraitPill key={tr} trait={tr} />)}
          </div>
        )}
        <Collapsible>
          <AchievementGrid achievements={achievements} canClaim={!!me?.id && me.id === user.id} onClaimed={() => onUserChanged?.()} />
        </Collapsible>
      </Section>

      <div className="grid lg:grid-cols-2 gap-4 sm:gap-5 items-start">
        <Section id="pp-transfers" icon={ArrowRightLeft} title={t("mt.tabTransfers")} count={transfers.length}>
          <TransferList transfers={transfers} onOpenClub={onOpenClub} />
        </Section>
        <Section id="pp-history" icon={History} title={t("pp.teamHistory")} count={teamHistory.length}>
          <TeamTimeline history={teamHistory} onOpenClub={onOpenClub} />
        </Section>
      </div>
    </div>
  );
}
