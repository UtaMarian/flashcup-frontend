import { useCallback, useEffect, useRef, useState } from "react";
import { Mic } from "lucide-react";
import { C, font, mono, HOME_BLUE, AWAY_RED } from "../../../ui.jsx";
import { EVENT_EMOJI } from "./commentary.js";

/* ---------------------------------------------------------
   Narrator — plays stories (see commentary.js) beat by beat.
   Stories already reached when the viewer opens the match are shown
   whole at once; anything revealed afterwards is queued and told line
   by line, with the suspense pause before the outcome. A backlog (a
   slow connection catching up several events in one update) is told
   faster, and filler lines behind real events are skipped straight
   to the end so the commentary never drifts far behind the clock.
--------------------------------------------------------- */

const isEvent = (s) => s.kind === "event";

export function useNarration(stories, ready, { onClimax } = {}) {
  const [progress, setProgress] = useState({}); // story id -> beats shown
  const [activeId, setActiveId] = useState(null);
  const [waiting, setWaiting] = useState(false); // a next beat is on its way
  const known = useRef(null);
  const queue = useRef([]);
  const busy = useRef(false);
  const timer = useRef(null);
  const climaxRef = useRef(onClimax);
  climaxRef.current = onClimax;

  const run = useCallback(() => {
    if (busy.current) return;
    const story = queue.current.shift();
    if (!story) { setActiveId(null); setWaiting(false); return; }
    busy.current = true;

    if (!isEvent(story) && queue.current.some(isEvent)) {
      // A filler / marker with real events waiting behind it: no time to dwell.
      setProgress(p => ({ ...p, [story.id]: story.beats.length }));
      busy.current = false;
      run();
      return;
    }

    setActiveId(story.id);
    let shown = 0;
    const next = () => {
      shown++;
      setProgress(p => ({ ...p, [story.id]: shown }));
      if (shown >= story.beats.length) {
        setWaiting(false);
        if (story.goal) climaxRef.current?.(story);
        const rest = !isEvent(story) ? 250 : queue.current.length ? 700 : 1500;
        timer.current = setTimeout(() => { busy.current = false; run(); }, rest);
        return;
      }
      setWaiting(true);
      const backlog = queue.current.filter(isEvent).length;
      const speed = backlog >= 2 ? 0.4 : backlog === 1 ? 0.7 : 1;
      timer.current = setTimeout(next, story.beats[shown].pause * speed);
    };
    next();
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (known.current === null) {
      known.current = new Set(stories.map(s => s.id));
      setProgress(Object.fromEntries(stories.map(s => [s.id, s.beats.length])));
      return;
    }
    const fresh = stories.filter(s => !known.current.has(s.id));
    if (!fresh.length) return;
    fresh.forEach(s => known.current.add(s.id));
    queue.current.push(...fresh);
    queue.current.sort((a, b) => a.minute - b.minute);
    run();
  }, [stories, ready, run]);

  useEffect(() => () => { clearTimeout(timer.current); busy.current = false; }, []);

  const done = (id) => {
    const s = stories.find(x => x.id === id);
    return !!s && (progress[id] || 0) >= s.beats.length;
  };
  const idle = !activeId && queue.current.length === 0;
  return { progress, activeId, waiting, done, idle };
}

function TypingDots() {
  return (
    <span className="inline-flex gap-1 ml-1 align-middle" aria-hidden>
      {[0, 1, 2].map(i => (
        <span key={i} className="fl-live-dot inline-block w-1.5 h-1.5 rounded-full" style={{ background: C.mist, animationDelay: `${i * 0.2}s` }} />
      ))}
    </span>
  );
}

const sideColor = (s) => (s.side === "home" ? HOME_BLUE : s.side === "away" ? AWAY_RED : C.mist);
const minuteLabel = (m) => `${Math.min(90, Math.max(0, Math.floor(m)))}'`;

function storyIcon(s) {
  if (s.kind === "event") return s.crowd ? "📣" : EVENT_EMOJI[s.type] || "•";
  if (s.id === "kickoff" || s.id === "halftime" || s.id === "fulltime") return "⏱️";
  return "🎙️";
}

