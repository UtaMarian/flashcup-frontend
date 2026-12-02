import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RiFilterOffLine, RiProhibitedLine, RiCheckboxCircleLine, RiShieldUserLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Select, SelectItem } from "@/components/base/select/select";
import { SearchField } from "@/components/base/search-field/search-field";
import { NumberField } from "@/components/base/number-field/number-field";
import { Drawer, DrawerHeader, DrawerBody } from "@/components/base/drawer/drawer";
import { AlertDialog } from "@/components/base/modal/modal";
import { toast } from "@/components/base/toast/toast";
import { api } from "../../lib/api";
import { fmtCompact, fmtExact, fmtDate, ResourceIcon, RESOURCE_ICON } from "../../ui.jsx";
import { useAdminT } from "../i18n.js";
import { AdminDataTable } from "../DataTable.jsx";
import { Panel, StatusBadge } from "../ui.jsx";

/* ---------------------------------------------------------
   ADMIN · UTILIZATORI — server-side filtered, sorted and paged list;
   a row opens a drawer with the account and its actions.
--------------------------------------------------------- */

const PAGE_SIZE = 25;
const ROLES = ["PLAYER", "MANAGER", "ADMIN"];
const STATUSES = ["ACTIVE", "SUSPENDED", "BANNED"];
const POS_GROUPS = ["GK", "DEF", "MID", "FWD"];
const ALL = "all";
const STATUS_TONE = { ACTIVE: "ok", SUSPENDED: "warning", BANNED: "critical" };
const ROLE_CLS = {
  ADMIN: "bg-status-purple-background text-status-purple-text",
  MANAGER: "bg-status-blue-background text-status-blue-text",
  PLAYER: "bg-background-tertiary-default text-text-secondary",
};

const fullName = (u) => `${u.firstName} ${u.lastName}`.trim();
const initials = (u) => `${u.firstName?.[0] || ""}${u.lastName?.[0] || ""}`.toUpperCase() || "?";

function Avatar({ user, size = "size-8" }) {
  return user.avatarUrl
    ? <img src={user.avatarUrl} alt="" className={`${size} shrink-0 rounded-full object-cover`} />
    : <span className={`${size} flex shrink-0 items-center justify-center rounded-full bg-accent-100 text-caption-1-semibold text-accent-800`}>{initials(user)}</span>;
}

function Money({ kind, value }) {
  return (
    <span className="inline-flex items-center gap-1.5 tabular-nums" title={fmtExact(value)}>
      <ResourceIcon cell={RESOURCE_ICON[kind]} size={14} />{fmtCompact(value)}
    </span>
  );
}

/** Toolbar select whose "all" option maps to an empty filter. */
function FilterSelect({ label, value, onChange, children }) {
  return (
    <Select
      aria-label={label}
      size="sm"
      selectedKey={value || ALL}
      onSelectionChange={(k) => onChange(k === ALL ? "" : String(k))}
      className="w-auto min-w-36"
    >
      {children}
    </Select>
  );
}

