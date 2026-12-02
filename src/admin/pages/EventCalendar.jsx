import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDate, Time } from "@internationalized/date";
import { RiCalendarScheduleLine, RiRepeatLine, RiDeleteBinLine, RiStopCircleLine, RiAddLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Select, SelectItem } from "@/components/base/select/select";
import { NumberField } from "@/components/base/number-field/number-field";
import { TimeField } from "@/components/base/time-field/time-field";
import { DatePicker } from "@/components/base/date-picker/date-picker";
import { Modal, ModalHeader, ModalBody, ModalFooter, AlertDialog } from "@/components/base/modal/modal";
import { toast } from "@/components/base/toast/toast";
import { cx } from "@/utils/cx";
import { api } from "../../lib/api";
import { eventMeta } from "../../ui.jsx";
import { Panel, StatusBadge, EmptyState } from "../ui.jsx";
import { MonthGrid, MonthNav, startOfDay, sameDay, firstOfMonth, DAY_MS } from "../MonthGrid.jsx";

/* ---------------------------------------------------------
   ADMIN · CALENDAR — plan live-ops events ahead of time.
   Month grid of every event, click a free day to plan one, quick
   templates for the recurring ones, optional weekly repeat. Events of
   the same type may be queued as long as they don't overlap
   (events.controller createEvent).
--------------------------------------------------------- */

const STATUS = {
  ACTIVE: { label: "Activ", tone: "ok" },
  SCHEDULED: { label: "Programat", tone: "info" },
  ENDED: { label: "Încheiat", tone: "unknown" },
  CANCELLED: { label: "Anulat", tone: "critical" },
};

function nextWeekday(dow, hour = 0) {
  const d = startOfDay(new Date());
  d.setDate(d.getDate() + ((dow - d.getDay() + 7) % 7));
  d.setHours(hour);
  return d;
}

const TEMPLATES = [
  { id: "xp-weekend", label: "Weekend cu XP dublu", type: "DOUBLE_TRAINING_XP", start: () => nextWeekday(6), hours: 48, repeat: 4 },
  { id: "derby-week", label: "Săptămâna derby-urilor", type: "DERBY_WEEK", start: () => nextWeekday(1), hours: 7 * 24, repeat: 1 },
  { id: "rewards-weekend", label: "Weekend cu recompense duble", type: "DOUBLE_MATCH_REWARDS", start: () => nextWeekday(6), hours: 48, repeat: 1 },
  { id: "fast-energy", label: "Seară cu energie rapidă", type: "FAST_ENERGY_REGEN", start: () => { const d = startOfDay(new Date()); d.setHours(18); return d; }, hours: 4, repeat: 1 },
];

