import { useState, useEffect, useRef } from "react";
import { Lock, Mail, Eye, EyeOff, Gift } from "lucide-react";
import { api, setToken } from "../../lib/api";
import { googleEnabled, facebookEnabled, renderGoogleButton, facebookLogin } from "../../lib/oauth";
import backgroundLogin from "../../img_background/background_login.webp";
import logoImg from "../../img_background/logo.webp";
import { C, font, mono, VALID_POSITIONS, normalizeTeam, Badge, PrimaryButton, ErrorNote, SuccessNote, COUNTRIES, flagEmoji } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import { LanguagePicker } from "./LanguagePicker.jsx";
import { pendingRef, setPendingRef } from "./referral.js";
import { useShowcase, TopInfluence, TodayMatches, TrophyShelf, LockedModal, LoginAmbience } from "./LoginShowcase.jsx";

export function AuthScreen({ onAuthed }) {
  const { t } = useI18n();
  const [mode, setMode] = useState("login");
  const [showPass, setShowPass] = useState(false);
  const [teams, setTeams] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [loginForm, setLoginForm] = useState({ email: "", password: "" });
  const [regForm, setRegForm] = useState({ firstName: "", lastName: "", email: "", password: "", teamId: "", position: "", nationality: "" });
  // Invite code: prefilled from an invite link (?ref=), or typed from a shared card.
  const [inviteCode, setInviteCode] = useState(() => pendingRef() || "");
  const [currentSeason, setCurrentSeason] = useState(null);

  // Login-page showcase (top influence, today's matches, trophies). Every item
  // opens a "sign in to see this" dialog; its buttons jump to the form.
  const showcase = useShowcase();
  const [locked, setLocked] = useState(null);
  const formRef = useRef(null);
  const chooseFromLocked = (next) => {
    setLocked(null);
    setMode(next);
    setError("");
    requestAnimationFrame(() => {
      const el = formRef.current;
      if (!el) return;
      if (el.getBoundingClientRect().top < 0 || el.getBoundingClientRect().top > window.innerHeight * 0.5) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      el.querySelector("input")?.focus({ preventScroll: true });
    });
  };

  // Social sign-in. New accounts are created immediately with no team/position;
  // the app then routes them to the OnboardingProfile page (see App()).
  const [oauthBusy, setOauthBusy] = useState(false);
  const googleBtnRef = useRef(null);
  const googleCb = useRef(null);
  const oauthColRef = useRef(null);
  // Width fed to Google's rendered button so it matches the Facebook button.
  const [gsiWidth, setGsiWidth] = useState(280);
  const oauthAvailable = googleEnabled || facebookEnabled;

  useEffect(() => {
    api.listTeams().then(({ teams }) => setTeams(teams)).catch(() => {});
    api.getCurrentSeason().then(({ season }) => setCurrentSeason(season)).catch(() => {});
  }, []);

  const handleOAuthResult = (resp) => {
    if (!resp?.token) return;
    setToken(resp.token);
    onAuthed({ token: resp.token, user: resp.user });
  };

  const onGoogleCredential = async (credential) => {
    setError(""); setOauthBusy(true);
    try {
      handleOAuthResult(await api.googleAuth(credential, pendingRef()));
    } catch (e) {
      setError(e.message || t("auth.oauthFailed"));
    } finally {
      setOauthBusy(false);
    }
  };
  googleCb.current = onGoogleCredential;

  const doFacebook = async () => {
    setError(""); setOauthBusy(true);
    try {
      const accessToken = await facebookLogin();
      handleOAuthResult(await api.facebookAuth(accessToken, pendingRef()));
    } catch (e) {
      setError(e.message || t("auth.oauthFailed"));
    } finally {
      setOauthBusy(false);
    }
  };

  // Keep gsiWidth in sync with the OAuth column's real width.
  useEffect(() => {
    const el = oauthColRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => setGsiWidth(Math.max(200, Math.min(400, Math.round(el.clientWidth))));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mode, oauthAvailable]);

  // (Re)render the official Google button whenever its container or width changes.
  useEffect(() => {
    if (!googleEnabled || !googleBtnRef.current) return;
    renderGoogleButton(googleBtnRef.current, (c) => googleCb.current?.(c), gsiWidth).catch(() => {});
  }, [mode, gsiWidth]);

  const doLogin = async () => {
    setError(""); setBusy(true);
    try {
      const { token, user } = await api.login(loginForm.email, loginForm.password);
      setToken(token);
      onAuthed({ token, user });
    } catch (e) {
      setError(e.message || t("auth.loginFailed"));
    } finally {
      setBusy(false);
    }
  };

  const doRegister = async () => {
    setError(""); setBusy(true);
    try {
      const { token, user, devCode } = await api.register({ ...regForm, nationality: regForm.nationality || undefined, ref: inviteCode.trim() || undefined });
      setToken(token);
      onAuthed({ token, user, devCode });
    } catch (e) {
      setError(e.message || t("auth.registerFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen w-full" style={{
        backgroundImage: `linear-gradient(180deg, rgba(6,10,16,0.55) 0%, rgba(8,24,18,0.62) 45%, rgba(6,10,16,0.92) 100%), url(${backgroundLogin})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundAttachment: "fixed",
      }}>
      <div className="fixed top-2 right-3 lg:right-4 z-40"><LanguagePicker /></div>
      <LoginAmbience />
      <div className="relative z-10 min-h-screen w-full max-w-[1440px] mx-auto flex flex-col lg:flex-row lg:items-start gap-4 lg:gap-10 px-4 sm:px-6 lg:px-10 py-5 lg:py-10">

      {/* DESKTOP showcase: brand, top 5 influence, today's matches, trophies */}
      <div className="hidden lg:flex flex-1 min-w-0 flex-col gap-5">
        <div className="fl-ls-rise flex items-center gap-3">
          <img src={logoImg} alt="Flash Cup" className="w-11 h-11 rounded-lg object-contain" style={{ boxShadow: "0 2px 10px rgba(0,0,0,0.35)" }} />
          <span className="text-lg font-bold uppercase tracking-widest" style={{ color: C.chalk, ...font }}>Flash Cup</span>
        </div>
        <div className="fl-ls-rise" style={{ animationDelay: "60ms" }}>
          <div className="text-xs uppercase tracking-[0.3em] mb-2" style={{ color: C.amber, ...font, fontWeight: 700 }}>
            {currentSeason ? t("auth.seasonN", { n: currentSeason.number }) : "\u00a0"}
            {currentSeason && <span style={{ color: C.mist }}> · {t("ls.now")}</span>}
          </div>
          <h1 className="text-4xl xl:text-5xl font-bold leading-[1.05] mb-3" style={{ color: C.chalk, ...font, textShadow: "0 2px 18px rgba(0,0,0,0.55)" }}>
            {t("auth.h1a")} {t("auth.h1b")} <span className="ls-gold-text">{t("auth.h1c")}</span>
          </h1>
          <p className="text-sm max-w-lg" style={{ color: C.mist, ...font }}>{t("auth.tagline")}</p>
        </div>
        <div className="grid xl:grid-cols-2 gap-5 items-stretch">
          <div className="fl-ls-rise h-full" style={{ animationDelay: "120ms" }}><TopInfluence rows={showcase.influence} onLocked={setLocked} /></div>
          <div className="fl-ls-rise h-full" style={{ animationDelay: "180ms" }}><TodayMatches matches={showcase.matches} onLocked={setLocked} /></div>
        </div>
        <div className="fl-ls-rise" style={{ animationDelay: "240ms" }}><TrophyShelf onLocked={setLocked} /></div>
      </div>

      {/* MOBILE, above the form: headline + a compact trophy strip only */}
      <div className="lg:hidden w-full max-w-md mx-auto flex flex-col gap-3 pt-8">
        <div className="text-center">
          <div className="text-[11px] uppercase tracking-[0.3em]" style={{ color: C.amber, ...font, fontWeight: 700 }}>{currentSeason ? t("auth.seasonN", { n: currentSeason.number }) : "\u00a0"}</div>
          <h1 className="text-2xl font-bold leading-tight" style={{ color: C.chalk, ...font }}>
            {t("auth.h1a")} {t("auth.h1b")} <span className="ls-gold-text">{t("auth.h1c")}</span>
          </h1>
        </div>
        <TrophyShelf onLocked={setLocked} size={46} compact />
      </div>

      <div ref={formRef} className="w-full max-w-md mx-auto lg:mx-0 lg:w-[430px] shrink-0 lg:sticky lg:top-10 scroll-mt-4">
        <div className="ls-form-frame">
        <div className="w-full" style={{ background: `linear-gradient(180deg, #111C2B, ${C.ink} 40%)`, padding: 18, borderRadius: 15, boxShadow: "0 24px 60px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.06)" }}>
          <div className="flex flex-col items-center gap-2 mb-6 mt-1">
            <img src={logoImg} alt="Flash Cup" className="w-16 h-16 rounded-xl object-contain" style={{ boxShadow: "0 4px 16px rgba(0,0,0,0.45)" }} />
            <span className="text-base font-bold uppercase tracking-[0.2em]" style={{ color: C.chalk, ...font }}>Flash Cup</span>
          </div>
          {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}

          <div className="flex gap-1 mb-8 p-1 rounded-lg" style={{ background: "rgba(255,255,255,0.05)" }}>
            <button onClick={() => { setMode("login"); setError(""); }} className="flex-1 py-2.5 rounded-md text-sm font-bold uppercase tracking-wide transition-colors"
              style={{ background: mode === "login" ? C.amber : "transparent", color: mode === "login" ? C.ink : C.mist, ...font }}>
              {t("auth.tabLogin")}
            </button>
            <button onClick={() => { setMode("register"); setError(""); }} className="flex-1 py-2.5 rounded-md text-sm font-bold uppercase tracking-wide transition-colors"
              style={{ background: mode === "register" ? C.amber : "transparent", color: mode === "register" ? C.ink : C.mist, ...font }}>
              {t("auth.tabRegister")}
            </button>
          </div>

          {mode === "forgot" ? (
            <ForgotPassword onAuthed={onAuthed} onBack={() => { setMode("login"); setError(""); }} />
          ) : mode === "login" ? (
            <form className="flex flex-col gap-4" onSubmit={e => { e.preventDefault(); if (!busy && loginForm.email && loginForm.password) doLogin(); }}>
              <div>
                <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("auth.email")}</label>
                <div className="flex items-center gap-2 px-3.5 py-3 rounded-lg" style={{ background: "rgba(255,255,255,0.06)" }}>
                  <Mail size={16} color={C.mist} />
                  <input type="email" autoComplete="email" value={loginForm.email} onChange={e => setLoginForm(f => ({ ...f, email: e.target.value }))} placeholder={t("auth.emailPlaceholder")} className="bg-transparent outline-hidden w-full text-sm" style={{ color: C.chalk, ...font }} />
                </div>
              </div>
              <div>
                <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("auth.password")}</label>
                <div className="flex items-center gap-2 px-3.5 py-3 rounded-lg" style={{ background: "rgba(255,255,255,0.06)" }}>
                  <Lock size={16} color={C.mist} />
                  <input value={loginForm.password} onChange={e => setLoginForm(f => ({ ...f, password: e.target.value }))} autoComplete="current-password" type={showPass ? "text" : "password"} placeholder="••••••••" className="bg-transparent outline-hidden w-full text-sm" style={{ color: C.chalk, ...font }} />
                  <button type="button" onClick={() => setShowPass(s => !s)}>{showPass ? <EyeOff size={16} color={C.mist} /> : <Eye size={16} color={C.mist} />}</button>
                </div>
              </div>
              <PrimaryButton full type="submit" disabled={busy || !loginForm.email || !loginForm.password}>{busy ? t("auth.loginBusy") : t("auth.loginBtn")}</PrimaryButton>
              <button type="button" onClick={() => { setMode("forgot"); setError(""); }} className="text-xs text-center" style={{ color: C.amber, ...font }}>
                {t("auth.forgotLink")}
              </button>
            </form>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("auth.firstName")}</label>
                  <input value={regForm.firstName} onChange={e => setRegForm(f => ({ ...f, firstName: e.target.value }))} placeholder={t("auth.firstNameEg")} className="bg-transparent outline-hidden w-full text-sm px-3.5 py-3 rounded-lg" style={{ background: "rgba(255,255,255,0.06)", color: C.chalk, ...font }} />
                </div>
                <div>
                  <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("auth.lastName")}</label>
                  <input value={regForm.lastName} onChange={e => setRegForm(f => ({ ...f, lastName: e.target.value }))} placeholder={t("auth.lastNameEg")} className="bg-transparent outline-hidden w-full text-sm px-3.5 py-3 rounded-lg" style={{ background: "rgba(255,255,255,0.06)", color: C.chalk, ...font }} />
                </div>
              </div>
              <div>
                <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("auth.email")}</label>
                <div className="flex items-center gap-2 px-3.5 py-3 rounded-lg" style={{ background: "rgba(255,255,255,0.06)" }}>
                  <Mail size={16} color={C.mist} />
                  <input value={regForm.email} onChange={e => setRegForm(f => ({ ...f, email: e.target.value }))} placeholder={t("auth.emailPlaceholder")} className="bg-transparent outline-hidden w-full text-sm" style={{ color: C.chalk, ...font }} />
                </div>
              </div>
              <div>
                <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("auth.passwordMin")}</label>
                <div className="flex items-center gap-2 px-3.5 py-3 rounded-lg" style={{ background: "rgba(255,255,255,0.06)" }}>
                  <Lock size={16} color={C.mist} />
                  <input value={regForm.password} onChange={e => setRegForm(f => ({ ...f, password: e.target.value }))} type="password" placeholder="••••••••" className="bg-transparent outline-hidden w-full text-sm" style={{ color: C.chalk, ...font }} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("auth.fieldPosition")} <span style={{ color: C.amber }}>*</span></label>
                  <select value={regForm.position} onChange={e => setRegForm(f => ({ ...f, position: e.target.value }))}
                    className="w-full text-sm px-3.5 py-3 rounded-lg outline-hidden" style={{ background: "rgba(255,255,255,0.06)", color: C.chalk, ...font }}>
                    <option value="" style={{ color: "#000" }}>{t("auth.choosePosition")}</option>
                    {VALID_POSITIONS.map(p => <option key={p} value={p} style={{ color: "#000" }}>{p} — {t(`pos.${p}`)}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("auth.nationality")}</label>
                  <select value={regForm.nationality} onChange={e => setRegForm(f => ({ ...f, nationality: e.target.value }))}
                    className="w-full text-sm px-3.5 py-3 rounded-lg outline-hidden" style={{ background: "rgba(255,255,255,0.06)", color: C.chalk, ...font }}>
                    <option value="" style={{ color: "#000" }}>—</option>
                    {COUNTRIES.map(([code, name]) => <option key={code} value={code} style={{ color: "#000" }}>{flagEmoji(code)} {name}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs uppercase tracking-widest mb-2 block" style={{ color: C.mist, ...font }}>{t("auth.chooseTeam")} <span style={{ color: C.amber }}>*</span></label>
                <div className="grid grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-1">
                  {teams.map(tm => (
                    <button
                      key={tm.id}
                      onClick={() => setRegForm(f => ({ ...f, teamId: tm.id }))}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left transition-all"
                      style={{
                        background: regForm.teamId === tm.id ? "rgba(242,169,59,0.12)" : "rgba(255,255,255,0.04)",
                        border: `1.5px solid ${regForm.teamId === tm.id ? C.amber : "transparent"}`,
                      }}
                    >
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

              <div>
                <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("auth.inviteCode")}</label>
                <div className="flex items-center gap-2 px-3.5 py-3 rounded-lg" style={{ background: "rgba(255,255,255,0.06)" }}>
                  <Gift size={16} color={C.mist} />
                  <input
                    value={inviteCode}
                    onChange={e => { setInviteCode(e.target.value); setPendingRef(e.target.value); }}
                    placeholder={t("auth.inviteCodeEg")}
                    maxLength={40}
                    autoCapitalize="characters"
                    spellCheck={false}
                    className="bg-transparent outline-hidden w-full text-sm"
                    style={{ color: C.chalk, ...mono }}
                  />
                </div>
              </div>

              <PrimaryButton full disabled={busy || !regForm.teamId || !regForm.position || !regForm.email || regForm.password.length < 8} onClick={doRegister}>
                {busy ? t("auth.registerBusy") : t("auth.registerBtn")}
              </PrimaryButton>
            </div>
          )}

          {oauthAvailable && mode !== "forgot" && (
            <div className="mt-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="flex-1 h-px" style={{ background: "rgba(255,255,255,0.12)" }} />
                <span className="text-[11px] uppercase tracking-[0.2em]" style={{ color: C.mist, ...font }}>{t("auth.or")}</span>
                <div className="flex-1 h-px" style={{ background: "rgba(255,255,255,0.12)" }} />
              </div>

              <div ref={oauthColRef} className="mx-auto w-full max-w-[300px] flex flex-col gap-2.5">
                {googleEnabled && (
                  <div ref={googleBtnRef} className="h-10 w-full flex justify-center overflow-hidden scheme-light" />
                )}
                {facebookEnabled && (
                  <button
                    type="button"
                    onClick={doFacebook}
                    disabled={oauthBusy}
                    className="h-10 w-full flex items-center justify-center gap-2.5 rounded-full text-sm font-medium transition-opacity hover:opacity-95 disabled:opacity-60"
                    style={{ background: "#1877F2", color: "#fff", ...font }}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.97h-1.51c-1.49 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07z"/></svg>
                    {oauthBusy ? t("auth.oauthBusy") : t("auth.continueFacebook")}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
        </div>
      </div>

      {/* MOBILE, below the form: today's matches (2 at most) */}
      <div className="lg:hidden w-full max-w-md mx-auto">
        <TodayMatches matches={showcase.matches} onLocked={setLocked} limit={2} compact />
      </div>
      </div>

      <LockedModal item={locked} onClose={() => setLocked(null)} onChoose={chooseFromLocked} />
    </div>
  );
}

/* ---------------------------------------------------------
   FORGOT / RESET PASSWORD — for email+password accounts. Step 1
   requests a 6-digit code (POST /api/auth/forgot-password),
   step 2 sets the new password (POST /api/auth/reset-password)
   and logs straight in. Rendered from AuthScreen (mode "forgot").
--------------------------------------------------------- */
function ForgotPassword({ onAuthed, onBack }) {
  const { t } = useI18n();
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [pass, setPass] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [devCode, setDevCode] = useState(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setInterval(() => setCooldown(c => (c <= 1 ? 0 : c - 1)), 1000);
    return () => clearInterval(id);
  }, [cooldown]);

  const sendCode = async () => {
    setError(""); setInfo(""); setBusy(true);
    try {
      const r = await api.forgotPassword(email.trim());
      if (r?.devCode) setDevCode(r.devCode);
      setStep(2);
      setInfo(t("fp.sent"));
      setCooldown(60);
    } catch (e) {
      setError(e.message || t("fp.failed"));
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    setError(""); setInfo("");
    if (pass !== confirm) { setError(t("fp.mismatch")); return; }
    setBusy(true);
    try {
      const { token, user } = await api.resetPassword({ email: email.trim(), code: code.trim(), newPassword: pass });
      setToken(token);
      onAuthed({ token, user });
    } catch (e) {
      setError(e.message || t("fp.failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-bold mb-1" style={{ color: C.chalk, ...font }}>{t("fp.title")}</h2>
        <p className="text-sm" style={{ color: C.mist, ...font }}>{step === 1 ? t("fp.step1") : t("fp.step2")}</p>
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}
      {info && step === 2 && <SuccessNote>{info}</SuccessNote>}
      {devCode && (
        <div className="text-xs px-3 py-2 rounded-lg" style={{ background: "rgba(242,169,59,0.12)", color: C.amber, ...mono }}>
          {t("verify.devHint")}: <b>{devCode}</b>
        </div>
      )}

      {step === 1 ? (
        <>
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("auth.email")}</label>
            <div className="flex items-center gap-2 px-3.5 py-3 rounded-lg" style={{ background: "rgba(255,255,255,0.06)" }}>
              <Mail size={16} color={C.mist} />
              <input value={email} onChange={e => setEmail(e.target.value)} placeholder={t("auth.emailPlaceholder")} className="bg-transparent outline-hidden w-full text-sm" style={{ color: C.chalk, ...font }} />
            </div>
          </div>
          <PrimaryButton full disabled={busy || !email.trim()} onClick={sendCode}>
            {busy ? t("fp.sending") : t("fp.send")}
          </PrimaryButton>
        </>
      ) : (
        <>
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("fp.codeLabel")}</label>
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
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("fp.newPass")}</label>
            <div className="flex items-center gap-2 px-3.5 py-3 rounded-lg" style={{ background: "rgba(255,255,255,0.06)" }}>
              <Lock size={16} color={C.mist} />
              <input value={pass} onChange={e => setPass(e.target.value)} type={showPass ? "text" : "password"} placeholder="••••••••" className="bg-transparent outline-hidden w-full text-sm" style={{ color: C.chalk, ...font }} />
              <button type="button" onClick={() => setShowPass(s => !s)}>{showPass ? <EyeOff size={16} color={C.mist} /> : <Eye size={16} color={C.mist} />}</button>
            </div>
          </div>
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("fp.confirm")}</label>
            <div className="flex items-center gap-2 px-3.5 py-3 rounded-lg" style={{ background: "rgba(255,255,255,0.06)" }}>
              <Lock size={16} color={C.mist} />
              <input value={confirm} onChange={e => setConfirm(e.target.value)} type={showPass ? "text" : "password"} placeholder="••••••••" className="bg-transparent outline-hidden w-full text-sm" style={{ color: C.chalk, ...font }} />
            </div>
          </div>
          <PrimaryButton full disabled={busy || code.length !== 6 || pass.length < 8 || !confirm} onClick={submit}>
            {busy ? t("fp.submitting") : t("fp.submit")}
          </PrimaryButton>
          <button onClick={sendCode} disabled={busy || cooldown > 0} className="text-xs text-center disabled:opacity-50" style={{ color: C.amber, ...font }}>
            {cooldown > 0 ? t("fp.resendIn", { s: cooldown }) : t("fp.resend")}
          </button>
        </>
      )}

      <button onClick={onBack} className="text-xs text-center" style={{ color: C.mist, ...font }}>
        {t("fp.back")}
      </button>
    </div>
  );
}
