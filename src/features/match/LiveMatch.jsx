import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Megaphone, Send, Zap, MessageCircle, Radio, Volume2, VolumeX } from "lucide-react";
import { api, getToken } from "../../lib/api";
import { setVisibleInterval } from "../../lib/poll";
import { openEventStream } from "../../lib/sse";
import { playSound, useSoundMuted } from "../../lib/sound";
import { C, font, mono, Badge, Card, LivePill, FlagIcon, HOME_BLUE, AWAY_RED, ErrorNote } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import { useReducedMotion } from "../../lib/motion";
import PitchReplay, { EVENT_EMOJI } from "./matchday/PitchReplay.jsx";

/* ---------------------------------------------------------
   LIVE MATCH — the shared broadcast everyone watches at kickoff.
   The server reveals events minute by minute and pushes them over
   Server-Sent Events (GET /matches/:id/live/stream); if streaming isn't
   available it falls back to polling GET /matches/:id/live. The clock in
   between is interpolated locally from the server's time so every viewer
   sees the same minute.
--------------------------------------------------------- */

const POLL_MS = 4000;
const SEGMENTS = [1, 2, 3];
const eventKey = (e) => `${e.type}-${e.minute}-${e.teamId}-${e.scorerId || ""}`;

function clockLabel(minute) {
  return `${Math.min(90, Math.floor(minute))}'`;
}

/** Scoreboard + segment bar. */
function LiveScoreboard({ homeTeam, awayTeam, score, minute, segment, crowdHistory, t }) {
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

/** Newest-first event feed. */
function EventFeed({ events, match, t }) {
  const shown = [...events].reverse();
  return (
    <Card>
      <h4 className="font-bold uppercase text-xs mb-3 flex items-center gap-1.5" style={{ color: C.ink, ...font }}>
        <Radio size={13} color="#E5484D" /> {t("live.events")}
      </h4>
      {shown.length === 0 && <p className="text-sm" style={{ color: C.slate, ...font }}>{t("live.noEvents")}</p>}
      <ul className="flex flex-col gap-2 max-h-72 overflow-y-auto pr-1">
        {shown.map(e => {
          const home = e.teamId === match.homeTeamId;
          const goal = e.type === "GOAL";
          const who = e.scorer ? `${e.scorer.firstName} ${e.scorer.lastName}` : "";
          return (
            <li key={eventKey(e)} className="flex items-start gap-2.5 fl-anim-msg-in">
              <span className="text-[11px] font-bold w-8 shrink-0 text-right pt-0.5" style={{ color: C.slate, ...mono }}>{clockLabel(e.minute)}</span>
              <span className="shrink-0 w-5 text-center">{EVENT_EMOJI[e.type] || "⚽"}</span>
              <div className="min-w-0 flex-1 text-sm" style={{ color: C.ink, ...font }}>
                <span className="font-bold" style={{ color: home ? HOME_BLUE : AWAY_RED }}>{home ? match.homeTeam?.name : match.awayTeam?.name}</span>
                {" · "}
                <span className={goal ? "font-bold" : ""}>{t(`live.ev.${e.type}`)}{who && ` — ${who}`}</span>
                {e.detail === "CROWD" && <span className="ml-1.5 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-sm" style={{ background: "#FCEED2", color: C.amberDeep }}>📣 {t("live.crowdGoalTag")}</span>}
                {e.detail === "PENALTY" && goal && <span className="ml-1.5 text-[10px]" style={{ color: C.slate }}>({t("live.penalty")})</span>}
                {goal && e.assistBy && <div className="text-[11px]" style={{ color: C.slate }}>{t("live.assist", { name: `${e.assistBy.firstName} ${e.assistBy.lastName}` })}</div>}
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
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

export default function LiveMatch({ match, homeTeam, awayTeam, user, onFinished, onUserPatch, homeChoreo = [], awayChoreo = [] }) {
  const { t } = useI18n();
  const reducedMotion = useReducedMotion();
  const [muted, toggleMuted] = useSoundMuted();
  const [live, setLive] = useState(null);
  const [chat, setChat] = useState([]);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const [chantBusy, setChantBusy] = useState(false);
  const [burst, setBurst] = useState(false);
  const [goalFlash, setGoalFlash] = useState(null);
  const [celebration, setCelebration] = useState(null);
  const offsetRef = useRef(0); // serverNow - clientNow
  const seenGoals = useRef(null);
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
      finishedRef.current = true;
      playSound("fulltime");
      setTimeout(() => onFinished?.(), 2500);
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

  const events = useMemo(() => (live?.events || []).map(e => ({ ...e, id: eventKey(e) })), [live]);
  const score = live?.score || { home: 0, away: 0 };

  // Goal celebration — only for goals revealed after we started watching.
  useEffect(() => {
    const goals = events.filter(e => e.type === "GOAL");
    if (seenGoals.current === null) { seenGoals.current = new Set(goals.map(g => g.id)); return; }
    const fresh = goals.filter(g => !seenGoals.current.has(g.id));
    if (!fresh.length) return;
    fresh.forEach(g => seenGoals.current.add(g.id));
    const g = fresh[fresh.length - 1];
    setCelebration(g);
    setGoalFlash(g);
    playSound("goal");
    const tm = setTimeout(() => { setGoalFlash(null); setCelebration(null); }, 3200);
    return () => clearTimeout(tm);
  }, [events]);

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
        <LiveScoreboard homeTeam={homeTeam} awayTeam={awayTeam} score={score} minute={live.status === "PLAYED" ? 90 : minute} segment={live.segment} crowdHistory={live.crowd?.history || []} t={t} />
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

      {live.status === "PLAYED" && (
        <Card><div className="text-sm font-bold" style={{ color: C.ink, ...font }}>🏁 {t("live.fulltime")}</div></Card>
      )}
      {error && <ErrorNote>{error}</ErrorNote>}

      <div className="grid lg:grid-cols-[1.4fr_1fr] gap-4">
        <div className="flex flex-col gap-4 min-w-0">
          <div className="rounded-2xl overflow-hidden">
            <PitchReplay
              match={match}
              minute={minute}
              timeline={events}
              celebration={celebration}
              homeChoreo={homeChoreo}
              awayChoreo={awayChoreo}
              reducedMotion={reducedMotion}
            />
          </div>
          <EventFeed events={events} match={{ ...match, homeTeam, awayTeam }} t={t} />
        </div>
        <div className="flex flex-col gap-4 min-w-0">
          <CrowdPanel crowd={live.crowd} me={live.me} energy={user.energy} onChant={doChant} chantBusy={chantBusy} burst={burst} t={t} />
          <LiveChat match={match} chat={chat} side={live.me?.side} open={live.chatOpen} onSend={sendChat} t={t} />
        </div>
      </div>
    </div>
  );
}
