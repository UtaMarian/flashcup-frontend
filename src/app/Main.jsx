import React, { useState, useEffect, useMemo, useCallback } from "react";
import { setVisibleInterval } from "../lib/poll";
import { api } from "../lib/api";
import { refreshPushSubscription } from "../lib/push";
import { normalizeTeam, Loader } from "../ui.jsx";
import { Stadium, PlayerMatches, ClubPage, PlayerProfilePage, SocialPage, ContactPage, LegalPage, ChangelogPage, Predictions, AdminApp, isAdminHash, Training, Shop, Competitions } from "./lazyPages.js";
import { Shell } from "./Shell.jsx";
import { OnboardingTutorial, ManagerElectedModal, PAGE_TIP_STICKER, PageTip } from "../features/onboarding/Onboarding.jsx";
import { Dashboard } from "../features/dashboard/Dashboard.jsx";
import { MyTeamView } from "../features/team/MyTeamView.jsx";
import { Profile } from "../features/profile/Profile.jsx";
import { ManageTeam } from "../features/manager/ManageTeam.jsx";
import { EventsPage } from "../features/events/EventsPage.jsx";

/* ---------------------------------------------------------
   ROOT APP
--------------------------------------------------------- */
export function Main({ user, setUser, progression, setProgression, onLogout }) {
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
