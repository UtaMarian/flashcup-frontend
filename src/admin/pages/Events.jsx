import React, { useCallback, useEffect, useState } from "react";
import { CalendarDate, Time } from "@internationalized/date";
import { RiFlashlightLine, RiTimeLine, RiStopCircleLine, RiCalendarLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Select, SelectItem } from "@/components/base/select/select";
import { NumberField } from "@/components/base/number-field/number-field";
import { Textarea } from "@/components/base/textarea/textarea";
import { DatePicker } from "@/components/base/date-picker/date-picker";
import { TimeField } from "@/components/base/time-field/time-field";
import { SwitchCard } from "@/components/base/switch/switch-card";
import { AlertDialog } from "@/components/base/modal/modal";
import { toast } from "@/components/base/toast/toast";
import { api } from "../../lib/api";
import { setVisibleInterval } from "../../lib/poll";
import { eventMeta, useCountdown } from "../../ui.jsx";
import { Panel, StatusBadge, EmptyState, ErrorBanner } from "../ui.jsx";

/* ---------------------------------------------------------
   ADMIN · EVENIMENTE — start a timed game event now (or at a set time)
   with its JSON config, extend / stop the running ones, see the past ones.
   Planning weeks ahead lives in Calendar.
--------------------------------------------------------- */

const STATUS = {
  SCHEDULED: { label: "Programat", tone: "info" },
  ACTIVE: { label: "Activ", tone: "ok" },
  ENDED: { label: "Încheiat", tone: "unknown" },
  CANCELLED: { label: "Anulat", tone: "critical" },
};

function EventIcon({ type }) {
  const m = eventMeta(type);
  const Icon = m.icon;
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl" style={{ background: m.tint, color: m.accent }}>
      <Icon size={16} aria-hidden />
    </span>
  );
}

function LiveRow({ ev, onExtend, onStop }) {
  const m = eventMeta(ev.type);
  const cd = useCountdown(ev.status === "SCHEDULED" ? null : ev.endsAt);
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <EventIcon type={ev.type} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-body-2-semibold text-text-primary">{m.label}</div>
        <div className="inline-flex items-center gap-1 text-caption-1-regular tabular-nums text-text-tertiary">
          <RiTimeLine className="size-3.5" aria-hidden />
          {ev.status === "SCHEDULED" ? `Începe ${new Date(ev.startsAt).toLocaleString("ro-RO")}` : `Se termină în ${cd.label}`}
        </div>
      </div>
      <StatusBadge tone={STATUS[ev.status]?.tone}>{STATUS[ev.status]?.label || ev.status}</StatusBadge>
      <div className="flex items-center gap-1.5">
        <Button variant="secondary" size="xs" onClick={() => onExtend(ev, 30)}>+30m</Button>
        <Button variant="secondary" size="xs" onClick={() => onExtend(ev, 60)}>+1h</Button>
        <Button variant="danger" size="xs" leadingIcon={RiStopCircleLine} onClick={() => onStop(ev)}>Oprește</Button>
      </div>
    </li>
  );
}

const nowParts = () => {
  const d = new Date();
  return { date: new CalendarDate(d.getFullYear(), d.getMonth() + 1, d.getDate()), time: new Time(Math.min(23, d.getHours() + 1), 0) };
};

