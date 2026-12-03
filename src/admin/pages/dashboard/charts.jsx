import React from "react";
import {
  ResponsiveContainer, ComposedChart, BarChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine,
} from "recharts";
import { fmtCompact } from "../../../ui.jsx";
import { axisProps, ChartTooltip } from "../../ui.jsx";
import { useViz } from "../../theme.jsx";

/* Dashboard charts (Recharts). One count axis each — never a dual axis. */

export const dayLabel = (iso) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("ro-RO", { day: "numeric", month: "short", timeZone: "UTC" });

const signed = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + fmtCompact(Math.abs(v));
const BAR_RADIUS = [4, 4, 0, 0];
const xAxisFor = (AXIS) => <XAxis dataKey="day" tickFormatter={dayLabel} minTickGap={28} {...AXIS} />;
const gridFor = (VIZ) => <CartesianGrid vertical={false} stroke={VIZ.grid} />;
const hoverBand = { fill: "rgba(128,128,128,0.12)" };

/** Label only the most recent point of a line (selective direct label). */
function LastPointLabel({ x, y, index, value, count, color }) {
  if (index !== count - 1 || value == null) return null;
  return (
    <text x={x - 8} y={y - 10} textAnchor="end" fontSize="12" fontWeight="600" fill={color}>{value}</text>
  );
}

/** Daily active users (line) + new signups (bars) — both counts, one axis. */
export function EngagementChart({ series }) {
  const VIZ = useViz();
  const AXIS = axisProps(VIZ);
  return (
    <ResponsiveContainer width="100%" height={240}>
      <ComposedChart data={series} margin={{ top: 20, right: 8, bottom: 0, left: 0 }} barCategoryGap="20%">
        {gridFor(VIZ)}
        {xAxisFor(AXIS)}
        <YAxis width={36} allowDecimals={false} tickFormatter={fmtCompact} {...AXIS} />
        <Tooltip
          cursor={hoverBand}
          content={<ChartTooltip
            title={(d) => dayLabel(d.day)}
            rows={(d) => [
              { label: "Utilizatori activi", value: d.dau, color: VIZ.series1 },
              { label: "Înscrieri noi", value: d.signups, color: VIZ.series2 },
            ]}
          />}
        />
        <Bar dataKey="signups" fill={VIZ.series2} radius={BAR_RADIUS} maxBarSize={14} isAnimationActive={false} />
        <Line
          dataKey="dau" type="monotone" stroke={VIZ.series1} strokeWidth={2} dot={false}
          activeDot={{ r: 4, stroke: "#fff", strokeWidth: 2 }} isAnimationActive={false}
          label={<LastPointLabel count={series.length} color={VIZ.text} />}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/** Bar below the baseline: rounded at its data end (the bottom), square at zero. */
function DownBar({ x, y, width, height, fill }) {
  const top = Math.min(y, y + height), h = Math.abs(height);
  if (!h || !width) return null;
  const r = Math.min(4, h / 2, width / 2);
  return (
    <path
      fill={fill}
      d={`M${x},${top} h${width} v${h - r} q0,${r} ${-r},${r} h${-(width - 2 * r)} q${-r},0 ${-r},${-r} Z`}
    />
  );
}

/** Inflow above / outflow below a zero baseline, per day (diverging bars). */
export function FlowChart({ series, unit }) {
  const VIZ = useViz();
  const AXIS = axisProps(VIZ);
  const data = series.map((d) => ({ ...d, out: -d.outflow }));
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} stackOffset="sign" margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="20%">
        {gridFor(VIZ)}
        {xAxisFor(AXIS)}
        <YAxis width={44} tickFormatter={signed} {...AXIS} />
        <ReferenceLine y={0} stroke={VIZ.baseline} />
        <Tooltip
          cursor={hoverBand}
          content={<ChartTooltip
            title={(d) => `${dayLabel(d.day)} · ${unit}`}
            rows={(d) => [
              { label: "Intrat în portofele", value: `+${fmtCompact(d.inflow)}`, color: VIZ.series1 },
              { label: "Cheltuit", value: `−${fmtCompact(d.outflow)}`, color: VIZ.negative },
              { label: "Net", value: signed(d.inflow - d.outflow), divider: true },
            ]}
          />}
        />
        <Bar dataKey="inflow" stackId="flow" fill={VIZ.series1} radius={BAR_RADIUS} maxBarSize={14} isAnimationActive={false} />
        <Bar dataKey="out" stackId="flow" fill={VIZ.negative} shape={DownBar} maxBarSize={14} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Completed transfers per day; fee volume in the tooltip. */
export function TransfersChart({ series }) {
  const VIZ = useViz();
  const AXIS = axisProps(VIZ);
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="20%">
        {gridFor(VIZ)}
        {xAxisFor(AXIS)}
        <YAxis width={30} allowDecimals={false} {...AXIS} />
        <Tooltip
          cursor={hoverBand}
          content={<ChartTooltip
            title={(d) => dayLabel(d.day)}
            rows={(d) => [
              { label: "Transferuri", value: d.count },
              { label: "Volum taxe", value: fmtCompact(d.volume) },
            ]}
          />}
        />
        <Bar dataKey="count" fill={VIZ.series1} radius={BAR_RADIUS} maxBarSize={14} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}
