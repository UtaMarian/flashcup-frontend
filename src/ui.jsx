import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Shield, ChevronDown, AlertTriangle, Check, X, Info, Globe,
  Dumbbell, Zap, Gift, Sparkles, Target, MapPin, Megaphone, Trophy, Coins, ArrowUpRight, Flame,
} from "lucide-react";
import { useI18n } from "./i18n.jsx";
import trofeuCampionat from "./img_background/trofee/trofeu_campionat.webp";
import trofeuCupaInterna from "./img_background/trofee/trofeu_cupainterna.webp";
import trofeuCupaCampionilor from "./img_background/trofee/trofeu_cupacampionilor.webp";
import trofeuCupaInternationala from "./img_background/trofee/trofeu_cupainternationala.webp";
import trofeuSupercupaNationala from "./img_background/trofee/supercupa_nationala.webp";
import trofeuSupercupaInternationala from "./img_background/trofee/supercupa_inter.webp";
import trofeuGheataAur from "./img_background/trofee/golden_boot.webp";
import resurseSprite from "./img_background/trofee/resurse.webp";
import coverCampionat from "./img_background/covers/campionat_cover.webp";
import coverCupaCampionilor from "./img_background/covers/cupacampionilor_cover.webp";
import coverEchipa from "./img_background/covers/echipa_cover.webp";
import coverPredictii from "./img_background/covers/predictii_cover.webp";
import coverStadion from "./img_background/covers/stadion_cover.webp";
import choreoStickerSheet from "./img_background/coregrafii.webp";
import levelUpArt from "./img_background/levelup.webp";
import tutorialStickerSheet from "./img_background/stickere_tutorial.webp";
import mvpLigaSheet from "./img_background/mvp_liga.webp";
import evErling from "./img_background/events/erling.jpg";
import evMessi from "./img_background/events/messi.webp";
import evWall from "./img_background/events/wall.jpg";
import evBall from "./img_background/events/wp8255680.webp";
import evPitch from "./img_background/events/photo-1434648957308-5e6a859697e8.avif";
import iconCash from "./img_background/cash.webp";
import iconToken from "./img_background/token.webp";
import iconLevel from "./img_background/level.webp";
import iconLevelNew from "./img_background/level_newicon.webp";
import iconLevelNewBlank from "./img_background/level_newicon_blank.webp";

/** Full-bleed artwork for the level-up celebration card. */
export const LEVELUP_ART = levelUpArt;
export const MVP_LIGA_ART = mvpLigaSheet;

// mvp_liga.png is a 3-across sheet: silver | gold | bronze.
// Podium rank → horizontal background-position: 1 = gold (centre).
const MVP_LIGA_COL_X = { 1: "50%", 2: "0%", 3: "100%" };

/**
 * One full trophy from the mvp_liga sheet (3 trophies side by side), picked
 * by podium `tier` (1 = gold/centre, 2 = silver/left, 3 = bronze/right).
 * The container keeps the sheet cell's 1:2 aspect so the trophy shows whole,
 * never cropped.
 */
export function MvpLigaTrophy({ tier = 1, width = 46 }) {
  return (
    <div
      title={`Locul ${tier}`}
      style={{
        width,
        height: width * 2,
        backgroundImage: `url(${mvpLigaSheet})`,
        backgroundSize: "300% auto",
        backgroundPosition: `${MVP_LIGA_COL_X[tier] || "50%"} center`,
        backgroundRepeat: "no-repeat",
        flexShrink: 0,
      }}
    />
  );
}

/** Full-bleed banner artwork per app section — see CoverHeader. */
export const COVERS = {
  campionat: coverCampionat,
  cupaCampionilor: coverCupaCampionilor,
  echipa: coverEchipa,
  predictii: coverPredictii,
  stadion: coverStadion,
};

/* ---------------------------------------------------------
   DESIGN TOKENS
--------------------------------------------------------- */
export const C = {
  ink: "#0B1420",
  pitch: "#0F3D2A",
  pitchDeep: "#0A2A1C",
  turf: "#1F6F4A",
  amber: "#F2A93B",
  amberDeep: "#D98F1F",
  chalk: "#F5F7F2",
  paper: "#FFFFFF",
  mist: "#8FA097",
  slate: "#5B6660",
  line: "#E4E7E0",
  lineDark: "#1C3B2C",
  red: "#C4483C",
};