const fmtRange = (ev) => {
  const o = { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" };
  return `${new Date(ev.startsAt).toLocaleString("ro-RO", o)} → ${new Date(ev.endsAt).toLocaleString("ro-RO", o)}`;
};

/** A JS Date → the form's { date: CalendarDate, time: Time }. */
const toParts = (d) => ({ date: new CalendarDate(d.getFullYear(), d.getMonth() + 1, d.getDate()), time: new Time(d.getHours(), d.getMinutes()) });
const fromParts = (date, time) => new Date(date.year, date.month - 1, date.day, time?.hour ?? 0, time?.minute ?? 0);

function EventIcon({ type, className }) {
  const m = eventMeta(type);
  const Icon = m.icon;
  return (
    <span className={cx("flex size-8 shrink-0 items-center justify-center rounded-lg", className)} style={{ background: m.tint, color: m.accent }}>
      <Icon size={15} aria-hidden />
    </span>
  );
}

export default function EventCalendarPage() {
  const [month, setMonth] = useState(() => firstOfMonth());
  const [events, setEvents] = useState([]);
  const [types, setTypes] = useState([]);
  const [error, setError] = useState("");
  const [form, setForm] = useState(null); // { type, date, time, hours, repeat }
  const [selected, setSelected] = useState(null);
  const [toCancel, setToCancel] = useState(null);

  const load = useCallback(() => {
    api.listEvents().then(({ events }) => setEvents(events)).catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    load();
    api.getEventTypes().then(({ types }) => setTypes(types)).catch(() => {});
  }, [load]);

  const visible = useMemo(() => events.filter((e) => e.status !== "CANCELLED"), [events]);
  const eventsOn = (day) => {
    const s = startOfDay(day).getTime(), e = s + DAY_MS;
    return visible.filter((ev) => new Date(ev.startsAt).getTime() < e && new Date(ev.endsAt).getTime() > s);
  };
  const upcoming = visible
    .filter((e) => e.status === "SCHEDULED" || e.status === "ACTIVE")
    .sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));

  const openForm = (patch = {}) => {
    const { start, ...rest } = patch;
    setSelected(null);
    setForm({ type: types[0]?.type || "DOUBLE_TRAINING_XP", ...toParts(start || nextWeekday(6)), hours: 24, repeat: 1, ...rest });
  };

  const goToday = () => setMonth(firstOfMonth());

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" size="small" leadingIcon={RiAddLine} onClick={() => openForm()}>Planifică un eveniment</Button>
        <span className="mx-1 hidden h-5 w-px bg-border-table sm:block" />
        <span className="text-caption-1-medium text-text-tertiary">Șabloane:</span>
        {TEMPLATES.map((tpl) => {
          const m = eventMeta(tpl.type);
          const Icon = m.icon;
          return (
            <button
              key={tpl.id} type="button"
              onClick={() => openForm({ type: tpl.type, start: tpl.start(), hours: tpl.hours, repeat: tpl.repeat })}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border-table bg-background-primary-default px-2.5 py-1.5 text-caption-1-semibold text-text-primary shadow-xs outline-none hover:bg-background-primary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              <Icon size={13} style={{ color: m.accent }} aria-hidden /> {tpl.label}
              {tpl.repeat > 1 && <span className="inline-flex items-center gap-0.5 text-text-tertiary"><RiRepeatLine className="size-3" aria-hidden />×{tpl.repeat}</span>}
            </button>
          );
        })}
      </div>

      {error && <div role="alert" className="rounded-xl border border-border-error-default bg-background-tertiary-error px-4 py-3 text-body-2-medium text-text-error-primary">{error}</div>}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel>
          <div className="flex flex-col gap-3">
            <MonthNav month={month} onChange={setMonth} onToday={goToday} />
            <MonthGrid
              month={month}
              onDayPress={(d) => openForm({ start: startOfDay(d) })}
              isDayDisabled={(d) => startOfDay(d) < startOfDay(new Date())}
              renderDay={(day) => {
                const list = eventsOn(day);
                return (
                  <>
                    {list.slice(0, 3).map((ev) => {
                      const m = eventMeta(ev.type);
                      const startsHere = sameDay(ev.startsAt, day);
                      return (
                        <button
                          key={ev.id} type="button"
                          onClick={(e) => { e.stopPropagation(); setForm(null); setSelected(ev); }}
                          onKeyDown={(e) => e.stopPropagation()}
                          title={`${m.label} · ${fmtRange(ev)}`}
                          className={cx("cursor-pointer truncate rounded-[4px] px-1 py-0.5 text-start text-[10px] font-semibold leading-tight outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring", startsHere && "border-s-[3px]", ev.status === "ENDED" && "opacity-55")}
                          style={{ background: m.tint, color: m.accent, borderColor: m.accent }}
                        >
                          {startsHere ? m.label : "↳"}
                        </button>
                      );
                    })}
                    {list.length > 3 && <span className="text-[10px] text-text-tertiary">+{list.length - 3}</span>}
                  </>
                );
              }}
            />
            <p className="text-caption-1-regular text-text-tertiary">Apasă pe o zi ca să planifici un eveniment; apasă pe un eveniment pentru detalii.</p>
          </div>
        </Panel>

        <div className="flex min-w-0 flex-col gap-5">
          {selected && (
            <Panel
              title={eventMeta(selected.type).label}
              description={fmtRange(selected)}
              actions={<StatusBadge tone={STATUS[selected.status]?.tone}>{STATUS[selected.status]?.label || selected.status}</StatusBadge>}
            >
              <div className="flex flex-wrap gap-2">
                {(selected.status === "SCHEDULED" || selected.status === "ACTIVE") && (
                  <Button variant="danger" size="small" leadingIcon={selected.status === "ACTIVE" ? RiStopCircleLine : RiDeleteBinLine} onClick={() => setToCancel(selected)}>
                    {selected.status === "ACTIVE" ? "Oprește" : "Anulează"}
                  </Button>
                )}
                <Button variant="ghost" size="small" onClick={() => setSelected(null)}>Închide</Button>
              </div>
            </Panel>
          )}

          <Panel title="Următoarele evenimente" description={upcoming.length ? `${upcoming.length} active sau programate` : undefined} bodyClassName="px-2 pb-2">
            {upcoming.length === 0 ? <EmptyState>Nimic programat. Folosește un șablon de mai sus.</EmptyState> : (
              <ul className="flex flex-col">
                {upcoming.map((ev) => (
                  <li key={ev.id} className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-background-secondary-default">
                    <EventIcon type={ev.type} />
                    <button type="button" onClick={() => setSelected(ev)} className="min-w-0 flex-1 cursor-pointer text-start outline-none focus-visible:underline">
                      <div className="truncate text-body-2-medium text-text-primary">{eventMeta(ev.type).label}</div>
                      <div className="truncate text-caption-1-regular tabular-nums text-text-tertiary">{fmtRange(ev)}</div>
                    </button>
                    <StatusBadge tone={STATUS[ev.status]?.tone}>{STATUS[ev.status]?.label}</StatusBadge>
                    <Button variant="ghost" size="xs" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Anulează ${eventMeta(ev.type).label}`} onClick={() => setToCancel(ev)} />
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      <PlanModal form={form} setForm={setForm} types={types} onDone={load} />

      <AlertDialog
        isOpen={!!toCancel}
        onOpenChange={(o) => { if (!o) setToCancel(null); }}
        title={toCancel ? `${toCancel.status === "ACTIVE" ? "Oprești" : "Anulezi"} „${eventMeta(toCancel.type).label}”?` : ""}
        description={toCancel ? fmtRange(toCancel) : ""}
        confirmLabel={toCancel?.status === "ACTIVE" ? "Oprește" : "Anulează evenimentul"}
        cancelLabel="Renunță"
        onConfirm={async () => {
          try {
            await api.cancelEvent(toCancel.id);
            toast("Evenimentul a fost anulat", { status: "success", description: eventMeta(toCancel.type).label });
            if (selected?.id === toCancel.id) setSelected(null);
            load();
          } catch (e) {
            toast("Anularea a eșuat", { status: "error", description: e.message });
            throw e;
          }
        }}
      />
    </div>
  );
}

function PlanModal({ form, setForm, types, onDone }) {
  const [busy, setBusy] = useState(false);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const repeat = Math.max(1, Number.isFinite(form?.repeat) ? form.repeat : 1);
  const valid = form && form.date && form.time && form.hours > 0;
  const blurb = form && types.find((tp) => tp.type === form.type)?.blurb;

  const create = async () => {
    setBusy(true);
    const base = fromParts(form.date, form.time);
    const results = [];
    for (let i = 0; i < repeat; i++) {
      const start = new Date(base.getTime() + i * 7 * DAY_MS);
      try {
        await api.createEvent({ type: form.type, startsAt: start.toISOString(), durationMinutes: Math.round(form.hours * 60) });
        results.push({ ok: true, start });
      } catch (e) {
        results.push({ ok: false, start, error: e.message });
      }
    }
    setBusy(false);
    const okN = results.filter((r) => r.ok).length;
    const failed = results.filter((r) => !r.ok);
    if (failed.length) {
      toast(`${okN} programate, ${failed.length} respinse`, {
        status: okN ? "information" : "error",
        duration: 10000,
        description: failed.map((f) => `${f.start.toLocaleDateString("ro-RO")}: ${f.error}`).join(" · "),
      });
    } else {
      toast(okN === 1 ? "Eveniment programat" : `${okN} evenimente programate`, { status: "success", description: eventMeta(form.type).label });
    }
    if (okN) { setForm(null); onDone(); }
  };

  return (
    <Modal isOpen={!!form} onOpenChange={(o) => { if (!o) setForm(null); }} size="md" aria-label="Planifică un eveniment">
      {form && (
        <>
          <ModalHeader title="Planifică un eveniment" description="Ora e cea locală a ta." icon={RiCalendarScheduleLine} />
          <ModalBody>
            <div className="flex flex-col gap-4">
              <Select label="Tip" selectedKey={form.type} onSelectionChange={(k) => set({ type: String(k) })}>
                {types.map((tp) => <SelectItem key={tp.type} id={tp.type}>{tp.label}</SelectItem>)}
              </Select>
              {blurb && <p className="-mt-2 text-caption-1-regular text-text-tertiary">{blurb}</p>}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <span className="text-body-2-medium text-text-secondary">Data începerii</span>
                  <DatePicker aria-label="Data începerii" value={form.date} onChange={(d) => set({ date: d })} />
                </div>
                <TimeField label="Ora" hourCycle={24} value={form.time} onChange={(t) => set({ time: t })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <NumberField label="Durată (ore)" minValue={1} maxValue={720} value={form.hours} onChange={(v) => set({ hours: v })} />
                <NumberField label="Repetă săptămânal (de câte ori)" minValue={1} maxValue={12} value={form.repeat} onChange={(v) => set({ repeat: v })} />
              </div>
            </div>
          </ModalBody>
          <ModalFooter>
            <Button variant="secondary" onClick={() => setForm(null)} disabled={busy}>Renunță</Button>
            <Button variant="primary" leadingIcon={RiCalendarScheduleLine} onClick={create} disabled={busy || !valid}>
              {busy ? "Se programează…" : repeat > 1 ? `Programează ×${repeat}` : "Programează"}
            </Button>
          </ModalFooter>
        </>
      )}
    </Modal>
  );
}
