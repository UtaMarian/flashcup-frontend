import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  RiRefreshLine, RiTable2, RiBarChartBoxLine, RiUserLine, RiGroupLine, RiUserAddLine, RiRepeatLine,
  RiLiveLine,
} from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { cx } from "@/utils/cx";
import { api } from "../../lib/api";
import { setVisibleInterval } from "../../lib/poll";
import { fmtCompact } from "../../ui.jsx";
import { Panel, KpiCard, ChartLegend, EmptyState, BarList } from "../ui.jsx";
import { useViz } from "../theme.jsx";
import { EngagementChart, FlowChart, TransfersChart, dayLabel } from "./dashboard/charts.jsx";
import { AttentionPanel, SystemPanel, buildAttention } from "./dashboard/attention.jsx";

/* ---------------------------------------------------------
   ADMIN · DASHBOARD — engagement, retention, feature usage, economy,
   transfers and live matches (GET /api/admin/stats), plus what needs
   attention now and system health.
--------------------------------------------------------- */

const FEATURE_LABEL = {
  TRAIN: "Antrenament", CHOREO: "Coregrafii", PREDICT: "Predicții", CHANT: "Scandări (live)",
  MATCH_CHAT: "Chat meci live", DM: "Mesaje private", POST: "Postări club", DAILY_GIFT: "Cadou zilnic",
  WHEEL_SPIN: "Roata recompenselor", POSITION_CHANGE: "Schimbare poziție", SUPERBET: "Superpariu",
  TRAIT: "Specializări", TOKEN_ENERGY: "Reîncărcare energie", REWARD_COLLECT: "Recompense colectate",
  MISSION_CLAIM: "Misiuni colectate", ACHIEVEMENT_CLAIM: "Realizări colectate",
};
const REASON_LABEL = {
  DAILY_GIFT: "Cadou zilnic", MATCH_REWARD: "Recompense meci", LEVEL_UP_REWARD: "Level up", SEASON_REWARD: "Premii influență sezon",
  PREDICTION_PAYOUT: "Câștiguri predicții", PREDICTION_REFUND: "Pariuri retrase", PREDICTION_MILESTONE: "Bonus predicții",
  WHEEL_PRIZE: "Roata recompenselor", MISSION_REWARD: "Misiuni", REFERRAL: "Invitații", SHOP_PURCHASE: "Magazin (plăți)",
  ACHIEVEMENT: "Realizări", LEAGUE_PRIZE: "Premii campionat", CUP_PRIZE: "Premii cupe",
  CHOREO: "Coregrafii", PREDICTION_STAKE: "Mize predicții", SUPERBET_STAKE: "Mize superpariu",
  TRAIT_RESPEC: "Schimbare specializare", POSITION_CHANGE: "Schimbare poziție", TOKEN_ENERGY: "Reîncărcare energie",
};
const OFFER_STATUS_LABEL = { ACCEPTED: "Acceptate", DECLINED: "Refuzate de jucător", EXPIRED: "Expirate (72h)", CANCELLED: "Anulate de manager", PENDING: "În așteptare" };
/* Authority tiers are a state scale (good → critical), so they use status hues with labels. */
const TIER_META = [
  { id: "HIGH", label: "Mare (70+)", color: "#1f6f4a" },
  { id: "STABLE", label: "Stabilă (40–69)", color: "#3a5a8c" },
  { id: "SHAKY", label: "Contestată (20–39)", color: "#d98f1f" },
  { id: "CRISIS", label: "Criză (<20)", color: "#c4483c" },
];
const PERIODS = [7, 30, 90];

const pct = (v) => (v === null || v === undefined ? "—" : `${v}%`);
const signed = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + fmtCompact(Math.abs(v));
const sum = (a) => a.reduce((s, v) => s + v, 0);

/**
 * Change between the last 7 *completed* days and the 7 before them (today is
 * partial, so it is left out). Null when the period is too short to compare.
 */
function weekOverWeek(values) {
  if (values.length < 15) return null;
  const done = values.slice(0, -1);
  const cur = sum(done.slice(-7)), prev = sum(done.slice(-14, -7));
  if (!prev) return null;
  return Math.round(((cur - prev) / prev) * 100);
}

