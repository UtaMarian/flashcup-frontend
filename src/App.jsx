import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { Dumbbell, Users, Trophy, User, LogOut, Menu, ShoppingCart, ChevronRight, Zap, Lock, Mail, Eye, EyeOff, Play, Check, X, AlertTriangle, Crown, TrendingUp, ShieldCheck, Swords, Newspaper, MessageCircle, UserX, UserPlus, Target, ArrowRightLeft, Vote, ThumbsUp, ThumbsDown, Trash2, Send, ArrowUpRight, Medal, Megaphone, Sparkles, Clock, Globe, Gift, Ticket, Coins, GripVertical, UserMinus } from "lucide-react";
import MissionsCard from "./Missions.jsx";
import { AchievementSpotlight } from "./Achievements.jsx";
import { AuthorityCard } from "./Authority.jsx";

import { setVisibleInterval } from "./lib/poll";
import { api, getToken, setToken } from "./lib/api";
import { forgetPushOnLogout, refreshPushSubscription } from "./lib/push";
import PushSettingsCard from "./PushSettings.jsx";
import { googleEnabled, facebookEnabled, renderGoogleButton, facebookLogin } from "./lib/oauth";
import backgroundLogin from "./img_background/background_login.webp";
import backgroundApp from "./img_background/background_app.webp";
import logoImg from "./img_background/logo.webp";
import { C, font, mono, VALID_POSITIONS, PositionBadge, orderSquad, RoleBadge, initials, normalizeTeam, fmtDate, fmtDateShort, Badge, Bar, Pill, Card, SectionTitle, PrimaryButton, GhostButton, ErrorNote, SuccessNote, EnergyPill, ModalShell, fmtCompact, fmtExact, postFont, COUNTRIES, flagEmoji, FlagIcon, FlagPill, RESOURCE_ICON, ResourceIcon, IconStat, TROPHY_META, LEVELUP_ART, CoverHeader, LeagueLinkEyebrow, Tabs, TabSwap, COVERS, LoginSignal, MvpLigaTrophy, Loader, Skeleton, SkeletonRows, SkeletonPost, TeamLink, useCountdown, eventMeta, eventLabel, eventLinkLabel, EVENTS_PAGE_COVER, TutorialSticker, Jersey, PitchFormation, dailyGiftFor, LevelBadge, BallIcon, GoalsBadge, InfluenceIcon, MvpBadge, MvpIcon } from "./ui.jsx";
import { useI18n, LANGS } from "./i18n.jsx";
import { useCountUp, DUR, useReducedMotion } from "./lib/motion";




// Code-split: these are secondary screens (not the auth/dashboard critical
// path), so most users shouldn't pay for their bundle weight on every load.
// Named exports need the `.then(m => ({ default: m.X }))` shape since
// React.lazy only resolves a module's `default`.
const Stadium = React.lazy(() => import("./Stadium.jsx"));
const PlayerMatches = React.lazy(() => import("./Stadium.jsx").then(m => ({ default: m.PlayerMatches })));
const ClubPage = React.lazy(() => import("./ProfilePages.jsx").then(m => ({ default: m.ClubPage })));
const PlayerProfilePage = React.lazy(() => import("./ProfilePages.jsx").then(m => ({ default: m.PlayerProfilePage })));
const TrophyCase = React.lazy(() => import("./ProfilePages.jsx").then(m => ({ default: m.TrophyCase })));
const SeasonHistoryTable = React.lazy(() => import("./ProfilePages.jsx").then(m => ({ default: m.SeasonHistoryTable })));
const SocialPage = React.lazy(() => import("./Social.jsx"));
const ContactPage = React.lazy(() => import("./SupportPages.jsx").then(m => ({ default: m.ContactPage })));
const LegalPage = React.lazy(() => import("./SupportPages.jsx").then(m => ({ default: m.LegalPage })));
const ChangelogPage = React.lazy(() => import("./SupportPages.jsx").then(m => ({ default: m.ChangelogPage })));
const Predictions = React.lazy(() => import("./Predictions.jsx"));
// Full-screen admin dashboard (BoardUI). Lazy: its code and stylesheet only
// load for admins who open it. Deep links use #/admin/<section>.
const AdminApp = React.lazy(() => import("./admin/AdminApp.jsx"));
const isAdminHash = () => window.location.hash === "#/admin" || window.location.hash.startsWith("#/admin/");
const Lineup = React.lazy(() => import("./Lineup.jsx"));
const TransferHub = React.lazy(() => import("./TransferHub.jsx"));
const MyCardEditor = React.lazy(() => import("./PlayerCard.jsx").then(m => ({ default: m.MyCardEditor })));
const Training = React.lazy(() => import("./TrainingPage.jsx"));
const Shop = React.lazy(() => import("./ShopPage.jsx"));
const Competitions = React.lazy(() => import("./CompetitionsPage.jsx"));


/* ---------------------------------------------------------
   AUTH SCREEN — wired to POST /api/auth/login & /register
--------------------------------------------------------- */
/* Referral link — a visitor arriving at `?ref=CODE` has that code stashed so it
   survives the OAuth redirect, and is attached to the next sign-up. */
function pendingRef() {
  try { return localStorage.getItem("fl_ref") || undefined; } catch { return undefined; }
}
function captureRefFromUrl() {
  try {
    const code = new URLSearchParams(window.location.search).get("ref");
    if (code) {
      localStorage.setItem("fl_ref", code.trim().slice(0, 40));
      const url = new URL(window.location.href);
      url.searchParams.delete("ref");
      window.history.replaceState({}, "", url.pathname + url.search + url.hash);
    }
  } catch { /* ignore */ }
}
function clearPendingRef() {
  try { localStorage.removeItem("fl_ref"); } catch { /* ignore */ }
}

