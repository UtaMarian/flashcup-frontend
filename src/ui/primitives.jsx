import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Shield, ChevronDown, AlertTriangle, Check, Info, ArrowUpRight, Bot } from "lucide-react";
import { useI18n } from "../i18n.jsx";
import { C, font, mono } from "./theme.js";
import { normalizeTeam } from "./football.jsx";
import { fmtDate } from "./format.js";
import { RESOURCE_ICON, ResourceIcon } from "./icons.jsx";

/* ---------------------------------------------------------
   SMALL UI PRIMITIVES
--------------------------------------------------------- */
export function Badge({ team, size = 40 }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => { setBroken(false); }, [team?.logoUrl]);

  if (!team) {
    return (
      <div className="flex items-center justify-center rounded-md shrink-0" style={{ width: size, height: size, background: C.slate, color: C.chalk }}>
        <Shield size={size * 0.5} />
      </div>
    );
  }

  const showLogo = team.logoUrl && !broken;
  return (
    <div
      className="flex items-center justify-center rounded-md shrink-0 overflow-hidden"
      style={{ width: size, height: size, background: showLogo ? "#FFFFFF" : team.color, color: C.chalk, ...mono, fontWeight: 700, fontSize: size * 0.32, letterSpacing: 1 }}
    >
      {showLogo
        ? <img src={team.logoUrl} alt="" onError={() => setBroken(true)} style={{ width: "100%", height: "100%", objectFit: "contain", padding: Math.max(1, size * 0.08) }} />
        : team.letter}
    </div>
  );
}

/**
 * Team-logo control for the admin: upload an image (downscaled client-side
 * to a ≤128px PNG data URI) or paste a URL — e.g. a logo from
 * football-logos.cc or raw.githubusercontent.com/luukhopman/football-logos.
 * `value` is the stored `logoUrl` string ("" when none).
 */
export function LogoPicker({ value, onChange, size = 56 }) {
  const [err, setErr] = useState("");
  const isData = typeof value === "string" && value.startsWith("data:");

  const onFile = (file) => {
    setErr("");
    if (!file) return;
    if (!/^image\//.test(file.type)) { setErr("Fișierul trebuie să fie o imagine."); return; }
    if (file.size > 4 * 1024 * 1024) { setErr("Imaginea este prea mare (max. 4 MB)."); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 128;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        onChange(canvas.toDataURL("image/png"));
      };
      img.onerror = () => setErr("Imaginea nu a putut fi procesată.");
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="flex items-start gap-3">
      <div className="rounded-md overflow-hidden shrink-0 flex items-center justify-center" style={{ width: size, height: size, background: "#F1F3F0", border: `1px solid ${C.line}` }}>
        {value
          ? <img src={value} alt="" style={{ width: "100%", height: "100%", objectFit: "contain", padding: 4 }} />
          : <Shield size={size * 0.4} color={C.slate} />}
      </div>
      <div className="flex-1 flex flex-col gap-2 min-w-0">
        <div className="flex items-center gap-3 flex-wrap">
          <label className="px-3 py-1.5 rounded-md text-xs font-bold uppercase cursor-pointer" style={{ background: C.ink, color: C.chalk, ...font }}>
            Încarcă logo
            <input type="file" accept="image/*" style={{ display: "none" }} onChange={e => onFile(e.target.files && e.target.files[0])} />
          </label>
          {value && <button type="button" onClick={() => { onChange(""); setErr(""); }} className="text-xs font-bold uppercase" style={{ color: C.red, ...font }}>Elimină</button>}
          {isData && <span className="text-[11px]" style={{ color: C.slate, ...font }}>imagine încărcată local</span>}
        </div>
        <input
          value={isData ? "" : (value || "")}
          onChange={e => onChange(e.target.value.trim())}
          placeholder={isData ? "Lipește un URL ca să înlocuiești imaginea" : "…sau lipește un URL de logo"}
          className="w-full px-2.5 py-1.5 rounded-md text-xs outline-hidden" style={{ border: `1px solid ${C.line}`, ...font }}
        />
        {err && <span className="text-[11px]" style={{ color: C.red, ...font }}>{err}</span>}
      </div>
    </div>
  );
}

export function Stat({ label, value, accent }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{label}</span>
      <span className="text-3xl font-bold" style={{ color: accent ? C.amberDeep : C.ink, ...mono }}>{value}</span>
    </div>
  );
}

