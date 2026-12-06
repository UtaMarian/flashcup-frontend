import React from "react";
import { RiArrowRightSLine, RiRefreshLine, RiServerLine, RiCpuLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { cx } from "@/utils/cx";
import { eventMeta } from "../../../ui.jsx";
import { Panel, StatusBadge, statusIcon } from "../../ui.jsx";
import { adminHref } from "../../route.js";

/* "Necesită atenție" + "Starea sistemului" — the right-hand column of the dashboard. */

const HOUR = 3600 * 1000;
const TONE_RANK = { critical: 0, warning: 1, info: 2, ok: 3 };
const TONE_ICON_CLS = {
  critical: "text-status-rose-text", warning: "text-status-yellow-text", info: "text-status-blue-text", ok: "text-status-lime-text",
};

const fmtLeft = (ms) => {
  const h = Math.floor(ms / HOUR), m = Math.max(1, Math.round((ms % HOUR) / 60000));
  return h ? `${h}h ${m}m` : `${m}m`;
};

/** Everything the admin should look at now, most urgent first. */
export function buildAttention({ system, contact, events, readiness, live }) {
  const out = [];
  if (system) {
    const b = system.backend, w = system.worker;
    if (!b?.ok) out.push({ tone: "critical", title: "Backend-ul nu răspunde", text: b?.error });
    else if (b.db && !b.db.ok) out.push({ tone: "critical", title: "Baza de date are erori", text: b.db.error });
    if (w?.configured && !w.ok) out.push({ tone: "critical", title: "Workerul nu răspunde", text: w.error || "Joburile de fundal (meciuri, premii) nu rulează." });
    if (w && !w.configured) out.push({ tone: "warning", title: "Workerul nu e configurat", text: "Setează WORKER_URL în backend." });
  }
  const unread = contact?.counts?.unread || 0;
  if (unread > 0) out.push({ tone: "warning", title: `${unread} ${unread === 1 ? "formular necitit" : "formulare necitite"}`, text: "Mesaje de la jucători care așteaptă răspuns.", to: "forms" });

  if (events) {
    const now = Date.now();
    const active = events.filter((e) => e.status === "ACTIVE");
    active
      .filter((e) => new Date(e.endsAt).getTime() - now < 24 * HOUR)
      .forEach((e) => out.push({
        tone: "info", title: `${eventMeta(e.type).label} se încheie în ${fmtLeft(new Date(e.endsAt).getTime() - now)}`,
        text: "Prelungește-l din Evenimente dacă e nevoie.", to: "events",
      }));
    if (!active.length && !events.some((e) => e.status === "SCHEDULED")) {
      out.push({ tone: "info", title: "Niciun eveniment activ sau programat", text: "Jucătorii nu au niciun bonus în desfășurare.", to: "events" });
    }
  }
  if (readiness?.offSeason) {
    out.push({ tone: "warning", title: `Intersezon · Sezonul ${readiness.season.number} încheiat`, text: `Ajustează piramida și pornește Sezonul ${readiness.season.number + 1}.`, to: "pyramid" });
  } else if (readiness?.season) {
    const total = readiness.leagues.length;
    const ready = readiness.leagues.filter((l) => l.ready).length;
    if (readiness.ready) out.push({ tone: "warning", title: `Sezonul ${readiness.season.number} poate fi încheiat`, text: "Toate campionatele s-au terminat.", to: "leagues" });
    else if (total) out.push({ tone: "info", title: `Sezonul ${readiness.season.number} în desfășurare`, text: `${ready} din ${total} campionate gata de încheiere.`, to: "leagues" });
  }
  if (live?.liveNow > 0) out.push({ tone: "info", title: `${live.liveNow} ${live.liveNow === 1 ? "meci live" : "meciuri live"} acum`, to: "fixtures" });

  out.sort((a, b) => TONE_RANK[a.tone] - TONE_RANK[b.tone]);
  if (!out.some((i) => i.tone === "critical" || i.tone === "warning")) {
    out.unshift({ tone: "ok", title: "Nimic urgent", text: "Sistemul funcționează și nu sunt cereri în așteptare." });
  }
  return out;
}

export function AttentionPanel({ items, loading, onNavigate }) {
  return (
    <Panel title="Necesită atenție" bodyClassName="px-2 pb-2">
      {loading && !items.length ? (
        <p className="px-3 py-4 text-body-2-regular text-text-tertiary">Se verifică…</p>
      ) : (
        <ul className="flex flex-col">
          {items.map((it, i) => {
            const Icon = statusIcon(it.tone);
            const body = (
              <>
                <Icon className={cx("mt-0.5 size-5 shrink-0", TONE_ICON_CLS[it.tone])} aria-hidden />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-body-2-medium text-text-primary">{it.title}</span>
                  {it.text && <span className="truncate text-caption-1-regular text-text-tertiary" title={it.text}>{it.text}</span>}
                </span>
                {it.to && <RiArrowRightSLine className="mt-0.5 size-5 shrink-0 text-foreground-icon-tertiary" aria-hidden />}
              </>
            );
            return (
              <li key={i}>
                {it.to ? (
                  <a
                    href={adminHref(it.to)}
                    onClick={(e) => { e.preventDefault(); onNavigate(it.to); }}
                    className="flex items-start gap-3 rounded-xl px-3 py-2.5 outline-none hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                  >
                    {body}
                  </a>
                ) : (
                  <div className="flex items-start gap-3 px-3 py-2.5">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

const fmtUptime = (s) => {
  if (s == null) return "—";
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d}z ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
};

function ServiceRow({ icon: Icon, name, tone, state, lines }) {
  return (
    <div className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-background-secondary-default">
        <Icon className="size-[18px] text-foreground-icon-secondary" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-body-2-semibold text-text-primary">{name}</span>
          <StatusBadge tone={tone}>{state}</StatusBadge>
        </div>
        {lines.filter(Boolean).map((l, i) => (
          <div key={i} className={cx("truncate text-caption-1-regular", l.error ? "text-text-error-primary" : "text-text-tertiary")} title={l.text}>{l.text}</div>
        ))}
      </div>
    </div>
  );
}

/** Backend + worker health, refreshed every minute by the dashboard. */
export function SystemPanel({ status, checking, onCheck }) {
  const b = status?.backend, w = status?.worker;
  const backend = !status ? ["unknown", "Se verifică…"] : b.ok ? ["ok", "Online"] : ["critical", "Offline"];
  const worker = !status ? ["unknown", "Se verifică…"] : !w.configured ? ["unknown", "Neconfigurat"] : w.ok ? ["ok", "Online"] : ["critical", "Offline"];
  return (
    <Panel
      title="Starea sistemului"
      description={status?.checkedAt ? `Verificat la ${new Date(status.checkedAt).toLocaleTimeString("ro-RO")} · la fiecare minut` : undefined}
      actions={<Button variant="secondary" size="xs" leadingIcon={RiRefreshLine} onClick={onCheck} disabled={checking}>Verifică</Button>}
    >
      <div className="flex flex-col divide-y divide-border-table">
        <ServiceRow icon={RiServerLine} name="Backend (API)" tone={backend[0]} state={backend[1]} lines={b ? [
          b.error ? { text: b.error, error: true } : { text: `Pornit de ${fmtUptime(b.uptimeSec)} · ${b.env} · Node ${b.node}` },
          b.db && { text: b.db.ok ? `Baza de date OK · ${b.db.ms} ms` : `Baza de date: ${b.db.error}`, error: !b.db.ok },
        ] : []} />
        <ServiceRow icon={RiCpuLine} name="Worker (joburi de fundal)" tone={worker[0]} state={worker[1]} lines={w ? (
          !w.configured ? [{ text: "Setează WORKER_URL în .env-ul backend-ului." }]
            : [
              { text: `${w.host}${w.status ? ` · HTTP ${w.status}` : ""} · ${w.ms} ms` },
              w.error ? { text: w.error, error: true } : w.uptimeSec != null ? { text: `Pornit de ${fmtUptime(w.uptimeSec)}` } : null,
            ]) : []} />
      </div>
    </Panel>
  );
}
