import { useI18n } from "../i18n.jsx";
import { C, font } from "./theme.js";
import { initials } from "./format.js";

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

/** A derby: either club names the other as its rival (Team.rivalTeamId). */
export function isDerbyPair(home, away) {
  if (!home || !away) return false;
  return home.rivalTeamId === away.id || away.rivalTeamId === home.id;
}

export const STATUS_LABEL = { DRAFT: "Draft", SCHEDULED: "Programată", ACTIVE: "Activă", FINISHED: "Încheiată" };

export const ROLE_LABEL = { PLAYER: "Jucător", MANAGER: "Manager", ADMIN: "Admin" };

/** Per-competition label + colour used to tint match rows. Keyed by League.type. */
export const COMPETITION_META = {
  LIGA: { label: "Campionat", accent: C.red, tint: "#F9E9E7" },
  CUPA_INTERNA: { label: "Cupă Națională", accent: C.amberDeep, tint: "#FCEED2" },
  CUPA_CAMPIONILOR: { label: "Cupa Campionilor", accent: "#3A5A8C", tint: "#E7ECF5" },
  CUPA_INTERNATIONALA: { label: "Cupa Internațională", accent: C.turf, tint: "#E4F1E9" },
  SUPERCUPA_NATIONALA: { label: "Supercupa Națională", accent: "#B4881F", tint: "#FBF0D6" },
  SUPERCUPA_INTERNATIONALA: { label: "Supercupa Internațională", accent: "#6A4CA6", tint: "#EEE9F6" },
};
