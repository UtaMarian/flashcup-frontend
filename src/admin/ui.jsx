import React from "react";
import {
  RiCheckboxCircleFill, RiErrorWarningFill, RiCloseCircleFill, RiInformationFill, RiIndeterminateCircleFill,
  RiArrowUpLine, RiArrowDownLine,
} from "@remixicon/react";
import { cx } from "@/utils/cx";

/* ---------------------------------------------------------
   Shared building blocks for the admin pages, on BoardUI tokens.
--------------------------------------------------------- */

/** Chart palette — the validated data-viz defaults (light mode). */
export const VIZ = {
  series1: "#257de0", // categorical 1 — the main measure
  series2: "#f47230", // categorical 2 — a second measure
  negative: "#ec4647", // diverging pole — outflow
  grid: "#ebebeb",
  baseline: "#c9c9c9",
  axis: "#666666",
};

/** Recharts axis styling: small, recessive, text ink (never series colour). */
export const AXIS = {
  tick: { fill: VIZ.axis, fontSize: 11 },
  tickLine: false,
  axisLine: false,
};

/** A white card section with an optional header row. */
export function Panel({ title, description, actions, children, className, bodyClassName }) {
  return (
    <section className={cx("flex min-w-0 flex-col rounded-2xl border border-border-table bg-background-primary-default shadow-xs", className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4">
          <div className="min-w-0">
            {title && <h2 className="text-headline-semibold text-text-primary">{title}</h2>}
            {description && <p className="mt-0.5 text-body-2-regular text-text-tertiary">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cx("min-w-0 p-5", title && "pt-4", bodyClassName)}>{children}</div>
    </section>
  );
}

/** Tiny trend line for a KPI card — no axes, the card names it. */
export function Sparkline({ values, color = VIZ.series1, height = 32 }) {
  if (!values || values.length < 2) return null;
  const max = Math.max(1, ...values);
  const w = 100;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${height - 2 - (v / max) * (height - 4)}`);
  return (
    <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className="h-8 w-full" aria-hidden>
      <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/**
 * KPI card: label, value, optional delta chip and sparkline.
 * `delta` = { value: number (percent), goodWhenUp?: boolean, caption }.
 */
export function KpiCard({ icon: Icon, label, value, sub, delta, spark, sparkColor }) {
  let chip = null;
  if (delta && Number.isFinite(delta.value)) {
    const up = delta.value > 0, flat = delta.value === 0;
    const good = flat ? null : (delta.goodWhenUp ?? true) === up;
    const tone = flat ? "bg-background-tertiary-default text-text-secondary"
      : good ? "bg-status-lime-background text-status-lime-text" : "bg-status-rose-background text-status-rose-text";
    const Arrow = up ? RiArrowUpLine : RiArrowDownLine;
    chip = (
      <span className={cx("inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-caption-1-semibold tabular-nums", tone)} title={delta.caption}>
        {!flat && <Arrow className="size-3" aria-hidden />}
        {up ? "+" : ""}{delta.value}%
      </span>
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-2xl border border-border-table bg-background-primary-default p-4 shadow-xs">
      <div className="flex items-center gap-2 text-text-tertiary">
        {Icon && <Icon className="size-4 shrink-0" aria-hidden />}
        <span className="truncate text-body-2-medium">{label}</span>
      </div>
      <div className="flex items-end justify-between gap-2">
        <span className="text-title-2-semibold tabular-nums text-text-primary">{value}</span>
        {chip}
      </div>
      {spark ? <Sparkline values={spark} color={sparkColor} /> : null}
      {(sub || delta?.caption) && (
        <span className="truncate text-caption-1-regular text-text-tertiary">{sub || delta.caption}</span>
      )}
    </div>
  );
}

const STATUS_META = {
  ok: { Icon: RiCheckboxCircleFill, cls: "bg-status-lime-background text-status-lime-text" },
  info: { Icon: RiInformationFill, cls: "bg-status-blue-background text-status-blue-text" },
  warning: { Icon: RiErrorWarningFill, cls: "bg-status-yellow-background text-status-yellow-text" },
  critical: { Icon: RiCloseCircleFill, cls: "bg-status-rose-background text-status-rose-text" },
  unknown: { Icon: RiIndeterminateCircleFill, cls: "bg-background-tertiary-default text-text-secondary" },
};

/** State pill — always icon + word, never colour alone. */
export function StatusBadge({ tone = "unknown", children, className }) {
  const m = STATUS_META[tone] || STATUS_META.unknown;
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-caption-1-semibold whitespace-nowrap", m.cls, className)}>
      <m.Icon className="size-3.5" aria-hidden /> {children}
    </span>
  );
}
export const statusIcon = (tone) => (STATUS_META[tone] || STATUS_META.unknown).Icon;

/** Legend row: a short line for line series, a square for filled marks. */
export function ChartLegend({ items }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption-1-medium text-text-secondary">
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1.5">
          {it.kind === "line"
            ? <span className="h-0.5 w-3.5 rounded-full" style={{ background: it.color }} />
            : <span className="size-2.5 rounded-[3px]" style={{ background: it.color }} />}
          {it.label}
        </span>
      ))}
    </div>
  );
}

/**
 * Recharts tooltip content. `rows(payloadItem0.payload)` returns
 * [{ label, value, color? }] so each chart words its own readout.
 */
export function ChartTooltip({ active, payload, title, rows }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="min-w-44 rounded-xl border border-border-table bg-background-primary-default px-3 py-2 shadow-lg">
      <div className="mb-1 text-caption-1-semibold text-text-primary">{title(d)}</div>
      {rows(d).map((r) => (
        <div key={r.label} className={cx("flex items-center justify-between gap-4 text-caption-1-regular text-text-secondary", r.divider && "mt-1 border-t border-border-table pt-1")}>
          <span className="inline-flex items-center gap-1.5">
            {r.color && <span className="size-2 rounded-[2px]" style={{ background: r.color }} />}
            {r.label}
          </span>
          <span className="font-medium tabular-nums text-text-primary">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

/** Inline error for a failed load (actions report through toasts instead). */
export function ErrorBanner({ children }) {
  if (!children) return null;
  return (
    <div role="alert" className="rounded-xl border border-border-error-default bg-background-tertiary-error px-4 py-3 text-body-2-medium text-text-error-primary">
      {children}
    </div>
  );
}

/** Small uppercase heading inside a panel or drawer. */
export function SubHeading({ children, className }) {
  return <h3 className={cx("text-caption-1-semibold uppercase tracking-wide text-text-tertiary", className)}>{children}</h3>;
}

export function EmptyState({ children }) {
  return <p className="py-6 text-center text-body-2-regular text-text-tertiary">{children}</p>;
}

/** Labelled horizontal bar list (ranking / funnel) — single hue, value at the end. */
export function BarList({ rows, color = VIZ.series1, valueWidth = "w-16" }) {
  const max = Math.max(1, ...rows.map((r) => r.max ?? r.value));
  return (
    <ul className="flex flex-col gap-2.5">
      {rows.map((r) => (
        <li key={r.key} className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3" title={r.title}>
          <span className="truncate text-body-2-regular text-text-secondary">{r.label}</span>
          <span className="h-2.5 rounded-full bg-background-tertiary-default">
            <span className="block h-full rounded-full" style={{ width: `${(r.value / (r.max ?? max)) * 100}%`, background: color, minWidth: r.value > 0 ? 4 : 0 }} />
          </span>
          <span className={cx("text-end text-body-2-medium tabular-nums text-text-primary", valueWidth)}>{r.display ?? r.value}</span>
        </li>
      ))}
    </ul>
  );
}
