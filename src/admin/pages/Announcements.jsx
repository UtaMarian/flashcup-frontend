import React, { useCallback, useEffect, useState } from "react";
import { RiMegaphoneLine, RiSendPlaneLine, RiDeleteBinLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Textarea } from "@/components/base/textarea/textarea";
import { Switch } from "@/components/base/switch/switch";
import { AlertDialog } from "@/components/base/modal/modal";
import { toast } from "@/components/base/toast/toast";
import { api } from "../../lib/api";
import { fmtDate } from "../../ui.jsx";
import { useAdminT } from "../i18n.js";
import { Panel, EmptyState, ErrorBanner, SubHeading } from "../ui.jsx";

/* ---------------------------------------------------------
   ADMIN · ANUNȚURI — game-wide posts shown at the top of every
   player's dashboard. Compose with a live preview; toggle or delete.
--------------------------------------------------------- */

/** How the post looks to players (amber card, as on the dashboard). */
function Preview({ title, text }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-[#F2D9AE] bg-[#FFF8E8] p-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#FCEED2] text-[#D98F1F]"><RiMegaphoneLine className="size-4" aria-hidden /></span>
      <div className="min-w-0">
        {title && <div className="text-body-2-semibold text-text-primary">{title}</div>}
        <p className="whitespace-pre-wrap text-body-2-regular text-text-secondary">{text || "Textul anunțului apare aici."}</p>
      </div>
    </div>
  );
}

export default function AnnouncementsPage() {
  const { t } = useAdminT();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    api.listAnnouncementsAdmin()
      .then(({ announcements }) => setRows(announcements || []))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  const publish = async () => {
    setBusy(true);
    try {
      await api.createAnnouncement({ title: title.trim() || undefined, text: text.trim() });
      toast(t("annadm.created"), { status: "success" });
      setTitle(""); setText("");
      load();
    } catch (e) { toast("Publicarea a eșuat", { status: "error", description: e.message }); }
    finally { setBusy(false); }
  };

  const toggle = async (row, active) => {
    setRows((rs) => rs.map((r) => (r.id === row.id ? { ...r, active } : r))); // optimistic
    try {
      await api.updateAnnouncement(row.id, { active });
      toast(active ? "Anunțul e vizibil" : "Anunțul a fost ascuns", { status: "success" });
    } catch (e) {
      setRows((rs) => rs.map((r) => (r.id === row.id ? { ...r, active: !active } : r)));
      toast("Schimbarea a eșuat", { status: "error", description: e.message });
    }
  };

  const remove = async () => {
    try { await api.deleteAnnouncement(toDelete.id); toast(t("annadm.deleted"), { status: "success" }); load(); }
    catch (e) { toast("Ștergerea a eșuat", { status: "error", description: e.message }); throw e; }
  };

  return (
    <div className="flex flex-col gap-5">
      <ErrorBanner>{error}</ErrorBanner>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <Panel title={t("annadm.newTitle")} description="Apare în fluxul fiecărui jucător, indiferent de echipă.">
          <div className="flex flex-col gap-4">
            <Input label="Titlu (opțional)" placeholder={t("annadm.titlePlaceholder")} value={title} onChange={setTitle} />
            <Textarea label="Text" placeholder={t("annadm.textPlaceholder")} value={text} onChange={setText} rows={4} autoResize maxRows={12} />
            <div className="flex flex-col gap-2">
              <SubHeading>Previzualizare</SubHeading>
              <Preview title={title.trim()} text={text.trim()} />
            </div>
            <Button variant="primary" leadingIcon={RiSendPlaneLine} onClick={publish} disabled={busy || text.trim().length < 3} className="self-start">
              {t("annadm.publish")}
            </Button>
          </div>
        </Panel>

        <Panel title={t("annadm.listTitle")} description={rows.length ? `${rows.filter((r) => r.active).length} vizibile din ${rows.length}` : undefined} bodyClassName="p-0 pb-1">
          {loading ? <p className="px-5 pb-4 text-body-2-regular text-text-tertiary">Se încarcă…</p>
            : rows.length === 0 ? <div className="px-5 pb-4"><EmptyState>{t("annadm.empty")}</EmptyState></div> : (
              <ul className="divide-y divide-border-table">
                {rows.map((r) => (
                  <li key={r.id} className="flex items-start gap-3 px-5 py-4">
                    <div className="min-w-0 flex-1">
                      {r.title && <div className="text-body-2-semibold text-text-primary">{r.title}</div>}
                      <p className={`whitespace-pre-wrap text-body-2-regular ${r.active ? "text-text-secondary" : "text-text-tertiary"}`}>{r.text}</p>
                      <div className="mt-1 text-caption-1-regular text-text-tertiary">
                        {fmtDate(r.createdAt)}{r.author ? ` · ${r.author.firstName} ${r.author.lastName}` : ""}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Switch size="sm" isSelected={r.active} onChange={(v) => toggle(r, v)} aria-label={r.active ? t("annadm.active") : t("annadm.hidden")}>
                        <span className="text-caption-1-medium text-text-secondary">{r.active ? t("annadm.active") : t("annadm.hidden")}</span>
                      </Switch>
                      <Button variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} aria-label={t("annadm.delete")} onClick={() => setToDelete(r)} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
        </Panel>
      </div>

      <AlertDialog
        isOpen={!!toDelete}
        onOpenChange={(o) => { if (!o) setToDelete(null); }}
        title={t("annadm.confirmDeleteTitle")}
        description={t("annadm.confirmDeleteMsg")}
        confirmLabel={t("annadm.delete")}
        cancelLabel="Renunță"
        onConfirm={remove}
      />
    </div>
  );
}
