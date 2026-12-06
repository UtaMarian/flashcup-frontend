/**
 * Text commentary for the live broadcast — replaces the animated pitch.
 *
 * Every revealed match event becomes a short "story": a few beats of text
 * that appear one after another (build-up → pass → a suspense pause →
 * outcome), e.g.
 *   "Florinel se îndreaptă spre poarta adversă…" → "…pasează lui Cristiano…"
 *   → (3 s) → "Șut… și GOOOL!!!"
 * Between events, quiet "filler" lines keep the feed alive.
 *
 * Everything is deterministic (hashed on the match id / event key), so every
 * viewer reads the same lines and a reload rebuilds the same feed.
 */

export const STEP_MS = 1700;     // pause between ordinary beats
export const SUSPENSE_MS = 3000; // the held breath before the outcome
export const SHORT_MS = 1300;    // quick outcome (a routine save, a clearance)

const S = "suspense", N = "step", Q = "short";
const PAUSE = { [S]: SUSPENSE_MS, [N]: STEP_MS, [Q]: SHORT_MS };

export const EVENT_EMOJI = { GOAL: "⚽", SHOT: "🧤", CHANCE: "🔥", CORNER: "🚩", CARD: "🟨", RED_CARD: "🟥", PENALTY_MISS: "❌" };

const FILLER_EVERY = 4; // game minutes per filler slot
const MIDFIELD = new Set(["DMC", "MC", "ML", "MR", "AMC", "AML", "AMR", "LW", "RW"]);

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
}

/* Each variant is a list of beats: [pauseBefore, text]. The first beat's pause
   is ignored (it shows as soon as the story starts). Placeholders:
   {s} scorer / player involved, {a} assist (or who won the penalty),
   {p} a teammate for the build-up, {team} the acting side, {opp} the other. */