export function Bar({ value, max = 100, color = C.turf, track = "#E4E7E0", height = 8, duration, ease, className = "" }) {
  const pct = Math.min(100, (value / max) * 100);
  const style = { width: `${pct}%`, background: color };
  if (duration != null) style.transition = `width ${duration}ms ${ease || "ease"}`;
  return (
    <div className="w-full rounded-full overflow-hidden" style={{ background: track, height }}>
      <div className={`h-full rounded-full transition-all ${className}`} style={style} />
    </div>
  );
}

export function Pill({ children, tone = "green" }) {
  const tones = {
    green: { bg: "#E4F1E9", color: C.turf },
    amber: { bg: "#FCEED2", color: C.amberDeep },
    red: { bg: "#F6E1DF", color: C.red },
    slate: { bg: "#EEF0ED", color: C.slate },
    blue: { bg: "#E3ECF8", color: "#2B5C9E" },
  };
  const t = tones[tone];
  return (
    <span className="px-2 py-0.5 rounded-sm text-xs font-bold uppercase tracking-wide" style={{ background: t.bg, color: t.color, ...font }}>
      {children}
    </span>
  );
}

/** Red pulsing "LIVE" tag for a match currently being broadcast. */
export function LivePill({ small = false }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-sm font-bold uppercase tracking-widest ${small ? "px-1.5 py-0 text-[9px]" : "px-2 py-0.5 text-[10px]"}`}
      style={{ background: "#E5484D", color: "#fff", ...font }}
    >
      <span className="fl-live-dot rounded-full" style={{ width: small ? 5 : 6, height: small ? 5 : 6, background: "#fff" }} />
      Live
    </span>
  );
}

/**
 * Select-like dropdown. Optional:
 *   renderOption(o, { selected }) — custom row content
 *   optionStyle(o) — extra style for a row (e.g. a highlighted group)
 *   buttonStyle(value) — extra style for the closed button
 *   dividerAfter — option ids after which a separator line is drawn
 */
export function Dropdown({ value, options, onChange, labels, renderOption, optionStyle, buttonStyle, dividerAfter }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(o => !o)}
        className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold"
        style={{ background: C.ink, color: C.chalk, ...font, ...(buttonStyle?.(value) || {}) }}
      >
        {renderOption ? renderOption(value, { selected: true, inButton: true }) : (labels?.[value] ?? value)}
        <ChevronDown size={15} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .15s" }} />
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-1.5 min-w-full rounded-lg overflow-hidden p-1 flex flex-col gap-1" style={{ background: C.paper, border: `1px solid ${C.line}`, boxShadow: "0 8px 20px rgba(11,20,32,0.12)" }}>
          {options.map(o => (
            <React.Fragment key={o}>
              <button
                onClick={() => { onChange(o); setOpen(false); }}
                className="block w-full text-left px-3 py-2.5 rounded-md text-sm font-semibold whitespace-nowrap hover:brightness-[0.97] hover:bg-black/3"
                style={{ color: o === value ? C.turf : C.ink, ...font, ...(optionStyle?.(o) || {}) }}
              >
                {renderOption ? renderOption(o, { selected: o === value }) : (labels?.[o] ?? o)}
              </button>
              {dividerAfter?.includes(o) && <div className="my-0.5 h-px" style={{ background: C.line }} />}
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
}

export function Card({ children, className = "", style = {} }) {
  return (
    <div className={`rounded-xl bg-white p-6 ${className}`} style={{ border: `1px solid ${C.line}`, boxShadow: "0 1px 2px rgba(11,20,32,0.04)", ...style }}>
      {children}
    </div>
  );
}

export function SectionTitle({ eyebrow, title, right }) {
  return (
    <div className="flex items-end justify-between mb-5 flex-wrap gap-3">
      <div>
        {eyebrow && <div className="text-xs uppercase tracking-[0.2em] mb-1" style={{ color: C.amberDeep, ...font, fontWeight: 700 }}>{eyebrow}</div>}
        <h2 className="text-2xl font-bold uppercase" style={{ color: C.ink, ...font, letterSpacing: 0.5 }}>{title}</h2>
      </div>
      {right}
    </div>
  );
}

/**
 * Full-bleed artwork banner for a section header (team page, competitions,
 * matches, player profile). `children` sits under the title — typically a
 * row of <IconStat> chips.
 */
export function CoverHeader({ image, eyebrow, title, subtitle, right, children, height, dense = false }) {
  const h = height ?? (dense ? 104 : 176);
  return (
    <div className="relative rounded-xl" style={{ minHeight: h }}>
      {/* Artwork on its own clipped layer so the right-slot Dropdown menu
          can overflow the banner instead of being cut off. */}
      <div
        className="absolute inset-0 rounded-xl"
        style={{
          backgroundImage: `linear-gradient(105deg, rgba(11,20,32,0.88), rgba(11,20,32,0.45) 70%, rgba(11,20,32,0.30)), url(${image})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      />
      <div className={`relative z-10 flex flex-col justify-between ${dense ? "p-4 gap-2" : "p-6 gap-5"}`} style={{ minHeight: h }}>
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            {eyebrow && <div className={`uppercase tracking-[0.22em] ${dense ? "text-[10px]" : "text-xs mb-1"}`} style={{ color: C.amber, ...font, fontWeight: 700 }}>{eyebrow}</div>}
            <h2 className={`font-bold uppercase ${dense ? "text-xl md:text-2xl" : "text-2xl md:text-3xl"}`} style={{ color: C.chalk, ...font, letterSpacing: 0.5 }}>{title}</h2>
            {subtitle && <div className="text-xs mt-1" style={{ color: "rgba(245,247,242,0.62)", ...font }}>{subtitle}</div>}
          </div>
          {right}
        </div>
        {children && <div className="flex flex-wrap gap-x-8 gap-y-3">{children}</div>}
      </div>
    </div>
  );
}

