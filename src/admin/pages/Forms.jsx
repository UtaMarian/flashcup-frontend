import React, { useCallback, useEffect, useState } from "react";
import { RiRefreshLine, RiMailOpenLine, RiCheckLine, RiArrowGoBackLine, RiReplyLine, RiSendPlaneLine, RiInboxLine, RiAlertLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Textarea } from "@/components/base/textarea/textarea";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { toast } from "@/components/base/toast/toast";
import { cx } from "@/utils/cx";
import { api } from "../../lib/api";
import { fmtDate, RoleBadge } from "../../ui.jsx";
import { useAdminT } from "../i18n.js";
import { Panel, StatusBadge, EmptyState, ErrorBanner, SubHeading } from "../ui.jsx";

/* ---------------------------------------------------------
   ADMIN · FORMULARE — contact messages from players as an inbox:
   the list on the left, the open message with its actions and the
   email reply thread on the right.
--------------------------------------------------------- */

const FILTERS = [
  { id: "", key: "fa.filterAll" },
  { id: "NEW", key: "fa.filterNew" },
  { id: "READ", key: "fa.filterRead" },
  { id: "RESOLVED", key: "fa.filterResolved" },
];
const STATUS_TONE = { NEW: "warning", READ: "unknown", RESOLVED: "ok" };
const TOPICS = ["GENERAL", "BUG", "ACCOUNT", "PAYMENT", "OTHER"];
const topicOf = (m) => (TOPICS.includes(m.topic) ? m.topic : "OTHER");

