import { useState, useEffect } from "react";
import { api } from "../../lib/api";
import backgroundLogin from "../../img_background/background_login.webp";
import logoImg from "../../img_background/logo.webp";
import { C, font, mono, PrimaryButton, ErrorNote, SuccessNote } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import { LanguagePicker } from "./LanguagePicker.jsx";

/* ---------------------------------------------------------
   VERIFY EMAIL — email/password accounts land here until they
   confirm the 6-digit code emailed to them (POST
   /api/auth/verify-email). Gated in App() below. Social
   accounts skip this (provider already verified the address).
--------------------------------------------------------- */
export function VerifyEmail({ user, initialDevCode, onVerified, onLogout }) {
  const { t } = useI18n();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [devCode, setDevCode] = useState(initialDevCode || null);
  const [cooldown, setCooldown] = useState(60);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setInterval(() => setCooldown(c => (c <= 1 ? 0 : c - 1)), 1000);
    return () => clearInterval(id);
  }, [cooldown]);

  const submit = async () => {
    setError(""); setInfo(""); setBusy(true);
    try {
      const { user: updated } = await api.verifyEmail(code.trim());
      onVerified(updated);
    } catch (e) {
      setError(e.message || t("verify.failed"));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setError(""); setInfo(""); setBusy(true);
    try {
      const r = await api.resendVerification();
      if (r?.devCode) setDevCode(r.devCode);
      setInfo(t("verify.resent"));
      setCooldown(60);
    } catch (e) {
      setError(e.message || t("verify.failed"));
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

        <h2 className="text-lg font-bold mb-1" style={{ color: C.chalk, ...font }}>{t("verify.title")}</h2>
        <p className="text-sm mb-5" style={{ color: C.mist, ...font }}>
          {t("verify.subtitle")} <b style={{ color: C.chalk }}>{user?.email}</b>
        </p>

        {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
        {info && <div className="mb-4"><SuccessNote>{info}</SuccessNote></div>}
        {devCode && (
          <div className="mb-4 text-xs px-3 py-2 rounded-lg" style={{ background: "rgba(242,169,59,0.12)", color: C.amber, ...mono }}>
            {t("verify.devHint")}: <b>{devCode}</b>
          </div>
        )}

        <div className="flex flex-col gap-4">
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("verify.codeLabel")}</label>
            <input
              value={code}
              onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="••••••"
              className="w-full text-center text-2xl font-bold tracking-[0.5em] px-3.5 py-3 rounded-lg outline-hidden"
              style={{ background: "rgba(255,255,255,0.06)", color: C.chalk, ...mono }}
            />
          </div>

          <PrimaryButton full disabled={busy || code.length !== 6} onClick={submit}>
            {busy ? t("verify.busy") : t("verify.submit")}
          </PrimaryButton>

          <button
            onClick={resend}
            disabled={busy || cooldown > 0}
            className="text-xs text-center disabled:opacity-50"
            style={{ color: C.amber, ...font }}
          >
            {cooldown > 0 ? t("verify.resendIn", { s: cooldown }) : t("verify.resend")}
          </button>
          <button onClick={onLogout} className="text-xs text-center" style={{ color: C.mist, ...font }}>
            {t("menu.logout")}
          </button>
        </div>
      </div>
    </div>
  );
}
