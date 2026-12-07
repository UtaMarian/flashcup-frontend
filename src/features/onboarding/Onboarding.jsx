import { useState } from "react";
import { Dumbbell, Users, Play, X, TrendingUp, ShieldCheck, Target, Sparkles } from "lucide-react";
import { C, font, TutorialSticker } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";

/* ---------------------------------------------------------
   ONBOARDING — one-time tutorial + "you were elected manager" notice
--------------------------------------------------------- */
const TUTORIAL_CARDS = [
  { id: "training", Icon: Dumbbell },
  { id: "predictions", Icon: Target },
  { id: "bets", Icon: TrendingUp },
  { id: "matches", Icon: Play },
  { id: "team", Icon: Users },
  { id: "events", Icon: Sparkles },
];

export function OnboardingTutorial({ onDone }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  return (
    <div className="fixed inset-0 z-70 flex items-center justify-center p-4" style={{ background: "rgba(11,20,32,0.80)" }}>
      <div className="w-full max-w-2xl rounded-2xl overflow-hidden max-h-[88vh] flex flex-col" style={{ background: C.ink, border: "1px solid rgba(255,255,255,0.12)" }}>
        <div className="p-5 sm:p-6" style={{ borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
          <div className="text-[11px] uppercase tracking-[0.28em] font-bold" style={{ color: C.amber, ...font }}>Flash Cup</div>
          <h2 className="text-xl sm:text-2xl font-bold" style={{ color: C.chalk, ...font }}>{t("tut.title")}</h2>
          <p className="text-sm mt-1" style={{ color: C.mist, ...font }}>{t("tut.subtitle")}</p>
        </div>
        <div className="p-5 sm:p-6 grid sm:grid-cols-2 gap-3 overflow-y-auto">
          {TUTORIAL_CARDS.map(({ id, Icon }) => (
            <div key={id} className="rounded-xl p-4 flex gap-3" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>
              <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: "rgba(242,169,59,0.16)" }}>
                <Icon size={17} color={C.amber} />
              </div>
              <div>
                <div className="text-sm font-bold uppercase tracking-wide" style={{ color: C.chalk, ...font }}>{t(`tut.card.${id}.t`)}</div>
                <p className="text-xs mt-1 leading-relaxed" style={{ color: C.mist, ...font }}>{t(`tut.card.${id}.b`)}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="p-5 sm:p-6" style={{ borderTop: "1px solid rgba(255,255,255,0.08)" }}>
          <button
            onClick={() => { setBusy(true); onDone(); }}
            disabled={busy}
            className="w-full py-3 rounded-lg text-sm font-bold uppercase tracking-wide disabled:opacity-50"
            style={{ background: C.amber, color: C.ink, ...font }}
          >
            {t("tut.start")}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ManagerElectedModal({ teamName, onDismiss, onGoManage }) {
  const { t } = useI18n();
  return (
    <div className="fixed inset-0 z-70 flex items-center justify-center p-4" style={{ background: "rgba(11,20,32,0.80)" }}>
      <div className="w-full max-w-sm rounded-2xl overflow-hidden" style={{ background: C.ink, border: "1px solid rgba(255,255,255,0.12)" }}>
        <div className="p-6 text-center">
          <div className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center mb-3" style={{ background: "rgba(242,169,59,0.18)" }}>
            <ShieldCheck size={26} color={C.amber} />
          </div>
          <h2 className="text-lg font-bold" style={{ color: C.chalk, ...font }}>{t("mgr.title")}</h2>
          <p className="text-sm mt-2 leading-relaxed" style={{ color: C.mist, ...font }}>{t("mgr.body", { team: teamName || "" })}</p>
          <div className="flex flex-col gap-2 mt-5">
            <button onClick={onGoManage} className="w-full py-2.5 rounded-lg text-sm font-bold uppercase tracking-wide" style={{ background: C.amber, color: C.ink, ...font }}>{t("mgr.goManage")}</button>
            <button onClick={onDismiss} className="w-full py-2 rounded-lg text-sm font-semibold" style={{ color: C.mist, ...font }}>{t("mgr.ok")}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* Per-page one-time coach tip. `page` id -> which mascot sticker to show. */
export const PAGE_TIP_STICKER = {
  dashboard: "cheer", training: "plan", team: "star", competitions: "think",
  match: "plan", predictions: "cheer", events: "think", shop: "think", manage: "plan",
};

export function PageTip({ page, onDismiss }) {
  const { t } = useI18n();
  return (
    <div className="fixed bottom-24 md:bottom-4 right-4 z-60 w-[min(92vw,380px)] fl-anim-pop" role="status" aria-live="polite">
      <div
        className="rounded-2xl p-3 flex gap-3 items-start"
        style={{ background: C.ink, border: "1px solid rgba(255,255,255,0.12)", boxShadow: "0 16px 40px rgba(0,0,0,0.45)" }}
      >
        <div className="fl-anim-bob shrink-0 rounded-xl overflow-hidden -mt-1" style={{ border: "2px solid rgba(255,255,255,0.14)" }}>
          <TutorialSticker name={PAGE_TIP_STICKER[page] || "plan"} width={104} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em]" style={{ color: C.amber, ...font }}>{t("pagetip.eyebrow")}</span>
            <button onClick={onDismiss} aria-label={t("pagetip.gotIt")} className="shrink-0 -mr-1 -mt-1 p-1 rounded-md" style={{ color: C.mist }}>
              <X size={14} />
            </button>
          </div>
          <p className="text-[13px] leading-relaxed mt-1" style={{ color: C.chalk, ...font }}>{t(`pagetip.${page}`)}</p>
          <button
            onClick={onDismiss}
            className="mt-2.5 px-3.5 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wide"
            style={{ background: C.amber, color: C.ink, ...font }}
          >
            {t("pagetip.gotIt")}
          </button>
        </div>
      </div>
    </div>
  );
}
