/**
 * Player ratings (6.0–10.0) for a played match, derived on the client from
 * what the match already stores: the event timeline, the final score and
 * who was on the pitch. Presentation only — nothing here feeds rewards or
 * the trophy-case MVP (that one is decided by crowd influence, on the server).
 *
 * Deterministic: the small per-player variation is hashed from match + player
 * id, so a rating never changes between visits or while scrubbing the replay.
 */

const DEFENSIVE = new Set(["GK", "DC", "LB", "RB", "DMC"]);

function hashStr(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/**
 * The eleven (or whole roster) a side fielded — mirrors matchService's
 * buildMatchSquad: a complete saved Prim 11 if there is one, otherwise the
 * full active squad. Each entry: { id, firstName, lastName, position }.
 */
export function fieldedPlayers(lineup, squad) {
  const slots = lineup?.slots || [];
  if (slots.length === 11 && slots.every(s => s.player)) {
    return slots.map(s => ({ ...s.player, position: s.position }));
  }
  return squad || [];
}

function rateSide({ players, teamId, opponentId, goalsFor, goalsAgainst, events, matchId }) {
  const result = goalsFor > goalsAgainst ? 0.4 : goalsFor < goalsAgainst ? -0.3 : 0;
  const shotsFaced = events.filter(e => e.teamId === opponentId && (e.type === "SHOT" || e.type === "CHANCE" || e.type === "PENALTY_MISS")).length;

  return players.map(player => {
    let score = 6.2 + result;
    let goals = 0, assists = 0;

    for (const e of events) {
      if (e.teamId !== teamId) continue;
      const main = e.scorerId === player.id;
      const second = e.assistId === player.id;
      if (!main && !second) continue;
      switch (e.type) {
        case "GOAL": if (main) { score += 1.1; goals++; } else { score += 0.7; assists++; } break;
        case "SHOT": if (main) score += 0.15; break;
        case "CHANCE": score += main ? -0.1 : 0.3; break;
        case "CORNER": if (main) score += 0.05; break;
        case "CARD": if (main) score -= 0.5; break;
        case "RED_CARD": if (main) score -= 1.5; break;
        case "PENALTY_MISS": score += main ? -0.8 : 0.3; break;
        default: break;
      }
    }

    if (DEFENSIVE.has(player.position)) {
      if (goalsAgainst === 0) score += 0.7;
      else score -= Math.max(0, goalsAgainst - 1) * (player.position === "GK" ? 0.3 : 0.2);
    }
    if (player.position === "GK") score += shotsFaced * 0.12;

    score += ((hashStr(matchId + player.id) % 61) - 30) / 100; // ±0.3

    return {
      player,
      teamId,
      goals,
      assists,
      rating: Math.round(Math.max(6, Math.min(10, score)) * 10) / 10,
    };
  });
}

/**
 * @returns {{ home: Rating[], away: Rating[], motm: Rating|null }}
 *   each side sorted best-first; `motm` is the top rating across both.
 */
export function computeRatings({ match, homePlayers, awayPlayers }) {
  const events = match.events || [];
  const homeGoals = match.homeGoals ?? 0;
  const awayGoals = match.awayGoals ?? 0;

  const byRating = (a, b) => b.rating - a.rating || b.goals - a.goals || b.assists - a.assists;
  const home = rateSide({
    players: homePlayers, teamId: match.homeTeamId, opponentId: match.awayTeamId,
    goalsFor: homeGoals, goalsAgainst: awayGoals, events, matchId: match.id,
  }).sort(byRating);
  const away = rateSide({
    players: awayPlayers, teamId: match.awayTeamId, opponentId: match.homeTeamId,
    goalsFor: awayGoals, goalsAgainst: homeGoals, events, matchId: match.id,
  }).sort(byRating);

  const motm = [...home, ...away].sort(byRating)[0] || null;
  return { home, away, motm };
}

/**
 * Overlay the ratings the server stored at the final whistle (6.0–10.0,
 * authoritative — they feed the player card) onto the client-side list,
 * then re-sort and re-pick the man of the match. Matches played before
 * ratings were stored keep the client estimate.
 */
export function applyStoredRatings(ratings, stored) {
  if (!stored || !stored.length) return ratings;
  const byId = new Map(stored.map(r => [r.userId, r.rating]));
  const byRating = (a, b) => b.rating - a.rating || b.goals - a.goals || b.assists - a.assists;
  const over = (list) => list.map(e => (byId.has(e.player.id) ? { ...e, rating: byId.get(e.player.id) } : e)).sort(byRating);
  const home = over(ratings.home);
  const away = over(ratings.away);
  return { home, away, motm: [...home, ...away].sort(byRating)[0] || null };
}

/** Chip colour for a rating value. */
export function ratingColor(rating) {
  if (rating >= 8) return "#1F9D55";
  if (rating >= 7) return "#6BA53A";
  if (rating >= 6) return "#D9962B";
  return "#C4483C";
}