/** The line on air right now: big, beat by beat, with the suspense dots. */
function Spotlight({ story, shown, live, waiting, teamName }) {
  const complete = shown >= story.beats.length;
  const goalNow = story.goal && complete;
  const bg = goalNow
    ? (story.crowd ? `linear-gradient(135deg, ${C.amber}, #FFD98A)` : "linear-gradient(135deg, #FFF4D6, #FFE3A3)")
    : story.tone === "red" && complete ? "#FDE8E6" : C.paper;
  return (
    <div
      className="relative rounded-xl p-4 min-h-[148px] flex flex-col transition-colors duration-500"
      style={{ background: bg, border: `1px solid ${goalNow ? C.amberDeep : C.line}`, borderLeft: `4px solid ${sideColor(story)}` }}
    >
      <div className="flex items-center gap-2 mb-2 text-[11px] font-bold uppercase tracking-wide" style={{ color: C.slate, ...font }}>
        <span className="px-1.5 py-0.5 rounded-sm" style={{ background: C.ink, color: C.chalk, ...mono }}>{minuteLabel(story.minute)}</span>
        <span>{storyIcon(story)}</span>
        {teamName && <span style={{ color: sideColor(story) }}>{teamName}</span>}
        {live && !complete && <span className="ml-auto inline-flex items-center gap-1" style={{ color: "#E5484D" }}><span className="fl-live-dot w-1.5 h-1.5 rounded-full" style={{ background: "#E5484D" }} />LIVE</span>}
      </div>
      <div className="flex flex-col gap-1.5" aria-live="polite">
        {story.beats.slice(0, shown).map((b, i) => {
          const last = i === shown - 1;
          const climax = last && complete && story.kind === "event";
          return (
            <p
              key={i}
              className={`leading-snug fl-anim-msg-in ${climax ? "text-xl sm:text-2xl font-black" : last ? "text-base sm:text-lg font-bold" : "text-sm"}`}
              style={{ color: last ? C.ink : C.slate, ...font }}
            >
              {b.text}
            </p>
          );
        })}
        {waiting && !complete && <TypingDots />}
      </div>
    </div>
  );
}

/**
 * The broadcast's text commentary: the line on air on top, the story so far
 * below it (newest first).
 */
export default function LiveCommentary({ stories, narration, names, live, t }) {
  const { progress, activeId, waiting } = narration;
  const shown = stories.filter(s => (progress[s.id] || 0) > 0);
  const onAir = (activeId && shown.find(s => s.id === activeId)) || shown[shown.length - 1];
  const past = shown.filter(s => s !== onAir).reverse();

  return (
    <div className="rounded-2xl p-4" style={{ background: C.chalk, border: `1px solid ${C.line}` }}>
      <h4 className="font-bold uppercase text-xs mb-3 flex items-center gap-1.5" style={{ color: C.ink, ...font }}>
        <Mic size={13} color="#E5484D" /> {t("live.commentary")}
      </h4>
      {onAir ? (
        <Spotlight story={onAir} shown={progress[onAir.id] || 0} live={live} waiting={waiting && onAir.id === activeId} teamName={names[onAir.side]} />
      ) : (
        <div className="rounded-xl p-4 min-h-[148px] text-sm" style={{ background: C.paper, color: C.slate, ...font }}>{t("live.noEvents")}</div>
      )}
      {past.length > 0 && (
        <ul className="mt-3 flex flex-col max-h-96 overflow-y-auto pr-1">
          {past.map(s => {
            const filler = s.tone === "filler" || s.kind === "marker";
            return (
              <li key={s.id} className="flex items-start gap-2.5 py-2 fl-anim-msg-in" style={{ borderTop: `1px solid ${C.line}` }}>
                <span className="text-[11px] font-bold w-8 shrink-0 text-right pt-0.5" style={{ color: C.slate, ...mono }}>{minuteLabel(s.minute)}</span>
                <span className="shrink-0 w-5 text-center">{storyIcon(s)}</span>
                <p
                  className={`min-w-0 flex-1 text-sm leading-snug ${s.goal ? "font-bold" : ""}`}
                  style={{ color: filler ? C.slate : C.ink, borderLeft: filler ? "none" : `3px solid ${sideColor(s)}`, paddingLeft: filler ? 0 : 8, ...font }}
                >
                  {s.beats.slice(0, progress[s.id]).map(b => b.text).join(" ")}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