export const font = { fontFamily: "'Arial Narrow', Arial, sans-serif" };
export const mono = { fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace" };
/** Distinct voice for the club feed — posts + comments only. */
export const postFont = { fontFamily: "'Space Grotesk', 'Arial Narrow', Arial, sans-serif" };

/* ---------------------------------------------------------
   DOMAIN HELPERS
--------------------------------------------------------- */
export const VALID_POSITIONS = ["GK", "DC", "LB", "RB", "DMC", "MC", "ML", "MR", "AMC", "AML", "AMR", "ST", "LW", "RW"];
export const POSITION_LABELS = {
  GK: "Portar", DC: "Fundaș central", LB: "Fundaș stânga", RB: "Fundaș dreapta",
  DMC: "Mijlocaș defensiv", MC: "Mijlocaș central", ML: "Mijlocaș stânga", MR: "Mijlocaș dreapta",
  AMC: "Mijlocaș ofensiv", AML: "Extremă stânga (ofensiv)", AMR: "Extremă dreapta (ofensiv)",
  ST: "Atacant central", LW: "Extremă stânga", RW: "Extremă dreapta",
};
export const POSITION_GROUPS = {
  GK: ["GK"],
  DEF: ["DC", "LB", "RB"],
  MID: ["DMC", "MC", "ML", "MR", "AMC", "AML", "AMR"],
  FWD: ["ST", "LW", "RW"],
};
export function positionGroup(pos) {
  for (const [g, list] of Object.entries(POSITION_GROUPS)) if (list.includes(pos)) return g;
  return "MID";
}

/** On-field role colours — goalkeeper blue, defence green, midfield yellow,
 *  attack red. Used by <PositionBadge> everywhere a position code shows. */
export const POSITION_GROUP_COLOR = {
  GK:  { bg: "#2E74C9", fg: "#FFFFFF", label: "Portar" },
  DEF: { bg: "#3E9E52", fg: "#FFFFFF", label: "Apărare" },
  MID: { bg: "#E7B23C", fg: "#3A2D05", label: "Mijloc" },
  FWD: { bg: "#D8483D", fg: "#FFFFFF", label: "Atac" },
};
export function positionColor(pos) {
  return POSITION_GROUP_COLOR[positionGroup(pos)] || POSITION_GROUP_COLOR.MID;
}

/**
 * Orders a squad: the saved Prim 11 first — in formation slot order, so the
 * goalkeeper leads — then the rest of the lot as reserves, highest level
 * first. `lineup` is `{ formation, playerIds }` from the team payload (or
 * null, in which case everyone is a reserve). Each returned player carries
 * `_starter` (bool) and, for starters, `_slot` (0-based slot index).
 */
export function orderSquad(players = [], lineup = null) {
  const byId = new Map(players.map(p => [p.id, p]));
  const starterIds = (lineup?.playerIds || []).filter(id => id && byId.has(id));
  const starterSet = new Set(starterIds);
  const starters = starterIds.map((id, i) => ({ ...byId.get(id), _starter: true, _slot: i }));
  const bench = players
    .filter(p => !starterSet.has(p.id))
    .sort((a, b) => (b.level - a.level) || `${a.lastName}`.localeCompare(`${b.lastName}`))
    .map(p => ({ ...p, _starter: false }));
  return { starters, bench, all: [...starters, ...bench] };
}

/** Solid colour-coded position chip (GK/DC/ST…). `size`: "xs" | "sm" | "md". */
export function PositionBadge({ pos, size = "sm", title, className = "", style = {} }) {
  const { t } = useI18n();
  if (!pos) return null;
  const c = positionColor(pos);
  const dim = {
    xs: { fontSize: 9,  padding: "1px 4px", minWidth: 22 },
    sm: { fontSize: 11, padding: "2px 6px", minWidth: 28 },
    md: { fontSize: 13, padding: "3px 9px", minWidth: 36 },
  }[size] || {};
  return (
    <span
      title={title ?? (VALID_POSITIONS.includes(pos) ? t(`pos.${pos}`) : pos)}
      className={`inline-flex items-center justify-center font-bold rounded-sm uppercase leading-none shrink-0 ${className}`}
      style={{ background: c.bg, color: c.fg, letterSpacing: 0.4, ...dim, ...font, ...style }}
    >
      {pos}
    </span>
  );
}

/** Account-role chip — player green, manager blue, admin red. Shows just the
 *  role word (Jucător / Manager / Admin), same visual family as PositionBadge. */
const ROLE_BADGE = {
  PLAYER:  { bg: "#3E9E52", fg: "#FFFFFF" },
  MANAGER: { bg: "#2E74C9", fg: "#FFFFFF" },
  ADMIN:   { bg: "#D8483D", fg: "#FFFFFF" },
};
export function RoleBadge({ role, className = "", style = {} }) {
  const { t } = useI18n();
  const key = String(role || "PLAYER").toUpperCase();
  const c = ROLE_BADGE[key] || ROLE_BADGE.PLAYER;
  return (
    <span
      className={`inline-flex items-center justify-center font-bold rounded-sm uppercase leading-none shrink-0 ${className}`}
      style={{ background: c.bg, color: c.fg, fontSize: 11, padding: "3px 9px", letterSpacing: 0.5, ...font, ...style }}
    >
      {t(`role.${ROLE_BADGE[key] ? key : "PLAYER"}`)}
    </span>
  );
}

/** Last-5 form as consecutive coloured squares — W green, D amber, L red.
 *  `results` is oldest→newest; pass fewer than 5 and the strip is shorter. */
export function FormStrip({ results = [], size = 20 }) {
  const tone = { W: { bg: "#3E9E52", fg: "#fff" }, D: { bg: "#E7B23C", fg: "#3A2D05" }, L: { bg: "#D8483D", fg: "#fff" } };
  if (!results.length) return <span className="text-xs" style={{ color: C.mist, ...font }}>—</span>;
  return (
    <span className="inline-flex items-center gap-1">
      {results.map((r, i) => {
        const t = tone[r] || { bg: "#E4E7E0", fg: C.slate };
        return (
          <span key={i}
            className="inline-flex items-center justify-center font-bold"
            style={{ width: size, height: size, borderRadius: 4, background: t.bg, color: t.fg, fontSize: Math.round(size * 0.55), ...font }}
            title={r === "W" ? "Victorie" : r === "D" ? "Egal" : r === "L" ? "Înfrângere" : ""}
          >
            {r}
          </span>
        );
      })}
    </span>
  );
}

/**
 * Slot templates for the Prim 11 builder, grouped into rows for pitch
 * rendering (row 0 = GK, last row = forwards). Kept in sync with
 * flashleague-backend/src/utils/formations.js — flattening a formation's
 * rows in order reproduces the exact backend slot sequence.
 */
export const FORMATIONS = {
  "4-4-2": [["GK"], ["LB", "DC", "DC", "RB"], ["ML", "MC", "MC", "MR"], ["ST", "ST"]],
  "4-3-3": [["GK"], ["LB", "DC", "DC", "RB"], ["MC", "MC", "MC"], ["LW", "ST", "RW"]],
  "3-5-2": [["GK"], ["DC", "DC", "DC"], ["ML", "MC", "MC", "MC", "MR"], ["ST", "ST"]],
  "4-2-3-1": [["GK"], ["LB", "DC", "DC", "RB"], ["DMC", "DMC"], ["AML", "AMC", "AMR"], ["ST"]],
  "3-4-3": [["GK"], ["DC", "DC", "DC"], ["ML", "MC", "MC", "MR"], ["LW", "ST", "RW"]],
  "5-3-2": [["GK"], ["LB", "DC", "DC", "DC", "RB"], ["MC", "MC", "MC"], ["ST", "ST"]],
  "4-5-1": [["GK"], ["LB", "DC", "DC", "RB"], ["ML", "MC", "MC", "MC", "MR"], ["ST"]],
  "4-1-4-1": [["GK"], ["LB", "DC", "DC", "RB"], ["DMC"], ["ML", "MC", "MC", "MR"], ["ST"]],
  "4-4-1-1": [["GK"], ["LB", "DC", "DC", "RB"], ["ML", "MC", "MC", "MR"], ["AMC"], ["ST"]],
  "4-1-2-1-2": [["GK"], ["LB", "DC", "DC", "RB"], ["DMC"], ["MC", "MC"], ["AMC"], ["ST", "ST"]],
  "4-3-1-2": [["GK"], ["LB", "DC", "DC", "RB"], ["MC", "MC", "MC"], ["AMC"], ["ST", "ST"]],
  "4-2-2-2": [["GK"], ["LB", "DC", "DC", "RB"], ["DMC", "DMC"], ["AML", "AMR"], ["ST", "ST"]],
  "4-3-2-1": [["GK"], ["LB", "DC", "DC", "RB"], ["MC", "MC", "MC"], ["AML", "AMR"], ["ST"]],
  "3-4-1-2": [["GK"], ["DC", "DC", "DC"], ["ML", "MC", "MC", "MR"], ["AMC"], ["ST", "ST"]],
  "3-4-2-1": [["GK"], ["DC", "DC", "DC"], ["ML", "MC", "MC", "MR"], ["AML", "AMR"], ["ST"]],
  "5-4-1": [["GK"], ["LB", "DC", "DC", "DC", "RB"], ["ML", "MC", "MC", "MR"], ["ST"]],
  "5-2-3": [["GK"], ["LB", "DC", "DC", "DC", "RB"], ["MC", "MC"], ["LW", "ST", "RW"]],
};

export const TACTIC_STYLE_LABELS = { ECHILIBRAT: "Echilibrat", OFENSIV: "Ofensiv", DEFENSIV: "Defensiv", POSESIE: "Posesie", CONTRAATAC: "Contraatac" };
export const TACTIC_MARKING_LABELS = { ZONAL: "Zonal", OM_LA_OM: "Om la om" };
export const TACTIC_PRESSING_LABELS = { SCAZUT: "Scăzut", MEDIU: "Mediu", RIDICAT: "Ridicat" };

// Tactic matchups — kept in sync with flashleague-backend/src/utils/tactics.js.
// Each style beats exactly one other; the pressing / marking tables say how
// that choice fares against an opposing style (-1 stifles it, +1 feeds it).
export const TACTIC_STYLE_BEATS = { CONTRAATAC: "OFENSIV", OFENSIV: "POSESIE", POSESIE: "DEFENSIV", DEFENSIV: "CONTRAATAC" };
export const TACTIC_PRESSING_VS_STYLE = { RIDICAT: { POSESIE: -1, CONTRAATAC: 1 }, SCAZUT: { CONTRAATAC: -1, POSESIE: 1 } };
export const TACTIC_MARKING_VS_STYLE = { OM_LA_OM: { CONTRAATAC: -1, POSESIE: 1 } };
/** Energy at kickoff below which a player performs under his level (matchSim.js fitness). */
export const FULL_FITNESS_ENERGY = 60;

/**
 * How `own` setup fares against `opp` setup ({ style, marking, pressing }).
 * Returns [{ good, mine: [kind, value], theirs: [kind, value] }] — kind is
 * "style" | "press" | "mark", matching the `tac.<kind>.<value>` i18n keys.
 */
export function tacticMatchup(own, opp) {
  if (!own || !opp) return [];
  const out = [];
  const add = (good, mine, theirs) => out.push({ good, mine, theirs });
  if (TACTIC_STYLE_BEATS[own.style] === opp.style) add(true, ["style", own.style], ["style", opp.style]);
  if (TACTIC_STYLE_BEATS[opp.style] === own.style) add(false, ["style", own.style], ["style", opp.style]);
  // my pressing / marking against their style
  const myPress = TACTIC_PRESSING_VS_STYLE[own.pressing]?.[opp.style];
  if (myPress) add(myPress < 0, ["press", own.pressing], ["style", opp.style]);
  const myMark = TACTIC_MARKING_VS_STYLE[own.marking]?.[opp.style];
  if (myMark) add(myMark < 0, ["mark", own.marking], ["style", opp.style]);
  // their pressing / marking against my style
  const theirPress = TACTIC_PRESSING_VS_STYLE[opp.pressing]?.[own.style];
  if (theirPress) add(theirPress > 0, ["style", own.style], ["press", opp.pressing]);
  const theirMark = TACTIC_MARKING_VS_STYLE[opp.marking]?.[own.style];
  if (theirMark) add(theirMark > 0, ["style", own.style], ["mark", opp.marking]);
  return out;
}

/** Attributes are trained one point at a time, up to this ceiling. */
export const ATTRIBUTE_MAX = 1000;

export const TRAIT_LIST = [
  { key: "viteza", field: "attrSpeed", label: "Viteză" },
  { key: "tehnica", field: "attrTechnique", label: "Tehnică" },
  { key: "pase", field: "attrPassing", label: "Pase" },
  { key: "fizic", field: "attrPhysical", label: "Fizic" },
  { key: "aparare", field: "attrDefense", label: "Apărare" },
  { key: "atac", field: "attrAttack", label: "Atac" },
];

export function initials(name = "") {
  return name.split(" ").filter(Boolean).map(w => w[0]).join("").slice(0, 2).toUpperCase();
}

export function normalizeTeam(team) {
  if (!team) return null;
  return {
    ...team,
    color: team.colorHex || C.turf,
    // Secondary kit colour — manager/admin set; white is the natural default
    // for a striped jersey when unset.
    color2: team.colorHex2 || "#FFFFFF",
    letter: initials(team.name),
    players: team.players || [],
  };
}

/* ---------------------------------------------------------
   JERSEY — realistic striped shirt built from two kit colours.
   Vertical stripes (primary/secondary), contrasting collar +
   cuffs, optional squad number. Scales to any `size` (width px).
--------------------------------------------------------- */
function readableOn(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return "#14181c";
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.6 ? "#14181c" : "#ffffff";
}

export function Jersey({ primary = C.turf, secondary = "#FFFFFF", number, size = 28, title, className = "" }) {
  const rid = React.useId().replace(/[:]/g, "");
  const stripeW = 6;
  return (
    <svg
      className={className}
      width={size}
      height={size * (34 / 32)}
      viewBox="0 0 32 34"
      role="img"
      aria-label={title || "Tricou"}
      style={{ display: "block", filter: "drop-shadow(0 1px 1.5px rgba(0,0,0,0.35))", flexShrink: 0 }}
    >
      <defs>
        <pattern id={`js-${rid}`} patternUnits="userSpaceOnUse" width={stripeW * 2} height="34">
          <rect width={stripeW * 2} height="34" fill={primary} />
          <rect width={stripeW} height="34" fill={secondary} />
        </pattern>
        <clipPath id={`jc-${rid}`}>
          <path d="M12 3 L20 3 L28 7 L25 14 L22 12 L22 31 L10 31 L10 12 L7 14 L4 7 Z" />
        </clipPath>
      </defs>
      {/* sleeves — secondary colour */}
      <path d="M12 3 L7 5 L2 11 L7 16 L11 12 L12 6 Z" fill={secondary} stroke="rgba(0,0,0,0.28)" strokeWidth="0.8" />
      <path d="M20 3 L25 5 L30 11 L25 16 L21 12 L20 6 Z" fill={secondary} stroke="rgba(0,0,0,0.28)" strokeWidth="0.8" />
      {/* body — striped */}
      <g clipPath={`url(#jc-${rid})`}>
        <rect x="0" y="0" width="32" height="34" fill={`url(#js-${rid})`} />
      </g>
      <path
        d="M12 3 L20 3 L28 7 L25 14 L22 12 L22 31 L10 31 L10 12 L7 14 L4 7 Z"
        fill="none"
        stroke="rgba(0,0,0,0.3)"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      {/* collar — secondary, V-neck */}
      <path d="M12 3 L16 7 L20 3 L18 2 L14 2 Z" fill={secondary} stroke="rgba(0,0,0,0.28)" strokeWidth="0.8" strokeLinejoin="round" />
      {number != null && number !== "" && (
        <text
          x="16"
          y="24"
          textAnchor="middle"
          fontSize="11"
          fontWeight="700"
          fill={readableOn(primary)}
          style={{ fontFamily: "'Arial Narrow', Arial, sans-serif" }}
        >
          {number}
        </text>
      )}
    </svg>
  );
}

/**
 * Maps an app FORMATIONS entry (rows of position codes, GK row first) to
 * pitch coordinates, in the same flat order as a Lineup's `playerIds`.
 * Returns `[{ pos, top: "88%", left: "50%" }, ...]` — GK at the bottom,
 * forwards at the top, matching the Manager pitch design.
 */
export function formationCoords(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const n = rows.length;
  return rows.flatMap((row, ri) => {
    const top = n === 1 ? 50 : 88 - ri * (68 / (n - 1));
    const k = row.length;
    return row.map((pos, ci) => ({
      pos,
      top: `${top}%`,
      left: `${k === 1 ? 50 : 15 + ci * (70 / (k - 1))}%`,
    }));
  });
}

/* White pitch markings (boundary, halfway line, centre circle, penalty +
 * 6-yard boxes) as an absolutely-positioned overlay. Sits inside any
 * position:relative green surface — shared by the read-only PitchFormation
 * and the Manager Prim 11 editor. */
export function PitchMarkings() {
  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      <div style={{ position: "absolute", inset: 12, border: "2px solid rgba(255,255,255,0.55)", borderRadius: 2 }} />
      <div style={{ position: "absolute", left: 12, right: 12, top: "50%", height: 2, background: "rgba(255,255,255,0.55)" }} />
      <div style={{ position: "absolute", left: "50%", top: "50%", width: "21%", aspectRatio: "1", transform: "translate(-50%,-50%)", border: "2px solid rgba(255,255,255,0.55)", borderRadius: "50%" }} />
      <div style={{ position: "absolute", left: "50%", top: "50%", width: 6, height: 6, transform: "translate(-50%,-50%)", borderRadius: "50%", background: "rgba(255,255,255,0.7)" }} />
      <div style={{ position: "absolute", left: "25%", right: "25%", top: 12, height: "13%", border: "2px solid rgba(255,255,255,0.55)", borderTop: "none" }} />
      <div style={{ position: "absolute", left: "25%", right: "25%", bottom: 12, height: "13%", border: "2px solid rgba(255,255,255,0.55)", borderBottom: "none" }} />
      <div style={{ position: "absolute", left: "37%", right: "37%", top: 12, height: "5%", border: "2px solid rgba(255,255,255,0.45)", borderTop: "none" }} />
      <div style={{ position: "absolute", left: "37%", right: "37%", bottom: 12, height: "5%", border: "2px solid rgba(255,255,255,0.45)", borderBottom: "none" }} />
    </div>
  );
}

