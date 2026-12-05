import { useState, useEffect } from "react";
import { useI18n } from "../i18n.jsx";

/* ---------------------------------------------------------
   COUNTDOWN — shared "time left until target" ticker.
--------------------------------------------------------- */
export function useCountdown(target, { tickMs = 1000 } = {}) {
  const { t } = useI18n();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!target) return;
    const iv = setInterval(() => setNow(Date.now()), tickMs);
    return () => clearInterval(iv);
  }, [target, tickMs]);
  if (!target) return { ms: 0, d: 0, h: 0, m: 0, s: 0, done: true, label: "" };
  const ms = Math.max(0, new Date(target).getTime() - now);
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const label = d > 0
    ? `${d}${t("cd.d")} ${h}${t("cd.h")}`
    : h > 0
      ? `${h}${t("cd.h")} ${String(m).padStart(2, "0")}${t("cd.m")}`
      : `${m}:${String(s).padStart(2, "0")}`;
  return { ms, d, h, m, s, done: ms <= 0, label };
}