const RO = {
  GOAL_ASSIST: [
    [[N, "{a} se îndreaptă spre poarta adversă…"], [N, "…pasează lui {s}…"], [S, "Șut… și GOOOL!!! {s} înscrie pentru {team}!"]],
    [[N, "{a} câștigă duelul la mijlocul terenului și accelerează…"], [N, "…o pasă printre fundași pentru {s}…"], [S, "{s} scapă singur cu portarul… GOOOL!!!"]],
    [[N, "{team} construiește răbdător pe flanc…"], [N, "{a} centrează în careu…"], [S, "{s} se înalță… lovitură de cap… GOOOL!!!"]],
    [[N, "Contraatac fulgerător pentru {team}! {a} pleacă în viteză…"], [N, "…îl vede pe {s} liber în careu…"], [S, "{s} trage din prima… și e GOOOL!!!"]],
  ],
  GOAL_SOLO: [
    [[N, "{s} primește mingea la marginea careului…"], [N, "…își face loc printre doi fundași…"], [S, "Șut la colțul lung… GOOOL!!! Ce execuție!"]],
    [[N, "{s} recuperează mingea și pornește singur spre poartă…"], [N, "…trece de un fundaș… mai are unul în față…"], [S, "Trage… și GOOOL!!!"]],
    [[N, "Minge respinsă de apărarea {opp}… {s} e pe fază…"], [S, "Șut de la 20 de metri… GOOOL!!! Ce bombă!"]],
  ],
  GOAL_PENALTY: [
    [[N, "{p} intră în careu și e pus la pământ!"], [N, "Arbitrul arată spre punctul cu var! Penalty pentru {team}!"], [N, "{s} așază mingea la 11 metri…"], [S, "Execută… GOOOL!!! Portarul a plecat în partea greșită!"]],
    [[N, "Henț în careul {opp}! Penalty pentru {team}!"], [N, "{s} își ia elan…"], [S, "Șut puternic pe mijloc… GOOOL!!!"]],
  ],
  GOAL_CROWD: [
    [[N, "Tribunele {team} împing echipa în atac! Scandările nu se mai opresc…"], [N, "{a} centrează în careu…"], [S, "{s} reia… GOOOL AL GALERIEI!!! Stadionul explodează!"]],
  ],
  GOAL_ANON: [
    [[N, "{team} atacă în forță…"], [S, "Învălmășeală în careu… GOOOL!!!"]],
  ],
  CHANCE_ASSIST: [
    [[N, "{a} se îndreaptă spre poarta adversă…"], [N, "…pasează lui {s}…"], [S, "Șut… pe lângă poartă! Ce ocazie irosită!"]],
    [[N, "{a} centrează perfect…"], [N, "{s} e singur la 6 metri…"], [S, "Cap… BARA!!! Incredibil!"]],
    [[N, "{a} pătrunde în careu și i-o pune pe tavă lui {s}…"], [S, "{s} încearcă să-l lobeze pe portar… peste transversală!"]],
  ],
  CHANCE_SOLO: [
    [[N, "{s} scapă singur spre poartă…"], [N, "…doar portarul în față…"], [S, "Șut… APĂRĂ PORTARUL! Ce intervenție!"]],
    [[N, "{s} se strecoară printre fundași…"], [S, "Trage… mingea trece la un pas de bară!"]],
  ],
  SHOT: [
    [[N, "{s} încearcă de la distanță…"], [Q, "…portarul prinde sigur."]],
    [[N, "{p} pasează pentru {s}…"], [Q, "Șut plasat… respins de portar în corner!"]],
    [[N, "{s} trage din unghi închis…"], [Q, "…în plasa laterală."]],
    [[N, "{s} se întoarce cu fundașul în spate…"], [Q, "Șut… blocat de apărare!"]],
  ],
  CORNER: [
    [[N, "Corner pentru {team}. {s} execută…"], [Q, "…apărarea respinge."]],
    [[N, "{s} trimite cornerul în careu…"], [Q, "…portarul iese și prinde mingea."]],
  ],
  CARD: [
    [[N, "Fault dur al lui {s}… Cartonaș galben!"]],
    [[N, "{s} oprește contraatacul cu un fault tactic. Galben."]],
  ],
  RED_SECOND: [
    [[N, "{s} intră din nou dur…"], [S, "Al doilea galben… ROȘU! {team} rămâne în 10!"]],
  ],
  RED_STRAIGHT: [
    [[N, "Intrare foarte periculoasă a lui {s}!"], [S, "Arbitrul scoate direct cartonașul ROȘU!"]],
  ],
  PENALTY_ASSIST: [
    [[N, "{a} intră în careu și e faultat! Penalty pentru {team}!"], [N, "{s} își ia elan…"], [S, "Execută… APĂRĂ PORTARUL!!!"]],
  ],
  PENALTY_SOLO: [
    [[N, "Henț în careu! Penalty pentru {team}!"], [N, "{s} la minge…"], [S, "Execută… BARĂ! Penalty ratat!"]],
  ],
  LATE: "Ultimele minute! {team} aruncă totul în atac…",
  FILLER: [
    "{p} circulă mingea la mijlocul terenului.",
    "{team} ține de minge și caută breșa.",
    "{p} recuperează mingea și relansează jocul.",
    "Aut pentru {team} în propria jumătate.",
    "{p} încearcă o pasă lungă… prea lungă, out.",
    "Joc echilibrat la mijloc, nicio echipă nu forțează.",
    "Fault la mijlocul terenului, lovitură liberă pentru {team}.",
    "Ofsaid! {p} plecase prea devreme.",
    "Atmosferă incendiară în tribune!",
    "{p} driblează un adversar, dar pierde mingea.",
    "{team} presează sus, {opp} se apără cu greu.",
  ],
  KICKOFF: "Fluierul de start! {home} – {away}, să înceapă spectacolul!",
  HALFTIME: "Pauză! Echipele intră la vestiare. Repriza a doua începe imediat.",
  FULLTIME: "Fluier final! {home} {hg} – {ag} {away}.",
  someone: "un jucător de la {team}",
};