export default function EventsPage() {
  const [types, setTypes] = useState([]);
  const [events, setEvents] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [toStop, setToStop] = useState(null);

  const [type, setType] = useState(null);
  const [hours, setHours] = useState(3);
  const [minutes, setMinutes] = useState(0);
  const [later, setLater] = useState(false);
  const [when, setWhen] = useState(nowParts);
  const [configText, setConfigText] = useState("{}");

  const load = useCallback(() => {
    api.listEvents().then(({ events }) => setEvents(events)).catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    api.getEventTypes().then(({ types }) => setTypes(types)).catch((e) => setError(e.message));
    load();
    return setVisibleInterval(load, 20000);
  }, [load]);

  const selectedType = types.find((t) => t.type === type);
  const chooseType = (val) => {
    setType(val);
    const t = types.find((x) => x.type === val);
    setConfigText(t ? JSON.stringify(t.defaults, null, 2) : "{}");
  };
  const duration = (Number.isFinite(hours) ? hours : 0) * 60 + (Number.isFinite(minutes) ? minutes : 0);
  let configError = "";
  try { JSON.parse(configText || "{}"); } catch { configError = "JSON invalid"; }

  const create = async () => {
    setBusy(true);
    try {
      const startsAt = later && when.date && when.time
        ? new Date(when.date.year, when.date.month - 1, when.date.day, when.time.hour, when.time.minute).toISOString()
        : undefined;
      await api.createEvent({ type, durationMinutes: duration, startsAt, config: JSON.parse(configText || "{}") });
      toast(later ? "Eveniment programat" : "Eveniment pornit", { status: "success", description: eventMeta(type).label });
      setType(null); setConfigText("{}"); setHours(3); setMinutes(0); setLater(false);
      load();
    } catch (e) {
      toast("Evenimentul nu a pornit", { status: "error", description: e.message });
    } finally { setBusy(false); }
  };

  const extend = async (ev, mins) => {
    try {
      await api.updateEvent(ev.id, { endsAt: new Date(new Date(ev.endsAt).getTime() + mins * 60000).toISOString() });
      toast(`Prelungit cu ${mins >= 60 ? `${mins / 60}h` : `${mins} min`}`, { status: "success", description: eventMeta(ev.type).label });
      load();
    } catch (e) { toast("Prelungirea a eșuat", { status: "error", description: e.message }); }
  };

  const stop = async () => {
    try { await api.cancelEvent(toStop.id); toast("Eveniment oprit", { status: "success", description: eventMeta(toStop.type).label }); load(); }
    catch (e) { toast("Oprirea a eșuat", { status: "error", description: e.message }); throw e; }
  };

  const live = events.filter((e) => e.status === "ACTIVE" || e.status === "SCHEDULED");
  const past = events.filter((e) => e.status === "ENDED" || e.status === "CANCELLED").slice(0, 12);

  return (
    <div className="flex flex-col gap-5">
      <ErrorBanner>{error}</ErrorBanner>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel title="Pornește un eveniment" description="Un singur eveniment activ sau programat per tip. Pentru planificare pe săptămâni, folosește Calendarul.">
          <div className="flex flex-col gap-4">
            <Select label="Tip eveniment" placeholder="Alege un tip…" selectedKey={type} onSelectionChange={(k) => chooseType(String(k))}>
              {types.map((t) => <SelectItem key={t.type} id={t.type}>{t.label}</SelectItem>)}
            </Select>
            {selectedType?.blurb && <p className="-mt-2 text-caption-1-regular text-text-tertiary">{selectedType.blurb}</p>}

            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Ore" minValue={0} value={hours} onChange={setHours} />
              <NumberField label="Minute" minValue={0} maxValue={59} value={minutes} onChange={setMinutes} />
            </div>

            <SwitchCard title="Programează pentru mai târziu" description="Oprit = pornește imediat." isSelected={later} onChange={setLater} />
            {later && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <span className="text-body-2-medium text-text-secondary">Data</span>
                  <DatePicker aria-label="Data" value={when.date} onChange={(d) => setWhen((w) => ({ ...w, date: d }))} />
                </div>
                <TimeField label="Ora" hourCycle={24} value={when.time} onChange={(t) => setWhen((w) => ({ ...w, time: t }))} />
              </div>
            )}

            <Textarea
              label="Configurare (JSON)"
              hint={configError || "Se combină peste valorile implicite ale tipului."}
              isInvalid={!!configError}
              value={configText}
              onChange={setConfigText}
              rows={selectedType?.type === "REWARD_WHEEL" ? 14 : 6}
              fieldClassName="font-mono text-caption-1-regular"
            />

            <Button variant="primary" leadingIcon={later ? RiCalendarLine : RiFlashlightLine} onClick={create}
              disabled={busy || !type || duration <= 0 || !!configError} className="self-start">
              {busy ? "Se pornește…" : `${later ? "Programează" : "Pornește"} evenimentul${duration > 0 ? ` (${duration} min)` : ""}`}
            </Button>
          </div>
        </Panel>

        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="Active și programate" description="Se actualizează la fiecare 20 de secunde." bodyClassName="p-0 pb-1">
            {live.length === 0 ? <div className="px-5 pb-4"><EmptyState>Niciun eveniment activ sau programat.</EmptyState></div> : (
              <ul className="divide-y divide-border-table">
                {live.map((ev) => <LiveRow key={ev.id} ev={ev} onExtend={extend} onStop={setToStop} />)}
              </ul>
            )}
          </Panel>

          {past.length > 0 && (
            <Panel title="Încheiate recent" bodyClassName="p-0 pb-1">
              <ul className="divide-y divide-border-table">
                {past.map((ev) => (
                  <li key={ev.id} className="flex items-center gap-3 px-5 py-2.5">
                    <span className="min-w-0 flex-1 truncate text-body-2-regular text-text-primary">{eventMeta(ev.type).label}</span>
                    <span className="text-caption-1-regular tabular-nums text-text-tertiary">{new Date(ev.endsAt).toLocaleDateString("ro-RO")}</span>
                    <StatusBadge tone={STATUS[ev.status]?.tone}>{STATUS[ev.status]?.label || ev.status}</StatusBadge>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>

      <AlertDialog
        isOpen={!!toStop}
        onOpenChange={(o) => { if (!o) setToStop(null); }}
        title={toStop ? `Oprești „${eventMeta(toStop.type).label}”?` : ""}
        description="Efectele lui încetează imediat."
        confirmLabel="Oprește"
        cancelLabel="Renunță"
        onConfirm={stop}
      />
    </div>
  );
}