function AuthScreen({ onAuthed }) {
  const { t } = useI18n();
  const [mode, setMode] = useState("login");
  const [showPass, setShowPass] = useState(false);
  const [teams, setTeams] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [loginForm, setLoginForm] = useState({ email: "", password: "" });
  const [regForm, setRegForm] = useState({ firstName: "", lastName: "", email: "", password: "", teamId: "", position: "", nationality: "" });
  const [currentSeason, setCurrentSeason] = useState(null);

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
      const { token, user, devCode } = await api.register({ ...regForm, nationality: regForm.nationality || undefined, ref: pendingRef() });
      setToken(token);
      onAuthed({ token, user, devCode });
    } catch (e) {
      setError(e.message || t("auth.registerFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex" style={{
        backgroundImage: `linear-gradient(160deg, rgba(10,42,28,0.55), rgba(11,20,32,0.85)), url(${backgroundLogin})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}>
      <div className="hidden lg:flex lg:w-[42%] flex-col justify-between p-12 relative overflow-hidden" >
        <div className="absolute inset-0 opacity-[0.06]" style={{ backgroundImage: "repeating-linear-gradient(0deg, transparent, transparent 38px, #FFFFFF 38px, #FFFFFF 39px)" }} />
        <div className="relative z-10 flex items-center gap-3">
          <img src={logoImg} alt="Flash Cup" className="w-11 h-11 rounded-lg object-contain" style={{ boxShadow: "0 2px 10px rgba(0,0,0,0.35)" }} />
          <span className="text-lg font-bold uppercase tracking-widest" style={{ color: C.chalk, ...font }}>Flash Cup</span>
        </div>
        <div className="relative z-10">
          <div className="text-xs uppercase tracking-[0.3em] mb-3" style={{ color: C.amber, ...font, fontWeight: 700 }}>{currentSeason ? t("auth.seasonN", { n: currentSeason.number }) : " "}</div>
          <h1 className="text-5xl font-bold leading-[1.05] mb-6" style={{ color: C.chalk, ...font }}>
            {t("auth.h1a")}<br />{t("auth.h1b")}<br />{t("auth.h1c")}
          </h1>
          <p className="text-sm max-w-sm" style={{ color: C.mist, ...font }}>
            {t("auth.tagline")}
          </p>
        </div>
        <div className="relative z-10 flex gap-8" style={mono}>
          <div><div className="text-2xl font-bold" style={{ color: C.chalk }}>{teams.length}</div><div className="text-xs" style={{ color: C.mist }}>{t("auth.teams")}</div></div>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md" style={{ background: C.ink, padding:10, borderRadius:10 }}>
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
            <div className="flex flex-col gap-4">
              <div>
                <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("auth.email")}</label>
                <div className="flex items-center gap-2 px-3.5 py-3 rounded-lg" style={{ background: "rgba(255,255,255,0.06)" }}>
                  <Mail size={16} color={C.mist} />
                  <input value={loginForm.email} onChange={e => setLoginForm(f => ({ ...f, email: e.target.value }))} placeholder={t("auth.emailPlaceholder")} className="bg-transparent outline-hidden w-full text-sm" style={{ color: C.chalk, ...font }} />
                </div>
              </div>
              <div>
                <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("auth.password")}</label>
                <div className="flex items-center gap-2 px-3.5 py-3 rounded-lg" style={{ background: "rgba(255,255,255,0.06)" }}>
                  <Lock size={16} color={C.mist} />
                  <input value={loginForm.password} onChange={e => setLoginForm(f => ({ ...f, password: e.target.value }))} type={showPass ? "text" : "password"} placeholder="••••••••" className="bg-transparent outline-hidden w-full text-sm" style={{ color: C.chalk, ...font }} />
                  <button onClick={() => setShowPass(s => !s)}>{showPass ? <EyeOff size={16} color={C.mist} /> : <Eye size={16} color={C.mist} />}</button>
                </div>
              </div>
              <PrimaryButton full disabled={busy || !loginForm.email || !loginForm.password} onClick={doLogin}>{busy ? t("auth.loginBusy") : t("auth.loginBtn")}</PrimaryButton>
              <button onClick={() => { setMode("forgot"); setError(""); }} className="text-xs text-center" style={{ color: C.amber, ...font }}>
                {t("auth.forgotLink")}
              </button>
            </div>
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
  );
}

/* ---------------------------------------------------------
   VERIFY EMAIL — email/password accounts land here until they
   confirm the 6-digit code emailed to them (POST
   /api/auth/verify-email). Gated in App() below. Social
   accounts skip this (provider already verified the address).
--------------------------------------------------------- */
function VerifyEmail({ user, initialDevCode, onVerified, onLogout }) {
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

/* ---------------------------------------------------------
   ONBOARDING PROFILE — social sign-in accounts land here until
   they pick the mandatory team + on-field position (POST
   /api/auth/complete-profile). Gated in App() below.
--------------------------------------------------------- */
function OnboardingProfile({ user, onDone, onLogout }) {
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

/* ---------------------------------------------------------
   SHELL (sidebar + topbar)
--------------------------------------------------------- */
/** One resource readout inside the topbar wallet cluster. `value` is the raw
 *  number — it rolls up/down with a count animation on change. `gain` (a
 *  { amount, key } object) briefly floats a "+N" (or red "−N" for a spend)
 *  above the readout and pops the icon whenever the resource changes
 *  (predictions, rewards, gift, shop purchases, level-up…). The "+N" is
 *  rendered fixed-position (anchored to the icon's rect) so the wallet
 *  cluster's `overflow-hidden` can't clip it. */
function WalletStat({ cell, value, format = fmtCompact, title, onClick, active, gain, badge }) {
  const Tag = onClick ? "button" : "div";
  const iconRef = useRef(null);
  const [pos, setPos] = useState(null);
  const animatedValue = useCountUp(value, { duration: DUR.slow });
  useEffect(() => {
    if (!gain || !iconRef.current) { setPos(null); return; }
    const r = iconRef.current.getBoundingClientRect();
    setPos({ left: r.left + r.width / 2, top: r.top });
    const t = setTimeout(() => setPos(null), 1500);
    return () => clearTimeout(t);
  }, [gain?.key]);
  const isLoss = gain && gain.amount < 0;
  return (
    <Tag
      onClick={onClick}
      title={title}
      className={`relative flex items-center gap-1.5 px-2.5 md:px-3 ${badge ? "py-1" : "py-2"} transition-colors`}
      style={{ background: active ? "rgba(242,169,59,0.14)" : "transparent" }}
    >
      <span ref={iconRef} className={`inline-flex ${gain && !isLoss ? "fl-anim-coin" : ""}`}>
        {badge || <ResourceIcon cell={cell} size={cell.wide ? 17 : 19} />}
      </span>
      {!badge && <span className="text-sm font-bold tabular-nums" style={{ color: C.chalk, ...mono }}>{format(Math.round(animatedValue))}</span>}
      {gain && pos && (
        <span
          key={gain.key}
          className="fl-anim-rise pointer-events-none fixed text-xs font-bold tabular-nums whitespace-nowrap"
          style={{ left: pos.left, top: pos.top, transform: "translate(-50%,-100%)", zIndex: 60, color: isLoss ? "#E88B7D" : C.amber, textShadow: "0 1px 4px rgba(0,0,0,0.6)", ...mono }}
        >
          {isLoss ? "−" : "+"}{fmtCompact(Math.abs(gain.amount))}
        </span>
      )}
    </Tag>
  );
}

function Shell({ role, page, setPage, children, team, user, progression, onLogout, onOpenClub, unreadDM }) {
  const { t, lang, setLang } = useI18n();
  const [navOpen, setNavOpen] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  useEffect(() => { setUserMenu(false); }, [page]);

  const dmCount = unreadDM?.count || 0;
  const friendReq = unreadDM?.friendRequests || 0;

  // Daily gift is a manual claim from the Shop — show a "ready" cue in the navbar.
  const giftLastAt = user.lastDailyGiftAt ? new Date(user.lastDailyGiftAt).getTime() : 0;
  const giftAvailableAt = giftLastAt ? giftLastAt + 86400000 : 0;
  const giftReady = Date.now() >= giftAvailableAt;
  const giftCd = useCountdown(giftReady ? null : new Date(giftAvailableAt).toISOString());

  const lvl = progression?.level ?? user.level;
  // Admin-editable level economy, for the daily-gift preview below.
  const [economy, setEconomy] = useState(null);
  useEffect(() => { api.economy().then(setEconomy).catch(() => {}); }, []);

  // Flash a "+N"/"−N" over the cash / tokens / level readouts whenever they
  // change (predictions, rewards, daily gift, shop purchases & refunds,
  // level-up…). Both increases and decreases trigger it, so spending is as
  // visible as collecting.
  const prevWallet = useRef({ cash: user.cash, tokens: user.tokens, level: lvl });
  const [walletGain, setWalletGain] = useState({ cash: null, tokens: null, level: null });
  useEffect(() => {
    const prev = prevWallet.current;
    const next = {};
    if (user.cash !== prev.cash) next.cash = { amount: user.cash - prev.cash, key: Date.now() };
    if (user.tokens !== prev.tokens) next.tokens = { amount: user.tokens - prev.tokens, key: Date.now() + 1 };
    if (lvl !== prev.level) next.level = { amount: lvl - prev.level, key: Date.now() + 2 };
    prevWallet.current = { cash: user.cash, tokens: user.tokens, level: lvl };
    if (!next.cash && !next.tokens && !next.level) return;
    setWalletGain(g => ({ ...g, ...next }));
    const timers = [];
    if (next.cash) timers.push(setTimeout(() => setWalletGain(g => ({ ...g, cash: null })), 1600));
    if (next.tokens) timers.push(setTimeout(() => setWalletGain(g => ({ ...g, tokens: null })), 1600));
    if (next.level) timers.push(setTimeout(() => setWalletGain(g => ({ ...g, level: null })), 1600));
    return () => timers.forEach(clearTimeout);
  }, [user.cash, user.tokens, lvl]);

  const navByRole = {
    player: [
      { id: "dashboard", label: t("nav.dashboard"), icon: TrendingUp },
      { id: "training", label: t("nav.training"), icon: Dumbbell },
      { id: "predictions", label: t("nav.predictions"), icon: Target },
      { id: "match", label: t("nav.match"), icon: Play },
      { id: "competitions", label: t("nav.competitions"), icon: Trophy },
      { id: "team", label: t("nav.team"), icon: Users },
      { id: "events", label: t("nav.events"), icon: Sparkles },
      { id: "profile", label: t("nav.profile"), icon: User },
      { id: "friends", label: t("nav.friends"), icon: UserPlus },
    ],
    manager: [
      { id: "dashboard", label: t("nav.dashboard"), icon: TrendingUp },
      { id: "training", label: t("nav.training"), icon: Dumbbell },
      { id: "predictions", label: t("nav.predictions"), icon: Target },
      { id: "match", label: t("nav.match"), icon: Play },
      { id: "competitions", label: t("nav.competitions"), icon: Trophy },
      { id: "team", label: t("nav.team"), icon: Users },
      { id: "events", label: t("nav.events"), icon: Sparkles },
      { id: "profile", label: t("nav.profile"), icon: User },
      { id: "friends", label: t("nav.friends"), icon: UserPlus },
      { id: "manage", label: t("nav.manage"), icon: ShieldCheck },
    ],
    admin: [
      { id: "dashboard", label: t("nav.dashboard"), icon: TrendingUp },
      { id: "training", label: t("nav.training"), icon: Dumbbell },
      { id: "predictions", label: t("nav.predictions"), icon: Target },
      { id: "match", label: t("nav.match"), icon: Play },
      { id: "competitions", label: t("nav.competitions"), icon: Trophy },
      { id: "team", label: t("nav.team"), icon: Users },
      { id: "events", label: t("nav.events"), icon: Sparkles },
      { id: "profile", label: t("nav.profile"), icon: User },
      { id: "friends", label: t("nav.friends"), icon: UserPlus },
      { id: "admin", label: t("nav.admin"), icon: Crown },
    ],
  };
  const items = navByRole[role] || navByRole.player;
  const PAGE_LABELS = {
    shop: t("page.shop"), stadium: t("page.stadium"), club: t("page.club"), playerProfile: t("page.playerProfile"),
    contact: t("page.contact"), privacy: t("page.privacy"), terms: t("page.terms"), updates: t("page.updates"),
    chat: t("page.chat"),
  };
  const pageLabel = items.find(i => i.id === page)?.label || PAGE_LABELS[page] || "";

  // Close the mobile drawer on navigation, and lock body scroll while it's open.
  useEffect(() => { setNavOpen(false); }, [page]);
  // Land at the top of the new page instead of wherever the previous one left
  // the scroll position (e.g. jumping from a long Competitions table).
  useEffect(() => { window.scrollTo(0, 0); }, [page]);
  useEffect(() => {
    if (!navOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [navOpen]);

  const sidebarBg = {
    backgroundImage: `linear-gradient(180deg, rgba(11,20,32,0.9), rgba(11,20,32,0.96)), url(${backgroundApp})`,
    backgroundSize: "cover",
    backgroundPosition: "center",
  };

  const sidebarInner = (
    <>
      <div className="flex items-center gap-2.5 px-6 py-6">
        <img src={logoImg} alt="Flash Cup" className="w-9 h-9 rounded-lg object-contain shrink-0" style={{ boxShadow: "0 2px 8px rgba(0,0,0,0.3)" }} />
        <span className="text-sm font-bold uppercase tracking-widest" style={{ color: C.chalk, ...font }}>Flash Cup</span>
      </div>

      <button
        onClick={() => team && onOpenClub(team.id)}
        disabled={!team}
        className="mx-4 mb-4 p-3 rounded-lg flex items-center gap-3 text-left disabled:cursor-default"
        style={{ background: "rgba(255,255,255,0.05)" }}
      >
        <Badge team={team} size={36} />
        <div className="min-w-0">
          <div className="text-sm font-bold truncate" style={{ color: C.chalk, ...font }}>{team ? team.name : t("sidebar.noTeam")}</div>
          <div className="text-[11px] truncate" style={{ color: C.mist, ...font }}>{team?.league?.name || "—"}</div>
        </div>
      </button>

      <nav className="flex-1 px-3 flex flex-col gap-1">
        {items.map(it => {
          const Icon = it.icon;
          const active = page === it.id;
          return (
            <button
              key={it.id}
              onClick={() => setPage(it.id)}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-colors"
              style={{ background: active ? "rgba(242,169,59,0.14)" : "transparent", color: active ? C.amber : C.mist, ...font }}
            >
              <Icon size={17} />
              {it.label}
              {it.id === "friends" && friendReq > 0 && (
                <span className="ml-auto min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center text-[10px] font-bold" style={{ background: C.amber, color: C.ink, ...mono }}>
                  {friendReq > 9 ? "9+" : friendReq}
                </span>
              )}
              {active && <ChevronRight size={14} className={it.id === "friends" && friendReq > 0 ? "" : "ml-auto"} />}
            </button>
          );
        })}
      </nav>

      <div className="px-4 pb-4 pt-2" style={{ borderTop: `1px solid ${C.lineDark}` }}>
        <div className="text-xs font-semibold mb-2 px-1 truncate" style={{ color: C.chalk, ...font }}>{user.firstName} {user.lastName}</div>
        <button
          onClick={() => setPage("contact")}
          className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-semibold w-full transition-colors"
          style={{ background: page === "contact" ? "rgba(242,169,59,0.14)" : "rgba(255,255,255,0.05)", color: page === "contact" ? C.amber : C.mist, ...font }}
        >
          <Mail size={16} /> {t("sidebar.contact")}
        </button>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-2 px-1">
          <button
            onClick={() => setPage("updates")}
            className="text-[11px] font-semibold transition-colors"
            style={{ color: page === "updates" ? C.amber : C.slate, ...font }}
          >
            {t("sidebar.updates")}
          </button>
          <span className="w-1 h-1 rounded-full" style={{ background: C.slate }} />
          <button
            onClick={() => setPage("privacy")}
            className="text-[11px] font-semibold transition-colors"
            style={{ color: page === "privacy" ? C.amber : C.slate, ...font }}
          >
            {t("sidebar.privacy")}
          </button>
          <span className="w-1 h-1 rounded-full" style={{ background: C.slate }} />
          <button
            onClick={() => setPage("terms")}
            className="text-[11px] font-semibold transition-colors"
            style={{ color: page === "terms" ? C.amber : C.slate, ...font }}
          >
            {t("sidebar.terms")}
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className="min-h-screen flex" style={{ background: C.chalk }}>
      {/* Desktop sidebar — static, ≥ md */}
      <aside className="w-64 shrink-0 hidden md:flex flex-col" style={sidebarBg}>
        {sidebarInner}
      </aside>

      {/* Mobile slide-in drawer — < md */}
      {navOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0" style={{ background: "rgba(11,20,32,0.55)" }} onClick={() => setNavOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] flex flex-col overflow-y-auto" style={sidebarBg}>
            <button
              onClick={() => setNavOpen(false)}
              aria-label="Închide meniul"
              className="absolute top-4 right-4 z-10 p-1.5 rounded-md"
              style={{ background: "rgba(255,255,255,0.10)", color: C.chalk }}
            >
              <X size={18} />
            </button>
            {sidebarInner}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header
          className="sticky top-0 z-30 flex items-center gap-3 px-4 md:px-8 py-2.5 md:py-3"
          style={{
            background: "linear-gradient(90deg, #0B1420 0%, #10241A 52%, #0B1420 100%)",
            borderBottom: "1px solid rgba(255,255,255,0.07)",
          }}
        >
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => setNavOpen(true)}
              aria-label="Deschide meniul"
              className="md:hidden shrink-0 p-1.5 rounded-md"
              style={{ background: "rgba(255,255,255,0.10)", color: C.chalk }}
            >
              <Menu size={20} />
            </button>
            <div className="md:hidden flex items-center gap-2">
              <img src={logoImg} alt="Flash Cup" className="w-6 h-6 rounded-sm object-contain" />
              <span className="text-sm font-bold" style={{ color: C.chalk, ...font }}>Flash Cup</span>
            </div>
            <div className="hidden md:flex items-center gap-2.5">
              <RoleBadge role={user.role} />
              {pageLabel && (
                <>
                  <span className="w-1 h-1 rounded-full" style={{ background: C.mist }} />
                  <span className="text-sm font-bold" style={{ color: C.chalk, ...font }}>{pageLabel}</span>
                </>
              )}
            </div>
          </div>

          {/* LEFT — resources: cash / tokens / level / energy / daily bonus, one grouped control */}
          <div className="flex items-center min-w-0 -mx-4 px-4 md:mx-0 md:px-0 overflow-x-auto md:overflow-visible scrollbar-none [&::-webkit-scrollbar]:hidden">
            <div
              className="flex items-center rounded-xl overflow-hidden shrink-0"
              style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.09)" }}
            >
              <WalletStat cell={RESOURCE_ICON.CASH} value={user.cash} title={`Bani: ${fmtExact(user.cash)} — apasă pentru Magazin`} onClick={() => setPage("shop")} active={page === "shop"} gain={walletGain.cash} />
              <div className="w-px self-stretch my-2" style={{ background: "rgba(255,255,255,0.12)" }} />
              <WalletStat cell={RESOURCE_ICON.TOKENS} value={user.tokens} title={`Tokens: ${fmtExact(user.tokens)}`} gain={walletGain.tokens} />
              <div className="w-px self-stretch my-2" style={{ background: "rgba(255,255,255,0.12)" }} />
              <WalletStat cell={RESOURCE_ICON.LEVEL} value={lvl} format={(n) => n} title={`Nivel jucător: ${lvl}`} gain={walletGain.level} badge={<LevelBadge level={lvl} size={28} color={C.chalk} title={`Nivel jucător: ${lvl}`} />} />
              <div className="w-px self-stretch my-2" style={{ background: "rgba(255,255,255,0.12)" }} />
              <EnergyPill energy={user.energy} lastEnergyRegenAt={user.lastEnergyRegenAt} tone="dark" bare />
              <div className="w-px self-stretch my-2" style={{ background: "rgba(255,255,255,0.12)" }} />
              <button
                onClick={() => setPage("shop")}
                className="relative flex items-center gap-1 px-2.5 md:px-3 py-2 transition-colors"
                style={{ background: giftReady ? "rgba(242,169,59,0.16)" : "transparent" }}
                title={giftReady ? t("shell.dailyGiftReady") : t("shop.dailyGiftNext", { time: giftCd.label })}
              >
                <Gift size={14} color={C.amber} />
                {giftReady ? (
                  <>
                    <span className="text-sm font-bold tabular-nums" style={{ color: C.chalk, ...mono }}>+{fmtCompact(dailyGiftFor(user, lvl, economy).cash)}</span>
                    <ResourceIcon cell={RESOURCE_ICON.CASH} size={13} />
                    <span className="text-sm font-bold tabular-nums" style={{ color: C.chalk, ...mono }}>+{dailyGiftFor(user, lvl, economy).tokens}</span>
                    <ResourceIcon cell={RESOURCE_ICON.TOKENS} size={13} />
                    <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full" style={{ background: C.amber, boxShadow: "0 0 0 3px rgba(242,169,59,0.30)" }} />
                  </>
                ) : (
                  <span className="text-xs font-bold tabular-nums" style={{ color: C.mist, ...mono }}>{giftCd.label}</span>
                )}
              </button>
            </div>
          </div>

          {/* RIGHT — identity + shop: position · nationality · account · shop */}
          <div className="flex items-center gap-2 md:gap-2.5 ml-auto shrink-0">
            {user.position && (
              <div className="hidden sm:flex items-center rounded-full px-2 py-1.5" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.09)" }}>
                <PositionBadge pos={user.position} size="md" />
              </div>
            )}
            {user.nationality && <div className="hidden sm:block"><FlagPill nationality={user.nationality} tone="dark" /></div>}

            <div className="relative shrink-0">
              <button
                onClick={() => setUserMenu(v => !v)}
                aria-label={t("shell.account")}
                aria-haspopup="menu"
                aria-expanded={userMenu}
                className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold transition-transform hover:scale-105"
                style={{ background: C.amber, color: C.ink, ...font, boxShadow: userMenu ? `0 0 0 2px ${C.amber}55` : "none" }}
              >
                {initials(`${user.firstName} ${user.lastName}`)}
              </button>
              {userMenu && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setUserMenu(false)} />
                  <div
                    role="menu"
                    className="absolute right-0 top-full mt-2 w-64 rounded-xl overflow-hidden z-50 max-h-[80vh] overflow-y-auto"
                    style={{ background: C.ink, border: "1px solid rgba(255,255,255,0.12)", boxShadow: "0 14px 30px rgba(0,0,0,0.45)" }}
                  >
                    <div className="px-3.5 py-2.5" style={{ borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
                      <div className="text-sm font-bold truncate" style={{ color: C.chalk, ...font }}>{user.firstName} {user.lastName}</div>
                      <div className="text-[11px] truncate" style={{ color: C.mist, ...font }}>{user.email}</div>
                    </div>
                    <button
                      role="menuitem"
                      onClick={() => { setUserMenu(false); setPage("profile"); }}
                      className="flex items-center gap-2.5 w-full px-3.5 py-2.5 text-sm font-semibold transition-colors hover:bg-white/5"
                      style={{ color: C.chalk, ...font }}
                    >
                      <User size={16} /> {t("menu.myProfile")}
                    </button>

                    <div className="px-3 py-2.5" style={{ borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider mb-2 px-0.5" style={{ color: C.mist, ...font }}>
                        <Globe size={12} /> {t("menu.language")}
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {LANGS.map(l => {
                          const on = l.code === lang;
                          return (
                            <button
                              key={l.code}
                              role="menuitemradio"
                              aria-checked={on}
                              onClick={() => setLang(l.code)}
                              title={l.label}
                              className="flex items-center gap-1.5 px-1.5 py-1.5 rounded-md text-[11px] font-semibold transition-colors"
                              style={{ background: on ? "rgba(242,169,59,0.18)" : "rgba(255,255,255,0.04)", color: on ? C.amber : C.chalk, ...font }}
                            >
                              <FlagIcon nationality={l.flag.toUpperCase()} size={13} />
                              <span className="truncate">{l.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <button
                      role="menuitem"
                      onClick={() => { setUserMenu(false); onLogout(); }}
                      className="flex items-center gap-2.5 w-full px-3.5 py-2.5 text-sm font-semibold transition-colors hover:bg-white/5"
                      style={{ color: "#E88B7D", ...font, borderTop: "1px solid rgba(255,255,255,0.08)" }}
                    >
                      <LogOut size={16} /> {t("menu.logout")}
                    </button>
                  </div>
                </>
              )}
            </div>

            <button
              onClick={() => setPage("chat")}
              aria-label={t("page.chat")}
              title={t("chat.navTitle")}
              className="relative w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors"
              style={{ background: page === "chat" ? C.amber : "rgba(255,255,255,0.10)", color: page === "chat" ? C.ink : C.chalk }}
            >
              <MessageCircle size={16} />
              {dmCount > 0 && (
                <span
                  className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full flex items-center justify-center text-[10px] font-bold"
                  style={{ background: C.red, color: "#fff", border: `2px solid #0B1420`, ...mono }}
                >
                  {dmCount > 9 ? "9+" : dmCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setPage("shop")}
              aria-label={t("page.shop")}
              title={t("shell.shopTitle")}
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors"
              style={{ background: page === "shop" ? C.amber : "rgba(255,255,255,0.10)", color: page === "shop" ? C.ink : C.chalk }}
            >
              <ShoppingCart size={16} />
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 md:px-10 lg:px-12 py-6 md:py-8" >
          <EventsBanner page={page} />
          <div key={page} className="fl-anim-page">{children}</div>
        </main>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------
   TEAM PICKER — free-agent "Semnează" flow (POST /api/players/me/join)
--------------------------------------------------------- */
function TeamPicker({ onSigned }) {
  const { t } = useI18n();
  const [teams, setTeams] = useState([]);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.listTeams().then(({ teams }) => setTeams(teams)).catch(() => {});
  }, []);

  const sign = async () => {
    if (!selected) return;
    setBusy(true); setError("");
    try {
      await api.joinTeam(selected);
      onSigned();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <h3 className="font-bold uppercase mb-1 text-sm" style={{ color: C.ink, ...font }}>{t("tp.title")}</h3>
      <p className="text-sm mb-4" style={{ color: C.slate, ...font }}>{t("tp.body")}</p>
      {error && <div className="mb-3"><ErrorNote>{error}</ErrorNote></div>}
      <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-72 overflow-y-auto pr-1 mb-4">
        {teams.map(tm => {
          const full = (tm._count?.players ?? 0) >= 30;
          return (
            <button
              key={tm.id}
              disabled={full}
              onClick={() => setSelected(tm.id)}
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left transition-all disabled:opacity-40"
              style={{ background: selected === tm.id ? "#F3FAF6" : "#F7F8F6", border: `1.5px solid ${selected === tm.id ? C.turf : "transparent"}` }}
            >
              <Badge team={normalizeTeam(tm)} size={30} />
              <div className="min-w-0">
                <div className="text-xs font-bold truncate" style={{ color: C.ink, ...font }}>{tm.name}</div>
                <div className="text-[10px]" style={{ color: C.slate, ...font }}>{tm.league?.name || t("dash.noLeague")} · {tm._count?.players ?? 0}/30{full ? ` · ${t("tp.full")}` : ""}</div>
              </div>
            </button>
          );
        })}
        {teams.length === 0 && <span className="text-xs" style={{ color: C.slate, ...font }}>{t("tp.loadingTeams")}</span>}
      </div>
      <PrimaryButton onClick={sign} disabled={!selected || busy}>{busy ? t("tp.signing") : t("tp.sign")}</PrimaryButton>
    </Card>
  );
}

/** Deterministic per-post pick between the two app background images — same post always gets the same one. */
function pickBanner(id) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) % 2;
  return hash === 0 ? backgroundApp : backgroundLogin;
}

/** Celebratory club-feed banner for a TROPHY-type post — see seasonService.js closeOneLeague. */
function TrophyBanner({ post }) {
  const { t } = useI18n();
  const type = TROPHY_META[post.trophy?.competitionType] ? post.trophy.competitionType : "LIGA";
  const meta = TROPHY_META[type];
  return (
    <div
      className="relative rounded-xl overflow-hidden p-6 flex items-center gap-5"
      style={{
        backgroundImage: `linear-gradient(110deg, rgba(11,20,32,0.82), rgba(11,20,32,0.4)), url(${pickBanner(post.id)})`,
        backgroundSize: "cover", backgroundPosition: "center",
      }}
    >
      <div className="fl-trophy fl-trophy-glow shrink-0">
        <img src={meta.image} alt={t(`trophy.${type}.label`)} className="fl-anim-trophy-in fl-trophy-float w-20 h-20 rounded-lg object-cover" style={{ boxShadow: "0 4px 16px rgba(0,0,0,0.4)" }} />
      </div>
      <div className="min-w-0">
        <div className="text-[11px] uppercase tracking-widest font-bold mb-1" style={{ color: C.amber, ...font }}>{t("feed.trophyWon")} · {t(`trophy.${type}.label`)}</div>
        <div className="text-base font-bold" style={{ color: C.chalk, ...font }}>{post.text}</div>
        {t(`trophy.${type}.desc`) !== `trophy.${type}.desc` && (
          <div className="text-xs mt-1" style={{ color: C.mist, ...font }}>{t(`trophy.${type}.desc`)}</div>
        )}
        <div className="text-[11px] mt-2" style={{ color: C.mist, ...mono }}>{fmtDate(post.createdAt)}</div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------
   DASHBOARD — club feed (posts + comments + reactions + club
   events from the last 10 days), rewards to collect, upcoming
   matches. Manager proposal / poll live in the right rail.
--------------------------------------------------------- */
const COMP_TYPES = ["LIGA", "CUPA_INTERNA", "CUPA_CAMPIONILOR", "CUPA_INTERNATIONALA", "SUPERCUPA_NATIONALA", "SUPERCUPA_INTERNATIONALA"];

function ReactionButton({ icon: Icon, count, active, tone, onClick, disabled }) {
  const color = active ? (tone === "up" ? C.turf : C.red) : C.slate;
  const bg = active ? (tone === "up" ? "#E4F1E9" : "#F6E1DF") : "#F1F3F0";
  return (
    <button onClick={onClick} disabled={disabled}
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold transition-colors disabled:opacity-50"
      style={{ background: bg, color, ...postFont }}>
      <Icon size={13} /> {count}
    </button>
  );
}

function FeedPostCard({ post, currentUser, onChanged }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const isAuthor = post.author?.id === currentUser.id;
  const canModerate = currentUser.role?.toLowerCase() === "manager";
  const comments = post.comments || [];

  const react = async (value) => {
    setBusy(true); setError("");
    try {
      const next = post.myReaction === value ? 0 : value;
      const res = await api.reactToPost(post.id, next);
      onChanged({ ...post, likes: res.likes, dislikes: res.dislikes, myReaction: res.myReaction });
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const addComment = async () => {
    if (!draft.trim()) return;
    setBusy(true); setError("");
    try {
      const { comment } = await api.addComment(post.id, draft.trim());
      onChanged({ ...post, comments: [...comments, comment] });
      setDraft(""); setOpen(true);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const removeComment = async (cid) => {
    setBusy(true); setError("");
    try {
      await api.deleteComment(post.id, cid);
      onChanged({ ...post, comments: comments.filter(c => c.id !== cid) });
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const removePost = async () => {
    setBusy(true); setError("");
    try { await api.deletePost(post.id); onChanged(null); }
    catch (e) { setError(e.message); setBusy(false); }
  };

  return (
    <Card>
      <div className="flex items-center gap-3 mb-3">
        <div className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
          style={{ background: post.author?.role === "MANAGER" ? C.amber : C.pitch, color: post.author?.role === "MANAGER" ? C.ink : C.chalk, ...postFont }}>
          {initials(`${post.author?.firstName || "?"} ${post.author?.lastName || ""}`)}
        </div>
        <div className="min-w-0">
          <div className="text-sm font-bold flex items-center gap-2" style={{ color: C.ink, ...postFont }}>
            {post.author?.firstName} {post.author?.lastName}
            {post.author?.role === "MANAGER" && <Pill tone="amber">{t("role.MANAGER")}</Pill>}
          </div>
          <div className="text-xs" style={{ color: C.slate, ...mono }}>{fmtDate(post.createdAt)}</div>
        </div>
        {isAuthor && (
          <button onClick={removePost} disabled={busy} className="ml-auto p-1.5 rounded-md hover:bg-black/5" title={t("feed.deletePost")}>
            <Trash2 size={15} color={C.slate} />
          </button>
        )}
      </div>

      <p className="text-[15px] leading-relaxed whitespace-pre-wrap" style={{ color: C.ink, ...postFont }}>{post.text}</p>

      {error && <div className="mt-2"><ErrorNote>{error}</ErrorNote></div>}

      <div className="flex items-center gap-2 mt-3 pt-3" style={{ borderTop: `1px solid ${C.line}` }}>
        <ReactionButton icon={ThumbsUp} count={post.likes} active={post.myReaction === 1} tone="up" onClick={() => react(1)} disabled={busy} />
        <ReactionButton icon={ThumbsDown} count={post.dislikes} active={post.myReaction === -1} tone="down" onClick={() => react(-1)} disabled={busy} />
        <button onClick={() => setOpen(o => !o)} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold"
          style={{ background: "#F1F3F0", color: C.slate, ...postFont }}>
          <MessageCircle size={13} /> {comments.length}
        </button>
      </div>

      {(open || comments.length > 0) && (
        <div className="mt-3 flex flex-col gap-2.5">
          {comments.map(c => (
            <div key={c.id} className="flex gap-2.5">
              <div className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0" style={{ background: "#EEF0ED", color: C.slate, ...postFont }}>
                {initials(`${c.author.firstName} ${c.author.lastName}`)}
              </div>
              <div className="flex-1 rounded-lg px-3 py-2" style={{ background: "#F7F8F6" }}>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold" style={{ color: C.ink, ...postFont }}>{c.author.firstName} {c.author.lastName}</span>
                  <span className="text-[10px]" style={{ color: C.mist, ...mono }}>{fmtDate(c.createdAt)}</span>
                  {(c.author.id === currentUser.id || canModerate) && (
                    <button onClick={() => removeComment(c.id)} disabled={busy} className="ml-auto" title={t("feed.deleteComment")}><X size={12} color={C.slate} /></button>
                  )}
                </div>
                <p className="text-sm mt-0.5 whitespace-pre-wrap" style={{ color: C.ink, ...postFont }}>{c.text}</p>
              </div>
            </div>
          ))}
          <div className="flex gap-2">
            <input value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === "Enter") addComment(); }}
              placeholder={t("feed.commentPlaceholder")} className="flex-1 text-sm outline-hidden px-3 py-2 rounded-lg" style={{ border: `1px solid ${C.line}`, ...postFont }} />
            <button onClick={addComment} disabled={busy || !draft.trim()} className="px-3 rounded-lg disabled:opacity-40 flex items-center justify-center" style={{ background: C.turf, color: C.chalk }}>
              <Send size={15} />
            </button>
          </div>
        </div>
      )}
    </Card>
  );
}

function FeedEventRow({ icon: Icon, accent, tint, title, detail, at }) {
  return (
    <div className="rounded-xl p-4 flex items-center gap-3" style={{ background: tint, border: `1px solid ${C.line}` }}>
      <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: accent }}>
        <Icon size={17} color="#fff" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-bold truncate" style={{ color: C.ink, ...postFont }}>{title}</div>
        <div className="text-xs truncate" style={{ color: C.slate, ...postFont }}>{detail}</div>
      </div>
      <span className="text-[11px] shrink-0" style={{ color: C.mist, ...mono }}>{fmtDate(at)}</span>
    </div>
  );
}

function RewardChip({ cell, value, suffix }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-bold" style={{ color: C.ink, ...mono }}>
      <ResourceIcon cell={cell} size={15} /> +{value}{suffix ? ` ${suffix}` : ""}
    </span>
  );
}

function LevelUpModal({ reward, onClose }) {
  const { t } = useI18n();
  return (
    <ModalShell onClose={onClose}>
      <div className="w-full max-w-sm rounded-2xl overflow-hidden fl-anim-pop" style={{ background: C.ink }} onClick={e => e.stopPropagation()}>
        <div className="relative" style={{ height: 200, backgroundImage: `linear-gradient(180deg, rgba(11,20,32,0.05), rgba(11,20,32,0.92)), url(${LEVELUP_ART})`, backgroundSize: "cover", backgroundPosition: "center" }}>
          <div className="absolute bottom-3 left-0 right-0 text-center">
            <div className="text-[11px] uppercase tracking-[0.3em] font-bold" style={{ color: C.amber, ...font }}>{t("lvlup.eyebrow")}</div>
            <div className="text-4xl font-bold" style={{ color: C.chalk, ...mono }}>{t("lvlup.level", { n: reward.level })}</div>
          </div>
        </div>
        <div className="p-6 text-center">
          <p className="text-base font-bold mb-4" style={{ color: C.chalk, ...font }}>{t("lvlup.congrats", { n: reward.level })}</p>
          <div className="flex items-center justify-center gap-5 mb-5">
            <span className="inline-flex items-center gap-1.5 text-sm font-bold" style={{ color: C.chalk, ...mono }}><ResourceIcon cell={RESOURCE_ICON.CASH} size={17} /> +{fmtCompact(reward.cash)}</span>
            <span className="inline-flex items-center gap-1.5 text-sm font-bold" style={{ color: C.chalk, ...mono }}><ResourceIcon cell={RESOURCE_ICON.TOKENS} size={17} /> +{reward.tokens}</span>
          </div>
          <button onClick={onClose} className="w-full py-2.5 rounded-lg text-sm font-bold uppercase tracking-wide" style={{ background: C.amber, color: C.ink, ...font }}>{t("lvlup.continue")}</button>
        </div>
      </div>
    </ModalShell>
  );
}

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

function OnboardingTutorial({ onDone }) {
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

function ManagerElectedModal({ teamName, onDismiss, onGoManage }) {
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
const PAGE_TIP_STICKER = {
  dashboard: "cheer", training: "plan", team: "star", competitions: "think",
  match: "plan", predictions: "cheer", events: "think", shop: "think", manage: "plan",
};

function PageTip({ page, onDismiss }) {
  const { t } = useI18n();
  return (
    <div className="fixed bottom-4 right-4 z-60 w-[min(92vw,380px)] fl-anim-pop" role="status" aria-live="polite">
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

function RewardsPanel({ onUserChanged, onOpenMatch, onOpenClub }) {
  const { t } = useI18n();
  const [data, setData] = useState({ matchRewards: [], levelUpRewards: [], seasonRewards: [] });
  const [busy, setBusy] = useState(null);
  const [levelUp, setLevelUp] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api.listMyRewards().then(setData).catch(() => {});
  }, []);
  useEffect(load, [load]);

  const collectMatch = async (id) => {
    setBusy(`m:${id}`); setError("");
    try { await api.collectMatchReward(id); load(); onUserChanged?.(); }
    catch (e) { setError(e.message); } finally { setBusy(null); }
  };
  const collectLevel = async (id) => {
    setBusy(`l:${id}`); setError("");
    try {
      const { reward } = await api.collectLevelUpReward(id);
      setLevelUp(reward); load(); onUserChanged?.();
    } catch (e) { setError(e.message); } finally { setBusy(null); }
  };
  const collectSeason = async (id) => {
    setBusy(`s:${id}`); setError("");
    try { await api.collectSeasonReward(id); load(); onUserChanged?.(); }
    catch (e) { setError(e.message); } finally { setBusy(null); }
  };

  const { matchRewards, levelUpRewards, seasonRewards = [] } = data;
  const total = matchRewards.length + levelUpRewards.length + seasonRewards.length;

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-bold uppercase tracking-widest" style={{ color: C.ink, ...font }}>{t("rw.title")}</h3>
        {total > 0 && <span className="text-xs font-bold px-2 py-0.5 rounded-full" style={{ background: C.amber, color: C.ink, ...mono }}>{total}</span>}
      </div>
      {error && <div className="mb-3"><ErrorNote>{error}</ErrorNote></div>}
      {total === 0 && <span className="text-sm" style={{ color: C.slate, ...font }}>{t("rw.nothing")}</span>}

      <div className="flex flex-col gap-3">
        {seasonRewards.map(r => (
          <div key={r.id} className="rounded-xl p-4 flex gap-3" style={{ background: "linear-gradient(135deg, #2A2410, #0B1420)", border: `1px solid ${C.amber}` }}>
            <span className="fl-trophy-float shrink-0 inline-flex"><MvpLigaTrophy tier={r.rank} width={52} /></span>
            <div className="min-w-0 flex-1">
              <span className="text-xs font-bold uppercase tracking-widest" style={{ color: C.amber, ...font }}>{t("rw.mvpInfluence")} · {t("podium.n", { n: r.rank })}</span>
              <div className="text-sm font-semibold mb-2 truncate" style={{ color: C.chalk, ...font }}>{r.leagueName} · {t("dash.season", { n: r.seasonNumber })}</div>
              <div className="flex items-center gap-4 mb-3 flex-wrap">
                <span className="inline-flex items-center gap-1 text-xs font-bold" style={{ color: C.chalk, ...mono }}><ResourceIcon cell={RESOURCE_ICON.CASH} size={15} /> +{fmtCompact(r.cash)}</span>
                <span className="inline-flex items-center gap-1 text-xs font-bold" style={{ color: C.chalk, ...mono }}><ResourceIcon cell={RESOURCE_ICON.TOKENS} size={15} /> +{r.tokens} {t("rw.token")}</span>
              </div>
              <button onClick={() => collectSeason(r.id)} disabled={busy === `s:${r.id}`}
                className="w-full py-2 rounded-lg text-xs font-bold uppercase tracking-wide disabled:opacity-50" style={{ background: C.amber, color: C.ink, ...font }}>
                {busy === `s:${r.id}` ? "…" : t("rw.collect")}
              </button>
            </div>
          </div>
        ))}

        {levelUpRewards.map(r => (
          <div key={r.id} className="rounded-xl p-4" style={{ background: "linear-gradient(135deg, #161426, #2f0423)", border: `1px solid ${C.turf}` }}>
            <div className="flex items-center gap-1.5 mb-2">
              <ArrowUpRight size={15} color={C.amber} />
              <span className="text-xs font-bold uppercase tracking-widest" style={{ color: C.amber, ...font }}>{t("rw.levelReached", { n: r.level })}</span>
            </div>
            <div className="flex items-center gap-4 mb-3">
              <span className="inline-flex items-center gap-1 text-xs font-bold" style={{ color: C.chalk, ...mono }}><ResourceIcon cell={RESOURCE_ICON.CASH} size={15} /> +{fmtCompact(r.cash)}</span>
              <span className="inline-flex items-center gap-1 text-xs font-bold" style={{ color: C.chalk, ...mono }}><ResourceIcon cell={RESOURCE_ICON.TOKENS} size={15} /> +{r.tokens} {t("rw.token")}</span>
            </div>
            <button onClick={() => collectLevel(r.id)} disabled={busy === `l:${r.id}`}
              className="w-full py-2 rounded-lg text-xs font-bold uppercase tracking-wide disabled:opacity-50" style={{ background: C.amber, color: C.ink, ...font }}>
              {busy === `l:${r.id}` ? "…" : t("rw.collect")}
            </button>
          </div>
        ))}

        {matchRewards.map(r => {
          const m = r.match;
          return (
            <div key={r.id} className="rounded-xl p-4" style={{ background: r.isMvp ? "#FFF6E6" : "#F7F8F6", border: `1px solid ${r.isMvp ? C.amber : C.line}` }}>
              <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: C.slate, ...font }}>{COMP_TYPES.includes(r.competitionType) ? t("comp." + r.competitionType) : t("rw.matchFallback")}</span>
                {r.isMvp && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full" style={{ background: C.amber, color: C.ink, ...font }}>
                    <Medal size={11} /> MVP
                  </span>
                )}
              </div>
              <div className="text-sm font-semibold mb-2 flex items-center gap-1.5 flex-wrap" style={{ color: C.ink, ...font }}>
                <TeamLink team={m?.homeTeam} size={16} onClick={onOpenClub} nameStyle={{ fontSize: 13 }} />
                <span style={{ color: C.slate }}>vs</span>
                <TeamLink team={m?.awayTeam} size={16} onClick={onOpenClub} nameStyle={{ fontSize: 13 }} />
                {m?.id && onOpenMatch && (
                  <button onClick={() => onOpenMatch(m.id)} className="ml-auto inline-flex items-center gap-0.5 text-[10px] font-bold uppercase" style={{ color: C.turf, ...font }}>
                    {t("rw.matchLink")} <ArrowUpRight size={11} />
                  </button>
                )}
              </div>
              <div className="flex items-center gap-4 mb-3 flex-wrap">
                <RewardChip cell={RESOURCE_ICON.CASH} value={fmtCompact(r.cash)} />
                <RewardChip cell={RESOURCE_ICON.ENERGY} value={r.energy} />
                {r.tokens > 0 && <RewardChip cell={RESOURCE_ICON.TOKENS} value={r.tokens} suffix={t("rw.token")} />}
              </div>
              <button onClick={() => collectMatch(r.id)} disabled={busy === `m:${r.id}`}
                className="w-full py-2 rounded-lg text-xs font-bold uppercase tracking-wide disabled:opacity-50" style={{ background: C.turf, color: C.chalk, ...font }}>
                {busy === `m:${r.id}` ? "…" : t("rw.collect")}
              </button>
            </div>
          );
        })}
      </div>

      {levelUp && <LevelUpModal reward={levelUp} onClose={() => setLevelUp(null)} />}
    </Card>
  );
}

function UpcomingMatchesCard({ fixtures, team, onOpenMatch, onOpenClub, onSeeAll }) {
  const { t } = useI18n();
  return (
    <div
      className="rounded-2xl overflow-hidden"
      style={{ border: "1px solid rgba(242,169,59,0.28)", boxShadow: "0 10px 30px -12px rgba(11,20,32,0.55)" }}
    >
      <div style={{ height: 3, background: `linear-gradient(90deg, transparent, ${C.amber}, transparent)` }} />
      <div className="px-5 py-3.5 flex items-center gap-2.5" style={{ background: "linear-gradient(135deg, #0B1420 0%, #123726 60%, #0B1420 100%)" }}>
        <span className="inline-flex items-center justify-center shrink-0" style={{ width: 26, height: 26, borderRadius: 7, background: `linear-gradient(135deg, ${C.amber}, ${C.amberDeep})`, boxShadow: `0 0 12px -2px ${C.amber}` }}>
          <Swords size={14} color="#0B1420" strokeWidth={2.6} />
        </span>
        <span className="text-sm font-bold uppercase tracking-[0.18em]" style={{ color: C.chalk, ...font }}>{t("umc.title")}</span>
      </div>
      <div className="p-3 flex flex-col gap-2" style={{ background: "radial-gradient(120% 80% at 50% 0%, #12281C 0%, #0B140F 100%)" }}>
        {fixtures.length === 0 && <span className="text-sm px-2 py-3" style={{ color: C.mist, ...font }}>{t("umc.none")}</span>}
        {fixtures.map(f => {
          const home = f.homeTeamId === team.id;
          const opp = home ? f.awayTeam : f.homeTeam;
          const accent = home ? "#2F9E5A" : "#D8483D";
          return (
            <div key={f.id} onClick={() => onOpenMatch(f.id)}
              className="group relative flex items-center gap-3 rounded-xl pl-4 pr-3 py-2.5 text-left transition-transform hover:scale-[1.015] cursor-pointer overflow-hidden"
              style={{ background: "linear-gradient(120deg, rgba(255,255,255,0.08), rgba(255,255,255,0.02))", border: "1px solid rgba(255,255,255,0.09)" }}>
              <span className="absolute left-0 inset-y-0" style={{ width: 4, background: accent, boxShadow: `0 0 10px 0 ${accent}` }} />
              <span
                className="inline-flex items-center justify-center shrink-0 text-[11px] font-bold"
                style={{ width: 22, height: 22, borderRadius: 6, background: `${accent}22`, color: accent, border: `1px solid ${accent}66`, ...font }}
                title={home ? t("umc.home") : t("umc.away")}
              >
                {home ? t("umc.homeAbbr") : t("umc.awayAbbr")}
              </span>
              <button
                onClick={(e) => { e.stopPropagation(); opp && onOpenClub?.(opp.id); }}
                className="min-w-0 flex-1 flex items-center gap-3 text-left"
              >
                <Badge team={normalizeTeam(opp)} size={26} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold truncate hover:underline" style={{ color: C.chalk, ...font }}>{opp?.name || t("umc.tbd")}</div>
                  <div className="text-[11px] inline-flex items-center gap-1 flex-wrap" style={{ color: C.mist, ...mono }}>
                    <Clock size={10} /> {fmtDate(f.scheduledAt)}
                    {f.league?.type && f.league.type !== "LIGA" && <span style={{ color: C.amber, ...font }}>· {t(`comp.${f.league.type}`)}</span>}
                  </div>
                </div>
              </button>
              <ArrowUpRight size={16} color={C.amber} className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
            </div>
          );
        })}
        <button
          onClick={onSeeAll}
          className="mt-1 w-full py-2 rounded-lg text-[11px] font-bold uppercase tracking-[0.18em] transition-colors hover:bg-[rgba(242,169,59,0.12)]"
          style={{ background: "transparent", color: C.amber, border: `1px solid ${C.amber}55`, ...font }}
        >
          {t("umc.allMatches")}
        </button>
      </div>
    </div>
  );
}

/** Game-wide admin announcement — a distinct amber card at the top of every
 *  player's dashboard feed, regardless of club. */
function AnnouncementCard({ announcement }) {
  const { t } = useI18n();
  const a = announcement;
  return (
    <Card style={{ borderColor: `${C.amber}66`, background: "#FFFBF2" }}>
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: "#FCEED2" }}>
          <Megaphone size={17} color={C.amberDeep} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] uppercase tracking-widest font-bold mb-1" style={{ color: C.amberDeep, ...font }}>
            {t("ann.feedEyebrow")}
          </div>
          {a.title && <div className="text-sm font-bold mb-0.5" style={{ color: C.ink, ...font }}>{a.title}</div>}
          <p className="text-sm whitespace-pre-wrap" style={{ color: C.ink, ...postFont }}>{a.text}</p>
          <div className="text-[11px] mt-1.5" style={{ color: C.slate, ...font }}>{fmtDateShort(a.createdAt)}</div>
        </div>
      </div>
    </Card>
  );
}

