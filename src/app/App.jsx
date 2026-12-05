import { useState, useEffect } from "react";
import { api, getToken, setToken } from "../lib/api";
import { forgetPushOnLogout } from "../lib/push";
import { C, Loader } from "../ui.jsx";
import { captureRefFromUrl, clearPendingRef } from "../features/auth/referral.js";
import { AuthScreen } from "../features/auth/AuthScreen.jsx";
import { VerifyEmail } from "../features/auth/VerifyEmail.jsx";
import { OnboardingProfile } from "../features/auth/OnboardingProfile.jsx";
import { Main } from "./Main.jsx";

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