export default function UsersPage() {
  const { at, t } = useAdminT();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [teamId, setTeamId] = useState("");
  const [position, setPosition] = useState("");
  const [minLevel, setMinLevel] = useState(NaN);
  const [sorting, setSorting] = useState([{ id: "registeredAt", desc: true }]);

  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [teams, setTeams] = useState([]);
  const [openId, setOpenId] = useState(null);
  const [openUser, setOpenUser] = useState(null);

  useEffect(() => { const to = setTimeout(() => setDebounced(query.trim()), 250); return () => clearTimeout(to); }, [query]);
  useEffect(() => { api.listTeams().then(({ teams }) => setTeams(teams)).catch(() => {}); }, []);

  const params = useMemo(() => ({
    search: debounced || undefined,
    role: role || undefined,
    status: status || undefined,
    teamId: teamId || undefined,
    position: position || undefined,
    minLevel: Number.isFinite(minLevel) && minLevel > 0 ? minLevel : undefined,
    sort: sorting[0]?.id,
    dir: sorting[0]?.desc ? "desc" : "asc",
  }), [debounced, role, status, teamId, position, minLevel, sorting]);

  // A filter or sort change starts again from page 1 — in the same render,
  // so no request goes out with the previous page's offset.
  const [pageState, setPageState] = useState({ params, page: 1 });
  const page = pageState.params === params ? pageState.page : 1;
  const setPage = (p) => setPageState({ params, page: p });

  const load = useCallback(() => {
    setLoading(true); setError("");
    return api.listUsers({ ...params, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE })
      .then(({ users, total }) => { setUsers(users); setTotal(total); return users; })
      .catch((e) => { setError(e.message); return []; })
      .finally(() => setLoading(false));
  }, [params, page]);
  useEffect(() => { load(); }, [load]);

  const filtered = !!(query || role || status || teamId || position || Number.isFinite(minLevel));
  const reset = () => { setQuery(""); setRole(""); setStatus(""); setTeamId(""); setPosition(""); setMinLevel(NaN); };

  const columns = useMemo(() => [
    {
      id: "firstName", header: t("ua.th.user"), enableSorting: true,
      meta: { className: "min-w-56" },
      cell: ({ row: { original: u } }) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar user={u} />
          <div className="min-w-0">
            <div className="truncate text-body-2-medium text-text-primary">{fullName(u)}</div>
            <div className="truncate text-caption-1-regular text-text-tertiary">{u.email}</div>
          </div>
        </div>
      ),
    },
    { id: "team", header: t("ua.th.team"), enableSorting: false, cell: ({ row: { original: u } }) => u.team?.name || <span className="text-text-tertiary">{t("ua.freeAgent")}</span> },
    {
      id: "role", header: t("ua.th.role"), enableSorting: false,
      cell: ({ row: { original: u } }) => <span className={`rounded-md px-1.5 py-0.5 text-caption-1-semibold ${ROLE_CLS[u.role]}`}>{t(`role.${u.role}`)}</span>,
    },
    { id: "level", header: t("ua.th.level"), enableSorting: true, meta: { align: "end" }, cell: ({ row: { original: u } }) => <span className="tabular-nums">{u.level}</span> },
    { id: "cash", header: t("ua.th.cash"), enableSorting: true, meta: { align: "end" }, cell: ({ row: { original: u } }) => <Money kind="CASH" value={u.cash} /> },
    { id: "tokens", header: t("ua.th.tokens"), enableSorting: true, meta: { align: "end" }, cell: ({ row: { original: u } }) => <Money kind="TOKENS" value={u.tokens} /> },
    {
      id: "lastLoginAt", header: t("ua.th.lastLogin"), enableSorting: true,
      cell: ({ row: { original: u } }) => <span className="whitespace-nowrap text-text-secondary">{u.lastLoginAt ? fmtDate(u.lastLoginAt) : t("ua.never")}</span>,
    },
    {
      id: "registeredAt", header: at("users.registered"), enableSorting: true,
      cell: ({ row: { original: u } }) => <span className="whitespace-nowrap text-text-secondary">{fmtDate(u.registeredAt)}</span>,
    },
    { id: "status", header: t("ua.th.status"), enableSorting: false, cell: ({ row: { original: u } }) => <StatusBadge tone={STATUS_TONE[u.status]}>{t(`ua.status.${u.status}`)}</StatusBadge> },
  ], [t, at]);

  const openRow = (id) => { setOpenId(id); setOpenUser(users.find((u) => u.id === id) || null); };
  const afterChange = async (updated) => {
    if (updated) setOpenUser(updated);
    const list = await load();
    const fresh = list.find((u) => u.id === openId);
    if (fresh) setOpenUser(fresh);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Filters — one row */}
      <div className="flex flex-wrap items-center gap-2">
        <SearchField
          aria-label={t("ua.searchNameEmail")}
          placeholder={t("ua.searchNameEmail")}
          value={query}
          onChange={setQuery}
          isLoading={loading && !!debounced}
          size="small"
          shape="rounded"
          className="w-full sm:w-64"
        />
        <FilterSelect label={at("users.role")} value={role} onChange={setRole}>
          <SelectItem id={ALL}>{at("users.allRoles")}</SelectItem>
          {ROLES.map((r) => <SelectItem key={r} id={r}>{t(`role.${r}`)}</SelectItem>)}
        </FilterSelect>
        <FilterSelect label={t("ua.th.status")} value={status} onChange={setStatus}>
          <SelectItem id={ALL}>{at("users.allStatuses")}</SelectItem>
          {STATUSES.map((s) => <SelectItem key={s} id={s}>{t(`ua.status.${s}`)}</SelectItem>)}
        </FilterSelect>
        <FilterSelect label={at("users.team")} value={teamId} onChange={setTeamId}>
          <SelectItem id={ALL}>{t("ua.allTeams")}</SelectItem>
          <SelectItem id="none">{t("ua.freeAgent")}</SelectItem>
          {teams.map((tm) => <SelectItem key={tm.id} id={tm.id}>{tm.name}</SelectItem>)}
        </FilterSelect>
        <FilterSelect label={at("users.position")} value={position} onChange={setPosition}>
          <SelectItem id={ALL}>{t("posgrp.ALL")}</SelectItem>
          {POS_GROUPS.map((p) => <SelectItem key={p} id={p}>{t(`posgrp.${p}`)}</SelectItem>)}
        </FilterSelect>
        <NumberField
          aria-label={t("trf.minLevel")}
          placeholder={t("trf.minLevel")}
          value={minLevel}
          onChange={setMinLevel}
          minValue={1}
          size="small"
          hideSteppers
          className="w-28"
        />
        {filtered && (
          <Button variant="ghost" size="small" leadingIcon={RiFilterOffLine} onClick={reset}>{t("ua.reset")}</Button>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-border-error-default bg-background-tertiary-error px-4 py-3 text-body-2-medium text-text-error-primary">{error}</div>
      )}

      <Panel bodyClassName="p-0 pb-3">
        <AdminDataTable
          label={t("nav.users")}
          manual
          columns={columns}
          data={users}
          getRowId={(u) => u.id}
          isLoading={loading}
          emptyText={t("ua.noUsers")}
          sorting={sorting}
          onSortingChange={setSorting}
          page={page}
          pageCount={Math.max(1, Math.ceil(total / PAGE_SIZE))}
          onPageChange={setPage}
          onRowAction={openRow}
          footerStart={at("users.count", { n: total })}
        />
      </Panel>

      <Drawer
        isOpen={!!openId}
        onOpenChange={(o) => { if (!o) { setOpenId(null); setOpenUser(null); } }}
        placement="end"
        size="md"
        aria-label={at("users.details")}
      >
        {openUser && <UserDetails user={openUser} teams={teams} onChanged={afterChange} />}
      </Drawer>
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