/**
 * Cover-header eyebrow that shows a club's league name and, when `onOpen` is
 * given and the league has an id, links to that league's Competitions page.
 */
export function LeagueLinkEyebrow({ league, onOpen, fallback = "" }) {
  if (!league?.name) return fallback || null;
  if (!onOpen || !league.id) return league.name;
  return (
    <button
      type="button"
      onClick={() => onOpen(league.id)}
      className="inline-flex items-center gap-1 transition-opacity hover:opacity-80"
      style={{ color: "inherit", ...font, fontWeight: 700, letterSpacing: "inherit" }}
    >
      {league.name}
      <ArrowUpRight size={12} />
    </button>
  );
}

/**
 * One labelled metric with an icon — a lucide `icon` component or a
 * `iconCell` from RESOURCE_ICON (sprite). `dark` styles it for placement
 * on a cover; otherwise it reads on a white card.
 */
export function IconStat({ icon: Icon, iconCell, label, value, dark = false, accent }) {
  const labelColor = dark ? "rgba(245,247,242,0.65)" : C.slate;
  const valueColor = accent || (dark ? C.chalk : C.ink);
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex items-center justify-center rounded-lg shrink-0" style={{ width: 34, height: 34, background: dark ? "rgba(255,255,255,0.10)" : "#EEF6F1" }}>
        {iconCell ? <ResourceIcon cell={iconCell} size={18} /> : Icon ? <Icon size={17} color={dark ? C.amber : C.amberDeep} /> : null}
      </div>
      <div className="leading-tight">
        <div className="text-lg font-bold" style={{ color: valueColor, ...mono }}>{value}</div>
        <div className="text-[10px] uppercase tracking-widest" style={{ color: labelColor, ...font }}>{label}</div>
      </div>
    </div>
  );
}

/**
 * Global loading indicator — a bouncing football with a squashing shadow.
 * Small on purpose (`size` ≈ ball diameter). `label` is optional caption;
 * `dark` inverts the caption colour for placement on dark surfaces.
 * `full` centres it in a tall min-height box for whole-page loads.
 */
