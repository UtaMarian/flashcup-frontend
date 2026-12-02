import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { RefreshCw, Users, UserPlus, Repeat, Coins, Radio, Table2, BarChart3, ArrowRightLeft, Store, Gauge, Vote, Server, Cpu, CheckCircle2, XCircle, MinusCircle } from "lucide-react";
import { setVisibleInterval } from "./lib/poll";
import { api } from "./lib/api";
import { C, font, mono, Card, SectionTitle, ErrorNote, fmtCompact } from "./ui.jsx";

/* ---------------------------------------------------------
   ADMIN · STATISTICI — engagement, retention, feature usage and
   the cash/token economy (GET /api/admin/stats, statsService.js).
   Charts are plain SVG. Colors follow the validated data-viz
   palette: categorical slots 1-2 (blue / orange) for identity,
   the blue↔red diverging pair for inflow vs outflow.
--------------------------------------------------------- */

const VIZ = {
  series1: "#257de0", // blue — DAU / inflow / usage
  series2: "#f47230", // orange — signups (below 3:1 → legend + table view)
  negative: "#ec4647", // red — outflow (diverging pole)
  grid: "#ECEEEA",
  axis: "#666666",
  ink: "#191919",
};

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
const dayLabel = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("ro-RO", { day: "numeric", month: "short", timeZone: "UTC" });
const pct = (v) => (v === null || v === undefined ? "—" : `${v}%`);

/** Width of a container, kept in sync on resize (charts render at real pixels). */
function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(600);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.floor(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/** Nice round ticks for a 0..max axis. */
function ticksFor(max, count = 4) {
  if (max <= 0) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw) || raw;
  const top = Math.ceil(max / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
}

function Tooltip({ x, y, width, children }) {
  const left = Math.min(Math.max(x + 12, 4), width - 184);
  return (
    <div className="absolute pointer-events-none z-10 rounded-lg px-3 py-2 text-xs" style={{ left, top: Math.max(0, y - 10), width: 180, background: C.ink, color: C.chalk, boxShadow: "0 8px 24px rgba(11,20,32,0.3)", ...font }}>
      {children}
    </div>
  );
}

function Legend({ items }) {
  return (
    <div className="flex items-center gap-4 flex-wrap text-xs" style={{ color: VIZ.axis, ...font }}>
      {items.map(it => (
        <span key={it.label} className="inline-flex items-center gap-1.5">
          {it.kind === "line"
            ? <span style={{ width: 14, height: 2, background: it.color, borderRadius: 1 }} />
            : <span style={{ width: 10, height: 10, background: it.color, borderRadius: 2 }} />}
          {it.label}
        </span>
      ))}
    </div>
  );
}

/** Active users (line) + new signups (bars) per day — one count axis. */
function EngagementChart({ series }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const H = 220, M = { t: 12, r: 12, b: 26, l: 34 };
  const iw = width - M.l - M.r, ih = H - M.t - M.b;
  const max = Math.max(1, ...series.map(d => Math.max(d.dau, d.signups)));
  const ticks = ticksFor(max);
  const top = ticks[ticks.length - 1];
  const step = iw / series.length;
  const x = (i) => M.l + step * i + step / 2;
  const y = (v) => M.t + ih - (v / top) * ih;
  const barW = Math.max(2, Math.min(14, step - 2));
  const path = series.map((d, i) => `${i ? "L" : "M"}${x(i)},${y(d.dau)}`).join(" ");
  const labelEvery = Math.ceil(series.length / Math.max(2, Math.floor(iw / 64)));
  const last = series[series.length - 1];

  return (
    <div ref={ref} className="relative">
      <svg width={width} height={H} role="img" aria-label="Utilizatori activi zilnic și înscrieri noi">
        {ticks.map(tk => (
          <g key={tk}>
            <line x1={M.l} x2={width - M.r} y1={y(tk)} y2={y(tk)} stroke={VIZ.grid} />
            <text x={M.l - 6} y={y(tk) + 3} textAnchor="end" fontSize="10" fill={VIZ.axis}>{fmtCompact(tk)}</text>
          </g>
        ))}
        {series.map((d, i) => d.signups > 0 && (
          <path key={d.day}
            d={`M${x(i) - barW / 2},${y(0)} V${y(d.signups) + 2} q0,-2 2,-2 h${barW - 4} q2,0 2,2 V${y(0)} Z`}
            fill={VIZ.series2} />
        ))}
        <path d={path} fill="none" stroke={VIZ.series1} strokeWidth="2" strokeLinejoin="round" />
        {last && <circle cx={x(series.length - 1)} cy={y(last.dau)} r="4" fill={VIZ.series1} stroke="#fff" strokeWidth="2" />}
        {last && <text x={x(series.length - 1) - 6} y={y(last.dau) - 9} textAnchor="end" fontSize="11" fontWeight="700" fill={VIZ.ink}>{last.dau}</text>}
        {series.map((d, i) => i % labelEvery === 0 && (
          <text key={d.day} x={x(i)} y={H - 8} textAnchor="middle" fontSize="10" fill={VIZ.axis}>{dayLabel(d.day)}</text>
        ))}
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={M.t} y2={M.t + ih} stroke={VIZ.axis} strokeDasharray="3 3" />
            <circle cx={x(hover)} cy={y(series[hover].dau)} r="4" fill={VIZ.series1} stroke="#fff" strokeWidth="2" />
          </g>
        )}
        {/* Hit targets — a full-height column per day */}
        {series.map((d, i) => (
          <rect key={d.day} x={M.l + step * i} y={M.t} width={step} height={ih} fill="transparent"
            onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />
        ))}
      </svg>
      {hover !== null && (
        <Tooltip x={x(hover)} y={y(series[hover].dau)} width={width}>
          <div className="font-bold mb-1">{dayLabel(series[hover].day)}</div>
          <div className="flex justify-between"><span>Utilizatori activi</span><b style={mono}>{series[hover].dau}</b></div>
          <div className="flex justify-between"><span>Înscrieri noi</span><b style={mono}>{series[hover].signups}</b></div>
        </Tooltip>
      )}
    </div>
  );
}