function AnnouncementsList({ announcements }) {
  if (!announcements?.length) return null;
  return (
    <div className="flex flex-col gap-3">
      {announcements.map(a => <AnnouncementCard key={a.id} announcement={a} />)}
    </div>
  );
}

function Dashboard({ team, teamLoading, user,progression, setPage, onTeamChanged, onUserChanged, onOpenClub, onOpenMatch, onOpenPlayer }) {
  const { t } = useI18n();
  const [items, setItems] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [fixtures, setFixtures] = useState([]);
  const [error, setError] = useState("");

  const loadFeed = useCallback(() => {
    if (!team) { setLoading(false); return; }
    setLoading(true);
    api.getTeamFeed(team.id, 10).then(({ items }) => setItems(items)).catch(() => {}).finally(() => setLoading(false));
  }, [team?.id]);

  // Game-wide admin announcements — shown to every player regardless of team.
  useEffect(() => {
    api.listAnnouncements().then(({ announcements }) => setAnnouncements(announcements || [])).catch(() => {});
  }, []);

  useEffect(() => {
    loadFeed();
    if (team?.id) {
      // Next fixtures from every competition (league, cups, supercups), live ones first.
      api.getTeamMatches(team.id, "LIVE,SCHEDULED")
        .then(({ matches }) => setFixtures(matches.slice(0, 5)))
        .catch(() => {});
    }
  }, [team?.id, loadFeed]);

  const publish = async () => {
    if (!draft.trim() || !team) return;
    setError("");
    try {
      const { post } = await api.createTeamPost(team.id, draft.trim());
      setItems(prev => [{ kind: "post", at: post.createdAt, post }, ...prev]);
      setDraft("");
    } catch (e) { setError(e.message); }
  };

  const patchPost = (postId, nextPost) => {
    setItems(prev => nextPost === null
      ? prev.filter(it => !(it.kind === "post" && it.post.id === postId))
      : prev.map(it => (it.kind === "post" && it.post.id === postId) ? { ...it, post: nextPost } : it));
  };

  // The user has a club but its details haven't arrived yet: wait instead of
  // flashing the free-agent "Semnează" picker.
  if (!team && teamLoading) {
    return <div className="flex items-center justify-center py-24"><Loader size={34} /></div>;
  }

  if (!team) {
    return (
      <div className="flex flex-col gap-6">
        <SectionTitle title={t("nav.dashboard")} />
        <AnnouncementsList announcements={announcements} />
        <DashboardEvents setPage={setPage} />
        <TransferOffersFeed onResolved={onTeamChanged} />
        <TeamPicker onSigned={onTeamChanged} />
      </div>
    );
  }

  const xpIntoLevel = progression?.xpIntoLevel ?? 0;
  const xpForNextLevel = progression?.xpForNextLevel ?? null;

  return (
    <div className="flex flex-col gap-6">
      <CoverHeader image={COVERS.echipa} eyebrow={t("dash.feed", { team: team.name })} title={t("nav.dashboard")}>
        <IconStat dark iconCell={RESOURCE_ICON.LEVEL} label={t("dash.stat.level")} value={progression?.level ?? user.level} />
        <IconStat dark icon={Users} label={t("dash.stat.teammates")} value={team.players.length} />
        <IconStat dark icon={Newspaper} label={t("dash.stat.activity10")} value={items.length} />
      </CoverHeader>

      <DashboardEvents setPage={setPage} />

      <div className="grid lg:grid-cols-3 gap-6">
        {/* LEFT — the club feed */}
        <div className="lg:col-span-2 flex flex-col gap-4">
          <AnnouncementsList announcements={announcements} />
          <TransferOffersFeed onResolved={onTeamChanged} />

          <Card>
            <div className="flex gap-3">
              <div className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0" style={{ background: C.ink, color: C.chalk, ...postFont }}>{initials(`${user.firstName} ${user.lastName}`)}</div>
              <div className="flex-1">
                <textarea value={draft} onChange={e => setDraft(e.target.value)} placeholder={t("dash.postPlaceholder", { team: team.name })} rows={2}
                  className="w-full text-sm outline-hidden resize-none px-3.5 py-2.5 rounded-lg" style={{ border: `1px solid ${C.line}`, ...postFont }} />
                {error && <div className="mt-2"><ErrorNote>{error}</ErrorNote></div>}
                <div className="flex justify-end mt-2"><PrimaryButton onClick={publish} disabled={!draft.trim()}>{t("dash.post")}</PrimaryButton></div>
              </div>
            </div>
          </Card>

          {loading && (
            <div className="flex flex-col gap-4">
              <span className="sr-only" role="status" aria-live="polite">{t("common.loading")}</span>
              <SkeletonPost /><SkeletonPost /><SkeletonPost />
            </div>
          )}
          {!loading && items.length === 0 && <span className="text-sm" style={{ color: C.slate, ...font }}>{t("dash.noActivity")}</span>}

          {items.map(it => {
            if (it.kind === "post") {
              return it.post.type === "TROPHY"
                ? <TrophyBanner key={it.post.id} post={it.post} />
                : <FeedPostCard key={it.post.id} post={it.post} currentUser={user} onChanged={(np) => patchPost(it.post.id, np)} />;
            }
            if (it.kind === "transfer") {
              return (
                <FeedEventRow key={`tf-${it.id}`} icon={ArrowRightLeft}
                  accent={it.direction === "IN" ? C.turf : C.amberDeep}
                  tint={it.direction === "IN" ? "#E4F1E9" : "#FFF6E6"}
                  title={`${it.player.firstName} ${it.player.lastName}`}
                  detail={`${it.fromTeam?.name || t("dash.freeAgent")} → ${it.toTeam?.name || "?"}${it.fee > 0 ? ` · ${fmtCompact(it.fee)}` : ""}`}
                  at={it.at} />
              );
            }
            return (
              <FeedEventRow key={`tr-${it.id}`} icon={Trophy} accent={C.amberDeep} tint="#FCEED2"
                title={t("dash.trophyFeed", { name: it.competitionName })} detail={t("dash.season", { n: it.seasonNumber })} at={it.at} />
            );
          })}
        </div>

        {/* RIGHT — club header, then poll, rewards, matches, progress */}
        <div className="flex flex-col gap-6">
    
          <RewardsPanel onUserChanged={onUserChanged} onOpenMatch={onOpenMatch} onOpenClub={onOpenClub} />
          <MissionsCard onUserChanged={onUserChanged} />
          <AchievementSpotlight onUserChanged={onUserChanged} onOpenProfile={onOpenPlayer ? () => onOpenPlayer(user.id) : undefined} />
          <Card>
            <SectionTitle title={t("dash.progress")} />
            <div className="flex flex-col gap-4">
              <div>
                <div className="flex justify-between text-xs mb-1" style={{ ...font, color: C.slate }}>
                  <span>{t("dash.xpCurrent")}</span>
                  <span style={mono}>{xpIntoLevel}{xpForNextLevel ? ` / ${xpForNextLevel}` : ""}</span>
                </div>
                <Bar value={xpIntoLevel} max={xpForNextLevel || 1} color={C.amber} />
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1" style={{ ...font, color: C.slate }}><span>{t("dash.energy")}</span><span style={mono}>{user.energy} / 100</span></div>
                <Bar value={user.energy} color={C.turf} />
              </div>
            </div>
            <div className="mt-5">
              <PrimaryButton full onClick={() => setPage("training")}>{t("dash.goTraining")}</PrimaryButton>
            </div>
          </Card>
          <ManagerPollFeed team={team} onChanged={onTeamChanged} />

          

          <UpcomingMatchesCard fixtures={fixtures} team={team} onOpenMatch={onOpenMatch} onOpenClub={onOpenClub} onSeeAll={() => setPage("match")} />

          
        </div>
      </div>
    </div>
  );
}