export function Loader({ label, size = 26, dark = false, full = false, className = "" }) {
  const { t } = useI18n();
  const text = label ?? t("common.loading");
  return (
    <div
      className={`fl-anim-fade flex flex-col items-center justify-center gap-3 ${full ? "min-h-[42vh] w-full" : "py-8"} ${className}`}
      role="status"
      aria-live="polite"
    >
      <div className="relative flex flex-col items-center" style={{ width: size }}>
        <svg
          className="fl-anim-ball"
          width={size}
          height={size}
          viewBox="0 0 32 32"
          aria-hidden="true"
          style={{ filter: "drop-shadow(0 4px 5px rgba(0,0,0,0.18))" }}
        >
          <circle cx="16" cy="16" r="15" fill="#F5F7F2" stroke={C.ink} strokeWidth="1.5" />
          <path
            d="M16 7l5 3.6-1.9 5.9h-6.2L11 10.6 16 7zm0 4.2l-2.4 1.8.9 2.9h3l.9-2.9L16 11.2z"
            fill={C.ink}
          />
          <path d="M16 1.5v3M30.5 16h-3M16 30.5v-3M1.5 16h3" stroke={C.ink} strokeWidth="1.4" strokeLinecap="round" />
        </svg>
        <span
          className="fl-anim-shadow mt-1.5 block rounded-[50%]"
          style={{ width: size * 0.8, height: size * 0.22, background: "#0B1420" }}
        />
      </div>
      {text && (
        <span className="text-xs font-bold uppercase tracking-widest" style={{ color: dark ? "rgba(245,247,242,0.65)" : C.slate, ...font }}>
          {text}
        </span>
      )}
    </div>
  );
}

/** A single placeholder block with the loading-sweep animation. Pass `dark`
 *  on a dark surface (e.g. a match card) — the light gradient is invisible there. */
export function Skeleton({ w = "100%", h = 14, rounded = 6, className = "", dark = false }) {
  const style = { width: w, height: h, borderRadius: rounded };
  if (dark) {
    style.background = "linear-gradient(90deg, rgba(255,255,255,0.07) 25%, rgba(255,255,255,0.16) 37%, rgba(255,255,255,0.07) 63%)";
    style.backgroundSize = "400% 100%";
  }
  return (
    <span
      aria-hidden="true"
      className={`fl-skeleton block ${className}`}
      style={style}
    />
  );
}

/**
 * Placeholder rows for a data table/list that's still loading — avoids the
 * layout jump of a centered spinner popping to full-width rows once data
 * arrives. `cols` sizes each column's placeholder width (defaults to even
 * columns); pass `[{w:"20%"},{w:"50%"},{w:"30%"}]`-style hints for uneven ones.
 */
