import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  RiAddLine, RiArrowDownLine, RiArrowUpLine, RiDeleteBinLine, RiEditLine, RiPlayLine, RiRobot2Line,
  RiStackLine, RiTeamLine, RiLockLine,
} from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { NumberField } from "@/components/base/number-field/number-field";
import { Select, SelectItem } from "@/components/base/select/select";
import { SwitchCard } from "@/components/base/switch/switch-card";
import { Textarea } from "@/components/base/textarea/textarea";
import { Drawer, DrawerHeader, DrawerBody, DrawerFooter } from "@/components/base/drawer/drawer";
import { Modal, ModalHeader, ModalBody, ModalFooter, AlertDialog } from "@/components/base/modal/modal";
import { toast } from "@/components/base/toast/toast";
import { api } from "../../lib/api";
import { Badge, LeagueFlag, countryName, normalizeTeam } from "../../ui.jsx";
import { Panel, StatusBadge, EmptyState, ErrorBanner, SubHeading } from "../ui.jsx";

/* ---------------------------------------------------------
   ADMIN · PIRAMIDĂ — the league pyramid: countries → divisions (tiers) →
   clubs. Editable only in the off-season (after "Încheie sezonul"): create
   countries / divisions, add clubs, move clubs between divisions, then
   start the next season from here.
--------------------------------------------------------- */

const OUT = "__out__";
const ok = (title, description) => toast(title, { status: "success", description });
const fail = (e) => toast("Acțiunea a eșuat", { status: "error", description: e.message });
const isIso = (c) => /^[A-Z]{2}$/.test(c || "");
const countryLabel = (c) => c.countryName || (isIso(c.flag) ? countryName(c.flag) : null) || (isIso(c.countryCode) ? countryName(c.countryCode) : null) || c.countryCode;

