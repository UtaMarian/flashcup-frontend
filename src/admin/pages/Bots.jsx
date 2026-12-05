import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RiAddLine, RiDeleteBin6Line, RiRobot2Line, RiTeamLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Select, SelectItem } from "@/components/base/select/select";
import { NumberField } from "@/components/base/number-field/number-field";
import { Drawer, DrawerHeader, DrawerBody } from "@/components/base/drawer/drawer";
import { AlertDialog } from "@/components/base/modal/modal";
import { toast } from "@/components/base/toast/toast";
import { api } from "../../lib/api";
import { fmtDate, FlagIcon, COUNTRIES } from "../../ui.jsx";
import { useAdminT } from "../i18n.js";
import { AdminDataTable } from "../DataTable.jsx";
import { Panel } from "../ui.jsx";

/* ---------------------------------------------------------
   ADMIN · BOȚI — squad-filler bots (User.isBot). They never show in
   Utilizatori or the stats. A bot a manager kicks stays here without a
   team until it's reassigned or deleted.
--------------------------------------------------------- */

const ALL = "all";
const NONE = "none";
const AUTO = "auto";
const POSITIONS = ["GK", "LB", "DC", "RB", "DMC", "ML", "MC", "MR", "AML", "AMC", "AMR", "LW", "ST", "RW"];

const fullName = (b) => `${b.firstName} ${b.lastName}`.trim();

export function BotBadge() {
  const { at } = useAdminT();
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-status-blue-background px-1.5 py-0.5 text-caption-1-semibold text-status-blue-text">
      <RiRobot2Line size={12} />{at("bots.role")}
    </span>
  );
}