/* ---------------------------------------------------------
   ECHIPA MEA — read-only view styled after the Manager screen:
   pitch with the saved Prim 11, squad table (goals / assists /
   matches / level / activity), tactics. No editing controls.
   Reads straight from the `team` payload (GET /api/teams/:id,
   which already carries players + lineup + kit colours).
--------------------------------------------------------- */
function tacLabel(t, kind, val) {
  if (!val) return "—";
  const key = `tac.${kind}.${val}`;
  const out = t(key);
  return out === key ? val : out;
}

function MyTeamView({ team, loading, onOpenPlayer, onOpenCompetitions }) {
  const { t } = useI18n();
  const busy = loading || !team;
  const [tab, setTab] = useState("echipa");
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    if (!team?.id) { setProfile(null); return; }
    if (tab === "echipa" || profile) return;
    api.getTeamProfile(team.id).then(setProfile).catch(() => {});
  }, [tab, team?.id, profile]);

  if (!loading && !team) {
    return <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("squad.noTeam")}</p></Card>;
  }

  const players = team?.players || [];
  const lineup = team?.lineup || null;
  const { starters, bench } = orderSquad(players, lineup);
  const totalLevel = players.reduce((s, p) => s + (p.level || 0), 0);
  const badgeTeam = team ? normalizeTeam(team) : null;

  const iconTh = (Icon, label) => (
    <th className="px-3 py-3 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }} title={label}>
      <span className="inline-flex items-center justify-center"><Icon size={14} color={C.amberDeep} /></span>
    </th>
  );

  const groupHeader = (label, count) => (
    <tr key={`h-${label}`} style={{ background: "#F7F8F6" }}>
      <td colSpan={7} className="px-4 py-1.5 text-[11px] font-bold uppercase tracking-widest" style={{ color: C.slate, ...font }}>
        {label} <span style={{ color: C.mist }}>· {count}</span>
      </td>
    </tr>
  );

  const row = (p, idx) => (
    <tr key={p.id} style={{ borderBottom: `1px solid ${C.line}`, background: idx % 2 ? "#FAF9F4" : C.paper }} className="hover:bg-black/1.5">
      <td className="px-4 py-2.5 font-semibold">
        <button onClick={() => onOpenPlayer?.(p.id)} className="hover:underline flex items-center gap-1.5" style={{ color: C.turf, ...font }}>
          <FlagIcon nationality={p.nationality} />{p.firstName} {p.lastName}
        </button>
      </td>
      <td className="px-3 py-2.5"><PositionBadge pos={p.position} /></td>
      <td className="px-3 py-2.5 text-center"><GoalsBadge goals={p.seasonGoals} title={t("mt.thGoals")} /></td>
      <td className="px-3 py-2.5 text-center"><MvpBadge count={p.seasonMvps} title={t("mt.thMvps")} /></td>
      <td className="px-3 py-2.5 text-center whitespace-nowrap" title={t("mt.thInfluence")}>{Math.round(p.seasonInfluence || 0) > 0 && <span className="inline-flex items-center gap-1" style={mono}>{fmtCompact(Math.round(p.seasonInfluence))}<InfluenceIcon size={16} /></span>}</td>
      <td className="px-3 py-2.5 text-center">
        <LevelBadge level={p.level} size={24} />
      </td>
      <td className="px-3 py-2.5 text-center"><LoginSignal lastLoginAt={p.lastLoginAt} /></td>
    </tr>
  );

  return (
    <div className="flex flex-col gap-6">
      {busy ? (
        <Card><Skeleton w={240} h={26} /><div className="mt-3"><Skeleton w={150} h={12} /></div></Card>
      ) : (
        <CoverHeader
          image={COVERS.echipa}
          eyebrow={<LeagueLinkEyebrow league={team.league} onOpen={onOpenCompetitions} fallback={t("dash.noLeague")} />}
          title={team.name}
          right={<Badge team={badgeTeam} size={56} />}
        >
          <IconStat dark iconCell={RESOURCE_ICON.LEVEL} label={t("vs.totalLevel")} value={totalLevel} />
          <IconStat dark icon={Users} label={t("dash.players")} value={players.length} />
          <IconStat dark iconCell={RESOURCE_ICON.CASH} label={t("pp.clubBudget")} value={fmtCompact(team.budget ?? 0)} />
        </CoverHeader>
      )}

      {!busy && (
        <Tabs
          tabs={[
            { id: "echipa", label: t("mt.tabTeam") },
            { id: "trofee", label: t("pp.tabTrophies") },
            { id: "istoric", label: t("pp.tabSeasons") },
          ]}
          active={tab}
          onChange={setTab}
        />
      )}

      <TabSwap k={busy ? "loading" : tab} className="flex flex-col gap-6">
      {tab === "trofee" && (
        <Card>
          <SectionTitle eyebrow={t("pp.trophyEyebrow")} title={t("pp.tabTrophies")} />
          {profile
            ? <React.Suspense fallback={<SkeletonRows rows={4} />}><TrophyCase trophies={profile.trophies || []} /></React.Suspense>
            : <SkeletonRows rows={4} />}
        </Card>
      )}

      {tab === "istoric" && (
        <Card>
          <SectionTitle title={t("pp.seasonHistory")} />
          {profile
            ? <React.Suspense fallback={<SkeletonRows rows={4} />}><SeasonHistoryTable seasonRecords={profile.seasonRecords || []} /></React.Suspense>
            : <SkeletonRows rows={4} />}
        </Card>
      )}

      {(busy || tab === "echipa") && (
      <div className="grid xl:grid-cols-[1.05fr_1fr] gap-6 items-start">
        <Card style={{ padding: 0 }}>
          <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: `1px solid ${C.line}` }}>
            <h3 className="font-bold uppercase text-sm" style={{ color: C.ink, ...font }}>{t("mt.lotTitle")}</h3>
            {!busy && <span className="text-xs" style={{ color: C.slate, ...font }}>{t("mt.playersCount", { n: players.length })}</span>}
          </div>
          {busy ? (
            <div className="p-5">
              <SkeletonRows rows={9} cols={[{ w: "32%" }, { w: "9%" }, { w: "7%" }, { w: "7%" }, { w: "7%" }, { w: "20%" }, { w: "9%" }]} />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr style={{ borderBottom: `1px solid ${C.line}` }}>
                    <th className="text-left px-4 py-3 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("trf.thPlayer")}</th>
                    <th className="text-left px-3 py-3 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("trf.thPos")}</th>
                    {iconTh(BallIcon, t("mt.thGoals"))}
                    {iconTh(MvpIcon, t("mt.thMvps"))}
                    {iconTh(InfluenceIcon, t("mt.thInfluence"))}
                    <th className="px-3 py-3 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("trf.thLevel")}</th>
                    {iconTh(Clock, t("mt.thActive"))}
                  </tr>
                </thead>
                <tbody>
                  {[
                    starters.length > 0 && groupHeader(t("mt.starters"), starters.length),
                    ...starters.map((p, i) => row(p, i)),
                    bench.length > 0 && groupHeader(starters.length ? t("mt.bench") : t("mt.squadNoXI"), bench.length),
                    ...bench.map((p, i) => row(p, i)),
                  ]}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <h3 className="font-bold uppercase text-sm mb-3" style={{ color: C.ink, ...font }}>{t("mt.prim11Title")}</h3>
          <PitchFormation
            lineup={lineup}
            squad={players}
            primary={team?.color || C.turf}
            secondary={team?.color2 || "#FFFFFF"}
            loading={busy}
          />
          <div className="mt-4">
            <h4 className="text-xs uppercase tracking-widest mb-2" style={{ color: C.slate, ...font }}>{t("lu.tactics")}</h4>
            {busy ? (
              <div className="grid grid-cols-3 gap-2"><Skeleton h={46} /><Skeleton h={46} /><Skeleton h={46} /></div>
            ) : lineup && lineup.style ? (
              <div className="grid grid-cols-3 gap-2">
                {[
                  [t("tac.lblStyle"), tacLabel(t, "style", lineup.style)],
                  [t("tac.lblMarking"), tacLabel(t, "mark", lineup.marking)],
                  [t("tac.lblPressing"), tacLabel(t, "press", lineup.pressing)],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-md px-2 py-2 text-center" style={{ background: "#14181C" }}>
                    <div className="text-[9px] uppercase tracking-widest" style={{ color: "rgba(255,255,255,0.55)", ...font }}>{k}</div>
                    <div className="text-xs font-bold mt-0.5" style={{ color: "#fff", ...font }}>{v}</div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm" style={{ color: C.slate, ...font }}>{t("mt.noTactics")}</p>
            )}
          </div>
        </Card>
      </div>
      )}
      </TabSwap>
    </div>
  );
}


/* ---------------------------------------------------------
   PROFILE
--------------------------------------------------------- */
function Profile({ user, team, teamLoading, onUpdate, onLogout, onOpenProfile }) {
  const { t } = useI18n();
  const [names, setNames] = useState({ firstName: user.firstName, lastName: user.lastName, nationality: user.nationality || "" });
  const [pwd, setPwd] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [confirmResign, setConfirmResign] = useState(false);
  const [msg, setMsg] = useState({ type: "", text: "" });

  const saveNames = async () => {
    setMsg({});
    try {
      await api.updateProfile({ ...names, nationality: names.nationality || null });
      onUpdate();
      setMsg({ type: "ok", text: t("common.saved") });
    } catch (e) { setMsg({ type: "err", text: e.message }); }
  };

  const savePassword = async () => {
    setMsg({});
    if (pwd.newPassword !== pwd.confirm) { setMsg({ type: "err", text: t("prof.pwdMismatch") }); return; }
    try {
      await api.changePassword({ currentPassword: pwd.currentPassword, newPassword: pwd.newPassword });
      setPwd({ currentPassword: "", newPassword: "", confirm: "" });
      setMsg({ type: "ok", text: t("prof.pwdUpdated") });
    } catch (e) { setMsg({ type: "err", text: e.message }); }
  };

  const doResign = async () => {
    setMsg({});
    try {
      await api.resign();
      setConfirmResign(false);
      onUpdate();
      setMsg({ type: "ok", text: t("prof.resigned") });
    } catch (e) { setMsg({ type: "err", text: e.message }); }
  };

  return (
    <div className="flex flex-col gap-6 max-w-2xl">
      <SectionTitle eyebrow={t("prof.eyebrow")} title={t("prof.title")}
        right={<GhostButton onClick={onOpenProfile}>{t("prof.viewPublic")}</GhostButton>} />

      {msg.text && (msg.type === "ok" ? <SuccessNote>{msg.text}</SuccessNote> : <ErrorNote>{msg.text}</ErrorNote>)}

      <React.Suspense fallback={<Loader />}>
        <MyCardEditor />
      </React.Suspense>

      <Card>
        <h3 className="font-bold uppercase mb-4 text-sm" style={{ color: C.ink, ...font }}>{t("prof.personalData")}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>{t("auth.firstName")}</label>
            <input value={names.firstName} onChange={e => setNames(n => ({ ...n, firstName: e.target.value }))} className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, ...font }} />
          </div>
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>{t("auth.lastName")}</label>
            <input value={names.lastName} onChange={e => setNames(n => ({ ...n, lastName: e.target.value }))} className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, ...font }} />
          </div>
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>{t("auth.nationality")}</label>
            <select value={names.nationality} onChange={e => setNames(n => ({ ...n, nationality: e.target.value }))} className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, ...font }}>
              <option value="">—</option>
              {COUNTRIES.map(([code, name]) => <option key={code} value={code}>{flagEmoji(code)} {name}</option>)}
            </select>
          </div>
        </div>
        <div className="mt-3 text-xs" style={{ color: C.slate, ...font }}>{t("prof.emailLine", { email: user.email })}</div>
        <div className="mt-5"><PrimaryButton onClick={saveNames}>{t("prof.saveChanges")}</PrimaryButton></div>
      </Card>

      <Card>
        <h3 className="font-bold uppercase mb-4 text-sm" style={{ color: C.ink, ...font }}>{t("prof.changePassword")}</h3>
        <div className="grid grid-cols-1 gap-4">
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>{t("prof.currentPassword")}</label>
            <input type="password" value={pwd.currentPassword} onChange={e => setPwd(p => ({ ...p, currentPassword: e.target.value }))} className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, ...font }} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>{t("prof.newPassword")}</label>
              <input type="password" value={pwd.newPassword} onChange={e => setPwd(p => ({ ...p, newPassword: e.target.value }))} className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, ...font }} />
            </div>
            <div>
              <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>{t("prof.confirmPassword")}</label>
              <input type="password" value={pwd.confirm} onChange={e => setPwd(p => ({ ...p, confirm: e.target.value }))} className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, ...font }} />
            </div>
          </div>
        </div>
        <div className="mt-5"><PrimaryButton onClick={savePassword} disabled={!pwd.currentPassword || pwd.newPassword.length < 8}>{t("prof.updatePassword")}</PrimaryButton></div>
      </Card>

      <PushSettingsCard />

      {team ? (
        <Card style={{ borderColor: "#F0D3CF" }}>
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle size={16} color={C.red} />
            <h3 className="font-bold uppercase text-sm" style={{ color: C.red, ...font }}>{t("prof.dangerZone")}</h3>
          </div>
          <p className="text-sm mb-4" style={{ color: C.slate, ...font }}>
            {t("prof.resignBody", { team: team.name })}
          </p>
          {!confirmResign ? (
            <GhostButton tone="danger" onClick={() => setConfirmResign(true)}>{t("prof.resignBtn")}</GhostButton>
          ) : (
            <div className="flex items-center gap-3 p-3 rounded-lg" style={{ background: "#FBEDEB" }}>
              <span className="text-sm flex-1" style={{ color: C.red, ...font }}>{t("prof.resignConfirm")}</span>
              <button onClick={doResign} className="px-4 py-2 rounded-lg text-xs font-bold uppercase" style={{ background: C.red, color: "#fff", ...font }}>{t("common.confirm")}</button>
              <button onClick={() => setConfirmResign(false)} className="px-4 py-2 rounded-lg text-xs font-bold uppercase" style={{ border: `1px solid ${C.line}`, color: C.ink, ...font }}>{t("common.cancel")}</button>
            </div>
          )}
        </Card>
      ) : teamLoading ? (
        <Loader />
      ) : (
        <TeamPicker onSigned={onUpdate} />
      )}
    </div>
  );
}

