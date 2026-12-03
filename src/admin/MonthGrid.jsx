import React, { useMemo } from "react";
import { RiArrowLeftSLine, RiArrowRightSLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { cx } from "@/utils/cx";

/* Month calendar grid shared by the fixtures and events pages. Weeks start on Monday. */

export const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ["Lu", "Ma", "Mi", "Jo", "Vi", "Sâ", "Du"];

export const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const sameDay = (a, b) => startOfDay(a).getTime() === startOfDay(b).getTime();
export const firstOfMonth = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), 1);

/** The 42 days (6 weeks) shown for `month`, from the Monday on/before the 1st. */
export function monthCells(month) {
  const first = new Date(month);
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(first.getFullYear(), first.getMonth(), 1 - offset);
  return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
}

export function MonthNav({ month, onChange, onToday, children }) {
  const label = month.toLocaleDateString("ro-RO", { month: "long", year: "numeric" });
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-1.5">
        <Button variant="secondary" size="small" iconOnly leadingIcon={RiArrowLeftSLine} aria-label="Luna anterioară"
          onClick={() => onChange(new Date(month.getFullYear(), month.getMonth() - 1, 1))} />
        <h2 className="min-w-36 text-center text-headline-semibold capitalize text-text-primary">{label}</h2>
        <Button variant="secondary" size="small" iconOnly leadingIcon={RiArrowRightSLine} aria-label="Luna următoare"
          onClick={() => onChange(new Date(month.getFullYear(), month.getMonth() + 1, 1))} />
        <Button variant="ghost" size="small" onClick={onToday}>Azi</Button>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

/**
 * renderDay(day, { inMonth, isToday, isSelected, isPast }) → cell content under the date.
 * onDayPress(day) — omit to make days non-interactive; `isDayDisabled(day)` disables some.
 */
export function MonthGrid({ month, selected, onDayPress, isDayDisabled, renderDay, minCellHeight = "min-h-24" }) {
  const cells = useMemo(() => monthCells(month), [month]);
  const today = new Date();
  return (
    <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-border-table bg-border-table">
      {WEEKDAYS.map((d) => (
        <div key={d} className="bg-background-secondary-default py-1.5 text-center text-caption-1-medium text-text-tertiary">{d}</div>
      ))}
      {cells.map((day) => {
        const inMonth = day.getMonth() === month.getMonth();
        const isToday = sameDay(day, today);
        const isSelected = !!selected && sameDay(day, selected);
        const isPast = startOfDay(day) < startOfDay(today);
        const disabled = !onDayPress || isDayDisabled?.(day);
        const state = { inMonth, isToday, isSelected, isPast };
        return (
          <div
            key={day.toISOString()}
            role={disabled ? undefined : "button"}
            tabIndex={disabled ? undefined : 0}
            aria-pressed={onDayPress ? isSelected : undefined}
            aria-label={day.toLocaleDateString("ro-RO", { weekday: "long", day: "numeric", month: "long" })}
            onClick={disabled ? undefined : () => onDayPress(day)}
            onKeyDown={disabled ? undefined : (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onDayPress(day); } }}
            className={cx(
              "flex flex-col gap-0.5 p-1 text-start outline-none",
              minCellHeight,
              inMonth ? "bg-background-primary-default" : "bg-background-secondary-default/60",
              !disabled && "cursor-pointer hover:bg-accent-50/60 dark:hover:bg-accent-950/40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring",
              isSelected && "bg-accent-50 dark:bg-accent-950/60 ring-2 ring-inset ring-accent-500",
            )}
          >
            <span
              className={cx(
                "flex size-6 items-center justify-center self-end rounded-full text-caption-1-semibold tabular-nums",
                isToday ? "bg-accent-600 text-white" : inMonth ? "text-text-primary" : "text-text-tertiary",
              )}
            >
              {day.getDate()}
            </span>
            {renderDay?.(day, state)}
          </div>
        );
      })}
    </div>
  );
}
