const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:4001/api";

/** Absolute URL of an API path (for fetch-based streams). */
export function apiUrl(path) {
  return `${API_BASE}${path}`;
}

let token = localStorage.getItem("fl_token") || null;

export function getToken() {
  return token;
}

export function setToken(next) {
  token = next;
  if (next) localStorage.setItem("fl_token", next);
  else localStorage.removeItem("fl_token");
}

class ApiError extends Error {
  constructor(message, status, body = null) {
    super(message);
    this.status = status;
    this.body = body; // parsed error payload (e.g. { error, suggestions })
  }
}

async function request(path, { method = "GET", body, auth = true } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (auth && token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    // fetch only rejects when the request never got a response (offline,
    // DNS, connection reset) — surface a readable, retryable error.
    throw new ApiError("Conexiune eșuată — verifică internetul și încearcă din nou.", 0);
  }

  const isJson = res.headers.get("content-type")?.includes("application/json");
  const data = isJson ? await res.json() : null;

  if (!res.ok) {
    throw new ApiError(data?.error || `Eroare ${res.status}`, res.status, data);
  }
  return data;
}

/** Random idempotency key for a POST that may be retried (matches the backend's [A-Za-z0-9_-]{8,64}). */
export function newRequestId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Retries `fn` on transient failures only — no response at all (status 0) or
 * a gateway error while the API restarts (502/503/504). Only use it for
 * idempotent calls (GETs, or POSTs carrying an idempotency key).
 */
export async function withNetworkRetry(fn, { retries = 2, delays = [1000, 3000] } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      const transient = e.status === 0 || e.status === 502 || e.status === 503 || e.status === 504;
      if (!transient || attempt >= retries) throw e;
      await new Promise(r => setTimeout(r, delays[Math.min(attempt, delays.length - 1)]));
    }
  }
}

