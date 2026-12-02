import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RiRefreshLine, RiCalendarLine, RiListUnordered, RiCalendarEventLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Select, SelectItem } from "@/components/base/select/select";
import { SearchField } from "@/components/base/search-field/search-field";
import { cx } from "@/utils/cx";
import { api } from "../../lib/api";
import { Badge, normalizeTeam, COMPETITION_META, LeagueFlag } from "../../ui.jsx";
import { Panel, StatusBadge, EmptyState } from "../ui.jsx";
import { AdminDataTable } from "../DataTable.jsx";
import { MonthGrid, MonthNav, monthCells, startOfDay, sameDay, firstOfMonth, DAY_MS } from "../MonthGrid.jsx";

/* ---------------------------------------------------------
   ADMIN · PROGRAM COMPETIȚII — every match of every competition
   (GET /api/admin/fixtures?from&to). Month calendar with a day
   panel, or a sortable list; filters by competition, status, team.
--------------------------------------------------------- */

const COMP_ORDER = ["LIGA", "CUPA_INTERNA", "SUPERCUPA_NATIONALA", "CUPA_CAMPIONILOR", "CUPA_INTERNATIONALA", "SUPERCUPA_INTERNATIONALA"];
const STATUS = {
  SCHEDULED: { label: "Programat", tone: "info" },
  LIVE: { label: "Live", tone: "critical" },
  PLAYED: { label: "Jucat", tone: "unknown" },
};
const ROUND_LABEL = { F: "Finală", SF: "Semifinală", QF: "Sferturi", R16: "Optimi", R32: "Șaisprezecimi" };
const ALL = "all";

const meta = (type) => COMPETITION_META[type] || { label: type || "—", accent: "#5B6660", tint: "#EEF0ED" };
const roundText = (m) => (m.bracketRound ? ROUND_LABEL[m.bracketRound] || m.bracketRound : m.round ? `Etapa ${m.round}` : "");
const timeText = (iso) => new Date(iso).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" });
const scoreText = (m) => (m.status === "PLAYED" ? `${m.homeGoals}–${m.awayGoals}${m.penaltyScore ? ` (p ${m.penaltyScore})` : ""}` : "vs");

function TeamCell({ team, align = "start" }) {
  return (
    <span className={cx("flex min-w-0 items-center gap-1.5", align === "end" && "flex-row-reverse text-end")}>
      {team && <Badge team={normalizeTeam(team)} size={18} />}
      <span className="truncate">{team?.name || "De stabilit"}</span>
    </span>
  );
}

function MatchStatus({ status }) {
  const s = STATUS[status] || { label: status, tone: "unknown" };
  return <StatusBadge tone={s.tone}>{s.label}</StatusBadge>;
}

