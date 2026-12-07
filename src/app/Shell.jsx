import { useState, useEffect, useRef } from "react";
import { Dumbbell, Users, Trophy, User, LogOut, Menu, ShoppingCart, ChevronRight, Mail, Play, X, Crown, TrendingUp, ShieldCheck, MessageCircle, UserPlus, Target, Sparkles, Globe, Gift, Award } from "lucide-react";
import { api } from "../lib/api";
import backgroundApp from "../img_background/background_app.webp";
import logoImg from "../img_background/logo.webp";
import { C, font, mono, PositionBadge, RoleBadge, initials, Badge, EnergyPill, fmtCompact, fmtExact, FlagIcon, FlagPill, RESOURCE_ICON, ResourceIcon, useCountdown, dailyGiftFor, LevelBadge } from "../ui.jsx";
import { useI18n, LANGS } from "../i18n.jsx";
import { useCountUp, DUR } from "../lib/motion";
import { EventsBanner } from "../features/events/EventBanners.jsx";
import { NotificationBell } from "../features/notifications/NotificationBell.jsx";
import { pathFor } from "./routes.js";
import homeBg from "../img_background/homepage_background.webp";

// Home page backdrop: a seamless vertical tile (the art, then its left-right
// mirror, crossfaded at both joins) under a light wash so cards stay in front.
const HOME_BG = {
  backgroundImage: `linear-gradient(rgba(246,247,243,0.35), rgba(246,247,243,0.35)), url(${homeBg})`,
  backgroundSize: "max(100%, 1100px) auto", // phones get a larger crop, not a tiny pattern
  backgroundRepeat: "repeat-y",
  backgroundPosition: "top center",
};

// Pages that get their own tab in the phone bottom bar; the rest sit behind "More".
const MOBILE_TABS = ["dashboard", "training", "match", "predictions"];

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
      className={`relative flex items-center gap-1.5 px-2 md:px-3 ${badge ? "py-1" : "py-2"} transition-colors`}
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

/** Sidebar counter: gradient pill that pops in on every change. `pulse`
 *  adds a soft halo + sheen for things worth acting on (money to collect). */
function NavBadge({ count, icon, title, pulse = false }) {
  if (!count) return null;
  return (
    <span className="relative ml-auto inline-flex shrink-0" title={title} aria-label={title}>
      {pulse && <span className="fl-badge-ring absolute inset-0 rounded-full" style={{ background: "rgba(242,169,59,0.55)" }} />}
      <span
        key={count}
        className={`fl-badge relative overflow-hidden inline-flex items-center gap-1 h-5 min-w-[20px] px-1.5 rounded-full text-[10.5px] font-extrabold tabular-nums ${pulse ? "fl-badge-shine" : ""}`}
        style={{
          background: "linear-gradient(135deg, #FFD98A 0%, #F2A93B 52%, #D98F1F 100%)",
          color: C.ink,
          boxShadow: "inset 0 1px 0 rgba(255,255,255,0.55), inset 0 -1px 0 rgba(0,0,0,0.12), 0 2px 8px rgba(242,169,59,0.45)",
          ...mono,
        }}
      >
        {icon}
        <span className="relative leading-none">{count > 9 ? "9+" : count}</span>
      </span>
    </span>
  );
}