export default function BotsPage() {
  const { at } = useAdminT();
  const [teamFilter, setTeamFilter] = useState("");
  const [data, setData] = useState({ bots: [], total: 0, unassigned: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [teams, setTeams] = useState([]);
  const [openId, setOpenId] = useState(null);
  const [creating, setCreating] = useState(false);
  const [confirm, setConfirm] = useState(null); // "fill" | "delete"

  useEffect(() => { api.listTeams().then(({ teams }) => setTeams(teams)).catch(() => {}); }, []);

  const load = useCallback(() => {
    setLoading(true); setError("");
    return api.listBots(teamFilter || undefined)
      .then((d) => { setData(d); return d.bots; })
      .catch((e) => { setError(e.message); return []; })
      .finally(() => setLoading(false));
  }, [teamFilter]);
  useEffect(() => { load(); }, [load]);

  const fail = (e) => toast(at("bots.error"), { status: "error", description: e.message });

  const columns = useMemo(() => [
    {
      id: "name", header: at("bots.th.name"), accessorFn: fullName, enableSorting: true,
      meta: { className: "min-w-48" },
      cell: ({ row: { original: b } }) => (
        <span className="flex min-w-0 items-center gap-2">
          <FlagIcon nationality={b.nationality} size={14} />
          <span className="truncate text-body-2-medium text-text-primary">{fullName(b)}</span>
        </span>
      ),
    },
    {
      id: "team", header: at("bots.th.team"), accessorFn: (b) => b.team?.name || "", enableSorting: true,
      cell: ({ row: { original: b } }) => b.team?.name || <span className="text-text-tertiary">{at("bots.noTeam")}</span>,
    },
    { id: "role", header: at("bots.th.role"), enableSorting: false, cell: () => <BotBadge /> },
    { id: "position", header: at("bots.th.position"), accessorKey: "position", enableSorting: true },
    { id: "level", header: at("bots.th.level"), accessorKey: "level", enableSorting: true, meta: { align: "end" }, cell: ({ getValue }) => <span className="tabular-nums">{getValue()}</span> },
    { id: "totalGoals", header: at("bots.th.goals"), accessorKey: "totalGoals", enableSorting: true, meta: { align: "end" }, cell: ({ getValue }) => <span className="tabular-nums">{getValue()}</span> },
    { id: "totalMatches", header: at("bots.th.matches"), accessorKey: "totalMatches", enableSorting: true, meta: { align: "end" }, cell: ({ getValue }) => <span className="tabular-nums">{getValue()}</span> },
  ], [at]);

  const fill = async () => {
    try {
      const { added } = await api.fillTeamsWithBots();
      toast(added ? at("bots.fillDone", { n: added }) : at("bots.fillNone"), { status: "success" });
      await load();
    } catch (e) { fail(e); }
  };
  const removeFree = async () => {
    try {
      const { deleted } = await api.deleteUnassignedBots();
      toast(at("bots.deleted", { n: deleted }), { status: "success" });
      await load();
    } catch (e) { fail(e); }
  };

  const openBot = data.bots.find((b) => b.id === openId) || null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Select
          aria-label={at("bots.th.team")}
          size="sm"
          selectedKey={teamFilter || ALL}
          onSelectionChange={(k) => setTeamFilter(k === ALL ? "" : String(k))}
          className="w-auto min-w-44"
        >
          <SelectItem id={ALL}>{at("bots.allTeams")}</SelectItem>
          <SelectItem id={NONE}>{at("bots.noTeam")}</SelectItem>
          {teams.map((tm) => <SelectItem key={tm.id} id={tm.id}>{tm.name}</SelectItem>)}
        </Select>
        <div className="ms-auto flex flex-wrap gap-2">
          <Button variant="secondary" size="small" leadingIcon={RiTeamLine} onClick={() => setConfirm("fill")}>{at("bots.fill")}</Button>
          <Button variant="secondary" size="small" leadingIcon={RiAddLine} onClick={() => setCreating(true)}>{at("bots.create")}</Button>
          <Button variant="danger" size="small" leadingIcon={RiDeleteBin6Line} disabled={!data.unassigned} onClick={() => setConfirm("delete")}>
            {at("bots.deleteFree")}{data.unassigned ? ` (${data.unassigned})` : ""}
          </Button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-border-error-default bg-background-tertiary-error px-4 py-3 text-body-2-medium text-text-error-primary">{error}</div>
      )}

      <Panel bodyClassName="p-0 pb-3">
        <AdminDataTable
          label={at("adm.tab.bots")}
          columns={columns}
          data={data.bots}
          getRowId={(b) => b.id}
          isLoading={loading}
          emptyText={at("bots.empty")}
          initialSorting={[{ id: "team", desc: false }]}
          onRowAction={setOpenId}
          footerStart={at("bots.count", { n: data.total, free: data.unassigned })}
        />
      </Panel>

      <Drawer isOpen={!!openBot} onOpenChange={(o) => { if (!o) setOpenId(null); }} placement="end" size="md" aria-label={at("bots.details")}>
        {openBot && <BotDetails bot={openBot} teams={teams} onChanged={load} onError={fail} />}
      </Drawer>

      <Drawer isOpen={creating} onOpenChange={setCreating} placement="end" size="md" aria-label={at("bots.createTitle")}>
        {creating && <CreateBots teams={teams} onDone={async () => { setCreating(false); await load(); }} onError={fail} />}
      </Drawer>

      <AlertDialog
        isOpen={confirm === "fill"}
        onOpenChange={(o) => { if (!o) setConfirm(null); }}
        title={at("bots.fillTitle")}
        description={at("bots.fillDesc")}
        confirmLabel={at("bots.fill")}
        cancelLabel={at("common.cancel")}
        onConfirm={fill}
      />
      <AlertDialog
        isOpen={confirm === "delete"}
        onOpenChange={(o) => { if (!o) setConfirm(null); }}
        variant="danger"
        title={at("bots.deleteTitle", { n: data.unassigned })}
        description={at("bots.deleteDesc")}
        confirmLabel={at("bots.deleteFree")}
        cancelLabel={at("common.cancel")}
        onConfirm={removeFree}
      />
    </div>
  );
}

function InfoRow({ label, children }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <dt className="text-body-2-regular text-text-tertiary">{label}</dt>
      <dd className="text-end text-body-2-medium text-text-primary">{children}</dd>
    </div>
  );
}

function TeamSelect({ value, onChange, teams, label }) {
  const { at } = useAdminT();
  return (
    <Select aria-label={label} label={label} selectedKey={value} onSelectionChange={(k) => onChange(String(k))} className="flex-1">
      <SelectItem id={NONE}>{at("bots.noTeam")}</SelectItem>
      {teams.map((tm) => <SelectItem key={tm.id} id={tm.id}>{tm.name}</SelectItem>)}
    </Select>
  );
}

