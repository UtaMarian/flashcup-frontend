import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { C, font, Card, PrimaryButton, GhostButton, ErrorNote, SuccessNote } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import { api } from "../../lib/api";
import { pushState, enablePush, disablePush, needsHomeScreenInstall } from "../../lib/push";

/** Profile card: turn match / manager / transfer notifications on or off for this browser. */
export default function PushSettingsCard() {
  const { t } = useI18n();
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    let alive = true;
    pushState().then((s) => alive && setState(s)).catch(() => alive && setState("unsupported"));
    return () => { alive = false; };
  }, []);

  if (!state) return null;

  const run = async (fn, okText) => {
    setBusy(true);
    setMsg(null);
    try {
      const next = await fn();
      setState(next);
      if (next === "denied") setMsg({ type: "err", text: t("push.denied") });
      else if (okText && next === "enabled") setMsg({ type: "ok", text: okText });
    } catch (e) {
      setMsg({ type: "err", text: e.message || t("push.failed") });
    } finally {
      setBusy(false);
    }
  };

  const enabled = state === "enabled";
  const hint =
    state === "unsupported" ? (needsHomeScreenInstall() ? t("push.iosHint") : t("push.unsupported"))
    : state === "unavailable" ? t("push.unavailable")
    : state === "denied" ? t("push.denied")
    : null;

  return (
    <Card>
      <div className="flex items-center gap-2 mb-2">
        {enabled ? <Bell size={16} color={C.ink} /> : <BellOff size={16} color={C.slate} />}
        <h3 className="font-bold uppercase text-sm" style={{ color: C.ink, ...font }}>{t("push.title")}</h3>
      </div>
      <p className="text-sm mb-4" style={{ color: C.slate, ...font }}>{t("push.body")}</p>
      {hint ? (
        <p className="text-sm" style={{ color: C.slate, ...font }}>{hint}</p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {enabled ? (
            <>
              <GhostButton onClick={() => run(disablePush)} disabled={busy}>{t("push.disable")}</GhostButton>
              <GhostButton onClick={() => run(async () => { await api.testPush(); return "enabled"; }, t("push.testSent"))} disabled={busy}>{t("push.test")}</GhostButton>
            </>
          ) : (
            <PrimaryButton onClick={() => run(enablePush, t("push.enabled"))} disabled={busy}>{t("push.enable")}</PrimaryButton>
          )}
        </div>
      )}
      {msg && <div className="mt-3">{msg.type === "ok" ? <SuccessNote>{msg.text}</SuccessNote> : <ErrorNote>{msg.text}</ErrorNote>}</div>}
    </Card>
  );
}
