import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RiAddLine, RiCloseLine, RiDeleteBinLine, RiSendPlaneLine, RiStopCircleLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Textarea } from "@/components/base/textarea/textarea";
import { Switch } from "@/components/base/switch/switch";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { AlertDialog } from "@/components/base/modal/modal";
import { toast } from "@/components/base/toast/toast";
import { api } from "../../lib/api";
import { fmtDate } from "../../ui.jsx";
import { useAdminT } from "../i18n.js";
import { Panel, EmptyState, ErrorBanner, SubHeading, StatusBadge } from "../ui.jsx";
import { useViz } from "../theme.jsx";
import { GlobalPollCard } from "../../features/polls/GlobalPolls.jsx";

/* ---------------------------------------------------------
   ADMIN · SONDAJE — general polls on every player's dashboard feed.
   Compose with the real player card as preview; one vote per player.
   Question and answers are fixed once published (votes are cast on
   them): the admin can hide, close or delete a poll.
--------------------------------------------------------- */

const MIN = 2;
const MAX = 6;
const DURATIONS = [
  { id: "1", days: 1 },
  { id: "3", days: 3 },
  { id: "7", days: 7 },
  { id: "14", days: 14 },
  { id: "none", days: null },
];

function statusOf(p) {
  if (!p.active) return { tone: "unknown", key: "gpadm.status.hidden" };
  if (p.closed) return { tone: "info", key: "gpadm.status.closed" };
  return { tone: "ok", key: "gpadm.status.open" };
}

function Results({ poll }) {
  const { at, lang } = useAdminT();
  const viz = useViz();
  const total = poll.totalVotes || 0;
  const max = Math.max(0, ...poll.options.map((o) => o.votes || 0));
  return (
    <ul className="flex flex-col gap-2">
      {poll.options.map((o) => {
        const pct = total ? Math.round(((o.votes || 0) / total) * 100) : 0;
        const lead = total > 0 && o.votes === max;
        return (
          <li key={o.id} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-3">
              <span className={`truncate text-body-2-regular ${lead ? "text-text-primary" : "text-text-secondary"}`}>{o.text}</span>
              <span className="shrink-0 text-body-2-medium tabular-nums text-text-primary">
                {pct}% <span className="text-caption-1-regular text-text-tertiary">· {Number(o.votes || 0).toLocaleString(lang)}</span>
              </span>
            </div>
            <span className="h-2 overflow-hidden rounded-full bg-background-tertiary-default">
              <span className="block h-full rounded-full transition-[width] duration-700"
                style={{ width: `${pct}%`, background: lead ? viz.series2 : viz.series1, minWidth: o.votes ? 4 : 0 }} />
            </span>
          </li>
        );
      })}
      <li className="text-caption-1-regular text-text-tertiary">{total === 1 ? at("gpadm.totalVote1") : at("gpadm.totalVotes", { n: total.toLocaleString(lang) })}</li>
    </ul>
  );
}