export default function PyramidPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(null); // null | { countryCode?, countryName?, flag?, tier? }
  const [editingId, setEditingId] = useState(null);
  const [addingTo, setAddingTo] = useState(null); // division
  const [confirmStart, setConfirmStart] = useState(false);
  const [filling, setFilling] = useState(false);

  const load = useCallback(() => api.getPyramid().then((d) => { setData(d); setError(""); }).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const divisions = useMemo(() => (data?.countries || []).flatMap((c) => c.divisions.map((d) => ({ ...d, country: c }))), [data]);
  const editing = divisions.find((d) => d.id === editingId) || null;
  const editable = !!data?.editable;
  const season = data?.season;
  const nextNumber = season ? (season.status === "OFF_SEASON" ? season.number + 1 : season.number) : null;

  const move = async (team, divisionId) => {
    try {
      await api.moveTeamDivision(team.id, divisionId === OUT ? null : divisionId);
      ok("Echipă mutată", `${team.name} → ${divisionId === OUT ? "în afara piramidei" : divisions.find((d) => d.id === divisionId)?.name}`);
      load();
    } catch (e) { fail(e); }
  };

  const fillBots = async () => {
    setFilling(true);
    try {
      const { teams } = await api.fillTeamsWithBots();
      ok("Loturi completate", teams?.length ? `${teams.reduce((s, t) => s + t.added, 0)} boți adăugați în ${teams.length} echipe.` : "Toate echipele aveau deja 11 jucători.");
      load();
    } catch (e) { fail(e); } finally { setFilling(false); }
  };

  const start = async () => {
    try {
      const res = await api.startNewSeason();
      toast(`Sezonul ${res.nextSeason} a început`, {
        status: "success", duration: 12000,
        description: [
          `${res.leaguesContinued.length} campionate și ${res.nationalCups?.length || 0} cupe naționale generate.`,
          [res.championsCup?.name, res.internationalCup?.name].filter(Boolean).join(", "),
          res.emailsQueued ? `Email de anunț trimis către ${res.emailsQueued} jucători.` : "",
        ].filter(Boolean).join(" "),
      });
      load();
    } catch (e) { fail(e); throw e; }
  };

  if (!data) {
    return error ? <ErrorBanner>{error}</ErrorBanner> : <p className="text-body-2-regular text-text-tertiary">Se încarcă…</p>;
  }

  const shortSquads = data.warnings.some((w) => w.includes("jucători"));

  return (
    <div className="flex flex-col gap-5">
      <ErrorBanner>{error}</ErrorBanner>

      <Panel
        title={editable ? `Intersezon · Sezonul ${season.number} încheiat` : `Sezonul ${season.number} în desfășurare`}
        description={editable
          ? `Modifică piramida (țări, divizii, echipe), apoi pornește Sezonul ${nextNumber}. Promovările și retrogradările de la închidere sunt deja aplicate.`
          : "Piramida poate fi modificată doar în intersezon. Încheie sezonul din „Ligi & Sezon” când toate campionatele s-au terminat."}
        actions={editable ? (
          <>
            {shortSquads && <Button variant="secondary" size="small" leadingIcon={RiRobot2Line} onClick={fillBots} disabled={filling}>Completează cu boți</Button>}
            <Button variant="secondary" size="small" leadingIcon={RiAddLine} onClick={() => setCreating({})}>Țară / divizie nouă</Button>
            <Button variant="primary" size="small" leadingIcon={RiPlayLine} onClick={() => setConfirmStart(true)} disabled={data.errors.length > 0}>
              Pornește Sezonul {nextNumber}
            </Button>
          </>
        ) : <StatusBadge tone="unknown"><RiLockLine className="size-3.5" aria-hidden /> Blocat</StatusBadge>}
      >
        {data.errors.length === 0 && data.warnings.length === 0 ? (
          <p className="text-body-2-regular text-text-secondary">
            {editable ? "Piramida este validă și poate fi pornită." : `${divisions.filter((d) => d.active).length} divizii active în ${data.countries.length} țări.`}
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {data.errors.map((e) => <li key={e} className="flex items-start gap-2"><StatusBadge tone="critical">Eroare</StatusBadge><span className="text-body-2-regular text-text-primary">{e}</span></li>)}
            {data.warnings.map((w) => <li key={w} className="flex items-start gap-2"><StatusBadge tone="warning">Atenție</StatusBadge><span className="text-body-2-regular text-text-secondary">{w}</span></li>)}
          </ul>
        )}
      </Panel>

      {data.countries.length === 0 && <EmptyState>Nicio divizie încă. Creează prima țară și divizia ei de nivel 1.</EmptyState>}

      {data.countries.map((c) => (
        <Panel
          key={c.countryCode}
          title={<span className="flex items-center gap-2">{isIso(c.flag) && <LeagueFlag flag={c.flag} size={18} />}{countryLabel(c)}<span className="text-caption-1-regular text-text-tertiary">{c.countryCode}</span></span>}
          description={`${c.divisions.filter((d) => d.active).length} divizii · ${c.divisions.reduce((s, d) => s + (d.active ? d.teams.length : 0), 0)} echipe · o Cupă Națională comună`}
          actions={editable && (
            <Button variant="secondary" size="small" leadingIcon={RiAddLine}
              onClick={() => setCreating({ countryCode: c.countryCode, countryName: c.countryName || "", flag: c.flag || "", tier: Math.max(...c.divisions.map((d) => d.tier)) + 1 })}>
              Divizie nouă
            </Button>
          )}
        >
          <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
            {c.divisions.map((d) => (
              <DivisionCard
                key={d.id} division={d} divisions={divisions} editable={editable}
                onEdit={() => setEditingId(d.id)} onAddTeams={() => setAddingTo(d)} onMove={move}
              />
            ))}
          </div>
        </Panel>
      ))}

      {data.unassignedTeams.length > 0 && (
        <Panel title="Echipe în afara piramidei" description="Nu joacă sezonul următor până nu le plasezi într-o divizie activă.">
          <TeamList teams={data.unassignedTeams} divisions={divisions} editable={editable} onMove={move} currentId={null} />
        </Panel>
      )}

      <DivisionModal initial={creating} onClose={() => setCreating(null)} onSaved={load} />
      <AddTeamsModal division={addingTo} onClose={() => setAddingTo(null)} onSaved={load} />

      <Drawer isOpen={!!editing} onOpenChange={(o) => { if (!o) setEditingId(null); }} placement="end" size="lg" aria-label="Divizie">
        {editing && <DivisionConfig division={editing} editable={editable} onChanged={load} onDeleted={() => { setEditingId(null); load(); }} />}
      </Drawer>

      <AlertDialog
        isOpen={confirmStart}
        onOpenChange={setConfirmStart}
        variant="default"
        title={`Pornești Sezonul ${nextNumber}?`}
        description={`Se generează câte un campionat pentru fiecare divizie activă, o Cupă Națională pe țară (cu toate echipele țării), Cupa Campionilor, Cupa Internațională și supercupele. Primele meciuri se joacă mâine. După pornire, piramida se blochează până la finalul sezonului.${data.warnings.length ? ` Există ${data.warnings.length} avertismente.` : ""}`}
        confirmLabel={`Pornește Sezonul ${nextNumber}`}
        cancelLabel="Renunță"
        pendingLabel="Se generează…"
        onConfirm={start}
      />
    </div>
  );
}

