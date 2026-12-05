import { useState, useEffect, useCallback, useRef } from "react";
import { ChevronLeft, Lock, Sparkles, Megaphone, Users } from "lucide-react";
import { api, newRequestId, withNetworkRetry } from "../../lib/api";
import { C, font, mono, Badge, Pill, Card, PrimaryButton, ErrorNote, normalizeTeam, fmtDate, fmtDateShort, TabSwap, COVERS, Loader, HOME_BLUE, AWAY_RED } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import { ShareButton } from "../share/ShareButton.jsx";
import { useReducedMotion } from "../../lib/motion";
import MatchDayLive from "./MatchDay.jsx";
import LiveMatch from "./LiveMatch.jsx";
import { TeamChoreographyColumn } from "./choreography/ChoreographyEditor.jsx";
import { VersusPanel, StadiumTabs, InfluenceAuthorsTab, LineupsTab } from "./StadiumPanels.jsx";

export const OPEN_WINDOW_MS = 3 * 24 * 60 * 60 * 1000; // matches within 3 days are open

/* ---------------------------------------------------------
   STADIUM — full match panel, set against the pitch backdrop
--------------------------------------------------------- */
export default function Stadium({ matchId, user, isAdmin, onBack, onUserChanged, onUserPatch, onOpenClub }) {
  const { t } = useI18n();
  const reducedMotion = useReducedMotion();
  const [match, setMatch] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [simBusy, setSimBusy] = useState(false);
  const [tab, setTab] = useState("coregrafii");
  // Choreographies shown optimistically while their POST is in flight.
  const [pendingChoreos, setPendingChoreos] = useState([]);
  const inFlight = useRef(0);

  const load = useCallback(() => {
    api.getMatch(matchId).then(({ match }) => setMatch(match)).catch(e => setError(e.message)).finally(() => setLoading(false));
  }, [matchId]);

  useEffect(() => { load(); }, [load]);

  /**
   * Optimistic choreography submit (slow-network UX): the card and the wallet
   * change appear instantly; the server answer either confirms it (the card is
   * swapped for the stored one) or rolls everything back and rejects, so the
   * editor can show the error and restore the draft. Network failures are
   * retried — safe, because the clientRequestId makes the POST idempotent.
   */
  const submitChoreography = async ({ rows, cells, cost }) => {
    const clientRequestId = newRequestId();
    const temp = {
      id: `pending-${clientRequestId}`,
      pending: true,
      teamId: user.teamId,
      rows,
      cost,
      influence: null,
      cellsJson: JSON.stringify(cells),
      createdAt: new Date().toISOString(),
      author: { id: user.id, firstName: user.firstName, lastName: user.lastName, level: user.level, nationality: user.nationality },
    };
    setPendingChoreos(list => [...list, temp]);
    onUserPatch?.(u => ({ cash: u.cash - cost, tokens: u.tokens - 1 }));
    inFlight.current += 1;
    try {
      const res = await withNetworkRetry(() => api.addChoreography(matchId, { rows, cells, clientRequestId }));
      setMatch(m => (m ? { ...m, choreographies: [...(m.choreographies || []).filter(c => c.id !== res.choreography.id), res.choreography] } : m));
    } catch (e) {
      onUserPatch?.(u => ({ cash: u.cash + cost, tokens: u.tokens + 1 }));
      throw e;
    } finally {
      setPendingChoreos(list => list.filter(c => c.id !== temp.id));
      inFlight.current -= 1;
      // Once nothing is in flight, re-sync wallet + match totals from the server.
      if (inFlight.current === 0) { load(); onUserChanged?.(); }
    }
  };

  const simulate = async () => {
    setSimBusy(true); setError("");
    try {
      await api.simulateMatch(matchId);
      load();
    } catch (e) { setError(e.message); } finally { setSimBusy(false); }
  };

  if (loading) return <Loader full label={t("stad.loading")} />;
  if (!match) return <ErrorNote>{error || t("stad.notFound")}</ErrorNote>;

  const homeTeam = normalizeTeam(match.homeTeam);
  const awayTeam = normalizeTeam(match.awayTeam);
  const played = match.status === "PLAYED";
  const now = Date.now();
  const withinWindow = new Date(match.scheduledAt).getTime() - now <= OPEN_WINDOW_MS;
  const locked = !played && !withinWindow;
  // Live broadcast: the match is LIVE, or its kickoff has passed and the
  // worker is about to start it (LiveMatch polls and reloads when it does).
  const kickoffPending = match.status === "SCHEDULED" && !!match.homeTeamId && !!match.awayTeamId
    && new Date(match.scheduledAt).getTime() <= now;
  const broadcasting = match.status === "LIVE" || kickoffPending;
  const choreoOpen = match.status === "SCHEDULED" && !kickoffPending && !locked;

  const allChoreo = [...(match.choreographies || []), ...pendingChoreos];
  const homeChoreo = allChoreo.filter(c => c.teamId === match.homeTeamId);
  const awayChoreo = allChoreo.filter(c => c.teamId === match.awayTeamId);
  const canAddHome = choreoOpen && user.teamId === match.homeTeamId;
  const canAddAway = choreoOpen && user.teamId === match.awayTeamId;

  const tabs = [
    { id: "coregrafii", label: t("stad.tabChoreo"), icon: Sparkles },
    { id: "influenta", label: t("stad.tabInfluence"), icon: Megaphone },
    { id: "primul11", label: t("stad.tabXI"), icon: Users },
  ];

  return (
    <div
      className="rounded-2xl p-4 md:p-6 flex flex-col gap-6"
      style={{
        background:
          "repeating-linear-gradient(90deg, rgba(31,111,74,0.045) 0 56px, rgba(31,111,74,0.075) 56px 112px), " +
          "linear-gradient(180deg, #F4F7F2 0%, #E8EFE7 100%)",
        border: `1px solid ${C.line}`,
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <button onClick={onBack} className="flex items-center gap-1.5 text-sm font-bold uppercase" style={{ color: C.slate, ...font }}>
          <ChevronLeft size={16} /> {t("stad.back")}
        </button>
        <ShareButton type="match" id={match.id} text={t("share.text.match", { home: homeTeam?.name || "?", away: awayTeam?.name || "?" })} />
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}

      {/* Match header — pre-kickoff VS face-off, or the full Match Day Live
          replay once the match has been played (see matchService.js: a
          match resolves instantly at kickoff, so "played" already means
          "fully known" — MatchDayLive scripts a replay of that result). */}
      {broadcasting ? (
        <div className="flex flex-col gap-3">
          <LiveMatch
            match={match} homeTeam={homeTeam} awayTeam={awayTeam} user={user}
            homeChoreo={homeChoreo} awayChoreo={awayChoreo}
            onFinished={load} onUserPatch={onUserPatch}
          />
          {isAdmin && match.status === "LIVE" && (
            <div><PrimaryButton onClick={simulate} disabled={simBusy}>{simBusy ? t("stad.simulating") : t("live.adminFinish")}</PrimaryButton></div>
          )}
        </div>
      ) : !played ? (
        <div className="relative rounded-xl overflow-hidden" style={{ boxShadow: "0 8px 24px rgba(11,20,32,0.18)" }}>
          <div
            className="absolute inset-0"
            style={{
              backgroundImage: `linear-gradient(180deg, rgba(11,20,32,0.72), rgba(11,20,32,0.82)), url(${COVERS.stadion})`,
              backgroundSize: "cover",
              backgroundPosition: "center",
            }}
          />
          {!reducedMotion && (
            <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
              <div className="fl-anim-drift absolute rounded-full" style={{ width: 300, height: 300, left: "-10%", top: "-30%", background: `radial-gradient(circle, ${HOME_BLUE}2E, transparent 70%)`, filter: "blur(28px)" }} />
              <div className="fl-anim-drift absolute rounded-full" style={{ width: 300, height: 300, right: "-10%", top: "0%", background: `radial-gradient(circle, ${AWAY_RED}26, transparent 70%)`, filter: "blur(28px)", animationDelay: "-7s" }} />
            </div>
          )}
          <div className="relative z-10 p-6">
            <div className="flex items-center justify-center gap-8 py-2">
              <button
                onClick={() => homeTeam && onOpenClub?.(homeTeam.id)}
                disabled={!homeTeam || !onOpenClub}
                className="flex flex-col items-center gap-2 disabled:cursor-default"
              >
                <Badge team={homeTeam} size={56} />
                <span className="font-bold text-sm text-center hover:underline" style={{ color: C.chalk, ...font }}>{homeTeam ? homeTeam.name : "TBD"}</span>
              </button>
              <div className="flex flex-col items-center gap-1">
                <div className="text-4xl font-bold" style={{ ...mono, color: C.chalk }}>vs</div>
                <span className="text-xs" style={{ color: "rgba(245,247,242,0.7)", ...font }}>{fmtDate(match.scheduledAt)}</span>
                <Pill tone={locked ? "slate" : "amber"}>{locked ? t("stad.badgeLocked") : t("stad.badgeOpen")}</Pill>
                {match.isDerby && <Pill tone="red">{t("derby.badge")}</Pill>}
              </div>
              <button
                onClick={() => awayTeam && onOpenClub?.(awayTeam.id)}
                disabled={!awayTeam || !onOpenClub}
                className="flex flex-col items-center gap-2 disabled:cursor-default"
              >
                <Badge team={awayTeam} size={56} />
                <span className="font-bold text-sm text-center hover:underline" style={{ color: C.chalk, ...font }}>{awayTeam ? awayTeam.name : "TBD"}</span>
              </button>
            </div>

            {isAdmin && match.homeTeamId && match.awayTeamId && (
              <div className="mt-4 pt-4" style={{ borderTop: "1px solid rgba(255,255,255,0.15)" }}>
                <PrimaryButton onClick={simulate} disabled={simBusy}>{simBusy ? t("stad.simulating") : t("stad.simulateAdmin")}</PrimaryButton>
              </div>
            )}
          </div>
        </div>
      ) : (
        <MatchDayLive match={match} homeTeam={homeTeam} awayTeam={awayTeam} />
      )}

      {!played && !broadcasting && (
        <VersusPanel
          homeTeam={homeTeam} awayTeam={awayTeam}
          homeInfluence={match.homeInfluence} awayInfluence={match.awayInfluence}
          homeLevel={match.homeTotalLevel} awayLevel={match.awayTotalLevel}
          onOpenClub={onOpenClub}
        />
      )}

      {locked && !played && (
        <Card>
          <div className="flex items-center gap-2">
            <Lock size={16} color={C.slate} />
            <p className="text-sm" style={{ color: C.slate, ...font }}>
              {t("stad.lockedNote", { date: fmtDateShort(match.scheduledAt) })}
            </p>
          </div>
        </Card>
      )}

      <StadiumTabs tabs={tabs} active={tab} onChange={setTab} />

      <TabSwap k={tab} className="flex flex-col gap-6">
      {tab === "coregrafii" && (
        <div className="grid md:grid-cols-2 gap-6">
          <TeamChoreographyColumn
            team={homeTeam} choreographies={homeChoreo} canAdd={canAddHome}
            cash={user.cash} tokens={user.tokens} onSubmit={submitChoreography}
          />
          <TeamChoreographyColumn
            team={awayTeam} choreographies={awayChoreo} canAdd={canAddAway}
            cash={user.cash} tokens={user.tokens} onSubmit={submitChoreography}
          />
        </div>
      )}

      {tab === "influenta" && <InfluenceAuthorsTab match={match} homeTeam={homeTeam} awayTeam={awayTeam} />}

      {tab === "primul11" && <LineupsTab match={match} homeTeam={homeTeam} awayTeam={awayTeam} />}
      </TabSwap>
    </div>
  );
}