/* ---------------------------------------------------------
   MANAGER ELECTION POLL — feed card (propose / vote)
--------------------------------------------------------- */
function ManagerPollFeed({ team, onChanged }) {
  const { t } = useI18n();
  const [poll, setPoll] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [proposing, setProposing] = useState(false);
  const [candId, setCandId] = useState("");

  const load = useCallback(() => {
    if (!team?.id) return;
    api.getManagerPoll(team.id).then(({ poll }) => setPoll(poll)).catch(() => {});
  }, [team?.id]);

  useEffect(() => {
    load();
    const stopPoll = setVisibleInterval(load, 30000);
    return stopPoll;
  }, [load]);

  const act = async (fn) => {
    setBusy(true); setError("");
    try { await fn(); load(); onChanged?.(); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  if (!team) return null;
  const candidates = (team.players || []).filter(p => !p.isBot && p.role !== "MANAGER");

  if (!poll) {
    return (
      <div className="rounded-xl p-4" style={{ background: "#F1F5F9", border: `1px solid ${C.line}` }}>
        {error && <div className="mb-2"><ErrorNote>{error}</ErrorNote></div>}
        {!proposing ? (
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="text-sm" style={{ color: C.slate, ...font }}>{t("poll.none")}</div>
            <button onClick={() => setProposing(true)} className="px-3 py-1.5 rounded-md text-xs font-bold uppercase inline-flex items-center gap-1.5" style={{ background: C.ink, color: C.chalk, ...font }}>
              <Vote size={13} /> {t("poll.propose")}
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 flex-wrap">
            <select value={candId} onChange={e => setCandId(e.target.value)} className="px-3 py-2 rounded-lg text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, ...font }}>
              <option value="">{t("poll.chooseCandidate")}</option>
              {candidates.map(p => <option key={p.id} value={p.id}>{p.firstName} {p.lastName}{p.position ? ` — ${p.position}` : ""}</option>)}
            </select>
            <PrimaryButton disabled={!candId || busy} onClick={() => act(() => api.startManagerPoll(team.id, candId).then(() => { setProposing(false); setCandId(""); }))}>{t("poll.start")}</PrimaryButton>
            <GhostButton onClick={() => { setProposing(false); setError(""); }}>{t("poll.cancelPropose")}</GhostButton>
          </div>
        )}
      </div>
    );
  }

  const { yes, no, eligible } = poll.tally;
  const totalVotes = yes + no;
  const yesPct = totalVotes ? Math.round((yes / totalVotes) * 100) : 0;
  const msLeft = new Date(poll.closesAt).getTime() - Date.now();
  const hLeft = Math.max(0, Math.floor(msLeft / 3600000));
  const mLeft = Math.max(0, Math.floor((msLeft % 3600000) / 60000));
  const cand = poll.candidate;
  const nc = poll.kind === "NO_CONFIDENCE";
  const need = poll.requiredPct || 51;
  const accent = nc ? C.red : "#3A5A8C";

  return (
    <div className="rounded-xl p-5" style={{ background: nc ? "#FBEDEB" : "#EEF4FF", border: `1.5px solid ${accent}` }}>
      {error && <div className="mb-2"><ErrorNote>{error}</ErrorNote></div>}
      <div className="flex items-center gap-2 mb-2">
        <Vote size={16} color={accent} />
        <span className="text-xs font-bold uppercase tracking-widest" style={{ color: accent, ...font }}>{nc ? t("poll.headerNoConfidence") : t("poll.headerNew")}</span>
      </div>
      {nc ? (
        <>
          <div className="text-sm font-semibold" style={{ color: C.ink, ...font }}>{t("poll.ncQuestion", { name: `${cand.firstName} ${cand.lastName}` })}</div>
          <div className="text-xs mt-0.5 mb-3" style={{ color: C.slate, ...font }}>{t("poll.ncNote")}</div>
        </>
      ) : (
        <div className="text-sm font-semibold mb-3" style={{ color: C.ink, ...font }}>
          {t("poll.questionPre")} <b>{cand.firstName} {cand.lastName}</b>{cand.position ? ` (${cand.position})` : ""} {t("poll.questionPost")}
        </div>
      )}

      <div className="flex gap-2 mb-3">
        <button onClick={() => act(() => api.voteManagerPoll(team.id, "YES"))} disabled={busy}
          className="px-6 py-2 rounded-lg text-sm font-bold uppercase" style={{ background: poll.myVote === "YES" ? C.turf : "#E4F1E9", color: poll.myVote === "YES" ? C.chalk : C.turf, ...font }}>{nc ? t("poll.ncYes") : t("poll.yes")}</button>
        <button onClick={() => act(() => api.voteManagerPoll(team.id, "NO"))} disabled={busy}
          className="px-6 py-2 rounded-lg text-sm font-bold uppercase" style={{ background: poll.myVote === "NO" ? C.red : "#F6E1DF", color: poll.myVote === "NO" ? "#fff" : C.red, ...font }}>{nc ? t("poll.ncNo") : t("poll.no")}</button>
      </div>

      <Bar value={yesPct} color={yesPct >= need ? C.turf : accent} />
      <div className="flex items-center justify-between mt-1.5 text-xs flex-wrap gap-1" style={{ color: C.slate, ...font }}>
        <span style={mono}>{t("poll.tally", { yes, no, pct: yesPct, eligible })}{need > 51 ? ` · ${t("poll.needPct", { pct: need })}` : ""}</span>
        <span>{t("poll.closesIn", { h: hLeft, m: mLeft })}</span>
      </div>

      {poll.canManage && (
        <button onClick={() => act(() => api.cancelManagerPoll(team.id))} disabled={busy} className="mt-3 text-xs font-bold uppercase" style={{ color: C.red, ...font }}>{t("poll.cancel")}</button>
      )}
    </div>
  );
}

/* ---------------------------------------------------------
   TRANSFERS — player-facing feed offers + manager panel
--------------------------------------------------------- */
function TransferOffersFeed({ onResolved }) {
  const { t } = useI18n();
  const [offers, setOffers] = useState([]);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api.myTransferOffers().then(({ offers }) => setOffers(offers)).catch(() => {});
  }, []);
  useEffect(load, [load]);

  const act = async (id, accept) => {
    setBusy(id); setError("");
    try {
      if (accept) await api.acceptTransferOffer(id);
      else await api.declineTransferOffer(id);
      load();
      onResolved?.();
    } catch (e) { setError(e.message); }
    finally { setBusy(null); }
  };

  if (offers.length === 0) return null;

  return (
    <div className="flex flex-col gap-3">
      {error && <ErrorNote>{error}</ErrorNote>}
      {offers.map(o => (
        <div key={o.id} className="rounded-xl p-5" style={{ background: "#FFF6E6", border: `1.5px solid ${C.amber}` }}>
          <div className="flex items-center gap-2 mb-2">
            <ArrowRightLeft size={16} color={C.amberDeep} />
            <span className="text-xs font-bold uppercase tracking-widest" style={{ color: C.amberDeep, ...font }}>{t("tof.newOffer")}</span>
          </div>
          <div className="flex items-center gap-3">
            <Badge team={normalizeTeam(o.toTeam)} size={40} />
            <div className="flex-1 text-sm" style={{ color: C.ink, ...font }}>
              {o.kind === "PURCHASE"
                ? <>{t("tof.purchasePre", { buyer: o.toTeam.name, seller: o.fromTeam?.name || t("tof.currentClub") })} <b className="inline-flex items-center gap-1" style={mono} title={fmtExact(o.fee)}><ResourceIcon cell={RESOURCE_ICON.CASH} size={14} />{fmtCompact(o.fee)}</b> {t("tof.purchasePost")}</>
                : <>{t("tof.join", { buyer: o.toTeam.name })}</>}
              <div className="text-xs mt-0.5" style={{ color: C.slate }}>{t("tof.fromLabel")} {o.fromManager.firstName} {o.fromManager.lastName} · {fmtDate(o.createdAt)}</div>
            </div>
          </div>
          <div className="flex gap-2 mt-3">
            <PrimaryButton onClick={() => act(o.id, true)} disabled={busy === o.id}>{busy === o.id ? "…" : t("tof.accept")}</PrimaryButton>
            <GhostButton onClick={() => act(o.id, false)} disabled={busy === o.id}>{t("tof.decline")}</GhostButton>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------
   MANAGER — kit colours (two colours, shown on player jerseys)
--------------------------------------------------------- */
function TeamColorsCard({ team, onChanged }) {
  const { t } = useI18n();
  const [c1, setC1] = useState(team?.color || C.turf);
  const [c2, setC2] = useState(team?.color2 || "#FFFFFF");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState(false);

  useEffect(() => {
    setC1(team?.color || C.turf);
    setC2(team?.color2 || "#FFFFFF");
  }, [team?.color, team?.color2]);

  const dirty = c1 !== (team?.color || C.turf) || c2 !== (team?.color2 || "#FFFFFF");

  const save = async () => {
    setBusy(true); setError(""); setOk(false);
    try {
      await api.updateTeamColors({ colorHex: c1, colorHex2: c2 });
      setOk(true);
      setTimeout(() => setOk(false), 2500);
      onChanged?.();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-5">
        <Jersey primary={c1} secondary={c2} size={54} />
        <div className="flex-1 min-w-[220px]">
          <h3 className="font-bold uppercase text-sm mb-3" style={{ color: C.ink, ...font }}>{t("mt.teamColors")}</h3>
          <div className="flex flex-wrap gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("mt.colorPrimary")}</span>
              <input type="color" value={c1} onChange={e => setC1(e.target.value)}
                className="w-16 h-10 rounded-lg cursor-pointer" style={{ border: `1px solid ${C.line}` }} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("mt.colorSecondary")}</span>
              <input type="color" value={c2} onChange={e => setC2(e.target.value)}
                className="w-16 h-10 rounded-lg cursor-pointer" style={{ border: `1px solid ${C.line}` }} />
            </label>
          </div>
        </div>
        <PrimaryButton onClick={save} disabled={busy || !dirty}>{busy ? t("lu.saving") : t("mt.saveColors")}</PrimaryButton>
      </div>
      {error && <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
      {ok && <div className="mt-3"><SuccessNote>{t("mt.colorsSaved")}</SuccessNote></div>}
    </Card>
  );
}

/* ---------------------------------------------------------
   MANAGER — GESTIONARE ECHIPĂ
--------------------------------------------------------- */
function ManageTeam({ team, onChanged, onOpenPlayer, onOpenClub }) {
  const { t } = useI18n();
  const [toRemove, setToRemove] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("echipa");

  if (!team) return <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("squad.noTeam")}</p></Card>;
  const kickLocked = (team.managerAuthority ?? 50) < 40;

  const confirmRemove = async () => {
    setError("");
    try {
      await api.kickPlayer(toRemove.id);
      setToRemove(null);
      onChanged();
    } catch (e) { setError(e.message); }
  };

  const iconTh = (Icon, label) => (
    <th className="px-3 py-3 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }} title={label}>
      <span className="inline-flex items-center justify-center"><Icon size={14} color={C.amberDeep} /></span>
    </th>
  );

  return (
    <div className="flex flex-col gap-6">
      <SectionTitle eyebrow={t("mt.eyebrow")} title={t("nav.manage")} />
      <Tabs tabs={[{ id: "echipa", label: t("mt.tabTeam") }, { id: "tactica", label: t("mt.tabTactics") }, { id: "transferuri", label: t("mt.tabTransfers") }]} active={tab} onChange={setTab} />
      {error && <ErrorNote>{error}</ErrorNote>}

      {(tab === "transferuri" || (tab === "echipa" && toRemove)) && (
      <TabSwap k={tab} className="flex flex-col gap-6">
      {tab === "transferuri" && (
        <React.Suspense fallback={<Loader />}>
          <TransferHub onChanged={onChanged} onOpenPlayer={onOpenPlayer} onOpenClub={onOpenClub} />
        </React.Suspense>
      )}

      {tab === "echipa" && toRemove && (
        <Card style={{ borderColor: "#F0D3CF", background: "#FBEDEB" }}>
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle size={16} color={C.red} />
            <h3 className="font-bold uppercase text-sm" style={{ color: C.red, ...font }}>{t("mt.confirmKick")}</h3>
          </div>
          <p className="text-sm mb-4" style={{ color: C.ink, ...font }}>
            {t("mt.kickBody", { name: `${toRemove.firstName} ${toRemove.lastName}` })}
          </p>
          <div className="flex gap-3">
            <button onClick={confirmRemove} className="px-4 py-2 rounded-lg text-xs font-bold uppercase" style={{ background: C.red, color: "#fff", ...font }}>{t("mt.confirmKick")}</button>
            <button onClick={() => setToRemove(null)} className="px-4 py-2 rounded-lg text-xs font-bold uppercase" style={{ border: `1px solid ${C.line}`, color: C.ink, background: C.paper, ...font }}>{t("common.cancel")}</button>
          </div>
        </Card>
      )}

      </TabSwap>
      )}

      {(tab === "echipa" || tab === "tactica") && (
        <React.Suspense fallback={<Loader />}>
          {/* One Lineup instance for both tabs: "Echipă" shows squad + pitch,
              "Tactică & club" shows tactics, roles, authority and colours. */}
          <Lineup
            team={team}
            view={tab === "echipa" ? "pitch" : "tactics"}
            renderSquad={(dnd) => (
              <Card style={{ padding: 0, position: "relative" }}>
                <div {...dnd.dropZoneProps}>
                {/* Dragging a pitch player back here takes him out of the XI. */}
                {dnd.benchDropActive && (
                  <div className="absolute inset-0 z-20 rounded-xl flex items-center justify-center pointer-events-none"
                    style={{ background: dnd.overBench ? "rgba(214,69,65,0.12)" : "rgba(11,20,32,0.04)", border: `2px dashed ${dnd.overBench ? C.red : C.mist}` }}>
                    <span className="px-3 py-1.5 rounded-full text-xs font-bold uppercase inline-flex items-center gap-1.5" style={{ background: C.paper, color: dnd.overBench ? C.red : C.slate, boxShadow: "0 2px 8px rgba(0,0,0,0.12)", ...font }}>
                      <UserMinus size={13} /> {t("lu.dropToBench")}
                    </span>
                  </div>
                )}
                <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: `1px solid ${C.line}` }}>
                  <h3 className="font-bold uppercase text-sm" style={{ color: C.ink, ...font }}>{t("mt.squadTitle")}</h3>
                  <span className="text-xs" style={{ color: C.slate, ...font }}>{t("mt.playersCount", { n: team.players.length })}</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr style={{ borderBottom: `1px solid ${C.line}` }}>
                        <th className="text-left px-4 py-3 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("trf.thPlayer")}</th>
                        <th className="text-left px-3 py-3 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("trf.thPos")}</th>
                        {iconTh(BallIcon, t("mt.thGoals"))}
                        {iconTh(MvpIcon, t("mt.thMvps"))}
                        {iconTh(InfluenceIcon, t("mt.thInfluence"))}
                        <th className="px-3 py-3 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("trf.thLevel")}</th>
                        <th className="px-3 py-3 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("mt.thActive")}</th>
                        <th className="px-3 py-3" />
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const { starters, bench } = orderSquad(team.players, dnd.loading ? team.lineup : dnd.liveLineup);
                        const groupHeader = (label, count) => (
                          <tr key={`h-${label}`} style={{ background: "#F7F8F6" }}>
                            <td colSpan={8} className="px-4 py-1.5 text-[11px] font-bold uppercase tracking-widest" style={{ color: C.slate, ...font }}>
                              {label} <span style={{ color: C.mist }}>· {count}</span>
                            </td>
                          </tr>
                        );
                        const row = (p) => {
                          const drag = dnd.rowProps(p.id);
                          return (
                          <tr key={p.id} {...drag} style={{ borderBottom: `1px solid ${C.line}`, ...(drag.style || {}) }} className="hover:bg-black/1.5" title={dnd.canDrag(p.id) ? t("lu.dragOne") : undefined}>
                            <td className="px-4 py-2.5 font-semibold">
                              <span className="flex items-center gap-1.5">
                                {dnd.canDrag(p.id) && <GripVertical size={13} color={C.mist} className="shrink-0" />}
                                <button onClick={() => onOpenPlayer(p.id)} className="hover:underline flex items-center gap-1.5 whitespace-nowrap" style={{ color: C.turf, ...font }}>
                                  <FlagIcon nationality={p.nationality} />{p.firstName} {p.lastName}
                                </button>
                              </span>
                            </td>
                            <td className="px-3 py-2.5"><PositionBadge pos={p.position} /></td>
                            <td className="px-3 py-2.5 text-center"><GoalsBadge goals={p.seasonGoals} title={t("mt.thGoals")} /></td>
                            <td className="px-3 py-2.5 text-center"><MvpBadge count={p.seasonMvps} title={t("mt.thMvps")} /></td>
                            <td className="px-3 py-2.5 text-center whitespace-nowrap" title={t("mt.thInfluence")}>{Math.round(p.seasonInfluence || 0) > 0 && <span className="inline-flex items-center gap-1" style={mono}>{fmtCompact(Math.round(p.seasonInfluence))}<InfluenceIcon size={16} /></span>}</td>
                            <td className="px-3 py-2.5 text-center"><LevelBadge level={p.level} size={24} /></td>
                            <td className="px-3 py-2.5 text-center"><LoginSignal lastLoginAt={p.lastLoginAt} /></td>
                            <td className="px-3 py-2.5 text-right">
                              <button onClick={() => setToRemove(p)} disabled={kickLocked}
                                title={kickLocked ? t("auth.kickLocked") : t("mt.kick")} className="inline-flex disabled:opacity-30 disabled:cursor-not-allowed" style={{ color: C.red }}>
                                <UserX size={16} />
                              </button>
                            </td>
                          </tr>
                          );
                        };
                        return [
                          starters.length > 0 && groupHeader(t("mt.starters"), starters.length),
                          ...starters.map(row),
                          bench.length > 0 && groupHeader(starters.length ? t("mt.bench") : t("mt.squadNoXI"), bench.length),
                          ...bench.map(row),
                        ];
                      })()}
                    </tbody>
                  </table>
                </div>
                </div>
              </Card>
            )}
          >
            <div className="grid lg:grid-cols-2 gap-6 items-start">
              <AuthorityCard teamId={team.id} refreshKey={team.managerAuthority} />
              <TeamColorsCard team={team} onChanged={onChanged} />
            </div>
          </Lineup>
        </React.Suspense>
      )}
    </div>
  );
}