/* ---------- one division ---------- */

function DivisionCard({ division: d, divisions, editable, onEdit, onAddTeams, onMove }) {
  return (
    <section className={`flex min-w-0 flex-col gap-3 rounded-xl border border-border-table p-4 ${d.active ? "bg-background-primary-default" : "bg-background-secondary-default opacity-70"}`}>
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-caption-1-medium uppercase tracking-wide text-text-tertiary">Nivel {d.tier}{!d.active && " · inactivă"}</p>
          <h3 className="truncate text-body-semibold text-text-primary">{d.name}</h3>
        </div>
        <Button variant="ghost" size="small" iconOnly leadingIcon={RiEditLine} aria-label={`Setări ${d.name}`} onClick={onEdit} />
      </header>
      <div className="flex flex-wrap gap-1.5 text-caption-1-medium">
        <Chip>{d.teams.length} echipe</Chip>
        {d.promotionSlots > 0 && <Chip tone="ok"><RiArrowUpLine className="size-3" aria-hidden /> {d.promotionSlots} promovează</Chip>}
        {d.relegationSlots > 0 && <Chip tone="critical"><RiArrowDownLine className="size-3" aria-hidden /> {d.relegationSlots} retrogradează</Chip>}
        {d.qualifyChampionsSlots > 0 && <Chip tone="info">{d.qualifyChampionsSlots} × Cupa Campionilor</Chip>}
        {d.qualifyInternationalSlots > 0 && <Chip tone="info">{d.qualifyInternationalSlots} × Cupa Internațională</Chip>}
        {(d.prizePercent ?? 100) !== 100 && <Chip>Premii {d.prizePercent}%</Chip>}
      </div>
      <TeamList teams={d.teams} divisions={divisions} editable={editable} onMove={onMove} currentId={d.id} />
      {editable && (
        <Button variant="secondary" size="small" leadingIcon={RiTeamLine} onClick={onAddTeams} className="self-start">Adaugă echipe noi</Button>
      )}
    </section>
  );
}

