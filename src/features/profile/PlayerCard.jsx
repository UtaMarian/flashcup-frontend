import React, { useEffect, useMemo, useState } from "react";
import { api } from "../../lib/api";
import { C, font, mono, Card, Badge, FlagIcon, PositionBadge, PrimaryButton, ErrorNote, SuccessNote, normalizeTeam } from "../../ui.jsx";
import { ratingColor } from "../../lib/matchRatings";
import { TRAIT_META } from "../training/TraitsPanel.jsx";
import { useI18n } from "../../i18n.jsx";

/* ---------------------------------------------------------
   PLAYER CARD — vertical collectible card. No photo: the
   identity is the back of the club shirt (club colours,
   name, number). Frame by level: Bronze / Silver / Gold /
   Legend. Bottom: last-5 match ratings + season average.
   Data: GET /players/:id/profile → card, or /players/me/card.
--------------------------------------------------------- */

/* Frame by level (backend: playerCardService FRAME_TIERS):
   Bronze 1 · Silver 25 · Gold 50 · Platinum 75 · Ruby 100 · Sapphire 115 ·
   Diamond 125 · Elite 140 · Legend 150.
   `border` = the 3px rim (defaults to bg); `fx` = extra layers (playerCard.css):
   shine = slow light sweep, sparkle = glints, aura = animated gold rim. */
const FRAMES = {
  BRONZE: { bg: "linear-gradient(160deg,#E7B98A 0%,#B9773F 55%,#8A5328 100%)", ink: "#2B1708", sub: "rgba(43,23,8,0.68)", plate: "rgba(255,255,255,0.32)" },
  SILVER: { bg: "linear-gradient(160deg,#F4F6F8 0%,#BFC6CD 55%,#8E979F 100%)", ink: "#1D2329", sub: "rgba(29,35,41,0.65)", plate: "rgba(255,255,255,0.45)" },
  GOLD: { bg: "linear-gradient(160deg,#FFE9A8 0%,#E2B33F 55%,#B07F14 100%)", ink: "#2A1E02", sub: "rgba(42,30,2,0.66)", plate: "rgba(255,255,255,0.38)" },
  PLATINUM: {
    // Banded, cooler metal with a dark steel rim, so it never reads as Silver.
    bg: "linear-gradient(160deg,#F4FAFF 0%,#C9DCE8 22%,#93AFC2 40%,#E9F2F8 52%,#8EA8BB 70%,#5E788B 100%)",
    border: "linear-gradient(160deg,#E9F3FA,#3E5566 35%,#B9CCD9 60%,#2C3E4C)",
    ink: "#13212D", sub: "rgba(19,33,45,0.62)", plate: "rgba(255,255,255,0.55)", fx: ["shine"],
  },
  RUBY: {
    bg: "linear-gradient(160deg,#FF7A8F 0%,#D3173A 40%,#8E0B25 75%,#4F0614 100%)",
    border: "linear-gradient(160deg,#FFC2CC,#B3122F 45%,#FF8FA2 80%,#5C0717)",
    ink: "#FFF4F6", sub: "rgba(255,236,240,0.75)", plate: "rgba(255,255,255,0.18)", fx: ["shine"],
  },
  SAPPHIRE: {
    bg: "linear-gradient(160deg,#7FC0FF 0%,#2269E0 40%,#123E99 75%,#081E52 100%)",
    border: "linear-gradient(160deg,#CFE6FF,#1A55C2 45%,#8CC4FF 80%,#0A2460)",
    ink: "#F2F8FF", sub: "rgba(226,239,255,0.75)", plate: "rgba(255,255,255,0.18)", fx: ["shine"],
  },
  DIAMOND: {
    bg: "linear-gradient(160deg,#FFFFFF 0%,#E3F6FF 25%,#BDE6F7 50%,#E7DCFF 72%,#A9D3EE 100%)",
    border: "conic-gradient(from 200deg,#FFFFFF,#9EE7FF,#E0C9FF,#FFFFFF,#8FD3F2,#F5E1FF,#FFFFFF)",
    ink: "#0C2433", sub: "rgba(12,36,51,0.62)", plate: "rgba(255,255,255,0.6)", fx: ["shine", "sparkle"],
  },
  ELITE: {
    bg: "linear-gradient(160deg,#7B4CC8 0%,#4A2290 40%,#2A1060 75%,#140632 100%)",
    border: "linear-gradient(160deg,#E2CCFF,#5B2BA8 45%,#C49BFF 80%,#1E0845)",
    ink: "#F6EEFF", sub: "rgba(236,224,255,0.75)", plate: "rgba(255,255,255,0.16)", fx: ["shine", "sparkle"],
  },
  LEGEND: {
    bg: "linear-gradient(160deg,#2B3440 0%,#14181C 60%,#0B0E11 100%)",
    border: "conic-gradient(from var(--pc-angle,0deg),#7A5A12,#F5D27A,#FFF3C4,#C9971F,#7A5A12,#F5D27A,#7A5A12)",
    ink: "#F5D27A", sub: "rgba(245,247,242,0.68)", plate: "rgba(245,210,122,0.14)", fx: ["shine", "aura"],
  },
};
export const CARD_FRAMES = Object.keys(FRAMES);

