import React, { useEffect, useMemo, useState } from "react";
import { parseDate } from "@internationalized/date";
import { RiAddLine, RiDeleteBinLine, RiPlayLine, RiFlagLine, RiTrophyLine, RiFlag2Line } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { NumberField } from "@/components/base/number-field/number-field";
import { DatePicker } from "@/components/base/date-picker/date-picker";
import { SwitchCard } from "@/components/base/switch/switch-card";
import { Drawer, DrawerHeader, DrawerBody, DrawerFooter } from "@/components/base/drawer/drawer";
import { Modal, ModalHeader, ModalBody, ModalFooter, AlertDialog } from "@/components/base/modal/modal";
import { Meter } from "@/components/base/meter/meter";
import { toast } from "@/components/base/toast/toast";
import { api } from "../../lib/api";
import { LeagueFlag, countryName, PrizeInfoHover, STATUS_LABEL, fmtDate } from "../../ui.jsx";
import { Panel, StatusBadge, EmptyState, ErrorBanner, SubHeading } from "../ui.jsx";
import { useLeagueData } from "../useLeagueData.js";

/* ---------------------------------------------------------
   ADMIN · LIGI & SEZON — global season (readiness + close), the
   championships as cards, a drawer to configure / start / delete one.
--------------------------------------------------------- */

const LEAGUE_TONE = { DRAFT: "unknown", SCHEDULED: "info", ACTIVE: "ok", FINISHED: "unknown" };
const normFlag = (f) => (f || "").trim().toUpperCase();
const ok = (title, description) => toast(title, { status: "success", description });
const fail = (e) => toast("Acțiunea a eșuat", { status: "error", description: e.message });