const CHIP_TONE = {
  ok: "bg-status-lime-background text-status-lime-text",
  critical: "bg-status-rose-background text-status-rose-text",
  info: "bg-status-blue-background text-status-blue-text",
  warning: "bg-status-yellow-background text-status-yellow-text",
};
function Chip({ tone, children }) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${CHIP_TONE[tone] || "bg-background-tertiary-default text-text-secondary"}`}>{children}</span>;
}

const MOVEMENT = {
  PROMOTED: { tone: "ok", label: "Promovată", Icon: RiArrowUpLine },
  RELEGATED: { tone: "critical", label: "Retrogradată", Icon: RiArrowDownLine },
};

function TeamList({ teams, divisions, editable, onMove, currentId }) {
  if (!teams.length) return <p className="text-body-2-regular text-text-tertiary">Nicio echipă.</p>;
  return (
    <ul className="divide-y divide-border-table rounded-lg border border-border-table">
      {teams.map((t) => {
        const mv = MOVEMENT[t.last?.movement];
        return (
          <li key={t.id} className="flex items-center gap-2.5 px-2.5 py-1.5">
            <Badge team={normalizeTeam(t)} size={22} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-body-2-medium text-text-primary">{t.name}</span>
              <span className="flex flex-wrap items-center gap-x-2 text-caption-1-regular text-text-tertiary">
                {t.last?.finalPosition ? <span>Loc {t.last.finalPosition} · {t.last.leagueName}</span> : <span>Echipă nouă</span>}
                {mv && <span className="inline-flex items-center gap-0.5"><mv.Icon className="size-3" aria-hidden />{mv.label}</span>}
                {t.last?.qualification === "CHAMPIONS" && <span>Cupa Campionilor</span>}
                {t.last?.qualification === "INTERNATIONAL" && <span>Cupa Internațională</span>}
                {t.players < 11 && <span className="text-status-yellow-text">{t.players} jucători</span>}
              </span>
            </span>
            {editable && (
              <Select aria-label={`Divizia echipei ${t.name}`} size="sm" selectedKey={currentId || OUT} className="w-40 shrink-0"
                onSelectionChange={(k) => { if (String(k) !== (currentId || OUT)) onMove(t, String(k)); }}>
                <SelectItem id={OUT}>În afara piramidei</SelectItem>
                {divisions.filter((d) => d.active).map((d) => <SelectItem key={d.id} id={d.id}>{`${d.country.countryCode} · ${d.name}`}</SelectItem>)}
              </Select>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/* ---------- create a division (new country = tier 1) ---------- */

const emptyDivision = (init) => ({
  name: "", countryCode: init?.countryCode || "", countryName: init?.countryName || "", flag: init?.flag || "",
  tier: init?.tier || 1, promotionSlots: 0, relegationSlots: 0,
  qualifyChampionsSlots: (init?.tier || 1) === 1 ? 2 : 0, qualifyInternationalSlots: (init?.tier || 1) === 1 ? 2 : 0,
  prizePercent: defaultPrizePercent(init?.tier || 1),
});

/** Same defaults as the backend (pyramidService.defaultPrizePercent). */
const defaultPrizePercent = (tier) => ({ 1: 100, 2: 60, 3: 40 })[tier] ?? 25;

function DivisionModal({ initial, onClose, onSaved }) {
  const [f, setF] = useState(emptyDivision(initial));
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (initial) setF(emptyDivision(initial)); }, [initial]);
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  const existingCountry = !!initial?.countryCode;

  const save = async () => {
    setBusy(true);
    try {
      const cc = f.countryCode.trim().toUpperCase();
      await api.createDivision({ ...f, countryCode: cc, flag: (f.flag || (isIso(cc) ? cc : "")).trim().toUpperCase() });
      ok("Divizie creată", f.name.trim());
      onSaved(); onClose();
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  return (
    <Modal isOpen={!!initial} onOpenChange={(o) => { if (!o) onClose(); }} size="md" aria-label="Divizie nouă">
      <ModalHeader title={existingCountry ? `Divizie nouă · ${initial.countryCode}` : "Țară / divizie nouă"} icon={RiStackLine} />
      <ModalBody>
        <div className="flex flex-col gap-4">
          <Input label="Nume divizie" placeholder="ex. Liga 2" value={f.name} onChange={(v) => set({ name: v })} autoFocus />
          {!existingCountry && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Cod țară" placeholder="ex. RO" value={f.countryCode} onChange={(v) => set({ countryCode: v })} maxLength={12}
                hint={isIso(f.countryCode.toUpperCase()) ? countryName(f.countryCode.toUpperCase()) : "Codul ISO din 2 litere (devine și steagul)."} />
              <Input label="Nume țară (opțional)" placeholder="ex. Anglia" value={f.countryName} onChange={(v) => set({ countryName: v })}
                hint="Apare în numele Cupei Naționale." />
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <NumberField label="Nivel (1 = prima ligă)" value={f.tier} onChange={(v) => set({ tier: v, prizePercent: defaultPrizePercent(v) })} minValue={1} maxValue={20} />
          </div>
          <SlotFields f={f} set={set} />
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose} disabled={busy}>Renunță</Button>
        <Button variant="primary" onClick={save} disabled={busy || !f.name.trim() || !f.countryCode.trim()}>Creează divizia</Button>
      </ModalFooter>
    </Modal>
  );
}

function SlotFields({ f, set, disabled = false }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <NumberField label="Locuri promovare (sus)" value={f.promotionSlots} onChange={(v) => set({ promotionSlots: v })} minValue={0} isDisabled={disabled} />
        <NumberField label="Locuri retrogradare (jos)" value={f.relegationSlots} onChange={(v) => set({ relegationSlots: v })} minValue={0} isDisabled={disabled} />
        <NumberField label="Locuri Cupa Campionilor" value={f.qualifyChampionsSlots} onChange={(v) => set({ qualifyChampionsSlots: v })} minValue={0} isDisabled={disabled} />
        <NumberField label="Locuri Cupa Internațională" value={f.qualifyInternationalSlots} onChange={(v) => set({ qualifyInternationalSlots: v })} minValue={0} isDisabled={disabled} />
        <NumberField label="Premii (% din valorile de bază)" value={f.prizePercent} onChange={(v) => set({ prizePercent: v })} minValue={0} maxValue={200} isDisabled={disabled} />
      </div>
      <p className="text-caption-1-regular text-text-tertiary">
        Primele locuri promovează în divizia de deasupra, ultimele retrogradează în cea de dedesubt (aceeași țară). Calificările europene se numără de pe locul 1.
        Premiile de campionat și de influență ale diviziei sunt procentul ales din valorile din Setări (100% = ca în prima ligă).
      </p>
    </>
  );
}

/* ---------- add clubs to a division ---------- */

function AddTeamsModal({ division, onClose, onSaved }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (division) setText(""); }, [division]);
  const parsed = text.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const [name, city] = l.split(",").map((x) => x.trim());
    return { name, city: city || undefined };
  });

  const save = async () => {
    setBusy(true);
    try {
      const { teams } = await api.createDivisionTeams(division.id, parsed);
      ok(`${teams.length} echipe create`, `${division.name}. Completează loturile cu boți înainte de pornire.`);
      onSaved(); onClose();
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  return (
    <Modal isOpen={!!division} onOpenChange={(o) => { if (!o) onClose(); }} size="md" aria-label="Echipe noi">
      <ModalHeader title={division ? `Echipe noi · ${division.name}` : ""} icon={RiTeamLine} />
      <ModalBody>
        <Textarea
          label="O echipă pe rând: Nume, Oraș"
          placeholder={"Viitorul Arad, Arad\nUnirea Deva, Deva"}
          value={text} onChange={setText} rows={8} autoResize maxRows={18}
          hint={`${parsed.length} echipe · loturile pornesc goale — folosește apoi „Completează cu boți”.`}
        />
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose} disabled={busy}>Renunță</Button>
        <Button variant="primary" onClick={save} disabled={busy || !parsed.length}>Creează {parsed.length || ""} echipe</Button>
      </ModalFooter>
    </Modal>
  );
}

/* ---------- edit a division ---------- */

const toForm = (d) => ({
  name: d.name, countryName: d.countryName || "", flag: d.flag || "", tier: d.tier,
  promotionSlots: d.promotionSlots, relegationSlots: d.relegationSlots,
  qualifyChampionsSlots: d.qualifyChampionsSlots, qualifyInternationalSlots: d.qualifyInternationalSlots,
  prizePercent: d.prizePercent ?? 100,
  matchDayStartHour: d.matchDayStartHour, matchDayEndHour: d.matchDayEndHour,
  daysBetweenRounds: d.daysBetweenRounds, doubleRoundRobin: d.doubleRoundRobin, active: d.active,
});

function DivisionConfig({ division: d, editable, onChanged, onDeleted }) {
  const [f, setF] = useState(() => toForm(d));
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => { setF(toForm(d)); }, [d]);
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  const dirty = JSON.stringify(f) !== JSON.stringify(toForm(d));

  const save = async () => {
    setBusy(true);
    try {
      await api.updateDivision(d.id, { ...f, flag: f.flag.trim().toUpperCase() });
      ok("Divizie salvată", f.name);
      onChanged();
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const remove = async () => {
    try { await api.deleteDivision(d.id); ok("Divizie ștearsă", d.name); onDeleted(); } catch (e) { fail(e); throw e; }
  };

  return (
    <>
      <DrawerHeader
        title={<span className="flex items-center gap-2">{isIso(d.flag) && <LeagueFlag flag={d.flag} size={18} />}{d.name}</span>}
        description={`${d.countryCode} · nivel ${d.tier} · ${d.teams.length} echipe`}
      />
      <DrawerBody>
        <div className="flex flex-col gap-6">
          {!editable && (
            <p className="rounded-xl bg-background-secondary-default px-3 py-2.5 text-body-2-regular text-text-secondary">
              Setările se pot modifica doar în intersezon. Ele se aplică ediției de sezon următoare a diviziei.
            </p>
          )}
          <section className="flex flex-col gap-3">
            <SubHeading>Identitate</SubHeading>
            <Input label="Nume" value={f.name} onChange={(v) => set({ name: v })} isDisabled={!editable} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Nume țară" placeholder="ex. Anglia" value={f.countryName} onChange={(v) => set({ countryName: v })} isDisabled={!editable} />
              <Input label="Steag" placeholder="ex. GB" value={f.flag} onChange={(v) => set({ flag: v })} maxLength={2} isDisabled={!editable} />
              <NumberField label="Nivel" value={f.tier} onChange={(v) => set({ tier: v })} minValue={1} maxValue={20} isDisabled={!editable} />
            </div>
          </section>
          <section className="flex flex-col gap-3">
            <SubHeading>Promovare, retrogradare, calificări</SubHeading>
            <SlotFields f={f} set={set} disabled={!editable} />
          </section>
          <section className="flex flex-col gap-3">
            <SubHeading>Program</SubHeading>
            <div className="grid gap-3 sm:grid-cols-2">
              <NumberField label="Ora start meciuri" value={f.matchDayStartHour} onChange={(v) => set({ matchDayStartHour: v })} minValue={0} maxValue={23} isDisabled={!editable} />
              <NumberField label="Ora sfârșit meciuri" value={f.matchDayEndHour} onChange={(v) => set({ matchDayEndHour: v })} minValue={0} maxValue={23} isDisabled={!editable} />
              <NumberField label="Zile între etape" value={f.daysBetweenRounds} onChange={(v) => set({ daysBetweenRounds: v })} minValue={1} maxValue={14} isDisabled={!editable} />
            </div>
            <SwitchCard title="Tur-retur" description="Fiecare pereche joacă o dată acasă și o dată în deplasare."
              isSelected={f.doubleRoundRobin} onChange={(v) => set({ doubleRoundRobin: v })} isDisabled={!editable} />
          </section>
          <section className="flex flex-col gap-3 border-t border-border-table pt-5">
            <SubHeading>Stare</SubHeading>
            <SwitchCard title="Divizie activă" description="O divizie inactivă nu mai are campionat; echipele ei nu joacă până nu sunt mutate."
              isSelected={f.active} onChange={(v) => set({ active: v })} isDisabled={!editable} />
            {editable && (
              <Button variant="danger" leadingIcon={RiDeleteBinLine} onClick={() => setConfirmDelete(true)} className="self-start">Șterge divizia</Button>
            )}
          </section>
        </div>
      </DrawerBody>
      {editable && (
        <DrawerFooter>
          <Button variant="primary" onClick={save} disabled={busy || !dirty || !f.name.trim()}>Salvează</Button>
        </DrawerFooter>
      )}
      <AlertDialog
        isOpen={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Ștergi ${d.name}?`}
        description="Doar o divizie fără sezoane jucate poate fi ștearsă (altfel dezactiveaz-o). Echipele ei rămân în afara piramidei."
        confirmLabel="Șterge"
        cancelLabel="Renunță"
        onConfirm={remove}
      />
    </>
  );
}
