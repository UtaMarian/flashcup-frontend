import { useState, useEffect } from "react";
import { api } from "../../lib/api";
import backgroundLogin from "../../img_background/background_login.webp";
import logoImg from "../../img_background/logo.webp";
import { C, font, VALID_POSITIONS, normalizeTeam, Badge, PrimaryButton, ErrorNote, COUNTRIES, flagEmoji } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import { LanguagePicker } from "./LanguagePicker.jsx";

/* ---------------------------------------------------------
   ONBOARDING PROFILE — social sign-in accounts land here until
   they pick the mandatory team + on-field position (POST
   /api/auth/complete-profile). Gated in App() below.
--------------------------------------------------------- */
export function OnboardingProfile({ user, onDone, onLogout }) {
  const { t } = useI18n();
  const [teams, setTeams] = useState([]);
  const [form, setForm] = useState({ teamId: "", position: "", nationality: user?.nationality || "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.listTeams().then(({ teams }) => setTeams(teams)).catch(() => {});
  }, []);

  const submit = async () => {
    setError(""); setBusy(true);
    try {
      const { user: updated } = await api.completeProfile({
        teamId: form.teamId,
        position: form.position,
        nationality: form.nationality || undefined,
      });
      onDone(updated);
    } catch (e) {
      setError(e.message || t("auth.registerFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-6" style={{
        backgroundImage: `linear-gradient(160deg, rgba(10,42,28,0.55), rgba(11,20,32,0.85)), url(${backgroundLogin})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}>
      <div className="fixed top-2 right-3 lg:right-4 z-40"><LanguagePicker /></div>
      <div className="w-full max-w-md" style={{ background: C.ink, padding: 16, borderRadius: 12 }}>
        <div className="flex flex-col items-center gap-2 mb-5">
          <img src={logoImg} alt="Flash Cup" className="w-14 h-14 rounded-xl object-contain" style={{ boxShadow: "0 4px 16px rgba(0,0,0,0.45)" }} />
          <span className="text-base font-bold uppercase tracking-[0.2em]" style={{ color: C.chalk, ...font }}>Flash Cup</span>
        </div>

        <h2 className="text-lg font-bold mb-1" style={{ color: C.chalk, ...font }}>{t("onb.title")}</h2>
        <p className="text-sm mb-5" style={{ color: C.mist, ...font }}>{t("onb.subtitle")}</p>

        {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}

        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("auth.fieldPosition")} <span style={{ color: C.amber }}>*</span></label>
              <select value={form.position} onChange={e => setForm(f => ({ ...f, position: e.target.value }))}
                className="w-full text-sm px-3.5 py-3 rounded-lg outline-hidden" style={{ background: "rgba(255,255,255,0.06)", color: C.chalk, ...font }}>
                <option value="" style={{ color: "#000" }}>{t("auth.choosePosition")}</option>
                {VALID_POSITIONS.map(p => <option key={p} value={p} style={{ color: "#000" }}>{p} — {t(`pos.${p}`)}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("auth.nationality")}</label>
              <select value={form.nationality} onChange={e => setForm(f => ({ ...f, nationality: e.target.value }))}
                className="w-full text-sm px-3.5 py-3 rounded-lg outline-hidden" style={{ background: "rgba(255,255,255,0.06)", color: C.chalk, ...font }}>
                <option value="" style={{ color: "#000" }}>—</option>
                {COUNTRIES.map(([code, name]) => <option key={code} value={code} style={{ color: "#000" }}>{flagEmoji(code)} {name}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs uppercase tracking-widest mb-2 block" style={{ color: C.mist, ...font }}>{t("auth.chooseTeam")} <span style={{ color: C.amber }}>*</span></label>
            <div className="grid grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
              {teams.map(tm => (
                <button key={tm.id} onClick={() => setForm(f => ({ ...f, teamId: tm.id }))}
                  className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left transition-all"
                  style={{ background: form.teamId === tm.id ? "rgba(242,169,59,0.12)" : "rgba(255,255,255,0.04)", border: `1.5px solid ${form.teamId === tm.id ? C.amber : "transparent"}` }}>
                  <Badge team={normalizeTeam(tm)} size={28} />
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate" style={{ color: C.chalk, ...font }}>{tm.name}</div>
                    <div className="text-[10px]" style={{ color: C.mist, ...font }}>{tm.league?.name || t("dash.noLeague")} · {tm._count?.players ?? 0}/30</div>
                  </div>
                </button>
              ))}
              {teams.length === 0 && <span className="text-xs col-span-2" style={{ color: C.mist, ...font }}>{t("auth.loadingTeams")}</span>}
            </div>
            <p className="text-[11px] mt-1.5" style={{ color: C.mist, ...font }}>{t("auth.teamRequired")}</p>
          </div>

          <PrimaryButton full disabled={busy || !form.teamId || !form.position} onClick={submit}>
            {busy ? t("auth.registerBusy") : t("onb.submit")}
          </PrimaryButton>
          <button onClick={onLogout} className="text-xs text-center" style={{ color: C.mist, ...font }}>
            {t("menu.logout")}
          </button>
        </div>
      </div>
    </div>
  );
}
