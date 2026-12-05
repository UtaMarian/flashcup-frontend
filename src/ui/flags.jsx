import { useState } from "react";
import { Globe } from "lucide-react";
import { C, font } from "./theme.js";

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
