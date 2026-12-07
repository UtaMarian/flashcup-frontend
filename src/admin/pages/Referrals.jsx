import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  RiUserAddLine, RiCheckboxCircleLine, RiPulseLine, RiUserStarLine, RiCoinLine, RiNotification3Line, RiSendPlaneLine,
} from "@remixicon/react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import { Button } from "@/components/base/buttons/button";
import { AlertDialog } from "@/components/base/modal/modal";
import { toast } from "@/components/base/toast/toast";
import { api } from "../../lib/api";
import { useAdminT } from "../i18n.js";
import { AdminDataTable } from "../DataTable.jsx";
import { Panel, KpiCard, StatusBadge, ErrorBanner, ChartLegend, ChartTooltip, axisProps } from "../ui.jsx";
import { useViz } from "../theme.jsx";

/* ---------------------------------------------------------
   ADMIN · INVITAȚII — players who joined through an invite link/code,
   who brought them (and the rewards they earned), and the weekly
   "invite your friends" notification.
--------------------------------------------------------- */

const BAR_RADIUS = [4, 4, 0, 0];

export default function ReferralsPage() {
  const { at, lang } = useAdminT();
  const viz = useViz();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [confirm, setConfirm] = useState(false);

  const locale = lang === "ro" ? "ro-RO" : lang;
  const num = useCallback((n) => Number(n || 0).toLocaleString(locale), [locale]);
  const date = useCallback((d) => (d ? new Date(d).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }) : "—"), [locale]);
  const dayLabel = useCallback((iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" }), [locale]);
  const recently = useCallback((d) => {
    if (!d) return at("ref.never");
    const days = Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
    return days <= 0 ? at("ref.today") : at("ref.daysAgo", { n: days });
  }, [at]);

  const load = useCallback(() => {
    setLoading(true); setError("");
    return api.adminReferrals()
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  const sendNow = async () => {
    try {
      const r = await api.adminSendInviteReminder();
      toast(r.recipients ? at("ref.remind.sent", { n: r.recipients }) : at("ref.remind.none"), { status: "success" });
      await load();
    } catch (e) {
      toast(at("ref.remind.error"), { status: "error", description: e.message });
    }
  };

  const tot = data?.totals;
  const daily = data?.daily || [];
  const delta = tot && tot.prev7 ? Math.round(((tot.last7 - tot.prev7) / tot.prev7) * 100) : null;

  const referrerCols = useMemo(() => [
    {
      id: "name", header: at("ref.th.referrer"), accessorKey: "name", enableSorting: true, meta: { className: "min-w-48" },
      cell: ({ row: { original: r } }) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-body-2-medium text-text-primary">{r.name || "—"}</span>
          <span className="truncate text-caption-1-regular text-text-tertiary">{[r.team, r.code].filter(Boolean).join(" · ")}</span>
        </span>
      ),
    },
    { id: "joined", header: at("ref.th.joined"), accessorKey: "joined", enableSorting: true, meta: { align: "end" }, cell: ({ getValue }) => <span className="tabular-nums">{num(getValue())}</span> },
    { id: "confirmed", header: at("ref.th.confirmed"), accessorKey: "confirmed", enableSorting: true, meta: { align: "end" }, cell: ({ getValue }) => <span className="tabular-nums">{num(getValue())}</span> },
    { id: "active7", header: at("ref.th.active7"), accessorKey: "active7", enableSorting: true, meta: { align: "end" }, cell: ({ getValue }) => <span className="tabular-nums">{num(getValue())}</span> },
    {
      id: "earned", header: at("ref.th.earned"), accessorKey: "tokensEarned", enableSorting: true, meta: { align: "end" },
      cell: ({ row: { original: r } }) => <span className="whitespace-nowrap tabular-nums">{num(r.tokensEarned)} 🪙 · {num(r.cashEarned)} €</span>,
    },
    { id: "lastInviteAt", header: at("ref.th.lastInvite"), accessorKey: "lastInviteAt", enableSorting: true, meta: { align: "end" }, cell: ({ getValue }) => <span className="whitespace-nowrap">{date(getValue())}</span> },
  ], [at, num, date]);

  const recentCols = useMemo(() => [
    {
      id: "invited", header: at("ref.th.invited"), accessorFn: (r) => r.referred.name, enableSorting: true, meta: { className: "min-w-48" },
      cell: ({ row: { original: r } }) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-body-2-medium text-text-primary">{r.referred.name || "—"}</span>
          <span className="truncate text-caption-1-regular text-text-tertiary">{[r.referred.team, r.referred.email].filter(Boolean).join(" · ")}</span>
        </span>
      ),
    },
    {
      id: "by", header: at("ref.th.by"), accessorFn: (r) => r.referrer.name, enableSorting: true,
      cell: ({ row: { original: r } }) => <span className="truncate">{r.referrer.name || "—"}</span>,
    },
    {
      id: "status", header: at("ref.th.status"), accessorKey: "status", enableSorting: true,
      cell: ({ getValue }) => getValue() === "COMPLETED"
        ? <StatusBadge tone="ok">{at("ref.status.done")}</StatusBadge>
        : <StatusBadge tone="warning">{at("ref.status.pending")}</StatusBadge>,
    },
    { id: "createdAt", header: at("ref.th.signedUp"), accessorKey: "createdAt", enableSorting: true, cell: ({ getValue }) => <span className="whitespace-nowrap">{date(getValue())}</span> },
    {
      id: "lastLogin", header: at("ref.th.lastLogin"), accessorFn: (r) => r.referred.lastLoginAt || "", enableSorting: true, meta: { align: "end" },
      cell: ({ row: { original: r } }) => <span className="whitespace-nowrap">{recently(r.referred.lastLoginAt)}</span>,
    },
  ], [at, date, recently]);

  const nudge = data?.weeklyNudge;

  return (
    <div className="flex flex-col gap-4">
      <ErrorBanner>{error}</ErrorBanner>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard
          icon={RiUserAddLine} label={at("ref.kpi.signups")} value={tot ? num(tot.signups) : "—"}
          sub={tot ? at("ref.kpi.signupsSub", { pct: tot.shareOfPlayers }) : ""}
          spark={daily.map((d) => d.signups)}
          delta={delta == null ? undefined : { value: delta, caption: at("ref.kpi.vsPrev", { n: tot.last7, p: tot.prev7 }) }}
        />
        <KpiCard
          icon={RiCheckboxCircleLine} label={at("ref.kpi.confirmed")} value={tot ? num(tot.confirmed) : "—"}
          sub={tot ? at("ref.kpi.confirmedSub", { pct: tot.conversionPct, n: tot.pending }) : ""}
          spark={daily.map((d) => d.confirmed)} sparkColor={viz.series2}
        />
        <KpiCard icon={RiPulseLine} label={at("ref.kpi.active")} value={tot ? num(tot.active7) : "—"} sub={at("ref.kpi.activeSub")} />
        <KpiCard icon={RiUserStarLine} label={at("ref.kpi.referrers")} value={tot ? num(tot.referrers) : "—"} sub={at("ref.kpi.referrersSub")} />
        <KpiCard icon={RiCoinLine} label={at("ref.kpi.paid")} value={tot ? `${num(tot.tokensPaid)} 🪙` : "—"} sub={tot ? `${num(tot.cashPaid)} €` : ""} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[2fr_1fr]">
        <Panel title={at("ref.daily.title")} description={at("ref.daily.desc")}
          actions={<ChartLegend items={[{ label: at("ref.daily.signups"), color: viz.series1 }, { label: at("ref.daily.confirmed"), color: viz.series2 }]} />}>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={daily} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="20%">
              <CartesianGrid vertical={false} stroke={viz.grid} />
              <XAxis dataKey="date" tickFormatter={dayLabel} minTickGap={28} {...axisProps(viz)} />
              <YAxis width={32} allowDecimals={false} {...axisProps(viz)} />
              <Tooltip
                cursor={{ fill: "rgba(128,128,128,0.12)" }}
                content={<ChartTooltip
                  title={(d) => dayLabel(d.date)}
                  rows={(d) => [
                    { label: at("ref.daily.signups"), value: d.signups, color: viz.series1 },
                    { label: at("ref.daily.confirmed"), value: d.confirmed, color: viz.series2 },
                  ]}
                />}
              />
              <Bar dataKey="signups" fill={viz.series1} radius={BAR_RADIUS} maxBarSize={12} isAnimationActive={false} />
              <Bar dataKey="confirmed" fill={viz.series2} radius={BAR_RADIUS} maxBarSize={12} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title={at("ref.remind.title")} description={at("ref.remind.desc")}>
          <div className="flex h-full flex-col gap-3">
            <div className="flex items-start gap-3 rounded-xl bg-background-tertiary-default p-3">
              <RiNotification3Line className="mt-0.5 size-5 shrink-0 text-text-tertiary" aria-hidden />
              <div className="min-w-0 text-body-2-regular text-text-secondary">
                {nudge
                  ? at("ref.remind.last", { week: nudge.week, date: date(nudge.sentAt), n: num(nudge.recipients) })
                  : at("ref.remind.never")}
              </div>
            </div>
            <p className="text-caption-1-regular text-text-tertiary">{at("ref.remind.schedule")}</p>
            <div className="mt-auto">
              <Button variant="secondary" size="small" leadingIcon={RiSendPlaneLine} onClick={() => setConfirm(true)}>{at("ref.remind.btn")}</Button>
            </div>
          </div>
        </Panel>
      </div>

      <Panel title={at("ref.top.title")} description={at("ref.top.desc")} bodyClassName="p-0 pb-3">
        <AdminDataTable
          label={at("ref.top.title")}
          columns={referrerCols}
          data={data?.referrers || []}
          getRowId={(r) => r.id}
          isLoading={loading}
          emptyText={at("ref.empty")}
          initialSorting={[{ id: "confirmed", desc: true }]}
          pageSize={10}
        />
      </Panel>

      <Panel title={at("ref.recent.title")} description={at("ref.recent.desc")} bodyClassName="p-0 pb-3">
        <AdminDataTable
          label={at("ref.recent.title")}
          columns={recentCols}
          data={data?.recent || []}
          getRowId={(r) => r.id}
          isLoading={loading}
          emptyText={at("ref.empty")}
          initialSorting={[{ id: "createdAt", desc: true }]}
          pageSize={15}
        />
      </Panel>

      <AlertDialog
        isOpen={confirm}
        onOpenChange={setConfirm}
        title={at("ref.remind.confirmTitle")}
        description={at("ref.remind.confirmDesc")}
        confirmLabel={at("ref.remind.btn")}
        cancelLabel={at("common.cancel")}
        onConfirm={sendNow}
      />
    </div>
  );
}
