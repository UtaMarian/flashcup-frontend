import React, { useState, useEffect, useMemo, useCallback } from "react";
import { Routes, Route, Navigate, useLocation, useNavigate, useParams } from "react-router";
import { setVisibleInterval } from "../lib/poll";
import { api } from "../lib/api";
import { refreshPushSubscription } from "../lib/push";
import { normalizeTeam, Loader } from "../ui.jsx";
import { Stadium, PlayerMatches, ClubPage, PlayerProfilePage, SocialPage, ContactPage, LegalPage, ChangelogPage, Predictions, AdminApp, Training, Shop, Competitions } from "./lazyPages.js";
import { Shell } from "./Shell.jsx";
import { PATHS, pathFor, pageKeyFromPath, useGoPage, useBack } from "./routes.js";
import { OnboardingTutorial, ManagerElectedModal, PAGE_TIP_STICKER, PageTip } from "../features/onboarding/Onboarding.jsx";
import { Dashboard } from "../features/dashboard/Dashboard.jsx";
import { MyTeamView } from "../features/team/MyTeamView.jsx";
import { Profile } from "../features/profile/Profile.jsx";
import { ManageTeam } from "../features/manager/ManageTeam.jsx";
import { EventsPage } from "../features/events/EventsPage.jsx";

/* ---------------------------------------------------------
   SIGNED-IN APP — shared data (team, unread DMs, onboarding notices) plus
   the route table. Detail screens (stadium, club, player) remember in
   their history state which menu entry they were opened from, so the
   sidebar keeps that entry highlighted — also after a refresh.
--------------------------------------------------------- */

// Detail pages and the menu entry to highlight when opened from nowhere.
const DETAIL_HIGHLIGHT = { stadium: "match", club: "dashboard", playerProfile: "dashboard" };

function StadiumRoute({ user, isAdmin, onUserChanged, onUserPatch, onOpenClub }) {
  const { matchId } = useParams();
  const back = useBack("match");
  return <Stadium key={matchId} matchId={matchId} user={user} isAdmin={isAdmin} onBack={back} onUserChanged={onUserChanged} onUserPatch={onUserPatch} onOpenClub={onOpenClub} />;
}

function ClubRoute({ myTeamId, onOpenPlayer, onOpenCompetitions }) {
  const { teamId } = useParams();
  const back = useBack("dashboard");
  return <ClubPage key={teamId} teamId={teamId} myTeamId={myTeamId} onBack={back} onOpenPlayer={onOpenPlayer} onOpenCompetitions={onOpenCompetitions} />;
}

function PlayerRoute({ me, onOpenClub, onMessage, onUserChanged }) {
  const { userId } = useParams();
  const back = useBack("dashboard");
  return <PlayerProfilePage key={userId} userId={userId} me={me} onBack={back} onOpenClub={onOpenClub} onMessage={onMessage} onUserChanged={onUserChanged} />;
}

function CompetitionsRoute(props) {
  const { leagueId } = useParams();
  return <Competitions {...props} initialLeagueId={leagueId || null} />;
}

function SocialRoute({ entry, ...props }) {
  const { userId } = useParams();
  const location = useLocation();
  // `at` makes the same peer re-open the conversation when picked again.
  const peerId = useMemo(() => (userId ? { id: userId, at: location.key } : null), [userId, location.key]);
  return <SocialPage {...props} entry={entry} peerId={peerId} />;
}