/** Inflow above / outflow below a zero baseline, per day (diverging bars). */
function FlowChart({ series, unit }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const H = 200, M = { t: 10, r: 12, b: 24, l: 40 };
  const iw = width - M.l - M.r, ih = H - M.t - M.b;
  const max = Math.max(1, ...series.map(d => Math.max(d.inflow, d.outflow)));
  const top = ticksFor(max, 2).slice(-1)[0];
  const step = iw / series.length;
  const zero = M.t + ih / 2;
  const h = (v) => (v / top) * (ih / 2);
  const x = (i) => M.l + step * i + step / 2;
  const barW = Math.max(2, Math.min(14, step - 2));
  const labelEvery = Math.ceil(series.length / Math.max(2, Math.floor(iw / 64)));

  return (
    <div ref={ref} className="relative">
      <svg width={width} height={H} role="img" aria-label={`${unit} intrați și ieșiți pe zi`}>
        {[top, 0, -top].map(v => (
          <g key={v}>
            <line x1={M.l} x2={width - M.r} y1={zero - h(v)} y2={zero - h(v)} stroke={v === 0 ? "#C9CEC5" : VIZ.grid} />
            <text x={M.l - 6} y={zero - h(v) + 3} textAnchor="end" fontSize="10" fill={VIZ.axis}>{v > 0 ? "+" : ""}{fmtCompact(v)}</text>
          </g>
        ))}
        {series.map((d, i) => (
          <g key={d.day} opacity={hover === null || hover === i ? 1 : 0.55}>
            {d.inflow > 0 && <rect x={x(i) - barW / 2} y={zero - h(d.inflow)} width={barW} height={Math.max(1, h(d.inflow) - 1)} rx="2" fill={VIZ.series1} />}
            {d.outflow > 0 && <rect x={x(i) - barW / 2} y={zero + 1} width={barW} height={Math.max(1, h(d.outflow) - 1)} rx="2" fill={VIZ.negative} />}
          </g>
        ))}
        {series.map((d, i) => i % labelEvery === 0 && (
          <text key={d.day} x={x(i)} y={H - 6} textAnchor="middle" fontSize="10" fill={VIZ.axis}>{dayLabel(d.day)}</text>
        ))}
        {series.map((d, i) => (
          <rect key={d.day} x={M.l + step * i} y={M.t} width={step} height={ih} fill="transparent"
            onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />
        ))}
      </svg>
      {hover !== null && (
        <Tooltip x={x(hover)} y={zero - h(series[hover].inflow)} width={width}>
          <div className="font-bold mb-1">{dayLabel(series[hover].day)}</div>
          <div className="flex justify-between"><span>Intrat în portofele</span><b style={mono}>+{fmtCompact(series[hover].inflow)}</b></div>
          <div className="flex justify-between"><span>Cheltuit</span><b style={mono}>−{fmtCompact(series[hover].outflow)}</b></div>
          <div className="flex justify-between mt-1 pt-1" style={{ borderTop: "1px solid rgba(255,255,255,0.15)" }}><span>Net</span><b style={mono}>{fmtCompact(series[hover].inflow - series[hover].outflow)}</b></div>
        </Tooltip>
      )}
    </div>
  );
}