function BotDetails({ bot: b, teams, onChanged, onError }) {
  const { at } = useAdminT();
  const [team, setTeam] = useState(b.teamId || NONE);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setTeam(b.teamId || NONE); }, [b]);

  const save = async () => {
    setBusy(true);
    try {
      await api.assignBotTeam(b.id, team === NONE ? null : team);
      toast(at("bots.assigned"), { status: "success", description: fullName(b) });
      await onChanged();
    } catch (e) { onError(e); } finally { setBusy(false); }
  };

  return (
    <>
      <DrawerHeader title={<span className="flex items-center gap-2"><FlagIcon nationality={b.nationality} size={18} />{fullName(b)}</span>} />
      <DrawerBody>
        <div className="flex flex-col gap-4">
          <div><BotBadge /></div>
          <dl className="divide-y divide-border-table">
            <InfoRow label={at("bots.th.team")}>{b.team?.name || at("bots.noTeam")}</InfoRow>
            <InfoRow label={at("bots.th.role")}>{at("bots.role")}</InfoRow>
            <InfoRow label={at("bots.th.position")}>{b.position || "—"}</InfoRow>
            <InfoRow label={at("bots.nationality")}>{COUNTRIES.find(([c]) => c === b.nationality)?.[1] || b.nationality || "—"}</InfoRow>
            <InfoRow label={at("bots.th.level")}>{b.level}</InfoRow>
            <InfoRow label={at("bots.th.goals")}>{b.totalGoals}</InfoRow>
            <InfoRow label={at("bots.th.matches")}>{b.totalMatches}</InfoRow>
            <InfoRow label={at("users.registered")}>{fmtDate(b.createdAt)}</InfoRow>
          </dl>
          <section className="flex flex-col gap-3 border-t border-border-table pt-4">
            <h3 className="text-body-semibold text-text-primary">{at("bots.assign")}</h3>
            <div className="flex items-end gap-2">
              <TeamSelect value={team} onChange={setTeam} teams={teams} label={at("bots.th.team")} />
              <Button variant="secondary" onClick={save} disabled={busy || team === (b.teamId || NONE)}>{at("common.save")}</Button>
            </div>
          </section>
        </div>
      </DrawerBody>
    </>
  );
}

function CreateBots({ teams, onDone, onError }) {
  const { at } = useAdminT();
  const [team, setTeam] = useState(NONE);
  const [position, setPosition] = useState(AUTO);
  const [nationality, setNationality] = useState(AUTO);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [count, setCount] = useState(1);
  const [busy, setBusy] = useState(false);
  const n = Number.isFinite(count) ? Math.max(1, Math.min(11, count)) : 1;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { bots } = await api.createBots({
        teamId: team === NONE ? null : team,
        position: position === AUTO ? null : position,
        nationality: nationality === AUTO ? null : nationality,
        firstName: n === 1 ? firstName : null,
        lastName: n === 1 ? lastName : null,
        count: n,
      });
      toast(at("bots.created", { n: bots.length }), { status: "success" });
      await onDone();
    } catch (err) { onError(err); } finally { setBusy(false); }
  };

  const input = "w-full rounded-lg border border-border-primary bg-background-primary px-3 py-2 text-body-2-regular text-text-primary";

  return (
    <>
      <DrawerHeader title={at("bots.createTitle")} />
      <DrawerBody>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <p className="text-caption-1-regular text-text-tertiary">{at("bots.createHint")}</p>
          <TeamSelect value={team} onChange={setTeam} teams={teams} label={at("bots.th.team")} />
          <Select label={at("bots.position")} selectedKey={position} onSelectionChange={(k) => setPosition(String(k))}>
            <SelectItem id={AUTO}>{at("bots.anyPosition")}</SelectItem>
            {POSITIONS.map((p) => <SelectItem key={p} id={p}>{p}</SelectItem>)}
          </Select>
          <Select label={at("bots.nationality")} selectedKey={nationality} onSelectionChange={(k) => setNationality(String(k))}>
            <SelectItem id={AUTO}>{at("bots.randomNat")}</SelectItem>
            {COUNTRIES.map(([code, name]) => <SelectItem key={code} id={code}>{name}</SelectItem>)}
          </Select>
          <NumberField label={at("bots.howMany")} value={count} onChange={setCount} minValue={1} maxValue={11} />
          {n === 1 && (
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
                {at("bots.firstName")}
                <input className={input} value={firstName} onChange={(e) => setFirstName(e.target.value)} maxLength={40} />
              </label>
              <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
                {at("bots.lastName")}
                <input className={input} value={lastName} onChange={(e) => setLastName(e.target.value)} maxLength={40} />
              </label>
            </div>
          )}
          <Button type="submit" variant="primary" leadingIcon={RiAddLine} disabled={busy} className="self-start">{at("bots.create")}</Button>
        </form>
      </DrawerBody>
    </>
  );
}