export function SkeletonRows({ rows = 5, cols = 4, className = "", rowClassName = "" }) {
  const colDefs = Array.isArray(cols) ? cols : Array.from({ length: cols }, () => ({}));
  return (
    <div className={`flex flex-col gap-3 ${className}`} aria-hidden="true">
      <span className="sr-only" role="status" aria-live="polite">Se încarcă…</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={`flex items-center gap-4 ${rowClassName}`}>
          {colDefs.map((c, ci) => (
            <Skeleton key={ci} w={c.w || `${Math.floor(100 / colDefs.length)}%`} h={c.h || 12} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Placeholder for one feed post (club feed, dashboard) — avatar + a few text lines. */
export function SkeletonPost() {
  return (
    <Card>
      <div className="flex gap-3" aria-hidden="true">
        <Skeleton w={36} h={36} rounded={999} />
        <div className="flex-1 flex flex-col gap-2 pt-1">
          <Skeleton w="30%" h={11} />
          <Skeleton w="92%" h={11} />
          <Skeleton w="55%" h={11} />
        </div>
      </div>
    </Card>
  );
}

/** Placeholder for one match row/card (predictions table, fixtures list).
 *  `dark` on a dark match-card surface (see Skeleton). */
export function SkeletonMatchRow({ dark = false }) {
  return (
    <div className="flex items-center gap-3" aria-hidden="true">
      <Skeleton dark={dark} w={72} h={11} />
      <Skeleton dark={dark} w={26} h={26} rounded={999} />
      <Skeleton dark={dark} w="24%" h={11} />
      <Skeleton dark={dark} w={40} h={20} />
      <Skeleton dark={dark} w="24%" h={11} />
      <Skeleton dark={dark} w={26} h={26} rounded={999} />
    </div>
  );
}

/**
 * Underline tab strip. `tabs` = [{ id, label }].
 * On mobile the strip is a single horizontally-scrollable row (hidden
 * scrollbar); from `sm` up it wraps as before.
 */
export function Tabs({ tabs, active, onChange }) {
  const wrapRef = useRef(null);
  const btnRefs = useRef({});
  const [ind, setInd] = useState({ left: 0, width: 0, ready: false });

  React.useLayoutEffect(() => {
    const measure = () => {
      const el = btnRefs.current[active];
      const wrap = wrapRef.current;
      if (!el || !wrap) return;
      setInd({ left: el.offsetLeft, width: el.offsetWidth, ready: true });
    };
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (ro && wrapRef.current) ro.observe(wrapRef.current);
    window.addEventListener("resize", measure);
    return () => { ro?.disconnect(); window.removeEventListener("resize", measure); };
  }, [active, tabs.map(t => t.id).join("|")]);

  return (
    <div
      ref={wrapRef}
      className="relative flex gap-1 overflow-x-auto sm:flex-wrap border-b scrollbar-none [&::-webkit-scrollbar]:hidden"
      style={{ borderColor: C.line }}
    >
      {tabs.map(t => (
        <button
          key={t.id}
          ref={el => { btnRefs.current[t.id] = el; }}
          onClick={() => onChange(t.id)}
          className="shrink-0 whitespace-nowrap px-3 md:px-4 py-2.5 md:py-3 text-xs md:text-sm font-bold uppercase tracking-wide -mb-px transition-colors"
          style={{ color: active === t.id ? C.ink : C.slate, ...font }}
        >
          {t.label}
        </button>
      ))}
      <span
        aria-hidden="true"
        style={{
          position: "absolute", bottom: -1, height: 2, background: C.turf, borderRadius: 2,
          left: ind.left, width: ind.width,
          opacity: ind.ready ? 1 : 0,
          transition: "left .26s cubic-bezier(.22,1,.36,1), width .26s cubic-bezier(.22,1,.36,1), opacity .2s",
        }}
      />
    </div>
  );
}

/**
 * Wrap a tab's content so it fades + rises whenever the active tab changes.
 * `k` is the active tab id — changing it remounts the child, replaying the
 * `fl-anim-tab` entrance. Reduced-motion users get an instant swap.
 */
export function TabSwap({ k, children, className = "" }) {
  return <div key={k} className={`fl-anim-tab ${className}`}>{children}</div>;
}

/**
 * Final score as two scoreboard tiles — black plate, amber digits, amber
 * frame. Used for played matches (match list + predictions).
 */
export function ScoreBoxes({ home, away, size = 40, variant = "default" }) {
  const invert = variant === "invert";
  const bg = invert ? C.amber : C.ink;
  const fg = invert ? C.ink : C.amber;
  const border = invert ? C.ink : C.amber;
  const tile = (n, key) => (
    <span
      key={key}
      className="flex items-center justify-center font-bold shrink-0"
      style={{
        minWidth: size, height: size, padding: `0 ${Math.round(size * 0.16)}px`,
        borderRadius: Math.round(size * 0.18),
        background: bg, color: fg,
        border: `2px solid ${border}`,
        fontSize: Math.round(size * 0.52), lineHeight: 1, ...mono,
        boxShadow: invert ? "0 2px 8px rgba(231,178,60,0.35)" : "0 2px 8px rgba(11,20,32,0.28)",
      }}
    >
      {n}
    </span>
  );
  return (
    <span className="inline-flex items-center gap-1.5">
      {tile(home, "h")}
      {tile(away, "a")}
    </span>
  );
}

/**
 * Signal-strength style activity indicator from a user's last login:
 *   3 green bars  — logged in within the last 5 days
 *   2 amber bars  — last login 5–10 days ago
 *   1 red bar     — over 10 days ago (or never)
 */
export function LoginSignal({ lastLoginAt }) {
  const { t } = useI18n();
  const days = lastLoginAt ? (Date.now() - new Date(lastLoginAt).getTime()) / 86400000 : Infinity;
  let active, color, label;
  if (days <= 5) { active = 3; color = C.turf; label = t("login.active"); }
  else if (days <= 10) { active = 2; color = C.amber; label = t("login.semi"); }
  else { active = 1; color = C.red; label = lastLoginAt ? t("login.inactive") : t("login.never"); }
  const bars = [7, 11, 15];
  return (
    <span
      className="inline-flex items-end gap-[3px]"
      title={label + (lastLoginAt ? ` · ${fmtDate(lastLoginAt)}` : "")}
    >
      {bars.map((h, i) => (
        <span key={i} style={{ width: 4, height: h, borderRadius: 1.5, background: i < active ? color : "#E1E4DE" }} />
      ))}
    </span>
  );
}

export function PrimaryButton({ children, onClick, full, disabled, type = "button" }) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`px-5 py-2.5 rounded-lg font-bold uppercase text-sm tracking-wide transition-opacity ${full ? "w-full" : ""} ${disabled ? "opacity-50 cursor-not-allowed" : "hover:opacity-90"}`}
      style={{ background: C.turf, color: C.chalk, ...font }}
    >
      {children}
    </button>
  );
}

export function GhostButton({ children, onClick, full, tone = "default", disabled }) {
  const color = tone === "danger" ? C.red : C.ink;
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`px-5 py-2.5 rounded-lg font-bold uppercase text-sm tracking-wide border transition-colors hover:bg-black/3 disabled:opacity-40 ${full ? "w-full" : ""}`}
      style={{ borderColor: tone === "danger" ? C.red : C.line, color, ...font }}
    >
      {children}
    </button>
  );
}