/** Big back-of-shirt with name + number; text keeps a dark outline so it reads on any stripe colour. */
export function ShirtBack({ primary = C.turf, secondary = "#FFFFFF", name, number, width = 150 }) {
  const rid = React.useId().replace(/[:]/g, "");
  const shape = "M12 3 L20 3 L28 7 L25 14 L22 12 L22 31 L10 31 L10 12 L7 14 L4 7 Z";
  const label = (name || "").slice(0, 12);
  // The shirt's back is ~45 units wide (x 37.5 → 82.5 in this viewBox).
  // Keep name and number inside it: shrink the font, and squeeze long text
  // with textLength (Arial Narrow bold ≈ 0.55 em per glyph).
  const BACK_W = 40;
  const nameSize = label.length > 9 ? 10 : 12;
  const nameFit = label.length * nameSize * 0.58 > BACK_W ? { textLength: BACK_W, lengthAdjust: "spacingAndGlyphs" } : {};
  const numText = number == null ? "–" : String(number);
  const numSize = numText.length >= 2 ? 34 : 42;
  const numFit = numText.length >= 2 ? { textLength: 38, lengthAdjust: "spacingAndGlyphs" } : {};
  return (
    <svg width={width} height={width * (34 / 32)} viewBox="0 0 120 128" role="img"
      aria-label={`${label} ${number ?? ""}`.trim()} style={{ display: "block", filter: "drop-shadow(0 4px 8px rgba(0,0,0,0.35))" }}>
      <defs>
        <pattern id={`sb-${rid}`} patternUnits="userSpaceOnUse" width="45" height="128">
          <rect width="45" height="128" fill={primary} />
          <rect width="22.5" height="128" fill={secondary} />
        </pattern>
        <clipPath id={`sc-${rid}`}><path d={shape} transform="scale(3.75)" /></clipPath>
      </defs>
      <g transform="scale(3.75)">
        <path d="M12 3 L7 5 L2 11 L7 16 L11 12 L12 6 Z" fill={secondary} stroke="rgba(0,0,0,0.28)" strokeWidth="0.5" />
        <path d="M20 3 L25 5 L30 11 L25 16 L21 12 L20 6 Z" fill={secondary} stroke="rgba(0,0,0,0.28)" strokeWidth="0.5" />
      </g>
      <g clipPath={`url(#sc-${rid})`}><rect width="120" height="128" fill={`url(#sb-${rid})`} /></g>
      <g transform="scale(3.75)">
        <path d={shape} fill="none" stroke="rgba(0,0,0,0.3)" strokeWidth="0.5" strokeLinejoin="round" />
        {/* back collar — a plain band, no V-neck from behind */}
        <path d="M12.5 3 Q16 4.6 19.5 3" fill="none" stroke={secondary} strokeWidth="1.4" />
      </g>
      {label && (
        <text x="60" y="50" textAnchor="middle" fontSize={nameSize} fontWeight="800" letterSpacing="0.5" {...nameFit}
          fill="#FFFFFF" stroke="#14181C" strokeWidth="2.2" paintOrder="stroke" style={{ fontFamily: "'Arial Narrow', Arial, sans-serif" }}>
          {label}
        </text>
      )}
      <text x="60" y="96" textAnchor="middle" fontSize={numSize} fontWeight="800" {...numFit}
        fill="#FFFFFF" stroke="#14181C" strokeWidth="2.5" paintOrder="stroke" style={{ fontFamily: "'Arial Narrow', Arial, sans-serif" }}>
        {numText}
      </text>
    </svg>
  );
}

