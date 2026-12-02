import React, { useEffect, useMemo, useState } from "react";
import { RiAddLine, RiDeleteBinLine, RiEditLine, RiShieldLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Select, SelectItem } from "@/components/base/select/select";
import { SearchField } from "@/components/base/search-field/search-field";
import { Drawer, DrawerHeader, DrawerBody, DrawerFooter } from "@/components/base/drawer/drawer";
import { AlertDialog } from "@/components/base/modal/modal";
import { toast } from "@/components/base/toast/toast";
import { api } from "../../lib/api";
import { Badge, normalizeTeam, LogoPicker, Jersey } from "../../ui.jsx";
import { Panel, ErrorBanner, SubHeading } from "../ui.jsx";
import { AdminDataTable } from "../DataTable.jsx";
import { useLeagueData } from "../useLeagueData.js";

/* ---------------------------------------------------------
   ADMIN · ECHIPE — table of clubs; the league is reassigned in the row,
   a drawer creates or edits a club (logo, kit, rival), delete confirms.
--------------------------------------------------------- */

const NONE = "none";
const ALL = "all";
const ok = (title, description) => toast(title, { status: "success", description });
const fail = (e) => toast("Acțiunea a eșuat", { status: "error", description: e.message });

export default function TeamsPage() {
  const { leagues, teams, loading, error, load } = useLeagueData({ withTeams: true });
  const [query, setQuery] = useState("");
  const [leagueFilter, setLeagueFilter] = useState(ALL);
  const [editing, setEditing] = useState(null); // null | "new" | team
  const [toDelete, setToDelete] = useState(null);
  const championships = leagues.filter((l) => l.type === "LIGA");

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return teams.filter((t) => (!q || t.name.toLowerCase().includes(q) || t.city?.toLowerCase().includes(q))
      && (leagueFilter === ALL || (leagueFilter === NONE ? !t.leagueId : t.leagueId === leagueFilter)));
  }, [teams, query, leagueFilter]);

  const reassign = async (t, leagueId) => {
    try {
      await api.assignTeamLeague(t.id, leagueId === NONE ? null : leagueId);
      ok("Echipă reasignată", `${t.name} → ${championships.find((l) => l.id === leagueId)?.name || "fără ligă"}`);
      load();
    } catch (e) { fail(e); }
  };

  const columns = useMemo(() => [
    {
      id: "name", header: "Echipă", accessorKey: "name", enableSorting: true, meta: { className: "min-w-52" },
      cell: ({ row: { original: t } }) => (
        <span className="flex min-w-0 items-center gap-2.5">
          <Badge team={normalizeTeam(t)} size={28} />
          <span className="min-w-0">
            <span className="block truncate text-body-2-medium text-text-primary">{t.name}</span>
            {t.city && <span className="block truncate text-caption-1-regular text-text-tertiary">{t.city}</span>}
          </span>
        </span>
      ),
    },
    {
      id: "league", header: "Ligă", accessorFn: (t) => t.league?.name || "", enableSorting: true, meta: { className: "min-w-48" },
      cell: ({ row: { original: t } }) => (
        <Select aria-label={`Liga echipei ${t.name}`} size="sm" selectedKey={t.leagueId || NONE} onSelectionChange={(k) => { if (k !== (t.leagueId || NONE)) reassign(t, String(k)); }}>
          <SelectItem id={NONE}>Fără ligă</SelectItem>
          {championships.map((l) => <SelectItem key={l.id} id={l.id}>{l.name}</SelectItem>)}
        </Select>
      ),
    },
    {
      id: "kit", header: "Tricou", enableSorting: false,
      cell: ({ row: { original: t } }) => <Jersey primary={t.colorHex || "#1F6F4A"} secondary={t.colorHex2 || "#FFFFFF"} size={26} />,
    },
    {
      id: "rival", header: "Rival (derby)", accessorFn: (t) => teams.find((x) => x.id === t.rivalTeamId)?.name || "", enableSorting: true,
      cell: ({ getValue }) => getValue() || <span className="text-text-tertiary">—</span>,
    },
    {
      id: "actions", header: "", enableSorting: false, meta: { align: "end" },
      cell: ({ row: { original: t } }) => (
        <span className="inline-flex gap-1">
          <Button variant="ghost" size="small" iconOnly leadingIcon={RiEditLine} aria-label={`Editează ${t.name}`} onClick={() => setEditing(t)} />
          <Button variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Șterge ${t.name}`} onClick={() => setToDelete(t)} />
        </span>
      ),
    },
  ], [teams, championships]); // eslint-disable-line react-hooks/exhaustive-deps

  const remove = async () => {
    try { await api.deleteTeam(toDelete.id); ok("Echipa a fost ștearsă", toDelete.name); load(); }
    catch (e) { fail(e); throw e; }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <SearchField aria-label="Caută echipa" placeholder="Caută după nume sau oraș" value={query} onChange={setQuery} size="small" shape="rounded" className="w-full sm:w-64" />
        <Select aria-label="Ligă" size="sm" selectedKey={leagueFilter} onSelectionChange={(k) => setLeagueFilter(String(k))} className="w-auto min-w-40">
          <SelectItem id={ALL}>Toate ligile</SelectItem>
          <SelectItem id={NONE}>Fără ligă</SelectItem>
          {championships.map((l) => <SelectItem key={l.id} id={l.id}>{l.name}</SelectItem>)}
        </Select>
        <Button variant="primary" size="small" leadingIcon={RiAddLine} onClick={() => setEditing("new")} className="ms-auto">Echipă nouă</Button>
      </div>

      <ErrorBanner>{error}</ErrorBanner>

      <Panel bodyClassName="p-0 pb-3">
        <AdminDataTable
          label="Echipe"
          columns={columns}
          data={rows}
          getRowId={(t) => t.id}
          isLoading={loading}
          emptyText="Nicio echipă cu filtrele alese."
          pageSize={50}
          initialSorting={[{ id: "name", desc: false }]}
          footerStart={`${rows.length} din ${teams.length} echipe`}
        />
      </Panel>

      <Drawer isOpen={!!editing} onOpenChange={(o) => { if (!o) setEditing(null); }} placement="end" size="md" aria-label="Echipă">
        {editing && (
          <TeamForm
            team={editing === "new" ? null : editing}
            teams={teams}
            leagues={championships}
            onSaved={() => { setEditing(null); load(); }}
            onCancel={() => setEditing(null)}
          />
        )}
      </Drawer>

      <AlertDialog
        isOpen={!!toDelete}
        onOpenChange={(o) => { if (!o) setToDelete(null); }}
        title={toDelete ? `Ștergi ${toDelete.name}?` : ""}
        description="Toți jucătorii devin liberi de contract. Meciurile deja jucate rămân în istoric, fără referință la echipă."
        confirmLabel="Șterge definitiv"
        cancelLabel="Renunță"
        onConfirm={remove}
      />
    </div>
  );
}

function ColorInput({ label, value, onChange }) {
  return (
    <label className="flex items-center gap-2 rounded-lg border border-border-button-default bg-background-primary-default px-2 py-1.5 shadow-xs">
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="size-7 cursor-pointer rounded-md border-0 bg-transparent p-0" aria-label={label} />
      <span className="text-body-2-regular uppercase tabular-nums text-text-secondary">{value}</span>
    </label>
  );
}

function TeamForm({ team, teams, leagues, onSaved, onCancel }) {
  const isNew = !team;
  const [f, setF] = useState(() => ({
    name: team?.name || "",
    city: team?.city || "",
    logoUrl: team?.logoUrl || "",
    colorHex: team?.colorHex || "#1F6F4A",
    colorHex2: team?.colorHex2 || "#FFFFFF",
    rivalTeamId: team?.rivalTeamId || NONE,
    leagueId: NONE,
  }));
  const [busy, setBusy] = useState(false);
  const set = (patch) => setF((x) => ({ ...x, ...patch }));

  const save = async () => {
    setBusy(true);
    try {
      if (isNew) {
        await api.createTeam({
          name: f.name.trim(), city: f.city.trim(), colorHex: f.colorHex, colorHex2: f.colorHex2,
          logoUrl: f.logoUrl || undefined, leagueId: f.leagueId === NONE ? undefined : f.leagueId,
        });
        ok("Echipă creată", f.name.trim());
      } else {
        await api.updateTeam(team.id, {
          name: f.name.trim(), logoUrl: f.logoUrl, colorHex: f.colorHex, colorHex2: f.colorHex2,
          rivalTeamId: f.rivalTeamId === NONE ? "" : f.rivalTeamId,
        });
        ok("Echipă actualizată", f.name.trim());
      }
      onSaved();
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  const preview = { ...(team ? normalizeTeam(team) : {}), name: f.name || "?", logoUrl: f.logoUrl, colorHex: f.colorHex, colorHex2: f.colorHex2 };

  return (
    <>
      <DrawerHeader
        title={<span className="flex items-center gap-2.5"><Badge team={normalizeTeam(preview)} size={32} />{isNew ? "Echipă nouă" : team.name}</span>}
        icon={isNew ? RiShieldLine : undefined}
      />
      <DrawerBody>
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-3">
            <SubHeading>Identitate</SubHeading>
            <Input label="Nume echipă" placeholder="ex. Aurora FC" value={f.name} onChange={(v) => set({ name: v })} autoFocus={isNew} />
            {isNew && <Input label="Oraș" placeholder="ex. Iași" value={f.city} onChange={(v) => set({ city: v })} />}
            <div className="flex flex-col gap-1.5">
              <span className="text-body-2-medium text-text-secondary">Logo</span>
              <LogoPicker value={f.logoUrl} onChange={(v) => set({ logoUrl: v })} size={44} />
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <SubHeading>Tricou</SubHeading>
            <div className="flex flex-wrap items-center gap-2">
              <ColorInput label="Culoare principală" value={f.colorHex} onChange={(v) => set({ colorHex: v })} />
              <ColorInput label="Culoare secundară" value={f.colorHex2} onChange={(v) => set({ colorHex2: v })} />
              <Jersey primary={f.colorHex} secondary={f.colorHex2} size={40} />
            </div>
          </section>

          {isNew ? (
            <section className="flex flex-col gap-3">
              <SubHeading>Ligă</SubHeading>
              <Select aria-label="Ligă" selectedKey={f.leagueId} onSelectionChange={(k) => set({ leagueId: String(k) })}>
                <SelectItem id={NONE}>Fără ligă</SelectItem>
                {leagues.map((l) => <SelectItem key={l.id} id={l.id}>{l.name}</SelectItem>)}
              </Select>
            </section>
          ) : (
            <section className="flex flex-col gap-3">
              <SubHeading>Rival (derby)</SubHeading>
              <Select aria-label="Rival" selectedKey={f.rivalTeamId} onSelectionChange={(k) => set({ rivalTeamId: String(k) })}>
                <SelectItem id={NONE}>Fără rival</SelectItem>
                {teams.filter((x) => x.id !== team.id).map((x) => <SelectItem key={x.id} id={x.id}>{x.name}</SelectItem>)}
              </Select>
              <p className="text-caption-1-regular text-text-tertiary">Un meci între cele două plătește ×1,5 XP și recompense.</p>
            </section>
          )}
        </div>
      </DrawerBody>
      <DrawerFooter>
        <Button variant="secondary" onClick={onCancel} disabled={busy}>Renunță</Button>
        <Button variant="primary" onClick={save} disabled={busy || !f.name.trim()}>{isNew ? "Creează echipa" : "Salvează"}</Button>
      </DrawerFooter>
    </>
  );
}
