import React from "react";
import trofeuCampionat from "../img_background/trofee/trofeu_campionat.webp";
import trofeuCupaInterna from "../img_background/trofee/trofeu_cupainterna.webp";
import trofeuCupaCampionilor from "../img_background/trofee/trofeu_cupacampionilor.webp";
import trofeuCupaInternationala from "../img_background/trofee/trofeu_cupainternationala.webp";
import trofeuSupercupaNationala from "../img_background/trofee/supercupa_nationala.webp";
import trofeuSupercupaInternationala from "../img_background/trofee/supercupa_inter.webp";
import trofeuGheataAur from "../img_background/trofee/golden_boot.webp";
import resurseSprite from "../img_background/trofee/resurse.webp";
import choreoStickerSheet from "../img_background/coregrafii.webp";
import tutorialStickerSheet from "../img_background/stickere_tutorial.webp";
import mvpLigaSheet from "../img_background/mvp_liga.webp";
import iconCash from "../img_background/cash.webp";
import iconToken from "../img_background/token.webp";
import iconLevel from "../img_background/level.webp";
import iconLevelNew from "../img_background/level_newicon.webp";
import iconLevelNewBlank from "../img_background/level_newicon_blank.webp";
import { C, font, mono } from "./theme.js";
import { fmtCompact } from "./format.js";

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