export default function PollsPage() {
  const { at, lang } = useAdminT();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [question, setQuestion] = useState("");
  const [description, setDescription] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [duration, setDuration] = useState("7");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(null); // { kind: "delete" | "close", poll }

  const load = useCallback(() => {
    setLoading(true);
    return api.listPollsAdmin()
      .then(({ polls }) => setRows(polls || []))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  const fail = (e) => toast(at("gpadm.error"), { status: "error", description: e.message });

  const filled = options.map((o) => o.trim()).filter(Boolean);
  const dupes = new Set(filled.map((o) => o.toLowerCase())).size !== filled.length;
  const valid = question.trim().length >= 3 && filled.length >= MIN && !dupes;

  const optionsKey = filled.join("\n"); // stable dependency for the preview
  const days = DURATIONS.find((d) => d.id === duration)?.days ?? null;
  const preview = useMemo(() => ({
    id: "preview",
    question: question.trim() || at("gpadm.previewQuestion"),
    description: description.trim() || null,
    closesAt: days ? new Date(Date.now() + days * 86400000).toISOString() : null,
    closed: false,
    totalVotes: 0,
    myOptionId: null,
    showResults: false,
    options: (optionsKey ? optionsKey.split("\n") : [at("gpadm.previewOption", { n: 1 }), at("gpadm.previewOption", { n: 2 })])
      .map((text, i) => ({ id: `o${i}`, text, votes: null })),
  }), [question, description, days, optionsKey, at]);

  const setOption = (i, v) => setOptions((os) => os.map((o, k) => (k === i ? v : o)));
  const addOption = () => setOptions((os) => (os.length < MAX ? [...os, ""] : os));
  const removeOption = (i) => setOptions((os) => (os.length > MIN ? os.filter((_, k) => k !== i) : os));

  const publish = async () => {
    setBusy(true);
    try {
      await api.createPoll({
        question: question.trim(),
        description: description.trim() || undefined,
        options: filled,
        closesAt: days ? new Date(Date.now() + days * 86400000).toISOString() : null,
      });
      toast(at("gpadm.created"), { status: "success" });
      setQuestion(""); setDescription(""); setOptions(["", ""]);
      await load();
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  const patch = async (poll, body, msg) => {
    try {
      const { poll: next } = await api.updatePoll(poll.id, body);
      setRows((rs) => rs.map((r) => (r.id === next.id ? next : r)));
      toast(msg, { status: "success" });
    } catch (e) { fail(e); }
  };

  const runConfirm = async () => {
    const { kind, poll } = confirm;
    if (kind === "close") return patch(poll, { closeNow: true }, at("gpadm.closedToast"));
    try {
      await api.deletePoll(poll.id);
      toast(at("gpadm.deleted"), { status: "success" });
      setRows((rs) => rs.filter((r) => r.id !== poll.id));
    } catch (e) { fail(e); throw e; }
  };

  const openCount = rows.filter((r) => r.active && !r.closed).length;

  return (
    <div className="flex flex-col gap-5">
      <ErrorBanner>{error}</ErrorBanner>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <Panel title={at("gpadm.newTitle")} description={at("gpadm.newDesc")}>
          <div className="flex flex-col gap-4">
            <Input label={at("gpadm.question")} placeholder={at("gpadm.questionPh")} value={question} onChange={setQuestion} maxLength={200} />
            <Textarea label={at("gpadm.description")} placeholder={at("gpadm.descriptionPh")} value={description} onChange={setDescription} rows={2} autoResize maxRows={5} maxLength={500} />

            <div className="flex flex-col gap-2">
              <SubHeading>{at("gpadm.options", { min: MIN, max: MAX })}</SubHeading>
              {options.map((o, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-background-tertiary-default text-caption-1-semibold text-text-secondary">{"ABCDEF"[i]}</span>
                  <Input aria-label={at("gpadm.optionN", { n: i + 1 })} placeholder={at("gpadm.optionN", { n: i + 1 })} value={o} onChange={(v) => setOption(i, v)} maxLength={120} className="flex-1" />
                  <Button variant="ghost" size="small" iconOnly leadingIcon={RiCloseLine} aria-label={at("gpadm.removeOption")} disabled={options.length <= MIN} onClick={() => removeOption(i)} />
                </div>
              ))}
              {dupes && <span className="text-caption-1-regular text-text-error-primary">{at("gpadm.dupes")}</span>}
              <Button variant="secondary" size="small" leadingIcon={RiAddLine} onClick={addOption} disabled={options.length >= MAX} className="self-start">
                {at("gpadm.addOption")}
              </Button>
            </div>

            <div className="flex flex-col gap-2">
              <SubHeading>{at("gpadm.duration")}</SubHeading>
              <SegmentedControl aria-label={at("gpadm.duration")} selectedKeys={[duration]}
                onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) setDuration(String(k)); }}>
                {DURATIONS.map((d) => (
                  <SegmentedControlItem key={d.id} id={d.id}>{d.days === 1 ? at("gpadm.day1") : d.days ? at("gpadm.days", { n: d.days }) : at("gpadm.noEnd")}</SegmentedControlItem>
                ))}
              </SegmentedControl>
            </div>

            <div className="flex flex-col gap-2">
              <SubHeading>{at("gpadm.preview")}</SubHeading>
              <GlobalPollCard poll={preview} preview />
            </div>

            <Button variant="primary" leadingIcon={RiSendPlaneLine} onClick={publish} disabled={busy || !valid} className="self-start">
              {at("gpadm.publish")}
            </Button>
          </div>
        </Panel>

        <Panel title={at("gpadm.listTitle")} description={rows.length ? at("gpadm.listDesc", { open: openCount, n: rows.length }) : undefined} bodyClassName="p-0 pb-1">
          {loading ? <p className="px-5 pb-4 text-body-2-regular text-text-tertiary">{at("gpadm.loading")}</p>
            : rows.length === 0 ? <div className="px-5 pb-4"><EmptyState>{at("gpadm.empty")}</EmptyState></div> : (
              <ul className="divide-y divide-border-table">
                {rows.map((p) => {
                  const st = statusOf(p);
                  return (
                    <li key={p.id} className="flex flex-col gap-3 px-5 py-4">
                      <div className="flex items-start gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge tone={st.tone}>{at(st.key)}</StatusBadge>
                            <span className="text-caption-1-regular text-text-tertiary">
                              {fmtDate(p.createdAt)}
                              {p.closesAt ? ` · ${at(p.closed ? "gpadm.endedOn" : "gpadm.endsOn", { date: new Date(p.closesAt).toLocaleString(lang === "ro" ? "ro-RO" : lang, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) })}` : ` · ${at("gpadm.noEnd")}`}
                            </span>
                          </div>
                          <div className="mt-1 text-body-1-semibold text-text-primary">{p.question}</div>
                          {p.description && <p className="text-body-2-regular text-text-tertiary">{p.description}</p>}
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <Switch size="sm" isSelected={p.active} onChange={(v) => patch(p, { active: v }, v ? at("gpadm.shown") : at("gpadm.hiddenToast"))}
                            aria-label={at("gpadm.visible")}>
                            <span className="text-caption-1-medium text-text-secondary">{at("gpadm.visible")}</span>
                          </Switch>
                          {!p.closed && (
                            <Button variant="ghost" size="small" iconOnly leadingIcon={RiStopCircleLine} aria-label={at("gpadm.closeNow")} onClick={() => setConfirm({ kind: "close", poll: p })} />
                          )}
                          <Button variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} aria-label={at("gpadm.delete")} onClick={() => setConfirm({ kind: "delete", poll: p })} />
                        </div>
                      </div>
                      <Results poll={p} />
                    </li>
                  );
                })}
              </ul>
            )}
        </Panel>
      </div>

      <AlertDialog
        isOpen={!!confirm}
        onOpenChange={(o) => { if (!o) setConfirm(null); }}
        variant={confirm?.kind === "delete" ? "danger" : undefined}
        title={confirm?.kind === "delete" ? at("gpadm.deleteTitle") : at("gpadm.closeTitle")}
        description={confirm?.kind === "delete" ? at("gpadm.deleteDesc") : at("gpadm.closeDesc")}
        confirmLabel={confirm?.kind === "delete" ? at("gpadm.delete") : at("gpadm.closeNow")}
        cancelLabel={at("common.cancel")}
        onConfirm={runConfirm}
      />
    </div>
  );
}