export default function FixturesPage() {
  const [view, setView] = useState("calendar");
  const [month, setMonth] = useState(() => firstOfMonth());
  const [selected, setSelected] = useState(() => startOfDay(new Date()));
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [hidden, setHidden] = useState(() => new Set());
  const [status, setStatus] = useState("");
  const [team, setTeam] = useState("");

  const cells = useMemo(() => monthCells(month), [month]);
  const load = useCallback(() => {
    setLoading(true); setError("");
    const from = startOfDay(cells[0]);
    const to = new Date(startOfDay(cells[41]).getTime() + DAY_MS);
    api.getAdminFixtures(from.toISOString(), to.toISOString())
      .then(({ matches }) => setMatches(matches))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [cells]);
  useEffect(load, [load]);

  const types = useMemo(() => {
    const present = new Set(matches.map((m) => m.league?.type).filter(Boolean));
    return COMP_ORDER.filter((t) => present.has(t)).concat([...present].filter((t) => !COMP_ORDER.includes(t)));
  }, [matches]);

  const shown = useMemo(() => {
    const q = team.trim().toLowerCase();
    return matches.filter((m) => !hidden.has(m.league?.type)
      && (!status || m.status === status)
      && (!q || m.homeTeam?.name?.toLowerCase().includes(q) || m.awayTeam?.name?.toLowerCase().includes(q)));
  }, [matches, hidden, status, team]);

  const byDay = useMemo(() => {
    const map = new Map();
    for (const m of shown) {
      const k = startOfDay(m.scheduledAt).getTime();
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(m);
    }
    return map;
  }, [shown]);

  const toggle = (type) => setHidden((h) => { const n = new Set(h); n.has(type) ? n.delete(type) : n.add(type); return n; });
  const goToday = () => { const d = new Date(); setMonth(firstOfMonth(d)); setSelected(startOfDay(d)); };

  return (
    <div className="flex flex-col gap-4">
      {/* Filters — one row */}
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl aria-label="Vizualizare" selectedKeys={[view]} onSelectionChange={(k) => { const v = [...k][0]; if (v) setView(String(v)); }}>
          <SegmentedControlItem id="calendar"><span className="inline-flex items-center gap-1.5"><RiCalendarLine className="size-4" aria-hidden />Calendar</span></SegmentedControlItem>
          <SegmentedControlItem id="list"><span className="inline-flex items-center gap-1.5"><RiListUnordered className="size-4" aria-hidden />Listă</span></SegmentedControlItem>
        </SegmentedControl>
        <SearchField aria-label="Caută echipa" placeholder="Caută echipa" value={team} onChange={setTeam} size="small" shape="rounded" className="w-full sm:w-56" />
        <Select aria-label="Status" size="sm" selectedKey={status || ALL} onSelectionChange={(k) => setStatus(k === ALL ? "" : String(k))} className="w-auto min-w-36">
          <SelectItem id={ALL}>Toate statusurile</SelectItem>
          {Object.entries(STATUS).map(([id, s]) => <SelectItem key={id} id={id}>{s.label}</SelectItem>)}
        </Select>
        <span className="ms-auto text-caption-1-regular text-text-tertiary">{shown.length} meciuri</span>
        <Button variant="secondary" size="small" iconOnly leadingIcon={RiRefreshLine} aria-label="Reîncarcă" onClick={load} disabled={loading} />
      </div>

      {/* Competitions: legend that doubles as a filter */}
      {types.length > 0 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Competiții">
          {types.map((type) => {
            const mt = meta(type);
            const off = hidden.has(type);
            const n = matches.filter((m) => m.league?.type === type).length;
            return (
              <button
                key={type} type="button" onClick={() => toggle(type)} aria-pressed={!off}
                className={cx(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-caption-1-semibold outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                  off ? "border-border-table bg-background-primary-default text-text-tertiary line-through" : "border-transparent",
                )}
                style={off ? undefined : { background: mt.tint, color: mt.accent }}
              >
                <span className="size-2 rounded-[2px]" style={{ background: off ? "var(--color-border-table)" : mt.accent }} />
                {mt.label}<span className="tabular-nums opacity-70">{n}</span>
              </button>
            );
          })}
        </div>
      )}

      {error && <div role="alert" className="rounded-xl border border-border-error-default bg-background-tertiary-error px-4 py-3 text-body-2-medium text-text-error-primary">{error}</div>}

      {view === "calendar" ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <Panel>
            <div className="flex flex-col gap-3">
              <MonthNav month={month} onChange={setMonth} onToday={goToday} />
              <MonthGrid
                month={month}
                selected={selected}
                onDayPress={(d) => setSelected(startOfDay(d))}
                renderDay={(day) => {
                  const list = byDay.get(startOfDay(day).getTime()) || [];
                  return types
                    .map((type) => [type, list.filter((m) => m.league?.type === type).length])
                    .filter(([, n]) => n)
                    .map(([type, n]) => {
                      const mt = meta(type);
                      return (
                        <span key={type} title={`${mt.label}: ${n} ${n === 1 ? "meci" : "meciuri"}`}
                          className="truncate rounded-[4px] border-s-[3px] px-1 py-0.5 text-[10px] font-semibold leading-tight"
                          style={{ background: mt.tint, color: mt.accent, borderColor: mt.accent }}>
                          {mt.label}{n > 1 ? ` ×${n}` : ""}
                        </span>
                      );
                    });
                }}
              />
            </div>
          </Panel>
          <DayPanel day={selected} matches={byDay.get(startOfDay(selected).getTime()) || []} />
        </div>
      ) : (
        <Panel bodyClassName="p-0 pb-3">
          <MonthNavBar month={month} onChange={setMonth} onToday={goToday} />
          <MatchTable matches={shown} loading={loading} />
        </Panel>
      )}
    </div>
  );
}

function MonthNavBar(props) {
  return <div className="px-5 pt-4 pb-3"><MonthNav {...props} /></div>;
}