/** Horizontal ranking of feature usage (single hue, value at the bar end). */
function FeatureBars({ features }) {
  const [hover, setHover] = useState(null);
  const max = Math.max(1, ...features.map(f => f.total));
  if (!features.length) return <p className="text-sm" style={{ color: C.slate, ...font }}>Nicio utilizare înregistrată încă în acest interval.</p>;
  return (
    <div className="flex flex-col gap-2">
      {features.map(f => (
        <div key={f.feature} className="grid grid-cols-[150px_1fr_auto] items-center gap-3 relative"
          onMouseEnter={() => setHover(f.feature)} onMouseLeave={() => setHover(null)}>
          <span className="text-xs truncate" style={{ color: C.ink, ...font }}>{FEATURE_LABEL[f.feature] || f.feature}</span>
          <div className="h-3 rounded-sm" style={{ background: "#F3F4F1" }}>
            <div className="h-full rounded-sm" style={{ width: `${(f.total / max) * 100}%`, background: VIZ.series1, opacity: hover && hover !== f.feature ? 0.5 : 1 }} />
          </div>
          <span className="text-xs font-bold w-12 text-right" style={{ color: C.ink, ...mono }}>{fmtCompact(f.total)}</span>
          {hover === f.feature && (
            <div className="absolute right-16 -top-8 z-10 rounded-md px-2 py-1 text-[11px]" style={{ background: C.ink, color: C.chalk, ...font }}>
              {FEATURE_LABEL[f.feature] || f.feature}: {f.total} · azi {f.series[f.series.length - 1]}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/** Completed transfers per day (single series bars); fee volume in the tooltip. */
function TransfersChart({ series }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const H = 180, M = { t: 12, r: 12, b: 26, l: 30 };
  const iw = width - M.l - M.r, ih = H - M.t - M.b;
  const ticks = ticksFor(Math.max(1, ...series.map(d => d.count)), 3);
  const top = ticks[ticks.length - 1];
  const step = iw / series.length;
  const x = (i) => M.l + step * i + step / 2;
  const y = (v) => M.t + ih - (v / top) * ih;
  const barW = Math.max(2, Math.min(14, step - 2));
  const labelEvery = Math.ceil(series.length / Math.max(2, Math.floor(iw / 64)));

  return (
    <div ref={ref} className="relative">
      <svg width={width} height={H} role="img" aria-label="Transferuri finalizate pe zi">
        {ticks.map(tk => (
          <g key={tk}>
            <line x1={M.l} x2={width - M.r} y1={y(tk)} y2={y(tk)} stroke={VIZ.grid} />
            <text x={M.l - 6} y={y(tk) + 3} textAnchor="end" fontSize="10" fill={VIZ.axis}>{tk}</text>
          </g>
        ))}
        {series.map((d, i) => d.count > 0 && (
          <path key={d.day} opacity={hover === null || hover === i ? 1 : 0.55}
            d={`M${x(i) - barW / 2},${y(0)} V${y(d.count) + 2} q0,-2 2,-2 h${barW - 4} q2,0 2,2 V${y(0)} Z`}
            fill={VIZ.series1} />
        ))}
        {series.map((d, i) => i % labelEvery === 0 && (
          <text key={d.day} x={x(i)} y={H - 8} textAnchor="middle" fontSize="10" fill={VIZ.axis}>{dayLabel(d.day)}</text>
        ))}
        {series.map((d, i) => (
          <rect key={d.day} x={M.l + step * i} y={M.t} width={step} height={ih} fill="transparent"
            onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />
        ))}
      </svg>
      {hover !== null && (
        <Tooltip x={x(hover)} y={y(series[hover].count)} width={width}>
          <div className="font-bold mb-1">{dayLabel(series[hover].day)}</div>
          <div className="flex justify-between"><span>Transferuri</span><b style={mono}>{series[hover].count}</b></div>
          <div className="flex justify-between"><span>Volum taxe</span><b style={mono}>{fmtCompact(series[hover].volume)}</b></div>
        </Tooltip>
      )}
    </div>
  );
}

const OFFER_STATUS_LABEL = { ACCEPTED: "Acceptate", DECLINED: "Refuzate de jucător", EXPIRED: "Expirate (72h)", CANCELLED: "Anulate de manager", PENDING: "În așteptare" };
const TIER_META = [
  { id: "HIGH", label: "Mare (70+)", color: C.turf },
  { id: "STABLE", label: "Stabilă (40–69)", color: "#3A5A8C" },
  { id: "SHAKY", label: "Contestată (20–39)", color: C.amberDeep },
  { id: "CRISIS", label: "Criză (<20)", color: C.red },
];

/** Offer outcomes as share of all offers sent (single hue, value + % at the end). */
function OfferFunnel({ offers }) {
  const rows = ["ACCEPTED", "DECLINED", "EXPIRED", "CANCELLED", "PENDING"].map(s => ({ s, n: offers.funnel[s] || 0 }));
  const total = Math.max(1, offers.sent);
  return (
    <div className="flex flex-col gap-2">
      {rows.map(r => (
        <div key={r.s} className="grid grid-cols-[150px_1fr_auto] items-center gap-3">
          <span className="text-xs truncate" style={{ color: C.ink, ...font }}>{OFFER_STATUS_LABEL[r.s]}</span>
          <div className="h-3 rounded-sm" style={{ background: "#F3F4F1" }}>
            <div className="h-full rounded-sm" style={{ width: `${(r.n / total) * 100}%`, background: VIZ.series1 }} />
          </div>
          <span className="text-xs font-bold w-20 text-right" style={{ color: C.ink, ...mono }}>{r.n} · {Math.round((r.n / total) * 100)}%</span>
        </div>
      ))}
    </div>
  );
}

/** Clubs split by authority tier — one stacked bar, 2px gaps, legend + counts. */
function AuthorityDistribution({ authority }) {
  const total = Math.max(1, authority.managed);
  return (
    <div>
      <div className="flex h-4 rounded-sm overflow-hidden gap-[2px]" role="img" aria-label="Distribuția autorității managerilor">
        {TIER_META.filter(m => authority.tiers[m.id] > 0).map(m => (
          <div key={m.id} title={`${m.label}: ${authority.tiers[m.id]}`} style={{ width: `${(authority.tiers[m.id] / total) * 100}%`, background: m.color }} />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 mt-3">
        {TIER_META.map(m => (
          <div key={m.id} className="flex items-center justify-between text-xs" style={{ color: C.ink, ...font }}>
            <span className="inline-flex items-center gap-1.5"><span style={{ width: 10, height: 10, borderRadius: 2, background: m.color }} />{m.label}</span>
            <b style={mono}>{authority.tiers[m.id]}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

function TransfersSection({ tr, days }) {
  const fmtNet = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + fmtCompact(Math.abs(v));
  return (
    <>
      <Card>
        <SectionTitle title="Transferuri" />
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mb-4">
          <StatTile icon={ArrowRightLeft} label="Transferuri" value={tr.count} sub={`în ${days} zile`} />
          <StatTile icon={Coins} label="Volum taxe" value={fmtCompact(tr.volume)} sub={`${tr.paid} cu taxă`} />
          <StatTile icon={Coins} label="Taxă medie" value={fmtCompact(tr.avgFee)} sub="doar transferuri plătite" />
          <StatTile icon={UserPlus} label="Agenți liberi semnați" value={tr.free} />
          <StatTile icon={Repeat} label="Rată acceptare" value={pct(tr.offers.acceptRate)} sub={`din ${tr.offers.sent} oferte`} />
          <StatTile icon={Store} label="Listări active" value={tr.market.listed ?? 0} sub={tr.market.listed ? `preț mediu ${fmtCompact(tr.market.avgAsking)}` : "piața e goală"} />
        </div>
        <TransfersChart series={tr.series} />
      </Card>

      <div className="grid lg:grid-cols-2 gap-5">
        <Card>
          <SectionTitle title="Ce se întâmplă cu ofertele" />
          <p className="text-xs mb-3" style={{ color: VIZ.axis, ...font }}>
            {tr.offers.sent} oferte trimise · {tr.offers.byKind.PURCHASE || 0} cumpărări, {tr.offers.byKind.FREE_AGENT || 0} contracte libere. Multe expirate = jucători inactivi sau oferte nepotrivite.
          </p>
          <OfferFunnel offers={tr.offers} />
        </Card>
        <Card>
          <SectionTitle title="Autoritatea managerilor" />
          <div className="grid grid-cols-3 gap-3 mb-4">
            <StatTile icon={Gauge} label="Medie" value={tr.authority.avg ?? "—"} sub={`${tr.authority.managed} cluburi cu manager`} />
            <StatTile icon={Vote} label="Voturi neîncredere" value={tr.authority.noConfidence.opened} sub={`${tr.authority.noConfidence.open} în curs`} />
            <StatTile icon={Vote} label="Manageri demiși" value={tr.authority.noConfidence.passed} sub={`${tr.authority.noConfidence.survived} au rămas`} />
          </div>
          <AuthorityDistribution authority={tr.authority} />
        </Card>
      </div>

      <div className="grid lg:grid-cols-[1.4fr_1fr] gap-5">
        <Card>
          <SectionTitle title="Cluburi active pe piață" />
          <div className="overflow-x-auto">
            <table className="w-full text-sm" style={font}>
              <thead><tr style={{ color: VIZ.axis }}>
                <th className="text-left py-1">Club</th><th className="text-right">Aduși</th><th className="text-right">Cheltuit</th>
                <th className="text-right">Plecați</th><th className="text-right">Încasat</th><th className="text-right">Net</th>
              </tr></thead>
              <tbody>
                {tr.clubs.length === 0 && <tr><td colSpan={6} className="py-2" style={{ color: C.slate }}>Niciun transfer în acest interval.</td></tr>}
                {tr.clubs.map(c => (
                  <tr key={c.id} style={{ borderTop: `1px solid ${C.line}` }}>
                    <td className="py-1.5"><span className="inline-flex items-center gap-1.5"><span style={{ width: 8, height: 8, borderRadius: 2, background: c.colorHex }} />{c.name}</span></td>
                    <td className="text-right" style={mono}>{c.in}</td>
                    <td className="text-right" style={mono}>{fmtCompact(c.spent)}</td>
                    <td className="text-right" style={mono}>{c.out}</td>
                    <td className="text-right" style={mono}>{fmtCompact(c.earned)}</td>
                    <td className="text-right font-bold" style={mono}>{fmtNet(c.net)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card>
          <SectionTitle title="Cele mai scumpe transferuri" />
          {tr.biggest.length === 0 && <p className="text-sm" style={{ color: C.slate, ...font }}>Niciun transfer plătit în acest interval.</p>}
          {tr.biggest.map((b, i) => (
            <div key={b.id} className="flex items-center gap-3 py-1.5 text-sm" style={{ borderTop: i ? `1px solid ${C.line}` : "none", ...font }}>
              <span className="w-4 text-xs font-bold" style={{ color: VIZ.axis, ...mono }}>{i + 1}</span>
              <div className="flex-1 min-w-0">
                <div className="font-semibold truncate" style={{ color: C.ink }}>{b.player.firstName} {b.player.lastName}</div>
                <div className="text-xs truncate" style={{ color: VIZ.axis }}>{b.fromTeam?.name || "Liber"} → {b.toTeam.name} · {dayLabel(b.createdAt.slice(0, 10))}</div>
              </div>
              <b style={{ color: C.ink, ...mono }}>{fmtCompact(b.fee)}</b>
            </div>
          ))}
        </Card>
      </div>
    </>
  );
}

const fmtUptime = (s) => {
  if (s == null) return "—";
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d}z ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
};

/** One service: icon + label + state word (never colour alone) + details. */
function ServiceStatus({ icon: Icon, name, state, lines }) {
  const META = {
    up: { label: "Online", color: C.turf, bg: "#E4F1E9", Mark: CheckCircle2 },
    down: { label: "Offline", color: C.red, bg: "#F6E1DF", Mark: XCircle },
    unknown: { label: "Neconfigurat", color: C.slate, bg: "#EEF0ED", Mark: MinusCircle },
    checking: { label: "Se verifică…", color: C.slate, bg: "#EEF0ED", Mark: RefreshCw },
  }[state];
  return (
    <div className="rounded-xl p-4 flex items-start gap-3" style={{ background: C.paper, border: `1px solid ${C.line}` }}>
      <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: "#F3F4F1" }}><Icon size={18} color={C.ink} /></div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-sm font-bold" style={{ color: C.ink, ...font }}>{name}</span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wide" style={{ background: META.bg, color: META.color, ...font }}>
            <META.Mark size={12} className={state === "checking" ? "animate-spin" : ""} /> {META.label}
          </span>
        </div>
        {lines.filter(Boolean).map((l, i) => (
          <div key={i} className="text-xs mt-0.5 truncate" style={{ color: l.error ? C.red : VIZ.axis, ...font }} title={l.text}>{l.text}</div>
        ))}
      </div>
    </div>
  );
}

/** Backend + worker health — a plain GET each, refreshed every minute. */
function SystemStatus() {
  const [s, setS] = useState(null);
  const [checking, setChecking] = useState(true);
  const check = () => {
    setChecking(true);
    api.getSystemStatus()
      .then(setS)
      .catch(e => setS({ backend: { ok: false, error: e.message }, worker: { configured: true, ok: false, error: "Backend-ul nu răspunde, workerul nu poate fi verificat." }, checkedAt: new Date().toISOString() }))
      .finally(() => setChecking(false));
  };
  useEffect(() => { check(); return setVisibleInterval(check, 60000); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const b = s?.backend, w = s?.worker;
  const bState = !s ? "checking" : b.ok ? "up" : "down";
  const wState = !s ? "checking" : !w.configured ? "unknown" : w.ok ? "up" : "down";
  return (
    <Card>
      <SectionTitle
        title="Starea sistemului"
        right={
          <button onClick={check} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold" style={{ border: `1px solid ${C.line}`, color: C.ink, ...font }}>
            <RefreshCw size={13} className={checking ? "animate-spin" : ""} /> Verifică acum
          </button>
        }
      />
      <div className="grid md:grid-cols-2 gap-3">
        <ServiceStatus icon={Server} name="Backend (API)" state={bState} lines={b ? [
          b.error ? { text: b.error, error: true } : { text: `Pornit de ${fmtUptime(b.uptimeSec)} · ${b.env} · Node ${b.node}` },
          b.db && { text: b.db.ok ? `Baza de date: OK (${b.db.ms} ms)` : `Baza de date: eroare — ${b.db.error}`, error: !b.db.ok },
        ] : []} />
        <ServiceStatus icon={Cpu} name="Worker (joburi de fundal)" state={wState} lines={w ? (
          !w.configured ? [{ text: "Setează WORKER_URL în .env-ul backend-ului (ex. flashcup-workers.onrender.com)." }]
          : [
            { text: `${w.host}${w.status ? ` · HTTP ${w.status}` : ""} · ${w.ms} ms` },
            w.error ? { text: w.error, error: true } : w.uptimeSec != null ? { text: `Pornit de ${fmtUptime(w.uptimeSec)}` } : null,
          ]) : []} />
      </div>
      {s?.checkedAt && <p className="text-[11px] mt-2" style={{ color: VIZ.axis, ...font }}>Verificat la {new Date(s.checkedAt).toLocaleTimeString("ro-RO")} · se reîmprospătează la fiecare minut</p>}
    </Card>
  );
}

function StatTile({ icon: Icon, label, value, sub }) {
  return (
    <div className="rounded-xl p-3" style={{ background: C.paper, border: `1px solid ${C.line}` }}>
      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide" style={{ color: VIZ.axis, ...font }}>
        <Icon size={12} /> {label}
      </div>
      <div className="text-2xl font-bold mt-1" style={{ color: C.ink, ...mono }}>{value}</div>
      {sub && <div className="text-[11px]" style={{ color: VIZ.axis, ...font }}>{sub}</div>}
    </div>
  );
}

function Segmented({ value, options, onChange }) {
  return (
    <div className="flex rounded-lg overflow-hidden" style={{ border: `1px solid ${C.line}` }}>
      {options.map(o => (
        <button key={o.id} onClick={() => onChange(o.id)} className="px-3 py-1.5 text-xs font-bold uppercase"
          style={{ background: value === o.id ? C.ink : C.paper, color: value === o.id ? C.chalk : C.ink, ...font }}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export default function AdminStats() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [currency, setCurrency] = useState("cash");
  const [tableView, setTableView] = useState(false);

  const load = () => {
    setLoading(true); setError("");
    api.getAdminStats(days).then(setData).catch(e => setError(e.message)).finally(() => setLoading(false));
  };
  useEffect(load, [days]); // eslint-disable-line react-hooks/exhaustive-deps

  const eco = data ? data.economy[currency] : null;
  const sources = useMemo(() => (eco ? eco.reasons.filter(r => r.amount > 0) : []), [eco]);
  const sinks = useMemo(() => (eco ? eco.reasons.filter(r => r.amount < 0) : []), [eco]);

  return (
    <div className="flex flex-col gap-5">
      {/* Filters — one row above the charts */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <Segmented value={days} onChange={setDays} options={[{ id: 7, label: "7 zile" }, { id: 30, label: "30 zile" }, { id: 90, label: "90 zile" }]} />
        <button onClick={load} className="p-2 rounded-lg" style={{ border: `1px solid ${C.line}`, color: C.slate }} title="Reîncarcă">
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
        </button>
      </div>
      <SystemStatus />
      {error && <ErrorNote>{error}</ErrorNote>}
      {!data && !error && <p className="text-sm" style={{ color: C.slate, ...font }}>Se încarcă statisticile…</p>}

      {data && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <StatTile icon={Users} label="Activi azi" value={data.engagement.dauToday} />
            <StatTile icon={Users} label="Activi 7 zile" value={data.engagement.wau} />
            <StatTile icon={Users} label="Activi 30 zile" value={data.engagement.mau} sub={`din ${data.engagement.players} jucători`} />
            <StatTile icon={Repeat} label="Retenție D1" value={pct(data.retention.d1)} sub="revin a doua zi" />
            <StatTile icon={Repeat} label="Retenție D7" value={pct(data.retention.d7)} sub="revin după 7 zile" />
            <StatTile icon={UserPlus} label="Înscrieri" value={data.engagement.series.reduce((s, d) => s + d.signups, 0)} sub={`în ${days} zile`} />
          </div>

          <Card>
            <SectionTitle
              title="Utilizatori activi zilnic"
              right={
                <button onClick={() => setTableView(v => !v)} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold" style={{ border: `1px solid ${C.line}`, color: C.ink, ...font }}>
                  {tableView ? <><BarChart3 size={13} /> Grafic</> : <><Table2 size={13} /> Tabel</>}
                </button>
              }
            />
            <div className="mb-3"><Legend items={[{ label: "Utilizatori activi", color: VIZ.series1, kind: "line" }, { label: "Înscrieri noi", color: VIZ.series2 }]} /></div>
            {tableView ? (
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-sm" style={font}>
                  <thead><tr style={{ color: VIZ.axis }}><th className="text-left py-1">Zi</th><th className="text-right">Activi</th><th className="text-right">Înscrieri</th></tr></thead>
                  <tbody>{[...data.engagement.series].reverse().map(d => (
                    <tr key={d.day} style={{ borderTop: `1px solid ${C.line}` }}><td className="py-1">{dayLabel(d.day)}</td><td className="text-right" style={mono}>{d.dau}</td><td className="text-right" style={mono}>{d.signups}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            ) : <EngagementChart series={data.engagement.series} />}
          </Card>

          <div className="grid lg:grid-cols-2 gap-5">
            <Card>
              <SectionTitle title="Cât de folosite sunt funcțiile" />
              <FeatureBars features={data.features} />
            </Card>
            <Card>
              <SectionTitle title="Retenție pe cohorte" />
              <p className="text-xs mb-2" style={{ color: VIZ.axis, ...font }}>Jucătorii înscriși într-o zi și câți dintre ei au revenit după 1 și 7 zile. „—” = încă nu au trecut zilele.</p>
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-sm" style={font}>
                  <thead><tr style={{ color: VIZ.axis }}><th className="text-left py-1">Înscriși pe</th><th className="text-right">Jucători</th><th className="text-right">D1</th><th className="text-right">D7</th></tr></thead>
                  <tbody>
                    {data.retention.cohorts.length === 0 && <tr><td colSpan={4} className="py-2" style={{ color: C.slate }}>Nicio înscriere în acest interval.</td></tr>}
                    {[...data.retention.cohorts].reverse().map(c => (
                      <tr key={c.day} style={{ borderTop: `1px solid ${C.line}` }}>
                        <td className="py-1">{dayLabel(c.day)}</td>
                        <td className="text-right" style={mono}>{c.size}</td>
                        <td className="text-right" style={mono}>{c.d1 === null ? "—" : `${Math.round((c.d1 / c.size) * 100)}%`}</td>
                        <td className="text-right" style={mono}>{c.d7 === null ? "—" : `${Math.round((c.d7 / c.size) * 100)}%`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          <Card>
            <SectionTitle
              title="Economie"
              right={<Segmented value={currency} onChange={setCurrency} options={[{ id: "cash", label: "Bani" }, { id: "tokens", label: "Tokeni" }]} />}
            />
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
              <StatTile icon={Coins} label="Intrat în portofele" value={`+${fmtCompact(eco.inflow)}`} />
              <StatTile icon={Coins} label="Cheltuit" value={`−${fmtCompact(eco.outflow)}`} />
              <StatTile icon={Coins} label="Net" value={fmtCompact(eco.net)} sub={eco.net > 0 ? "se adună bani în joc" : "se consumă mai mult decât intră"} />
              <StatTile icon={Coins} label="În circulație acum" value={fmtCompact(data.economy.supply[currency])} sub="la jucătorii reali" />
            </div>
            <div className="mb-2"><Legend items={[{ label: "Intrat (recompense, premii, cumpărături)", color: VIZ.series1 }, { label: "Cheltuit (coregrafii, mize…)", color: VIZ.negative }]} /></div>
            <FlowChart series={eco.series} unit={currency === "cash" ? "Bani" : "Tokeni"} />
            <div className="grid md:grid-cols-2 gap-5 mt-4">
              {[["De unde intră", sources], ["Pe ce se cheltuie", sinks]].map(([title, rows]) => (
                <div key={title}>
                  <div className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: VIZ.axis, ...font }}>{title}</div>
                  {rows.length === 0 && <p className="text-xs" style={{ color: C.slate, ...font }}>—</p>}
                  {rows.map(r => (
                    <div key={r.reason} className="flex items-center justify-between text-sm py-1" style={{ borderTop: `1px solid ${C.line}`, ...font }}>
                      <span style={{ color: C.ink }}>{REASON_LABEL[r.reason] || r.reason} <span className="text-[11px]" style={{ color: VIZ.axis }}>×{r.events}</span></span>
                      <b style={{ color: C.ink, ...mono }}>{r.amount > 0 ? "+" : "−"}{fmtCompact(Math.abs(r.amount))}</b>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </Card>

          {data.transfers && <TransfersSection tr={data.transfers} days={days} />}

          <Card>
            <SectionTitle title="Meciuri live" />
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <StatTile icon={Radio} label="Live acum" value={data.live.liveNow ?? 0} />
              <StatTile icon={Radio} label="Scandări" value={fmtCompact(data.live.chants ?? 0)} sub={`în ${days} zile`} />
              <StatTile icon={Radio} label="Mesaje chat" value={fmtCompact(data.live.chatMessages ?? 0)} sub={`în ${days} zile`} />
              <StatTile icon={Radio} label="Meciuri cu scandări" value={data.live.matchesWithChants ?? 0} />
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
