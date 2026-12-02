import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, CalendarPlus, X, Repeat, Trash2 } from "lucide-react";
import { api } from "./lib/api";
import { C, font, mono, Card, SectionTitle, PrimaryButton, GhostButton, ErrorNote, SuccessNote, eventMeta } from "./ui.jsx";

/* ---------------------------------------------------------
   ADMIN · CALENDAR — plan live-ops events ahead of time.
   Month grid of every event (scheduled / active / ended),
   click a day to plan one, quick templates for the recurring
   ones (double-XP weekends, derby week), optional weekly repeat.
   Events of the same type may be queued as long as they don't
   overlap (events.controller createEvent).
--------------------------------------------------------- */

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ["Lu", "Ma", "Mi", "Jo", "Vi", "Sâ", "Du"];
const STATUS_STYLE = {
  ACTIVE: { label: "Activ", bg: "#E4F1E9", color: C.turf },
  SCHEDULED: { label: "Programat", bg: "#E3ECF9", color: "#2E6BC6" },
  ENDED: { label: "Încheiat", bg: "#EEF0ED", color: C.slate },
  CANCELLED: { label: "Anulat", bg: "#F6E1DF", color: C.red },
};

const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const sameDay = (a, b) => startOfDay(a).getTime() === startOfDay(b).getTime();
/** Next date (from today, inclusive) falling on JS weekday `dow` (0 = Sunday). */
function nextWeekday(dow) {
  const d = startOfDay(new Date());
  d.setDate(d.getDate() + ((dow - d.getDay() + 7) % 7));
  return d;
}
/** "YYYY-MM-DDTHH:mm" in local time, for <input type="datetime-local">. */
function toLocalInput(d) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

const TEMPLATES = [
  { id: "xp-weekend", label: "Weekend cu XP dublu", type: "DOUBLE_TRAINING_XP", start: () => nextWeekday(6), hours: 48, repeat: 4 },
  { id: "derby-week", label: "Săptămâna derby-urilor", type: "DERBY_WEEK", start: () => nextWeekday(1), hours: 7 * 24, repeat: 1 },
  { id: "rewards-weekend", label: "Weekend cu recompense duble", type: "DOUBLE_MATCH_REWARDS", start: () => nextWeekday(6), hours: 48, repeat: 1 },
  { id: "fast-energy", label: "Seară cu energie rapidă", type: "FAST_ENERGY_REGEN", start: () => { const d = startOfDay(new Date()); d.setHours(18); return d; }, hours: 4, repeat: 1 },
];