function DayPanel({ day, matches }) {
  const groups = useMemo(() => {
    const g = new Map();
    for (const m of matches) {
      const key = m.league?.id || "?";
      if (!g.has(key)) g.set(key, { league: m.league, matches: [] });
      g.get(key).matches.push(m);
    }
    return [...g.values()].sort((a, b) => COMP_ORDER.indexOf(a.league?.type) - COMP_ORDER.indexOf(b.league?.type));
  }, [matches]);

  return (
    <Panel
      title={<span className="capitalize">{day.toLocaleDateString("ro-RO", { weekday: "long", day: "numeric", month: "long" })}</span>}
      description={sameDay(day, new Date()) ? "Azi" : `${matches.length} ${matches.length === 1 ? "meci" : "meciuri"}`}
    >
      {groups.length === 0 ? (
        <EmptyState><span className="inline-flex items-center gap-2"><RiCalendarEventLine className="size-4" aria-hidden />Niciun meci în această zi.</span></EmptyState>
      ) : (
        <div className="flex flex-col gap-4">
          {groups.map(({ league, matches: ms }) => {
            const mt = meta(league?.type);
            return (
              <div key={league?.id || "?"}>
                <div className="mb-1.5 flex items-center gap-2">
                  <span className="size-2.5 rounded-[3px]" style={{ background: mt.accent }} />
                  {league?.flag && <LeagueFlag flag={league.flag} size={14} />}
                  <span className="truncate text-caption-1-semibold text-text-primary">{league?.name || mt.label}</span>
                  {league?.seasonNumber != null && <span className="text-caption-1-regular text-text-tertiary">· Sezonul {league.seasonNumber}</span>}
                </div>
                <ul className="divide-y divide-border-table overflow-hidden rounded-xl border border-border-table">
                  {ms.map((m) => (
                    <li key={m.id} className="grid grid-cols-[3rem_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-3 py-2 text-body-2-regular text-text-primary">
                      <span className="text-caption-1-regular tabular-nums text-text-tertiary">{timeText(m.scheduledAt)}</span>
                      <TeamCell team={m.homeTeam} align="end" />
                      <span className="min-w-12 text-center text-body-2-semibold tabular-nums">{scoreText(m)}</span>
                      <TeamCell team={m.awayTeam} />
                      <span className="col-span-4 flex items-center justify-between gap-2 ps-[3.5rem]">
                        <span className="text-caption-1-regular text-text-tertiary">{roundText(m)}</span>
                        <MatchStatus status={m.status} />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

function MatchTable({ matches, loading }) {
  const columns = useMemo(() => [
    {
      id: "scheduledAt", header: "Data", accessorFn: (m) => new Date(m.scheduledAt).getTime(), enableSorting: true,
      cell: ({ row: { original: m } }) => (
        <span className="whitespace-nowrap tabular-nums text-text-secondary">
          {new Date(m.scheduledAt).toLocaleDateString("ro-RO", { day: "numeric", month: "short" })} · {timeText(m.scheduledAt)}
        </span>
      ),
    },
    {
      id: "competition", header: "Competiție", accessorFn: (m) => meta(m.league?.type).label, enableSorting: true,
      cell: ({ row: { original: m } }) => {
        const mt = meta(m.league?.type);
        return (
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: mt.accent }} />
            <span className="truncate">{m.league?.name || mt.label}</span>
          </span>
        );
      },
    },
    { id: "home", header: "Gazde", enableSorting: false, meta: { align: "end", className: "min-w-40" }, cell: ({ row: { original: m } }) => <TeamCell team={m.homeTeam} align="end" /> },
    { id: "score", header: "Scor", enableSorting: false, meta: { className: "text-center" }, cell: ({ row: { original: m } }) => <span className="font-semibold tabular-nums">{scoreText(m)}</span> },
    { id: "away", header: "Oaspeți", enableSorting: false, meta: { className: "min-w-40" }, cell: ({ row: { original: m } }) => <TeamCell team={m.awayTeam} /> },
    { id: "round", header: "Rundă", accessorFn: roundText, enableSorting: false, cell: ({ getValue }) => <span className="text-text-tertiary">{getValue()}</span> },
    { id: "status", header: "Status", accessorKey: "status", enableSorting: true, cell: ({ row: { original: m } }) => <MatchStatus status={m.status} /> },
  ], []);

  return (
    <AdminDataTable
      label="Meciuri"
      columns={columns}
      data={matches}
      getRowId={(m) => m.id}
      isLoading={loading}
      emptyText="Niciun meci în această lună cu filtrele alese."
      pageSize={50}
      initialSorting={[{ id: "scheduledAt", desc: false }]}
    />
  );
}
