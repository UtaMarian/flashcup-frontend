
export function initials(name = "") {
  return name.split(" ").filter(Boolean).map(w => w[0]).join("").slice(0, 2).toUpperCase();
}

export function fmtDate(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("ro-RO", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** Time only — "HH:MM", no date. */
export function fmtTime(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" });
}

/**
 * Compact resource formatting for money / influence / tokens:
 *   935 → "935"        1_234 → "1.23k"       5_430 → "5.43k"
 *   2_340_000 → "2.34M"   4_330_000_000 → "4.33B"   …T beyond that.
 * Up to 2 decimals, trailing zeros trimmed. Use fmtExact() for the
 * full grouped number (e.g. in a hover tooltip).
 */
export function fmtCompact(n) {
  const num = Number(n);
  if (!isFinite(num)) return "0";
  const sign = num < 0 ? "-" : "";
  let v = Math.abs(num);
  if (v < 1000) return sign + String(Math.round(v));
  const units = ["k", "M", "B", "T"];
  let i = -1;
  while (v >= 1000 && i < units.length - 1) { v /= 1000; i++; }
  let s = v.toFixed(2).replace(/\.?0+$/, "");
  if (parseFloat(s) >= 1000 && i < units.length - 1) { v /= 1000; i++; s = v.toFixed(2).replace(/\.?0+$/, ""); }
  return sign + s + units[i];
}

/** Full grouped number, e.g. 1234567 → "1.234.567" — for tooltips/exact reads. */
export function fmtExact(n) {
  const num = Number(n);
  if (!isFinite(num)) return "0";
  return Math.round(num).toLocaleString("ro-RO");
}

/** Mirrors backend utils/dailyBonus.js; `eco` = GET /players/economy (admin-editable). */
export function dailyCashForLevel(level, eco) {
  return (eco?.dailyGiftBaseCash ?? 20) + level * (eco?.dailyGiftCashPerLevel ?? 5);
}

/** Flat cash stake per prediction, scaled by level. Kept in sync with flashleague-backend/src/utils/predictions.js. */
/**
 * What the next daily-gift claim pays, login streak included — mirrors
 * dailyGiftState() in flashleague-backend players.controller.js: claiming
 * within 48h keeps the streak, each day adds +15% cash up to day 7, and
 * every 7th day adds 2 bonus tokens.
 */
export function dailyGiftFor(user, level, eco) {
  const last = user?.lastDailyGiftAt ? new Date(user.lastDailyGiftAt).getTime() : 0;
  const alive = !!last && Date.now() - last < 2 * 24 * 60 * 60 * 1000;
  const nextStreak = (alive ? user.giftStreak || 0 : 0) + 1;
  const bonusPct = (Math.min(nextStreak, 7) - 1) * 15;
  return {
    cash: Math.round(dailyCashForLevel(level, eco) * (1 + bonusPct / 100)),
    tokens: 1 + (nextStreak % 7 === 0 ? 2 : 0),
    nextStreak,
    bonusPct,
  };
}

/** Mirrors backend utils/predictions.js; `eco` = GET /players/economy (admin-editable). */
export function betAmountForLevel(level, eco) {
  return Math.max(1, (eco?.betStakeBase ?? 0) + Math.max(1, level) * (eco?.betStakePerLevel ?? 10));
}

export function fmtDateShort(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("ro-RO", { day: "2-digit", month: "short", year: "numeric" });
}