/* ---------------------------------------------------------
   EVENTS (Evenimente) — live-event banner + player page
--------------------------------------------------------- */
function EventChip({ event }) {
  const { t } = useI18n();
  const meta = eventMeta(event.type);
  const Icon = meta.icon;
  const cd = useCountdown(event.endsAt);
  return (
    <div
      className="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-md"
      style={{
        background: "linear-gradient(180deg, #16263a 0%, #0B1420 100%)",
        border: `1px solid ${meta.accent}66`,
        boxShadow: `0 0 0 1px rgba(255,255,255,0.03) inset, 0 2px 10px -2px ${meta.accent}55`,
      }}
    >
      <span
        className="inline-flex items-center justify-center shrink-0"
        style={{
          width: 20, height: 20, borderRadius: 5,
          background: `linear-gradient(135deg, ${meta.accent}, ${meta.accent}88)`,
          boxShadow: `0 0 8px -1px ${meta.accent}`,
        }}
      >
        <Icon size={12} color="#0B1420" strokeWidth={2.6} />
      </span>
      <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: C.chalk, ...font, letterSpacing: 0.4 }}>{eventLabel(event.type, t)}</span>
      <span className="text-[11px] font-bold inline-flex items-center gap-1 pl-2 ml-0.5" style={{ color: C.amber, ...mono, borderLeft: `1px solid ${meta.accent}44` }}>
        <Clock size={11} /> {cd.label}
      </span>
    </div>
  );
}

