/**
 * Rich, varied play-by-play commentary for Match Day Live's event ticker.
 * Purely presentational — the underlying MatchEvent only ever stores
 * minute/type/teamId/scorerId/assistId (see matchSim.js); the prose is
 * generated here from those same fields, with real player names.
 *
 * Picking is deterministic per event (hashed on the event's id) so the same
 * event always reads the same way during a session — re-renders, scrubbing
 * the timeline back and forth, etc. never change a line that's already visible.
 */

function hashStr(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function fullName(p) {
  return p ? `${p.firstName} ${p.lastName}` : null;
}

const RO = {
  GOAL_SOLO: [
    "{scorer} primește mingea la marginea careului, își face loc printre doi fundași și șutează puternic la colțul lung! GOOOOL! Ce execuție fantastică, portarul n-a avut nicio șansă!",
    "{scorer} scapă de marcaj, controlează perfect mingea și o trimite fără drept de apel în plasă! GOL superb!",
    "Șut fulgerător de la distanță al lui {scorer} — mingea se strecoară pe lângă portar și se oprește în fundul porții! GOOOOL!",
    "{scorer} câștigă duelul cu fundașul central și înscrie cu sânge rece din fața porții! GOL!",
  ],
  GOAL_ASSIST: [
    "Excelentă combinație! {assist} pătrunde pe extremă, centrează perfect, iar {scorer} înscrie cu un șut din prima! GOOOOL SUPERB!",
    "Pasă de vis a lui {assist}! {scorer} recepționează în careu și nu iartă — GOL!",
    "{assist} alege să paseze în loc să șuteze, iar {scorer} este recompensat cu un gol la câțiva metri de poartă! GOOOOL!",
    "Contraatac fulgerător: {assist} găsește culoarul perfect pentru {scorer}, care înscrie cu calm desăvârșit! GOL!",
    "{assist} pătrunde în careu și pasează înapoi pentru {scorer}, care șutează din prima direct în vinclu! GOOOOL SUPERB!",
  ],
  GOAL_LATE: [
    "În ultimele minute ale meciului, {scorer} lovește decisiv! GOL DRAMATIC în prelungiri!",
    "Lovitură de teatru! {scorer} înscrie chiar în finalul partidei și aprinde tribunele! GOOOOL!",
  ],
  CHANCE_SOLO: [
    "Ce ocazie ratată de {scorer}! Scapă singur cu portarul, dar șutează peste poartă!",
    "{scorer} avea toată poarta la dispoziție, dar reușește să trimită mingea pe lângă bară!",
    "Incredibil! {scorer} irosește o ocazie uriașă — șutul lovește bara transversală!",
  ],
  CHANCE_ASSIST: [
    "Ce ocazie pentru {scorer}! Scapă singur cu portarul după o pasă excelentă a lui {assist}, încearcă să-l lobeze, dar mingea trece puțin peste transversală!",
    "Pasă superbă a lui {assist} către {scorer}, care ratează incredibil din poziție ideală!",
    "{assist} deschide aproape scorul — centrarea sa îl găsește pe {scorer} nemarcat, dar acesta trimite mingea în bara laterală!",
  ],
  SHOT: [
    "{scorer} încearcă norocul de la distanță — portarul respinge cu greu, în corner!",
    "Șut puternic al lui {scorer}, dar portarul este atent și blochează sigur!",
    "{scorer} testează reflexele portarului cu un șut plasat — respins!",
  ],
  SHOT_LATE: [
    "Ultimele minute ale meciului și gazdele forțează golul victoriei! {scorer} primește mingea la 20 de metri, își încearcă norocul cu un șut puternic, dar portarul respinge spectaculos în corner!",
  ],
  CORNER: [
    "Corner câștigat de echipă, executat de {scorer}.",
    "{scorer} trimite mingea în careu de la corner, dar apărarea respinge.",
  ],
  CARD: [
    "Fault dur! {scorer} este avertizat cu cartonaș galben.",
    "Arbitrul scoate cartonașul galben pentru {scorer} după o intervenție dură.",
  ],
  RED_SECOND: [
    "Al doilea galben pentru {scorer}! Arbitrul îi arată roșul — echipa rămâne în zece oameni!",
    "{scorer} faultează din nou și vede al doilea cartonaș galben. Eliminat!",
  ],
  RED_STRAIGHT: [
    "Intrare foarte dură a lui {scorer}! Arbitrul scoate direct cartonașul roșu — eliminare!",
    "ROȘU DIRECT! {scorer} este trimis la vestiare după un fault periculos.",
  ],
  PENALTY_GOAL: [
    "Penalty! {scorer} își asumă responsabilitatea și execută impecabil — portarul pleacă în colțul opus! GOOOOL!",
    "Lovitură de la 11 metri: {scorer} șutează puternic pe centru și înscrie! GOL din penalty!",
  ],
  PENALTY_SOLO: [
    "Penalty! {scorer} își asumă responsabilitatea, dar trimite mingea în bară! Ocazie uriașă ratată!",
    "{scorer} execută lovitura de la 11 metri, însă portarul ghicește direcția și respinge! Ce ratare!",
  ],
  PENALTY_ASSIST: [
    "{assist} intră în careu, driblează un adversar și este faultat! Arbitrul arată imediat punctul cu var. Execută {scorer}… ȘI APĂRĂ PORTARUL! O intervenție incredibilă!",
  ],
};

const EN = {
  GOAL_SOLO: [
    "{scorer} picks up the ball at the edge of the box, weaves past two defenders and fires into the top corner! GOOOOAL! What a finish!",
    "{scorer} shakes off the marker and slots it calmly into the net! Brilliant goal!",
  ],
  GOAL_ASSIST: [
    "Great combination! {assist} cuts in from the wing, delivers a perfect cross, and {scorer} smashes it home first time! GOOOOAL!",
    "Superb pass from {assist}! {scorer} meets it inside the box and makes no mistake — GOAL!",
  ],
  GOAL_LATE: [
    "In the dying minutes, {scorer} strikes! A dramatic late goal!",
  ],
  CHANCE_SOLO: [
    "What a chance for {scorer}! Clean through on goal, but the shot goes over the bar!",
    "{scorer} had the whole goal to aim at, but somehow puts it wide!",
  ],
  CHANCE_ASSIST: [
    "Big chance for {scorer}! Clean through after a brilliant pass from {assist}, tries to chip the keeper, but it drifts just over!",
    "Wonderful pass from {assist} finds {scorer}, who fluffs the finish from a great position!",
  ],
  SHOT: [
    "{scorer} has a go from distance — the keeper does well to parry it away!",
    "Powerful strike from {scorer}, but the keeper is alert and saves!",
  ],
  SHOT_LATE: [
    "Late pressure from the home side! {scorer} takes it from 20 yards, but the keeper makes a spectacular save!",
  ],
  CORNER: [
    "Corner won, taken by {scorer}.",
  ],
  CARD: [
    "Rough challenge! {scorer} picks up a yellow card.",
  ],
  RED_SECOND: [
    "A second yellow for {scorer}! The referee shows red — down to ten men!",
  ],
  RED_STRAIGHT: [
    "Straight red! {scorer} is sent off after a reckless challenge.",
  ],
  PENALTY_GOAL: [
    "Penalty! {scorer} steps up and buries it — the keeper goes the wrong way! GOOOOAL!",
    "From the spot: {scorer} smashes it down the middle and scores!",
  ],
  PENALTY_SOLO: [
    "Penalty! {scorer} steps up but blazes it off the crossbar! Huge chance missed!",
  ],
  PENALTY_ASSIST: [
    "{assist} drives into the box, beats a defender and is brought down! The referee points straight to the spot. {scorer} steps up… AND THE KEEPER SAVES IT! Incredible stop!",
  ],
};

const BANKS = { ro: RO, en: EN };

/**
 * Returns a commentary sentence for `event` in `lang`, or `null` when no
 * template bank exists for that language (caller should fall back to a
 * plain "{type} — {name}" line using the already-translated md.evt.* keys).
 */
export function matchCommentary(event, lang) {
  const bank = BANKS[lang];
  if (!bank) return null;

  if (!event.scorer) return null; // nobody to name — the caller's plain line reads better
  const scorer = fullName(event.scorer);
  const assist = fullName(event.assistBy);
  const h = hashStr(event.id || `${event.type}-${event.minute}-${event.teamId}`);
  const late = event.minute >= 80;

  let pool;
  switch (event.type) {
    case "GOAL":
      pool = event.detail === "PENALTY" ? bank.PENALTY_GOAL : (late && bank.GOAL_LATE.length && h % 2 === 0) ? bank.GOAL_LATE : (assist ? bank.GOAL_ASSIST : bank.GOAL_SOLO);
      break;
    case "CHANCE":
      pool = assist ? bank.CHANCE_ASSIST : bank.CHANCE_SOLO;
      break;
    case "SHOT":
      pool = (late && bank.SHOT_LATE.length && h % 2 === 0) ? bank.SHOT_LATE : bank.SHOT;
      break;
    case "CORNER":
      pool = bank.CORNER;
      break;
    case "CARD":
      pool = bank.CARD;
      break;
    case "RED_CARD":
      pool = event.detail === "SECOND_YELLOW" ? bank.RED_SECOND : bank.RED_STRAIGHT;
      break;
    case "PENALTY_MISS":
      pool = assist ? bank.PENALTY_ASSIST : bank.PENALTY_SOLO;
      break;
    default:
      return null;
  }
  if (!pool || !pool.length) return null;

  const template = pool[h % pool.length];
  return template.replace(/\{scorer\}/g, scorer || "").replace(/\{assist\}/g, assist || "");
}
