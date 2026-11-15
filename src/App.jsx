import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  Dumbbell, Users, Trophy, User, LogOut, Menu, ShoppingCart,
  ChevronRight, ChevronDown, Zap, Lock, Mail, Eye, EyeOff, Plus,
  Play, Check, X, AlertTriangle, Crown, TrendingUp,
  ShieldCheck, Swords, Search, Ban, UserCog,
  Newspaper, Heart, MessageCircle, UserX, RefreshCw,
  MapPin, UserPlus, Target, Handshake, ArrowRightLeft, Vote,
  ThumbsUp, ThumbsDown, Trash2, Send, ArrowUpRight, Medal, Megaphone,
  Sparkles, Clock, Inbox, FileText, Shield, Globe,
  Gift, Ticket, Coins, Volume2, VolumeX,
} from "lucide-react";
import { playSound, useSoundMuted } from "./lib/sound";
import MissionsCard from "./Missions.jsx";
import TimingDrill from "./training/TimingDrill.jsx";
import TraitsPanel from "./training/TraitsPanel.jsx";
import { api, ApiError, getToken, setToken } from "./lib/api";
import { googleEnabled, facebookEnabled, renderGoogleButton, facebookLogin } from "./lib/oauth";
import backgroundLogin from "./img_background/background_login.png";
import backgroundApp from "./img_background/background_app.png";
import logoImg from "./img_background/logo.png";
import {
  C, font, mono, VALID_POSITIONS, POSITION_LABELS, POSITION_GROUPS, positionGroup, PositionBadge, orderSquad, RoleBadge, FormStrip,
  TRAIT_LIST, ATTRIBUTE_MAX, initials, normalizeTeam, fmtDate, fmtDateShort, STATUS_LABEL, ROLE_LABEL,
  Badge, Stat, Bar, Pill, Dropdown, Card, SectionTitle, PrimaryButton, GhostButton,
  ErrorNote, SuccessNote, EnergyPill, ConfirmModal, ModalShell, PrizeInfoHover, dailyCashForLevel,
  fmtCompact, fmtExact, postFont,
  COUNTRIES, flagEmoji, FlagIcon, FlagPill, RESOURCE_ICON, ResourceIcon, IconStat, TROPHY_META, LEVELUP_ART,
  CoverHeader, LeagueLinkEyebrow, Tabs, TabSwap, COVERS, LoginSignal, MvpLigaTrophy, LeagueFlag, Loader, Skeleton, SkeletonRows, SkeletonPost, SkeletonMatchRow,
  TeamLink, useCountdown, EVENT_META, eventMeta, eventLabel, eventLinkLabel, EVENTS_PAGE_COVER, TutorialSticker,
  Jersey, PitchFormation, dailyGiftFor,
} from "./ui.jsx";
import { useI18n, LANGS } from "./i18n.jsx";
import { useCountUp, DUR, EASE, useReducedMotion } from "./lib/motion";
import { DRILLS } from "./training/drills";
import { attrTier, attrTierRatio, prestigeTier } from "./training/xpMath";

/* Drill card photos — dropped into src/img_training/ by the user; the page
   still builds and runs (gradient placeholder) while the folder is empty. */
const DRILL_IMG_FILES = import.meta.glob("./img_training/*.{jpg,jpeg,png,webp,avif}", { eager: true, import: "default" });
function drillImg(id) {
  const hit = Object.entries(DRILL_IMG_FILES).find(
    ([p]) => p.split("/").pop().replace(/\.[^.]+$/, "") === id
  );
  return hit ? hit[1] : null;
}
const DRILL_ICON = { speed: Zap, technique: Sparkles, passing: Handshake, physical: Dumbbell, defense: ShieldCheck, attack: Target };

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
const FormsAdmin = React.lazy(() => import("./SupportPages.jsx").then(m => ({ default: m.FormsAdmin })));
const ChangelogPage = React.lazy(() => import("./SupportPages.jsx").then(m => ({ default: m.ChangelogPage })));
const Predictions = React.lazy(() => import("./Predictions.jsx"));
const AdminPanel = React.lazy(() => import("./Admin.jsx"));
const Lineup = React.lazy(() => import("./Lineup.jsx"));
// Level-up celebration (gsap + canvas-confetti) — off the critical path,
// only pulled in the first time a training session crosses a level.
const LevelUpBurst = React.lazy(() => import("./training/LevelUpBurst.jsx"));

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
                  <input value={loginForm.email} onChange={e => setLoginForm(f => ({ ...f, email: e.target.value }))} placeholder={t("auth.emailPlaceholder")} className="bg-transparent outline-none w-full text-sm" style={{ color: C.chalk, ...font }} />
                </div>
              </div>
              <div>
                <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("auth.password")}</label>
                <div className="flex items-center gap-2 px-3.5 py-3 rounded-lg" style={{ background: "rgba(255,255,255,0.06)" }}>
                  <Lock size={16} color={C.mist} />
                  <input value={loginForm.password} onChange={e => setLoginForm(f => ({ ...f, password: e.target.value }))} type={showPass ? "text" : "password"} placeholder="••••••••" className="bg-transparent outline-none w-full text-sm" style={{ color: C.chalk, ...font }} />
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
                  <input value={regForm.firstName} onChange={e => setRegForm(f => ({ ...f, firstName: e.target.value }))} placeholder={t("auth.firstNameEg")} className="bg-transparent outline-none w-full text-sm px-3.5 py-3 rounded-lg" style={{ background: "rgba(255,255,255,0.06)", color: C.chalk, ...font }} />
                </div>
                <div>
                  <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("auth.lastName")}</label>
                  <input value={regForm.lastName} onChange={e => setRegForm(f => ({ ...f, lastName: e.target.value }))} placeholder={t("auth.lastNameEg")} className="bg-transparent outline-none w-full text-sm px-3.5 py-3 rounded-lg" style={{ background: "rgba(255,255,255,0.06)", color: C.chalk, ...font }} />
                </div>
              </div>
              <div>
                <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("auth.email")}</label>
                <div className="flex items-center gap-2 px-3.5 py-3 rounded-lg" style={{ background: "rgba(255,255,255,0.06)" }}>
                  <Mail size={16} color={C.mist} />
                  <input value={regForm.email} onChange={e => setRegForm(f => ({ ...f, email: e.target.value }))} placeholder={t("auth.emailPlaceholder")} className="bg-transparent outline-none w-full text-sm" style={{ color: C.chalk, ...font }} />
                </div>
              </div>
              <div>
                <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("auth.passwordMin")}</label>
                <div className="flex items-center gap-2 px-3.5 py-3 rounded-lg" style={{ background: "rgba(255,255,255,0.06)" }}>
                  <Lock size={16} color={C.mist} />
                  <input value={regForm.password} onChange={e => setRegForm(f => ({ ...f, password: e.target.value }))} type="password" placeholder="••••••••" className="bg-transparent outline-none w-full text-sm" style={{ color: C.chalk, ...font }} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("auth.fieldPosition")} <span style={{ color: C.amber }}>*</span></label>
                  <select value={regForm.position} onChange={e => setRegForm(f => ({ ...f, position: e.target.value }))}
                    className="w-full text-sm px-3.5 py-3 rounded-lg outline-none" style={{ background: "rgba(255,255,255,0.06)", color: C.chalk, ...font }}>
                    <option value="" style={{ color: "#000" }}>{t("auth.choosePosition")}</option>
                    {VALID_POSITIONS.map(p => <option key={p} value={p} style={{ color: "#000" }}>{p} — {t(`pos.${p}`)}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("auth.nationality")}</label>
                  <select value={regForm.nationality} onChange={e => setRegForm(f => ({ ...f, nationality: e.target.value }))}
                    className="w-full text-sm px-3.5 py-3 rounded-lg outline-none" style={{ background: "rgba(255,255,255,0.06)", color: C.chalk, ...font }}>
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
                  <div ref={googleBtnRef} className="h-10 w-full flex justify-center overflow-hidden [color-scheme:light]" />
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
              className="w-full text-center text-2xl font-bold tracking-[0.5em] px-3.5 py-3 rounded-lg outline-none"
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
              <input value={email} onChange={e => setEmail(e.target.value)} placeholder={t("auth.emailPlaceholder")} className="bg-transparent outline-none w-full text-sm" style={{ color: C.chalk, ...font }} />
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
              className="w-full text-center text-2xl font-bold tracking-[0.5em] px-3.5 py-3 rounded-lg outline-none"
              style={{ background: "rgba(255,255,255,0.06)", color: C.chalk, ...mono }}
            />
          </div>
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("fp.newPass")}</label>
            <div className="flex items-center gap-2 px-3.5 py-3 rounded-lg" style={{ background: "rgba(255,255,255,0.06)" }}>
              <Lock size={16} color={C.mist} />
              <input value={pass} onChange={e => setPass(e.target.value)} type={showPass ? "text" : "password"} placeholder="••••••••" className="bg-transparent outline-none w-full text-sm" style={{ color: C.chalk, ...font }} />
              <button type="button" onClick={() => setShowPass(s => !s)}>{showPass ? <EyeOff size={16} color={C.mist} /> : <Eye size={16} color={C.mist} />}</button>
            </div>
          </div>
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("fp.confirm")}</label>
            <div className="flex items-center gap-2 px-3.5 py-3 rounded-lg" style={{ background: "rgba(255,255,255,0.06)" }}>
              <Lock size={16} color={C.mist} />
              <input value={confirm} onChange={e => setConfirm(e.target.value)} type={showPass ? "text" : "password"} placeholder="••••••••" className="bg-transparent outline-none w-full text-sm" style={{ color: C.chalk, ...font }} />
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
                className="w-full text-sm px-3.5 py-3 rounded-lg outline-none" style={{ background: "rgba(255,255,255,0.06)", color: C.chalk, ...font }}>
                <option value="" style={{ color: "#000" }}>{t("auth.choosePosition")}</option>
                {VALID_POSITIONS.map(p => <option key={p} value={p} style={{ color: "#000" }}>{p} — {t(`pos.${p}`)}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.mist, ...font }}>{t("auth.nationality")}</label>
              <select value={form.nationality} onChange={e => setForm(f => ({ ...f, nationality: e.target.value }))}
                className="w-full text-sm px-3.5 py-3 rounded-lg outline-none" style={{ background: "rgba(255,255,255,0.06)", color: C.chalk, ...font }}>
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
function WalletStat({ cell, value, format = fmtCompact, title, onClick, active, gain }) {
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
      className="relative flex items-center gap-1.5 px-2.5 md:px-3 py-2 transition-colors"
      style={{ background: active ? "rgba(242,169,59,0.14)" : "transparent" }}
    >
      <span ref={iconRef} className={`inline-flex ${gain && !isLoss ? "fl-anim-coin" : ""}`}>
        <ResourceIcon cell={cell} size={cell.wide ? 17 : 19} />
      </span>
      <span className="text-sm font-bold tabular-nums" style={{ color: C.chalk, ...mono }}>{format(Math.round(animatedValue))}</span>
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
      { id: "users", label: t("nav.users"), icon: UserCog },
      { id: "forms", label: t("nav.forms"), icon: Inbox },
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
              <img src={logoImg} alt="Flash Cup" className="w-6 h-6 rounded object-contain" />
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
          <div className="flex items-center min-w-0 -mx-4 px-4 md:mx-0 md:px-0 overflow-x-auto md:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div
              className="flex items-center rounded-xl overflow-hidden shrink-0"
              style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.09)" }}
            >
              <WalletStat cell={RESOURCE_ICON.CASH} value={user.cash} title={`Bani: ${fmtExact(user.cash)} — apasă pentru Magazin`} onClick={() => setPage("shop")} active={page === "shop"} gain={walletGain.cash} />
              <div className="w-px self-stretch my-2" style={{ background: "rgba(255,255,255,0.12)" }} />
              <WalletStat cell={RESOURCE_ICON.TOKENS} value={user.tokens} title={`Tokens: ${fmtExact(user.tokens)}`} gain={walletGain.tokens} />
              <div className="w-px self-stretch my-2" style={{ background: "rgba(255,255,255,0.12)" }} />
              <WalletStat cell={RESOURCE_ICON.LEVEL} value={lvl} format={(n) => n} title={`Nivel jucător: ${lvl}`} gain={walletGain.level} />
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
                    <span className="text-sm font-bold tabular-nums" style={{ color: C.chalk, ...mono }}>+{fmtCompact(dailyGiftFor(user, lvl).cash)}</span>
                    <ResourceIcon cell={RESOURCE_ICON.CASH} size={13} />
                    <span className="text-sm font-bold tabular-nums" style={{ color: C.chalk, ...mono }}>+{dailyGiftFor(user, lvl).tokens}</span>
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
        <div className="text-xs mt-1" style={{ color: C.mist, ...font }}>{t(`trophy.${type}.desc`)}</div>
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
          <button onClick={removePost} disabled={busy} className="ml-auto p-1.5 rounded-md hover:bg-black/[0.05]" title={t("feed.deletePost")}>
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
              placeholder={t("feed.commentPlaceholder")} className="flex-1 text-sm outline-none px-3 py-2 rounded-lg" style={{ border: `1px solid ${C.line}`, ...postFont }} />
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
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" style={{ background: "rgba(11,20,32,0.80)" }}>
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
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" style={{ background: "rgba(11,20,32,0.80)" }}>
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
    <div className="fixed bottom-4 right-4 z-[60] w-[min(92vw,380px)] fl-anim-pop" role="status" aria-live="polite">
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
                  <div className="text-[11px] inline-flex items-center gap-1" style={{ color: C.mist, ...mono }}><Clock size={10} /> {fmtDate(f.scheduledAt)}</div>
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

