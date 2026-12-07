import React, { useLayoutEffect, useRef, useState } from "react";
import {
  TROPHY_META, MvpLigaTrophy, MvpMedal, LeagueFlag, fmtDateShort,
  trophyScopeLabel, trophyPlaceLabel, Badge, normalizeTeam,
} from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import SeasonPassBadge, { SEASON_PASS_RATIO } from "../seasonPass/SeasonPassBadge.jsx";
import { Share2 } from "lucide-react";
import { ShareDialog } from "../share/ShareButton.jsx";

/*
 * TROPHY CABINET — a real display case instead of a grid of cards.
 *
 *   walnut cornice  (count per trophy type)
 *   ┌───────────── velvet back, one LED strip + spotlight per slot ─────────────┐
 *   │      🏆            🏆            🏆        ← trophy, contact shadow,       │
 *   │ ════════════ glass shelf (light pool + reflection) ═════════════════════ │
 *   │   [brass plate] [brass plate] [brass plate]                               │
 *   └──────────────────────────── glass front with glare ───────────────────────┘
 *   walnut plinth
 *
 * Trophies are ordered by prestige and sized by it, so a Champions Cup towers
 * over a national Supercup. Shelves re-flow to the container width.
 */

const FLAGGED = new Set(["LIGA", "CUPA_INTERNA", "MVP_LIGA", "SUPERCUPA_NATIONALA", "GHETA_AUR"]);

/** Display order (left → right, top shelf first) and relative height. */
const PRESTIGE = {
  CUPA_CAMPIONILOR: { rank: 0, scale: 1 },
  CUPA_INTERNATIONALA: { rank: 1, scale: 0.94 },
  LIGA: { rank: 2, scale: 0.92 },
  CUPA_INTERNA: { rank: 3, scale: 0.84 },
  SUPERCUPA_INTERNATIONALA: { rank: 4, scale: 0.82 },
  SUPERCUPA_NATIONALA: { rank: 5, scale: 0.76 },
  MVP_LIGA: { rank: 6, scale: 0.86 },
  GHETA_AUR: { rank: 7, scale: 0.6 },
};
const prestige = type => PRESTIGE[type] || PRESTIGE.LIGA;

/** Personal awards whose plate also shows the club the player won it with. */
const WITH_CLUB = new Set(["GHETA_AUR"]);

export function TrophyArt({ type, tier, h }) {
  if (type === "MVP_LIGA") return <MvpLigaTrophy tier={tier || 1} width={Math.round(h / 2)} />;
  const meta = TROPHY_META[type] || TROPHY_META.LIGA;
  return <img src={meta.image} alt="" draggable={false} style={{ height: h, width: "auto", maxWidth: "100%", objectFit: "contain" }} />;
}

/** Map a trophy record (club or personal) to a cabinet piece. */
export function trophyPiece(tr, t) {
  const place = trophyPlaceLabel(tr, t);
  const p = prestige(tr.competitionType);
  const club = WITH_CLUB.has(tr.competitionType) && tr.team ? normalizeTeam(tr.team) : null;
  return {
    key: tr.id,
    type: tr.competitionType,
    rank: p.rank,
    season: tr.seasonNumber,
    scale: p.scale,
    art: h => <TrophyArt type={tr.competitionType} tier={tr.tier} h={h} />,
    label: trophyScopeLabel(tr, t),
    sub: tr.seasonNumber != null ? `S${tr.seasonNumber}` : null,
    flag: tr.countryCode && FLAGGED.has(tr.competitionType) ? tr.countryCode : null,
    club,
    share: tr.id ? { type: "trophy", id: tr.id, text: t("share.text.trophy", { name: trophyScopeLabel(tr, t) }) } : null,
    title: `${trophyScopeLabel(tr, t)}${club ? ` (${club.name})` : ""} — ${t("pp.trophyHover", { n: tr.seasonNumber, date: fmtDateShort(tr.awardedAt) })}${place ? ` · ${place}` : ""}`,
  };
}

/** A completed Season Pass as a cabinet piece: the trophy with the season number in its centre. */
export function seasonPassPiece(sp, t) {
  return {
    key: `season-pass-${sp.seasonNumber}`,
    type: "SEASON_PASS",
    rank: 98,
    season: sp.seasonNumber,
    scale: 0.8,
    art: h => <SeasonPassBadge season={sp.seasonNumber} width={Math.round(h / SEASON_PASS_RATIO)} />,
    label: t("pp.seasonPass"),
    sub: `S${sp.seasonNumber}`,
    title: t("pp.seasonPassHover", { n: sp.seasonNumber, date: fmtDateShort(sp.completedAt) }),
  };
}

/** The "MVP of the match ×N" medal as a cabinet piece. */
export function mvpMedalPiece(count, t) {
  return {
    key: "mvp-medal",
    type: "MVP_MEDAL",
    rank: 99,
    scale: 0.62,
    art: h => <MvpMedal count={count} size={h} />,
    label: t("pp.mvpOfMatch"),
    sub: `×${count}`,
    title: t("pp.mvpHover", { n: count, w: count === 1 ? t("pp.matchWordOne") : t("pp.matchWordMany") }),
  };
}

