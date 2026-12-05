import React, { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { api } from "../../lib/api";
import PushSettingsCard from "../../PushSettings.jsx";
import { C, font, Card, SectionTitle, PrimaryButton, GhostButton, ErrorNote, SuccessNote, COUNTRIES, flagEmoji, Loader } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import { MyCardEditor } from "../../app/lazyPages.js";
import { TeamPicker } from "../team/TeamPicker.jsx";

/* ---------------------------------------------------------
   PROFILE
--------------------------------------------------------- */
export function Profile({ user, team, teamLoading, onUpdate, onLogout, onOpenProfile }) {
  const { t } = useI18n();
  const [names, setNames] = useState({ firstName: user.firstName, lastName: user.lastName, nationality: user.nationality || "" });
  const [pwd, setPwd] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [confirmResign, setConfirmResign] = useState(false);
  const [msg, setMsg] = useState({ type: "", text: "" });

  const saveNames = async () => {
    setMsg({});
    try {
      await api.updateProfile({ ...names, nationality: names.nationality || null });
      onUpdate();
      setMsg({ type: "ok", text: t("common.saved") });
    } catch (e) { setMsg({ type: "err", text: e.message }); }
  };

  const savePassword = async () => {
    setMsg({});
    if (pwd.newPassword !== pwd.confirm) { setMsg({ type: "err", text: t("prof.pwdMismatch") }); return; }
    try {
      await api.changePassword({ currentPassword: pwd.currentPassword, newPassword: pwd.newPassword });
      setPwd({ currentPassword: "", newPassword: "", confirm: "" });
      setMsg({ type: "ok", text: t("prof.pwdUpdated") });
    } catch (e) { setMsg({ type: "err", text: e.message }); }
  };

  const doResign = async () => {
    setMsg({});
    try {
      await api.resign();
      setConfirmResign(false);
      onUpdate();
      setMsg({ type: "ok", text: t("prof.resigned") });
    } catch (e) { setMsg({ type: "err", text: e.message }); }
  };

  return (
    <div className="flex flex-col gap-6 max-w-2xl">
      <SectionTitle eyebrow={t("prof.eyebrow")} title={t("prof.title")}
        right={<GhostButton onClick={onOpenProfile}>{t("prof.viewPublic")}</GhostButton>} />

      {msg.text && (msg.type === "ok" ? <SuccessNote>{msg.text}</SuccessNote> : <ErrorNote>{msg.text}</ErrorNote>)}

      <React.Suspense fallback={<Loader />}>
        <MyCardEditor />
      </React.Suspense>

      <Card>
        <h3 className="font-bold uppercase mb-4 text-sm" style={{ color: C.ink, ...font }}>{t("prof.personalData")}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>{t("auth.firstName")}</label>
            <input value={names.firstName} onChange={e => setNames(n => ({ ...n, firstName: e.target.value }))} className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, ...font }} />
          </div>
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>{t("auth.lastName")}</label>
            <input value={names.lastName} onChange={e => setNames(n => ({ ...n, lastName: e.target.value }))} className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, ...font }} />
          </div>
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>{t("auth.nationality")}</label>
            <select value={names.nationality} onChange={e => setNames(n => ({ ...n, nationality: e.target.value }))} className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, ...font }}>
              <option value="">—</option>
              {COUNTRIES.map(([code, name]) => <option key={code} value={code}>{flagEmoji(code)} {name}</option>)}
            </select>
          </div>
        </div>
        <div className="mt-3 text-xs" style={{ color: C.slate, ...font }}>{t("prof.emailLine", { email: user.email })}</div>
        <div className="mt-5"><PrimaryButton onClick={saveNames}>{t("prof.saveChanges")}</PrimaryButton></div>
      </Card>

      <Card>
        <h3 className="font-bold uppercase mb-4 text-sm" style={{ color: C.ink, ...font }}>{t("prof.changePassword")}</h3>
        <div className="grid grid-cols-1 gap-4">
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>{t("prof.currentPassword")}</label>
            <input type="password" value={pwd.currentPassword} onChange={e => setPwd(p => ({ ...p, currentPassword: e.target.value }))} className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, ...font }} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>{t("prof.newPassword")}</label>
              <input type="password" value={pwd.newPassword} onChange={e => setPwd(p => ({ ...p, newPassword: e.target.value }))} className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, ...font }} />
            </div>
            <div>
              <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>{t("prof.confirmPassword")}</label>
              <input type="password" value={pwd.confirm} onChange={e => setPwd(p => ({ ...p, confirm: e.target.value }))} className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, ...font }} />
            </div>
          </div>
        </div>
        <div className="mt-5"><PrimaryButton onClick={savePassword} disabled={!pwd.currentPassword || pwd.newPassword.length < 8}>{t("prof.updatePassword")}</PrimaryButton></div>
      </Card>

      <PushSettingsCard />

      {team ? (
        <Card style={{ borderColor: "#F0D3CF" }}>
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle size={16} color={C.red} />
            <h3 className="font-bold uppercase text-sm" style={{ color: C.red, ...font }}>{t("prof.dangerZone")}</h3>
          </div>
          <p className="text-sm mb-4" style={{ color: C.slate, ...font }}>
            {t("prof.resignBody", { team: team.name })}
          </p>
          {!confirmResign ? (
            <GhostButton tone="danger" onClick={() => setConfirmResign(true)}>{t("prof.resignBtn")}</GhostButton>
          ) : (
            <div className="flex items-center gap-3 p-3 rounded-lg" style={{ background: "#FBEDEB" }}>
              <span className="text-sm flex-1" style={{ color: C.red, ...font }}>{t("prof.resignConfirm")}</span>
              <button onClick={doResign} className="px-4 py-2 rounded-lg text-xs font-bold uppercase" style={{ background: C.red, color: "#fff", ...font }}>{t("common.confirm")}</button>
              <button onClick={() => setConfirmResign(false)} className="px-4 py-2 rounded-lg text-xs font-bold uppercase" style={{ border: `1px solid ${C.line}`, color: C.ink, ...font }}>{t("common.cancel")}</button>
            </div>
          )}
        </Card>
      ) : teamLoading ? (
        <Loader />
      ) : (
        <TeamPicker onSigned={onUpdate} />
      )}
    </div>
  );
}