function Section({ title, hint, children }) {
  return (
    <section className="flex flex-col gap-3 border-t border-border-table pt-4">
      <div>
        <h3 className="text-body-semibold text-text-primary">{title}</h3>
        {hint && <p className="text-caption-1-regular text-text-tertiary">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function UserDetails({ user: u, teams, onChanged }) {
  const { at, t } = useAdminT();
  const [team, setTeam] = useState(u.team?.id || "none");
  const [role, setRole] = useState(u.role);
  const [cash, setCash] = useState(NaN);
  const [tokens, setTokens] = useState(NaN);
  const [busy, setBusy] = useState("");
  const [confirm, setConfirm] = useState(null); // "ban" | "unban" | "admin"

  // A fresh copy of the user (after an action) resets the editors.
  useEffect(() => { setTeam(u.team?.id || "none"); setRole(u.role); }, [u]);

  const run = async (key, fn, okMsg) => {
    setBusy(key);
    try {
      const res = await fn();
      toast(okMsg, { status: "success", description: fullName(u) });
      await onChanged(res?.user);
    } catch (e) {
      toast(at("users.toast.error"), { status: "error", description: e.message });
      throw e;
    } finally {
      setBusy("");
    }
  };

  const saveTeam = () => run("team", () => api.assignUserTeam(u.id, team === "none" ? null : team), at("users.toast.team")).catch(() => {});
  const saveRole = () => (role === "ADMIN" && u.role !== "ADMIN"
    ? setConfirm("admin")
    : run("role", () => api.setUserRole(u.id, role), at("users.toast.role")).catch(() => {}));
  const grant = () => {
    const c = Number.isFinite(cash) ? cash : 0, k = Number.isFinite(tokens) ? tokens : 0;
    if (!c && !k) return;
    run("grant", () => api.grantEconomy(u.id, { cash: c || undefined, tokens: k || undefined }), at("users.toast.grant"))
      .then(() => { setCash(NaN); setTokens(NaN); })
      .catch(() => {});
  };

  const banned = u.status === "BANNED";
  const name = fullName(u);

  return (
    <>
      <DrawerHeader
        title={
          <span className="flex items-center gap-3">
            <Avatar user={u} size="size-10" />
            <span className="min-w-0">
              <span className="block truncate">{name}</span>
              <span className="block truncate text-body-2-regular text-text-tertiary">{u.email}</span>
            </span>
          </span>
        }
      />
      <DrawerBody>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={STATUS_TONE[u.status]}>{t(`ua.status.${u.status}`)}</StatusBadge>
            <span className={`rounded-md px-1.5 py-0.5 text-caption-1-semibold ${ROLE_CLS[u.role]}`}>{t(`role.${u.role}`)}</span>
          </div>

          <dl className="divide-y divide-border-table">
            <InfoRow label={at("users.team")}>{u.team?.name || t("ua.freeAgent")}</InfoRow>
            <InfoRow label={at("users.position")}>{u.position || "—"}</InfoRow>
            <InfoRow label={t("ua.th.level")}>{u.level}</InfoRow>
            <InfoRow label={t("ua.th.cash")}><Money kind="CASH" value={u.cash} /></InfoRow>
            <InfoRow label={t("ua.th.tokens")}><Money kind="TOKENS" value={u.tokens} /></InfoRow>
            <InfoRow label={at("users.registered")}>{fmtDate(u.registeredAt)}</InfoRow>
            <InfoRow label={t("ua.th.lastLogin")}>{u.lastLoginAt ? fmtDate(u.lastLoginAt) : t("ua.never")}</InfoRow>
          </dl>

          <Section title={at("users.team")}>
            <div className="flex items-end gap-2">
              <Select aria-label={at("users.team")} selectedKey={team} onSelectionChange={(k) => setTeam(String(k))} className="flex-1">
                <SelectItem id="none">{t("ua.freeAgent")}</SelectItem>
                {teams.map((tm) => <SelectItem key={tm.id} id={tm.id}>{tm.name}</SelectItem>)}
              </Select>
              <Button variant="secondary" onClick={saveTeam} disabled={busy === "team" || team === (u.team?.id || "none")}>{at("common.save")}</Button>
            </div>
          </Section>

          <Section title={at("users.role")}>
            <div className="flex items-end gap-2">
              <Select aria-label={at("users.role")} selectedKey={role} onSelectionChange={(k) => setRole(String(k))} className="flex-1">
                {ROLES.map((r) => <SelectItem key={r} id={r}>{t(`role.${r}`)}</SelectItem>)}
              </Select>
              <Button variant="secondary" onClick={saveRole} disabled={busy === "role" || role === u.role}>{at("common.save")}</Button>
            </div>
          </Section>

          <Section title={at("users.grant")} hint={at("users.grantHint")}>
            <div className="grid grid-cols-2 gap-2">
              <NumberField label={t("ua.th.cash")} value={cash} onChange={setCash} />
              <NumberField label={t("ua.th.tokens")} value={tokens} onChange={setTokens} />
            </div>
            <Button
              variant="primary"
              onClick={grant}
              disabled={busy === "grant" || (!(Number.isFinite(cash) && cash) && !(Number.isFinite(tokens) && tokens))}
              className="self-start"
            >
              {at("users.grantBtn")}
            </Button>
          </Section>

          <Section title={at("users.danger")}>
            {u.status === "SUSPENDED" ? (
              <p className="text-body-2-regular text-text-tertiary">{at("users.suspended")}</p>
            ) : banned ? (
              <Button variant="secondary" leadingIcon={RiCheckboxCircleLine} onClick={() => setConfirm("unban")} className="self-start">{t("ua.reactivate")}</Button>
            ) : (
              <Button variant="danger" leadingIcon={RiProhibitedLine} onClick={() => setConfirm("ban")} className="self-start">{t("ua.ban")}</Button>
            )}
          </Section>
        </div>
      </DrawerBody>

      <AlertDialog
        isOpen={confirm === "ban" || confirm === "unban"}
        onOpenChange={(o) => { if (!o) setConfirm(null); }}
        variant={confirm === "ban" ? "danger" : "default"}
        title={at(confirm === "ban" ? "users.banTitle" : "users.unbanTitle", { name })}
        description={at(confirm === "ban" ? "users.banDesc" : "users.unbanDesc")}
        confirmLabel={confirm === "ban" ? t("ua.ban") : t("ua.reactivate")}
        cancelLabel={at("common.cancel")}
        onConfirm={() => run(confirm, () => api.setUserBan(u.id, !banned), at(banned ? "users.toast.unban" : "users.toast.ban"))}
      />
      <AlertDialog
        isOpen={confirm === "admin"}
        onOpenChange={(o) => { if (!o) setConfirm(null); }}
        variant="default"
        icon={RiShieldUserLine}
        title={at("users.adminTitle", { name })}
        description={at("users.adminDesc")}
        confirmLabel={at("common.save")}
        cancelLabel={at("common.cancel")}
        onConfirm={() => run("role", () => api.setUserRole(u.id, role), at("users.toast.role"))}
      />
    </>
  );
}