/** Cover-image header for one event — used by the Evenimente cards and the
 *  dashboard event strip. `onGo` fires the CTA that jumps to the page the
 *  event references (training / matches / predictions / this page). */
function EventCoverHeader({ event, height = 132, compact = false, showLink = true, onGo }) {
  const { t } = useI18n();
  const meta = eventMeta(event.type);
  const Icon = meta.icon;
  const cd = useCountdown(event.endsAt);
  return (
    <div className="relative overflow-hidden" style={{ minHeight: height }}>
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `linear-gradient(105deg, rgba(11,20,32,0.93), rgba(11,20,32,0.55) 58%, ${meta.accent}66), url(${meta.cover})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      />
      <div className="relative z-10 p-4 md:p-5 flex flex-col justify-between gap-3" style={{ minHeight: height }}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: "rgba(255,255,255,0.16)" }}>
              <Icon size={17} color="#fff" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-[0.2em] font-bold" style={{ color: C.amber, ...font }}>{t("ev.activeEvent")}</div>
              <div className="text-base md:text-lg font-bold leading-tight" style={{ color: C.chalk, ...font }}>{eventLabel(event.type, t)}</div>
            </div>
          </div>
          <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold" style={{ background: "rgba(11,20,32,0.55)", color: C.chalk, ...mono }}>
            <Clock size={11} color={C.amber} /> {cd.label}
          </span>
        </div>
        {!compact && event.blurb && (
          <p className="text-xs max-w-md" style={{ color: "rgba(245,247,242,0.82)", ...font }}>{event.blurb}</p>
        )}
        {showLink && onGo && (
          <button
            onClick={onGo}
            className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wide"
            style={{ background: C.amber, color: C.ink, ...font }}
          >
            {eventLinkLabel(event.type, t)} <ArrowUpRight size={12} />
          </button>
        )}
      </div>
    </div>
  );
}

function EventsBanner({ page }) {
  const { t } = useI18n();
  const [events, setEvents] = useState([]);
  useEffect(() => {
    let alive = true;
    const load = () => api.getActiveEvents().then(({ events }) => { if (alive) setEvents(events || []); }).catch(() => {});
    load();
    const stopPoll = setVisibleInterval(load, 60000);
    return () => { alive = false; stopPoll(); };
  }, []);
  // The dashboard has its own rich event strip and the Evenimente page shows
  // the full cards, so keep the compact bar off both.
  if (page === "dashboard" || page === "events" || events.length === 0) return null;
  return (
    <div className="mb-5 flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em]" style={{ color: C.amberDeep, ...font }}>
        <Sparkles size={12} /> {t("ev.activeEvents")}
      </span>
      {events.map(e => <EventChip key={e.id} event={e} />)}
    </div>
  );
}

/** Modern events strip for the dashboard — cover mini-cards with countdown
 *  and a CTA to the page each event references. */
function DashboardEvents({ setPage }) {
  const { t } = useI18n();
  const [events, setEvents] = useState([]);
  useEffect(() => {
    let alive = true;
    const load = () => api.getActiveEvents().then(({ events }) => { if (alive) setEvents(events || []); }).catch(() => {});
    load();
    const stopPoll = setVisibleInterval(load, 60000);
    return () => { alive = false; stopPoll(); };
  }, []);
  if (events.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Sparkles size={15} color={C.amberDeep} />
        <span className="text-sm font-bold uppercase tracking-widest" style={{ color: C.ink, ...font }}>{t("ev.activeEvents")}</span>
        <span className="text-xs font-bold px-2 py-0.5 rounded-full" style={{ background: C.amber, color: C.ink, ...mono }}>{events.length}</span>
        <button onClick={() => setPage("events")} className="ml-auto inline-flex items-center gap-1 text-[11px] font-bold uppercase" style={{ color: C.turf, ...font }}>
          {t("ev.seeAll")} <ArrowUpRight size={12} />
        </button>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        {events.map(e => {
          const meta = eventMeta(e.type);
          return (
            <div key={e.id} className="rounded-xl overflow-hidden transition-transform hover:scale-[1.01]" style={{ border: `1px solid ${C.line}` }}>
              <EventCoverHeader event={e} height={120} compact onGo={() => setPage(meta.link)} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

// One prize card on the reel — a resource icon + its amount (or "nothing").
// Falls back to parsing the label ("+150 bani", "+25 energie", "+1 token")
// so the reel still reads right even if the API hasn't sent the amounts yet.
const CARD_W = 96;
function prizeCell(p) {
  let cash = p.cash || 0, tokens = p.tokens || 0, energy = p.energy || 0;
  if (!cash && !tokens && !energy && p.label) {
    const num = parseInt((p.label.match(/\d+/) || [0])[0], 10) || 0;
    if (/ban/i.test(p.label)) cash = num;
    else if (/energ/i.test(p.label)) energy = num;
    else if (/token/i.test(p.label)) tokens = num;
  }
  if (cash > 0) return { kind: "cash", cell: RESOURCE_ICON.CASH, amount: cash, tint: "#F6E7C8" };
  if (tokens > 0) return { kind: "tokens", cell: RESOURCE_ICON.TOKENS, amount: tokens, tint: "#E2ECF6" };
  if (energy > 0) return { kind: "energy", cell: RESOURCE_ICON.ENERGY, amount: energy, tint: "#E4F1E9" };
  return { kind: "none", cell: null, amount: null, tint: "#2A323A" };
}
function ReelCard({ p, highlight }) {
  const { kind, cell, amount, tint } = prizeCell(p);
  return (
    <div
      className={`shrink-0 flex flex-col items-center justify-center gap-1 ${highlight ? "fl-anim-win-flash" : ""}`}
      style={{
        width: CARD_W, height: "100%", borderRight: "1px solid rgba(255,255,255,0.08)",
        background: highlight ? "rgba(242,169,59,0.16)" : "transparent",
        borderRadius: highlight ? 10 : 0,
      }}
    >
      <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style={{ background: tint }}>
        {kind === "cash" ? <Coins size={20} color="#B4881F" strokeWidth={2.4} />
          : kind === "tokens" ? <Ticket size={20} color="#2E74C9" strokeWidth={2.4} />
          : kind === "energy" ? <Zap size={20} color="#1F6F4A" strokeWidth={2.4} fill="#1F6F4A" />
          : <X size={18} color="#8FA097" strokeWidth={2.6} />}
      </div>
      <span className="text-xs font-bold" style={{ color: amount == null ? "rgba(255,255,255,0.45)" : "#fff", ...mono }}>
        {amount == null ? "—" : `+${amount}`}
      </span>
    </div>
  );
}

function RewardWheel({ event, onUserChanged, onReload }) {
  const { t } = useI18n();
  const reduced = useReducedMotion();
  const me = event.me || {};
  const prizes = me.prizes || [];
  const n = Math.max(1, prizes.length);
  const cd = useCountdown(me.canSpin ? null : me.nextSpinAt);

  const wrapRef = useRef(null);
  const [w, setW] = useState(360);
  const [offset, setOffset] = useState(0);
  const [anim, setAnim] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState(null);
  const [landedAt, setLandedAt] = useState(null); // strip index of the winning card
  const [confetti, setConfetti] = useState(false);
  const [error, setError] = useState("");

  React.useLayoutEffect(() => {
    const measure = () => { if (wrapRef.current) setW(wrapRef.current.clientWidth); };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const LOOPS = 20;
  const TARGET_COPY = 12;
  const strip = prizes.length ? Array.from({ length: LOOPS }, () => prizes).flat() : [];

  const destFor = (idx) => (TARGET_COPY * n + idx) * CARD_W + CARD_W / 2 - w / 2;

  const spin = async () => {
    if (!prizes.length) return;
    setError(""); setResult(null); setLandedAt(null); setConfetti(false); setSpinning(true);
    try {
      const res = await api.spinWheel(event.id);
      const idx = res.prize.prizeIndex ?? 0;
      const dest = destFor(idx);
      const finish = () => {
        setSpinning(false);
        setResult(res.prize);
        setLandedAt(TARGET_COPY * n + idx);
        setConfetti(true);
        setTimeout(() => setConfetti(false), 900);
        onUserChanged?.();
        onReload?.();
      };
      if (reduced) {
        setAnim(false);
        setOffset(dest);
        finish();
        return;
      }
      const cycles = 6;
      const from = dest - cycles * n * CARD_W;
      setAnim(false);
      setOffset(from);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setAnim(true);
          setOffset(dest);
        });
      });
      setTimeout(finish, 4000);
    } catch (e) {
      setError(e.message);
      setSpinning(false);
    }
  };

  return (
    <div className="flex flex-col items-center gap-4 w-full">
      <div
        ref={wrapRef}
        className="fl-reel-mask relative w-full"
        style={{ maxWidth: 420, height: 108, borderRadius: 14, overflow: "hidden", background: "#14181c", border: `2px solid ${C.ink}`, "--reel-edge": "#14181c" }}
      >
        {/* centre marker */}
        <div style={{ position: "absolute", left: "50%", top: 0, bottom: 0, width: 2, marginLeft: -1, background: C.amber, zIndex: 4, boxShadow: "0 0 10px rgba(242,169,59,0.9)" }} />
        <div style={{ position: "absolute", left: "50%", top: 2, marginLeft: -7, width: 0, height: 0, borderLeft: "7px solid transparent", borderRight: "7px solid transparent", borderTop: `10px solid ${C.amber}`, zIndex: 5 }} />
        <div style={{ position: "absolute", left: "50%", bottom: 2, marginLeft: -7, width: 0, height: 0, borderLeft: "7px solid transparent", borderRight: "7px solid transparent", borderBottom: `10px solid ${C.amber}`, zIndex: 5 }} />

        {/* reel strip */}
        {strip.length > 0 ? (
          <div
            className="absolute top-0 flex"
            style={{
              height: "100%", left: 0,
              transform: `translateX(${-offset}px)`,
              transition: anim ? "transform 3.8s cubic-bezier(.12,.62,.14,1)" : "none",
              willChange: "transform",
            }}
          >
            {strip.map((p, i) => <ReelCard key={i} p={p} highlight={landedAt === i} />)}
          </div>
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-xs" style={{ color: "rgba(255,255,255,0.5)", ...font }}>—</div>
        )}

        {/* win confetti */}
        {confetti && (
          <div className="absolute inset-0 pointer-events-none z-6 flex items-center justify-center">
            {Array.from({ length: 16 }).map((_, i) => {
              const ang = (i / 16) * Math.PI * 2;
              const dist = 46 + (i % 4) * 14;
              return (
                <span
                  key={i}
                  className="fl-anim-burst absolute"
                  style={{
                    width: 6, height: 6, borderRadius: 1,
                    background: i % 3 === 0 ? C.amber : i % 3 === 1 ? C.turf : "#fff",
                    "--tx": `${Math.cos(ang) * dist}px`, "--ty": `${Math.sin(ang) * dist}px`,
                  }}
                />
              );
            })}
          </div>
        )}
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}
      {result && (
        <div className="fl-anim-pop text-sm font-bold px-3 py-1.5 rounded-lg" style={{ background: "#E4F1E9", color: C.turf, ...font }}>
          {t("ev.won", { label: result.label })}
        </div>
      )}
      <PrimaryButton onClick={spin} disabled={spinning || !me.canSpin || !prizes.length}>
        {spinning ? t("ev.spinning") : me.canSpin ? t("ev.spinWheel") : t("ev.availableIn", { t: cd.label })}
      </PrimaryButton>
    </div>
  );
}

function PositionChanger({ event, user, onUserChanged }) {
  const { t } = useI18n();
  const me = event.me || {};
  const cost = me.tokenCost ?? 50;
  const [pos, setPos] = useState(user.position || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const change = async () => {
    setError(""); setDone(""); setBusy(true);
    try {
      await api.changeEventPosition(event.id, pos);
      setDone(t("ev.posChanged", { pos }));
      onUserChanged?.();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const blocked = me.oncePerEvent && !me.canChange;

  return (
    <div className="flex flex-col gap-3">
      <div className="text-sm" style={{ color: C.slate, ...font }}>
        {t("ev.currentPos")} <b style={{ color: C.ink }}>{user.position || "—"}</b> · {t("ev.cost")} <b style={{ color: C.ink }}>{cost} {t("ev.tokensUnit")}</b> · {t("ev.youHave")} <b style={{ color: C.ink }}>{user.tokens}</b>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      {done && <SuccessNote>{done}</SuccessNote>}
      <div className="flex items-center gap-2 flex-wrap">
        <select value={pos} onChange={e => setPos(e.target.value)} className="px-3 py-2 rounded-lg text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, ...font }}>
          <option value="">{t("auth.choosePosition")}</option>
          {(me.positions || VALID_POSITIONS).map(p => <option key={p} value={p}>{p} — {VALID_POSITIONS.includes(p) ? t(`pos.${p}`) : p}</option>)}
        </select>
        <PrimaryButton onClick={change} disabled={busy || blocked || !pos || pos === user.position || user.tokens < cost}>
          {busy ? "…" : t("ev.changePosBtn", { cost })}
        </PrimaryButton>
      </div>
      {blocked && <p className="text-xs" style={{ color: C.slate, ...font }}>{t("ev.posUsedAlready")}</p>}
    </div>
  );
}

function SuperbetInfo({ event, setPage }) {
  const { t } = useI18n();
  const me = event.me || {};
  return (
    <div className="flex flex-col gap-3">
      <div className="text-sm" style={{ color: C.slate, ...font }}>
        {t("ev.superbetsLeft")} <b style={{ color: C.ink }}>{me.grantsRemaining ?? 0}</b> · {t("ev.multiplierLabel")} <b style={{ color: C.ink }}>×{me.multiplier ?? 10}</b>
      </div>
      <p className="text-xs" style={{ color: C.slate, ...font }}>
        {t("ev.superbetBody", { m: me.multiplier ?? 10 })}
      </p>
      <div><PrimaryButton onClick={() => setPage("predictions")} disabled={(me.grantsRemaining ?? 0) <= 0}>{t("ev.goPredictions")}</PrimaryButton></div>
    </div>
  );
}

function EventCard({ event, user, onUserChanged, onReload, setPage }) {
  const { t } = useI18n();
  const meta = eventMeta(event.type);
  const claimType = ["REWARD_WHEEL", "POSITION_CHANGE", "SUPERBET"].includes(event.type);
  // On this page the wheel / position actions already live in the card body,
  // so a "go to Evenimente" CTA would be circular — hide it for those.
  const showLink = meta.link !== "events";
  return (
    <div className="rounded-2xl overflow-hidden self-start w-full" style={{ border: `1px solid ${C.line}`, background: "#fff" }}>
      <EventCoverHeader event={event} height={140} showLink={showLink} onGo={() => setPage(meta.link)} />
      <div className="p-5">
        {event.type === "REWARD_WHEEL" && <RewardWheel event={event} onUserChanged={onUserChanged} onReload={onReload} />}
        {event.type === "POSITION_CHANGE" && <PositionChanger event={event} user={user} onUserChanged={onUserChanged} />}
        {event.type === "SUPERBET" && <SuperbetInfo event={event} setPage={setPage} />}
        {!claimType && (
          <div className="flex items-start gap-2 text-xs" style={{ color: C.slate, ...font }}>
            <Check size={14} color={C.turf} className="mt-0.5 shrink-0" />
            <span>{t("ev.autoActive")}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function EventsPage({ user, onUserChanged, setPage }) {
  const { t } = useI18n();
  const [events, setEvents] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api.getActiveEvents().then(({ events }) => setEvents(events || [])).catch(e => setError(e.message));
  }, []);
  useEffect(() => {
    load();
    const stopPoll = setVisibleInterval(load, 30000);
    return stopPoll;
  }, [load]);

  return (
    <div className="flex flex-col gap-6">
      <CoverHeader image={EVENTS_PAGE_COVER} eyebrow={t("ev.eyebrow")} title={t("nav.events")} />
      {error && <ErrorNote>{error}</ErrorNote>}
      {events && events.length === 0 && (
        <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("ev.none")}</p></Card>
      )}
      {events && events.length > 0 && (
        <div className="grid lg:grid-cols-2 gap-5 items-start">
          {events.map(e => (
            <EventCard key={e.id} event={e} user={user} onUserChanged={onUserChanged} onReload={load} setPage={setPage} />
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------
   ROOT APP
--------------------------------------------------------- */
function Main({ user, setUser, progression, setProgression, onLogout }) {
  // Land straight on the Shop tab when the browser just came back from a
  // Stripe Checkout redirect (success_url/cancel_url — see Shop's
  // handleStripeReturn effect for what happens with the `shop=` param once we're there).
  const [page, setPage] = useState(() => (
    isAdminHash() && user.role?.toLowerCase() === "admin" ? "admin"
      : new URLSearchParams(window.location.search).get("shop") ? "shop" : "dashboard"
  ));
  // Re-register an existing push subscription for this account (no prompt).
  useEffect(() => { refreshPushSubscription(); }, [user.id]);

  // Browser back/forward across the admin's #/admin/<section> links.
  useEffect(() => {
    if (user.role?.toLowerCase() !== "admin") return;
    const onHash = () => setPage((p) => (isAdminHash() ? "admin" : p === "admin" ? "dashboard" : p));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [user.role]);
  const [team, setTeam] = useState(null);
  // Start "loading" when the user has a club, so the first render doesn't
  // treat them as a free agent before the team request has even started.
  const [teamLoading, setTeamLoading] = useState(() => !!user.teamId);
  const [stadiumMatchId, setStadiumMatchId] = useState(null);
  const [stadiumReturn, setStadiumReturn] = useState("match");
  const [clubTeamId, setClubTeamId] = useState(null);
  const [playerProfileId, setPlayerProfileId] = useState(null);
  const [returnPage, setReturnPage] = useState("dashboard");
  const [chatPeerId, setChatPeerId] = useState(null);
  const [unreadDM, setUnreadDM] = useState({ count: 0, friendRequests: 0 });
  // When the Competitions page is opened from a club header's league link,
  // this carries which league it should land on.
  const [compLeagueId, setCompLeagueId] = useState(null);

  const role = user.role.toLowerCase();
  const isAdmin = role === "admin";

  const loadTeam = useCallback(() => {
    if (!user.teamId) { setTeam(null); return; }
    setTeamLoading(true);
    api.getTeam(user.teamId).then(({ team }) => setTeam(normalizeTeam(team))).catch(() => setTeam(null)).finally(() => setTeamLoading(false));
  }, [user.teamId]);

  useEffect(loadTeam, [loadTeam]);

  const refreshMe = () => api.me().then(({ user: u, progression: p }) => { setUser(u); setProgression(p); });
  const applyUpdate = (u, p) => { setUser(u); setProgression(p); };

  const openStadium = (matchId) => { setStadiumReturn(p => (page === "stadium" ? p : page)); setStadiumMatchId(matchId); setPage("stadium"); };
  const openClub = (teamId) => { setReturnPage(p => (page === "club" || page === "playerProfile") ? p : page); setClubTeamId(teamId); setPage("club"); };
  const openPlayer = (userId) => { setReturnPage(p => (page === "club" || page === "playerProfile") ? p : page); setPlayerProfileId(userId); setPage("playerProfile"); };
  const openChat = (userId) => { setChatPeerId(userId ? { id: userId, at: Date.now() } : null); setPage("chat"); };
  const openCompetitions = (leagueId) => { setCompLeagueId(leagueId || null); setPage("competitions"); };

  // Navbar unread badge (direct messages + pending friend requests).
  const refreshUnread = useCallback(() => {
    api.chatUnreadCount().then(setUnreadDM).catch(() => {});
  }, []);
  useEffect(() => {
    refreshUnread();
    const stopPoll = setVisibleInterval(refreshUnread, 25000);
    return stopPoll;
  }, [refreshUnread]);
  // Opening the chat from the navbar starts on the conversation list, not on
  // whatever peer a profile "message" button last targeted.
  useEffect(() => { if (page !== "chat") setChatPeerId(null); }, [page]);

  // Keeps the navbar's energy value in sync with the backend's +1/5min
  // regen job even if the player doesn't trigger any action themselves.
  useEffect(() => {
    const stopPoll = setVisibleInterval(refreshMe, 60000);
    return stopPoll;
  }, []);

  // One-time onboarding tutorial + "you were elected manager" notice.
  const [tutorialDone, setTutorialDone] = useState(false);
  const [mgrNoticeDone, setMgrNoticeDone] = useState(false);
  const showTutorial = role !== "admin" && !user.tutorialSeenAt && !tutorialDone;
  const showMgrNotice = !!user.managerElectedAt && !mgrNoticeDone && !showTutorial;

  const finishTutorial = () => { setTutorialDone(true); api.markTutorialSeen().then(refreshMe).catch(() => {}); };
  const dismissMgrNotice = () => { setMgrNoticeDone(true); api.dismissManagerNotice().then(refreshMe).catch(() => {}); };

  // Per-page one-time coach tips.
  const [pageTipsDismissed, setPageTipsDismissed] = useState(() => new Set());
  const seenPageTips = useMemo(() => {
    try { const a = JSON.parse(user.pageTipsSeenJson || "[]"); return new Set(Array.isArray(a) ? a : []); }
    catch { return new Set(); }
  }, [user.pageTipsSeenJson]);
  const tipPage = PAGE_TIP_STICKER[page] ? page : null;
  const showPageTip = role !== "admin" && !showTutorial && !showMgrNotice
    && tipPage && !seenPageTips.has(tipPage) && !pageTipsDismissed.has(tipPage);
  const dismissPageTip = () => {
    const p = tipPage;
    setPageTipsDismissed(s => new Set(s).add(p));
    api.markPageTipSeen(p).then(refreshMe).catch(() => {});
  };

  const shellPage = page === "stadium"
    ? (["club", "playerProfile", "stadium"].includes(stadiumReturn) ? "match" : stadiumReturn)
    : (page === "club" || page === "playerProfile") ? (returnPage === "club" || returnPage === "playerProfile" ? "dashboard" : returnPage) : page;

  // The admin panel replaces the game shell with its own full-screen layout.
  if (page === "admin" && role === "admin") {
    return (
      <React.Suspense fallback={<Loader />}>
        <AdminApp user={user} onExit={() => setPage("dashboard")} onLogout={onLogout} />
      </React.Suspense>
    );
  }

  return (
    <Shell role={role} page={shellPage} setPage={setPage} team={team} user={user} progression={progression} onLogout={onLogout} onOpenClub={openClub} unreadDM={unreadDM}>
      <React.Suspense fallback={<Loader />}>
        {page === "dashboard" && <Dashboard team={team} teamLoading={teamLoading} user={user} progression={progression} setPage={setPage} onTeamChanged={refreshMe} onUserChanged={refreshMe} onOpenClub={openClub} onOpenMatch={openStadium} onOpenPlayer={openPlayer} />}
        {page === "training" && <Training user={user} progression={progression} onUpdate={applyUpdate} onNavigate={setPage} />}
        {page === "shop" && <Shop user={user} onUpdate={applyUpdate} onNavigate={setPage} />}
        {page === "team" && <MyTeamView team={team} loading={teamLoading} onOpenPlayer={openPlayer} onOpenCompetitions={openCompetitions} />}
        {page === "competitions" && <Competitions isAdmin={isAdmin} team={team} initialLeagueId={compLeagueId} onOpenClub={openClub} onOpenMatch={openStadium} onOpenPlayer={openPlayer} />}
        {page === "match" && <PlayerMatches team={team} onOpenMatch={openStadium} onOpenClub={openClub} />}
        {page === "events"  && <EventsPage user={user} onUserChanged={refreshMe} setPage={setPage} />}
        {page === "predictions"  && <Predictions onUserChanged={refreshMe} onOpenMatch={openStadium} onOpenClub={openClub} />}
        {page === "stadium" && stadiumMatchId && (
          <Stadium matchId={stadiumMatchId} user={user} isAdmin={isAdmin} onBack={() => setPage(stadiumReturn || "match")} onUserChanged={refreshMe} onUserPatch={(patch) => setUser(u => (u ? { ...u, ...patch(u) } : u))} onOpenClub={openClub} />
        )}
        {page === "club" && clubTeamId && <ClubPage teamId={clubTeamId} onBack={() => setPage(returnPage)} onOpenPlayer={openPlayer} onOpenCompetitions={openCompetitions} />}
        {page === "playerProfile" && playerProfileId && <PlayerProfilePage userId={playerProfileId} me={user} onBack={() => setPage(returnPage)} onOpenClub={openClub} onMessage={openChat} onUserChanged={refreshMe} />}
        {(page === "chat" || page === "friends") && (
          <SocialPage
            me={user}
            entry={page}
            peerId={chatPeerId}
            onOpenPlayer={openPlayer}
            onOpenClub={openClub}
            onActivity={refreshUnread}
          />
        )}
        {page === "manage" && role === "manager" && <ManageTeam team={team} onChanged={loadTeam} onOpenPlayer={openPlayer} onOpenClub={openClub} />}
        {page === "profile" && <Profile user={user} team={team} teamLoading={teamLoading} onUpdate={refreshMe} onLogout={onLogout} onOpenProfile={() => openPlayer(user.id)} />}
        {page === "contact" && <ContactPage user={user} onDone={() => setPage("dashboard")} />}
        {page === "privacy" && <LegalPage kind="privacy" />}
        {page === "terms" && <LegalPage kind="terms" />}
        {page === "updates" && <ChangelogPage />}
      </React.Suspense>

      {showTutorial && <OnboardingTutorial onDone={finishTutorial} />}
      {showMgrNotice && (
        <ManagerElectedModal
          teamName={team?.name}
          onDismiss={dismissMgrNotice}
          onGoManage={() => { dismissMgrNotice(); setPage("manage"); }}
        />
      )}
      {showPageTip && <PageTip key={tipPage} page={tipPage} onDismiss={dismissPageTip} />}
    </Shell>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [progression, setProgression] = useState(null);
  const [loading, setLoading] = useState(!!getToken());
  // Only set right after register/resend when there's no SMTP to deliver the code.
  const [authDevCode, setAuthDevCode] = useState(null);

  useEffect(() => {
    captureRefFromUrl();
    if (!getToken()) { setLoading(false); return; }
    api.me()
      .then(({ user, progression }) => { setUser(user); setProgression(progression); })
      .catch(() => setToken(null))
      .finally(() => setLoading(false));
  }, []);

  // Boot finished (session restored or not) → let the cold-start loader in index.html play out.
  useEffect(() => {
    if (!loading) window.FlashLoader?.done();
  }, [loading]);

  const handleAuthed = ({ user, devCode }) => {
    setUser(user);
    setAuthDevCode(devCode || null);
    clearPendingRef();
    api.me().then(({ progression }) => setProgression(progression)).catch(() => {});
  };

  const handleLogout = () => {
    // Unsubscribe this browser while the token is still valid, so the next
    // account signing in here doesn't get the previous one's notifications.
    // Only clear the token we logged out with — a quick re-login must survive.
    const loggedOut = getToken();
    forgetPushOnLogout().finally(() => { if (getToken() === loggedOut) setToken(null); });
    setUser(null);
    setProgression(null);
    setAuthDevCode(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: C.ink }}>
        <Loader dark size={34} />
      </div>
    );
  }

  if (!user) return <AuthScreen onAuthed={handleAuthed} />;

  // Email/password accounts must confirm the emailed code before anything else.
  // Social accounts have emailVerifiedAt set at creation; admins are exempt.
  const needsEmailVerify = user.role !== "ADMIN" && !user.emailVerifiedAt;
  if (needsEmailVerify) {
    return (
      <VerifyEmail
        user={user}
        initialDevCode={authDevCode}
        onLogout={handleLogout}
        onVerified={(updated) => {
          setAuthDevCode(null);
          setUser(updated);
          api.me().then(({ progression }) => setProgression(progression)).catch(() => {});
        }}
      />
    );
  }

  // Social sign-in accounts are created without the mandatory on-field position
  // (and team). Gate the whole app behind the onboarding page until it's set.
  // Position is only ever null for a fresh OAuth account — resigning a team
  // clears teamId but keeps position, and admins are exempt.
  const needsOnboarding = user.role !== "ADMIN" && !user.position;
  if (needsOnboarding) {
    return (
      <OnboardingProfile
        user={user}
        onLogout={handleLogout}
        onDone={(updated) => {
          setUser(updated);
          api.me().then(({ progression }) => setProgression(progression)).catch(() => {});
        }}
      />
    );
  }

  return <Main user={user} setUser={setUser} progression={progression} setProgression={setProgression} onLogout={handleLogout} />;
}