function Dashboard({ team, user, progression, setPage, onTeamChanged, onUserChanged, onOpenClub, onOpenMatch }) {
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
    if (team?.league?.id) {
      api.getLeagueMatches(team.league.id, "SCHEDULED")
        .then(({ matches }) => setFixtures(matches.filter(m => m.homeTeamId === team.id || m.awayTeamId === team.id).slice(0, 5)))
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
                  className="w-full text-sm outline-none resize-none px-3.5 py-2.5 rounded-lg" style={{ border: `1px solid ${C.line}`, ...postFont }} />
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
   TRAINING — wired to POST /api/players/me/train

   Same logic as before: a serialized queue keeps the API calls
   in order (energy / XP stay correct) while every card reacts on
   its own. The only motion is the bar/number growth after a
   session; "Sesiune rapidă" turns even that off (instant). A
   crossed level still fires <LevelUpBurst> (unless fast mode).
--------------------------------------------------------- */
const TRAIN_ENERGY_COST = 10;
const TRAIN_XP_GAIN = 80;
const DAILY_KEY = "fl_trainDaily";
const DAILY_TARGET = 5;

const TIER_DARK = "#0C1A26";
const PANEL_DARK = { background: "radial-gradient(150% 100% at 50% -10%, #12283A 0%, #0A1826 55%, #08131F 100%)" };

function todayKey() { return new Date().toISOString().slice(0, 10); }
function readDailyCount() {
  try {
    const raw = JSON.parse(localStorage.getItem(DAILY_KEY) || "{}");
    return raw.date === todayKey() ? (raw.count || 0) : 0;
  } catch { return 0; }
}
function writeDailyCount(n) {
  try { localStorage.setItem(DAILY_KEY, JSON.stringify({ date: todayKey(), count: Math.max(0, n) })); } catch { /* ignore */ }
}

/** Segmented energy meter (10 blocks), matching the reference mock. */
function EnergyMeter({ energy, accent }) {
  const blocks = Array.from({ length: 10 });
  return (
    <div className="flex gap-1">
      {blocks.map((_, i) => {
        const fill = Math.max(0, Math.min(1, energy / 10 - i));
        return (
          <div key={i} className="relative h-6 flex-1 overflow-hidden rounded-[3px]" style={{ background: "rgba(255,255,255,0.06)" }}>
            <div className="absolute inset-y-0 left-0 rounded-[3px]" style={{ width: `${fill * 100}%`, background: energy < 20 ? C.red : accent }} />
          </div>
        );
      })}
    </div>
  );
}

/** Circular XP ring around the level number. */
function LevelRing({ level, ratio }) {
  const R = 34;
  const CIRC = 2 * Math.PI * R;
  return (
    <div className="relative h-24 w-24 shrink-0">
      <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
        <circle cx="40" cy="40" r={R} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="6" />
        <circle
          cx="40" cy="40" r={R} fill="none" stroke={C.amber} strokeWidth="6" strokeLinecap="round"
          strokeDasharray={CIRC}
          strokeDashoffset={CIRC * (1 - ratio)}
          style={{ transition: `stroke-dashoffset ${DUR.slow}ms ${EASE.out}` }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-3xl font-bold" style={{ color: C.chalk, ...mono }}>
        {level}
      </div>
    </div>
  );
}

/** One drill card — photo banner + live attribute stat. The number/bar move
    optimistically the moment you click (parent applies a pending delta); this
    card just reacts to `value` changing and never blocks on the request. */
function DrillCard({ drill, value, energy, busy, error, onTrain }) {
  const { t } = useI18n();
  const animatedValue = useCountUp(value, { duration: DUR.slow });
  const prevValueRef = useRef(value);
  const [gainKey, setGainKey] = useState(null);
  const [shakeNonce, setShakeNonce] = useState(0);
  const atMax = value >= ATTRIBUTE_MAX;
  const accent = drill.accentColor;
  const Icon = DRILL_ICON[drill.id] || Dumbbell;
  const img = drillImg(drill.id);
  const tierPct = attrTierRatio(value, ATTRIBUTE_MAX) * 100;

  useEffect(() => {
    if (value > prevValueRef.current) setGainKey(Date.now());
    prevValueRef.current = value;
  }, [value]);
  useEffect(() => {
    if (!gainKey) return;
    const tm = setTimeout(() => setGainKey(null), 1100);
    return () => clearTimeout(tm);
  }, [gainKey]);
  useEffect(() => {
    if (error) setShakeNonce(n => n + 1);
  }, [error]);

  const disabled = energy < TRAIN_ENERGY_COST || atMax;
  const status = atMax ? t("train.status.max") : value < 40 ? t("train.status.raw") : t("train.status.growing");

  return (
    <div
      key={shakeNonce}
      className={`fl-ts-card relative flex flex-col overflow-hidden rounded-xl ${error ? "fl-anim-shake" : ""} ${gainKey ? "fl-anim-ts-glow" : ""}`}
      style={{ background: TIER_DARK, border: `1px solid ${accent}33`, "--glow": accent }}
    >
      {/* photo banner */}
      <div className="relative w-full overflow-hidden" style={{ aspectRatio: "16 / 9", background: `linear-gradient(150deg, ${accent}44, ${accent}11 60%, ${TIER_DARK})` }}>
        {img && <img src={img} alt="" className="h-full w-full object-cover" loading="lazy" />}
        <div className="absolute inset-0" style={{ background: `linear-gradient(to top, ${TIER_DARK} 2%, transparent 60%)` }} />
        <div className="absolute left-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full" style={{ background: accent, color: "#0A1826" }}>
          <Icon size={16} />
        </div>
        <div className="absolute right-2.5 top-2.5 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide" style={{ background: "rgba(8,19,31,0.7)", color: accent, ...font }}>
          {status}
        </div>
      </div>

      {/* stat block */}
      <div className="flex flex-col gap-2.5 p-4 pt-3">
        <div className="flex items-end justify-between">
          <span className="text-[11px] uppercase tracking-widest" style={{ color: C.mist, ...font }}>{t(`attr.${drill.traitKey}`)}</span>
          <span className="text-[10px]" style={{ color: "rgba(255,255,255,0.35)", ...mono }}>T{attrTier(value)}</span>
        </div>
        {/* what this attribute does on match day (utils/matchSim.js) */}
        <div className="-mt-1.5 text-[11px] leading-snug" style={{ color: accent, ...font }}>{t(`attrfx.${drill.traitKey}`)}</div>
        <div className="relative text-4xl font-bold leading-none" style={{ color: C.chalk, fontVariantNumeric: "tabular-nums", ...mono }}>
          {Math.round(animatedValue)}
          {gainKey && (
            <span key={gainKey} className="fl-anim-rise pointer-events-none absolute -top-1 left-full ml-2 text-base font-bold" style={{ color: accent, ...mono }}>
              +1
            </span>
          )}
        </div>

        <div>
          <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: "rgba(255,255,255,0.08)" }}>
            <div
              className="h-full rounded-full"
              style={{ width: `${tierPct}%`, background: accent, transition: `width ${DUR.slow}ms ${EASE.out}` }}
            />
          </div>
          <div className="mt-1 flex justify-between text-[10px]" style={{ color: "rgba(255,255,255,0.4)", ...mono }}>
            <span>{value} / {ATTRIBUTE_MAX}</span>
            <span>+1 · {TRAIN_ENERGY_COST} EN</span>
          </div>
        </div>

        <button
          onClick={onTrain}
          disabled={disabled}
          className="relative mt-1 flex h-9 items-center justify-center gap-2 overflow-hidden rounded-lg text-[11px] font-bold uppercase tracking-wide transition-opacity disabled:opacity-30 active:scale-[0.98]"
          style={{ background: atMax ? C.turf : accent, color: "#0A1826", ...font }}
        >
          {busy && (
            <span className="fl-anim-charge pointer-events-none absolute inset-y-0 left-0 w-1/2" style={{ background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.6), transparent)" }} />
          )}
          {busy ? <RefreshCw size={13} className="animate-spin" /> : atMax ? <Check size={13} /> : <Play size={12} />}
          {atMax ? t("train.status.max") : t("train.trainAction")}
        </button>

        {error && <div className="text-[11px]" style={{ color: "#F5A9A0", ...font }}>{error}</div>}
      </div>
    </div>
  );
}

function Training({ user, progression, onUpdate, onNavigate }) {
  const { t } = useI18n();
  const [rowErrors, setRowErrors] = useState({});
  const [muted, toggleMuted] = useSoundMuted();
  const reducedMotion = useReducedMotion();
  const [activeDrill, setActiveDrill] = useState(null); // drill whose timing mini-game is open
  const [quick, setQuick] = useState(() => { try { return localStorage.getItem("fl_quick_train") === "1"; } catch { return false; } });
  const toggleQuick = () => setQuick(q => { try { localStorage.setItem("fl_quick_train", q ? "0" : "1"); } catch { /* storage blocked */ } return !q; });
  const [levelUp, setLevelUp] = useState(null);       // { level, accent }
  const [daily, setDaily] = useState(readDailyCount);
  const [pendingCount, setPendingCount] = useState({}); // field -> in-flight optimistic +1s
  const queueRef = useRef([]);
  const runningRef = useRef(false);
  const beforeLevelRef = useRef({});                  // key -> level before the queued call (level-up detection)

  const lvl = progression?.level ?? user.level;
  const levelRef = useRef(lvl);
  useEffect(() => { levelRef.current = lvl; }, [lvl]);

  const applyPending = useCallback((field, delta) => {
    setPendingCount(prev => {
      const n = { ...prev };
      n[field] = Math.max(0, (n[field] || 0) + delta);
      if (!n[field]) delete n[field];
      return n;
    });
  }, []);

  // Optimistic view — every value on the page reflects the clicks already made,
  // before the server has confirmed them. The server stays the source of truth
  // and reconciles on each response (or reverts the delta on error).
  const pendingTotal = Object.values(pendingCount).reduce((a, b) => a + b, 0);
  const dispValue = (field) => Math.min(ATTRIBUTE_MAX, (user[field] || 0) + (pendingCount[field] || 0));
  const dispEnergy = Math.max(0, user.energy - TRAIN_ENERGY_COST * pendingTotal);
  const xpInto = progression?.xpIntoLevel ?? 0;
  const xpNext = progression?.xpForNextLevel ?? null;
  const dispXpInto = xpNext ? Math.min(xpNext, xpInto + TRAIN_XP_GAIN * pendingTotal) : xpInto;
  const dispRatio = xpNext ? Math.min(1, dispXpInto / xpNext) : 1;
  const avg = Math.round(DRILLS.reduce((s, d) => s + dispValue(d.field), 0) / DRILLS.length);
  let weak = null;
  for (const d of DRILLS) {
    const v = dispValue(d.field);
    if (!weak || v < weak.value) weak = { drill: d, value: v };
  }
  const tierName = t(`train.tier${prestigeTier(lvl)}`);

  // The queue keeps the API calls serialized (so the server applies them in
  // order) — but the click handler never awaits it, so the UI is never blocked.
  const processQueue = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    while (queueRef.current.length) {
      const { key, field, quality } = queueRef.current.shift();
      const before = beforeLevelRef.current[key];
      try {
        const { user: u, progression: p } = await api.train(key, quality || undefined);
        onUpdate(u, p);                 // server truth replaces the optimistic value…
        applyPending(field, -1);        // …and the matching pending +1 is retired
        setRowErrors(prev => (prev[key] ? { ...prev, [key]: null } : prev));
        if (p && before != null && p.level > before) {
          const d = DRILLS.find(x => x.traitKey === key);
          setLevelUp(prev => prev || { level: p.level, accent: d ? d.accentColor : C.amber });
          playSound("levelUp");
        }
      } catch (e) {
        applyPending(field, -1);        // revert the optimistic bump
        setDaily(prev => { const n = Math.max(0, prev - 1); writeDailyCount(n); return n; });
        setRowErrors(prev => ({ ...prev, [key]: e.message }));
      }
    }
    runningRef.current = false;
  }, [onUpdate, applyPending]);

  // `quality` ("perfect" | "good") comes from the timing mini-game and earns
  // bonus XP; `silent` skips the click when the mini-game already made a sound.
  const trainOne = useCallback((drill, quality = null, silent = false) => {
    const { field, traitKey: key } = drill;
    if ((user[field] || 0) + (pendingCount[field] || 0) >= ATTRIBUTE_MAX) return;
    if (dispEnergy < TRAIN_ENERGY_COST) { playSound("denied"); return; }
    if (!silent) playSound("train");
    setRowErrors(prev => (prev[key] ? { ...prev, [key]: null } : prev));
    beforeLevelRef.current[key] = levelRef.current;
    applyPending(field, +1);                                   // visuals happen now…
    setDaily(prev => { const n = prev + 1; writeDailyCount(n); return n; });
    queueRef.current.push({ key, field, quality });
    processQueue();                                            // …request goes out after
  }, [user, pendingCount, dispEnergy, applyPending, processQueue]);

  const lowEnergy = dispEnergy < TRAIN_ENERGY_COST;

  // A click on a drill opens the timing mini-game — unless the player chose
  // quick mode (or asked the OS for reduced motion), where it trains directly.
  const startDrill = (drill) => {
    if (quick || reducedMotion) { trainOne(drill); return; }
    if ((user[drill.field] || 0) + (pendingCount[drill.field] || 0) >= ATTRIBUTE_MAX) return;
    if (lowEnergy) { playSound("denied"); return; }
    setActiveDrill(drill);
  };

  return (
    <div className="flex flex-col gap-6">
      <SectionTitle eyebrow={t("train.eyebrow")} title={t("nav.training")} />

      <div className="rounded-2xl p-5 sm:p-7" style={PANEL_DARK}>
        {/* header row */}
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="flex items-center gap-4 rounded-xl p-4" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}>
            <LevelRing level={lvl} ratio={dispRatio} />
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-widest" style={{ color: C.mist, ...font }}>{t("train.generalLevel")}</div>
              <div className="text-lg font-bold uppercase" style={{ color: C.chalk, ...font }}>{tierName}</div>
              <div className="text-xs" style={{ color: "rgba(255,255,255,0.5)", ...mono }}>{dispXpInto} / {xpNext ?? "—"} XP</div>
              {xpNext != null && (
                <div className="mt-0.5 text-[11px] font-bold" style={{ color: C.amber, ...font }}>
                  {t("train.xpToNext").replace("{n}", String(Math.max(0, xpNext - dispXpInto)))}
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl p-4" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}>
            <div className="mb-2 flex items-baseline justify-between">
              <span className="text-[10px] uppercase tracking-widest" style={{ color: C.mist, ...font }}>{t("dash.energy")}</span>
              <span className="text-xl font-bold" style={{ color: C.chalk, fontVariantNumeric: "tabular-nums", ...mono }}>{dispEnergy}<span className="text-xs" style={{ color: "rgba(255,255,255,0.4)" }}>/100</span></span>
            </div>
            <EnergyMeter energy={dispEnergy} accent={C.turf} />
            <p className="mt-2 text-[11px]" style={{ color: "rgba(255,255,255,0.45)", ...font }}>{t("train.costNote")}</p>
            <p className="mt-1 text-[11px]" style={{ color: dispEnergy < 60 ? C.amber : "rgba(255,255,255,0.45)", ...font }}>{t("train.fitnessNote")}</p>
          </div>

          <div className="rounded-xl p-4" style={{ background: "rgba(255,255,255,0.03)", border: `1px solid ${C.amber}33` }}>
            <div className="text-[10px] uppercase tracking-widest" style={{ color: C.amber, ...font }}>{t("train.coachTip")}</div>
            <p className="mt-1 text-sm leading-snug" style={{ color: "rgba(255,255,255,0.8)", ...font }}>{t("train.tipBody")}</p>
            {weak && (
              <div className="mt-2 text-[11px] font-bold" style={{ color: weak.drill.accentColor, ...font }}>
                {t("train.priority").replace("{a}", t(`attr.${weak.drill.traitKey}`)).replace("{v}", String(weak.value))}
              </div>
            )}
          </div>
        </div>

        {/* daily objective */}
        <div className="mt-4 flex items-center gap-4 rounded-xl px-4 py-3" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}>
          <span className="text-[10px] uppercase tracking-widest" style={{ color: C.amber, ...font }}>{t("train.dailyGoal")}</span>
          <div className="h-2 flex-1 overflow-hidden rounded-full" style={{ background: "rgba(255,255,255,0.08)" }}>
            <div className="h-full rounded-full" style={{ width: `${Math.min(100, (daily / DAILY_TARGET) * 100)}%`, background: `linear-gradient(90deg, ${C.amber}, ${C.amberDeep})`, transition: `width ${DUR.slow}ms ${EASE.out}` }} />
          </div>
          <span className="text-[11px]" style={{ color: "rgba(255,255,255,0.55)", ...mono }}>
            {Math.min(daily, DAILY_TARGET)} / {DAILY_TARGET} {t("train.drillsShort")}
          </span>
        </div>

        {/* drills */}
        <div className="mb-4 mt-7 flex items-end justify-between">
          <h3 className="text-xl font-bold uppercase" style={{ color: C.chalk, ...font, letterSpacing: 0.5 }}>{t("train.drillsTitle")}</h3>
          <div className="flex items-center gap-3">
            <span className="text-[11px] uppercase tracking-widest" style={{ color: C.mist, ...font }}>{t("train.avgOverall")} {avg}</span>
            <button
              onClick={toggleQuick}
              className="rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider"
              style={{ background: quick ? C.amber : "rgba(255,255,255,0.08)", color: quick ? C.ink : C.mist, ...font }}
              title={t("train.quickHint")}
              aria-pressed={quick}
            >
              {t("train.quick")}
            </button>
            <button
              onClick={toggleMuted}
              className="flex h-8 w-8 items-center justify-center rounded-full"
              style={{ background: "rgba(255,255,255,0.08)", color: muted ? "rgba(255,255,255,0.4)" : C.chalk }}
              title={t(muted ? "md.soundOff" : "md.soundOn")}
              aria-label={t(muted ? "md.soundOff" : "md.soundOn")}
              aria-pressed={!muted}
            >
              {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
            </button>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {DRILLS.map(drill => (
            <DrillCard
              key={drill.id}
              drill={drill}
              value={dispValue(drill.field)}
              energy={dispEnergy}
              busy={(pendingCount[drill.field] || 0) > 0}
              error={rowErrors[drill.traitKey]}
              onTrain={() => startDrill(drill)}
            />
          ))}
        </div>

        <TraitsPanel user={user} level={lvl} onUserUpdated={(u) => onUpdate(u, progression)} />

        {lowEnergy && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3" style={{ background: "rgba(196,72,60,0.12)", border: `1px solid ${C.red}44` }}>
            <p className="text-xs" style={{ color: "rgba(255,255,255,0.7)", ...font }}>{t("train.costNote")}</p>
            {onNavigate && (
              <button onClick={() => onNavigate("shop")} className="text-xs font-bold uppercase" style={{ color: C.amber, ...font }}>
                {t("page.shop")}
              </button>
            )}
          </div>
        )}
      </div>

      {activeDrill && (
        <TimingDrill
          drill={activeDrill}
          value={dispValue(activeDrill.field)}
          label={t(`attr.${activeDrill.traitKey}`)}
          onCancel={() => setActiveDrill(null)}
          onResult={(quality) => {
            const drill = activeDrill;
            setActiveDrill(null);
            trainOne(drill, quality === "miss" ? null : quality, true);
          }}
        />
      )}

      {levelUp && (
        <React.Suspense fallback={null}>
          <LevelUpBurst
            level={levelUp.level}
            accent={levelUp.accent}
            labels={{ levelUp: t("train.levelUp") }}
            onDone={() => setLevelUp(null)}
          />
        </React.Suspense>
      )}
    </div>
  );
}