/** Universal card abbreviations, laid out like a classic football card:
 *  left column PAC/SHO/PAS, right column DRI/DEF/PHY. */
const CARD_ATTRS = [
  { abbr: "PAC", key: "viteza", field: "attrSpeed" },
  { abbr: "SHO", key: "atac", field: "attrAttack" },
  { abbr: "PAS", key: "pase", field: "attrPassing" },
  { abbr: "DRI", key: "tehnica", field: "attrTechnique" },
  { abbr: "DEF", key: "aparare", field: "attrDefense" },
  { abbr: "PHY", key: "fizic", field: "attrPhysical" },
];

/** One column on the right of the shirt: "812 PAC" × 6. */
function CardAttributes({ attributes, f }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col justify-center gap-1 pl-2" style={{ borderLeft: `1px solid ${f.sub}` }}>
      {CARD_ATTRS.map(a => (
        <div key={a.abbr} className="flex items-baseline gap-1 leading-none" title={t(`attr.${a.key}`)}>
          <span className="w-9 text-right text-sm font-extrabold tabular-nums" style={{ color: f.ink, ...mono }}>{attributes[a.field] ?? 0}</span>
          <span className="text-[10px] font-bold tracking-wide" style={{ color: f.sub, ...font }}>{a.abbr}</span>
        </div>
      ))}
    </div>
  );
}

function RatingChip({ value, title }) {
  if (value == null) {
    return <span className="w-9 h-6 rounded-sm flex items-center justify-center text-[11px]" style={{ background: "rgba(0,0,0,0.12)", color: "rgba(255,255,255,0.7)", ...mono }}>–</span>;
  }
  return (
    <span title={title} className="w-9 h-6 rounded-sm flex items-center justify-center text-[11px] font-bold tabular-nums"
      style={{ background: ratingColor(value), color: "#fff", ...mono }}>{value.toFixed(1)}</span>
  );
}

