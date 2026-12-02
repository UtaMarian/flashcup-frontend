import React, { useCallback, useEffect, useState } from "react";
import { RiAddLine, RiEditLine, RiDeleteBinLine, RiCloseLine, RiSparklingLine, RiToolsLine, RiBugLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Textarea } from "@/components/base/textarea/textarea";
import { Select, SelectItem } from "@/components/base/select/select";
import { SwitchCard } from "@/components/base/switch/switch-card";
import { Drawer, DrawerHeader, DrawerBody, DrawerFooter } from "@/components/base/drawer/drawer";
import { AlertDialog } from "@/components/base/modal/modal";
import { toast } from "@/components/base/toast/toast";
import { api } from "../../lib/api";
import { useAdminT } from "../i18n.js";
import { Panel, EmptyState, ErrorBanner, SubHeading, StatusBadge } from "../ui.jsx";

/* ---------------------------------------------------------
   ADMIN · CHANGELOG — editor for the player-facing update log.
   Each entry has one version/date and a translation per language;
   the drawer edits one language at a time.
--------------------------------------------------------- */

const ITEM_TYPES = ["new", "improved", "fixed"];
const TYPE_ICON = { new: RiSparklingLine, improved: RiToolsLine, fixed: RiBugLine };
const blankItems = () => [{ type: "new", text: "" }];
const itemsOf = (tr) => (tr?.items?.length ? tr.items : blankItems()).map((it) => ({ type: it.type, text: it.text }));