/* ---------------------------------------------------------
   SHOP — buy energy with cash
   GET /api/players/me/shop, POST /api/players/me/shop/energy
--------------------------------------------------------- */
/* Dark "fantasy shop" surface — a single boxed panel that holds the tabs and grids. */
const SHOP_PANEL = { background: C.ink, border: "1px solid rgba(255,255,255,0.08)" };
const SHOP_CARD = { background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.09)" };

function ShopSectionHead({ icon: Icon, title, note }) {
  return (
    <div className="flex items-start gap-2.5 mb-3">
      <div className="flex items-center justify-center rounded-lg shrink-0 mt-0.5" style={{ width: 30, height: 30, background: "rgba(242,169,59,0.14)" }}>
        <Icon size={16} color={C.amber} />
      </div>
      <div>
        <div className="text-sm font-bold uppercase tracking-wide" style={{ color: C.chalk, ...font }}>{title}</div>
        {note && <div className="text-xs" style={{ color: C.mist, ...font }}>{note}</div>}
      </div>
    </div>
  );
}

function ShopPackTile({ tag, tagTone, iconCell, amount, unitLabel, bonus, priceLabel, onBuy, busy, disabled }) {
  const { t } = useI18n();
  return (
    <div className="relative rounded-xl p-3.5 flex flex-col items-center text-center" style={SHOP_CARD}>
      {tag && (
        <span
          className="absolute -top-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wide whitespace-nowrap"
          style={{ background: tagTone, color: C.chalk, ...font }}
        >
          {tag}
        </span>
      )}
      {bonus > 0 && (
        <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md text-[10px] font-bold" style={{ background: "rgba(242,169,59,0.16)", color: C.amber, ...mono }}>
          +{bonus}%
        </span>
      )}
      <div className="mt-2 mb-1"><ResourceIcon cell={iconCell} size={34} /></div>
      <div className="text-xl font-bold" style={{ color: C.chalk, ...mono }}>{amount}</div>
      <div className="text-[10px] uppercase tracking-wide mb-3" style={{ color: C.mist, ...font }}>{unitLabel}</div>
      <button
        onClick={onBuy}
        disabled={busy || disabled}
        className="mt-auto w-full py-2 rounded-lg text-sm font-bold tracking-wide transition-opacity disabled:opacity-40"
        style={{ background: C.amber, color: C.ink, ...font }}
      >
        {busy ? t("shop.buying") : priceLabel}
      </button>
    </div>
  );
}

// Real-money purchases (Stripe) are switched off: the "Buy with real money"
// tab and the Starter Pack are hidden. Flip to true (together with
// REAL_MONEY_SHOP_ENABLED=true on the backend) to turn them back on.
const REAL_MONEY_SHOP_ENABLED = false;