/** Label / value pairs inside a panel (no nested cards). */
function MetricStrip({ items, className }) {
  return (
    <dl className={cx("grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3", className)}>
      {items.map((m) => (
        <div key={m.label} className="min-w-0">
          <dt className="truncate text-caption-1-medium text-text-tertiary">{m.label}</dt>
          <dd className="text-title-3-semibold tabular-nums text-text-primary">{m.value}</dd>
          {m.sub && <dd className="truncate text-caption-1-regular text-text-tertiary">{m.sub}</dd>}
        </div>
      ))}
    </dl>
  );
}

function ToggleTableButton({ on, onToggle }) {
  return (
    <Button variant="secondary" size="xs" leadingIcon={on ? RiBarChartBoxLine : RiTable2} onClick={onToggle}>
      {on ? "Grafic" : "Tabel"}
    </Button>
  );
}

function Segmented({ value, onChange, options, label }) {
  return (
    <SegmentedControl
      aria-label={label}
      selectedKeys={[String(value)]}
      onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) onChange(k); }}
    >
      {options.map((o) => <SegmentedControlItem key={o.id} id={String(o.id)}>{o.label}</SegmentedControlItem>)}
    </SegmentedControl>
  );
}

export default function Dashboard({ onNavigate }) {
  const VIZ = useViz();
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [currency, setCurrency] = useState("cash");
  const [engTable, setEngTable] = useState(false);

  const [system, setSystem] = useState(null);
  const [checking, setChecking] = useState(true);
  const [side, setSide] = useState({ contact: null, events: null, readiness: null, loaded: false });

  const loadStats = useCallback(() => {
    setLoading(true); setError("");
    api.getAdminStats(days).then(setData).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, [days]);
  useEffect(loadStats, [loadStats]);

  const checkSystem = useCallback(() => {
    setChecking(true);
    api.getSystemStatus()
      .then(setSystem)
      .catch((e) => setSystem({
        backend: { ok: false, error: e.message },
        worker: { configured: true, ok: false, error: "Backend-ul nu răspunde, workerul nu poate fi verificat." },
        checkedAt: new Date().toISOString(),
      }))
      .finally(() => setChecking(false));
  }, []);
  useEffect(() => { checkSystem(); return setVisibleInterval(checkSystem, 60000); }, [checkSystem]);

  const loadSide = useCallback(() => {
    Promise.allSettled([api.listContactMessages(""), api.listEvents(), api.getSeasonReadiness()]).then(([c, e, r]) => {
      setSide({
        contact: c.status === "fulfilled" ? c.value : null,
        events: e.status === "fulfilled" ? e.value.events : null,
        readiness: r.status === "fulfilled" ? r.value : null,
        loaded: true,
      });
    });
  }, []);
  useEffect(loadSide, [loadSide]);

  const refreshAll = () => { loadStats(); checkSystem(); loadSide(); };

  const attention = useMemo(
    () => (side.loaded ? buildAttention({ system, ...side, live: data?.live }) : []),
    [system, side, data],
  );

  const eng = data?.engagement;
  const dauSeries = eng ? eng.series.map((d) => d.dau) : null;
  const signupSeries = eng ? eng.series.map((d) => d.signups) : null;
  const eco = data ? data.economy[currency] : null;
  const sources = eco ? eco.reasons.filter((r) => r.amount > 0) : [];
  const sinks = eco ? eco.reasons.filter((r) => r.amount < 0) : [];

  return (
    <div className="flex flex-col gap-5">
      {/* Filters — one row above everything they control */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Perioadă"
          value={days}
          onChange={(k) => setDays(Number(k))}
          options={PERIODS.map((d) => ({ id: d, label: `${d} zile` }))}
        />
        <Button variant="secondary" size="small" leadingIcon={RiRefreshLine} onClick={refreshAll} disabled={loading}>
          Reîncarcă
        </Button>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-border-error-default bg-background-tertiary-error px-4 py-3 text-body-2-medium text-text-error-primary">
          Statisticile nu s-au putut încărca: {error}
        </div>
      )}

      {/* KPI row */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {!data ? (error ? null : Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-[132px] rounded-2xl" />)) : (
          <>
            <KpiCard icon={RiUserLine} label="Activi azi" value={eng.dauToday} spark={dauSeries} sub={`ultimele ${days} zile`} />
            <KpiCard icon={RiGroupLine} label="Activi 7 zile" value={eng.wau} sub="jucători unici" />
            <KpiCard icon={RiGroupLine} label="Activi 30 zile" value={eng.mau} sub={`din ${eng.players} jucători`} />
            <KpiCard icon={RiRepeatLine} label="Retenție D1" value={pct(data.retention.d1)} sub="revin a doua zi" />
            <KpiCard icon={RiRepeatLine} label="Retenție D7" value={pct(data.retention.d7)} sub="revin după 7 zile" />
            <KpiCard
              icon={RiUserAddLine} label="Înscrieri" value={sum(signupSeries)} spark={signupSeries} sparkColor={VIZ.series2}
              delta={weekOverWeek(signupSeries) != null ? { value: weekOverWeek(signupSeries), caption: "7 zile încheiate vs. cele 7 dinainte" } : null}
              sub={weekOverWeek(signupSeries) == null ? `în ${days} zile` : undefined}
            />
          </>
        )}
      </div>

      {/* Engagement + right column */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Panel
          title="Utilizatori activi zilnic"
          description="Jucători care au deschis jocul, și conturi noi, pe zi"
          actions={<ToggleTableButton on={engTable} onToggle={() => setEngTable((v) => !v)} />}
        >
          {!data ? (error ? <EmptyState>Fără date.</EmptyState> : <Skeleton className="h-[260px] rounded-xl" />) : (
            <>
              <div className="mb-3">
                <ChartLegend items={[{ label: "Utilizatori activi", color: VIZ.series1, kind: "line" }, { label: "Înscrieri noi", color: VIZ.series2 }]} />
              </div>
              {engTable ? (
                <div className="max-h-[260px] overflow-y-auto">
                  <table className="bui-table bui-table-sm">
                    <thead><tr><th>Zi</th><th className="text-end">Activi</th><th className="text-end">Înscrieri</th></tr></thead>
                    <tbody>{[...eng.series].reverse().map((d) => (
                      <tr key={d.day}><td>{dayLabel(d.day)}</td><td className="text-end tabular-nums">{d.dau}</td><td className="text-end tabular-nums">{d.signups}</td></tr>
                    ))}</tbody>
                  </table>
                </div>
              ) : <EngagementChart series={eng.series} />}
            </>
          )}
        </Panel>

        <div className="flex min-w-0 flex-col gap-5">
          <AttentionPanel items={attention} loading={!side.loaded} onNavigate={onNavigate} />
          <SystemPanel status={system} checking={checking} onCheck={checkSystem} />
        </div>
      </div>

      {data && (
        <>
          {/* Features + retention cohorts */}
          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title="Cât de folosite sunt funcțiile" description={`Acțiuni în ultimele ${days} zile`}>
              {data.features.length === 0 ? <EmptyState>Nicio utilizare înregistrată în acest interval.</EmptyState> : (
                <BarList rows={data.features.map((f) => ({
                  key: f.feature,
                  label: FEATURE_LABEL[f.feature] || f.feature,
                  value: f.total,
                  display: fmtCompact(f.total),
                  title: `${FEATURE_LABEL[f.feature] || f.feature}: ${f.total} · azi ${f.series[f.series.length - 1] ?? 0}`,
                }))} />
              )}
            </Panel>
            <Panel title="Retenție pe cohorte" description="Câți dintre jucătorii înscriși într-o zi au revenit după 1 și 7 zile. „—” = încă nu au trecut zilele.">
              <div className="max-h-[320px] overflow-y-auto">
                <table className="bui-table bui-table-sm">
                  <thead><tr><th>Înscriși pe</th><th className="text-end">Jucători</th><th className="text-end">D1</th><th className="text-end">D7</th></tr></thead>
                  <tbody>
                    {data.retention.cohorts.length === 0 && <tr><td colSpan={4} className="text-text-tertiary">Nicio înscriere în acest interval.</td></tr>}
                    {[...data.retention.cohorts].reverse().map((c) => (
                      <tr key={c.day}>
                        <td>{dayLabel(c.day)}</td>
                        <td className="text-end tabular-nums">{c.size}</td>
                        <td className="text-end tabular-nums">{c.d1 === null ? "—" : `${Math.round((c.d1 / c.size) * 100)}%`}</td>
                        <td className="text-end tabular-nums">{c.d7 === null ? "—" : `${Math.round((c.d7 / c.size) * 100)}%`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>

          {/* Economy */}
          <Panel
            title="Economie"
            description="Ce intră în portofelele jucătorilor și pe ce se cheltuie"
            actions={<Segmented label="Monedă" value={currency} onChange={setCurrency} options={[{ id: "cash", label: "Bani" }, { id: "tokens", label: "Tokeni" }]} />}
          >
            <MetricStrip className="mb-5 lg:grid-cols-4" items={[
              { label: "Intrat în portofele", value: `+${fmtCompact(eco.inflow)}` },
              { label: "Cheltuit", value: `−${fmtCompact(eco.outflow)}` },
              { label: "Net", value: signed(eco.net), sub: eco.net > 0 ? "se adună bani în joc" : "se consumă mai mult decât intră" },
              { label: "În circulație acum", value: fmtCompact(data.economy.supply[currency]), sub: "la jucătorii reali" },
            ]} />
            <div className="mb-2">
              <ChartLegend items={[{ label: "Intrat (recompense, premii, cumpărături)", color: VIZ.series1 }, { label: "Cheltuit (coregrafii, mize…)", color: VIZ.negative }]} />
            </div>
            <FlowChart series={eco.series} unit={currency === "cash" ? "Bani" : "Tokeni"} />
            <div className="mt-5 grid gap-5 md:grid-cols-2">
              {[["De unde intră", sources], ["Pe ce se cheltuie", sinks]].map(([title, rows]) => (
                <div key={title}>
                  <h3 className="mb-1 text-caption-1-semibold uppercase tracking-wide text-text-tertiary">{title}</h3>
                  {rows.length === 0 ? <p className="text-body-2-regular text-text-tertiary">—</p> : (
                    <table className="bui-table bui-table-sm">
                      <tbody>{rows.map((r) => (
                        <tr key={r.reason}>
                          <td>{REASON_LABEL[r.reason] || r.reason} <span className="text-caption-1-regular text-text-tertiary">×{r.events}</span></td>
                          <td className="text-end font-medium tabular-nums">{signed(r.amount)}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  )}
                </div>
              ))}
            </div>
          </Panel>

          {data.transfers && <TransfersBlock tr={data.transfers} days={days} />}

          {/* Live matches */}
          <Panel title="Meciuri live" actions={<RiLiveLine className="size-5 text-foreground-icon-tertiary" aria-hidden />}>
            <MetricStrip className="lg:grid-cols-4" items={[
              { label: "Live acum", value: data.live.liveNow ?? 0 },
              { label: "Scandări", value: fmtCompact(data.live.chants ?? 0), sub: `în ${days} zile` },
              { label: "Mesaje chat", value: fmtCompact(data.live.chatMessages ?? 0), sub: `în ${days} zile` },
              { label: "Meciuri cu scandări", value: data.live.matchesWithChants ?? 0 },
            ]} />
          </Panel>
        </>
      )}
    </div>
  );
}

function TransfersBlock({ tr, days }) {
  const offersTotal = Math.max(1, tr.offers.sent);
  const managed = Math.max(1, tr.authority.managed);
  return (
    <>
      <Panel title="Transferuri" description={`Piața de transferuri în ultimele ${days} zile`}>
        <MetricStrip className="mb-5 lg:grid-cols-6" items={[
          { label: "Transferuri", value: tr.count },
          { label: "Volum taxe", value: fmtCompact(tr.volume), sub: `${tr.paid} cu taxă` },
          { label: "Taxă medie", value: fmtCompact(tr.avgFee), sub: "doar plătite" },
          { label: "Agenți liberi semnați", value: tr.free },
          { label: "Rată acceptare", value: pct(tr.offers.acceptRate), sub: `din ${tr.offers.sent} oferte` },
          { label: "Listări active", value: tr.market.listed ?? 0, sub: tr.market.listed ? `preț mediu ${fmtCompact(tr.market.avgAsking)}` : "piața e goală" },
        ]} />
        <TransfersChart series={tr.series} />
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel
          title="Ce se întâmplă cu ofertele"
          description={`${tr.offers.sent} oferte · ${tr.offers.byKind.PURCHASE || 0} cumpărări, ${tr.offers.byKind.FREE_AGENT || 0} contracte libere. Multe expirate = jucători inactivi sau oferte nepotrivite.`}
        >
          <BarList valueWidth="w-20" rows={["ACCEPTED", "DECLINED", "EXPIRED", "CANCELLED", "PENDING"].map((s) => {
            const n = tr.offers.funnel[s] || 0;
            return { key: s, label: OFFER_STATUS_LABEL[s], value: n, max: offersTotal, display: `${n} · ${Math.round((n / offersTotal) * 100)}%` };
          })} />
        </Panel>

        <Panel title="Autoritatea managerilor" description={`${tr.authority.managed} cluburi cu manager`}>
          <MetricStrip className="mb-5" items={[
            { label: "Medie", value: tr.authority.avg ?? "—" },
            { label: "Voturi de neîncredere", value: tr.authority.noConfidence.opened, sub: `${tr.authority.noConfidence.open} în curs` },
            { label: "Manageri demiși", value: tr.authority.noConfidence.passed, sub: `${tr.authority.noConfidence.survived} au rămas` },
          ]} />
          <div className="flex h-3 gap-0.5 overflow-hidden rounded-full" role="img" aria-label="Distribuția autorității managerilor">
            {TIER_META.filter((m) => tr.authority.tiers[m.id] > 0).map((m) => (
              <div key={m.id} title={`${m.label}: ${tr.authority.tiers[m.id]}`} style={{ width: `${(tr.authority.tiers[m.id] / managed) * 100}%`, background: m.color }} />
            ))}
          </div>
          <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5">
            {TIER_META.map((m) => (
              <li key={m.id} className="flex items-center justify-between text-body-2-regular text-text-secondary">
                <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-[3px]" style={{ background: m.color }} />{m.label}</span>
                <span className="font-medium tabular-nums text-text-primary">{tr.authority.tiers[m.id]}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel title="Cluburi active pe piață" bodyClassName="px-0 pb-2">
          <table className="bui-table bui-table-sm">
            <thead><tr>
              <th className="ps-5">Club</th><th className="text-end">Aduși</th><th className="text-end">Cheltuit</th>
              <th className="text-end">Plecați</th><th className="text-end">Încasat</th><th className="pe-5 text-end">Net</th>
            </tr></thead>
            <tbody>
              {tr.clubs.length === 0 && <tr><td colSpan={6} className="ps-5 text-text-tertiary">Niciun transfer în acest interval.</td></tr>}
              {tr.clubs.map((c) => (
                <tr key={c.id}>
                  <td className="ps-5"><span className="inline-flex items-center gap-2"><span className="size-2.5 rounded-[3px]" style={{ background: c.colorHex }} />{c.name}</span></td>
                  <td className="text-end tabular-nums">{c.in}</td>
                  <td className="text-end tabular-nums">{fmtCompact(c.spent)}</td>
                  <td className="text-end tabular-nums">{c.out}</td>
                  <td className="text-end tabular-nums">{fmtCompact(c.earned)}</td>
                  <td className="pe-5 text-end font-semibold tabular-nums">{signed(c.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <Panel title="Cele mai scumpe transferuri">
          {tr.biggest.length === 0 ? <EmptyState>Niciun transfer plătit în acest interval.</EmptyState> : (
            <ol className="flex flex-col divide-y divide-border-table">
              {tr.biggest.map((b, i) => (
                <li key={b.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                  <span className="w-4 text-caption-1-semibold tabular-nums text-text-tertiary">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-body-2-medium text-text-primary">{b.player.firstName} {b.player.lastName}</div>
                    <div className="truncate text-caption-1-regular text-text-tertiary">{b.fromTeam?.name || "Liber"} → {b.toTeam.name} · {dayLabel(b.createdAt.slice(0, 10))}</div>
                  </div>
                  <span className="text-body-2-semibold tabular-nums text-text-primary">{fmtCompact(b.fee)}</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
    </>
  );
}