export const sortPieces = pieces =>
  [...pieces].sort((a, b) => a.rank - b.rank || (b.season ?? 0) - (a.season ?? 0));

const chunk = (arr, n) => {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
};

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setW(el.clientWidth);
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function Slot({ piece, h, width, index }) {
  const { t } = useI18n();
  const [sharing, setSharing] = useState(false);
  const artH = Math.round(h * piece.scale);
  const share = piece.share;
  const open = () => setSharing(true);
  return (
    <div
      className={`tc-slot${share ? " tc-shareable" : ""}`}
      style={{ width }}
      title={share ? `${piece.title} — ${t("share.tapToShare")}` : piece.title}
      {...(share ? {
        role: "button",
        tabIndex: 0,
        onClick: open,
        onKeyDown: e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } },
      } : {})}
    >
      <div className="tc-spot" style={{ animationDelay: `${index * 90}ms` }} />
      {share && <span className="tc-share" aria-hidden="true"><Share2 size={13} /></span>}
      <div className="tc-piece" style={{ animationDelay: `${120 + index * 90}ms` }}>
        <div className="tc-art fl-trophy">{piece.art(artH)}</div>
        <div className="tc-reflect" aria-hidden="true"><div className="tc-reflect-inner">{piece.art(artH)}</div></div>
      </div>
      {/* React events bubble out of the modal's portal: keep them from re-opening it via the slot. */}
      {sharing && (
        <span onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
          <ShareDialog type={share.type} id={share.id} text={share.text} onClose={() => setSharing(false)} />
        </span>
      )}
    </div>
  );
}

function Plate({ piece, width }) {
  return (
    <div className="tc-plate-cell" style={{ width }}>
      <div className="tc-plate" title={piece.title}>
        <span className="tc-plate-label">{piece.label}</span>
        {(piece.flag || piece.sub || piece.club) && (
          <span className="tc-plate-sub">
            {piece.club && <Badge team={piece.club} size={14} />}
            {piece.flag && <LeagueFlag flag={piece.flag} size={10} />}
            {piece.sub}
          </span>
        )}
      </div>
    </div>
  );
}

/** Count of each trophy type, shown on the cornice. */
function Cornice({ pieces }) {
  const counts = new Map();
  for (const p of pieces) {
    if (!TROPHY_META[p.type] || p.type === "MVP_LIGA") continue;
    counts.set(p.type, (counts.get(p.type) || 0) + 1);
  }
  return (
    <div className="tc-cornice">
      <div className="tc-cornice-tally">
        {[...counts.entries()].map(([type, n]) => (
          <span key={type} className="tc-tally">
            <img src={TROPHY_META[type].image} alt="" draggable={false} />
            <b>×{n}</b>
          </span>
        ))}
      </div>
      {pieces.length > 0 && <span className="tc-total">{pieces.length}</span>}
    </div>
  );
}

/**
 * Generic cabinet. `pieces` come from trophyPiece / mvpMedalPiece (or any
 * { key, art(h), scale, label, sub, title }). `compact` = smaller trophies,
 * no cornice tally (used for a player's personal distinctions).
 */
export default function TrophyCabinet({ pieces, emptyText, compact = false, sort = true }) {
  const [ref, w] = useWidth();
  const width = w || 640;
  const narrow = width < 480;
  const slotMin = narrow ? 100 : compact ? 116 : 136;
  const perRow = Math.max(2, Math.min(compact ? 8 : 6, Math.floor(width / slotMin)));
  const h = narrow ? 84 : compact ? 92 : 136;
  const ordered = sort ? sortPieces(pieces) : pieces;
  const rows = ordered.length ? chunk(ordered, perRow) : [[]];
  const slotW = `${100 / perRow}%`;

  return (
    <div className={`tc-cabinet${compact ? " tc-compact" : ""}`}>
      {!compact && <Cornice pieces={ordered} />}
      <div className="tc-frame">
        <div className="tc-interior" ref={ref}>
          {rows.map((row, r) => (
            <div className="tc-row" key={r}>
              <div className="tc-led" />
              <div className="tc-slots" style={{ height: h + 22 }}>
                {row.length === 0 && <div className="tc-empty">{emptyText}</div>}
                {row.map((p, i) => <Slot key={p.key} piece={p} h={h} width={slotW} index={r * perRow + i} />)}
              </div>
              <div className="tc-shelf"><div className="tc-shelf-top" /><div className="tc-shelf-edge" /></div>
              <div className="tc-plates">
                {row.map(p => <Plate key={p.key} piece={p} width={slotW} />)}
              </div>
            </div>
          ))}
          <div className="tc-glass" aria-hidden="true" />
        </div>
      </div>
      <div className="tc-plinth" />
    </div>
  );
}