function Shop({ user, onUpdate, onNavigate }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState(REAL_MONEY_SHOP_ENABLED ? "money" : "tokens"); // "money" | "tokens"
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const reload = () => api.getShop().then(setData).catch(() => {});
  useEffect(() => {
    api.getShop().then(setData).catch(e => setError(e.message)).finally(() => setLoading(false));
  }, []);

  const eur = (n) => `${Number(n).toFixed(2)} €`;

  const settle = (r, msg) => { onUpdate(r.user, r.progression); setError(""); setDone(msg); reload(); };

  // Real-money packs (energy / currency / bundle / starter) go through
  // Stripe Checkout: the browser is redirected to Stripe's hosted payment
  // page, and the resources are granted server-side by a webhook once
  // payment is confirmed — never client-side here. See handleStripeReturn
  // below for what happens when the player comes back.
  const buyReal = async (kind, pack) => {
    setBusyId(pack.id); setError(""); setDone("");
    try {
      const { url } = await api.createShopCheckout(kind, pack.id);
      window.location.href = url;
    } catch (e) { setError(e.message); setBusyId(null); }
  };

  // Runs once on mount: if the browser just came back from Stripe Checkout
  // (success_url/cancel_url both point back at the app with a `shop=` query
  // param), report the outcome and, on success, poll briefly for the
  // webhook to finish granting resources (it's normally near-instant, but
  // isn't guaranteed to have landed before the redirect does).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const outcome = params.get("shop");
    if (!outcome) return;
    const sessionId = params.get("session_id");
    window.history.replaceState({}, "", window.location.pathname);

    if (outcome === "cancel") { setError(t("shop.paymentCancelled")); return; }
    if (outcome !== "success" || !sessionId) return;

    setDone(t("shop.paymentProcessing"));
    let cancelled = false;
    (async () => {
      for (let attempt = 0; attempt < 6; attempt++) {
        try {
          const order = await api.getShopOrderStatus(sessionId);
          if (cancelled) return;
          if (order.status === "PAID") {
            const parts = [
              order.grant.cash ? `+${fmtCompact(order.grant.cash)} ${t("shop.cash")}` : null,
              order.grant.energy ? `+${fmtCompact(order.grant.energy)} ${t("shop.energyUnit")}` : null,
              order.grant.tokens ? `+${order.grant.tokens} ${t("shop.walletTokens")}` : null,
            ].filter(Boolean).join(" ");
            api.playerMe().then(r => onUpdate(r.user, r.progression)).catch(() => {});
            setDone(t("shop.paymentSuccess", { summary: parts }));
            reload();
            return;
          }
          if (order.status === "FAILED" || order.status === "EXPIRED") {
            setDone(""); setError(t("shop.paymentError"));
            return;
          }
        } catch { /* keep polling — order row may not exist for a beat */ }
        await new Promise(r => setTimeout(r, 1500));
      }
      if (!cancelled) { setDone(""); setError(t("shop.paymentError")); }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const buyTokens = async (pack) => {
    setBusyId(pack.id); setError(""); setDone("");
    try {
      const r = await api.buyTokenEnergy(pack.id);
      settle(r, t("shop.purchased", { summary: `+${fmtCompact(r.purchase.energyGained)} ${t("shop.energyUnit")}` }));
    } catch (e) { setError(e.message); } finally { setBusyId(null); }
  };

  const claimGift = async () => {
    setBusyId("gift"); setError(""); setDone("");
    try {
      const r = await api.claimDailyGift();
      onUpdate(r.user, r.progression); setError("");
      setDone(t("shop.dailyGiftClaimed", { cash: fmtCompact(r.claim.cash), tokens: r.claim.tokens }));
      reload();
    } catch (e) { setError(e.message); } finally { setBusyId(null); }
  };

  const gift = data?.dailyGift;
  const giftCd = useCountdown(gift && !gift.ready ? gift.availableAt : null);
  const starter = data?.starterPack;
  const showStarter = REAL_MONEY_SHOP_ENABLED && data && !data.starterPackClaimed && starter;

  return (
    <div className="flex flex-col gap-5">
      <CoverHeader image={COVERS.stadion} eyebrow={t("page.shop")} title={t("shop.title")}>
        <IconStat dark iconCell={RESOURCE_ICON.ENERGY} label={t("dash.energy")} value={fmtCompact(user.energy)} />
        <IconStat dark iconCell={RESOURCE_ICON.CASH} label={t("shop.cashAvailable")} value={fmtCompact(user.cash)} />
        <IconStat dark iconCell={RESOURCE_ICON.TOKENS} label={t("shop.walletTokens")} value={fmtCompact(user.tokens)} />
      </CoverHeader>

      {error && <ErrorNote>{error}</ErrorNote>}
      {done && <SuccessNote>{done}</SuccessNote>}

      {/* DAILY GIFT — manual claim */}
      <div className="rounded-2xl p-4 flex items-center gap-4 flex-wrap" style={{ ...SHOP_PANEL, borderLeft: `3px solid ${C.amber}` }}>
        <div className="flex items-center justify-center rounded-xl shrink-0" style={{ width: 46, height: 46, background: "rgba(242,169,59,0.16)" }}>
          <Gift size={22} color={C.amber} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold uppercase tracking-wide" style={{ color: C.chalk, ...font }}>{t("shop.dailyGiftTitle")}</div>
          <div className="text-xs flex items-center gap-1.5 flex-wrap" style={{ color: C.mist, ...font }}>
            {gift ? (
              <>
                <span>+{fmtCompact(gift.cash)}</span><ResourceIcon cell={RESOURCE_ICON.CASH} size={12} />
                <span>+{gift.tokens}</span><ResourceIcon cell={RESOURCE_ICON.TOKENS} size={12} />
              </>
            ) : t("shop.dailyGiftDesc")}
          </div>
          {gift && (() => {
            // Ready → the day about to be claimed; otherwise the streak held so far.
            const day = gift.ready ? gift.nextStreak : gift.streak;
            const lit = Math.min(day, gift.streakCap);
            return (
              <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                <span className="flex gap-1" aria-hidden="true">
                  {Array.from({ length: gift.streakCap }, (_, i) => (
                    <span key={i} className="rounded-full" style={{ width: 7, height: 7, background: i < lit ? C.amber : "rgba(255,255,255,0.14)" }} />
                  ))}
                </span>
                <span className="text-[11px] font-bold" style={{ color: C.amber, ...font }}>
                  {t("shop.streak", { n: day, cap: gift.streakCap })}{gift.ready && gift.bonusPct > 0 ? ` · +${gift.bonusPct}%` : ""}
                </span>
              </div>
            );
          })()}
        </div>
        {gift && gift.ready ? (
          <button
            onClick={claimGift}
            disabled={busyId === "gift"}
            className="px-5 py-2 rounded-lg text-sm font-bold tracking-wide transition-opacity disabled:opacity-40"
            style={{ background: C.amber, color: C.ink, ...font }}
          >
            {busyId === "gift" ? t("shop.buying") : t("shop.dailyGiftClaim")}
          </button>
        ) : gift ? (
          <div className="flex items-center gap-1.5 px-3 py-2 rounded-lg" style={{ background: "rgba(255,255,255,0.05)" }}>
            <Clock size={13} color={C.mist} />
            <span className="text-xs font-bold" style={{ color: C.mist, ...mono }}>{t("shop.dailyGiftNext", { time: giftCd.label })}</span>
          </div>
        ) : null}
      </div>

      {/* STARTER PACK — one-time discounted offer */}
      {showStarter && (
        <div className="rounded-2xl p-4 flex items-center gap-4 flex-wrap" style={{ background: "rgba(242,169,59,0.06)", border: `1px solid ${C.amber}` }}>
          <div className="flex items-center justify-center rounded-xl shrink-0" style={{ width: 46, height: 46, background: "rgba(242,169,59,0.18)" }}>
            <Sparkles size={22} color={C.amber} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold uppercase tracking-wide" style={{ color: C.ink, ...font }}>{t("shop.starterTitle")}</div>
            <div className="text-xs mb-1.5" style={{ color: C.slate, ...font }}>{t("shop.starterDesc")}</div>
            <div className="flex items-center gap-2 flex-wrap text-xs font-bold" style={{ color: C.ink, ...mono }}>
              <span className="flex items-center gap-1">+{fmtCompact(starter.cash)}<ResourceIcon cell={RESOURCE_ICON.CASH} size={13} /></span>
              <span className="flex items-center gap-1">+{fmtCompact(starter.energy)}<ResourceIcon cell={RESOURCE_ICON.ENERGY} size={13} /></span>
              <span className="flex items-center gap-1">+{starter.tokens}<ResourceIcon cell={RESOURCE_ICON.TOKENS} size={13} /></span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="text-[11px] line-through" style={{ color: C.slate, ...mono }}>{eur(starter.valueEur)}</div>
              <div className="text-lg font-bold" style={{ color: C.ink, ...mono }}>{eur(starter.priceEur)}</div>
            </div>
            <button
              onClick={() => buyReal("starter", { id: "starter_pack" })}
              disabled={busyId === "starter_pack"}
              className="px-5 py-2.5 rounded-lg text-sm font-bold tracking-wide transition-opacity disabled:opacity-40"
              style={{ background: C.amber, color: C.ink, ...font }}
            >
              {busyId === "starter_pack" ? t("shop.buying") : t("shop.buy")}
            </button>
          </div>
        </div>
      )}

      {loading || !data ? (
        <Loader label={t("shop.loading")} />
      ) : (
        <div className="rounded-2xl p-4 md:p-6 flex flex-col gap-6" style={SHOP_PANEL}>
          {/* TAB STRIP — only shown when there is more than one tab */}
          {REAL_MONEY_SHOP_ENABLED && (
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl" style={{ background: "rgba(255,255,255,0.05)" }}>
            {[["money", t("shop.tabMoney"), RESOURCE_ICON.CASH], ["tokens", t("shop.tabTokens"), RESOURCE_ICON.TOKENS]].map(([id, label, cell]) => {
              const on = tab === id;
              return (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className="flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-bold uppercase tracking-wide transition-colors"
                  style={{ background: on ? C.amber : "transparent", color: on ? C.ink : C.mist, ...font }}
                >
                  <ResourceIcon cell={cell} size={16} /> {label}
                </button>
              );
            })}
          </div>
          )}

          {REAL_MONEY_SHOP_ENABLED && tab === "money" ? (
            <>
              <div>
                <ShopSectionHead icon={Zap} title={t("shop.energyPacks")} note={t("shop.energyPacksNote")} />
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {data.energyPacks.map(p => (
                    <ShopPackTile
                      key={p.id}
                      tag={p.tag === "POPULAR" ? t("shop.tagPopular") : null}
                      tagTone={C.turf}
                      iconCell={RESOURCE_ICON.ENERGY}
                      amount={fmtCompact(p.energy)}
                      unitLabel={t("shop.energyUnit")}
                      bonus={p.bonus}
                      priceLabel={eur(p.priceEur)}
                      busy={busyId === p.id}
                      onBuy={() => buyReal("energy", p)}
                    />
                  ))}
                </div>
              </div>

              <div>
                <ShopSectionHead icon={TrendingUp} title={t("shop.currencyPacks")} note={t("shop.currencyPacksNote")} />
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {data.currencyPacks.map(p => (
                    <ShopPackTile
                      key={p.id}
                      tag={p.tag === "BEST_VALUE" ? t("shop.tagBestValue") : null}
                      tagTone={C.red}
                      iconCell={RESOURCE_ICON.CASH}
                      amount={fmtCompact(p.cash)}
                      unitLabel={t("shop.cash")}
                      bonus={p.bonus}
                      priceLabel={eur(p.priceEur)}
                      busy={busyId === p.id}
                      onBuy={() => buyReal("currency", p)}
                    />
                  ))}
                </div>
              </div>

              {/* SUPER VALUE BUNDLE */}
              <div className="rounded-xl p-4 flex items-center gap-4 flex-wrap" style={{ background: "rgba(242,169,59,0.08)", border: "1px solid rgba(242,169,59,0.35)" }}>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold uppercase tracking-wide" style={{ color: C.chalk, ...font }}>{t("shop.bundleTitle")}</span>
                    <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold" style={{ background: C.red, color: C.chalk, ...font }}>{t("shop.bundleValue")}</span>
                  </div>
                  <div className="text-xs flex items-center gap-1.5 mt-0.5" style={{ color: C.mist, ...font }}>
                    +{fmtCompact(data.bundle.cash)}<ResourceIcon cell={RESOURCE_ICON.CASH} size={12} />
                    +{fmtCompact(data.bundle.energy)}<ResourceIcon cell={RESOURCE_ICON.ENERGY} size={12} />
                  </div>
                </div>
                <button
                  onClick={() => buyReal("bundle", { id: "bundle_super" })}
                  disabled={busyId === "bundle_super"}
                  className="px-5 py-2.5 rounded-lg text-sm font-bold tracking-wide transition-opacity disabled:opacity-40"
                  style={{ background: C.amber, color: C.ink, ...font }}
                >
                  {busyId === "bundle_super" ? t("shop.buying") : eur(data.bundle.priceEur)}
                </button>
              </div>
            </>
          ) : (
            <>
              <div>
                <ShopSectionHead icon={Zap} title={t("shop.energyRefills")} note={t("shop.energyRefillsNote")} />
                <div className="flex flex-col gap-2">
                  {data.tokenEnergyPacks.map(p => {
                    const tooPoor = user.tokens < p.tokens;
                    return (
                      <div key={p.id} className="rounded-xl p-3 flex items-center gap-3" style={SHOP_CARD}>
                        <ResourceIcon cell={RESOURCE_ICON.ENERGY} size={26} />
                        <div className="min-w-0 flex-1">
                          <span className="text-sm font-bold" style={{ color: C.chalk, ...mono }}>{fmtCompact(p.energy)}</span>
                          <span className="text-[10px] uppercase tracking-wide ml-1.5" style={{ color: C.mist, ...font }}>{t("shop.energyUnit")}</span>
                          {p.bonus > 0 && (
                            <span className="ml-2 px-1.5 py-0.5 rounded-md text-[10px] font-bold" style={{ background: "rgba(242,169,59,0.16)", color: C.amber, ...mono }}>+{p.bonus}%</span>
                          )}
                        </div>
                        <button
                          onClick={() => buyTokens(p)}
                          disabled={tooPoor || busyId === p.id}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold transition-opacity disabled:opacity-40"
                          style={{ background: "transparent", color: C.amber, border: `1px solid ${C.amber}`, ...font }}
                        >
                          <ResourceIcon cell={RESOURCE_ICON.TOKENS} size={14} />
                          {busyId === p.id ? "…" : tooPoor ? t("shop.notEnoughTokens") : p.tokens}
                        </button>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] mt-2" style={{ color: C.mist, ...font }}>{t("shop.regenNote")}</p>
              </div>

              {/* EARN TOKENS */}
              <div className="rounded-xl p-4 flex items-center gap-4 flex-wrap" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.09)" }}>
                <div className="flex items-center justify-center rounded-xl shrink-0" style={{ width: 44, height: 44, background: "rgba(242,169,59,0.16)" }}>
                  <Ticket size={20} color={C.amber} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold uppercase tracking-wide" style={{ color: C.chalk, ...font }}>{t("shop.earnTokensTitle")}</div>
                  <div className="text-xs" style={{ color: C.mist, ...font }}>{t("shop.earnTokensDesc")}</div>
                </div>
                <button
                  onClick={() => onNavigate?.("events")}
                  className="px-5 py-2.5 rounded-lg text-sm font-bold tracking-wide"
                  style={{ background: C.amber, color: C.ink, ...font }}
                >
                  {t("shop.goToEvents")}
                </button>
              </div>
            </>
          )}
        </div>
      )}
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
    <tr key={p.id} style={{ borderBottom: `1px solid ${C.line}`, background: idx % 2 ? "#FAF9F4" : C.paper }} className="hover:bg-black/[0.015]">
      <td className="px-4 py-2.5 font-semibold">
        <button onClick={() => onOpenPlayer?.(p.id)} className="hover:underline flex items-center gap-1.5" style={{ color: C.turf, ...font }}>
          <FlagIcon nationality={p.nationality} />{p.firstName} {p.lastName}
        </button>
      </td>
      <td className="px-3 py-2.5"><PositionBadge pos={p.position} /></td>
      <td className="px-3 py-2.5 text-center" style={mono}>{p.totalGoals ?? 0}</td>
      <td className="px-3 py-2.5 text-center" style={mono}>{p.totalAssists ?? 0}</td>
      <td className="px-3 py-2.5 text-center" style={mono}>{p.totalMatches ?? 0}</td>
      <td className="px-3 py-2.5 text-center">
        <span className="inline-flex items-center gap-1 justify-center" style={mono}>{p.level}<ResourceIcon cell={RESOURCE_ICON.LEVEL} size={13} /></span>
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
                    {iconTh(Target, t("trf.thGoals"))}
                    {iconTh(Handshake, t("trf.thAssists"))}
                    {iconTh(Swords, t("trf.thMatches"))}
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
   COMPETITIONS — real leagues/standings/matches
--------------------------------------------------------- */
const BRACKET_ROUND_ORDER = ["PRELIMINARY", "R64", "R32", "R16", "QF", "SF", "F"];
// Cup tabs — all national now, scoped to the selected LIGA (matched by
// parentLeagueId). The continental competitions moved into the competition
// dropdown (GLOBAL_COMP_TYPES) instead of being tabs.
const TAB_CUP_TYPE = {
  cupaInterna: "CUPA_INTERNA",
  supercupaNationala: "SUPERCUPA_NATIONALA",
};
const PER_LEAGUE_CUP_TABS = new Set(["cupaInterna", "supercupaNationala"]);
// Season-wide competitions picked from the dropdown (not tabs). Selecting one
// hides the tab bar and shows only its bracket.
const GLOBAL_COMP_TYPES = ["CUPA_CAMPIONILOR", "CUPA_INTERNATIONALA", "SUPERCUPA_INTERNATIONALA"];

function LeagueRounds({ matches, onOpenMatch, onOpenClub }) {
  const { t } = useI18n();
  const rounds = useMemo(() => {
    const byRound = new Map();
    for (const m of matches) {
      if (!byRound.has(m.round)) byRound.set(m.round, []);
      byRound.get(m.round).push(m);
    }
    return [...byRound.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([round, ms]) => ({ round, matches: ms }));
  }, [matches]);

  const roundKey = rounds.map(r => r.round).join(",");
  const [open, setOpen] = useState(() => new Set());
  useEffect(() => {
    const next = new Set();
    const withPlayed = rounds.filter(r => r.matches.some(m => m.status === "PLAYED"));
    const withScheduled = rounds.filter(r => r.matches.some(m => m.status === "SCHEDULED"));
    if (withPlayed.length) next.add(withPlayed[withPlayed.length - 1].round);
    if (withScheduled.length) next.add(withScheduled[0].round);
    if (next.size === 0 && rounds.length) next.add(rounds[0].round);
    setOpen(next);
  }, [roundKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (round) => setOpen(prev => {
    const next = new Set(prev);
    next.has(round) ? next.delete(round) : next.add(round);
    return next;
  });

  if (rounds.length === 0) {
    return <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("comp.noMatches")}</p></Card>;
  }

  return (
    <div className="flex flex-col gap-3">
      {rounds.map(r => {
        const isOpen = open.has(r.round);
        const playedCount = r.matches.filter(m => m.status === "PLAYED").length;
        const allPlayed = playedCount === r.matches.length;
        return (
          <div key={r.round} className="rounded-xl overflow-hidden" style={{ border: `1px solid ${C.line}` }}>
            <button onClick={() => toggle(r.round)} className="w-full flex items-center justify-between px-4 py-3" style={{ background: "#F7F8F6" }}>
              <span className="text-sm font-bold uppercase tracking-wide" style={{ color: C.ink, ...font }}>{t("comp.round", { n: r.round })}</span>
              <div className="flex items-center gap-3">
                <Pill tone={allPlayed ? "green" : "slate"}>{t("comp.playedCount", { n: playedCount, total: r.matches.length })}</Pill>
                <ChevronDown size={16} color={C.slate} style={{ transform: isOpen ? "rotate(180deg)" : "none", transition: "transform 150ms" }} />
              </div>
            </button>
            {isOpen && (
              <div className="flex flex-col">
                {r.matches.map(m => (
                  <div
                    key={m.id}
                    onClick={() => onOpenMatch?.(m.id)}
                    className="flex items-center gap-2 px-4 py-2.5 cursor-pointer transition-colors hover:bg-black/[0.02]"
                    style={{ borderTop: `1px solid ${C.line}` }}
                  >
                    <div className="flex-1 flex items-center justify-end gap-2 min-w-0">
                      <TeamLink team={m.homeTeam} size={20} onClick={onOpenClub} nameStyle={{ fontSize: 13 }} />
                    </div>
                    <div className="shrink-0 text-center" style={{ minWidth: 96 }}>
                      {m.status === "PLAYED" ? (
                        <span className="text-sm font-bold" style={mono}>
                          {m.homeGoals} – {m.awayGoals}
                          {m.penaltyScore && <span className="block text-[9px] font-normal" style={{ color: C.slate }}>pen. {m.penaltyScore}</span>}
                        </span>
                      ) : (
                        <span className="text-[11px]" style={{ color: C.slate, ...mono }}>{fmtDateShort(m.scheduledAt)}</span>
                      )}
                    </div>
                    <div className="flex-1 flex items-center gap-2 min-w-0">
                      <TeamLink team={m.awayTeam} size={20} onClick={onOpenClub} nameStyle={{ fontSize: 13 }} />
                    </div>
                    <ArrowUpRight size={14} color={C.mist} className="shrink-0" />
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Competitions({ isAdmin, team, initialLeagueId, onOpenClub, onOpenMatch, onOpenPlayer }) {
  const { t } = useI18n();
  const [tab, setTab] = useState("liga");
  const [leagues, setLeagues] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [standings, setStandings] = useState(null);
  const [matches, setMatches] = useState([]);
  const [cupMatches, setCupMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const [currentSeason, setCurrentSeason] = useState(null);

  useEffect(() => {
    api.getCurrentSeason().then(({ season }) => setCurrentSeason(season)).catch(() => {});
  }, []);

  const tabs = [
    { id: "liga", label: t("comp.tab.liga") },
    { id: "cupaInterna", label: t("comp.tab.cupaInterna") },
    { id: "supercupaNationala", label: t("comp.tab.supercupaNationala") },
    { id: "marcatori", label: t("comp.tab.marcatori") },
    { id: "clasamentJucatori", label: t("comp.tab.clasamentJucatori") },
    { id: "clasamentEchipe", label: t("comp.tab.clasamentEchipe") },
  ];

  // Players only ever browse the current season's competitions — past
  // seasons' leagues live on in the DB (for TeamSeasonRecord/archive), but
  // stay out of this dropdown once a new season starts.
  const inCurrentSeason = l => !currentSeason || l.seasonNumber === currentSeason.number;
  const ligaLeagues = leagues.filter(l => l.type === "LIGA" && inCurrentSeason(l));
  // Season-wide continental competitions live in the same dropdown now.
  const globalComps = leagues
    .filter(l => GLOBAL_COMP_TYPES.includes(l.type) && inCurrentSeason(l))
    .sort((a, b) => GLOBAL_COMP_TYPES.indexOf(a.type) - GLOBAL_COMP_TYPES.indexOf(b.type));

  useEffect(() => {
    api.listLeagues().then(({ leagues }) => {
      setLeagues(leagues);
      // Prefer an explicitly requested league (opened from a club header's
      // league link), then the player's own team's league, then the most
      // recent season's LIGA (never a stale, already-closed one).
      const wanted = initialLeagueId && leagues.find(l => l.id === initialLeagueId);
      const own = team?.league?.id && leagues.find(l => l.id === team.league.id && l.type === "LIGA");
      const mostRecent = [...leagues].filter(l => l.type === "LIGA").sort((a, b) => (b.seasonNumber || 0) - (a.seasonNumber || 0))[0];
      const first = wanted || own || mostRecent;
      if (first && !selectedId) setSelectedId(first.id);
    }).finally(() => setLoading(false));
  }, []);

  // Re-open on a specific league whenever the caller changes the request
  // (e.g. navigating from one club header to Competitions again).
  useEffect(() => {
    if (!initialLeagueId || !leagues.length) return;
    if (!leagues.some(l => l.id === initialLeagueId)) return;
    setSelectedId(initialLeagueId);
    setTab("liga");
  }, [initialLeagueId, leagues]);

  const selected = leagues.find(l => l.id === selectedId) || null;
  const isGlobalComp = !!selected && GLOBAL_COMP_TYPES.includes(selected.type);
  const activeLeague = selected && selected.type === "LIGA" ? selected : null;
  const leagueId = activeLeague?.id || ""; // LIGA-scoped children read this

  useEffect(() => {
    if (!leagueId || tab !== "liga") return;
    setStandings(null); // show the skeleton while this league's table loads
    api.getStandings(leagueId).then(({ standings }) => setStandings(standings)).catch(() => setStandings([]));
    api.getLeagueMatches(leagueId).then(({ matches }) => setMatches(matches)).catch(() => setMatches([]));
  }, [leagueId, tab]);

  // A dropdown-selected continental comp shows its own bracket; otherwise the
  // Cupa Națională / Supercupa Națională tabs show the LIGA's national knockout.
  const cupLeague = isGlobalComp
    ? selected
    : PER_LEAGUE_CUP_TABS.has(tab)
      ? leagues.find(l => l.type === TAB_CUP_TYPE[tab] && l.parentLeagueId === leagueId)
      : null;

  const reloadCup = useCallback(() => {
    if (!cupLeague) { setCupMatches([]); return; }
    api.getLeagueMatches(cupLeague.id).then(({ matches }) => setCupMatches(matches)).catch(() => setCupMatches([]));
  }, [cupLeague?.id]);

  useEffect(() => { reloadCup(); }, [reloadCup]);

  const simulateCupMatch = async (id) => {
    setError(""); setBusyId(id);
    try {
      await api.simulateMatch(id);
      reloadCup();
    } catch (e) { setError(e.message); } finally { setBusyId(null); }
  };

  const compLabel = l => l.type === "LIGA" ? `${l.name} (${t(`status.${l.status}`)})` : l.name;
  const dropdownOptions = [...ligaLeagues, ...globalComps];
  const labels = Object.fromEntries(dropdownOptions.map(l => [l.id, compLabel(l)]));

  const cupRounds = BRACKET_ROUND_ORDER
    .map(name => ({ name, matches: cupMatches.filter(m => m.bracketRound === name) }))
    .filter(r => r.matches.length > 0);

  if (loading) return <Loader />;

  return (
    <div className="flex flex-col gap-6">
      <CoverHeader
        dense
        image={COVERS.campionat}
        eyebrow={currentSeason ? t("auth.seasonN", { n: currentSeason.number }) : t("nav.competitions")}
        title={t("nav.competitions")}
        right={dropdownOptions.length > 0
          ? <Dropdown value={selectedId} options={dropdownOptions.map(l => l.id)} onChange={setSelectedId} labels={labels} />
          : null}
      />

      {!isGlobalComp && <Tabs tabs={tabs} active={tab} onChange={setTab} />}

      <TabSwap k={isGlobalComp ? `g:${selectedId}` : tab} className="flex flex-col gap-6">
      {ligaLeagues.length === 0 && !isGlobalComp && <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("comp.noChampionship")}</p></Card>}

      {tab === "liga" && activeLeague && (
        <div className="flex flex-col gap-6">
          {activeLeague.status === "DRAFT" && (
            <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("comp.draftBefore")} <b>{t("status.DRAFT")}</b> {t("comp.draftAfter")}</p></Card>
          )}
          <Card style={{ padding: 0 }}>
            <div className="px-5 py-4 flex items-center justify-between flex-wrap gap-2" style={{ borderBottom: `1px solid ${C.line}` }}>
              <h3 className="font-bold uppercase inline-flex items-center gap-2" style={{ color: C.ink, ...font }}>
                <LeagueFlag flag={activeLeague.flag} size={18} /> {activeLeague.name} · {t("comp.standings")}
              </h3>
              <div className="flex items-center gap-3">
                <span className="hidden sm:flex items-center gap-3">
                  <Pill tone="green">{t("comp.qualChampions", { n: activeLeague.qualifyChampionsSlots })}</Pill>
                  <Pill tone="amber">{t("comp.qualInternational", { n: activeLeague.qualifyInternationalSlots })}</Pill>
                </span>
                <PrizeInfoHover
                  title={t("comp.prizesLeague")}
                  rows={[
                    [t("comp.pz.champion"), t("comp.pz.championV")],
                    [t("comp.pz.cl", { x: 1 + activeLeague.qualifyChampionsSlots }), t("comp.pz.clV")],
                    [t("comp.pz.ic", { a: 2 + activeLeague.qualifyChampionsSlots, b: 1 + activeLeague.qualifyChampionsSlots + activeLeague.qualifyInternationalSlots }), t("comp.pz.icV")],
                    [t("comp.pz.rest"), t("comp.pz.restV")],
                  ]}
                />
              </div>
            </div>
            <div className="overflow-x-auto">
            <table className="w-full text-sm" style={{ minWidth: 620 }}>
              <thead>
                <tr style={{ background: C.ink }}>
                  {[t("comp.th.pos"), t("comp.th.team"), t("comp.th.form"), t("comp.th.mp"), t("comp.th.w"), t("comp.th.d"), t("comp.th.l"), t("comp.th.gd"), t("comp.th.pts")].map((h, hi) => (
                    <th key={hi} className="text-left px-4 py-2.5 text-xs uppercase tracking-widest" style={{ color: C.chalk, ...font }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {standings === null && Array.from({ length: 8 }, (_, i) => (
                  <tr key={`sk-${i}`} style={{ borderTop: `1px solid ${C.line}` }} aria-hidden="true">
                    <td className="px-4 py-2.5"><Skeleton w={16} h={11} /></td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <Skeleton w={22} h={22} rounded={999} />
                        <Skeleton w="60%" h={11} />
                      </div>
                    </td>
                    <td className="px-4 py-2.5"><Skeleton w={80} h={11} /></td>
                    <td className="px-4 py-2.5"><Skeleton w={18} h={11} /></td>
                    <td className="px-4 py-2.5"><Skeleton w={18} h={11} /></td>
                    <td className="px-4 py-2.5"><Skeleton w={18} h={11} /></td>
                    <td className="px-4 py-2.5"><Skeleton w={18} h={11} /></td>
                    <td className="px-4 py-2.5"><Skeleton w={24} h={11} /></td>
                    <td className="px-4 py-2.5"><Skeleton w={24} h={11} /></td>
                  </tr>
                ))}
                {standings !== null && standings.map((row, i) => {
                  const championsEnd = activeLeague.qualifyChampionsSlots;
                  const internationalEnd = championsEnd + activeLeague.qualifyInternationalSlots;
                  const rowBg = i < championsEnd ? "#F3FAF6" : i < internationalEnd ? "#FCEED2" : "transparent";
                  return (
                  <tr key={row.team.id} style={{ borderTop: `1px solid ${C.line}`, background: rowBg }}>
                    <td className="px-4 py-2.5" style={mono}>{i + 1}</td>
                    <td className="px-4 py-2.5">
                      <button onClick={() => onOpenClub(row.team.id)} className="font-semibold flex items-center gap-2 hover:underline" style={{ color: C.ink, ...font }}>
                        <Badge team={normalizeTeam(row.team)} size={22} />{row.team.name}
                      </button>
                    </td>
                    <td className="px-4 py-2.5"><FormStrip results={row.form} size={18} /></td>
                    <td className="px-4 py-2.5" style={mono}>{row.mj}</td>
                    <td className="px-4 py-2.5" style={mono}>{row.v}</td>
                    <td className="px-4 py-2.5" style={mono}>{row.e}</td>
                    <td className="px-4 py-2.5" style={mono}>{row.inf}</td>
                    <td className="px-4 py-2.5" style={mono}>{row.gd > 0 ? `+${row.gd}` : row.gd}</td>
                    <td className="px-4 py-2.5 font-bold" style={mono}>{row.pct}</td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </Card>

          <LeagueRounds matches={matches} onOpenMatch={onOpenMatch} onOpenClub={onOpenClub} />
        </div>
      )}

      {(isGlobalComp || TAB_CUP_TYPE[tab]) && (
        <div className="flex flex-col gap-4">
          {error && <ErrorNote>{error}</ErrorNote>}
          {!isGlobalComp && PER_LEAGUE_CUP_TABS.has(tab) && !activeLeague && <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("comp.chooseLeagueFirst")}</p></Card>}
          {(isGlobalComp || activeLeague) && !cupLeague && (
            <Card><p className="text-sm" style={{ color: C.slate, ...font }}>
              {tab === "cupaInterna" ? t("comp.cupInternaNotGen")
                : tab === "supercupaNationala" ? t("comp.supercupNotGen")
                : t("comp.cupSeasonNotGen")}
            </p></Card>
          )}
          {cupLeague && (
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <h3 className="font-bold uppercase inline-flex items-center gap-2" style={{ color: C.ink, ...font }}>
                  <LeagueFlag flag={cupLeague.flag} size={18} /> {cupLeague.name}
                </h3>
                <PrizeInfoHover
                  title={t("comp.prizesFor", { name: cupLeague.name })}
                  rows={cupLeague.type === "CUPA_INTERNA" ? [
                    [t("comp.pz.cupWinner"), t("comp.pz.cupWinnerV")],
                    [t("comp.pz.cupFinalist"), t("comp.pz.cupFinalistV")],
                    [t("comp.pz.cupSemi"), t("comp.pz.cupSemiV")],
                    [t("comp.pz.cupQuarter"), t("comp.pz.cupQuarterV")],
                  ] : (cupLeague.type === "SUPERCUPA_NATIONALA" || cupLeague.type === "SUPERCUPA_INTERNATIONALA") ? [
                    [t("comp.pz.supercupWinner"), t("comp.pz.supercupWinnerV")],
                  ] : [
                    [t("comp.pz.qualify"), cupLeague.type === "CUPA_CAMPIONILOR" ? t("comp.pz.qualifyCLV") : t("comp.pz.qualifyICV")],
                  ]}
                />
              </div>
            <div className="overflow-x-auto pb-2">
              <div className="flex gap-6" style={{ minWidth: cupRounds.length * 260 }}>
                {cupRounds.map(round => (
                  <div key={round.name} className="flex flex-col gap-4" style={{ width: 240 }}>
                    <div className="h-16 flex items-end justify-center">
                      {round.name === "F" && (TROPHY_META[cupLeague.type]?.image) && (
                        <img
                          src={TROPHY_META[cupLeague.type].image}
                          alt={t(`trophy.${cupLeague.type}.label`)}
                          className="h-16 w-auto object-contain fl-anim-trophy-in fl-trophy-float"
                          style={{ filter: "drop-shadow(0 4px 10px rgba(11,20,32,0.28))" }}
                          title={t("comp.trophyTitle", { name: cupLeague.name })}
                        />
                      )}
                    </div>
                    <div className="text-xs uppercase tracking-widest font-bold text-center" style={{ color: C.amberDeep, ...font }}>
                      {t(`bracket.${round.name}`)}
                    </div>
                    <div className="flex flex-col gap-4 justify-around flex-1">
                      {round.matches.map(m => {
                        const ready = m.homeTeamId && m.awayTeamId;
                        const played = m.status === "PLAYED";
                        const linkable = ready && onOpenMatch;
                        return (
                          <div
                            key={m.id}
                            onClick={linkable ? () => onOpenMatch(m.id) : undefined}
                            style={{ cursor: linkable ? "pointer" : "default" }}
                          >
                          <Card style={{ padding: 12 }}>
                            <div className="flex flex-col gap-1.5">
                              {[["home", m.homeTeam], ["away", m.awayTeam]].map(([side, teamObj]) => (
                                <div key={side} className="flex items-center justify-between gap-2 px-2 py-1.5 rounded" style={{ background: played && ((side === "home" ? m.homeGoals : m.awayGoals) > (side === "home" ? m.awayGoals : m.homeGoals)) ? "#F3FAF6" : "transparent" }}>
                                  {teamObj
                                    ? <TeamLink team={teamObj} size={16} onClick={onOpenClub} nameStyle={{ fontSize: 12 }} />
                                    : <span className="text-xs font-semibold truncate" style={{ color: C.slate, ...font }}>{t("comp.tbd")}</span>}
                                  {played && <span className="text-xs font-bold" style={mono}>{side === "home" ? m.homeGoals : m.awayGoals}</span>}
                                </div>
                              ))}
                            </div>
                            {played && m.penaltyScore && (
                              <div className="text-[10px] text-center mt-1.5" style={{ color: C.slate, ...font }}>pen. {m.penaltyScore}</div>
                            )}
                            {!played && (
                              <div className="text-[10px] text-center mt-1.5" style={{ color: C.slate, ...font }}>{fmtDate(m.scheduledAt)}</div>
                            )}
                            {isAdmin && !played && ready && (
                              <button onClick={(e) => { e.stopPropagation(); simulateCupMatch(m.id); }} disabled={busyId === m.id}
                                className="w-full mt-2 px-2 py-1.5 rounded text-[10px] font-bold uppercase" style={{ background: C.turf, color: C.chalk, ...font, opacity: busyId === m.id ? 0.5 : 1 }}>
                                {busyId === m.id ? "…" : t("comp.simulate")}
                              </button>
                            )}
                          </Card>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            </div>
          )}
        </div>
      )}

      {!isGlobalComp && tab === "marcatori" && !activeLeague && (
        <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("comp.chooseLeagueRight")}</p></Card>
      )}
      {!isGlobalComp && tab === "marcatori" && activeLeague && (
        <LeagueTopScorers leagueId={leagueId} onOpenClub={onOpenClub} onOpenPlayer={onOpenPlayer} />
      )}

      {!isGlobalComp && tab === "clasamentJucatori" && !activeLeague && (
        <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("comp.chooseLeagueRight")}</p></Card>
      )}
      {!isGlobalComp && tab === "clasamentJucatori" && activeLeague && (
        <LeagueInfluenceBoard leagueId={leagueId} onOpenClub={onOpenClub} />
      )}

      {!isGlobalComp && tab === "clasamentEchipe" && <GlobalTeamInfluenceBoard onOpenClub={onOpenClub} />}
      </TabSwap>
    </div>
  );
}

/* ---------------------------------------------------------
   INFLUENCE LEADERBOARDS — stats-only tables (Competiții)
--------------------------------------------------------- */
const PODIUM_TINT = { 1: "#FCEED2", 2: "#EEF0ED", 3: "#F3E7DA" };
const PODIUM_INK = { 1: C.amberDeep, 2: C.slate, 3: "#9C6B3E" };

function InfluencePrizeBar({ prizes, unit }) {
  const { t } = useI18n();
  if (!prizes?.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[10px] uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("comp.seasonEndPrizes")}</span>
      {prizes.map(p => (
        <span key={p.rank} className="text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ background: PODIUM_TINT[p.rank], color: PODIUM_INK[p.rank], ...font }}>
          {t("comp.placePrize", { rank: p.rank, cash: fmtCompact(p.cash) })}{p.tokens ? ` · ${p.tokens} ${unit}` : ""}
        </span>
      ))}
    </div>
  );
}

function LeagueInfluenceBoard({ leagueId, onOpenClub }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null); setError("");
    api.getLeagueInfluenceBoard(leagueId).then(setData).catch(e => setError(e.message));
  }, [leagueId]);

  if (error) return <Card><p className="text-sm" style={{ color: C.red, ...font }}>{error}</p></Card>;
  if (!data) return <Loader />;

  const { league, players, prizes } = data;

  return (
    <Card style={{ padding: 0 }}>
      <div className="px-5 py-4 flex items-center justify-between flex-wrap gap-3" style={{ borderBottom: `1px solid ${C.line}` }}>
        <h3 className="font-bold uppercase inline-flex items-center gap-2" style={{ color: C.ink, ...font }}>
          <LeagueFlag flag={league.flag} size={18} /> {league.name} · {t("comp.playerInfluenceRanking")}
        </h3>
        <InfluencePrizeBar prizes={prizes} unit="tokens" />
      </div>
      {players.length === 0 ? (
        <p className="text-sm px-5 py-6" style={{ color: C.slate, ...font }}>{t("comp.noPlayerInfluence")}</p>
      ) : (
        <div className="overflow-x-auto">
        <table className="w-full text-sm" style={{ minWidth: 520 }}>
          <thead>
            <tr>
              {[t("comp.th.pos"), t("comp.th.player"), t("comp.th.team"), t("comp.th.influence")].map((h, hi) => (
                <th key={hi} className="text-left px-4 py-2 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {players.map(row => (
              <tr key={row.user?.id || row.rank} style={{ borderTop: `1px solid ${C.line}`, background: PODIUM_TINT[row.rank] || "transparent" }}>
                <td className="px-4 py-2.5 font-bold" style={{ ...mono, color: PODIUM_INK[row.rank] || C.ink }}>{row.rank}</td>
                <td className="px-4 py-2.5">
                  <span className="font-semibold inline-flex items-center gap-1.5" style={{ color: C.ink, ...font }}>
                    {row.user?.nationality && <FlagIcon nationality={row.user.nationality} size={13} />}
                    {row.user ? `${row.user.firstName} ${row.user.lastName}` : "—"}
                    {row.user && <span className="text-[10px]" style={{ color: C.slate }}>{t("comp.lvlAbbr", { n: row.user.level })}</span>}
                  </span>
                </td>
                <td className="px-4 py-2.5">
                  {row.team ? (
                    <button onClick={() => onOpenClub(row.team.id)} className="inline-flex items-center gap-2 hover:underline" style={{ color: C.ink, ...font }}>
                      <Badge team={normalizeTeam(row.team)} size={20} />{row.team.name}
                    </button>
                  ) : "—"}
                </td>
                <td className="px-4 py-2.5 font-bold" style={{ ...mono, color: C.turf }}>
                  <span className="inline-flex items-center gap-1.5">{fmtCompact(row.influence)} <Megaphone size={13} color={C.turf} /></span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}
    </Card>
  );
}

function LeagueTopScorers({ leagueId, onOpenClub, onOpenPlayer }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null); setError("");
    api.getLeagueTopScorers(leagueId).then(setData).catch(e => setError(e.message));
  }, [leagueId]);

  if (error) return <Card><p className="text-sm" style={{ color: C.red, ...font }}>{error}</p></Card>;
  if (!data) return <Loader />;

  const { league, scorers } = data;

  return (
    <Card style={{ padding: 0 }}>
      <div className="px-5 py-4 flex items-center justify-between flex-wrap gap-3" style={{ borderBottom: `1px solid ${C.line}` }}>
        <h3 className="font-bold uppercase inline-flex items-center gap-2" style={{ color: C.ink, ...font }}>
          <LeagueFlag flag={league?.flag} size={18} /> {league?.name} · {t("comp.topScorersRanking")}
        </h3>
        <span className="inline-flex items-center gap-1.5 text-[11px]" style={{ color: C.slate, ...font }}>
          <img src={TROPHY_META.GHETA_AUR.image} alt="" className="h-5 w-auto object-contain" />
          {t("comp.goldenBootNote")}
        </span>
      </div>
      {scorers.length === 0 ? (
        <p className="text-sm px-5 py-6" style={{ color: C.slate, ...font }}>{t("comp.noScorers")}</p>
      ) : (
        <div className="overflow-x-auto">
        <table className="w-full text-sm" style={{ minWidth: 480 }}>
          <thead>
            <tr>
              {[t("comp.th.pos"), t("comp.th.player"), t("comp.th.team"), t("comp.th.g"), t("comp.th.a")].map((h, hi) => (
                <th key={hi} className="text-left px-4 py-2 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {scorers.map(row => (
              <tr key={row.user?.id || row.rank} style={{ borderTop: `1px solid ${C.line}`, background: PODIUM_TINT[row.rank] || "transparent" }}>
                <td className="px-4 py-2.5 font-bold" style={{ ...mono, color: PODIUM_INK[row.rank] || C.ink }}>{row.rank}</td>
                <td className="px-4 py-2.5">
                  {row.user ? (
                    <button onClick={() => onOpenPlayer?.(row.user.id)} className="font-semibold inline-flex items-center gap-1.5 hover:underline" style={{ color: C.ink, ...font }}>
                      {row.user.nationality && <FlagIcon nationality={row.user.nationality} size={13} />}
                      {row.user.firstName} {row.user.lastName}
                      <span className="text-[10px]" style={{ color: C.slate }}>{t("comp.lvlAbbr", { n: row.user.level })}</span>
                    </button>
                  ) : "—"}
                </td>
                <td className="px-4 py-2.5">
                  {row.team ? (
                    <button onClick={() => onOpenClub(row.team.id)} className="inline-flex items-center gap-2 hover:underline" style={{ color: C.ink, ...font }}>
                      <Badge team={normalizeTeam(row.team)} size={20} />{row.team.name}
                    </button>
                  ) : "—"}
                </td>
                <td className="px-4 py-2.5 font-bold" style={{ ...mono, color: C.ink }}>{row.goals}</td>
                <td className="px-4 py-2.5" style={{ ...mono, color: C.slate }}>{row.assists}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}
    </Card>
  );
}

function GlobalTeamInfluenceBoard({ onOpenClub }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.getTeamInfluenceBoard().then(setData).catch(e => setError(e.message));
  }, []);

  if (error) return <Card><p className="text-sm" style={{ color: C.red, ...font }}>{error}</p></Card>;
  if (!data) return <Loader />;

  const { season, teams, prizes } = data;

  return (
    <Card style={{ padding: 0 }}>
      <div className="px-5 py-4 flex items-center justify-between flex-wrap gap-3" style={{ borderBottom: `1px solid ${C.line}` }}>
        <h3 className="font-bold uppercase" style={{ color: C.ink, ...font }}>
          {t("comp.globalTeamInfluence")}{season ? ` · ${t("dash.season", { n: season.number })}` : ""}
        </h3>
        <InfluencePrizeBar prizes={prizes} unit="tokens" />
      </div>
      {teams.length === 0 ? (
        <p className="text-sm px-5 py-6" style={{ color: C.slate, ...font }}>{t("comp.noTeamInfluence")}</p>
      ) : (
        <div className="overflow-x-auto">
        <table className="w-full text-sm" style={{ minWidth: 420 }}>
          <thead>
            <tr>
              {[t("comp.th.pos"), t("comp.th.team"), t("comp.th.influence")].map((h, hi) => (
                <th key={hi} className="text-left px-4 py-2 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {teams.map(row => (
              <tr key={row.team?.id || row.rank} style={{ borderTop: `1px solid ${C.line}`, background: PODIUM_TINT[row.rank] || "transparent" }}>
                <td className="px-4 py-2.5 font-bold" style={{ ...mono, color: PODIUM_INK[row.rank] || C.ink }}>{row.rank}</td>
                <td className="px-4 py-2.5">
                  {row.team ? (
                    <button onClick={() => onOpenClub(row.team.id)} className="inline-flex items-center gap-2 font-semibold hover:underline" style={{ color: C.ink, ...font }}>
                      <Badge team={normalizeTeam(row.team)} size={22} />{row.team.name}
                    </button>
                  ) : "—"}
                </td>
                <td className="px-4 py-2.5 font-bold" style={{ ...mono, color: C.turf }}>
                  <span className="inline-flex items-center gap-1.5">{fmtCompact(row.influence)} <Megaphone size={13} color={C.turf} /></span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}
    </Card>
  );
}

/* ---------------------------------------------------------
   MATCHES — real matches; admin can force-simulate
--------------------------------------------------------- */
function MatchSimulation({ team, isAdmin, onOpenMatch, onOpenClub }) {
  const { t } = useI18n();
  const [leagues, setLeagues] = useState([]);
  const [leagueId, setLeagueId] = useState("");
  const [matches, setMatches] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const [matchDetail, setMatchDetail] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [simBusy, setSimBusy] = useState(false);
  const [confirmSim, setConfirmSim] = useState(false);

  useEffect(() => {
    api.listLeagues().then(({ leagues }) => {
      setLeagues(leagues);
      const initial = team?.league?.id || leagues[0]?.id || "";
      setLeagueId(initial);
    });
  }, [team?.league?.id]);

  const reload = useCallback(() => {
    if (!leagueId) return;
    api.getLeagueMatches(leagueId).then(({ matches }) => setMatches(matches)).catch(() => setMatches([]));
  }, [leagueId]);

  useEffect(() => { reload(); }, [reload]);

  const toggleExpand = async (m) => {
    if (expanded === m.id) { setExpanded(null); setMatchDetail(null); return; }
    setExpanded(m.id);
    try {
      const { match } = await api.getMatch(m.id);
      setMatchDetail(match);
    } catch { setMatchDetail(null); }
  };

  const simulate = async (id) => {
    setError(""); setDone(""); setBusyId(id);
    try {
      await api.simulateMatch(id);
      reload();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const currentLeague = leagues.find(l => l.id === leagueId);

  const runSimulateLeague = async () => {
    setConfirmSim(false);
    setError(""); setDone(""); setSimBusy(true);
    try {
      const { simulated, remaining } = await api.simulateLeague(leagueId);
      if (simulated === 0 && remaining === 0) setDone(t("mm.simLeagueNone"));
      else if (remaining > 0) setDone(t("mm.simLeaguePartial", { n: simulated, r: remaining }));
      else setDone(t("mm.simLeagueDone", { n: simulated }));
      reload();
    } catch (e) {
      setError(e.message);
    } finally {
      setSimBusy(false);
    }
  };

  const labels = Object.fromEntries(leagues.map(l => [l.id, `${l.name} (${t(`status.${l.status}`)})`]));
  const played = matches.filter(m => m.status === "PLAYED");
  const scheduled = matches.filter(m => m.status === "SCHEDULED" && m.homeTeamId && m.awayTeamId);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <SectionTitle eyebrow={t("mm.eyebrow")} title={t("nav.match")} />
        <div className="flex items-center gap-2 flex-wrap">
          {leagues.length > 0 && <Dropdown value={leagueId} options={leagues.map(l => l.id)} onChange={setLeagueId} labels={labels} />}
          {isAdmin && leagueId && scheduled.length > 0 && (
            <button
              onClick={() => setConfirmSim(true)}
              disabled={simBusy}
              className="px-3.5 py-2 rounded-lg text-xs font-bold uppercase tracking-wide inline-flex items-center gap-1.5 disabled:opacity-50"
              style={{ background: C.turf, color: C.chalk, ...font }}
            >
              <Play size={13} /> {simBusy ? t("mm.simulateLeagueBusy") : t("mm.simulateLeague")}
            </button>
          )}
        </div>
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}
      {done && <SuccessNote>{done}</SuccessNote>}

      {confirmSim && (
        <ConfirmModal
          title={t("mm.simLeagueTitle")}
          confirmLabel={t("mm.simulateLeague")}
          onConfirm={runSimulateLeague}
          onCancel={() => setConfirmSim(false)}
        >
          {t("mm.simLeagueBody", { league: currentLeague?.name || "", n: scheduled.length })}
        </ConfirmModal>
      )}

      {!isAdmin && (
        <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("mm.playerNote")}</p></Card>
      )}

      <Card>
        <h3 className="font-bold uppercase mb-4 text-sm" style={{ color: C.ink, ...font }}>{t("mm.scheduled")}</h3>
        <div className="flex flex-col gap-2">
          {scheduled.length === 0 && <span className="text-sm" style={{ color: C.slate, ...font }}>{t("mm.noScheduled")}</span>}
          {scheduled.map(m => (
            <div key={m.id} className="flex items-center justify-between px-3 py-2.5 rounded-lg gap-3 flex-wrap" style={{ background: "#F7F8F6" }}>
              <span className="text-sm font-semibold inline-flex items-center gap-2" style={{ color: C.ink, ...font }}>
                <TeamLink team={m.homeTeam} size={18} onClick={onOpenClub} nameStyle={{ fontSize: 13 }} />
                <span style={{ color: C.slate }}>vs</span>
                <TeamLink team={m.awayTeam} size={18} onClick={onOpenClub} nameStyle={{ fontSize: 13 }} />
              </span>
              <div className="flex items-center gap-3">
                <span className="text-xs" style={{ color: C.slate, ...mono }}>{fmtDate(m.scheduledAt)}</span>
                {onOpenMatch && (
                  <button onClick={() => onOpenMatch(m.id)} className="px-3 py-1.5 rounded text-xs font-bold uppercase" style={{ border: `1px solid ${C.line}`, color: C.ink, ...font }}>
                    {t("mm.stadium")}
                  </button>
                )}
                {isAdmin && (
                  <button onClick={() => simulate(m.id)} disabled={busyId === m.id}
                    className="px-3 py-1.5 rounded text-xs font-bold uppercase" style={{ background: C.turf, color: C.chalk, ...font, opacity: busyId === m.id ? 0.5 : 1 }}>
                    {busyId === m.id ? "…" : t("mm.simulateNow")}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <h3 className="font-bold uppercase mb-4 text-sm" style={{ color: C.ink, ...font }}>{t("mm.played")}</h3>
        <div className="flex flex-col gap-2">
          {played.length === 0 && <span className="text-sm" style={{ color: C.slate, ...font }}>{t("mm.noPlayed")}</span>}
          {played.map(m => (
            <div key={m.id} className="rounded-lg" style={{ background: "#F7F8F6" }}>
              <div onClick={() => toggleExpand(m)} className="w-full flex items-center justify-between gap-2 px-3 py-2.5 cursor-pointer">
                <div className="flex-1 flex justify-end min-w-0">
                  <TeamLink team={m.homeTeam} size={18} onClick={onOpenClub} nameStyle={{ fontSize: 13 }} />
                </div>
                <span className="text-sm font-bold px-2 flex items-center gap-2 shrink-0" style={mono}>
                  {m.homeGoals} – {m.awayGoals}
                  {m.penaltyScore && <span className="text-[10px] font-normal" style={{ color: C.slate, ...font }}>(pen. {m.penaltyScore})</span>}
                </span>
                <div className="flex-1 min-w-0">
                  <TeamLink team={m.awayTeam} size={18} onClick={onOpenClub} nameStyle={{ fontSize: 13 }} />
                </div>
                {onOpenMatch && (
                  <button onClick={(e) => { e.stopPropagation(); onOpenMatch(m.id); }} className="shrink-0 px-2.5 py-1 rounded text-[10px] font-bold uppercase" style={{ border: `1px solid ${C.line}`, color: C.ink, ...font }}>
                    {t("mm.viewMatch")}
                  </button>
                )}
              </div>
              {expanded === m.id && matchDetail && (
                <div className="px-4 pb-3 pt-1 flex flex-col gap-1.5" style={{ borderTop: `1px solid ${C.line}` }}>
                  {matchDetail.events.filter(e => e.type === "GOAL").length === 0 && <span className="text-xs" style={{ color: C.slate }}>{t("mm.noEvents")}</span>}
                  {matchDetail.events.filter(e => e.type === "GOAL").map(e => (
                    <div key={e.id} className="flex items-center gap-2 text-xs" style={{ color: C.ink, ...font }}>
                      <Swords size={12} color={e.teamId === m.homeTeamId ? C.turf : C.red} />
                      <span style={mono}>{e.minute}'</span>
                      {t("mm.goal")} — {e.scorer ? `${e.scorer.firstName} ${e.scorer.lastName}` : "?"}
                      {e.assistBy && <span style={{ color: C.slate }}> ({t("mm.assistBy", { name: `${e.assistBy.firstName} ${e.assistBy.lastName}` })})</span>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

/* ---------------------------------------------------------
   PROFILE
--------------------------------------------------------- */
function Profile({ user, team, onUpdate, onLogout, onOpenProfile }) {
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

      <Card>
        <h3 className="font-bold uppercase mb-4 text-sm" style={{ color: C.ink, ...font }}>{t("prof.personalData")}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>{t("auth.firstName")}</label>
            <input value={names.firstName} onChange={e => setNames(n => ({ ...n, firstName: e.target.value }))} className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-none" style={{ border: `1px solid ${C.line}`, ...font }} />
          </div>
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>{t("auth.lastName")}</label>
            <input value={names.lastName} onChange={e => setNames(n => ({ ...n, lastName: e.target.value }))} className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-none" style={{ border: `1px solid ${C.line}`, ...font }} />
          </div>
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>{t("auth.nationality")}</label>
            <select value={names.nationality} onChange={e => setNames(n => ({ ...n, nationality: e.target.value }))} className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-none" style={{ border: `1px solid ${C.line}`, ...font }}>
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
            <input type="password" value={pwd.currentPassword} onChange={e => setPwd(p => ({ ...p, currentPassword: e.target.value }))} className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-none" style={{ border: `1px solid ${C.line}`, ...font }} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>{t("prof.newPassword")}</label>
              <input type="password" value={pwd.newPassword} onChange={e => setPwd(p => ({ ...p, newPassword: e.target.value }))} className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-none" style={{ border: `1px solid ${C.line}`, ...font }} />
            </div>
            <div>
              <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>{t("prof.confirmPassword")}</label>
              <input type="password" value={pwd.confirm} onChange={e => setPwd(p => ({ ...p, confirm: e.target.value }))} className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-none" style={{ border: `1px solid ${C.line}`, ...font }} />
            </div>
          </div>
        </div>
        <div className="mt-5"><PrimaryButton onClick={savePassword} disabled={!pwd.currentPassword || pwd.newPassword.length < 8}>{t("prof.updatePassword")}</PrimaryButton></div>
      </Card>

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
    const iv = setInterval(load, 30000);
    return () => clearInterval(iv);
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
            <select value={candId} onChange={e => setCandId(e.target.value)} className="px-3 py-2 rounded-lg text-sm outline-none" style={{ border: `1px solid ${C.line}`, ...font }}>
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

  return (
    <div className="rounded-xl p-5" style={{ background: "#EEF4FF", border: "1.5px solid #3A5A8C" }}>
      {error && <div className="mb-2"><ErrorNote>{error}</ErrorNote></div>}
      <div className="flex items-center gap-2 mb-2">
        <Vote size={16} color="#3A5A8C" />
        <span className="text-xs font-bold uppercase tracking-widest" style={{ color: "#3A5A8C", ...font }}>{t("poll.headerNew")}</span>
      </div>
      <div className="text-sm font-semibold mb-3" style={{ color: C.ink, ...font }}>
        {t("poll.questionPre")} <b>{cand.firstName} {cand.lastName}</b>{cand.position ? ` (${cand.position})` : ""} {t("poll.questionPost")}
      </div>

      <div className="flex gap-2 mb-3">
        <button onClick={() => act(() => api.voteManagerPoll(team.id, "YES"))} disabled={busy}
          className="px-6 py-2 rounded-lg text-sm font-bold uppercase" style={{ background: poll.myVote === "YES" ? C.turf : "#E4F1E9", color: poll.myVote === "YES" ? C.chalk : C.turf, ...font }}>{t("poll.yes")}</button>
        <button onClick={() => act(() => api.voteManagerPoll(team.id, "NO"))} disabled={busy}
          className="px-6 py-2 rounded-lg text-sm font-bold uppercase" style={{ background: poll.myVote === "NO" ? C.red : "#F6E1DF", color: poll.myVote === "NO" ? "#fff" : C.red, ...font }}>{t("poll.no")}</button>
      </div>

      <Bar value={yesPct} color={yesPct >= 51 ? C.turf : "#3A5A8C"} />
      <div className="flex items-center justify-between mt-1.5 text-xs flex-wrap gap-1" style={{ color: C.slate, ...font }}>
        <span style={mono}>{t("poll.tally", { yes, no, pct: yesPct, eligible })}</span>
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

function TransfersFilterBar({ children }) {
  return (
    <div className="px-5 py-3 flex flex-wrap items-center gap-2" style={{ borderBottom: `1px solid ${C.line}`, background: "#FAFBF9" }}>
      {children}
    </div>
  );
}

function TextFilter({ value, onChange, placeholder }) {
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg" style={{ background: C.paper, border: `1px solid ${C.line}` }}>
      <Search size={14} color={C.slate} />
      <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        className="bg-transparent outline-none text-sm w-44" style={{ color: C.ink, ...font }} />
    </div>
  );
}

function TransfersPanel({ team, onChanged, onOpenPlayer, onOpenClub }) {
  const { t } = useI18n();
  const [freeAgents, setFreeAgents] = useState([]);
  const [listings, setListings] = useState([]);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(null);
  const [pick, setPick] = useState("");
  const [price, setPrice] = useState("");

  const [faQ, setFaQ] = useState("");
  const [faLvl, setFaLvl] = useState("");
  const [faPos, setFaPos] = useState("ALL");
  const [faSort, setFaSort] = useState("level");
  const [mktQ, setMktQ] = useState("");
  const [histQ, setHistQ] = useState("");

  const load = useCallback(() => {
    Promise.all([
      api.listFreeAgents().catch(() => ({ freeAgents: [] })),
      api.listTransferListings().catch(() => ({ listings: [] })),
      api.getTransfers().catch(() => ({ transfers: [] })),
    ]).then(([a, l, h]) => { setFreeAgents(a.freeAgents); setListings(l.listings); setHistory(h.transfers); });
  }, []);
  useEffect(load, [load]);

  const run = async (key, fn) => {
    setBusy(key); setError("");
    try { await fn(); load(); onChanged?.(); }
    catch (e) { setError(e.message); }
    finally { setBusy(null); }
  };

  const myListings = listings.filter(l => l.mine && l.status === "LISTED");
  const market = listings.filter(l => !l.mine && l.status === "LISTED");

  const has = (hay, needle) => hay.toLowerCase().includes(needle.trim().toLowerCase());

  const faView = freeAgents
    .filter(p => has(`${p.firstName} ${p.lastName}`, faQ))
    .filter(p => !faLvl || p.level >= Number(faLvl))
    .filter(p => faPos === "ALL" || positionGroup(p.position) === faPos)
    .sort((a, b) => faSort === "name"
      ? a.lastName.localeCompare(b.lastName)
      : faSort === "goals" ? b.totalGoals - a.totalGoals
      : b.level - a.level);

  const mktView = market.filter(l => has(`${l.player.firstName} ${l.player.lastName} ${l.fromTeam.name}`, mktQ));
  const histView = history.filter(h => has(`${h.player.firstName} ${h.player.lastName} ${h.toTeam.name} ${h.fromTeam?.name || ""}`, histQ));

  return (
    <div className="flex flex-col gap-6">
      {error && <ErrorNote>{error}</ErrorNote>}

      <Card style={{ padding: 0 }}>
        <div className="px-5 py-4" style={{ borderBottom: `1px solid ${C.line}` }}>
          <h3 className="font-bold uppercase text-sm" style={{ color: C.ink, ...font }}>{t("trf.market")}</h3>
        </div>
        <TransfersFilterBar>
          <TextFilter value={mktQ} onChange={setMktQ} placeholder={t("trf.searchPlayerClub")} />
        </TransfersFilterBar>
        <div className="flex flex-col">
          {mktView.length === 0 && <p className="text-sm p-5" style={{ color: C.slate, ...font }}>{t("trf.noOnMarket")}</p>}
          {mktView.map(l => {
            const tooExpensive = (team.budget ?? 0) < l.price;
            return (
              <div key={l.id} className="flex items-center justify-between gap-4 px-5 py-3" style={{ borderBottom: `1px solid ${C.line}` }}>
                <div className="flex items-center gap-3 min-w-0">
                  <PositionBadge pos={l.player.position} />
                  <div className="min-w-0">
                    <button onClick={() => onOpenPlayer(l.player.id)} className="text-sm font-semibold hover:underline flex items-center gap-1.5" style={{ color: C.turf, ...font }}>
                      <FlagIcon nationality={l.player.nationality} />{l.player.firstName} {l.player.lastName}
                    </button>
                    <button onClick={() => onOpenClub?.(l.fromTeam.id)} className="mt-0.5 flex items-center gap-1.5 text-xs hover:underline" style={{ color: C.slate, ...font }}>
                      <Badge team={normalizeTeam(l.fromTeam)} size={16} />{l.fromTeam.name}
                      <span style={{ color: C.line }}>·</span> {t("comp.lvlAbbr", { n: l.player.level })}
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold" style={mono} title={fmtExact(l.price)}>
                    <ResourceIcon cell={RESOURCE_ICON.CASH} size={15} />{fmtCompact(l.price)}
                  </span>
                  {l.myPendingOfferId
                    ? <Pill tone="amber">{t("trf.offerSent")}</Pill>
                    : <button onClick={() => run(`buy:${l.id}`, () => api.buyTransferListing(l.id))} disabled={tooExpensive || busy === `buy:${l.id}`}
                        className="px-3 py-1.5 rounded-md text-xs font-bold uppercase disabled:opacity-40" style={{ background: C.turf, color: C.chalk, ...font }}>
                        {tooExpensive ? t("trf.insufficientBudget") : t("trf.buy")}
                      </button>}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Card>
        <h3 className="font-bold uppercase text-sm mb-1" style={{ color: C.ink, ...font }}>{t("trf.listTitle")}</h3>
        <p className="text-xs mb-4 inline-flex items-center gap-1.5" style={{ color: C.slate, ...font }}>{t("trf.clubBudget")} <b className="inline-flex items-center gap-1" style={mono} title={fmtExact(team.budget ?? 0)}><ResourceIcon cell={RESOURCE_ICON.CASH} size={14} />{fmtCompact(team.budget ?? 0)}</b></p>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="text-xs uppercase tracking-widest mb-1 block" style={{ color: C.slate, ...font }}>{t("trf.playerLabel")}</label>
            <select value={pick} onChange={e => setPick(e.target.value)} className="px-3 py-2 rounded-lg text-sm outline-none" style={{ border: `1px solid ${C.line}`, ...font }}>
              <option value="">{t("trf.choose")}</option>
              {team.players.map(p => <option key={p.id} value={p.id}>{p.firstName} {p.lastName} — {p.position} · {t("comp.lvlAbbr", { n: p.level })}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs uppercase tracking-widest mb-1 block" style={{ color: C.slate, ...font }}>{t("trf.marketValue")}</label>
            <input type="number" min="1" value={price} onChange={e => setPrice(e.target.value)} className="w-36 px-3 py-2 rounded-lg text-sm outline-none" style={{ border: `1px solid ${C.line}`, ...mono }} />
          </div>
          <PrimaryButton disabled={!pick || !(Number(price) >= 1) || busy === "list"}
            onClick={() => run("list", () => api.createTransferListing(pick, Math.trunc(Number(price))).then(() => { setPick(""); setPrice(""); }))}>{t("trf.list")}</PrimaryButton>
        </div>

        {myListings.length > 0 && (
          <div className="mt-5 flex flex-col gap-2">
            {myListings.map(l => (
              <div key={l.id} className="flex items-center justify-between px-3 py-2 rounded-lg" style={{ background: "#F7F8F6" }}>
                <span className="inline-flex items-center gap-2 text-sm font-semibold" style={{ color: C.ink, ...font }}>
                  <PositionBadge pos={l.player.position} size="xs" />{l.player.firstName} {l.player.lastName}
                </span>
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold" style={mono} title={fmtExact(l.price)}>
                    <ResourceIcon cell={RESOURCE_ICON.CASH} size={15} />{fmtCompact(l.price)}
                  </span>
                  <button onClick={() => run(`wd:${l.id}`, () => api.withdrawTransferListing(l.id))} disabled={busy === `wd:${l.id}`} className="text-xs font-bold uppercase" style={{ color: C.red, ...font }}>{t("trf.withdraw")}</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card style={{ padding: 0 }}>
        <div className="px-5 py-4" style={{ borderBottom: `1px solid ${C.line}` }}>
          <h3 className="font-bold uppercase text-sm" style={{ color: C.ink, ...font }}>{t("trf.historyTitle")}</h3>
        </div>
        <TransfersFilterBar>
          <TextFilter value={histQ} onChange={setHistQ} placeholder={t("trf.searchPlayerClub")} />
        </TransfersFilterBar>
        <div className="flex flex-col">
          {histView.length === 0 && <p className="text-sm p-5" style={{ color: C.slate, ...font }}>{t("trf.noTransfers")}</p>}
          {histView.map(h => (
            <div key={h.id} className="flex items-center justify-between gap-4 px-5 py-3" style={{ borderBottom: `1px solid ${C.line}` }}>
              <div className="text-sm" style={{ color: C.ink, ...font }}>
                <button onClick={() => onOpenPlayer(h.player.id)} className="font-semibold hover:underline" style={{ color: C.turf }}>{h.player.firstName} {h.player.lastName}</button>
                <span style={{ color: C.slate }}> · {h.fromTeam?.name || t("trf.freeAgent")} → {h.toTeam.name}</span>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold" style={mono} title={h.fee > 0 ? fmtExact(h.fee) : undefined}>
                  {h.fee > 0 ? <><ResourceIcon cell={RESOURCE_ICON.CASH} size={15} />{fmtCompact(h.fee)}</> : <span style={{ color: C.turf }}>{t("trf.free")}</span>}
                </span>
                <span className="text-xs" style={{ color: C.slate, ...mono }}>{fmtDateShort(h.createdAt)}</span>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card style={{ padding: 0 }}>
        <div className="px-5 py-4" style={{ borderBottom: `1px solid ${C.line}` }}>
          <h3 className="font-bold uppercase text-sm" style={{ color: C.ink, ...font }}>{t("trf.freeAgentsTitle")}</h3>
          <p className="text-[11px] mt-0.5" style={{ color: C.slate, ...font }}>{t("trf.freeAgentsNote")}</p>
        </div>
        <TransfersFilterBar>
          <TextFilter value={faQ} onChange={setFaQ} placeholder={t("trf.searchName")} />
          <input type="number" min="1" value={faLvl} onChange={e => setFaLvl(e.target.value)} placeholder={t("trf.minLevel")}
            className="w-28 px-3 py-1.5 rounded-lg text-sm outline-none" style={{ background: C.paper, border: `1px solid ${C.line}`, ...mono }} />
          <select value={faPos} onChange={e => setFaPos(e.target.value)} className="px-3 py-1.5 rounded-lg text-sm outline-none" style={{ background: C.paper, border: `1px solid ${C.line}`, ...font }}>
            <option value="ALL">{t("posgrp.ALL")}</option>
            <option value="GK">{t("posgrp.GK")}</option>
            <option value="DEF">{t("posgrp.DEF")}</option>
            <option value="MID">{t("posgrp.MID")}</option>
            <option value="FWD">{t("posgrp.FWD")}</option>
          </select>
          <select value={faSort} onChange={e => setFaSort(e.target.value)} className="px-3 py-1.5 rounded-lg text-sm outline-none" style={{ background: C.paper, border: `1px solid ${C.line}`, ...font }}>
            <option value="level">{t("trf.sortLevel")}</option>
            <option value="goals">{t("trf.sortGoals")}</option>
            <option value="name">{t("trf.sortName")}</option>
          </select>
        </TransfersFilterBar>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr style={{ borderBottom: `1px solid ${C.line}` }}>
                <th className="text-left px-4 py-3 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("trf.thPlayer")}</th>
                <th className="text-left px-3 py-3 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("trf.thPos")}</th>
                <th className="px-3 py-3" title={t("trf.thGoals")}><Target size={14} color={C.amberDeep} className="inline" /></th>
                <th className="px-3 py-3" title={t("trf.thAssists")}><Handshake size={14} color={C.amberDeep} className="inline" /></th>
                <th className="px-3 py-3" title={t("trf.thMatches")}><Swords size={14} color={C.amberDeep} className="inline" /></th>
                <th className="px-3 py-3 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("trf.thLevel")}</th>
                <th className="px-3 py-3" />
              </tr>
            </thead>
            <tbody>
              {faView.map(p => (
                <tr key={p.id} style={{ borderBottom: `1px solid ${C.line}` }} className="hover:bg-black/[0.015]">
                  <td className="px-4 py-2.5 font-semibold">
                    <button onClick={() => onOpenPlayer(p.id)} className="hover:underline flex items-center gap-1.5" style={{ color: C.turf, ...font }}>
                      <FlagIcon nationality={p.nationality} />{p.firstName} {p.lastName}
                    </button>
                  </td>
                  <td className="px-3 py-2.5"><PositionBadge pos={p.position} /></td>
                  <td className="px-3 py-2.5 text-center" style={mono}>{p.totalGoals}</td>
                  <td className="px-3 py-2.5 text-center" style={mono}>{p.totalAssists}</td>
                  <td className="px-3 py-2.5 text-center" style={mono}>{p.totalMatches}</td>
                  <td className="px-3 py-2.5"><span className="inline-flex items-center gap-1 justify-center w-full" style={mono}>{p.level}<ResourceIcon cell={RESOURCE_ICON.LEVEL} size={13} /></span></td>
                  <td className="px-3 py-2.5 text-right">
                    {p.pendingOfferId ? (
                      <button onClick={() => run(`cancel:${p.id}`, () => api.cancelTransferOffer(p.pendingOfferId))} disabled={busy === `cancel:${p.id}`}
                        className="text-xs font-bold uppercase" style={{ color: C.slate, ...font }}>{t("trf.cancel")}</button>
                    ) : (
                      <button onClick={() => run(`offer:${p.id}`, () => api.sendTransferOffer(p.id))} disabled={busy === `offer:${p.id}`}
                        className="px-3 py-1.5 rounded-md text-xs font-bold uppercase disabled:opacity-40" style={{ background: C.turf, color: C.chalk, ...font }}>{t("trf.propose")}</button>
                    )}
                  </td>
                </tr>
              ))}
              {faView.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-sm" style={{ color: C.slate, ...font }}>{t("trf.noFreeAgents")}</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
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
      <Tabs tabs={[{ id: "echipa", label: t("mt.tabTeam") }, { id: "transferuri", label: t("mt.tabTransfers") }]} active={tab} onChange={setTab} />
      {error && <ErrorNote>{error}</ErrorNote>}

      <TabSwap k={tab} className="flex flex-col gap-6">
      {tab === "transferuri" && <TransfersPanel team={team} onChanged={onChanged} onOpenPlayer={onOpenPlayer} onOpenClub={onOpenClub} />}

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

      {tab === "echipa" && <TeamColorsCard team={team} onChanged={onChanged} />}

      {tab === "echipa" && (
      <div className="grid xl:grid-cols-[1.05fr_1fr] gap-6 items-start">
        <Card style={{ padding: 0 }}>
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
                  {iconTh(Target, t("trf.thGoals"))}
                  {iconTh(Handshake, t("trf.thAssists"))}
                  {iconTh(Swords, t("trf.thMatches"))}
                  <th className="px-3 py-3 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("trf.thLevel")}</th>
                  <th className="px-3 py-3 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("mt.thActive")}</th>
                  <th className="px-3 py-3" />
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const { starters, bench } = orderSquad(team.players, team.lineup);
                  const groupHeader = (label, count) => (
                    <tr key={`h-${label}`} style={{ background: "#F7F8F6" }}>
                      <td colSpan={8} className="px-4 py-1.5 text-[11px] font-bold uppercase tracking-widest" style={{ color: C.slate, ...font }}>
                        {label} <span style={{ color: C.mist }}>· {count}</span>
                      </td>
                    </tr>
                  );
                  const row = (p) => (
                    <tr key={p.id} style={{ borderBottom: `1px solid ${C.line}` }} className="hover:bg-black/[0.015]">
                      <td className="px-4 py-2.5 font-semibold">
                        <button onClick={() => onOpenPlayer(p.id)} className="hover:underline flex items-center gap-1.5" style={{ color: C.turf, ...font }}>
                          <FlagIcon nationality={p.nationality} />{p.firstName} {p.lastName}
                        </button>
                      </td>
                      <td className="px-3 py-2.5"><PositionBadge pos={p.position} /></td>
                      <td className="px-3 py-2.5 text-center" style={mono}>{p.totalGoals}</td>
                      <td className="px-3 py-2.5 text-center" style={mono}>{p.totalAssists}</td>
                      <td className="px-3 py-2.5 text-center" style={mono}>{p.totalMatches}</td>
                      <td className="px-3 py-2.5"><span className="inline-flex items-center gap-1 justify-center w-full" style={mono}>{p.level}<ResourceIcon cell={RESOURCE_ICON.LEVEL} size={13} /></span></td>
                      <td className="px-3 py-2.5 text-center"><LoginSignal lastLoginAt={p.lastLoginAt} /></td>
                      <td className="px-3 py-2.5 text-right">
                        <button onClick={() => setToRemove(p)} title={t("mt.kick")} className="inline-flex" style={{ color: C.red }}>
                          <UserX size={16} />
                        </button>
                      </td>
                    </tr>
                  );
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
        </Card>

        <React.Suspense fallback={<Loader />}>
          <Lineup team={team} />
        </React.Suspense>
      </div>
      )}
      </TabSwap>
    </div>
  );
}

/* ---------------------------------------------------------
   ADMIN — USERS
--------------------------------------------------------- */
const USERS_PAGE = 25;

function UsersAdmin() {
  const { t } = useI18n();
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [teams, setTeams] = useState([]);
  const [query, setQuery] = useState("");
  const [minLevel, setMinLevel] = useState("");
  const [teamFilter, setTeamFilter] = useState("");
  const [posFilter, setPosFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [teamPick, setTeamPick] = useState({});
  const [grantForm, setGrantForm] = useState({});

  const filters = useMemo(() => ({
    search: query || undefined,
    minLevel: minLevel || undefined,
    teamId: teamFilter || undefined,
    position: posFilter || undefined,
    limit: USERS_PAGE,
  }), [query, minLevel, teamFilter, posFilter]);

  // First page — reloads whenever a filter changes (debounced).
  const load = useCallback(() => {
    setLoading(true);
    api.listUsers({ ...filters, offset: 0 })
      .then(({ users, total }) => { setUsers(users); setTotal(total); })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [filters]);

  useEffect(() => {
    const to = setTimeout(load, 250);
    return () => clearTimeout(to);
  }, [load]);

  const loadMore = () => {
    setLoadingMore(true);
    api.listUsers({ ...filters, offset: users.length })
      .then(({ users: more, total }) => { setUsers(prev => [...prev, ...more]); setTotal(total); })
      .catch(e => setError(e.message))
      .finally(() => setLoadingMore(false));
  };

  useEffect(() => {
    api.listTeams().then(({ teams }) => setTeams(teams)).catch(() => {});
  }, []);

  const assignTeam = async (u) => {
    setError("");
    try {
      await api.assignUserTeam(u.id, teamPick[u.id] || null);
      load();
    } catch (e) { setError(e.message); }
  };

  const toggleBan = async (u) => {
    setError("");
    try {
      const banned = u.status === "BANNED";
      await api.setUserBan(u.id, !banned);
      load();
    } catch (e) { setError(e.message); }
  };

  const setRole = async (id, role) => {
    setError("");
    try {
      await api.setUserRole(id, role);
      load();
    } catch (e) { setError(e.message); }
  };

  const grantEconomy = async (u) => {
    setError("");
    const form = grantForm[u.id] || {};
    const cash = Number(form.cash) || 0;
    const tokens = Number(form.tokens) || 0;
    if (!cash && !tokens) return;
    try {
      await api.grantEconomy(u.id, { cash: cash || undefined, tokens: tokens || undefined });
      setGrantForm(f => ({ ...f, [u.id]: { cash: "", tokens: "" } }));
      load();
    } catch (e) { setError(e.message); }
  };

  const statusTone = (s) => s === "ACTIVE" ? "green" : s === "SUSPENDED" ? "amber" : "red";

  const selectCls = "px-3 py-2 rounded-lg text-sm outline-none";
  const selectStyle = { background: C.paper, border: `1px solid ${C.line}`, ...font };

  return (
    <div className="flex flex-col gap-6">
      <SectionTitle eyebrow={t("ua.eyebrow", { n: users.length, total })} title={t("nav.users")} />
      {error && <ErrorNote>{error}</ErrorNote>}

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2 px-4 py-2 rounded-lg" style={{ background: C.paper, border: `1px solid ${C.line}` }}>
          <Search size={16} color={C.slate} />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={t("ua.searchNameEmail")}
            className="bg-transparent outline-none text-sm w-52"
            style={{ color: C.ink, ...font }}
          />
        </div>
        <input
          type="number" min="1" value={minLevel} onChange={e => setMinLevel(e.target.value)}
          placeholder={t("trf.minLevel")}
          className={`${selectCls} w-28`} style={{ ...selectStyle, ...mono }}
        />
        <select value={teamFilter} onChange={e => setTeamFilter(e.target.value)} className={selectCls} style={selectStyle}>
          <option value="">{t("ua.allTeams")}</option>
          <option value="none">{t("ua.freeAgent")}</option>
          {teams.map(tm => <option key={tm.id} value={tm.id}>{tm.name}</option>)}
        </select>
        <select value={posFilter} onChange={e => setPosFilter(e.target.value)} className={selectCls} style={selectStyle}>
          <option value="">{t("posgrp.ALL")}</option>
          <option value="GK">{t("posgrp.GK")}</option>
          <option value="DEF">{t("posgrp.DEF")}</option>
          <option value="MID">{t("posgrp.MID")}</option>
          <option value="FWD">{t("posgrp.FWD")}</option>
        </select>
        {(query || minLevel || teamFilter || posFilter) && (
          <button
            onClick={() => { setQuery(""); setMinLevel(""); setTeamFilter(""); setPosFilter(""); }}
            className="text-xs font-bold uppercase px-3 py-2" style={{ color: C.slate, ...font }}
          >
            {t("ua.reset")}
          </button>
        )}
      </div>

      <Card style={{ padding: 0 }}>
       <div className="overflow-x-auto">
        <table className="w-full text-sm" style={{ minWidth: 1340 }}>
          <thead>
            <tr style={{ borderBottom: `1px solid ${C.line}` }}>
              {[t("ua.th.user"), t("ua.th.team"), t("ua.th.assignTeam"), t("ua.th.role"), t("ua.th.level"), t("ua.th.cash"), t("ua.th.tokens"), t("ua.th.grant"), t("ua.th.lastLogin"), t("ua.th.status"), ""].map((h, hi) => (
                <th key={hi} className="text-left px-5 py-3 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {users.map(u => (
              <tr key={u.id} style={{ borderBottom: `1px solid ${C.line}` }}>
                <td className="px-5 py-3">
                  <div className="font-semibold" style={{ color: C.ink, ...font }}>{u.firstName} {u.lastName}</div>
                  <div className="text-xs" style={{ color: C.slate, ...font }}>{u.email}</div>
                </td>
                <td className="px-5 py-3" style={{ color: C.ink, ...font }}>{u.team?.name || "—"}</td>
                <td className="px-5 py-3">
                  <div className="flex items-center gap-2">
                    <select
                      value={teamPick[u.id] ?? (u.team?.id || "")}
                      onChange={e => setTeamPick(p => ({ ...p, [u.id]: e.target.value }))}
                      className="px-2.5 py-1.5 rounded-lg text-xs outline-none"
                      style={{ border: `1px solid ${C.line}`, ...font }}
                    >
                      <option value="">{t("ua.freeAgent")}</option>
                      {teams.map(tm => <option key={tm.id} value={tm.id}>{tm.name}</option>)}
                    </select>
                    <button onClick={() => assignTeam(u)} title={t("ua.assign")} style={{ color: C.turf }}><UserPlus size={15} /></button>
                  </div>
                </td>
                <td className="px-5 py-3">
                  <select
                    value={u.role}
                    onChange={e => setRole(u.id, e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-bold outline-none"
                    style={{ border: `1px solid ${C.line}`, ...font }}
                  >
                    {["PLAYER", "MANAGER", "ADMIN"].map(r => <option key={r} value={r}>{t(`role.${r}`)}</option>)}
                  </select>
                </td>
                <td className="px-5 py-3"><span className="inline-flex items-center gap-1" style={mono}>{u.level}<ResourceIcon cell={RESOURCE_ICON.LEVEL} size={13} /></span></td>
                <td className="px-5 py-3" title={fmtExact(u.cash)}><span className="inline-flex items-center gap-1.5" style={mono}><ResourceIcon cell={RESOURCE_ICON.CASH} size={14} />{fmtCompact(u.cash)}</span></td>
                <td className="px-5 py-3" title={fmtExact(u.tokens)}><span className="inline-flex items-center gap-1.5" style={mono}><ResourceIcon cell={RESOURCE_ICON.TOKENS} size={14} />{fmtCompact(u.tokens)}</span></td>
                <td className="px-5 py-3">
                  <div className="flex items-center gap-1">
                    <input
                      type="number" placeholder="cash" value={grantForm[u.id]?.cash || ""}
                      onChange={e => setGrantForm(f => ({ ...f, [u.id]: { ...f[u.id], cash: e.target.value } }))}
                      className="w-16 px-1.5 py-1 rounded text-xs outline-none" style={{ border: `1px solid ${C.line}`, ...mono }}
                    />
                    <input
                      type="number" placeholder="tok" value={grantForm[u.id]?.tokens || ""}
                      onChange={e => setGrantForm(f => ({ ...f, [u.id]: { ...f[u.id], tokens: e.target.value } }))}
                      className="w-12 px-1.5 py-1 rounded text-xs outline-none" style={{ border: `1px solid ${C.line}`, ...mono }}
                    />
                    <button onClick={() => grantEconomy(u)} title={t("ua.add")} style={{ color: C.turf }}><Plus size={15} /></button>
                  </div>
                </td>
                <td className="px-5 py-3 text-xs" style={{ color: C.slate, ...mono }}>{u.lastLoginAt ? fmtDate(u.lastLoginAt) : t("ua.never")}</td>
                <td className="px-5 py-3"><Pill tone={statusTone(u.status)}>{t(`ua.status.${u.status}`)}</Pill></td>
                <td className="px-5 py-3 text-right">
                  {u.status !== "SUSPENDED" && (
                    <button onClick={() => toggleBan(u)} className="flex items-center gap-1.5 text-xs font-bold uppercase ml-auto whitespace-nowrap" style={{ color: u.status === "BANNED" ? C.turf : C.red, ...font }}>
                      <Ban size={13} /> {u.status === "BANNED" ? t("ua.reactivate") : t("ua.ban")}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {loading && Array.from({ length: 6 }, (_, i) => (
              <tr key={`sk-${i}`} style={{ borderBottom: `1px solid ${C.line}` }} aria-hidden="true">
                {Array.from({ length: 11 }, (_, ci) => (
                  <td key={ci} className="px-5 py-3"><Skeleton h={12} /></td>
                ))}
              </tr>
            ))}
            {loading && <tr className="sr-only" role="status" aria-live="polite"><td>{t("ua.loading")}</td></tr>}
            {!loading && users.length === 0 && (
              <tr><td colSpan={11} className="px-5 py-8 text-center text-sm" style={{ color: C.slate, ...font }}>{t("ua.noUsers")}</td></tr>
            )}
          </tbody>
        </table>
       </div>
       {!loading && users.length < total && (
         <div className="px-5 py-3 flex items-center justify-center" style={{ borderTop: `1px solid ${C.line}` }}>
           <button
             onClick={loadMore}
             disabled={loadingMore}
             className="px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wide disabled:opacity-50"
             style={{ background: C.ink, color: C.chalk, ...font }}
           >
             {loadingMore ? t("ua.loading") : t("ua.loadMore", { n: total - users.length })}
           </button>
         </div>
       )}
      </Card>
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
    const iv = setInterval(load, 60000);
    return () => { alive = false; clearInterval(iv); };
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
    const iv = setInterval(load, 60000);
    return () => { alive = false; clearInterval(iv); };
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
          <div className="absolute inset-0 pointer-events-none z-[6] flex items-center justify-center">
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
        <select value={pos} onChange={e => setPos(e.target.value)} className="px-3 py-2 rounded-lg text-sm outline-none" style={{ border: `1px solid ${C.line}`, ...font }}>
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
    const iv = setInterval(load, 30000);
    return () => clearInterval(iv);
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
  const [page, setPage] = useState(() => (new URLSearchParams(window.location.search).get("shop") ? "shop" : "dashboard"));
  const [team, setTeam] = useState(null);
  const [teamLoading, setTeamLoading] = useState(false);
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
    const iv = setInterval(refreshUnread, 25000);
    return () => clearInterval(iv);
  }, [refreshUnread]);
  // Opening the chat from the navbar starts on the conversation list, not on
  // whatever peer a profile "message" button last targeted.
  useEffect(() => { if (page !== "chat") setChatPeerId(null); }, [page]);

  // Keeps the navbar's energy value in sync with the backend's +1/5min
  // regen job even if the player doesn't trigger any action themselves.
  useEffect(() => {
    const t = setInterval(refreshMe, 60000);
    return () => clearInterval(t);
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

  return (
    <Shell role={role} page={shellPage} setPage={setPage} team={team} user={user} progression={progression} onLogout={onLogout} onOpenClub={openClub} unreadDM={unreadDM}>
      <React.Suspense fallback={<Loader />}>
        {page === "dashboard" && <Dashboard team={team} user={user} progression={progression} setPage={setPage} onTeamChanged={refreshMe} onUserChanged={refreshMe} onOpenClub={openClub} onOpenMatch={openStadium} />}
        {page === "training" && <Training user={user} progression={progression} onUpdate={applyUpdate} onNavigate={setPage} />}
        {page === "shop" && <Shop user={user} onUpdate={applyUpdate} onNavigate={setPage} />}
        {page === "team" && <MyTeamView team={team} loading={teamLoading} onOpenPlayer={openPlayer} onOpenCompetitions={openCompetitions} />}
        {page === "competitions" && <Competitions isAdmin={isAdmin} team={team} initialLeagueId={compLeagueId} onOpenClub={openClub} onOpenMatch={openStadium} onOpenPlayer={openPlayer} />}
        {page === "match" && (isAdmin
          ? <MatchSimulation team={team} isAdmin={isAdmin} onOpenMatch={openStadium} onOpenClub={openClub} />
          : <PlayerMatches team={team} onOpenMatch={openStadium} onOpenClub={openClub} />)}
        {page === "events"  && <EventsPage user={user} onUserChanged={refreshMe} setPage={setPage} />}
        {page === "predictions"  && <Predictions onUserChanged={refreshMe} onOpenMatch={openStadium} onOpenClub={openClub} />}
        {page === "stadium" && stadiumMatchId && (
          <Stadium matchId={stadiumMatchId} user={user} isAdmin={isAdmin} onBack={() => setPage(stadiumReturn || "match")} onUserChanged={refreshMe} onOpenClub={openClub} />
        )}
        {page === "club" && clubTeamId && <ClubPage teamId={clubTeamId} onBack={() => setPage(returnPage)} onOpenPlayer={openPlayer} onOpenCompetitions={openCompetitions} />}
        {page === "playerProfile" && playerProfileId && <PlayerProfilePage userId={playerProfileId} me={user} onBack={() => setPage(returnPage)} onOpenClub={openClub} onMessage={openChat} />}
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
        {page === "users" && role === "admin" && <UsersAdmin />}
        {page === "forms" && role === "admin" && <FormsAdmin />}
        {page === "admin" && role === "admin" && <AdminPanel />}
        {page === "profile" && <Profile user={user} team={team} onUpdate={refreshMe} onLogout={onLogout} onOpenProfile={() => openPlayer(user.id)} />}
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

  const handleAuthed = ({ user, devCode }) => {
    setUser(user);
    setAuthDevCode(devCode || null);
    clearPendingRef();
    api.me().then(({ progression }) => setProgression(progression)).catch(() => {});
  };

  const handleLogout = () => {
    setToken(null);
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