export function ErrorNote({ children }) {
  if (!children) return null;
  return (
    <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-sm" style={{ background: "#FBEDEB", color: C.red, ...font }}>
      <AlertTriangle size={14} /> {children}
    </div>
  );
}

export function SuccessNote({ children }) {
  if (!children) return null;
  return (
    <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-sm" style={{ background: "#E4F1E9", color: C.turf, ...font }}>
      <Check size={14} /> {children}
    </div>
  );
}

export function StatPill({ icon: Icon, iconCell, value, label, tone = "light" }) {
  const [hover, setHover] = useState(false);
  const light = tone === "light";
  return (
    <div
      className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-full"
      style={{ background: light ? "#EEF6F1" : "rgba(255,255,255,0.08)" }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      {iconCell ? <ResourceIcon cell={iconCell} size={16} /> : <Icon size={14} color={light ? C.amberDeep : C.amber} />}
      <span className="text-sm font-bold" style={{ color: light ? C.ink : C.chalk, ...mono }}>{value}</span>
      {hover && (
        <div
          className="absolute left-1/2 top-full mt-2 -translate-x-1/2 px-2.5 py-1 rounded-md text-xs whitespace-nowrap z-20"
          style={{ background: C.ink, color: C.chalk, ...font, transform: "translateX(-50%)" }}
        >
          {label}
        </div>
      )}
    </div>
  );
}

/**
 * Energy pill with an inline mini-bar; hover shows value + a live countdown to
 * the next +1 regen tick (every 5 min). `bare` drops the rounded-pill
 * background/padding so it can sit as a cell inside a grouped cluster.
 */
export function EnergyPill({ energy, lastEnergyRegenAt, tone = "light", bare = false }) {
  const { t } = useI18n();
  const rootRef = useRef(null);
  const [hover, setHover] = useState(false);
  const [tip, setTip] = useState(null); // { left, top } in viewport coords
  const [now, setNow] = useState(Date.now());
  const light = tone === "light";

  // Anchor the tooltip with position:fixed so an ancestor with overflow:hidden
  // (e.g. the grouped wallet cluster in the navbar) can't clip it.
  const openTip = () => {
    const r = rootRef.current?.getBoundingClientRect();
    if (r) setTip({ left: r.left + r.width / 2, top: r.bottom + 8 });
    setHover(true);
  };
  const closeTip = () => { setHover(false); setTip(null); };

  useEffect(() => {
    if (!hover) return;
    const iv = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(iv);
  }, [hover]);

  const REGEN_MS = 5 * 60 * 1000;
  const last = lastEnergyRegenAt ? new Date(lastEnergyRegenAt).getTime() : now;
  const msSinceTick = now - last;
  const msToNext = energy >= 100 ? null : Math.max(0, REGEN_MS - (msSinceTick % REGEN_MS));
  const mm = msToNext !== null ? Math.floor(msToNext / 60000) : 0;
  const ss = msToNext !== null ? Math.floor((msToNext % 60000) / 1000) : 0;
  const charging = energy < 100; // regen is still running → show it "loading"

  return (
    <div
      ref={rootRef}
      className={`relative flex items-center gap-2 ${bare ? "px-2 md:px-3 py-2" : "px-3 py-1.5 rounded-full"}`}
      style={{ background: bare ? "transparent" : (light ? "#EEF6F1" : "rgba(255,255,255,0.08)") }}
      onMouseEnter={openTip}
      onMouseMove={openTip}
      onMouseLeave={closeTip}
    >
      <ResourceIcon cell={RESOURCE_ICON.ENERGY} size={16} className={charging ? "fl-anim-glow" : ""} />
      <div className={`${bare ? "w-9 sm:w-14" : "w-14"} relative overflow-hidden rounded-full`} style={{ height: 6 }}>
        <Bar value={energy} height={6} color={energy < 20 ? C.red : C.turf} track={light ? "#DCE6E0" : "rgba(255,255,255,0.15)"} />
        {charging && (
          <span
            className="fl-anim-charge absolute inset-y-0 left-0 w-1/3 pointer-events-none"
            style={{ background: `linear-gradient(90deg, transparent, ${light ? "rgba(255,255,255,0.85)" : "rgba(255,255,255,0.55)"}, transparent)` }}
          />
        )}
      </div>
      <span className="text-sm font-bold" style={{ color: light ? C.ink : C.chalk, ...mono }}>{energy}</span>
      {hover && tip && (
        <div
          className="px-2.5 py-1.5 rounded-md text-xs whitespace-nowrap text-center pointer-events-none"
          style={{ position: "fixed", left: tip.left, top: tip.top, transform: "translateX(-50%)", zIndex: 60, background: C.ink, color: C.chalk, ...font, boxShadow: "0 8px 20px rgba(0,0,0,0.35)" }}
        >
          <div>{t("energy.line", { n: energy })}</div>
          <div style={mono}>{energy >= 100 ? t("energy.full") : t("energy.next", { t: `${mm}:${String(ss).padStart(2, "0")}` })}</div>
        </div>
      )}
    </div>
  );
}

/** Small info icon; hover reveals a titled list of prize-tier rows (e.g. league/cup payout breakdown). */
export function PrizeInfoHover({ title, rows }) {
  const { t } = useI18n();
  const [hover, setHover] = useState(false);
  return (
    <div className="relative inline-flex" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <button type="button" className="flex items-center gap-1 text-xs font-bold uppercase" style={{ color: C.slate, ...font }}>
        <Info size={14} /> {t("common.prizes")}
      </button>
      {hover && (
        <div
          className="absolute right-0 top-full mt-2 rounded-lg text-xs z-30 overflow-hidden"
          style={{ background: C.ink, color: C.chalk, minWidth: 280, boxShadow: "0 8px 20px rgba(11,20,32,0.3)" }}
        >
          <div className="px-3 py-2 font-bold uppercase" style={{ background: "rgba(255,255,255,0.06)", ...font }}>{title}</div>
          <div className="p-3 flex flex-col gap-1.5">
            {rows.map(([label, value], i) => (
              <div key={i} className="flex items-center justify-between gap-4">
                <span style={{ color: C.mist, ...font }}>{label}</span>
                <span className="font-bold text-right" style={mono}>{value}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Fixed-overlay confirmation modal — always visible regardless of page scroll position. */
/**
 * Renders `children` into <body> so `position: fixed` is measured against the
 * viewport — not a transformed/animated ancestor (e.g. `.fl-anim-page`,
 * `.fl-anim-tab`), which would otherwise clip the backdrop and mis-center the
 * dialog.
 */
export function Portal({ children }) {
  if (typeof document === "undefined") return null;
  return createPortal(children, document.body);
}

/**
 * Full-viewport dialog scaffold: portalled backdrop + scroll container.
 * `align="top"` (default) pins the panel near the top of the screen;
 * `align="center"` vertically centers it. Locks body scroll and closes on Esc.
 */
export function ModalShell({ children, onClose, align = "top", z = 80 }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose?.(); };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <Portal>
      <div
        onClick={onClose}
        className={`fixed inset-0 flex justify-center overflow-y-auto p-4 sm:p-6 ${align === "center" ? "items-center" : "items-start"}`}
        style={{ background: "rgba(11,20,32,0.72)", zIndex: z, paddingTop: align === "center" ? undefined : "7vh" }}
      >
        {children}
      </div>
    </Portal>
  );
}

export function ConfirmModal({ title, children, confirmLabel, onConfirm, onCancel, danger = true }) {
  const { t } = useI18n();
  return (
    <ModalShell onClose={onCancel} align="center" z={50}>
      <div className="w-full max-w-md rounded-xl p-6" style={{ background: C.paper }} onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-2 mb-3">
          <AlertTriangle size={18} color={danger ? C.red : C.amberDeep} />
          <h3 className="font-bold uppercase text-sm" style={{ color: danger ? C.red : C.ink, ...font }}>{title}</h3>
        </div>
        <div className="text-sm mb-5" style={{ color: C.ink, ...font }}>{children}</div>
        <div className="flex gap-3 justify-end">
          <button onClick={onCancel} className="px-4 py-2 rounded-lg text-xs font-bold uppercase" style={{ border: `1px solid ${C.line}`, color: C.ink, background: C.paper, ...font }}>{t("common.cancel")}</button>
          <button onClick={onConfirm} className="px-4 py-2 rounded-lg text-xs font-bold uppercase" style={{ background: danger ? C.red : C.turf, color: "#fff", ...font }}>{confirmLabel || t("common.confirm")}</button>
        </div>
      </div>
    </ModalShell>
  );
}

/* ---------------------------------------------------------
   TEAM LINK — badge + name that opens the club page when a
   handler is supplied, or renders inert otherwise. Used
   everywhere a team is named so navigation is consistent.
--------------------------------------------------------- */
export function TeamLink({ team, size = 22, onClick, className = "", nameStyle = {}, tbd = "TBD" }) {
  const t = normalizeTeam(team);
  const inner = (
    <>
      <Badge team={t} size={size} />
      <span className="font-semibold truncate" style={{ color: C.ink, ...font, ...nameStyle }}>{t?.name || tbd}</span>
    </>
  );
  if (!t || !onClick) {
    return <span className={`inline-flex items-center gap-2 min-w-0 ${className}`}>{inner}</span>;
  }
  return (
    <button onClick={(e) => { e.stopPropagation(); onClick(t.id); }} className={`inline-flex items-center gap-2 min-w-0 hover:underline ${className}`}>
      {inner}
    </button>
  );
}

/** Marks a squad-filler bot (User.isBot) wherever a real player would show status/activity. */
export function BotBadge({ size = "sm" }) {
  const { t } = useI18n();
  const small = size === "sm";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-bold uppercase tracking-wider ${small ? "px-1.5 py-0.5 text-[9px]" : "px-2 py-0.5 text-[10px]"}`}
      style={{ background: "#E8EEF7", color: "#3B5B8C", border: "1px solid #C9D6EA", ...font }}
      title={t("bot.tooltip")}
    >
      <Bot size={small ? 10 : 12} strokeWidth={2.5} />{t("bot.badge")}
    </span>
  );
}

/** A player's name: a profile link for real players, plain text for bots (no public profile). */
export function PlayerNameLink({ player, onOpen, className = "", style, children }) {
  if (player.isBot || !onOpen) {
    return <span className={`flex items-center gap-1.5 ${className}`} style={style}>{children}</span>;
  }
  return (
    <button onClick={() => onOpen(player.id)} className={`hover:underline flex items-center gap-1.5 ${className}`} style={style}>
      {children}
    </button>
  );
}
