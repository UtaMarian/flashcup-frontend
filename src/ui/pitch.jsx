import React from "react";
import { useI18n } from "../i18n.jsx";
import { C, font, mono } from "./theme.js";
import { PositionBadge, FORMATIONS } from "./football.jsx";
import { RESOURCE_ICON, ResourceIcon, StickerSprite } from "./icons.jsx";
import { Skeleton } from "./primitives.jsx";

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