export default function AdminCalendar() {
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [events, setEvents] = useState([]);
  const [types, setTypes] = useState([]);
  const [msg, setMsg] = useState(null);
  const [form, setForm] = useState(null); // { type, startAt, hours, repeat }
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState(null);

  const load = useCallback(() => {
    api.listEvents().then(({ events }) => setEvents(events)).catch(e => setMsg({ ok: false, text: e.message }));
  }, []);
  useEffect(() => {
    load();
    api.getEventTypes().then(({ types }) => setTypes(types)).catch(() => {});
  }, [load]);

  // 6-week grid starting on the Monday on/before the 1st.
  const cells = useMemo(() => {
    const first = new Date(month);
    const offset = (first.getDay() + 6) % 7;
    const start = new Date(first.getTime() - offset * DAY_MS);
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  }, [month]);

  const visible = events.filter(e => e.status !== "CANCELLED");
  const eventsOn = (day) => {
    const s = startOfDay(day).getTime();
    const e = s + DAY_MS;
    return visible.filter(ev => new Date(ev.startsAt).getTime() < e && new Date(ev.endsAt).getTime() > s);
  };
  const upcoming = visible
    .filter(e => e.status === "SCHEDULED" || e.status === "ACTIVE")
    .sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));

  const openForm = (patch) => {
    setSelected(null);
    setMsg(null);
    setForm({ type: types[0]?.type || "DOUBLE_TRAINING_XP", startAt: toLocalInput(nextWeekday(6)), hours: 24, repeat: 1, ...patch });
  };

  const create = async () => {
    setBusy(true); setMsg(null);
    const base = new Date(form.startAt);
    const results = [];
    for (let i = 0; i < Math.max(1, Number(form.repeat) || 1); i++) {
      const start = new Date(base.getTime() + i * 7 * DAY_MS);
      try {
        await api.createEvent({ type: form.type, startsAt: start.toISOString(), durationMinutes: Math.round(Number(form.hours) * 60) });
        results.push({ ok: true, start });
      } catch (e) {
        results.push({ ok: false, start, error: e.message });
      }
    }
    setBusy(false);
    const okN = results.filter(r => r.ok).length;
    const failed = results.filter(r => !r.ok);
    setMsg(failed.length
      ? { ok: okN > 0, text: `${okN} programate, ${failed.length} respinse: ${failed.map(f => `${f.start.toLocaleDateString("ro-RO")} — ${f.error}`).join("; ")}` }
      : { ok: true, text: `${okN} ${okN === 1 ? "eveniment programat" : "evenimente programate"}.` });
    if (okN) { setForm(null); load(); }
  };

  const cancel = async (ev) => {
    if (!window.confirm(`Anulezi „${eventMeta(ev.type).label}”?`)) return;
    try { await api.cancelEvent(ev.id); setSelected(null); load(); }
    catch (e) { setMsg({ ok: false, text: e.message }); }
  };

  const today = new Date();
  const monthLabel = month.toLocaleDateString("ro-RO", { month: "long", year: "numeric" });

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <SectionTitle title="Șabloane rapide" />
        <div className="flex flex-wrap gap-2">
          {TEMPLATES.map(tpl => {
            const meta = eventMeta(tpl.type);
            const Icon = meta.icon;
            return (
              <button key={tpl.id}
                onClick={() => openForm({ type: tpl.type, startAt: toLocalInput(tpl.start()), hours: tpl.hours, repeat: tpl.repeat })}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold"
                style={{ background: meta.tint, color: meta.accent, border: `1px solid ${meta.accent}33`, ...font }}>
                <Icon size={14} /> {tpl.label}{tpl.repeat > 1 && <span className="inline-flex items-center gap-0.5 opacity-80"><Repeat size={11} />×{tpl.repeat}</span>}
              </button>
            );
          })}
        </div>
      </Card>

      {msg && (msg.ok ? <SuccessNote>{msg.text}</SuccessNote> : <ErrorNote>{msg.text}</ErrorNote>)}

      {form && (
        <Card>
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-bold uppercase" style={{ color: C.ink, ...font }}>Planifică un eveniment</h4>
            <button onClick={() => setForm(null)} className="p-1" style={{ color: C.slate }} aria-label="Închide"><X size={16} /></button>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: C.slate, ...font }}>
              Tip
              <select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))} className="px-2 py-2 rounded-lg text-sm" style={{ border: `1px solid ${C.line}`, color: C.ink }}>
                {types.map(tp => <option key={tp.type} value={tp.type}>{tp.label}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: C.slate, ...font }}>
              Început (ora ta locală)
              <input type="datetime-local" value={form.startAt} onChange={e => setForm(f => ({ ...f, startAt: e.target.value }))} className="px-2 py-2 rounded-lg text-sm" style={{ border: `1px solid ${C.line}`, color: C.ink }} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: C.slate, ...font }}>
              Durată (ore)
              <input type="number" min="1" max="720" value={form.hours} onChange={e => setForm(f => ({ ...f, hours: e.target.value }))} className="px-2 py-2 rounded-lg text-sm" style={{ border: `1px solid ${C.line}`, color: C.ink, ...mono }} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: C.slate, ...font }}>
              Repetă săptămânal (de câte ori)
              <input type="number" min="1" max="12" value={form.repeat} onChange={e => setForm(f => ({ ...f, repeat: e.target.value }))} className="px-2 py-2 rounded-lg text-sm" style={{ border: `1px solid ${C.line}`, color: C.ink, ...mono }} />
            </label>
          </div>
          {types.find(tp => tp.type === form.type)?.blurb && (
            <p className="text-xs mt-3" style={{ color: C.slate, ...font }}>{types.find(tp => tp.type === form.type).blurb}</p>
          )}
          <div className="flex items-center gap-2 mt-4">
            <PrimaryButton onClick={create} disabled={busy || !form.startAt || !(Number(form.hours) > 0)}>
              <span className="inline-flex items-center gap-1.5"><CalendarPlus size={14} /> {busy ? "Se programează…" : Number(form.repeat) > 1 ? `Programează ×${form.repeat}` : "Programează"}</span>
            </PrimaryButton>
            <GhostButton onClick={() => setForm(null)}>Renunță</GhostButton>
          </div>
        </Card>
      )}

      <Card>
        <div className="flex items-center justify-between mb-3">
          <button onClick={() => setMonth(m => new Date(m.getFullYear(), m.getMonth() - 1, 1))} className="p-1.5 rounded-lg" style={{ border: `1px solid ${C.line}` }} aria-label="Luna anterioară"><ChevronLeft size={16} /></button>
          <h3 className="text-base font-bold capitalize" style={{ color: C.ink, ...font }}>{monthLabel}</h3>
          <button onClick={() => setMonth(m => new Date(m.getFullYear(), m.getMonth() + 1, 1))} className="p-1.5 rounded-lg" style={{ border: `1px solid ${C.line}` }} aria-label="Luna următoare"><ChevronRight size={16} /></button>
        </div>
        <div className="grid grid-cols-7 gap-px rounded-lg overflow-hidden" style={{ background: C.line }}>
          {WEEKDAYS.map(d => <div key={d} className="text-center text-[10px] font-bold uppercase py-1.5" style={{ background: "#F7F8F6", color: C.slate, ...font }}>{d}</div>)}
          {cells.map(day => {
            const inMonth = day.getMonth() === month.getMonth();
            const isToday = sameDay(day, today);
            const dayEvents = eventsOn(day);
            const past = startOfDay(day) < startOfDay(today);
            return (
              <div
                key={day.toISOString()}
                role="button"
                tabIndex={0}
                onClick={() => !past && openForm({ startAt: toLocalInput(startOfDay(day)) })}
                onKeyDown={(e) => { if (!past && (e.key === "Enter" || e.key === " ")) openForm({ startAt: toLocalInput(startOfDay(day)) }); }}
                className="min-h-[76px] p-1 flex flex-col gap-0.5 text-left"
                style={{ background: inMonth ? C.paper : "#FAFBF9", cursor: past ? "default" : "pointer" }}
              >
                <span className="text-[11px] font-bold self-end w-5 h-5 flex items-center justify-center rounded-full"
                  style={{ color: isToday ? "#fff" : inMonth ? C.ink : C.mist, background: isToday ? C.turf : "transparent", ...mono }}>
                  {day.getDate()}
                </span>
                {dayEvents.slice(0, 3).map(ev => {
                  const meta = eventMeta(ev.type);
                  const startsHere = sameDay(ev.startsAt, day);
                  return (
                    <button key={ev.id}
                      onClick={(e) => { e.stopPropagation(); setForm(null); setSelected(ev); }}
                      className="text-[9px] font-bold truncate px-1 py-0.5 rounded-sm text-left"
                      title={`${meta.label} · ${new Date(ev.startsAt).toLocaleString("ro-RO")} → ${new Date(ev.endsAt).toLocaleString("ro-RO")}`}
                      style={{ background: meta.tint, color: meta.accent, opacity: ev.status === "ENDED" ? 0.55 : 1, borderLeft: startsHere ? `3px solid ${meta.accent}` : "none", ...font }}>
                      {startsHere ? meta.label : "↳"}
                    </button>
                  );
                })}
                {dayEvents.length > 3 && <span className="text-[9px]" style={{ color: C.slate, ...font }}>+{dayEvents.length - 3}</span>}
              </div>
            );
          })}
        </div>
        <p className="text-[11px] mt-2" style={{ color: C.mist, ...font }}>Apasă pe o zi ca să planifici un eveniment; apasă pe un eveniment pentru detalii.</p>
      </Card>

      {selected && (
        <Card>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-sm font-bold" style={{ color: C.ink, ...font }}>{eventMeta(selected.type).label}</span>
                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-sm" style={{ background: STATUS_STYLE[selected.status]?.bg, color: STATUS_STYLE[selected.status]?.color, ...font }}>{STATUS_STYLE[selected.status]?.label || selected.status}</span>
              </div>
              <div className="text-xs" style={{ color: C.slate, ...mono }}>{new Date(selected.startsAt).toLocaleString("ro-RO")} → {new Date(selected.endsAt).toLocaleString("ro-RO")}</div>
            </div>
            <div className="flex items-center gap-2">
              {(selected.status === "SCHEDULED" || selected.status === "ACTIVE") && (
                <button onClick={() => cancel(selected)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold" style={{ border: `1px solid ${C.red}55`, color: C.red, ...font }}>
                  <Trash2 size={12} /> {selected.status === "ACTIVE" ? "Oprește" : "Anulează"}
                </button>
              )}
              <button onClick={() => setSelected(null)} className="p-1" style={{ color: C.slate }} aria-label="Închide"><X size={16} /></button>
            </div>
          </div>
        </Card>
      )}

      <Card>
        <SectionTitle title="Următoarele evenimente" />
        {upcoming.length === 0 && <p className="text-sm" style={{ color: C.slate, ...font }}>Nimic programat. Folosește un șablon de mai sus.</p>}
        <div className="flex flex-col">
          {upcoming.map(ev => {
            const meta = eventMeta(ev.type);
            const Icon = meta.icon;
            const st = STATUS_STYLE[ev.status];
            return (
              <div key={ev.id} className="flex items-center gap-3 py-2" style={{ borderTop: `1px solid ${C.line}` }}>
                <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0" style={{ background: meta.tint, color: meta.accent }}><Icon size={14} /></span>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold truncate" style={{ color: C.ink, ...font }}>{meta.label}</div>
                  <div className="text-[11px]" style={{ color: C.slate, ...mono }}>{new Date(ev.startsAt).toLocaleString("ro-RO", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} → {new Date(ev.endsAt).toLocaleString("ro-RO", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</div>
                </div>
                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-sm" style={{ background: st?.bg, color: st?.color, ...font }}>{st?.label}</span>
                <button onClick={() => cancel(ev)} className="p-1.5 rounded-sm" style={{ color: C.red }} aria-label="Anulează"><Trash2 size={13} /></button>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
