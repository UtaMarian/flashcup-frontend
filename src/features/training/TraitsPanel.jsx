import React, { useState } from "react";
import { Lock, Crosshair, Sparkles, Shield, Zap, Battery, Handshake, Star, BrickWall, Megaphone } from "lucide-react";
import { api } from "../../lib/api";
import { playSound } from "../../lib/sound";
import { C, font, mono, ConfirmModal, ResourceIcon, RESOURCE_ICON } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";

/* ---------------------------------------------------------
   TRAITS — one specialisation per level milestone (10/25/50).
   POST /api/players/me/trait. Kept in sync with
   flashleague-backend/src/utils/traits.js (tiers, respec cost);
   what each trait does is applied in utils/matchSim.js.
--------------------------------------------------------- */

export const TRAIT_TIERS = {
  10: ["POACHER", "PLAYMAKER", "ROCK"],
  25: ["SPEEDSTER", "ENGINE", "FAIR_PLAY"],
  50: ["TALISMAN", "WALL", "ICON"],
};
export const TRAIT_RESPEC_TOKENS = 20;

export const TRAIT_META = {
  POACHER: { icon: Crosshair, color: "#EF4444" },
  PLAYMAKER: { icon: Sparkles, color: "#7C5CFF" },
  ROCK: { icon: Shield, color: "#3B82F6" },
  SPEEDSTER: { icon: Zap, color: "#F2A93B" },
  ENGINE: { icon: Battery, color: "#1F9D55" },
  FAIR_PLAY: { icon: Handshake, color: "#14B8A6" },
  TALISMAN: { icon: Star, color: "#F2A93B" },
  WALL: { icon: BrickWall, color: "#3B82F6" },
  ICON: { icon: Megaphone, color: "#EC4899" },
};

/** { "10": "POACHER", ... } from a user's stored traitsJson. */
export function parseTraits(json) {
  try { return json ? JSON.parse(json) || {} : {}; } catch { return {}; }
}

/** Small pill for a trait — used on the public profile. */
export function TraitPill({ trait }) {
  const { t } = useI18n();
  const meta = TRAIT_META[trait];
  if (!meta) return null;
  const Icon = meta.icon;
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold"
      style={{ background: `${meta.color}1F`, color: meta.color, border: `1px solid ${meta.color}55`, ...font }}
      title={t(`trait.${trait}.desc`)}
    >
      <Icon size={13} /> {t(`trait.${trait}.name`)}
    </span>
  );
}

export default function TraitsPanel({ user, level, onUserUpdated }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(null); // { tier, trait } awaiting a paid change
  const chosen = parseTraits(user.traitsJson);

  const apply = async (tier, trait) => {
    setBusy(`${tier}:${trait}`);
    setError("");
    try {
      const { user: updated } = await api.chooseTrait(Number(tier), trait);
      playSound("perfect");
      onUserUpdated(updated);
    } catch (e) {
      setError(e.message);
      playSound("denied");
    } finally {
      setBusy(null);
    }
  };

  const pick = (tier, trait) => {
    if (chosen[tier] === trait) return;
    if (chosen[tier]) setConfirm({ tier, trait }); // replacing costs tokens — ask first
    else apply(tier, trait);
  };

  return (
    <div className="mt-8">
      <div className="mb-4 flex items-end justify-between gap-3 flex-wrap">
        <h3 className="text-xl font-bold uppercase" style={{ color: C.chalk, ...font, letterSpacing: 0.5 }}>{t("trait.title")}</h3>
        <span className="text-[11px]" style={{ color: C.mist, ...font }}>{t("trait.subtitle")}</span>
      </div>
      {error && <p className="mb-3 text-xs" style={{ color: "#E88B7D", ...font }}>{error}</p>}

      <div className="flex flex-col gap-4">
        {Object.keys(TRAIT_TIERS).map(tier => {
          const unlocked = level >= Number(tier);
          return (
            <div key={tier} className="rounded-xl p-4" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}>
              <div className="mb-3 flex items-center gap-2">
                <span className="rounded-sm px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest" style={{ background: unlocked ? C.amber : "rgba(255,255,255,0.08)", color: unlocked ? C.ink : C.mist, ...mono }}>
                  {t("trait.level", { n: tier })}
                </span>
                {!unlocked && (
                  <span className="inline-flex items-center gap-1 text-[11px]" style={{ color: C.mist, ...font }}>
                    <Lock size={11} /> {t("trait.locked", { n: tier })}
                  </span>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                {TRAIT_TIERS[tier].map(trait => {
                  const meta = TRAIT_META[trait];
                  const Icon = meta.icon;
                  const active = chosen[tier] === trait;
                  return (
                    <button
                      key={trait}
                      disabled={!unlocked || busy !== null}
                      onClick={() => pick(tier, trait)}
                      aria-pressed={active}
                      className="flex flex-col gap-1.5 rounded-lg p-3 text-left transition-transform enabled:hover:-translate-y-0.5 disabled:cursor-not-allowed"
                      style={{
                        background: active ? `${meta.color}22` : "rgba(255,255,255,0.03)",
                        border: `1px solid ${active ? meta.color : "rgba(255,255,255,0.08)"}`,
                        opacity: unlocked ? 1 : 0.45,
                      }}
                    >
                      <span className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full" style={{ background: meta.color, color: "#0A1826" }}>
                          <Icon size={14} />
                        </span>
                        <span className="text-sm font-bold uppercase" style={{ color: C.chalk, ...font }}>{t(`trait.${trait}.name`)}</span>
                        {active && <span className="ml-auto text-[9px] font-bold uppercase" style={{ color: meta.color, ...font }}>{t("trait.active")}</span>}
                      </span>
                      <span className="text-[11px] leading-snug" style={{ color: "rgba(255,255,255,0.65)", ...font }}>{t(`trait.${trait}.desc`)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {confirm && (
        <ConfirmModal
          title={t("trait.changeTitle")}
          confirmLabel={t("trait.changeConfirm")}
          danger={false}
          onCancel={() => setConfirm(null)}
          onConfirm={() => { const c = confirm; setConfirm(null); apply(c.tier, c.trait); }}
        >
          <span className="inline-flex items-center gap-1 flex-wrap">
            {t("trait.changeBody", { name: t(`trait.${confirm.trait}.name`), n: TRAIT_RESPEC_TOKENS })}
            <ResourceIcon cell={RESOURCE_ICON.TOKENS} size={14} />
          </span>
        </ConfirmModal>
      )}
    </div>
  );
}