export default function ChangelogPage() {
  const { t, lang } = useAdminT();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null); // null | "new" | entry
  const [toDelete, setToDelete] = useState(null);

  const load = useCallback(() => {
    api.listChangelogAdmin().then(setData).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const trFor = (translations) => translations[lang] || translations.en || translations.ro || Object.values(translations)[0] || {};
  const entries = data?.entries || [];

  const remove = async () => {
    try { await api.deleteChangelogEntry(toDelete.id); toast(t("cadm.deleted"), { status: "success" }); load(); }
    catch (e) { toast("Ștergerea a eșuat", { status: "error", description: e.message }); throw e; }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-body-2-regular text-text-tertiary">{t("cadm.hint")}</p>
        <Button variant="primary" size="small" leadingIcon={RiAddLine} onClick={() => setEditing("new")}>{t("cadm.new")}</Button>
      </div>

      <ErrorBanner>{error}</ErrorBanner>

      {!data ? <p className="text-body-2-regular text-text-tertiary">Se încarcă…</p>
        : entries.length === 0 ? <Panel><EmptyState>{t("cadm.empty")}</EmptyState></Panel> : (
          <div className="flex flex-col gap-3">
            {entries.map((entry) => {
              const tr = trFor(entry.translations);
              const present = Object.keys(entry.translations).filter((k) => entry.translations[k]?.title);
              return (
                <Panel
                  key={entry.id}
                  title={<span className="flex flex-wrap items-center gap-2">v{entry.version}<span className="text-body-2-regular text-text-tertiary">{entry.releaseDate}</span></span>}
                  description={`${t("cadm.langsPresent")}: ${present.map((p) => p.toUpperCase()).join(" · ") || "—"}`}
                  actions={
                    <>
                      {!entry.published && <StatusBadge tone="unknown">{t("cadm.draft")}</StatusBadge>}
                      <Button variant="secondary" size="xs" leadingIcon={RiEditLine} onClick={() => setEditing(entry)}>{t("cadm.edit")}</Button>
                      <Button variant="ghost" size="xs" iconOnly leadingIcon={RiDeleteBinLine} aria-label={t("cadm.delete")} onClick={() => setToDelete(entry)} />
                    </>
                  }
                >
                  <div className="text-body-2-semibold text-text-primary">{tr.title || <span className="text-text-tertiary">—</span>}</div>
                  {tr.intro && <p className="mt-1 text-body-2-regular text-text-secondary">{tr.intro}</p>}
                  {tr.items?.length > 0 && (
                    <ul className="mt-2 flex flex-col gap-1">
                      {tr.items.map((it, i) => {
                        const Icon = TYPE_ICON[it.type] || RiSparklingLine;
                        return (
                          <li key={i} className="flex items-start gap-2 text-body-2-regular text-text-secondary">
                            <Icon className="mt-0.5 size-3.5 shrink-0 text-foreground-icon-tertiary" aria-hidden />{it.text}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </Panel>
              );
            })}
          </div>
        )}

      <Drawer isOpen={!!editing} onOpenChange={(o) => { if (!o) setEditing(null); }} placement="end" size="lg" aria-label={t("cadm.edit")}>
        {editing && (
          <EntryForm
            entry={editing === "new" ? null : editing}
            langs={data?.langs || ["ro", "en"]}
            onSaved={() => { setEditing(null); load(); }}
            onCancel={() => setEditing(null)}
          />
        )}
      </Drawer>

      <AlertDialog
        isOpen={!!toDelete}
        onOpenChange={(o) => { if (!o) setToDelete(null); }}
        title={t("cadm.delete")}
        description={toDelete ? t("cadm.deleteConfirm", { version: toDelete.version }) : ""}
        confirmLabel={t("cadm.delete")}
        cancelLabel={t("common.cancel")}
        onConfirm={remove}
      />
    </div>
  );
}

function EntryForm({ entry, langs, onSaved, onCancel }) {
  const { t, lang } = useAdminT();
  const startLang = entry
    ? (entry.translations[lang] ? lang : entry.translations.en ? "en" : entry.translations.ro ? "ro" : Object.keys(entry.translations)[0] || lang)
    : lang;
  const [f, setF] = useState(() => {
    const tr = entry?.translations[startLang] || {};
    return {
      version: entry?.version || "", releaseDate: entry?.releaseDate || "", published: entry ? entry.published : true,
      formLang: startLang, title: tr.title || "", intro: tr.intro || "", items: itemsOf(tr),
    };
  });
  const [busy, setBusy] = useState(false);
  const set = (patch) => setF((x) => ({ ...x, ...patch }));

  // Switching language loads that translation (an existing entry) or keeps the text (a new one).
  const pickLang = (code) => {
    if (entry) {
      const tr = entry.translations[code] || {};
      set({ formLang: code, title: tr.title || "", intro: tr.intro || "", items: itemsOf(tr) });
    } else set({ formLang: code });
  };
  const setItem = (i, patch) => set({ items: f.items.map((it, idx) => (idx === i ? { ...it, ...patch } : it)) });

  const save = async () => {
    const need = !f.version.trim() ? "cadm.needVersion" : !f.releaseDate.trim() ? "cadm.needDate" : !f.title.trim() ? "cadm.needTitle" : null;
    if (need) { toast(t(need), { status: "error" }); return; }
    const payload = {
      version: f.version.trim(), releaseDate: f.releaseDate.trim(), published: f.published, lang: f.formLang,
      title: f.title.trim(), intro: f.intro.trim() || null,
      items: f.items.map((it) => ({ type: it.type, text: it.text.trim() })).filter((it) => it.text),
    };
    setBusy(true);
    try {
      if (entry) { await api.updateChangelogEntry(entry.id, payload); toast(t("cadm.updated"), { status: "success" }); }
      else { await api.createChangelogEntry(payload); toast(t("cadm.created"), { status: "success" }); }
      onSaved();
    } catch (e) { toast("Salvarea a eșuat", { status: "error", description: e.message }); }
    finally { setBusy(false); }
  };

  const L = f.formLang.toUpperCase();
  return (
    <>
      <DrawerHeader title={entry ? `${t("cadm.edit")} · v${entry.version}` : t("cadm.new")} />
      <DrawerBody>
        <div className="flex flex-col gap-6">
          <section className="grid gap-3 sm:grid-cols-3">
            <Input label={t("cadm.version")} placeholder="1.4.0" value={f.version} onChange={(v) => set({ version: v })} />
            <Input label={t("cadm.date")} placeholder={t("cadm.datePlaceholder")} value={f.releaseDate} onChange={(v) => set({ releaseDate: v })} />
            <Select label={t("cadm.language")} selectedKey={f.formLang} onSelectionChange={(k) => pickLang(String(k))}>
              {langs.map((code) => <SelectItem key={code} id={code}>{code.toUpperCase()}</SelectItem>)}
            </Select>
          </section>

          <section className="flex flex-col gap-3">
            <SubHeading>Conținut · {L}</SubHeading>
            <Input label={t("cadm.entryTitle")} value={f.title} onChange={(v) => set({ title: v })} />
            <Textarea label={t("cadm.intro")} value={f.intro} onChange={(v) => set({ intro: v })} rows={2} autoResize maxRows={6} />
          </section>

          <section className="flex flex-col gap-2">
            <SubHeading>{t("cadm.items")} · {L}</SubHeading>
            {f.items.map((it, i) => (
              <div key={i} className="flex items-center gap-2">
                <Select aria-label="Tip" size="sm" selectedKey={it.type} onSelectionChange={(k) => setItem(i, { type: String(k) })} className="w-36 shrink-0">
                  {ITEM_TYPES.map((tp) => <SelectItem key={tp} id={tp}>{t(`changelog.tag.${tp}`)}</SelectItem>)}
                </Select>
                <Input aria-label={t("cadm.itemText")} placeholder={t("cadm.itemText")} value={it.text} onChange={(v) => setItem(i, { text: v })} size="small" className="flex-1" />
                <Button variant="ghost" size="small" iconOnly leadingIcon={RiCloseLine} aria-label={t("cadm.removeItem")}
                  onClick={() => set({ items: f.items.filter((_, idx) => idx !== i) })} />
              </div>
            ))}
            <Button variant="ghost" size="small" leadingIcon={RiAddLine} onClick={() => set({ items: [...f.items, { type: "new", text: "" }] })} className="self-start">
              {t("cadm.addItem")}
            </Button>
          </section>

          <SwitchCard title={t("cadm.published")} description="Oprit = ciornă, jucătorii nu o văd." isSelected={f.published} onChange={(v) => set({ published: v })} />
        </div>
      </DrawerBody>
      <DrawerFooter>
        <Button variant="secondary" onClick={onCancel} disabled={busy}>{t("common.cancel")}</Button>
        <Button variant="primary" onClick={save} disabled={busy}>{busy ? t("common.saving") : t("common.save")}</Button>
      </DrawerFooter>
    </>
  );
}