export default function LeaguesPage() {
  const { leagues, readiness, loading, error, load } = useLeagueData({ withReadiness: true });
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState(null);
  const championships = leagues.filter((l) => l.type === "LIGA");
  const open = leagues.find((l) => l.id === openId) || null;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-body-2-regular text-text-tertiary">
          Ligile noi se alătură automat sezonului global curent{readiness ? ` (Sezonul ${readiness.season.number})` : ""}.
        </p>
        <Button variant="primary" size="small" leadingIcon={RiAddLine} onClick={() => setCreating(true)}>Ligă nouă</Button>
      </div>

      <ErrorBanner>{error}</ErrorBanner>

      <SeasonPanel readiness={readiness} onClosed={load} />

      <Panel title="Campionate" description="Apasă pe o ligă ca s-o configurezi, s-o pornești sau s-o ștergi.">
        {loading ? <p className="text-body-2-regular text-text-tertiary">Se încarcă…</p>
          : championships.length === 0 ? <EmptyState>Nicio ligă încă. Creează prima ligă.</EmptyState> : (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {championships.map((l) => (
                <li key={l.id}>
                  <button
                    type="button" onClick={() => setOpenId(l.id)}
                    className="flex w-full cursor-pointer flex-col gap-3 rounded-xl border border-border-table bg-background-primary-default p-4 text-start shadow-xs outline-none transition-colors hover:border-border-button-hover hover:bg-background-primary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2">
                        {l.flag ? <LeagueFlag flag={l.flag} size={18} /> : <RiTrophyLine className="size-[18px] text-foreground-icon-secondary" aria-hidden />}
                        <span className="truncate text-body-semibold text-text-primary">{l.name}</span>
                      </span>
                      <StatusBadge tone={LEAGUE_TONE[l.status]}>{STATUS_LABEL[l.status] || l.status}</StatusBadge>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-caption-1-regular text-text-tertiary">
                      <span>{l.teams?.length || 0} echipe</span>
                      {l.startDate && <span>Start {fmtDate(l.startDate)}</span>}
                      <span>{l.doubleRoundRobin ? "Tur-retur" : "Un tur"}</span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
      </Panel>

      <CreateLeagueModal isOpen={creating} onClose={() => setCreating(false)} onCreated={load} />

      <Drawer isOpen={!!open} onOpenChange={(o) => { if (!o) setOpenId(null); }} placement="end" size="lg" aria-label="Configurare ligă">
        {open && <LeagueConfig league={open} onChanged={load} onDeleted={() => { setOpenId(null); load(); }} />}
      </Drawer>
    </div>
  );
}

function SeasonPanel({ readiness, onClosed }) {
  const [confirm, setConfirm] = useState(false);
  const total = readiness?.leagues.length || 0;
  const ready = readiness?.leagues.filter((l) => l.ready).length || 0;

  const close = async () => {
    try {
      const res = await api.closeGlobalSeason();
      const cups = [res.championsCup?.name, res.internationalCup?.name].filter(Boolean);
      toast(`Sezonul ${res.closedSeason} a fost încheiat`, {
        status: "success",
        duration: 12000,
        description: [
          `${res.leaguesClosed} campionate închise, trofee și premii acordate. A început Sezonul ${res.nextSeason}.`,
          res.leaguesContinued?.length ? "Ligile au fost reluate cu aceleași echipe." : "",
          cups.length ? `Generat: ${cups.join(", ")}.` : "",
        ].filter(Boolean).join(" "),
      });
      onClosed();
    } catch (e) { fail(e); throw e; }
  };

  return (
    <Panel
      title={`Sezon global${readiness ? ` · Sezonul ${readiness.season.number}` : ""}`}
      description="Cupa Campionilor și Cupa Internațională ale sezonului se generează automat la închidere, din echipele calificate în toate campionatele."
      actions={
        <PrizeInfoHover
          title="Premii campionat"
          rows={[
            ["Locul 1 (campion)", "100.000 cash echipă · 1000+500 cash/jucător"],
            ["Cupa Campionilor (per ligă)", "50.000 cash echipă"],
            ["Cupa Internațională (per ligă)", "25.000 cash echipă"],
            ["Restul locurilor", "cash jucători proporțional (locul 1: 1000 → ultimul: 50)"],
          ]}
        />
      }
    >
      {!readiness ? <p className="text-body-2-regular text-text-tertiary">Se verifică…</p>
        : total === 0 ? <EmptyState>Niciun campionat activ în sezonul curent încă.</EmptyState> : (
          <div className="flex flex-col gap-4">
            <Meter label="Campionate gata de încheiere" value={ready} maxValue={total} valueLabel={`${ready} din ${total}`} />
            <ul className="divide-y divide-border-table rounded-xl border border-border-table">
              {readiness.leagues.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <span className="truncate text-body-2-medium text-text-primary">{l.name}</span>
                  <StatusBadge tone={l.ready ? "ok" : "warning"}>{l.ready ? "Gata" : l.reason}</StatusBadge>
                </li>
              ))}
            </ul>
          </div>
        )}
      <div className="mt-4">
        <Button variant="primary" leadingIcon={RiFlag2Line} onClick={() => setConfirm(true)} disabled={!readiness?.ready}>Încheie sezonul global</Button>
      </div>

      <AlertDialog
        isOpen={confirm}
        onOpenChange={setConfirm}
        variant="default"
        title="Închei sezonul global?"
        description={`Toate campionatele active${total > 1 ? ` (${total})` : ""} se încheie, trofeele de campionat și de Cupă Națională se acordă, premiile în cash se distribuie, iar Cupa Campionilor și Cupa Internațională se generează din echipele calificate. Acțiunea nu poate fi anulată.`}
        confirmLabel="Încheie sezonul"
        cancelLabel="Renunță"
        pendingLabel="Se încheie…"
        onConfirm={close}
      />
    </Panel>
  );
}

function FlagHint({ flag }) {
  const f = normFlag(flag);
  return (
    <span className="inline-flex items-center gap-1.5">
      {f && <LeagueFlag flag={f} size={14} />}
      {f ? countryName(f) : "Cod de țară din 2 litere (ex. ES), INT pentru internațional sau gol."}
    </span>
  );
}

function CreateLeagueModal({ isOpen, onClose, onCreated }) {
  const [name, setName] = useState("");
  const [flag, setFlag] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (isOpen) { setName(""); setFlag(""); } }, [isOpen]);

  const create = async () => {
    setBusy(true);
    try {
      await api.createLeague({ name: name.trim(), flag: normFlag(flag) || undefined });
      ok("Ligă creată", name.trim());
      onCreated(); onClose();
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  return (
    <Modal isOpen={isOpen} onOpenChange={(o) => { if (!o) onClose(); }} size="sm" aria-label="Ligă nouă">
      <ModalHeader title="Ligă nouă" icon={RiTrophyLine} />
      <ModalBody>
        <div className="flex flex-col gap-4">
          <Input label="Nume" placeholder="ex. Liga 2" value={name} onChange={setName} autoFocus />
          <Input label="Steag" placeholder="ES · INT · (gol)" value={flag} onChange={setFlag} maxLength={3} hint={<FlagHint flag={flag} />} />
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose} disabled={busy}>Renunță</Button>
        <Button variant="primary" onClick={create} disabled={busy || !name.trim()}>Creează liga</Button>
      </ModalFooter>
    </Modal>
  );
}

function toForm(l) {
  return {
    startDate: l.startDate ? parseDate(l.startDate.slice(0, 10)) : null,
    matchDayStartHour: l.matchDayStartHour,
    matchDayEndHour: l.matchDayEndHour,
    daysBetweenRounds: l.daysBetweenRounds,
    doubleRoundRobin: l.doubleRoundRobin,
    qualifyChampionsSlots: l.qualifyChampionsSlots,
    qualifyInternationalSlots: l.qualifyInternationalSlots,
  };
}

function LeagueConfig({ league: l, onChanged, onDeleted }) {
  const [form, setForm] = useState(() => toForm(l));
  const [flag, setFlag] = useState(l.flag || "");
  const [busy, setBusy] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => { setForm(toForm(l)); setFlag(l.flag || ""); }, [l]);

  const draft = l.status === "DRAFT";
  const teamCount = l.teams?.length || 0;
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const dirty = useMemo(() => JSON.stringify({ ...form, startDate: form.startDate?.toString() || "" })
    !== JSON.stringify({ ...toForm(l), startDate: toForm(l).startDate?.toString() || "" }), [form, l]);

  const act = async (key, fn, msg) => {
    setBusy(key);
    try { const res = await fn(); msg(res); onChanged(); } catch (e) { fail(e); } finally { setBusy(""); }
  };

  const save = () => act("save", () => api.updateLeagueSettings(l.id, { ...form, startDate: form.startDate ? form.startDate.toString() : "" }), () => ok("Setări salvate", l.name));
  const saveFlag = () => act("flag", () => api.setLeagueFlag(l.id, normFlag(flag)), () => ok("Steag salvat", l.name));
  const start = () => act("start", () => api.startLeague(l.id), (res) => toast("Liga a fost pornită", {
    status: "success", duration: 10000,
    description: `${res.generatedMatches} meciuri generate în ${res.totalRounds} etape.${res.internalCup ? ` S-a generat și ${res.internalCup.name}.` : ""}`,
  }));
  const remove = async () => {
    try { await api.deleteLeague(l.id); ok("Liga a fost ștearsă", l.name); onDeleted(); } catch (e) { fail(e); throw e; }
  };

  const num = (key, label, props = {}) => (
    <NumberField label={label} value={form[key]} onChange={(v) => set({ [key]: v })} isDisabled={!draft} {...props} />
  );

  return (
    <>
      <DrawerHeader
        title={<span className="flex items-center gap-2">{l.flag && <LeagueFlag flag={l.flag} size={18} />}{l.name}</span>}
        description={`${STATUS_LABEL[l.status] || l.status} · ${teamCount} echipe`}
      />
      <DrawerBody>
        <div className="flex flex-col gap-6">
          {!draft && (
            <p className="rounded-xl bg-background-secondary-default px-3 py-2.5 text-body-2-regular text-text-secondary">
              Regulile nu mai pot fi modificate: liga nu mai e în stadiul Draft. Steagul se poate schimba oricând.
            </p>
          )}

          <section className="flex flex-col gap-3">
            <SubHeading>Program</SubHeading>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <span className="text-body-2-medium text-text-secondary">Data start</span>
                <DatePicker aria-label="Data start" value={form.startDate} onChange={(d) => set({ startDate: d })} isDisabled={!draft} />
              </div>
              {num("daysBetweenRounds", "Zile între etape", { minValue: 1 })}
              {num("matchDayStartHour", "Ora start meciuri", { minValue: 0, maxValue: 23 })}
              {num("matchDayEndHour", "Ora sfârșit meciuri", { minValue: 0, maxValue: 23 })}
            </div>
            <SwitchCard
              title="Tur-retur"
              description="Fiecare pereche joacă o dată acasă și o dată în deplasare."
              isSelected={form.doubleRoundRobin}
              onChange={(v) => set({ doubleRoundRobin: v })}
              isDisabled={!draft}
            />
          </section>

          <section className="flex flex-col gap-3">
            <SubHeading>Calificări</SubHeading>
            <div className="grid gap-3 sm:grid-cols-2">
              {num("qualifyChampionsSlots", "Locuri Cupa Campionilor", { minValue: 0 })}
              {num("qualifyInternationalSlots", "Locuri Cupa Internațională", { minValue: 0 })}
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <SubHeading>Steag</SubHeading>
            <div className="flex items-end gap-2">
              <Input aria-label="Steag" placeholder="ES · INT · (gol)" value={flag} onChange={setFlag} maxLength={3} className="flex-1" hint={<FlagHint flag={flag} />} />
              <Button variant="secondary" leadingIcon={RiFlagLine} onClick={saveFlag} disabled={busy === "flag" || normFlag(flag) === normFlag(l.flag)} className="mb-6">Salvează</Button>
            </div>
            <p className="text-caption-1-regular text-text-tertiary">Cupa Națională a ligii primește același steag.</p>
          </section>

          <section className="flex flex-col gap-3 border-t border-border-table pt-5">
            <SubHeading>Zonă periculoasă</SubHeading>
            <Button variant="danger" leadingIcon={RiDeleteBinLine} onClick={() => setConfirmDelete(true)} className="self-start">Șterge liga</Button>
          </section>
        </div>
      </DrawerBody>
      {draft && (
        <DrawerFooter>
          {teamCount < 2 && <span className="me-auto text-caption-1-regular text-text-tertiary">Pentru pornire sunt necesare minimum 2 echipe (are {teamCount}).</span>}
          <Button variant="secondary" leadingIcon={RiPlayLine} onClick={start} disabled={busy === "start" || teamCount < 2 || dirty}
            title={dirty ? "Salvează întâi modificările" : undefined}>Pornește liga</Button>
          <Button variant="primary" onClick={save} disabled={busy === "save" || !dirty}>Salvează setările</Button>
        </DrawerFooter>
      )}

      <AlertDialog
        isOpen={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Ștergi ${l.name}?`}
        description="Toate meciurile ei (inclusiv Cupa Națională asociată) se șterg definitiv, iar echipele din ea rămân fără ligă."
        confirmLabel="Șterge definitiv"
        cancelLabel="Renunță"
        onConfirm={remove}
      />
    </>
  );
}