// `page` is the menu entry to highlight; `routeKey` (the URL path) changes on
// every navigation — also between two clubs — and drives scroll/animation.
export function Shell({ role, page, routeKey = page, setPage, children, team, user, progression, onLogout, onOpenClub, unreadDM }) {
  const { t, lang, setLang } = useI18n();
  const [navOpen, setNavOpen] = useState(false);
  const [hasSeasonPass, setHasSeasonPass] = useState(false);
  useEffect(() => {
    api.getSeasonPass().then(d => setHasSeasonPass(!!d?.pass)).catch(() => setHasSeasonPass(false));
  }, [user.id]);
  const [userMenu, setUserMenu] = useState(false);
  useEffect(() => { setUserMenu(false); }, [routeKey]);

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
      { id: "seasonPass", label: t("nav.seasonPass"), icon: Award },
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
      { id: "seasonPass", label: t("nav.seasonPass"), icon: Award },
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
      { id: "seasonPass", label: t("nav.seasonPass"), icon: Award },
      { id: "profile", label: t("nav.profile"), icon: User },
      { id: "friends", label: t("nav.friends"), icon: UserPlus },
      { id: "admin", label: t("nav.admin"), icon: Crown },
    ],
  };
  // The Season Pass tab exists only once a pass has been launched (it starts
  // with a new season): before that, players see nothing of it.
  const items = (navByRole[role] || navByRole.player).filter(i => i.id !== "seasonPass" || hasSeasonPass);
  const PAGE_LABELS = {
    shop: t("page.shop"), stadium: t("page.stadium"), club: t("page.club"), playerProfile: t("page.playerProfile"),
    contact: t("page.contact"), privacy: t("page.privacy"), terms: t("page.terms"), updates: t("page.updates"),
    chat: t("page.chat"),
  };
  const pageLabel = items.find(i => i.id === page)?.label || PAGE_LABELS[page] || "";

  // Close the mobile drawer on navigation, and lock body scroll while it's open.
  useEffect(() => { setNavOpen(false); }, [routeKey]);
  // Land at the top of the new page instead of wherever the previous one left
  // the scroll position (e.g. jumping from a long Competitions table).
  useEffect(() => { window.scrollTo(0, 0); }, [routeKey]);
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

  const badgeFor = (id) => {
    if (id === "friends") return <NavBadge count={friendReq} title={t("shell.friendRequestsBadge", { n: friendReq })} />;
    return null;
  };
  const hasBadge = (id) => (id === "friends" && friendReq > 0);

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
            <a
              key={it.id}
              href={pathFor(it.id)}
              aria-current={active ? "page" : undefined}
              onClick={(e) => {
                // Keep ctrl/cmd/middle-click "open in new tab"; route in place otherwise.
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                setPage(it.id);
              }}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-colors"
              style={{ background: active ? "rgba(242,169,59,0.14)" : "transparent", color: active ? C.amber : C.mist, ...font }}
            >
              <Icon size={17} />
              {it.label}
              {badgeFor(it.id)}
              {active && <ChevronRight size={14} className={hasBadge(it.id) ? "" : "ml-auto"} />}
            </a>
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

      <div className="flex-1 min-w-0 flex flex-col" style={page === "dashboard" ? HOME_BG : undefined}>
        {/* Phones: two rows — logo + action buttons on top, then the wallet
            strip across the full width so every resource stays readable.
            Desktop: a single row, as before. Page navigation on phones lives
            in the bottom tab bar. */}
        <header
          className="sticky top-0 z-30 flex flex-wrap md:flex-nowrap items-center gap-x-3 gap-y-2 px-3 md:px-8 pt-2.5 pb-2 md:py-3"
          style={{
            background: "linear-gradient(90deg, #0B1420 0%, #10241A 52%, #0B1420 100%)",
            borderBottom: "1px solid rgba(255,255,255,0.07)",
          }}
        >
          <div className="flex items-center gap-3 shrink-0 min-w-0">
            <button
              onClick={() => team && onOpenClub(team.id)}
              disabled={!team}
              className="md:hidden flex items-center gap-2 min-w-0 disabled:cursor-default"
              aria-label={team ? team.name : "Flash Cup"}
            >
              {team ? <Badge team={team} size={30} /> : <img src={logoImg} alt="" className="w-7 h-7 rounded-md object-contain" />}
              <span className="flex flex-col items-start min-w-0 leading-tight">
                <span className="text-sm font-bold truncate max-w-[34vw]" style={{ color: C.chalk, ...font }}>{pageLabel || "Flash Cup"}</span>
                {team && <span className="text-[10.5px] truncate max-w-[34vw]" style={{ color: C.mist, ...font }}>{team.name}</span>}
              </span>
            </button>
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
          <div className="order-last md:order-none basis-full md:basis-auto flex items-center min-w-0 overflow-x-auto md:overflow-visible scrollbar-none [&::-webkit-scrollbar]:hidden">
            <div
              className="fl-wallet flex items-center justify-between md:justify-start w-full md:w-auto rounded-xl overflow-hidden shrink-0"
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
                className="relative flex items-center gap-1 px-2 md:px-3 py-2 transition-colors"
                style={{ background: giftReady ? "rgba(242,169,59,0.16)" : "transparent" }}
                title={giftReady ? t("shell.dailyGiftReady") : t("shop.dailyGiftNext", { time: giftCd.label })}
              >
                <Gift size={giftReady ? 17 : 14} color={C.amber} />
                {giftReady ? (
                  <>
                    {/* Phones show just the lit gift; the amounts need room. */}
                    <span className="hidden sm:contents">
                      <span className="text-sm font-bold tabular-nums" style={{ color: C.chalk, ...mono }}>+{fmtCompact(dailyGiftFor(user, lvl, economy).cash)}</span>
                      <ResourceIcon cell={RESOURCE_ICON.CASH} size={13} />
                      <span className="text-sm font-bold tabular-nums" style={{ color: C.chalk, ...mono }}>+{dailyGiftFor(user, lvl, economy).tokens}</span>
                      <ResourceIcon cell={RESOURCE_ICON.TOKENS} size={13} />
                    </span>
                    <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full" style={{ background: C.amber, boxShadow: "0 0 0 3px rgba(242,169,59,0.30)" }} />
                  </>
                ) : (
                  <span className="hidden sm:inline text-xs font-bold tabular-nums" style={{ color: C.mist, ...mono }}>{giftCd.label}</span>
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

            <NotificationBell />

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

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 md:px-10 lg:px-12 pt-5 pb-28 md:py-8" style={{ overflowX: "clip" }}>
          <EventsBanner page={page} />
          <div key={routeKey} className="fl-anim-page">{children}</div>
        </main>

        {/* Phones: bottom tab bar — the four most used pages in thumb reach,
            plus "More", which opens the full menu drawer. */}
        <nav
          className="md:hidden fixed inset-x-0 bottom-0 z-40"
          style={{
            background: "linear-gradient(180deg, rgba(16,36,26,0.97), rgba(11,20,32,0.99))",
            borderTop: "1px solid rgba(255,255,255,0.09)",
            boxShadow: "0 -8px 24px rgba(0,0,0,0.28)",
            paddingBottom: "env(safe-area-inset-bottom)",
            backdropFilter: "blur(8px)",
          }}
        >
          <div className="grid grid-cols-5">
            {[...MOBILE_TABS.map(id => items.find(i => i.id === id)).filter(Boolean), { id: "__more", label: t("nav.more"), icon: Menu }].map(it => {
              const Icon = it.icon;
              const isMore = it.id === "__more";
              const active = isMore ? (navOpen || (!MOBILE_TABS.includes(page) && items.some(i => i.id === page))) : page === it.id;
              const content = (
                <>
                  <span
                    className="relative flex items-center justify-center w-12 h-7 rounded-full transition-colors"
                    style={{ background: active ? "rgba(242,169,59,0.18)" : "transparent" }}
                  >
                    <Icon size={20} strokeWidth={active ? 2.4 : 2} />
                    {isMore && friendReq > 0 && (
                      <span className="absolute top-0 right-2.5 w-2.5 h-2.5 rounded-full" style={{ background: C.amber, boxShadow: "0 0 0 2px #0B1420" }} />
                    )}
                  </span>
                  <span className="text-[10.5px] font-semibold leading-none truncate max-w-full px-0.5">{it.label}</span>
                </>
              );
              const cls = "flex flex-col items-center justify-center gap-1 pt-2 pb-2 min-h-[58px] transition-colors";
              const style = { color: active ? C.amber : C.mist, ...font };
              return isMore ? (
                <button key={it.id} onClick={() => setNavOpen(true)} aria-label={it.label} aria-expanded={navOpen} className={cls} style={style}>{content}</button>
              ) : (
                <a
                  key={it.id}
                  href={pathFor(it.id)}
                  aria-current={active ? "page" : undefined}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    setPage(it.id);
                  }}
                  className={cls}
                  style={style}
                >
                  {content}
                </a>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