export const api = {
  // auth
  login: (email, password) => request("/auth/login", { method: "POST", body: { email, password }, auth: false }),
  register: (payload) => request("/auth/register", { method: "POST", body: payload, auth: false }),
  googleAuth: (credential, ref) => request("/auth/google", { method: "POST", body: { credential, ref }, auth: false }),
  facebookAuth: (accessToken, ref) => request("/auth/facebook", { method: "POST", body: { accessToken, ref }, auth: false }),
  completeProfile: (payload) => request("/auth/complete-profile", { method: "POST", body: payload }),
  verifyEmail: (code) => request("/auth/verify-email", { method: "POST", body: { code } }),
  resendVerification: () => request("/auth/resend-verification", { method: "POST" }),
  forgotPassword: (email) => request("/auth/forgot-password", { method: "POST", body: { email }, auth: false }),
  resetPassword: (payload) => request("/auth/reset-password", { method: "POST", body: payload, auth: false }),
  me: () => request("/auth/me"),

  // web push
  pushPublicKey: () => request("/push/public-key", { auth: false }),
  savePushSubscription: (subscription) => request("/push/subscriptions", { method: "POST", body: { subscription } }),
  deletePushSubscription: (endpoint) => request("/push/subscriptions", { method: "DELETE", body: { endpoint } }),
  testPush: () => request("/push/test", { method: "POST" }),

  // in-app notification inbox (navbar bell)
  notifications: ({ limit = 30, before } = {}) =>
    request(`/notifications?limit=${limit}${before ? `&before=${encodeURIComponent(before)}` : ""}`),
  notificationsUnreadCount: () => request("/notifications/unread-count"),
  markNotificationRead: (id) => request(`/notifications/${encodeURIComponent(id)}/read`, { method: "POST" }),
  markAllNotificationsRead: () => request("/notifications/read-all", { method: "POST" }),

  // players (self)
  playerMe: () => request("/players/me"),
  economy: () => request("/players/economy"),
  updateProfile: (payload) => request("/players/me", { method: "PATCH", body: payload }),
  changePassword: (payload) => request("/players/me/password", { method: "PATCH", body: payload }),
  train: (attribute, quality) => request("/players/me/train", { method: "POST", body: { attribute, quality } }),
  chooseTrait: (tier, trait) => request("/players/me/trait", { method: "POST", body: { tier, trait } }),
  getMissions: () => request("/missions/me"),
  claimMission: (key) => request(`/missions/${key}/claim`, { method: "POST" }),
  getShop: () => request("/players/me/shop"),
  createShopCheckout: (kind, packId) => request("/players/me/shop/checkout", { method: "POST", body: { kind, packId } }),
  getShopOrderStatus: (sessionId) => request(`/players/me/shop/orders/${sessionId}`),
  buyTokenEnergy: (packId) => request("/players/me/shop/token-energy", { method: "POST", body: { packId } }),
  claimDailyGift: () => request("/players/me/shop/daily-gift", { method: "POST" }),
  resign: () => request("/players/me/resign", { method: "POST" }),
  joinTeam: (teamId) => request("/players/me/join", { method: "POST", body: { teamId } }),
  markTutorialSeen: () => request("/players/me/tutorial-seen", { method: "POST" }),
  dismissManagerNotice: () => request("/players/me/manager-notice/dismiss", { method: "POST" }),
  markPageTipSeen: (page) => request("/players/me/page-tip-seen", { method: "POST", body: { page } }),
  getPlayerProfile: (id) => request(`/players/${id}/profile`, { auth: false }),

  // teams
  listTeams: () => request("/teams", { auth: false }),
  getTeam: (id) => request(`/teams/${id}`, { auth: false }),
  createTeam: (payload) => request("/teams", { method: "POST", body: payload }),
  updateTeam: (id, payload) => request(`/teams/${id}`, { method: "PATCH", body: payload }),
  deleteTeam: (id) => request(`/teams/${id}`, { method: "DELETE" }),
  assignTeamLeague: (id, leagueId) => request(`/teams/${id}/league`, { method: "PATCH", body: { leagueId } }),
  listTeamPosts: (teamId) => request(`/teams/${teamId}/posts`),
  createTeamPost: (teamId, text) => request(`/teams/${teamId}/posts`, { method: "POST", body: { text } }),
  getTeamFeed: (teamId, days = 10) => request(`/teams/${teamId}/feed?days=${days}`),
  deletePost: (postId) => request(`/posts/${postId}`, { method: "DELETE" }),
  reactToPost: (postId, value) => request(`/posts/${postId}/reaction`, { method: "PUT", body: { value } }),
  addComment: (postId, text) => request(`/posts/${postId}/comments`, { method: "POST", body: { text } }),
  deleteComment: (postId, commentId) => request(`/posts/${postId}/comments/${commentId}`, { method: "DELETE" }),
  getTeamProfile: (id) => request(`/teams/${id}/profile`, { auth: false }),
  getTeamAuthority: (id) => request(`/teams/${id}/authority`, { auth: false }),
  getTeamMatches: (id, status) => request(`/teams/${id}/matches${status ? `?status=${status}` : ""}`, { auth: false }),

  // announcements (game-wide admin posts)
  listAnnouncements: () => request("/announcements"),
  listAnnouncementsAdmin: () => request("/announcements/all"),
  createAnnouncement: (payload) => request("/announcements", { method: "POST", body: payload }),
  updateAnnouncement: (id, patch) => request(`/announcements/${id}`, { method: "PATCH", body: patch }),
  deleteAnnouncement: (id) => request(`/announcements/${id}`, { method: "DELETE" }),

  // general polls (admin-made, on every player's feed; one vote each)
  listPolls: () => request("/polls"),
  votePoll: (id, optionId) => request(`/polls/${id}/vote`, { method: "POST", body: { optionId } }),
  listPollsAdmin: () => request("/polls/all"),
  createPoll: (payload) => request("/polls", { method: "POST", body: payload }),
  updatePoll: (id, patch) => request(`/polls/${id}`, { method: "PATCH", body: patch }),
  deletePoll: (id) => request(`/polls/${id}`, { method: "DELETE" }),

  // leagues
  listLeagues: (slim = false) => request(`/leagues${slim ? "?slim=1" : ""}`, { auth: false }),
  createLeague: (payload) => request("/leagues", { method: "POST", body: payload }),
  updateLeagueSettings: (id, payload) => request(`/leagues/${id}/settings`, { method: "PATCH", body: payload }),
  setLeagueFlag: (id, flag) => request(`/leagues/${id}/flag`, { method: "PATCH", body: { flag } }),
  startLeague: (id) => request(`/leagues/${id}/start`, { method: "POST" }),
  simulateLeague: (id) => request(`/leagues/${id}/simulate`, { method: "POST" }),
  deleteLeague: (id) => request(`/leagues/${id}`, { method: "DELETE" }),
  getStandings: (id) => request(`/leagues/${id}/standings`, { auth: false }),
  getLeagueMatches: (id, status) => request(`/leagues/${id}/matches${status ? `?status=${status}` : ""}`, { auth: false }),
  getLeagueInfluenceBoard: (id) => request(`/leagues/${id}/influence-board`, { auth: false }),
  getLeagueTopScorers: (id) => request(`/leagues/${id}/top-scorers`, { auth: false }),

  // seasons (global)
  getCurrentSeason: () => request("/seasons/current", { auth: false }),
  getSeasonReadiness: () => request("/seasons/current/readiness"),
  closeGlobalSeason: () => request("/seasons/current/close", { method: "POST" }),
  listSeasons: () => request("/seasons", { auth: false }),

  // league pyramid (admin) — writes only in the off-season
  getPyramid: () => request("/pyramid"),
  createDivision: (payload) => request("/pyramid/divisions", { method: "POST", body: payload }),
  updateDivision: (id, patch) => request(`/pyramid/divisions/${id}`, { method: "PATCH", body: patch }),
  deleteDivision: (id) => request(`/pyramid/divisions/${id}`, { method: "DELETE" }),
  createDivisionTeams: (id, teams) => request(`/pyramid/divisions/${id}/teams`, { method: "POST", body: { teams } }),
  moveTeamDivision: (teamId, divisionId) => request(`/pyramid/teams/${teamId}`, { method: "PATCH", body: { divisionId } }),
  startNewSeason: () => request("/pyramid/start-season", { method: "POST" }),
  getSeasonArchive: (number) => request(`/seasons/${number}/archive`, { auth: false }),

  // records (all-time leaderboards)
  getRecords: () => request("/records", { auth: false }),
  getTeamInfluenceBoard: () => request("/records/team-influence", { auth: false }),

  // matches
  getMatch: (id) => request(`/matches/${id}`, { auth: false }),
  getTodayMatches: () => request("/matches/today", { auth: false }),
  simulateMatch: (id) => request(`/matches/${id}/simulate`, { method: "POST" }),
  addChoreography: (id, payload) => request(`/matches/${id}/choreography`, { method: "POST", body: payload }),
  // live broadcast
  getLive: (id, chatAfter) => request(`/matches/${id}/live${chatAfter ? `?chatAfter=${encodeURIComponent(chatAfter)}` : ""}`),
  liveStreamUrl: (id) => apiUrl(`/matches/${id}/live/stream`),
  chant: (id) => request(`/matches/${id}/chant`, { method: "POST" }),
  sendMatchChat: (id, text) => request(`/matches/${id}/chat`, { method: "POST", body: { text } }),
  // achievements
  myAchievements: () => request("/missions/achievements"),
  claimAchievement: (key) => request(`/missions/achievements/${encodeURIComponent(key)}/claim`, { method: "POST" }),

  // manager
  kickPlayer: (userId) => request(`/manager/kick/${userId}`, { method: "POST" }),
  getLineup: () => request("/manager/lineup"),
  getScouting: () => request("/manager/scouting"),
  saveLineup: (payload) => request("/manager/lineup", { method: "PUT", body: payload }),
  updateTeamColors: (payload) => request("/manager/team", { method: "PATCH", body: payload }),

  // transfers — manager side
  listFreeAgents: () => request("/manager/free-agents"),
  sendTransferOffer: (targetUserId) => request("/manager/transfer-offers", { method: "POST", body: { targetUserId } }),
  listSentTransferOffers: () => request("/manager/transfer-offers"),
  cancelTransferOffer: (id) => request(`/manager/transfer-offers/${id}`, { method: "DELETE" }),
  listTransferListings: () => request("/manager/transfer-listings"),
  createTransferListing: (playerId, price) => request("/manager/transfer-listings", { method: "POST", body: { playerId, price } }),
  withdrawTransferListing: (id) => request(`/manager/transfer-listings/${id}`, { method: "DELETE" }),
  buyTransferListing: (id) => request(`/manager/transfer-listings/${id}/buy`, { method: "POST" }),
  getTransferHub: () => request("/manager/transfer-hub"),
  getShortlist: () => request("/manager/shortlist"),
  addToShortlist: (playerId) => request("/manager/shortlist", { method: "POST", body: { playerId } }),
  removeFromShortlist: (playerId) => request(`/manager/shortlist/${playerId}`, { method: "DELETE" }),
  // transfers — player side + public
  myTransferOffers: () => request("/players/me/transfer-offers"),
  getMyCard: () => request("/players/me/card"),
  updateMyCard: (payload) => request("/players/me/card", { method: "PATCH", body: payload }),
  acceptTransferOffer: (id) => request(`/players/me/transfer-offers/${id}/accept`, { method: "POST" }),
  declineTransferOffer: (id) => request(`/players/me/transfer-offers/${id}/decline`, { method: "POST" }),
  getTransfers: () => request("/transfers", { auth: false }),

  // manager election poll
  getManagerPoll: (teamId) => request(`/teams/${teamId}/manager-poll`),
  startManagerPoll: (teamId, candidateId) => request(`/teams/${teamId}/manager-poll`, { method: "POST", body: { candidateId } }),
  voteManagerPoll: (teamId, choice) => request(`/teams/${teamId}/manager-poll/vote`, { method: "POST", body: { choice } }),
  cancelManagerPoll: (teamId) => request(`/teams/${teamId}/manager-poll/cancel`, { method: "POST" }),

  // predictions
  getPredictionsBoard: (day) => request(`/predictions/board?day=${day}`),
  getPredictionsBoardGroup: (day, leagueId) => request(`/predictions/board/${leagueId}?day=${day}`),
  placePrediction: (matchId, choice) => request("/predictions", { method: "POST", body: { matchId, choice } }),
  cancelPrediction: (id) => request(`/predictions/${id}`, { method: "DELETE" }),
  collectPrediction: (id) => request(`/predictions/${id}/collect`, { method: "POST" }),
  collectPredictionReward: (id) => request(`/predictions/rewards/${id}/collect`, { method: "POST" }),
  predictionsUncollected: () => request("/predictions/uncollected"),
  getPredictionsBacklog: () => request("/predictions/backlog"),
  collectPredictionsBacklog: () => request("/predictions/backlog/collect", { method: "POST" }),

  // admin — users
  listUsers: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request(`/users${suffix}`);
  },
  setUserRole: (id, role) => request(`/users/${id}/role`, { method: "PATCH", body: { role } }),
  setUserBan: (id, ban, reason) => request(`/users/${id}/ban`, { method: "PATCH", body: { ban, reason } }),
  assignUserTeam: (id, teamId) => request(`/users/${id}/team`, { method: "PATCH", body: { teamId } }),
  grantEconomy: (id, payload) => request(`/users/${id}/economy`, { method: "PATCH", body: payload }),

  // rewards — match payouts + level-up payouts
  listMyRewards: () => request("/rewards/me"),
  collectMatchReward: (id) => request(`/rewards/match/${id}/collect`, { method: "POST" }),
  collectLevelUpReward: (id) => request(`/rewards/levelup/${id}/collect`, { method: "POST" }),
  collectSeasonReward: (id) => request(`/rewards/season/${id}/collect`, { method: "POST" }),

  // Season Pass — the current pass + collecting its levels (one, or all).
  getSeasonPass: () => request("/season-pass/me"),
  claimSeasonPass: (passId, levels) => request(`/season-pass/${passId}/claim`, { method: "POST", body: levels === "all" ? { all: true } : { levels } }),
  // admin — Season Pass reward template + launch
  adminSeasonPass: () => request("/admin/season-pass"),
  saveSeasonPassTemplate: (levels) => request("/admin/season-pass/template", { method: "PUT", body: { levels } }),
  resetSeasonPassTemplate: () => request("/admin/season-pass/template", { method: "DELETE" }),
  launchSeasonPass: () => request("/admin/season-pass/launch", { method: "POST" }),

  // admin — invites (referral stats + weekly nudge)
  adminReferrals: () => request("/admin/referrals"),
  adminSendInviteReminder: () => request("/admin/referrals/remind", { method: "POST" }),

  // admin — game settings
  getGameSettings: () => request("/admin/settings"),
  updateGameSettings: (payload) => request("/admin/settings", { method: "PATCH", body: payload }),
  getAdminStats: (days = 30) => request(`/admin/stats?days=${days}`),
  getSystemStatus: () => request("/admin/system-status"),
  getAdminFixtures: (from, to) => request(`/admin/fixtures?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
  testEmail: (to) => request("/admin/email-test", { method: "POST", body: to ? { to } : {} }),
  // Squad-filler bots (Admin → Boți).
  listBots: (teamId) => request(`/admin/bots${teamId ? `?teamId=${encodeURIComponent(teamId)}` : ""}`),
  createBots: (payload) => request("/admin/bots", { method: "POST", body: payload }),
  fillTeamsWithBots: () => request("/admin/bots/fill-teams", { method: "POST" }),
  assignBotTeam: (id, teamId) => request(`/admin/bots/${id}/team`, { method: "PATCH", body: { teamId } }),
  deleteUnassignedBots: () => request("/admin/bots/unassigned", { method: "DELETE" }),

  // events (Evenimente)
  getActiveEvents: () => request("/events/active"),
  listEvents: () => request("/events"),
  getEventTypes: () => request("/events/types"),
  createEvent: (payload) => request("/events", { method: "POST", body: payload }),
  updateEvent: (id, payload) => request(`/events/${id}`, { method: "PATCH", body: payload }),
  cancelEvent: (id) => request(`/events/${id}/cancel`, { method: "POST" }),
  spinWheel: (id) => request(`/events/${id}/wheel/spin`, { method: "POST" }),
  changeEventPosition: (id, position) => request(`/events/${id}/position-change`, { method: "POST", body: { position } }),
  applySuperbet: (id, matchId) => request(`/events/${id}/superbet/apply`, { method: "POST", body: { matchId } }),

  // contact / support forms (Formulare)
  submitContactMessage: (payload) => request("/contact", { method: "POST", body: payload }),
  listContactMessages: (status) => request(`/contact${status ? `?status=${status}` : ""}`),
  updateContactMessage: (id, status) => request(`/contact/${id}`, { method: "PATCH", body: { status } }),
  replyContactMessage: (id, body, resolve = true) => request(`/contact/${id}/reply`, { method: "POST", body: { body, resolve } }),

  // friends & direct messages
  chatFriends: () => request("/chat/friends"),
  chatFriendStatus: (userId) => request(`/chat/friends/${userId}/status`),
  chatAddFriend: (userId) => request(`/chat/friends/${userId}`, { method: "POST" }),
  chatAcceptFriend: (userId) => request(`/chat/friends/${userId}/accept`, { method: "POST" }),
  chatRemoveFriend: (userId) => request(`/chat/friends/${userId}`, { method: "DELETE" }),
  chatConversations: () => request("/chat/conversations"),
  chatConversation: (userId) => request(`/chat/conversations/${userId}`),
  chatSend: (userId, body) => request(`/chat/conversations/${userId}`, { method: "POST", body: { body } }),
  chatDeleteConversation: (userId) => request(`/chat/conversations/${userId}`, { method: "DELETE" }),
  chatUnreadCount: () => request("/chat/unread-count"),

  // referrals / invite a friend
  getReferralInfo: () => request("/referrals/me"),

  // changelog / update log
  getChangelog: (lang) => request(`/changelog${lang ? `?lang=${lang}` : ""}`),
  listChangelogAdmin: () => request("/changelog/all"),
  createChangelogEntry: (payload) => request("/changelog", { method: "POST", body: payload }),
  updateChangelogEntry: (id, payload) => request(`/changelog/${id}`, { method: "PATCH", body: payload }),
  deleteChangelogEntry: (id) => request(`/changelog/${id}`, { method: "DELETE" }),
};

export { ApiError };
