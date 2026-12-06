import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Megaphone, Send, Zap, MessageCircle, Volume2, VolumeX } from "lucide-react";
import { api, getToken } from "../../lib/api";
import { setVisibleInterval } from "../../lib/poll";
import { openEventStream } from "../../lib/sse";
import { playSound, useSoundMuted } from "../../lib/sound";
import { C, font, mono, Badge, Card, LivePill, FlagIcon, HOME_BLUE, AWAY_RED, ErrorNote } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import { buildStories } from "./live/commentary.js";
import LiveCommentary, { useNarration } from "./live/LiveCommentary.jsx";

/* ---------------------------------------------------------
   LIVE MATCH — the shared broadcast everyone watches at kickoff.
   The server reveals events minute by minute and pushes them over
   Server-Sent Events (GET /matches/:id/live/stream); if streaming isn't
   available it falls back to polling GET /matches/:id/live. The clock in
   between is interpolated locally from the server's time so every viewer
   sees the same minute. The match is told as text commentary (see
   live/commentary.js): each event plays out line by line, and the score
   only moves when the commentary reaches the goal.
--------------------------------------------------------- */

const POLL_MS = 4000;
const SEGMENTS = [1, 2, 3];
const eventKey = (e) => `${e.type}-${e.minute}-${e.teamId}-${e.scorerId || ""}`;

function clockLabel(minute) {
  return `${Math.min(90, Math.floor(minute))}'`;
}

/** Scoreboard + segment bar. */
function Scorers({ goals, align }) {
  if (!goals.length) return null;
  return (
    <div className={`flex flex-col gap-0.5 text-[10px] sm:text-[11px] leading-tight max-w-full ${align === "right" ? "items-end sm:items-center" : "items-start sm:items-center"}`} style={{ color: "rgba(245,247,242,0.7)", ...font }}>
      {goals.map(g => (
        <span key={g.id} className="truncate max-w-full">⚽ {g.scorer ? g.scorer.lastName : "—"} {Math.floor(g.minute)}'</span>
      ))}
    </div>
  );
}