export default function FormsPage() {
  const { t } = useAdminT();
  const [filter, setFilter] = useState("");
  const [messages, setMessages] = useState([]);
  const [counts, setCounts] = useState({ all: 0, unread: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setLoading(true); setError("");
    return api.listContactMessages(filter)
      .then(({ messages, counts }) => { setMessages(messages); setCounts(counts); return messages; })
      .catch((e) => { setError(e.message); return []; })
      .finally(() => setLoading(false));
  }, [filter]);
  useEffect(() => { load(); }, [load]);

  const open = messages.find((m) => m.id === openId) || null;

  // Replace one message in the list (or drop it if it left the current filter).
  const apply = (message) => {
    setMessages((list) => (filter && message.status !== filter ? list.filter((m) => m.id !== message.id) : list.map((m) => (m.id === message.id ? message : m))));
    api.listContactMessages(filter).then(({ counts }) => setCounts(counts)).catch(() => {});
  };

  const setStatus = async (m, status) => {
    setBusy(true);
    try {
      const { message } = await api.updateContactMessage(m.id, status);
      apply(message);
      toast(t(`fa.status.${status}`), { status: "success", description: m.subject });
    } catch (e) { toast("Acțiunea a eșuat", { status: "error", description: e.message }); }
    finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl aria-label="Filtru" selectedKeys={[filter || "ALL"]} onSelectionChange={(k) => { const v = [...k][0]; if (v) { setFilter(v === "ALL" ? "" : String(v)); setOpenId(null); } }}>
          {FILTERS.map((f) => (
            <SegmentedControlItem key={f.id || "ALL"} id={f.id || "ALL"}>
              {t(f.key)}{f.id === "NEW" && counts.unread > 0 ? ` · ${counts.unread}` : ""}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
        <span className="ms-auto text-caption-1-regular text-text-tertiary">{t("fa.countLine", { all: counts.all, unread: counts.unread })}</span>
        <Button variant="secondary" size="small" iconOnly leadingIcon={RiRefreshLine} aria-label={t("fa.reload")} onClick={load} disabled={loading} />
      </div>

      <ErrorBanner>{error}</ErrorBanner>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <Panel bodyClassName="p-1.5">
          {loading && messages.length === 0 ? <p className="p-4 text-body-2-regular text-text-tertiary">{t("fa.loading")}</p>
            : messages.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-10 text-center">
                <RiInboxLine className="size-7 text-foreground-icon-tertiary" aria-hidden />
                <span className="text-body-2-medium text-text-secondary">{filter ? t("fa.emptyCat") : t("fa.emptyNone")}</span>
              </div>
            ) : (
              <ul className="flex max-h-[70vh] flex-col gap-0.5 overflow-y-auto" aria-label="Mesaje">
                {messages.map((m) => (
                  <li key={m.id}>
                    <button
                      type="button" onClick={() => setOpenId(m.id)} aria-current={openId === m.id ? "true" : undefined}
                      className={cx(
                        "flex w-full cursor-pointer flex-col gap-0.5 rounded-xl px-3 py-2.5 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                        openId === m.id ? "bg-accent-50 dark:bg-accent-950/60" : "hover:bg-background-secondary-default",
                      )}
                    >
                      <span className="flex items-center gap-2">
                        {m.status === "NEW" && <span className="size-2 shrink-0 rounded-full bg-accent-500" aria-label={t("fa.status.NEW")} />}
                        <span className={cx("min-w-0 flex-1 truncate text-body-2-regular", m.status === "NEW" ? "font-semibold text-text-primary" : "text-text-secondary")}>{m.name}</span>
                        <span className="shrink-0 text-caption-1-regular tabular-nums text-text-tertiary">{fmtDate(m.createdAt)}</span>
                      </span>
                      <span className={cx("truncate text-body-2-medium", m.status === "NEW" ? "text-text-primary" : "text-text-secondary")}>{m.subject}</span>
                      <span className="truncate text-caption-1-regular text-text-tertiary">{t(`fa.topic.${topicOf(m)}`)} · {m.message}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
        </Panel>

        {open ? (
          <MessageView key={open.id} m={open} busy={busy} onStatus={setStatus} onReplied={apply} />
        ) : (
          <Panel><EmptyState>Alege un mesaj din listă.</EmptyState></Panel>
        )}
      </div>
    </div>
  );
}

function MessageView({ m, busy, onStatus, onReplied }) {
  const { t } = useAdminT();
  return (
    <Panel
      title={m.subject}
      description={<span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-text-secondary">{m.name}</span>
        {m.user && <RoleBadge role={m.user.role} />}
        <a href={`mailto:${m.email}`} className="underline">{m.email}</a>
        <span>· {fmtDate(m.createdAt)}</span>
      </span>}
      actions={<StatusBadge tone={STATUS_TONE[m.status] || "warning"}>{t(`fa.status.${STATUS_TONE[m.status] ? m.status : "NEW"}`)}</StatusBadge>}
    >
      <div className="flex flex-col gap-5">
        <div>
          <span className="mb-2 inline-flex rounded-md bg-accent-50 px-1.5 py-0.5 text-caption-1-semibold text-accent-700 dark:bg-accent-950/60 dark:text-accent-300">{t(`fa.topic.${topicOf(m)}`)}</span>
          <p className="whitespace-pre-wrap text-body-regular leading-relaxed text-text-primary">{m.message}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {m.status === "NEW" && <Button variant="secondary" size="small" leadingIcon={RiMailOpenLine} onClick={() => onStatus(m, "READ")} disabled={busy}>{t("fa.markRead")}</Button>}
          {m.status !== "RESOLVED" && <Button variant="primary" size="small" leadingIcon={RiCheckLine} onClick={() => onStatus(m, "RESOLVED")} disabled={busy}>{t("fa.markResolved")}</Button>}
          {m.status === "RESOLVED" && <Button variant="secondary" size="small" leadingIcon={RiArrowGoBackLine} onClick={() => onStatus(m, "NEW")} disabled={busy}>{t("fa.reopen")}</Button>}
        </div>

        <ReplyThread message={m} onReplied={onReplied} />
      </div>
    </Panel>
  );
}

function ReplyThread({ message, onReplied }) {
  const { t } = useAdminT();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [resolve, setResolve] = useState(true);
  const [busy, setBusy] = useState(false);
  const replies = message.replies || [];

  const send = async () => {
    const text = body.trim();
    if (text.length < 2) return;
    setBusy(true);
    try {
      const res = await api.replyContactMessage(message.id, text, resolve);
      setBody(""); setOpen(false);
      if (res.emailDelivered) toast(t("fa.replySent", { email: message.email }), { status: "success" });
      else toast(t("fa.replyNotDelivered"), { status: "error", description: res.emailError, duration: 10000 });
      onReplied(res.message);
    } catch (e) { toast("Răspunsul nu a fost trimis", { status: "error", description: e.message }); }
    finally { setBusy(false); }
  };

  return (
    <section className="flex flex-col gap-3 border-t border-border-table pt-4">
      {replies.length > 0 && (
        <>
          <SubHeading>{t("fa.replies", { n: replies.length })}</SubHeading>
          <ol className="flex flex-col gap-3">
            {replies.map((r) => (
              <li key={r.id} className="rounded-xl bg-background-secondary-default px-3 py-2.5">
                <div className="mb-1 flex flex-wrap items-center gap-2 text-caption-1-regular text-text-tertiary">
                  <span className="font-semibold text-text-secondary">{r.admin ? `${r.admin.firstName} ${r.admin.lastName}` : "Admin"}</span>
                  <span className="tabular-nums">{fmtDate(r.createdAt)}</span>
                  <StatusBadge tone={r.emailDelivered ? "ok" : "warning"}>{r.emailDelivered ? t("fa.emailDelivered") : t("fa.emailNotDelivered")}</StatusBadge>
                </div>
                <p className="whitespace-pre-wrap text-body-2-regular text-text-primary">{r.body}</p>
                {!r.emailDelivered && r.emailError && (
                  <p className="mt-1 inline-flex items-start gap-1 text-caption-1-regular text-status-yellow-text"><RiAlertLine className="mt-px size-3.5 shrink-0" aria-hidden />{r.emailError}</p>
                )}
              </li>
            ))}
          </ol>
        </>
      )}

      {!open ? (
        <Button variant="secondary" size="small" leadingIcon={RiReplyLine} onClick={() => setOpen(true)} className="self-start">{t("fa.reply")}</Button>
      ) : (
        <div className="flex flex-col gap-3">
          <Textarea
            aria-label={t("fa.reply")}
            placeholder={t("fa.replyPlaceholder", { email: message.email })}
            value={body} onChange={setBody} maxLength={5000} rows={5} autoResize maxRows={14} autoFocus
          />
          <div className="flex flex-wrap items-center gap-3">
            <Checkbox isSelected={resolve} onChange={setResolve}>{t("fa.resolveOnReply")}</Checkbox>
            <div className="ms-auto flex gap-2">
              <Button variant="secondary" size="small" onClick={() => setOpen(false)} disabled={busy}>{t("fa.cancel")}</Button>
              <Button variant="primary" size="small" leadingIcon={RiSendPlaneLine} onClick={send} disabled={busy || body.trim().length < 2}>
                {busy ? t("fa.sending") : t("fa.send")}
              </Button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