/* Team total-level chip for the pitch corner — level icon + value + label. */
export function PitchLevelBadge({ value, label }) {
  return (
    <div
      style={{
        position: "absolute", top: 10, left: 10, zIndex: 20, display: "flex", alignItems: "center", gap: 7,
        background: "rgba(255,255,255,0.95)", borderRadius: 10, padding: "5px 11px 5px 8px",
        boxShadow: "0 2px 7px rgba(0,0,0,0.28)",
      }}
      title={label}
    >
      <ResourceIcon cell={RESOURCE_ICON.LEVEL} size={20} />
      <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.05 }}>
        <span style={{ fontSize: 15, fontWeight: 700, color: "#14181c", ...mono }}>{value}</span>
        <span style={{ fontSize: 7.5, fontWeight: 700, letterSpacing: 0.9, color: "#6d7269", textTransform: "uppercase", ...font }}>{label}</span>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------
   PITCH FORMATION — read-only pitch with the saved Prim 11,
   styled after the Manager design (mowing stripes, white
   markings, team-level badge, jersey tokens). `loading`
   renders a skeleton of the same shape.
--------------------------------------------------------- */
export function PitchFormation({ lineup, squad = [], primary = C.turf, secondary = "#FFFFFF", teamRating, loading = false }) {
  const { t } = useI18n();
  const byId = new Map((squad || []).map(p => [p.id, p]));
  const formation = lineup?.formation && FORMATIONS[lineup.formation] ? lineup.formation : "4-4-2";
  const coords = formationCoords(FORMATIONS[formation]);
  const playerIds = lineup?.playerIds || [];

  const rating = teamRating != null
    ? teamRating
    : playerIds.reduce((sum, id) => sum + (byId.get(id)?.level || 0), 0);

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        aspectRatio: "4 / 5",
        borderRadius: 8,
        overflow: "hidden",
        background: "#6aa63c",
        border: "1px solid #4e8a2c",
      }}
    >
      <div style={{ position: "absolute", inset: 0, background: "repeating-linear-gradient(180deg,#6fab40 0 9%,#649f39 9% 18%)" }} />
      <PitchMarkings />

      {!loading && <PitchLevelBadge value={rating} label={t("mt.teamRatingShort")} />}

      {coords.map((c, i) => {
        const p = !loading && byId.get(playerIds[i]);
        return (
          <div
            key={i}
            style={{
              position: "absolute", top: c.top, left: c.left, transform: "translate(-50%,-50%)", zIndex: 10,
              display: "flex", flexDirection: "column", alignItems: "center", gap: 3, width: 84,
            }}
          >
            {loading ? (
              <Skeleton dark w={34} h={38} rounded={5} />
            ) : (
              <Jersey primary={primary} secondary={secondary} size={38} title={p ? `${p.firstName} ${p.lastName}` : c.pos} />
            )}
            {p ? (
              <>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: "#fff", textShadow: "0 1px 2px rgba(0,0,0,0.7)", whiteSpace: "nowrap", ...font }}>
                  {p.lastName || p.firstName}
                </div>
                <PositionBadge pos={c.pos} size="xs" />
              </>
            ) : !loading ? (
              <PositionBadge pos={c.pos} size="xs" />
            ) : (
              <Skeleton dark w={26} h={9} rounded={2} />
            )}
          </div>
        );
      })}
    </div>
  );
}