function LiveScoreboard({ homeTeam, awayTeam, score, minute, segment, crowdHistory, goals, t }) {
  return (
    <div className="relative rounded-2xl overflow-hidden" style={{ background: C.ink, boxShadow: "0 10px 30px rgba(11,20,32,0.3)" }}>
      <div className="absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(90% 120% at 0% 0%, ${HOME_BLUE}33, transparent 55%), radial-gradient(90% 120% at 100% 0%, ${AWAY_RED}33, transparent 55%)` }} />
      <div className="relative px-4 pt-3 pb-4">
        <div className="flex items-center justify-between mb-2">
          <LivePill />
          <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: "rgba(245,247,242,0.55)", ...font }}>{t("live.broadcast")}</span>
        </div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="flex flex-col items-center gap-1.5 min-w-0">
            <Badge team={homeTeam} size={44} />
            <span className="text-xs sm:text-sm font-bold text-center truncate max-w-full" style={{ color: C.chalk, ...font }}>{homeTeam?.name}</span>
            <Scorers goals={goals.home} />
          </div>
          <div className="flex flex-col items-center">
            <div className="text-4xl sm:text-5xl font-bold tabular-nums" style={{ color: C.chalk, ...mono }}>
              {score.home}<span style={{ color: "rgba(245,247,242,0.35)" }}> – </span>{score.away}
            </div>
            <div className="mt-1 px-2.5 py-0.5 rounded-full text-sm font-bold tabular-nums" style={{ background: "#E5484D", color: "#fff", ...mono }}>{clockLabel(minute)}</div>
          </div>
          <div className="flex flex-col items-center gap-1.5 min-w-0">
            <Badge team={awayTeam} size={44} />
            <span className="text-xs sm:text-sm font-bold text-center truncate max-w-full" style={{ color: C.chalk, ...font }}>{awayTeam?.name}</span>
            <Scorers goals={goals.away} align="right" />
          </div>
        </div>
        {/* Three broadcast phases; the crowd decides goals in phases 2-3. */}
        <div className="mt-4 grid grid-cols-3 gap-1.5">
          {SEGMENTS.map(s => {
            const start = (s - 1) * 30;
            const fill = Math.max(0, Math.min(1, (minute - start) / 30));
            const hist = crowdHistory.find(h => h.segment === s);
            return (
              <div key={s}>
                <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.12)" }}>
                  <div className="h-full rounded-full" style={{ width: `${fill * 100}%`, background: s === segment ? "#E5484D" : "rgba(245,247,242,0.55)" }} />
                </div>
                <div className="flex items-center justify-between mt-1 text-[9px] font-bold uppercase tracking-wide" style={{ color: s === segment ? C.chalk : "rgba(245,247,242,0.45)", ...font }}>
                  <span>{t("live.phase", { n: s })}</span>
                  {hist?.side && <span title={t("live.historyRow", { n: s, home: hist.home, away: hist.away })}>📣 {hist.chancePct}%</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Crowd power for the current phase + the chant button. */
function CrowdPanel({ crowd, me, energy, onChant, chantBusy, burst, t }) {
  const total = (crowd?.home || 0) + (crowd?.away || 0);
  const homePct = total ? (crowd.home / total) * 100 : 50;
  const mineSide = me?.side;
  let blocked = null;
  if (!mineSide) blocked = t("live.neutral");
  else if (!crowd?.canChant) blocked = t("live.lastPhase");
  else if (me.chantsLeft <= 0) blocked = t("live.noChants");
  else if (energy < me.chantEnergyCost) blocked = t("live.lowEnergy");

  return (
    <Card>
      <h4 className="font-bold uppercase text-xs mb-1 flex items-center gap-1.5" style={{ color: C.ink, ...font }}>
        <Megaphone size={13} color={C.amberDeep} /> {t("live.crowd")}
      </h4>
      <p className="text-xs mb-3" style={{ color: C.slate, ...font }}>{t("live.crowdHint")}</p>

      <div className="flex items-center justify-between text-xs font-bold mb-1" style={mono}>
        <span style={{ color: HOME_BLUE }}>📣 {crowd?.home || 0}</span>
        <span style={{ color: C.slate, ...font }}>{t("live.phase", { n: crowd?.segment || 1 })}</span>
        <span style={{ color: AWAY_RED }}>{crowd?.away || 0} 📣</span>
      </div>
      <div className="h-3 rounded-full overflow-hidden flex" style={{ background: "#EEF0ED" }}>
        <div className="h-full transition-all duration-500" style={{ width: `${homePct}%`, background: HOME_BLUE }} />
        <div className="h-full transition-all duration-500 flex-1" style={{ background: AWAY_RED }} />
      </div>
      {crowd?.canChant && (
        <div className="text-xs mt-2 font-semibold" style={{ color: crowd.nextChancePct ? C.amberDeep : C.slate, ...font }}>
          {crowd.leader
            ? t("live.nextChance", { team: crowd.leader === "HOME" ? t("live.home") : t("live.away"), n: (crowd.segment || 1) + 1, pct: crowd.nextChancePct })
            : t("live.tied")}
        </div>
      )}

      <button
        onClick={onChant}
        disabled={!!blocked || chantBusy}
        className={`mt-4 w-full rounded-xl py-3 font-bold uppercase tracking-wide flex items-center justify-center gap-2 transition-transform active:scale-95 ${burst ? "fl-chant-burst" : ""}`}
        style={{
          background: blocked ? "#EEF0ED" : `linear-gradient(135deg, ${mineSide === "AWAY" ? AWAY_RED : HOME_BLUE}, #E5484D)`,
          color: blocked ? C.slate : "#fff", ...font,
          boxShadow: blocked ? "none" : "0 6px 18px rgba(229,72,77,0.35)",
        }}
      >
        <Megaphone size={18} /> {t("live.chant")}
      </button>
      <div className="flex items-center justify-between mt-2 text-[11px]" style={{ color: C.slate, ...font }}>
        <span className="inline-flex items-center gap-1"><Zap size={11} /> {t("live.chantCost", { n: me?.chantEnergyCost ?? 5 })}</span>
        <span>{mineSide ? t("live.chantsLeft", { n: me.chantsLeft, max: me.maxChants }) : ""}</span>
      </div>
      {blocked && <div className="text-[11px] mt-1.5" style={{ color: C.mist, ...font }}>{blocked}</div>}
    </Card>
  );
}

/** Home fans vs away fans. */
function LiveChat({ match, chat, side, open, onSend, t }) {
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const listRef = useRef(null);
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.length]);

  const send = async () => {
    const v = text.trim();
    if (!v) return;
    setErr("");
    setText("");
    try { await onSend(v); } catch (e) { setErr(e.message); setText(v); }
  };

  return (
    <Card>
      <h4 className="font-bold uppercase text-xs mb-3 flex items-center gap-1.5" style={{ color: C.ink, ...font }}>
        <MessageCircle size={13} color={C.turf} /> {t("live.chat")}
      </h4>
      <div ref={listRef} className="flex flex-col gap-1.5 h-64 overflow-y-auto pr-1 mb-3">
        {chat.length === 0 && <p className="text-sm m-auto" style={{ color: C.mist, ...font }}>{t("live.chatEmpty")}</p>}
        {chat.map(m => {
          const home = m.teamId === match.homeTeamId;
          const color = home ? HOME_BLUE : m.teamId === match.awayTeamId ? AWAY_RED : C.slate;
          return (
            <div key={m.id} className="text-sm leading-snug" style={{ color: C.ink, opacity: m.pending ? 0.55 : 1, ...font }}>
              <span className="font-bold inline-flex items-center gap-1" style={{ color }}>
                {m.user?.nationality && <FlagIcon nationality={m.user.nationality} size={11} />}
                {m.user?.firstName}
              </span>{" "}
              <span>{m.text}</span>
            </div>
          );
        })}
      </div>
      {err && <div className="mb-2"><ErrorNote>{err}</ErrorNote></div>}
      {open && side ? (
        <div className="flex items-center gap-2">
          <input
            value={text}
            onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") send(); }}
            maxLength={200}
            placeholder={t("live.chatPlaceholder")}
            className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm outline-hidden"
            style={{ border: `1px solid ${C.line}`, background: C.paper, color: C.ink, ...font }}
          />
          <button onClick={send} disabled={!text.trim()} className="p-2.5 rounded-lg" style={{ background: side === "AWAY" ? AWAY_RED : HOME_BLUE, color: "#fff" }} aria-label={t("live.send")}>
            <Send size={15} />
          </button>
        </div>
      ) : (
        <p className="text-[11px]" style={{ color: C.mist, ...font }}>{open ? t("live.neutral") : t("live.chatClosed")}</p>
      )}
    </Card>
  );
}

export default function LiveMatch({ match, homeTeam, awayTeam, user, onFinished, onUserPatch }) {
  const { t, lang } = useI18n();
  const [muted, toggleMuted] = useSoundMuted();
  const [live, setLive] = useState(null);
  const [chat, setChat] = useState([]);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const [chantBusy, setChantBusy] = useState(false);
  const [burst, setBurst] = useState(false);
  const [goalFlash, setGoalFlash] = useState(null);
  const [fulltime, setFulltime] = useState(false);
  const offsetRef = useRef(0); // serverNow - clientNow
  const lastEvents = useRef([]);
  const lastChatAt = useRef(null);
  const finishedRef = useRef(false);

  const mergeChat = useCallback((messages) => {
    if (!messages?.length) return;
    lastChatAt.current = messages[messages.length - 1].createdAt;
    setChat(list => {
      const known = new Set(list.filter(m => !m.pending).map(m => m.id));
      const fresh = messages.filter(m => !known.has(m.id));
      if (!fresh.length) return list;
      // Drop optimistic copies of my own messages once the server echoes them.
      const mineTexts = new Set(fresh.filter(m => m.user?.id === user.id).map(m => m.text));
      return [...list.filter(m => !(m.pending && mineTexts.has(m.text))), ...fresh].slice(-150);
    });
  }, [user.id]);

  // A full payload (poll / stream snapshot) or a shared "state" update; the
  // latter carries no "me", so the viewer's own chant counters are kept.
  const applyState = useCallback((data, { partial = false } = {}) => {
    if (data.serverNow) offsetRef.current = new Date(data.serverNow).getTime() - Date.now();
    setLive(l => (partial ? { ...(l || {}), ...data, me: l?.me ?? data.me } : data));
    setError("");
    if (data.status === "PLAYED" && !finishedRef.current) {
      // The whistle waits for the commentary to finish its last story (below).
      finishedRef.current = true;
      setFulltime(true);
    }
    if (data.status === "LIVE" && match.status !== "LIVE" && !finishedRef.current) {
      // Kickoff happened while we were waiting — reload the stadium into live mode.
      playSound("kickoff");
      onFinished?.();
    }
  }, [match.status, onFinished]);

  const poll = useCallback(async () => {
    try {
      const data = await api.getLive(match.id, lastChatAt.current);
      applyState(data);
      mergeChat(data.chat);
    } catch (e) {
      setError(e.message);
    }
  }, [match.id, applyState, mergeChat]);

  // Latest handlers for the stream callbacks, so a parent re-render (new
  // onFinished identity) doesn't tear down and reopen the connection.
  const handlers = useRef(null);
  handlers.current = { applyState, mergeChat, poll };

  useEffect(() => {
    let stopPolling = null;
    const startPolling = () => {
      if (stopPolling) return;
      const run = () => handlers.current.poll();
      run();
      stopPolling = setVisibleInterval(run, POLL_MS);
    };
    const closeStream = openEventStream(api.liveStreamUrl(match.id), {
      headers: getToken() ? { Authorization: `Bearer ${getToken()}` } : {},
      onEvent: (event, data) => {
        const h = handlers.current;
        if (event === "snapshot") { h.applyState(data); h.mergeChat(data.chat); }
        else if (event === "state") h.applyState(data, { partial: true });
        else if (event === "chat") h.mergeChat(data);
      },
      onFatal: () => handlers.current.poll(), // surfaces the API's error message
      onFallback: startPolling,
    });
    const tick = setInterval(() => setNow(Date.now()), 500);
    return () => { closeStream(); stopPolling?.(); clearInterval(tick); };
  }, [match.id]);

  // Local clock between polls, aligned to the server's time.
  const minute = useMemo(() => {
    if (!live?.liveStartedAt) return 0;
    const start = new Date(live.liveStartedAt).getTime();
    const end = new Date(live.liveEndsAt).getTime();
    const serverNow = now + offsetRef.current;
    return Math.max(0, Math.min(90, ((serverNow - start) / (end - start)) * 90));
  }, [live, now]);

  // A full-time payload carries only the score — keep the events we had.
  if (live?.events?.length) lastEvents.current = live.events;
  const rawEvents = live?.events?.length ? live.events : lastEvents.current;
  const events = useMemo(() => rawEvents.map(e => ({ ...e, id: eventKey(e) })), [rawEvents]);
  const serverScore = live?.score || { home: 0, away: 0 };
  const played = live?.status === "PLAYED";
  const clock = played ? 90 : minute;

  const storyCtx = useMemo(() => ({
    lang, matchId: match.id, homeTeamId: match.homeTeamId,
    homeName: homeTeam?.name || "", awayName: awayTeam?.name || "",
    squads: live?.squads, score: serverScore, played,
  }), [lang, match.id, match.homeTeamId, homeTeam?.name, awayTeam?.name, live?.squads, serverScore.home, serverScore.away, played]); // eslint-disable-line react-hooks/exhaustive-deps
  const halfMinute = Math.floor(clock * 2) / 2;
  const stories = useMemo(() => buildStories(events, halfMinute, storyCtx), [events, halfMinute, storyCtx]);

  const celebrate = useCallback((story) => {
    setGoalFlash(story.event);
    playSound("goal");
    setTimeout(() => setGoalFlash(null), 3200);
  }, []);
  const narration = useNarration(stories, !!live && live.status !== "SCHEDULED", { onClimax: celebrate });

  // Only goals the commentary has already told count on the scoreboard.
  const allGoals = events.filter(e => e.type === "GOAL");
  const toldGoals = allGoals.filter(e => narration.done(`ev-${e.id}`));
  const caughtUp = played && narration.idle && toldGoals.length === allGoals.length;
  const score = caughtUp ? serverScore : {
    home: toldGoals.filter(g => g.teamId === match.homeTeamId).length,
    away: toldGoals.filter(g => g.teamId !== match.homeTeamId).length,
  };
  const goals = {
    home: toldGoals.filter(g => g.teamId === match.homeTeamId),
    away: toldGoals.filter(g => g.teamId !== match.homeTeamId),
  };

  // Final whistle: once the last story has been told.
  useEffect(() => {
    if (!fulltime || !narration.idle) return;
    playSound("fulltime");
    const tm = setTimeout(() => onFinished?.(), 3500);
    return () => clearTimeout(tm);
  }, [fulltime, narration.idle]); // eslint-disable-line react-hooks/exhaustive-deps

  const doChant = async () => {
    setChantBusy(true);
    setBurst(true);
    setTimeout(() => setBurst(false), 450);
    const side = live?.me?.side;
    const cost = live?.me?.chantEnergyCost ?? 5;
    // Optimistic: the meter and wallet move immediately.
    setLive(l => l && ({
      ...l,
      me: { ...l.me, chantsLeft: l.me.chantsLeft - 1, chantsUsed: l.me.chantsUsed + 1 },
      crowd: { ...l.crowd, [side === "HOME" ? "home" : "away"]: (l.crowd?.[side === "HOME" ? "home" : "away"] || 0) + 1 },
    }));
    onUserPatch?.(u => ({ energy: u.energy - cost }));
    playSound("cheer");
    try {
      const res = await api.chant(match.id);
      setLive(l => l && ({ ...l, crowd: res.crowd, me: { ...l.me, chantsLeft: res.chantsLeft } }));
    } catch (e) {
      onUserPatch?.(u => ({ energy: u.energy + cost }));
      setError(e.message);
      poll();
    } finally {
      setChantBusy(false);
    }
  };

  const sendChat = async (text) => {
    const temp = { id: `pending-${Date.now()}`, pending: true, text, teamId: user.teamId, createdAt: new Date().toISOString(), user: { id: user.id, firstName: user.firstName, nationality: user.nationality } };
    setChat(list => [...list, temp]);
    try {
      const { message } = await api.sendMatchChat(match.id, text);
      setChat(list => list.some(m => m.id === message.id) ? list.filter(m => m.id !== temp.id) : list.map(m => (m.id === temp.id ? message : m)));
    } catch (e) {
      setChat(list => list.filter(m => m.id !== temp.id));
      throw e;
    }
  };

  if (!live) return <Card><div className="text-sm" style={{ color: C.slate, ...font }}>{t("live.connecting")}</div></Card>;

  if (live.status === "SCHEDULED") {
    return (
      <Card>
        <div className="flex items-center gap-3">
          <LivePill />
          <span className="text-sm font-semibold" style={{ color: C.ink, ...font }}>{t("live.waitingKickoff")}</span>
        </div>
      </Card>
    );
  }

  const crowdGoal = goalFlash?.detail === "CROWD";
  return (
    <div className="flex flex-col gap-4">
      <div className="relative">
        <LiveScoreboard homeTeam={homeTeam} awayTeam={awayTeam} score={score} minute={clock} segment={live.segment} crowdHistory={live.crowd?.history || []} goals={goals} t={t} />
        <button onClick={toggleMuted} className="absolute top-3 right-3 p-1.5 rounded-full" style={{ background: "rgba(255,255,255,0.12)", color: C.chalk }} aria-label="sound">
          {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
        </button>
        {goalFlash && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none fl-goal-flash">
            <div className="px-6 py-3 rounded-2xl text-center" style={{ background: crowdGoal ? C.amber : "#fff", boxShadow: "0 12px 40px rgba(0,0,0,0.35)" }}>
              <div className="text-3xl font-black tracking-tight" style={{ color: C.ink, ...font }}>{crowdGoal ? `📣 ${t("live.crowdGoal")}` : `⚽ ${t("live.goal")}`}</div>
              {goalFlash.scorer && <div className="text-sm font-bold" style={{ color: C.slate, ...font }}>{goalFlash.scorer.firstName} {goalFlash.scorer.lastName}</div>}
            </div>
          </div>
        )}
      </div>

      {played && narration.idle && (
        <Card><div className="text-sm font-bold" style={{ color: C.ink, ...font }}>🏁 {t("live.fulltime")}</div></Card>
      )}
      {error && <ErrorNote>{error}</ErrorNote>}

      <div className="grid lg:grid-cols-[1.4fr_1fr] gap-4">
        <div className="flex flex-col gap-4 min-w-0">
          <LiveCommentary
            stories={stories}
            narration={narration}
            names={{ home: homeTeam?.name, away: awayTeam?.name }}
            live={!played}
            t={t}
          />
        </div>
        <div className="flex flex-col gap-4 min-w-0">
          <CrowdPanel crowd={live.crowd} me={live.me} energy={user.energy} onChant={doChant} chantBusy={chantBusy} burst={burst} t={t} />
          <LiveChat match={match} chat={chat} side={live.me?.side} open={live.chatOpen} onSend={sendChat} t={t} />
        </div>
      </div>
    </div>
  );
}