const EN = {
  GOAL_ASSIST: [
    [[N, "{a} drives towards goal…"], [N, "…slips it to {s}…"], [S, "Shot… and it's a GOOOAL!!! {s} scores for {team}!"]],
    [[N, "{a} wins the ball in midfield and accelerates…"], [N, "…threads it through for {s}…"], [S, "{s} is one-on-one with the keeper… GOOOAL!!!"]],
    [[N, "{team} build patiently down the wing…"], [N, "{a} swings in a cross…"], [S, "{s} rises… header… GOOOAL!!!"]],
  ],
  GOAL_SOLO: [
    [[N, "{s} picks it up at the edge of the box…"], [N, "…weaves past two defenders…"], [S, "Shot to the far corner… GOOOAL!!! What a finish!"]],
    [[N, "Loose ball after a {opp} clearance… {s} is onto it…"], [S, "Strike from 20 yards… GOOOAL!!!"]],
  ],
  GOAL_PENALTY: [
    [[N, "{p} goes down in the box!"], [N, "The referee points to the spot! Penalty to {team}!"], [N, "{s} places the ball…"], [S, "Shoots… GOOOAL!!! The keeper went the wrong way!"]],
  ],
  GOAL_CROWD: [
    [[N, "The {team} fans are roaring them forward…"], [N, "{a} crosses into the box…"], [S, "{s} turns it in… A CROWD GOAL!!! The stadium erupts!"]],
  ],
  GOAL_ANON: [[[N, "{team} pile forward…"], [S, "Scramble in the box… GOOOAL!!!"]]],
  CHANCE_ASSIST: [
    [[N, "{a} drives towards goal…"], [N, "…slips it to {s}…"], [S, "Shot… wide! What a chance wasted!"]],
    [[N, "{a} delivers a perfect cross…"], [N, "{s} is unmarked at the near post…"], [S, "Header… OFF THE BAR!!!"]],
  ],
  CHANCE_SOLO: [
    [[N, "{s} breaks clear…"], [N, "…only the keeper to beat…"], [S, "Shot… SAVED! What a stop!"]],
  ],
  SHOT: [
    [[N, "{s} has a go from distance…"], [Q, "…comfortable for the keeper."]],
    [[N, "{p} lays it off for {s}…"], [Q, "Placed shot… pushed out for a corner!"]],
  ],
  CORNER: [[[N, "Corner to {team}. {s} takes it…"], [Q, "…cleared."]]],
  CARD: [[[N, "Late challenge from {s}… Yellow card!"]]],
  RED_SECOND: [[[N, "{s} goes in hard again…"], [S, "Second yellow… RED! {team} are down to ten!"]]],
  RED_STRAIGHT: [[[N, "Reckless challenge from {s}!"], [S, "Straight RED card!"]]],
  PENALTY_ASSIST: [[[N, "{a} is brought down in the box! Penalty to {team}!"], [N, "{s} steps up…"], [S, "Shoots… SAVED!!!"]]],
  PENALTY_SOLO: [[[N, "Handball! Penalty to {team}!"], [N, "{s} steps up…"], [S, "Shoots… OFF THE POST! Missed!"]]],
  LATE: "Final minutes! {team} throw everything forward…",
  FILLER: [
    "{p} keeps the ball moving in midfield.",
    "{team} hold possession, probing for an opening.",
    "{p} wins it back and restarts the play.",
    "Throw-in to {team} in their own half.",
    "{p} tries a long ball… overhit, out of play.",
    "Even contest in midfield.",
    "Offside! {p} went too early.",
    "The stands are rocking!",
    "{team} press high, {opp} struggle to play out.",
  ],
  KICKOFF: "Kick-off! {home} – {away}, here we go!",
  HALFTIME: "Half-time! The teams head in. The second half is about to start.",
  FULLTIME: "Full time! {home} {hg} – {ag} {away}.",
  someone: "a {team} player",
};

const BANKS = { ro: RO, en: EN };
const bankFor = (lang) => BANKS[lang] || EN;

const fullName = (p) => (p ? `${p.firstName} ${p.lastName}`.trim() : null);

function fill(text, vars) {
  return text.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
}

/** A finished line: placeholders filled, first letter capitalised. */
function say(text, vars) {
  const out = fill(text, vars);
  return out.charAt(0).toUpperCase() + out.slice(1);
}

/** A teammate for the build-up (not the scorer / assist), midfielders first. */
function teammate(squad, exclude, h) {
  const pool = (squad || []).filter(p => !exclude.includes(p.id));
  const mids = pool.filter(p => MIDFIELD.has(p.position));
  const list = mids.length ? mids : pool.filter(p => p.position !== "GK");
  return list.length ? list[h % list.length] : null;
}

function poolFor(bank, e) {
  const assist = !!e.assistBy;
  switch (e.type) {
    case "GOAL":
      if (!e.scorer) return bank.GOAL_ANON;
      if (e.detail === "CROWD") return bank.GOAL_CROWD;
      if (e.detail === "PENALTY") return bank.GOAL_PENALTY;
      return assist ? bank.GOAL_ASSIST : bank.GOAL_SOLO;
    case "CHANCE": return assist ? bank.CHANCE_ASSIST : bank.CHANCE_SOLO;
    case "SHOT": return bank.SHOT;
    case "CORNER": return bank.CORNER;
    case "CARD": return bank.CARD;
    case "RED_CARD": return e.detail === "SECOND_YELLOW" ? bank.RED_SECOND : bank.RED_STRAIGHT;
    case "PENALTY_MISS": return assist ? bank.PENALTY_ASSIST : bank.PENALTY_SOLO;
    default: return null;
  }
}

