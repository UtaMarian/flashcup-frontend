import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RiSaveLine, RiArrowGoBackLine, RiRocketLine, RiRefreshLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { NumberField } from "@/components/base/number-field/number-field";
import { AlertDialog } from "@/components/base/modal/modal";
import { toast } from "@/components/base/toast/toast";
import { cx } from "@/utils/cx";
import { api } from "../../lib/api";
import { fmtDate } from "../../ui.jsx";
import { useAdminT } from "../i18n.js";
import { Panel, ErrorBanner, StatusBadge } from "../ui.jsx";
import SeasonPassBadge from "../../features/seasonPass/SeasonPassBadge.jsx";

/* ---------------------------------------------------------
   ADMIN · SEASON PASS — the reward track the NEXT pass is launched
   with (one row per level: cash / tokens / energy / XP), the running pass,
   and past passes. A pass freezes its rewards when it is launched
   (automatically when a season starts, or by hand here for a season
   that has none), so edits never change a pass already running.
--------------------------------------------------------- */

const KINDS = ["cash", "tokens", "energy", "xp"];
const sum = (levels, k) => levels.reduce((s, l) => s + (Number(l[k]) || 0), 0);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export default function SeasonPassAdmin() {
  const { at } = useAdminT();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null); // "reset" | "launch"

  const load = useCallback(() => {
    setError("");
    return api.adminSeasonPass()
      .then((d) => { setData(d); setDraft(d.template.levels); })
      .catch((e) => setError(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  const dirty = useMemo(() => data && draft && !same(draft, data.template.levels), [data, draft]);
  const fail = (e) => toast(at("sp.error"), { status: "error", description: e.message });

  const set = (level, kind, value) => {
    const n = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
    setDraft((rows) => rows.map((r) => (r.level === level ? { ...r, [kind]: n } : r)));
  };

  const save = async () => {
    setSaving(true);
    try {
      await api.saveSeasonPassTemplate(draft);
      toast(at("sp.saved"), { status: "success" });
      await load();
    } catch (e) { fail(e); } finally { setSaving(false); }
  };
  const reset = async () => {
    try {
      await api.resetSeasonPassTemplate();
      toast(at("sp.resetDone"), { status: "success" });
      await load();
    } catch (e) { fail(e); }
  };
  const launch = async () => {
    try {
      const { pass } = await api.launchSeasonPass();
      toast(at("sp.launched", { n: pass.seasonNumber }), { status: "success" });
      await load();
    } catch (e) { fail(e); }
  };

  if (error) return <ErrorBanner>{error}</ErrorBanner>;
  if (!data || !draft) return <div className="text-body-2-regular text-text-tertiary">{at("sp.loading")}</div>;

  const { active, season, canLaunch, passes, rules } = data;
  const max = rules.levelCount;

  return (
    <div className="flex flex-col gap-4 pb-20">
      {/* Running pass */}
      <Panel
        title={at("sp.current")}
        actions={canLaunch ? (
          <Button variant="primary" size="small" leadingIcon={RiRocketLine} onClick={() => setConfirm("launch")}>
            {at("sp.launch", { n: season.number })}
          </Button>
        ) : null}
      >
        <div className="flex flex-wrap items-center gap-4">
          <SeasonPassBadge season={active?.seasonNumber ?? season?.number} width={63} />
          <div className="min-w-0 flex-1">
            {active ? (
              <>
                <div className="flex items-center gap-2">
                  <span className="text-body-1-semibold text-text-primary">{at("sp.seasonN", { n: active.seasonNumber })}</span>
                  <StatusBadge tone="ok">{at("sp.status.ACTIVE")}</StatusBadge>
                </div>
                <p className="mt-0.5 text-body-2-regular text-text-tertiary">
                  {at("sp.activeSince", { date: fmtDate(active.startedAt) })} · {at("sp.activeTotals", {
                    cash: sum(active.levels, "cash").toLocaleString(), tokens: sum(active.levels, "tokens"), energy: sum(active.levels, "energy"), xp: sum(active.levels, "xp").toLocaleString(),
                  })}
                </p>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <span className="text-body-1-semibold text-text-primary">{at("sp.noActive")}</span>
                  <StatusBadge tone={canLaunch ? "warning" : "unknown"}>{at("sp.status.NONE")}</StatusBadge>
                </div>
                <p className="mt-0.5 text-body-2-regular text-text-tertiary">
                  {canLaunch ? at("sp.canLaunchHint", { n: season.number }) : at("sp.autoLaunchHint")}
                </p>
              </>
            )}
          </div>
        </div>
      </Panel>

      {/* Template for the next pass */}
      <Panel
        title={at("sp.template")}
        description={active ? at("sp.templateDescActive") : at("sp.templateDesc")}
        actions={(
          <Button variant="secondary" size="small" leadingIcon={RiRefreshLine} disabled={!data.template.custom} onClick={() => setConfirm("reset")}>
            {at("sp.resetDefaults")}
          </Button>
        )}
        bodyClassName="p-0 pb-2"
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-body-2-regular">
            <thead>
              <tr className="border-b border-border-table text-left text-caption-1-semibold text-text-tertiary">
                <th className="px-5 py-2 w-28">{at("sp.th.level")}</th>
                {KINDS.map((k) => <th key={k} className="px-2 py-2">{at(`sp.th.${k}`)}</th>)}
              </tr>
            </thead>
            <tbody>
              {draft.map((row) => {
                const saved = data.template.levels.find((l) => l.level === row.level) || {};
                const final = row.level === max;
                return (
                  <tr key={row.level} className={cx("border-b border-border-table last:border-0", final && "bg-background-tertiary-default")}>
                    <td className="px-5 py-1.5 align-middle">
                      <span className="text-body-2-semibold text-text-primary tabular-nums">{row.level}</span>
                      {final && <span className="ms-2 text-caption-1-semibold text-text-tertiary">{at("sp.final")}</span>}
                    </td>
                    {KINDS.map((k) => (
                      <td key={k} className="px-2 py-1.5">
                        <NumberField
                          aria-label={`${at(`sp.th.${k}`)} — ${at("sp.th.level")} ${row.level}`}
                          size="small"
                          hideSteppers
                          value={row[k]}
                          minValue={0}
                          onChange={(v) => set(row.level, k, v)}
                          fieldClassName={cx(saved[k] !== row[k] && "ring-2 ring-border-focus-ring")}
                        />
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="text-body-2-semibold text-text-primary">
                <td className="px-5 py-2">{at("sp.total")}</td>
                {KINDS.map((k) => <td key={k} className="px-4 py-2 tabular-nums">{sum(draft, k).toLocaleString()}</td>)}
              </tr>
            </tfoot>
          </table>
        </div>
      </Panel>

      {/* Points rules (read-only — set in code, see seasonPassService.js) */}
      <Panel title={at("sp.rules")} description={at("sp.rulesDesc", { per: rules.ppPerLevel, levels: rules.levelCount })}>
        <div className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
          {Object.entries(rules.sources).map(([key, s]) => (
            <div key={key} className="flex items-center justify-between gap-3 text-body-2-regular">
              <span className="text-text-secondary">{at(`sp.src.${key}`)}</span>
              <span className="tabular-nums text-text-primary">+{s.points} PP</span>
            </div>
          ))}
        </div>
      </Panel>

      {/* History */}
      {passes.length > 0 && (
        <Panel title={at("sp.history")} bodyClassName="p-0 pb-2">
          <table className="w-full text-body-2-regular">
            <thead>
              <tr className="border-b border-border-table text-left text-caption-1-semibold text-text-tertiary">
                <th className="px-5 py-2">{at("sp.th.season")}</th>
                <th className="px-3 py-2">{at("sp.th.status")}</th>
                <th className="px-3 py-2">{at("sp.th.period")}</th>
                <th className="px-3 py-2 text-end">{at("sp.th.players")}</th>
                <th className="px-5 py-2 text-end">{at("sp.th.completed")}</th>
              </tr>
            </thead>
            <tbody>
              {passes.map((p) => (
                <tr key={p.id} className="border-b border-border-table last:border-0">
                  <td className="px-5 py-2 text-text-primary">{at("sp.seasonN", { n: p.seasonNumber })}</td>
                  <td className="px-3 py-2"><StatusBadge tone={p.status === "ACTIVE" ? "ok" : "unknown"}>{at(`sp.status.${p.status}`)}</StatusBadge></td>
                  <td className="px-3 py-2 text-text-secondary">{fmtDate(p.startedAt)}{p.closedAt ? ` → ${fmtDate(p.closedAt)}` : ""}</td>
                  <td className="px-3 py-2 text-end tabular-nums">{p.players}</td>
                  <td className="px-5 py-2 text-end tabular-nums">{p.completed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}

      {dirty && (
        <div className="fixed inset-x-0 bottom-24 md:bottom-4 z-30 flex justify-center px-4">
          <div className="flex items-center gap-3 rounded-xl border border-border-table bg-background-primary-default px-4 py-2.5 shadow-lg">
            <span className="text-body-2-medium text-text-secondary">{at("sp.unsaved")}</span>
            <Button variant="secondary" size="small" leadingIcon={RiArrowGoBackLine} onClick={() => setDraft(data.template.levels)}>{at("sp.discard")}</Button>
            <Button variant="primary" size="small" leadingIcon={RiSaveLine} disabled={saving} onClick={save}>{at("sp.save")}</Button>
          </div>
        </div>
      )}

      <AlertDialog
        isOpen={confirm === "reset"}
        onOpenChange={(o) => { if (!o) setConfirm(null); }}
        title={at("sp.resetTitle")}
        description={at("sp.resetDesc")}
        confirmLabel={at("sp.resetDefaults")}
        cancelLabel={at("common.cancel")}
        onConfirm={reset}
      />
      <AlertDialog
        isOpen={confirm === "launch"}
        onOpenChange={(o) => { if (!o) setConfirm(null); }}
        variant="default"
        title={at("sp.launchTitle", { n: season?.number })}
        description={at("sp.launchDesc")}
        confirmLabel={at("sp.launch", { n: season?.number })}
        cancelLabel={at("common.cancel")}
        onConfirm={launch}
      />
    </div>
  );
}