/** `attributes` (optional): an object with the attr* fields — shown as PAC/SHO/… on the card. */
export function PlayerCardView({ card, width = 260, attributes }) {
  const { t } = useI18n();
  if (!card) return null;
  const f = FRAMES[card.frame] || FRAMES.BRONZE;
  const team = card.team ? normalizeTeam(card.team) : null;
  const form = [...Array(Math.max(0, 5 - card.form.length)).fill(null), ...card.form];
  const trait = card.topTrait && TRAIT_META[card.topTrait];
  const TraitIcon = trait?.icon;

  return (
    <div className={`pc-card rounded-2xl p-[3px] shrink-0${f.fx?.includes("aura") ? " pc-aura" : ""}`}
      style={{ width, background: f.border || f.bg, boxShadow: "0 10px 30px rgba(11,20,32,0.25)" }}>
      <div className="rounded-[14px] px-4 pt-3 pb-4 flex flex-col items-center relative overflow-hidden isolate"
        style={{ background: f.bg, border: "1px solid rgba(255,255,255,0.35)" }}>
        {f.fx?.includes("shine") && <div className="pc-shine" aria-hidden="true" />}
        {f.fx?.includes("sparkle") && <div className="pc-sparkle" aria-hidden="true" />}
        {/* Top band — left: level, position, flag, club · centre: shirt · right: attributes */}
        <div className="w-full flex items-center justify-between gap-1">
          <div className="flex flex-col items-center leading-none shrink-0 w-11">
            <span className="text-3xl font-extrabold" style={{ color: f.ink, ...mono }}>{card.level}</span>
            <span className="text-[9px] font-bold uppercase tracking-widest mt-0.5" style={{ color: f.sub, ...font }}>{t("card.levelLabel")}</span>
            <div className="mt-1.5"><PositionBadge pos={card.position} size="xs" /></div>
            <div className="mt-2"><FlagIcon nationality={card.nationality} size={20} /></div>
            {team && <div className="mt-1.5"><Badge team={team} size={26} /></div>}
          </div>
          <div className="flex-1 flex justify-center min-w-0">
            <ShirtBack primary={team?.color || C.slate} secondary={team?.color2 || "#FFFFFF"} name={card.shirtName} number={card.shirtNumber}
              width={attributes ? width * 0.4 : width * 0.5} />
          </div>
          {attributes ? <CardAttributes attributes={attributes} f={f} /> : <div className="w-11 shrink-0" />}
        </div>

        <div className="text-center mt-2">
          <div className="text-base font-extrabold uppercase leading-tight" style={{ color: f.ink, ...font }}>{card.firstName} {card.lastName}</div>
          <div className="mt-1 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm text-[10px] font-bold uppercase tracking-widest" style={{ background: f.plate, color: f.ink, ...font }}>
            {t(`card.frame.${card.frame}`)}
          </div>
        </div>

        <div className="w-full mt-3 rounded-lg px-2.5 py-2" style={{ background: "rgba(20,24,28,0.82)" }}>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: "rgba(245,247,242,0.6)", ...font }}>{t("card.form")}</span>
            <span className="text-[10px]" style={{ color: "rgba(245,247,242,0.45)", ...font }}>{t("card.formHint")}</span>
          </div>
          <div className="flex justify-between gap-1">
            {form.map((r, i) => <RatingChip key={r?.matchId || `e${i}`} value={r?.rating ?? null}
              title={r ? t("card.formTip", { g: r.goals, a: r.assists }) : undefined} />)}
          </div>
          <div className="grid grid-cols-3 mt-2 pt-2 text-center" style={{ borderTop: "1px solid rgba(255,255,255,0.12)" }}>
            {[
              [t("card.seasonAvg"), card.season.avg != null ? card.season.avg.toFixed(1) : "–"],
              [t("card.apps"), card.season.apps],
              [t("card.best"), card.season.best != null ? card.season.best.toFixed(1) : "–"],
            ].map(([label, v]) => (
              <div key={label}>
                <div className="text-sm font-bold" style={{ color: C.chalk, ...mono }}>{v}</div>
                <div className="text-[9px] uppercase tracking-wide" style={{ color: "rgba(245,247,242,0.55)", ...font }}>{label}</div>
              </div>
            ))}
          </div>
        </div>

        {trait && (
          <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-bold" style={{ color: f.ink, ...font }}>
            <TraitIcon size={13} color={trait.color} /> {t(`trait.${card.topTrait}.name`) === `trait.${card.topTrait}.name` ? card.topTrait : t(`trait.${card.topTrait}.name`)}
          </div>
        )}
      </div>
    </div>
  );
}