const TONE = { GOAL: "goal", CHANCE: "chance", PENALTY_MISS: "chance", CARD: "card", RED_CARD: "red" };

/** The story for one revealed match event. */
function eventStory(e, ctx) {
  const bank = bankFor(ctx.lang);
  const home = e.teamId === ctx.homeTeamId;
  const team = home ? ctx.homeName : ctx.awayName;
  const opp = home ? ctx.awayName : ctx.homeName;
  const squad = home ? ctx.squads?.home : ctx.squads?.away;
  const h = hashStr(`${ctx.matchId}|${e.id}`);
  const someone = fill(bank.someone, { team });
  const mate = teammate(squad, [e.scorerId, e.assistId], h >>> 3);
  const vars = {
    s: fullName(e.scorer) || someone,
    a: fullName(e.assistBy) || fullName(mate) || someone,
    p: fullName(mate) || someone,
    team, opp,
  };
  const pool = poolFor(bank, e) || [[[N, `${EVENT_EMOJI[e.type] || ""} {team}`]]];
  let variant = pool[h % pool.length];
  // Late drama: an extra opening beat when a goal / chance comes at the death.
  if (e.minute >= 85 && (e.type === "GOAL" || e.type === "CHANCE") && h % 2 === 0) variant = [[N, bank.LATE], ...variant];
  const beats = variant.map(([pause, text], i) => ({ pause: i === 0 ? 0 : PAUSE[pause], text: say(text, vars) }));
  return {
    id: `ev-${e.id}`,
    minute: e.minute,
    kind: "event",
    type: e.type,
    side: home ? "home" : "away",
    tone: TONE[e.type] || "neutral",
    goal: e.type === "GOAL",
    crowd: e.detail === "CROWD",
    event: e,
    beats,
  };
}

const marker = (id, minute, text, tone = "marker") => ({ id, minute, kind: "marker", tone, beats: [{ pause: 0, text }] });

/**
 * Every story the viewer should have reached by `minute`, in minute order:
 * kickoff, the revealed events, filler lines in the quiet stretches,
 * half-time and (once played) the final whistle.
 *
 * ctx: { lang, matchId, homeTeamId, homeName, awayName, squads, score, played }
 */
export function buildStories(events, minute, ctx) {
  const bank = bankFor(ctx.lang);
  const names = { home: ctx.homeName, away: ctx.awayName };
  const stories = [marker("kickoff", 0, say(bank.KICKOFF, names))];
  for (const e of events) stories.push(eventStory(e, ctx));
  if (minute >= 45) stories.push(marker("halftime", 45, bank.HALFTIME));

  // Fillers: one per quiet slot, at a hashed minute inside it. Only events
  // *before* a filler can cancel it — a later event isn't known yet when
  // the filler is first shown, and a line once shown must never vanish.
  const busy = events.map(e => e.minute);
  let lastLine = -1;
  for (let slot = 0; slot * FILLER_EVERY < 90; slot++) {
    const h = hashStr(`${ctx.matchId}|filler|${slot}`);
    const at = slot * FILLER_EVERY + 1 + (h % (FILLER_EVERY - 1)) + 0.5;
    if (at > minute || at >= 89 || Math.abs(at - 45) < 1.5) continue;
    if (busy.some(m => m < at && at - m < 1.6)) continue;
    const home = (h >>> 4) % 2 === 0;
    const squad = home ? ctx.squads?.home : ctx.squads?.away;
    const team = home ? ctx.homeName : ctx.awayName;
    const p = teammate(squad, [], h >>> 7);
    let line = (h >>> 11) % bank.FILLER.length;
    if (line === lastLine) line = (line + 1) % bank.FILLER.length;
    lastLine = line;
    const text = say(bank.FILLER[line], {
      team, opp: home ? ctx.awayName : ctx.homeName, p: fullName(p) || fill(bank.someone, { team }),
    });
    stories.push({ ...marker(`filler-${slot}`, at, text, "filler"), side: home ? "home" : "away" });
  }

  if (ctx.played) {
    stories.push(marker("fulltime", 90.5, say(bank.FULLTIME, { ...names, hg: ctx.score.home, ag: ctx.score.away })));
  }
  return stories.sort((a, b) => a.minute - b.minute);
}