export function Main({ user, setUser, progression, setProgression, onLogout }) {
  const location = useLocation();
  const navigate = useNavigate();
  const goPage = useGoPage();

  const routeKey = pageKeyFromPath(location.pathname) || "dashboard";
  // The menu entry to highlight: detail screens keep the one they came from.
  const navKey = DETAIL_HIGHLIGHT[routeKey]
    ? (location.state?.from && !DETAIL_HIGHLIGHT[location.state.from] ? location.state.from : DETAIL_HIGHLIGHT[routeKey])
    : routeKey;

  // Re-register an existing push subscription for this account (no prompt).
  useEffect(() => { refreshPushSubscription(); }, [user.id]);

  // A click on a push notification while the app is open: the service worker
  // asks the page to route in place instead of opening a second tab.
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (e) => {
      if (e.data?.type === "fl:navigate" && typeof e.data.url === "string" && e.data.url.startsWith("/")) navigate(e.data.url);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [navigate]);

  const [team, setTeam] = useState(null);
  // Start "loading" when the user has a club, so the first render doesn't
  // treat them as a free agent before the team request has even started.
  const [teamLoading, setTeamLoading] = useState(() => !!user.teamId);
  const [unreadDM, setUnreadDM] = useState({ count: 0, friendRequests: 0 });
  const [uncollected, setUncollected] = useState({ count: 0, cash: 0, tokens: 0 });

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
  const patchUser = (patch) => setUser(u => (u ? { ...u, ...patch(u) } : u));

  // Detail screens carry the menu entry they were opened from (history state).
  const from = DETAIL_HIGHLIGHT[routeKey] ? location.state?.from || null : navKey;
  const openStadium = (matchId) => navigate(pathFor("stadium", { matchId }), { state: { from } });
  const openClub = (teamId) => navigate(pathFor("club", { teamId }), { state: { from } });
  const openPlayer = (userId) => navigate(pathFor("playerProfile", { userId }), { state: { from } });
  const openChat = (userId) => navigate(userId ? pathFor("chatPeer", { userId }) : pathFor("chat"));
  const openCompetitions = (leagueId) => navigate(leagueId ? pathFor("competitionsLeague", { leagueId }) : pathFor("competitions"));

  // Navbar unread badge (direct messages + pending friend requests).
  const refreshUnread = useCallback(() => {
    api.chatUnreadCount().then(setUnreadDM).catch(() => {});
  }, []);
  useEffect(() => {
    refreshUnread();
    const stopPoll = setVisibleInterval(refreshUnread, 25000);
    return stopPoll;
  }, [refreshUnread]);

  // Sidebar badge on Predicții: winnings still waiting to be collected.
  // Polled, and re-read whenever cash/tokens change (a collect changes them).
  const refreshUncollected = useCallback(() => {
    api.predictionsUncollected().then(setUncollected).catch(() => {});
  }, []);
  useEffect(() => setVisibleInterval(refreshUncollected, 60000), [refreshUncollected]);
  useEffect(() => { refreshUncollected(); }, [refreshUncollected, user.cash, user.tokens]);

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
  const tipPage = PAGE_TIP_STICKER[routeKey] ? routeKey : null;
  const showPageTip = role !== "admin" && !showTutorial && !showMgrNotice
    && tipPage && !seenPageTips.has(tipPage) && !pageTipsDismissed.has(tipPage);
  const dismissPageTip = () => {
    const p = tipPage;
    setPageTipsDismissed(s => new Set(s).add(p));
    api.markPageTipSeen(p).then(refreshMe).catch(() => {});
  };

  // The admin panel replaces the game shell with its own full-screen layout.
  if (routeKey === "admin") {
    if (!isAdmin) return <Navigate to="/" replace />;
    return (
      <React.Suspense fallback={<Loader />}>
        <AdminApp user={user} onExit={() => goPage("dashboard")} onLogout={onLogout} />
      </React.Suspense>
    );
  }

  return (
    <Shell role={role} page={navKey} routeKey={location.pathname} setPage={goPage} team={team} user={user} progression={progression} onLogout={onLogout} onOpenClub={openClub} unreadDM={unreadDM} uncollected={uncollected}>
      <React.Suspense fallback={<Loader />}>
        <Routes>
          <Route path={PATHS.dashboard} element={<Dashboard team={team} teamLoading={teamLoading} user={user} progression={progression} setPage={goPage} onTeamChanged={refreshMe} onUserChanged={refreshMe} onOpenClub={openClub} onOpenMatch={openStadium} onOpenPlayer={openPlayer} />} />
          <Route path={PATHS.training} element={<Training user={user} progression={progression} onUpdate={applyUpdate} onNavigate={goPage} />} />
          <Route path={PATHS.shop} element={<Shop user={user} onUpdate={applyUpdate} onNavigate={goPage} />} />
          <Route path={PATHS.team} element={<MyTeamView team={team} loading={teamLoading} onOpenPlayer={openPlayer} onOpenCompetitions={openCompetitions} />} />
          <Route path={PATHS.competitions} element={<CompetitionsRoute isAdmin={isAdmin} team={team} onOpenClub={openClub} onOpenMatch={openStadium} onOpenPlayer={openPlayer} />} />
          <Route path={PATHS.competitionsLeague} element={<CompetitionsRoute isAdmin={isAdmin} team={team} onOpenClub={openClub} onOpenMatch={openStadium} onOpenPlayer={openPlayer} />} />
          <Route path={PATHS.match} element={<PlayerMatches team={team} onOpenMatch={openStadium} onOpenClub={openClub} />} />
          <Route path={PATHS.stadium} element={<StadiumRoute user={user} isAdmin={isAdmin} onUserChanged={refreshMe} onUserPatch={patchUser} onOpenClub={openClub} />} />
          <Route path={PATHS.events} element={<EventsPage user={user} onUserChanged={refreshMe} setPage={goPage} />} />
          <Route path={PATHS.predictions} element={<Predictions onUserChanged={refreshMe} onOpenMatch={openStadium} onOpenClub={openClub} />} />
          <Route path={PATHS.club} element={<ClubRoute myTeamId={user.teamId} onOpenPlayer={openPlayer} onOpenCompetitions={openCompetitions} />} />
          <Route path={PATHS.playerProfile} element={<PlayerRoute me={user} onOpenClub={openClub} onMessage={openChat} onUserChanged={refreshMe} />} />
          <Route path={PATHS.chat} element={<SocialRoute entry="chat" me={user} onOpenPlayer={openPlayer} onOpenClub={openClub} onActivity={refreshUnread} />} />
          <Route path={PATHS.chatPeer} element={<SocialRoute entry="chat" me={user} onOpenPlayer={openPlayer} onOpenClub={openClub} onActivity={refreshUnread} />} />
          <Route path={PATHS.friends} element={<SocialRoute entry="friends" me={user} onOpenPlayer={openPlayer} onOpenClub={openClub} onActivity={refreshUnread} />} />
          <Route path={PATHS.manage} element={role === "manager" ? <ManageTeam team={team} onChanged={loadTeam} onOpenPlayer={openPlayer} onOpenClub={openClub} /> : <Navigate to="/" replace />} />
          <Route path={PATHS.profile} element={<Profile user={user} team={team} teamLoading={teamLoading} onUpdate={refreshMe} onLogout={onLogout} onOpenProfile={() => openPlayer(user.id)} />} />
          <Route path={PATHS.contact} element={<ContactPage user={user} onDone={() => goPage("dashboard")} />} />
          <Route path={PATHS.privacy} element={<LegalPage kind="privacy" />} />
          <Route path={PATHS.terms} element={<LegalPage kind="terms" />} />
          <Route path={PATHS.updates} element={<ChangelogPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </React.Suspense>

      {showTutorial && <OnboardingTutorial onDone={finishTutorial} />}
      {showMgrNotice && (
        <ManagerElectedModal
          teamName={team?.name}
          onDismiss={dismissMgrNotice}
          onGoManage={() => { dismissMgrNotice(); goPage("manage"); }}
        />
      )}
      {showPageTip && <PageTip key={tipPage} page={tipPage} onDismiss={dismissPageTip} />}
    </Shell>
  );
}