/** "Cardul meu" — edit shirt number + name with a live preview (Profile page). */
export function MyCardEditor({ onSaved }) {
  const { t } = useI18n();
  const [card, setCard] = useState(null);
  const [taken, setTaken] = useState([]);
  const [num, setNum] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({});
  const [suggestions, setSuggestions] = useState([]);

  const apply = ({ card, takenNumbers }) => {
    setCard(card);
    setTaken(takenNumbers || []);
    setNum(card.shirtNumber ?? "");
    setName(card.customShirtName ? card.shirtName : "");
  };
  useEffect(() => { api.getMyCard().then(apply).catch(e => setMsg({ type: "err", text: e.message })); }, []);

  const n = Number(num);
  const numValid = num === "" || (Number.isInteger(n) && n >= 1 && n <= 99);
  const numTaken = num !== "" && taken.includes(n);
  const preview = useMemo(() => card && ({
    ...card,
    shirtNumber: num === "" ? null : n,
    shirtName: (name.trim() || card.lastName || "").toUpperCase(),
  }), [card, num, n, name]);

  if (!card) return msg.text ? <ErrorNote>{msg.text}</ErrorNote> : null;

  const save = async () => {
    setBusy(true); setMsg({}); setSuggestions([]);
    try {
      apply(await api.updateMyCard({ shirtNumber: num === "" ? null : n, shirtName: name.trim() || null }));
      setMsg({ type: "ok", text: t("card.saved") });
      onSaved?.();
    } catch (e) {
      setMsg({ type: "err", text: e.message });
      if (e.body?.suggestions) setSuggestions(e.body.suggestions);
    } finally { setBusy(false); }
  };

  const freeNear = numTaken
    ? Array.from({ length: 99 }, (_, i) => i + 1).filter(x => !taken.includes(x)).sort((a, b) => Math.abs(a - n) - Math.abs(b - n)).slice(0, 4)
    : suggestions;

  return (
    <Card>
      <h3 className="font-bold uppercase mb-1 text-sm" style={{ color: C.ink, ...font }}>{t("card.myTitle")}</h3>
      <p className="text-xs mb-4" style={{ color: C.slate, ...font }}>{t("card.myNote")}</p>
      <div className="flex flex-col sm:flex-row gap-6 items-center sm:items-start">
        <PlayerCardView card={preview} width={240} />
        <div className="flex-1 w-full flex flex-col gap-4">
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>{t("card.number")}</label>
            <input type="number" min="1" max="99" value={num} onChange={e => setNum(e.target.value.slice(0, 2))} disabled={!card.team}
              className="w-28 px-3.5 py-2.5 rounded-lg text-sm outline-hidden disabled:opacity-50" style={{ border: `1px solid ${numTaken || !numValid ? C.red : C.line}`, ...mono }} />
            {!card.team && <p className="text-xs mt-1" style={{ color: C.slate, ...font }}>{t("card.noTeam")}</p>}
            {!numValid && <p className="text-xs mt-1" style={{ color: C.red, ...font }}>{t("card.numberRange")}</p>}
            {numTaken && <p className="text-xs mt-1" style={{ color: C.red, ...font }}>{t("card.numberTaken")}</p>}
            {freeNear.length > 0 && (
              <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                <span className="text-xs" style={{ color: C.slate, ...font }}>{t("card.free")}</span>
                {freeNear.map(x => (
                  <button key={x} onClick={() => setNum(String(x))} className="px-2 py-0.5 rounded-sm text-xs font-bold" style={{ background: "#E4F1E9", color: C.turf, ...mono }}>{x}</button>
                ))}
              </div>
            )}
          </div>
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>{t("card.shirtName")}</label>
            <input value={name} maxLength={12} onChange={e => setName(e.target.value)} placeholder={(card.lastName || "").toUpperCase()}
              className="w-full max-w-xs px-3.5 py-2.5 rounded-lg text-sm outline-hidden uppercase" style={{ border: `1px solid ${C.line}`, ...font }} />
            <p className="text-xs mt-1" style={{ color: C.slate, ...font }}>{t("card.shirtNameHint")}</p>
          </div>
          {msg.text && (msg.type === "ok" ? <SuccessNote>{msg.text}</SuccessNote> : <ErrorNote>{msg.text}</ErrorNote>)}
          <div><PrimaryButton onClick={save} disabled={busy || !numValid || numTaken}>{busy ? "…" : t("card.save")}</PrimaryButton></div>
        </div>
      </div>
    </Card>
  );
}
