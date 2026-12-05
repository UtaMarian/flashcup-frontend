import { useState, useEffect } from "react";
import { ArrowUpRight, Sparkles, Clock } from "lucide-react";
import { setVisibleInterval } from "../../lib/poll";
import { api } from "../../lib/api";
import { C, font, mono, useCountdown, eventMeta, eventLabel, eventLinkLabel } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";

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
export function EventCoverHeader({ event, height = 132, compact = false, showLink = true, onGo }) {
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

export function EventsBanner({ page }) {
  const { t } = useI18n();
  const [events, setEvents] = useState([]);
  useEffect(() => {
    let alive = true;
    const load = () => api.getActiveEvents().then(({ events }) => { if (alive) setEvents(events || []); }).catch(() => {});
    load();
    const stopPoll = setVisibleInterval(load, 60000);
    return () => { alive = false; stopPoll(); };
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
export function DashboardEvents({ setPage }) {
  const { t } = useI18n();
  const [events, setEvents] = useState([]);
  useEffect(() => {
    let alive = true;
    const load = () => api.getActiveEvents().then(({ events }) => { if (alive) setEvents(events || []); }).catch(() => {});
    load();
    const stopPoll = setVisibleInterval(load, 60000);
    return () => { alive = false; stopPoll(); };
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
