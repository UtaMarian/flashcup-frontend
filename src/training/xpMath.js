/* ---------------------------------------------------------
   XP / attribute display helpers — presentation only.

   The progression curve lives on the backend (flashleague-backend/
   src/utils/xp.js) and reaches the client already resolved as
   `progression = { level, xpIntoLevel, xpForNextLevel, totalXp }`.
   Nothing here recomputes a level or an XP cost.
--------------------------------------------------------- */

/** Fill ratio (0..1) of the current level's XP bar. */
export function xpRatio(progression) {
  if (!progression) return 0;
  const { xpIntoLevel = 0, xpForNextLevel } = progression;
  if (!xpForNextLevel || xpForNextLevel <= 0) return 1; // max level — bar full
  return Math.max(0, Math.min(1, xpIntoLevel / xpForNextLevel));
}

/**
 * Did this train() call cross into a new level?
 * @param {{level:number}|null} before
 * @param {{level:number}|null} after
 */
export function leveledUp(before, after) {
  return !!before && !!after && after.level > before.level;
}

/* --- attribute tiers -------------------------------------------------
   Attributes run 30..1000, so a raw value/1000 bar barely moves per
   session. Instead the card bar shows progress inside the current
   100-point tier, which fills visibly and "wraps" on every 100th point. */

export const TIER_SIZE = 100;

/** 1-based tier index for an attribute value (1..10 across 0..1000). */
export function attrTier(value = 0) {
  return Math.floor(value / TIER_SIZE) + 1;
}

/** Fill ratio (0..1) inside the current tier. */
export function attrTierRatio(value = 0, cap = 1000) {
  if (value >= cap) return 1;
  return (value % TIER_SIZE) / TIER_SIZE;
}

/** Mean of the six trained attributes, rounded. */
export function overallAverage(user, fields) {
  if (!user || !fields?.length) return 0;
  const sum = fields.reduce((acc, f) => acc + (user[f] || 0), 0);
  return Math.round(sum / fields.length);
}

/** The weakest attribute — surfaced as a "train this next" hint. */
export function weakestAttr(user, drills) {
  let worst = null;
  for (const d of drills) {
    const v = user[d.field] || 0;
    if (!worst || v < worst.value) worst = { drill: d, value: v };
  }
  return worst;
}

/** Visual prestige tier by level — 0 raw / 1 confirmed / 2 elite. */
export function prestigeTier(level = 1) {
  if (level >= 25) return 2;
  if (level >= 10) return 1;
  return 0;
}
