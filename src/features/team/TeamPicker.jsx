import { useState, useEffect } from "react";
import { api } from "../../lib/api";
import { C, font, normalizeTeam, Badge, Card, PrimaryButton, ErrorNote } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";

/* ---------------------------------------------------------
   TEAM PICKER — free-agent "Semnează" flow (POST /api/players/me/join)
--------------------------------------------------------- */
export function TeamPicker({ onSigned }) {
  const { t } = useI18n();
  const [teams, setTeams] = useState([]);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.listTeams().then(({ teams }) => setTeams(teams)).catch(() => {});
  }, []);

  const sign = async () => {
    if (!selected) return;
    setBusy(true); setError("");
    try {
      await api.joinTeam(selected);
      onSigned();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <h3 className="font-bold uppercase mb-1 text-sm" style={{ color: C.ink, ...font }}>{t("tp.title")}</h3>
      <p className="text-sm mb-4" style={{ color: C.slate, ...font }}>{t("tp.body")}</p>
      {error && <div className="mb-3"><ErrorNote>{error}</ErrorNote></div>}
      <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-72 overflow-y-auto pr-1 mb-4">
        {teams.map(tm => {
          const full = (tm._count?.players ?? 0) >= 30;
          return (
            <button
              key={tm.id}
              disabled={full}
              onClick={() => setSelected(tm.id)}
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left transition-all disabled:opacity-40"
              style={{ background: selected === tm.id ? "#F3FAF6" : "#F7F8F6", border: `1.5px solid ${selected === tm.id ? C.turf : "transparent"}` }}
            >
              <Badge team={normalizeTeam(tm)} size={30} />
              <div className="min-w-0">
                <div className="text-xs font-bold truncate" style={{ color: C.ink, ...font }}>{tm.name}</div>
                <div className="text-[10px]" style={{ color: C.slate, ...font }}>{tm.league?.name || t("dash.noLeague")} · {tm._count?.players ?? 0}/30{full ? ` · ${t("tp.full")}` : ""}</div>
              </div>
            </button>
          );
        })}
        {teams.length === 0 && <span className="text-xs" style={{ color: C.slate, ...font }}>{t("tp.loadingTeams")}</span>}
      </div>
      <PrimaryButton onClick={sign} disabled={!selected || busy}>{busy ? t("tp.signing") : t("tp.sign")}</PrimaryButton>
    </Card>
  );
}