export function fmtDate(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("ro-RO", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** Time only — "HH:MM", no date. */
export function fmtTime(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" });
}

/**
 * Compact resource formatting for money / influence / tokens:
 *   935 → "935"        1_234 → "1.23k"       5_430 → "5.43k"
 *   2_340_000 → "2.34M"   4_330_000_000 → "4.33B"   …T beyond that.
 * Up to 2 decimals, trailing zeros trimmed. Use fmtExact() for the
 * full grouped number (e.g. in a hover tooltip).
 */
export function fmtCompact(n) {
  const num = Number(n);
  if (!isFinite(num)) return "0";
  const sign = num < 0 ? "-" : "";
  let v = Math.abs(num);
  if (v < 1000) return sign + String(Math.round(v));
  const units = ["k", "M", "B", "T"];
  let i = -1;
  while (v >= 1000 && i < units.length - 1) { v /= 1000; i++; }
  let s = v.toFixed(2).replace(/\.?0+$/, "");
  if (parseFloat(s) >= 1000 && i < units.length - 1) { v /= 1000; i++; s = v.toFixed(2).replace(/\.?0+$/, ""); }
  return sign + s + units[i];
}

/** Full grouped number, e.g. 1234567 → "1.234.567" — for tooltips/exact reads. */
export function fmtExact(n) {
  const num = Number(n);
  if (!isFinite(num)) return "0";
  return Math.round(num).toLocaleString("ro-RO");
}

/** Mirrors backend utils/dailyBonus.js; `eco` = GET /players/economy (admin-editable). */
export function dailyCashForLevel(level, eco) {
  return (eco?.dailyGiftBaseCash ?? 20) + level * (eco?.dailyGiftCashPerLevel ?? 5);
}

/** Flat cash stake per prediction, scaled by level. Kept in sync with flashleague-backend/src/utils/predictions.js. */
/**
 * What the next daily-gift claim pays, login streak included — mirrors
 * dailyGiftState() in flashleague-backend players.controller.js: claiming
 * within 48h keeps the streak, each day adds +15% cash up to day 7, and
 * every 7th day adds 2 bonus tokens.
 */
export function dailyGiftFor(user, level, eco) {
  const last = user?.lastDailyGiftAt ? new Date(user.lastDailyGiftAt).getTime() : 0;
  const alive = !!last && Date.now() - last < 2 * 24 * 60 * 60 * 1000;
  const nextStreak = (alive ? user.giftStreak || 0 : 0) + 1;
  const bonusPct = (Math.min(nextStreak, 7) - 1) * 15;
  return {
    cash: Math.round(dailyCashForLevel(level, eco) * (1 + bonusPct / 100)),
    tokens: 1 + (nextStreak % 7 === 0 ? 2 : 0),
    nextStreak,
    bonusPct,
  };
}

/** A derby: either club names the other as its rival (Team.rivalTeamId). */
export function isDerbyPair(home, away) {
  if (!home || !away) return false;
  return home.rivalTeamId === away.id || away.rivalTeamId === home.id;
}

/** Mirrors backend utils/predictions.js; `eco` = GET /players/economy (admin-editable). */
export function betAmountForLevel(level, eco) {
  return Math.max(1, (eco?.betStakeBase ?? 0) + Math.max(1, level) * (eco?.betStakePerLevel ?? 10));
}

/** Trophy artwork + blurb per League.type, for the trophy showcase and the club-feed trophy banner. */
export const TROPHY_META = {
  LIGA: {
    image: trofeuCampionat,
    label: "Campionat",
    description: "Trofeul campioanei — acordat echipei de pe locul 1 la finalul sezonului regulat.",
  },
  CUPA_INTERNA: {
    image: trofeuCupaInterna,
    label: "Cupă Națională",
    description: "Trofeul competiției eliminatorii naționale a ligii.",
  },
  CUPA_CAMPIONILOR: {
    image: trofeuCupaCampionilor,
    label: "Cupa Campionilor",
    description: "Trofeul competiției continentale rezervate echipelor calificate din fiecare ligă.",
  },
  CUPA_INTERNATIONALA: {
    image: trofeuCupaInternationala,
    label: "Cupa Internațională",
    description: "Trofeul celei de-a doua competiții continentale a sezonului.",
  },
  SUPERCUPA_NATIONALA: {
    image: trofeuSupercupaNationala,
    label: "Supercupa Națională",
    description: "Meci unic între campioana ligii și câștigătoarea Cupei Naționale din sezonul precedent.",
  },
  SUPERCUPA_INTERNATIONALA: {
    image: trofeuSupercupaInternationala,
    label: "Supercupa Internațională",
    description: "Meci unic între câștigătoarele Cupei Campionilor și Cupei Internaționale din sezonul precedent.",
  },
  MVP_LIGA: {
    image: mvpLigaSheet,
    label: "MVP Ligă — Influență",
    description: "Podium al clasamentului de influență al ligii, la final de sezon.",
  },
  GHETA_AUR: {
    image: trofeuGheataAur,
    label: "Gheata de Aur",
    description: "Se acordă marcatorului cu cele mai multe goluri din ligă (din toate competițiile), la final de sezon.",
  },
};

/**
 * Cash / tokens / level use their own standalone artwork
 * (img_background/{cash,token,level}.webp). Energy / MVP / medal still come
 * from the 3x2 sprite sheet (img_background/trofee/resurse.webp), cropped
 * one cell at a time. ResourceIcon takes the same `{ cell }` for both.
 */
const SPRITE_COLS = 3;
const SPRITE_ROWS = 2;
/**
 * Player-level artwork switch. true = the new crowned shield
 * (level_newicon.webp) with the level number written under it (LevelBadge);
 * false = the original level.webp with the number beside it. Both images are
 * kept so this can be flipped back in one place.
 */
export const USE_NEW_LEVEL_ICON = true;
/**
 * How LevelBadge places the number on the new icon: "overlay" writes it on
 * the shield (using level_newicon_blank.webp, the same art with the
 * silhouette removed); "below" keeps the full icon with the number under it.
 */
export const LEVEL_BADGE_STYLE = "overlay";
const LEVEL_ICON_OLD = { img: iconLevel };
const LEVEL_ICON_NEW = { img: iconLevelNew, ratio: 256 / 198 };
const LEVEL_ICON_NEW_BLANK = { img: iconLevelNewBlank, ratio: 256 / 198 };

export const RESOURCE_ICON = {
  CASH: { img: iconCash, wide: true },
  TOKENS: { img: iconToken },
  LEVEL: USE_NEW_LEVEL_ICON ? LEVEL_ICON_NEW : LEVEL_ICON_OLD,
  LEVEL_OLD: LEVEL_ICON_OLD,
  LEVEL_NEW: LEVEL_ICON_NEW,
  // The energy sprite cell carries more transparent padding than the others,
  // so it reads small next to the token coin — `bump` scales the art up
  // inside the same box to visually match.
  ENERGY: { col: 0, row: 1, bump: 1.28 },
  MVP: { col: 1, row: 1 },
  MEDAL: { col: 2, row: 1 },
};
export function ResourceIcon({ cell, size = 16, className = "" }) {
  if (cell?.img) {
    const w = cell.ratio ? Math.round(size * cell.ratio) : cell.wide ? Math.round(size * 1.78) : size;
    return (
      <img
        src={cell.img}
        alt=""
        draggable={false}
        className={className}
        style={{ width: w, height: size, objectFit: "contain", flexShrink: 0, display: "block" }}
      />
    );
  }
  const bump = cell.bump || 1;
  const off = (size * (bump - 1)) / 2;
  return (
    <div className={className} style={{ width: size, height: size, overflow: "hidden", position: "relative", flexShrink: 0 }}>
      <img
        src={resurseSprite}
        alt=""
        style={{
          position: "absolute", maxWidth: "none",
          width: size * SPRITE_COLS * bump, height: size * SPRITE_ROWS * bump,
          left: -cell.col * size * bump - off, top: -cell.row * size * bump - off,
        }}
      />
    </div>
  );
}

/**
 * A player's level on the level icon. `size` is the icon height. With
 * LEVEL_BADGE_STYLE "overlay" the number sits on the shield (white, always
 * readable on the dark plate); with "below" it is written under the icon in
 * `color`. With USE_NEW_LEVEL_ICON off it falls back to the old inline look.
 */
/** Plain football glyph (same drawing as the Loader ball). Accepts lucide-style props. */
// Classic truncated-icosahedron look, seen face-on: a central black pentagon,
// five rim pentagons (clipped by the ball's edge) and the seams between them.
// Geometry is computed once (viewBox 0 0 100 100, ball radius 47).
const BALL_GEO = (() => {
  const P = (r, deg) => [50 + r * Math.cos((deg * Math.PI) / 180), 50 + r * Math.sin((deg * Math.PI) / 180)];
  const poly = (pts) => "M" + pts.map((p) => p.map((v) => v.toFixed(2)).join(",")).join("L") + "Z";
  const centre = [0, 1, 2, 3, 4].map((k) => P(14, -90 + k * 72));
  const outer = [0, 1, 2, 3, 4].map((k) => {
    const a = -54 + k * 72;              // across each edge of the central pentagon
    const [cx, cy] = P(41, a);
    return [0, 1, 2, 3, 4].map((j) => {
      const b = ((a + 180 + j * 72) * Math.PI) / 180; // one vertex points at the centre
      return [cx + 13 * Math.cos(b), cy + 13 * Math.sin(b)];
    });
  });
  const seams = [];
  centre.forEach((v, k) => {
    const mid = P(27, -90 + k * 72);     // seam out from each central vertex…
    seams.push([v, mid]);
    [outer[k], outer[(k + 4) % 5]].forEach((pent) => {   // …then to the two nearest rim pentagons
      const near = pent.reduce((best, p) => (Math.hypot(p[0] - mid[0], p[1] - mid[1]) < Math.hypot(best[0] - mid[0], best[1] - mid[1]) ? p : best));
      seams.push([mid, near]);
    });
  });
  return {
    centre: poly(centre),
    outer: outer.map(poly).join(""),
    seams: seams.map(([a, b]) => `M${a[0].toFixed(2)},${a[1].toFixed(2)}L${b[0].toFixed(2)},${b[1].toFixed(2)}`).join(""),
  };
})();

/** Realistic football glyph. Accepts lucide-style props (`size`). */
export function BallIcon({ size = 18 }) {
  const uid = React.useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" style={{ display: "block" }}>
      <defs>
        <radialGradient id={`bl-${uid}`} cx="36%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#ECEEEA" />
          <stop offset="100%" stopColor="#A9AFA8" />
        </radialGradient>
        <radialGradient id={`bs-${uid}`} cx="36%" cy="30%" r="80%">
          <stop offset="0%" stopColor="#000" stopOpacity="0" />
          <stop offset="70%" stopColor="#000" stopOpacity="0" />
          <stop offset="100%" stopColor="#000" stopOpacity="0.28" />
        </radialGradient>
        <clipPath id={`bc-${uid}`}><circle cx="50" cy="50" r="47" /></clipPath>
      </defs>
      <circle cx="50" cy="50" r="47" fill={`url(#bl-${uid})`} />
      <g clipPath={`url(#bc-${uid})`}>
        <path d={BALL_GEO.seams} stroke="#7C837D" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        <path d={BALL_GEO.outer} fill="#16191C" stroke="#16191C" strokeWidth="2.5" strokeLinejoin="round" />
        <path d={BALL_GEO.centre} fill="#16191C" stroke="#16191C" strokeWidth="2.5" strokeLinejoin="round" />
        <circle cx="50" cy="50" r="47" fill={`url(#bs-${uid})`} />
        <ellipse cx="35" cy="27" rx="13" ry="7" fill="#fff" opacity="0.45" transform="rotate(-30 35 27)" />
      </g>
      <circle cx="50" cy="50" r="47" fill="none" stroke="#2A2F33" strokeWidth="2.5" />
    </svg>
  );
}

/** An icon with a count in a small circle on its bottom-right (goals, MVPs…). */
function CountBadge({ icon, n, size, title, color = C.turf, dimWhenZero = true }) {
  const label = n > 999 ? fmtCompact(n) : String(n);
  const dot = Math.max(15, Math.round(size * 0.68));
  return (
    <span className="relative inline-flex align-middle" title={title} style={{ width: size, height: size, opacity: n || !dimWhenZero ? 1 : 0.45 }}>
      {icon}
      <span
        className="absolute inline-flex items-center justify-center rounded-full font-bold leading-none"
        style={{
          right: -dot * 0.42, bottom: -dot * 0.3, minWidth: dot, height: dot, padding: "0 3px",
          fontSize: label.length > 2 ? dot * 0.5 : dot * 0.62,
          background: n ? color : C.slate, color: "#fff", border: "1.5px solid #fff", ...mono,
        }}
      >
        {label}
      </span>
    </span>
  );
}

/** Goals as a ball with the count in a small circle on its bottom-right; renders nothing at 0. */
export function GoalsBadge({ goals = 0, size = 22, title }) {
  const n = Number(goals) || 0;
  if (!n) return null; // empty cell for players without goals
  return <CountBadge icon={<BallIcon size={size} />} n={n} size={size} title={title} />;
}

/** Match-MVP medal with the count on its bottom-right; renders nothing at 0. */
export function MvpBadge({ count = 0, size = 22, title }) {
  const n = Number(count) || 0;
  if (!n) return null;
  return <CountBadge icon={<ResourceIcon cell={RESOURCE_ICON.MVP} size={size} />} n={n} size={size} title={title} color={C.amberDeep} />;
}

/** MVP medal glyph for column headers. Accepts lucide-style props (`size`). */
export function MvpIcon({ size = 18 }) {
  return <ResourceIcon cell={RESOURCE_ICON.MVP} size={size} />;
}

/** Crowd-influence icon — the smoke-flare ("torță") choreography sticker. */
export function InfluenceIcon({ size = 18 }) {
  return (
    <span className="relative inline-block shrink-0 align-middle" style={{ width: size, height: size }}>
      <StickerSprite sticker="flare" size={size} />
    </span>
  );
}

export function LevelBadge({ level, size = 18, color = C.ink, title, className = "" }) {
  if (!USE_NEW_LEVEL_ICON) {
    return (
      <span className={`inline-flex items-center gap-1 ${className}`} style={{ color, ...mono }} title={title}>
        {level}<ResourceIcon cell={LEVEL_ICON_OLD} size={Math.round(size * 0.75)} />
      </span>
    );
  }
  if (LEVEL_BADGE_STYLE === "overlay") {
    const digits = String(level ?? "").length;
    // The shield's inner plate is ~0.57 x size wide: shrink long numbers to fit.
    const fontSize = Math.max(8, Math.round(size * (digits >= 3 ? 0.4 : 0.5)));
    return (
      <span className={`relative inline-flex shrink-0 ${className}`} title={title ?? `Nivel ${level}`}>
        <ResourceIcon cell={LEVEL_ICON_NEW_BLANK} size={size} />
        <span
          className="absolute left-1/2 font-bold tabular-nums leading-none whitespace-nowrap"
          style={{
            top: "56%", transform: "translate(-50%, -50%)", fontSize, color: "#FFFFFF",
            letterSpacing: digits >= 3 ? "-0.03em" : 0,
            textShadow: "0 1px 1px rgba(0,0,0,0.9)", ...font,
          }}
        >
          {level}
        </span>
      </span>
    );
  }
  return (
    <span className={`inline-flex flex-col items-center leading-none ${className}`} title={title ?? `Nivel ${level}`}>
      <ResourceIcon cell={LEVEL_ICON_NEW} size={size} />
      <span className="font-extrabold tabular-nums" style={{ color, fontSize: Math.max(9, Math.round(size * 0.62)), marginTop: 1, ...mono }}>
        {level}
      </span>
    </span>
  );
}

/**
 * The MVP medal from the resource sprite, shown once on a player profile
 * with a count badge under it (how many times they've been match MVP).
 */
export function MvpMedal({ count, size = 76 }) {
  return (
    <div className="inline-flex flex-col items-center" title={`${count} × MVP`}>
      <ResourceIcon cell={RESOURCE_ICON.MEDAL} size={size} />
      <span
        className="text-[11px] font-bold px-2 py-0.5 rounded-full -mt-2 relative"
        style={{ background: C.ink, color: C.amber, border: `1px solid ${C.amber}`, ...mono }}
      >
        ×{count}
      </span>
    </div>
  );
}

/**
 * Choreography stickers — one 4×2 sprite sheet (img_background/coregrafii.webp).
 * Each entry crops one tile; `value` is the key stored in a choreography
 * cell ({ type: "sticker", value: "flame" }). Kept in sync with STICKER_KEYS
 * in flashleague-backend/src/controllers/matches.controller.js.
 */
const STICKER_SHEET_COLS = 4;
const STICKER_SHEET_ROWS = 2;
export const STICKERS = [
  { key: "cake", col: 0, row: 0, label: "Tort aniversar" },
  { key: "trophy", col: 1, row: 0, label: "Trofeu" },
  { key: "ultras", col: 2, row: 0, label: "Ultras" },
  { key: "ball", col: 3, row: 0, label: "Minge" },
  { key: "flame", col: 0, row: 1, label: "Flacără" },
  { key: "flare", col: 1, row: 1, label: "Torță fumigenă" },
  { key: "scarf", col: 2, row: 1, label: "Fular" },
  { key: "confetti", col: 3, row: 1, label: "Confetti" },
];
export const STICKER_BY_KEY = Object.fromEntries(STICKERS.map(s => [s.key, s]));

/** Renders a single choreography sticker, cropped from the shared sprite sheet to fill its box. */
export function StickerSprite({ sticker, size }) {
  const s = typeof sticker === "string" ? STICKER_BY_KEY[sticker] : sticker;
  if (!s) return null;
  const box = size ? { width: size, height: size } : { width: "100%", height: "100%" };
  return (
    <div style={{ ...box, position: "absolute", inset: 0, overflow: "hidden" }}>
      <img
        src={choreoStickerSheet}
        alt=""
        style={{
          position: "absolute",
          width: `${STICKER_SHEET_COLS * 100}%`,
          height: `${STICKER_SHEET_ROWS * 100}%`,
          left: `${-s.col * 100}%`,
          top: `${-s.row * 100}%`,
          maxWidth: "none",
        }}
      />
    </div>
  );
}

// Fixed home/away identity colors — used everywhere two sides of a match
// face off (versus panels, momentum bars, Match Day Live).
export const HOME_BLUE = "#2E6BC6";
export const AWAY_RED = "#D2453B";

/**
 * Renders a choreography grid (color/letter/number/sticker cells). Shared by
 * the Stadium choreography editor/cards and Match Day Live's tifo reveal.
 * `fluid` fills its container (aspect-ratio locked to 10 cols); otherwise
 * cells are `cellSize`px squares. `cellClassName` lets a caller tag cells
 * (e.g. for a GSAP selector) without changing how they render.
 */
export function GridCells({ grid, cellSize = 20, onCellClick, fluid = false, cellClassName = "" }) {
  if (fluid) {
    const rows = grid.length;
    return (
      <div
        className="grid gap-[2px] w-full"
        style={{ background: C.line, padding: 2, borderRadius: 6, gridTemplateColumns: "repeat(10, 1fr)", aspectRatio: `10 / ${rows}` }}
      >
        {grid.flatMap((row, ri) => row.map((cell, ci) => (
          <div
            key={`${ri}-${ci}`}
            className={`flex items-center justify-center relative overflow-hidden ${cellClassName}`}
            style={{
              background: cell?.type === "color" ? cell.value : "#fff",
              fontWeight: 800, color: C.ink, ...mono,
              fontSize: "min(3.5cqw, 1.1rem)",
              borderRadius: 1,
            }}
          >
            {cell?.type === "sticker"
              ? <StickerSprite sticker={cell.value} />
              : (cell?.type === "letter" || cell?.type === "number") ? cell.value : ""}
          </div>
        )))}
      </div>
    );
  }

  return (
    <div className="inline-flex flex-col gap-[2px]" style={{ background: C.line, padding: 2, borderRadius: 4 }}>
      {grid.map((row, ri) => (
        <div key={ri} className="flex gap-[2px]">
          {row.map((cell, ci) => (
            <div
              key={ci}
              data-cell={`${ri}-${ci}`}
              onClick={onCellClick ? () => onCellClick(ri, ci) : undefined}
              className={`flex items-center justify-center shrink-0 relative overflow-hidden ${cellClassName}`}
              style={{
                width: cellSize, height: cellSize,
                background: cell?.type === "color" ? cell.value : "#fff",
                cursor: onCellClick ? "pointer" : "default",
                fontSize: cellSize * 0.55, fontWeight: 800, lineHeight: 1,
                color: C.ink, ...mono,
                borderRadius: 2,
              }}
            >
              {cell?.type === "sticker"
                ? <StickerSprite sticker={cell.value} />
                : (cell?.type === "letter" || cell?.type === "number") ? cell.value : ""}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * Friendly coach mascot for the onboarding / page tips. `stickere_tutorial.png`
 * is a 2x2 sheet: plan (points at a tactics board), think (?), cheer (fists up),
 * star (thumbs-up). Cells are 3:2, so the box keeps that ratio to avoid squashing.
 */
export const TUTORIAL_STICKERS = {
  plan:  { col: 0, row: 0 },
  think: { col: 1, row: 0 },
  cheer: { col: 0, row: 1 },
  star:  { col: 1, row: 1 },
};
export function TutorialSticker({ name = "plan", width = 128 }) {
  const s = TUTORIAL_STICKERS[name] || TUTORIAL_STICKERS.plan;
  return (
    <div style={{ width, height: Math.round(width * 2 / 3), position: "relative", overflow: "hidden", flexShrink: 0 }}>
      <img
        src={tutorialStickerSheet}
        alt=""
        draggable={false}
        style={{
          position: "absolute", maxWidth: "none",
          width: "200%", height: "200%",
          left: `${-s.col * 100}%`, top: `${-s.row * 100}%`,
          filter: "drop-shadow(0 3px 8px rgba(0,0,0,0.28))",
        }}
      />
    </div>
  );
}

/** Converts an ISO 3166-1 alpha-2 code (e.g. "RO") into its flag emoji via regional indicator symbols. */
export function flagEmoji(iso) {
  if (!iso || iso.length !== 2) return "🏳️";
  return String.fromCodePoint(...[...iso.toUpperCase()].map(c => 0x1f1e6 + c.charCodeAt(0) - 65));
}

export const COUNTRIES = [
  ["RO", "România"], ["GB", "Anglia"], ["ES", "Spania"], ["DE", "Germania"], ["FR", "Franța"],
  ["IT", "Italia"], ["PT", "Portugalia"], ["NL", "Olanda"], ["BE", "Belgia"], ["BR", "Brazilia"],
  ["AR", "Argentina"], ["HR", "Croația"], ["RS", "Serbia"], ["PL", "Polonia"], ["TR", "Turcia"],
  ["UA", "Ucraina"], ["GR", "Grecia"], ["CH", "Elveția"], ["AT", "Austria"], ["DK", "Danemarca"],
  ["SE", "Suedia"], ["NO", "Norvegia"], ["HU", "Ungaria"], ["CZ", "Cehia"], ["SK", "Slovacia"],
  ["BG", "Bulgaria"], ["MD", "Moldova"], ["BA", "Bosnia"], ["SI", "Slovenia"], ["IE", "Irlanda"],
  ["SN", "Senegal"], ["MA", "Maroc"], ["NG", "Nigeria"], ["EG", "Egipt"], ["GH", "Ghana"],
  ["US", "SUA"], ["MX", "Mexic"], ["CO", "Columbia"], ["UY", "Uruguay"], ["CL", "Chile"],
  ["JP", "Japonia"], ["KR", "Coreea de Sud"], ["AU", "Australia"], ["CA", "Canada"],
];

export function fmtDateShort(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("ro-RO", { day: "2-digit", month: "short", year: "numeric" });
}

export const STATUS_LABEL = { DRAFT: "Draft", SCHEDULED: "Programată", ACTIVE: "Activă", FINISHED: "Încheiată" };
export const ROLE_LABEL = { PLAYER: "Jucător", MANAGER: "Manager", ADMIN: "Admin" };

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

/** Per-competition label + colour used to tint match rows. Keyed by League.type. */
export const COMPETITION_META = {
  LIGA: { label: "Campionat", accent: C.red, tint: "#F9E9E7" },
  CUPA_INTERNA: { label: "Cupă Națională", accent: C.amberDeep, tint: "#FCEED2" },
  CUPA_CAMPIONILOR: { label: "Cupa Campionilor", accent: "#3A5A8C", tint: "#E7ECF5" },
  CUPA_INTERNATIONALA: { label: "Cupa Internațională", accent: C.turf, tint: "#E4F1E9" },
  SUPERCUPA_NATIONALA: { label: "Supercupa Națională", accent: "#B4881F", tint: "#FBF0D6" },
  SUPERCUPA_INTERNATIONALA: { label: "Supercupa Internațională", accent: "#6A4CA6", tint: "#EEE9F6" },
};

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
      className={`relative flex items-center gap-2 ${bare ? "px-2.5 md:px-3 py-2" : "px-3 py-1.5 rounded-full"}`}
      style={{ background: bare ? "transparent" : (light ? "#EEF6F1" : "rgba(255,255,255,0.08)") }}
      onMouseEnter={openTip}
      onMouseMove={openTip}
      onMouseLeave={closeTip}
    >
      <ResourceIcon cell={RESOURCE_ICON.ENERGY} size={16} className={charging ? "fl-anim-glow" : ""} />
      <div className="w-14 relative overflow-hidden rounded-full" style={{ height: 6 }}>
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

/**
 * Real SVG flag for a player's nationality via the `flag-icons` package
 * (CSS classes `fi fi-<iso2>`). Replaces regional-indicator emoji, which
 * Windows renders as the bare country code. Country name shows on hover.
 */
export function FlagIcon({ nationality, size = 16 }) {
  if (!nationality) return null;
  const code = nationality.toLowerCase();
  const name = COUNTRIES.find(([c]) => c === nationality)?.[1] || nationality;
  return (
    <span
      className={`fi fi-${code}`}
      title={name}
      style={{ fontSize: size, borderRadius: 2, boxShadow: "inset 0 0 0 1px rgba(11,20,32,0.10)", verticalAlign: "-0.15em", flexShrink: 0 }}
    />
  );
}

/**
 * Flag shown beside a competition name. `flag` is an ISO 3166-1 alpha-2
 * code, "INT" for the continental cups (rendered as a globe), or falsy
 * (renders nothing).
 */
export function LeagueFlag({ flag, size = 16, fallbackGlobe = false }) {
  if (!flag) {
    return fallbackGlobe
      ? <Globe size={size} color={C.slate} strokeWidth={2} style={{ flexShrink: 0 }} aria-label="Global" />
      : null;
  }
  if (flag === "INT") {
    return <Globe size={size} color={C.slate} strokeWidth={2} style={{ flexShrink: 0 }} aria-label="Internațional" />;
  }
  return <FlagIcon nationality={flag} size={size} />;
}

/** Full country name for an ISO2 code (or "INT" → "Internațional"). */
export function countryName(code) {
  if (!code) return null;
  if (code === "INT") return "Internațional";
  return COUNTRIES.find(([c]) => c === code)?.[1] || code;
}

/**
 * Compact "type · scope" caption shown under a trophy in the trophy case,
 * e.g. "MVP · La Liga", "Cupa Națională · Spania", "Cupa Campionilor".
 */
export function trophyScopeLabel(trophy, t) {
  const tr = t || ((k, v) => { let s = k; if (v) s = s.replace(/\{(\w+)\}/g, (_, x) => v[x] ?? `{${x}}`); return s; });
  const country = trophy.countryCode && trophy.countryCode !== "INT" ? countryName(trophy.countryCode) : null;
  switch (trophy.competitionType) {
    case "MVP_LIGA": {
      const league = (trophy.competitionName || "").replace(/^MVP[^—-]*[—-]\s*/, "").trim() || tr("trophy.sc.leagueWord");
      return tr("trophy.sc.mvp", { league });
    }
    case "CUPA_INTERNA": return country ? tr("trophy.sc.natCupCountry", { country }) : tr("trophy.sc.natCup");
    case "CUPA_CAMPIONILOR": return tr("trophy.sc.championsCup");
    case "CUPA_INTERNATIONALA": return tr("trophy.sc.intlCup");
    case "SUPERCUPA_NATIONALA": return country ? tr("trophy.sc.natSupercupCountry", { country }) : tr("trophy.sc.natSupercup");
    case "SUPERCUPA_INTERNATIONALA": return tr("trophy.sc.intlSupercup");
    case "GHETA_AUR": {
      const league = (trophy.competitionName || "").replace(/^[^—-]*[—-]\s*/, "").trim();
      if (league) return tr("trophy.sc.topScorer", { league });
      return country ? tr("trophy.sc.topScorerCountry", { country }) : tr("trophy.GHETA_AUR.label");
    }
    case "LIGA": return tr("trophy.sc.champion", { name: trophy.competitionName });
    default: return trophy.competitionName || tr("trophy.sc.default");
  }
}

/** The placement a trophy represents (e.g. "Place 2", "Champions", "Winners"). */
export function trophyPlaceLabel(trophy, t) {
  const tr = t || ((k, v) => { let s = k; if (v) s = s.replace(/\{(\w+)\}/g, (_, x) => v[x] ?? `{${x}}`); return s; });
  if (trophy.competitionType === "MVP_LIGA") return trophy.tier ? tr("trophy.pl.place", { n: trophy.tier }) : null;
  if (trophy.competitionType === "GHETA_AUR") return null;
  if (trophy.competitionType === "LIGA") return tr("trophy.pl.championF");
  return tr("trophy.pl.winnerF");
}

/** Navbar pill for a flag emoji + hover tooltip — same visual family as StatPill, minus the lucide icon prop. */
export function FlagPill({ nationality, tone = "light" }) {
  const [hover, setHover] = useState(false);
  const light = tone === "light";
  const name = COUNTRIES.find(([code]) => code === nationality)?.[1] || nationality;
  return (
    <div
      className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-full"
      style={{ background: light ? "#EEF6F1" : "rgba(255,255,255,0.08)" }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <span className={`fi fi-${(nationality || "").toLowerCase()}`} style={{ fontSize: 15, borderRadius: 2 }} />
      {hover && (
        <div
          className="absolute left-1/2 top-full mt-2 -translate-x-1/2 px-2.5 py-1 rounded-md text-xs whitespace-nowrap z-20"
          style={{ background: C.ink, color: C.chalk, ...font, transform: "translateX(-50%)" }}
        >
          {name}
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

/* ---------------------------------------------------------
   COUNTDOWN — shared "time left until target" ticker.
--------------------------------------------------------- */
export function useCountdown(target, { tickMs = 1000 } = {}) {
  const { t } = useI18n();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!target) return;
    const iv = setInterval(() => setNow(Date.now()), tickMs);
    return () => clearInterval(iv);
  }, [target, tickMs]);
  if (!target) return { ms: 0, d: 0, h: 0, m: 0, s: 0, done: true, label: "" };
  const ms = Math.max(0, new Date(target).getTime() - now);
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const label = d > 0
    ? `${d}${t("cd.d")} ${h}${t("cd.h")}`
    : h > 0
      ? `${h}${t("cd.h")} ${String(m).padStart(2, "0")}${t("cd.m")}`
      : `${m}:${String(s).padStart(2, "0")}`;
  return { ms, d, h, m, s, done: ms <= 0, label };
}

/* ---------------------------------------------------------
   EVENT METADATA — label / blurb / icon / colours per event
   type, shared by the admin panel, the banner and the
   player Evenimente page.
--------------------------------------------------------- */
export const EVENT_META = {
  DOUBLE_TRAINING_XP:        { label: "XP dublu la antrenament",     icon: Dumbbell,  accent: "#1F6F4A", tint: "#E4F1E9", cover: evErling, link: "training",    linkLabel: "Mergi la antrenament" },
  DOUBLE_MATCH_XP:           { label: "XP dublu din meciuri",        icon: Zap,       accent: "#1F6F4A", tint: "#E4F1E9", cover: evMessi,  link: "match",       linkLabel: "Vezi meciurile" },
  DOUBLE_MATCH_REWARDS:      { label: "Recompense duble per meci",   icon: Gift,      accent: "#B4791C", tint: "#FCEED2", cover: evBall,   link: "match",       linkLabel: "Vezi meciurile" },
  DOUBLE_GOAL_ASSIST_REWARDS:{ label: "Recompense duble gol/assist", icon: Trophy,    accent: "#B4791C", tint: "#FCEED2", cover: evErling, link: "match",       linkLabel: "Vezi meciurile" },
  DOUBLE_CHOREO_INFLUENCE:   { label: "Influență dublă în meci",     icon: Megaphone, accent: "#2E6BC6", tint: "#E3ECF9", cover: evWall,   link: "match",       linkLabel: "Vezi meciurile" },
  FAST_ENERGY_REGEN:         { label: "Regenerare energie rapidă",   icon: Zap,       accent: "#1F6F4A", tint: "#E4F1E9", cover: evBall,   link: "training",    linkLabel: "Mergi la antrenament" },
  REWARD_WHEEL:              { label: "Roata recompenselor",         icon: Sparkles,  accent: "#B4791C", tint: "#FCEED2", cover: evWall,   link: "events",      linkLabel: "Învârte roata" },
  POSITION_CHANGE:           { label: "Schimbă poziția jucătorului", icon: MapPin,    accent: "#2E6BC6", tint: "#E3ECF9", cover: evPitch,  link: "events",      linkLabel: "Schimbă poziția" },
  DERBY_WEEK:                { label: "Săptămâna derby-urilor",      icon: Flame,     accent: "#C4483C", tint: "#F6E1DF", cover: evWall,   link: "match",       linkLabel: "Vezi meciurile" },
  SUPERBET:                  { label: "Superpariu ×10",              icon: Target,    accent: "#C4483C", tint: "#F6E1DF", cover: evMessi,  link: "predictions", linkLabel: "Mergi la predicții" },
};
export function eventMeta(type) {
  return EVENT_META[type] || { label: type, icon: Sparkles, accent: C.amberDeep, tint: "#F1F3F0", cover: evPitch, link: "events", linkLabel: "Vezi evenimentele" };
}
/** Translated event label — pass the `t` from useI18n(). Falls back to the raw type. */
export function eventLabel(type, t) {
  return EVENT_META[type] ? t(`event.${type}`) : (type || "");
}
/** Translated CTA label for the page an event links to — pass the `t` from useI18n(). */
export function eventLinkLabel(type, t) {
  return EVENT_META[type] ? t(`event.link.${type}`) : t("event.link.fallback");
}
/** Fallback page cover for the Evenimente screen itself. */
export const EVENTS_PAGE_COVER = evWall;
