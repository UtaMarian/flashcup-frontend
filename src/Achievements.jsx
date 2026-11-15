import React from "react";
import { Target, Handshake, Shirt, Medal, TrendingUp, Trophy, Ticket, Megaphone, Flame, Crown } from "lucide-react";
import { C, font, mono } from "./ui.jsx";
import { useI18n } from "./i18n.jsx";

/* ---------------------------------------------------------
   ACHIEVEMENTS — the badge grid on a player's profile.
   Data: `achievements` from GET /api/players/:id/profile
   ([{ key, min, value, unlockedAt }], see achievementsService).
   The label of a badge is `ach.<family>` with {n} = threshold.
--------------------------------------------------------- */

// key prefix → icon + colour + i18n family
const FAMILY = [
  ["GOALS", { icon: Target, color: "#EF4444" }],
  ["ASSISTS", { icon: Handshake, color: "#7C5CFF" }],
  ["MATCHES", { icon: Shirt, color: "#3B82F6" }],
  ["MVP", { icon: Medal, color: "#F2A93B" }],
  ["LEVEL", { icon: TrendingUp, color: "#1F9D55" }],
  ["TROPHY", { icon: Trophy, color: "#D9962B" }],
  ["PRED_WON", { icon: Ticket, color: "#14B8A6" }],
  ["CHOREO", { icon: Megaphone, color: "#EC4899" }],
  ["STREAK", { icon: Flame, color: "#F97316" }],
  ["MANAGER", { icon: Crown, color: "#0B1420" }],
];

function familyOf(key) {
  const hit = FAMILY.find(([prefix]) => key === prefix || key.startsWith(`${prefix}_`));
  return hit ? { name: hit[0], ...hit[1] } : { name: key, icon: Medal, color: C.slate };
}

export default function AchievementGrid({ achievements = [] }) {
  const { t } = useI18n();
  if (!achievements.length) return null;
  const unlocked = achievements.filter(a => a.unlockedAt).length;

  return (
    <div>
      <div className="text-xs mb-3" style={{ color: C.slate, ...font }}>{t("ach.count", { n: unlocked, total: achievements.length })}</div>
      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
        {achievements.map((a, i) => {
          const fam = familyOf(a.key);
          const Icon = fam.icon;
          const got = !!a.unlockedAt;
          const label = t(`ach.${fam.name}`, { n: a.min });
          return (
            <div
              key={a.key}
              className={`flex flex-col items-center gap-1.5 rounded-lg p-2.5 text-center ${got ? "fl-anim-pop" : ""}`}
              style={{
                background: got ? `${fam.color}14` : "#F7F8F6",
                border: `1px solid ${got ? `${fam.color}55` : C.line}`,
                animationDelay: got ? `${i * 0.03}s` : undefined,
              }}
              title={got ? label : `${label} — ${a.value}/${a.min}`}
            >
              <span
                className="flex items-center justify-center rounded-full"
                style={{ width: 34, height: 34, background: got ? fam.color : "#E4E7E0", color: got ? "#fff" : "#A7ADA4" }}
              >
                <Icon size={17} />
              </span>
              <span className="text-[10px] font-bold leading-tight" style={{ color: got ? C.ink : C.slate, ...font }}>{label}</span>
              {!got && <span className="text-[9px]" style={{ color: C.slate, ...mono }}>{a.value}/{a.min}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
