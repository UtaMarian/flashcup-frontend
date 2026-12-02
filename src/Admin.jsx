import React, { useState, useEffect, useCallback } from "react";
import {
  Trophy, Building2, Shield, Pencil, Trash2, SlidersHorizontal, Archive, Medal, ChevronDown, Star,
  Sparkles, Clock, Plus, X, Wrench, Bug, Megaphone,
} from "lucide-react";
import { setVisibleInterval } from "./lib/poll";
import { api } from "./lib/api";
import {
  C, font, mono, Badge, Pill, Dropdown, Card, SectionTitle, PrimaryButton, GhostButton,
  ErrorNote, SuccessNote, ConfirmModal, PrizeInfoHover, STATUS_LABEL, normalizeTeam, LogoPicker,
  LeagueFlag, countryName, eventMeta, useCountdown, Loader, Jersey, fmtDate,
} from "./ui.jsx";
import { useI18n } from "./i18n.jsx";

const TAB_IDS = ["stats", "fixtures", "users", "leagues", "teams", "events", "calendar", "announcements", "changelog", "settings", "archive"];

const AdminCalendar = React.lazy(() => import("./AdminCalendar.jsx"));
const AdminStats = React.lazy(() => import("./AdminStats.jsx"));
const AdminFixtures = React.lazy(() => import("./AdminFixtures.jsx"));
const UsersAdmin = React.lazy(() => import("./UsersAdminPage.jsx"));

/* ---------------------------------------------------------
   ADMIN PANEL — tabbed: Ligi & Sezon / Echipe / Setări globale / Arhivă & Istoric
--------------------------------------------------------- */
export default function AdminPanel() {
  const { t } = useI18n();
  const [tab, setTab] = useState("stats");
  const [leagues, setLeagues] = useState([]);
  const [teams, setTeams] = useState([]);
  const [teamAssign, setTeamAssign] = useState({});
  const [msg, setMsg] = useState({});
  const [readiness, setReadiness] = useState(null);

  const load = useCallback(() => {
    api.listLeagues().then(({ leagues }) => setLeagues(leagues));
    api.listTeams().then(({ teams }) => {
      setTeams(teams);
      setTeamAssign(Object.fromEntries(teams.map(t => [t.id, t.leagueId || ""])));
    });
  }, []);
  useEffect(load, [load]);

  const refreshReadiness = useCallback(() => {
    api.getSeasonReadiness().then(setReadiness).catch(() => setReadiness(null));
  }, []);
  useEffect(refreshReadiness, [refreshReadiness, leagues]);

  return (
    <div className="flex flex-col gap-6">
      <SectionTitle
        eyebrow={t("adm.eyebrow")} title={t("adm.title")}
        right={
          <div className="flex flex-wrap rounded-lg overflow-hidden" style={{ border: `1px solid ${C.line}` }}>
            {TAB_IDS.map(id => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className="px-4 py-2 text-xs font-bold uppercase tracking-wide"
                style={{ background: tab === id ? C.ink : C.paper, color: tab === id ? C.chalk : C.ink, ...font }}
              >
                {t(`adm.tab.${id}`)}
              </button>
            ))}
          </div>
        }
      />

      {(tab === "leagues" || tab === "teams") && msg.text && (msg.type === "ok" ? <SuccessNote>{msg.text}</SuccessNote> : <ErrorNote>{msg.text}</ErrorNote>)}

      {tab === "leagues" && <LeaguesSeasonTab leagues={leagues} readiness={readiness} msg={msg} setMsg={setMsg} load={load} refreshReadiness={refreshReadiness} />}
      {tab === "teams" && <TeamsTab leagues={leagues} teams={teams} teamAssign={teamAssign} setTeamAssign={setTeamAssign} setMsg={setMsg} load={load} />}
      {tab === "events" && <EventsTab />}
      {(tab === "calendar" || tab === "stats" || tab === "fixtures" || tab === "users") && (
        <React.Suspense fallback={<Loader />}>
          {tab === "calendar" ? <AdminCalendar /> : tab === "fixtures" ? <AdminFixtures /> : tab === "users" ? <UsersAdmin /> : <AdminStats />}
        </React.Suspense>
      )}
      {tab === "announcements" && <AnnouncementsAdminTab />}
      {tab === "changelog" && <ChangelogAdminTab />}
      {tab === "settings" && <GlobalSettingsTab />}
      {tab === "archive" && <ArchiveTab />}
    </div>
  );
}

/* ---------------------------------------------------------
   LIGI & SEZON
--------------------------------------------------------- */
function LeaguesSeasonTab({ leagues, readiness, msg, setMsg, load, refreshReadiness }) {
  const [newLeague, setNewLeague] = useState({ name: "", flag: "" });
  const [selectedLeagueId, setSelectedLeagueId] = useState("");
  const [leagueSettings, setLeagueSettings] = useState(null);
  const [toDeleteLeague, setToDeleteLeague] = useState(null);
  const [toCloseSeason, setToCloseSeason] = useState(false);
  const [busy, setBusy] = useState(false);

  const selectedLeague = leagues.find(l => l.id === selectedLeagueId);
  useEffect(() => {
    if (selectedLeague) {
      setLeagueSettings({
        startDate: selectedLeague.startDate ? selectedLeague.startDate.slice(0, 10) : "",
        matchDayStartHour: selectedLeague.matchDayStartHour,
        matchDayEndHour: selectedLeague.matchDayEndHour,
        daysBetweenRounds: selectedLeague.daysBetweenRounds,
        doubleRoundRobin: selectedLeague.doubleRoundRobin,
        qualifyChampionsSlots: selectedLeague.qualifyChampionsSlots,
        qualifyInternationalSlots: selectedLeague.qualifyInternationalSlots,
        flag: selectedLeague.flag || "",
      });
    }
  }, [selectedLeagueId]);

  const confirmCloseSeason = async () => {
    setMsg({}); setBusy(true);
    try {
      const res = await api.closeGlobalSeason();
      setToCloseSeason(false);
      load();
      refreshReadiness();
      const cupParts = [];
      if (res.championsCup) cupParts.push(res.championsCup.name);
      if (res.internationalCup) cupParts.push(res.internationalCup.name);
      const cupNote = cupParts.length ? ` Generat: ${cupParts.join(", ")}.` : "";
      const continuedNote = res.leaguesContinued?.length ? ` Ligile au fost reluate pentru Sezonul ${res.nextSeason} cu aceleași echipe.` : "";
      setMsg({ type: "ok", text: `Sezonul ${res.closedSeason} a fost încheiat (${res.leaguesClosed} campionate) — trofeele și premiile au fost acordate. A început Sezonul ${res.nextSeason}.${continuedNote}${cupNote}` });
    } catch (e) {
      setToCloseSeason(false);
      setMsg({ type: "err", text: e.message });
    } finally { setBusy(false); }
  };

  const createLeague = async () => {
    setMsg({});
    if (!newLeague.name.trim()) return;
    try {
      await api.createLeague({ ...newLeague, flag: (newLeague.flag || "").trim().toUpperCase() || undefined });
      setNewLeague({ name: "", flag: "" });
      load();
      setMsg({ type: "ok", text: "Ligă creată." });
    } catch (e) { setMsg({ type: "err", text: e.message }); }
  };

  const saveSettings = async () => {
    setMsg({});
    try {
      await api.updateLeagueSettings(selectedLeagueId, leagueSettings);
      load();
      setMsg({ type: "ok", text: "Setări salvate." });
    } catch (e) { setMsg({ type: "err", text: e.message }); }
  };

  const saveFlag = async () => {
    setMsg({});
    try {
      await api.setLeagueFlag(selectedLeagueId, leagueSettings.flag || "");
      load();
      setMsg({ type: "ok", text: "Steag salvat." });
    } catch (e) { setMsg({ type: "err", text: e.message }); }
  };

  const doStart = async () => {
    setMsg({});
    try {
      const res = await api.startLeague(selectedLeagueId);
      load();
      const cupNote = res.internalCup ? ` S-a generat automat și ${res.internalCup.name} (knockout).` : "";
      setMsg({ type: "ok", text: `Liga a fost pornită — ${res.generatedMatches} meciuri generate în ${res.totalRounds} etape.${cupNote}` });
    } catch (e) { setMsg({ type: "err", text: e.message }); }
  };

  const confirmDeleteLeague = async () => {
    setMsg({});
    const name = toDeleteLeague.name;
    try {
      await api.deleteLeague(toDeleteLeague.id);
      setToDeleteLeague(null);
      if (selectedLeagueId === toDeleteLeague.id) setSelectedLeagueId("");
      load();
      setMsg({ type: "ok", text: `Liga ${name} a fost ștearsă.` });
    } catch (e) {
      setToDeleteLeague(null);
      setMsg({ type: "err", text: e.message });
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <h3 className="font-bold uppercase mb-4 text-sm flex items-center gap-2" style={{ color: C.ink, ...font }}><Trophy size={15} /> Creează ligă nouă</h3>
        <p className="text-xs mb-4" style={{ color: C.slate, ...font }}>Se alătură automat sezonului global curent{readiness ? ` (Sezonul ${readiness.season.number})` : ""}.</p>
        <div className="grid md:grid-cols-3 gap-4 items-end">
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>Nume</label>
            <input value={newLeague.name} onChange={e => setNewLeague(l => ({ ...l, name: e.target.value }))} placeholder="ex. Liga 2"
              className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, ...font }} />
          </div>
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 flex items-center gap-1.5" style={{ color: C.slate, ...font }}>
              Steag <LeagueFlag flag={(newLeague.flag || "").trim().toUpperCase()} size={14} />
            </label>
            <input value={newLeague.flag} onChange={e => setNewLeague(l => ({ ...l, flag: e.target.value }))} placeholder="ES · INT · (gol)" maxLength={3}
              className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-hidden uppercase" style={{ border: `1px solid ${C.line}`, ...font }} />
          </div>
          <PrimaryButton onClick={createLeague} disabled={!newLeague.name.trim()}>Creează liga</PrimaryButton>
        </div>
        <p className="text-[11px] mt-2" style={{ color: C.slate, ...font }}>Steag: cod de țară din 2 litere (ex. <b>ES</b> = Spania) sau <b>INT</b> pentru internațional. Cupa Națională moștenește steagul ligii.</p>
      </Card>

      <Card>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold uppercase text-sm flex items-center gap-2" style={{ color: C.ink, ...font }}><Trophy size={15} /> Sezon global {readiness ? `— Sezonul ${readiness.season.number}` : ""}</h3>
          <PrizeInfoHover
            title="Premii campionat"
            rows={[
              ["Locul 1 (campion)", "100.000 cash echipă · 1000+500 cash/jucător"],
              ["Cupa Campionilor (per ligă)", "50.000 cash echipă"],
              ["Cupa Internațională (per ligă)", "25.000 cash echipă"],
              ["Restul locurilor", "cash jucători proporțional (locul 1: 1000 → ultimul: 50)"],
            ]}
          />
        </div>
        {!readiness && <Loader />}
        {readiness && readiness.leagues.length === 0 && (
          <p className="text-sm" style={{ color: C.slate, ...font }}>Niciun campionat activ în sezonul curent încă.</p>
        )}
        {readiness && readiness.leagues.length > 0 && (
          <div className="flex flex-col gap-1.5 mb-4">
            {readiness.leagues.map(l => (
              <div key={l.id} className="flex items-center justify-between px-3 py-2 rounded-sm" style={{ background: "#F7F8F6" }}>
                <span className="text-sm font-semibold" style={{ color: C.ink, ...font }}>{l.name}</span>
                <Pill tone={l.ready ? "green" : "amber"}>{l.ready ? "Gata" : l.reason}</Pill>
              </div>
            ))}
          </div>
        )}
        <p className="text-xs mb-3" style={{ color: C.slate, ...font }}>
          Cupa Campionilor și Cupa Internațională ale sezonului se generează automat, câte una singură pentru tot sezonul, din echipele calificate în toate campionatele — la închiderea sezonului.
        </p>
        <PrimaryButton onClick={() => setToCloseSeason(true)} disabled={busy || !readiness?.ready}>Încheie sezonul global</PrimaryButton>
      </Card>

      <Card>
        <h3 className="font-bold uppercase mb-4 text-sm flex items-center gap-2" style={{ color: C.ink, ...font }}><Trophy size={15} /> Configurare ligă</h3>
        <div className="mb-4">
          <Dropdown value={selectedLeagueId} options={leagues.filter(l => l.type === "LIGA").map(l => l.id)} onChange={setSelectedLeagueId}
            labels={Object.fromEntries(leagues.map(l => [l.id, `${l.name} (${STATUS_LABEL[l.status]})`]))} />
        </div>
        {selectedLeague && leagueSettings && (
          <div className="flex flex-col gap-4">
            {selectedLeague.status !== "DRAFT" && (
              <p className="text-xs" style={{ color: C.slate, ...font }}>Setările nu mai pot fi modificate — liga nu mai este în stadiul Draft.</p>
            )}
            <div className="grid md:grid-cols-3 gap-4">
              <div>
                <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>Data start</label>
                <input type="date" disabled={selectedLeague.status !== "DRAFT"} value={leagueSettings.startDate} onChange={e => setLeagueSettings(s => ({ ...s, startDate: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-lg text-sm outline-hidden disabled:opacity-50" style={{ border: `1px solid ${C.line}`, ...font }} />
              </div>
              <div>
                <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>Ora start meciuri</label>
                <input type="number" min={0} max={23} disabled={selectedLeague.status !== "DRAFT"} value={leagueSettings.matchDayStartHour} onChange={e => setLeagueSettings(s => ({ ...s, matchDayStartHour: Number(e.target.value) }))}
                  className="w-full px-3 py-2.5 rounded-lg text-sm outline-hidden disabled:opacity-50" style={{ border: `1px solid ${C.line}`, ...font }} />
              </div>
              <div>
                <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>Ora sfârșit meciuri</label>
                <input type="number" min={0} max={23} disabled={selectedLeague.status !== "DRAFT"} value={leagueSettings.matchDayEndHour} onChange={e => setLeagueSettings(s => ({ ...s, matchDayEndHour: Number(e.target.value) }))}
                  className="w-full px-3 py-2.5 rounded-lg text-sm outline-hidden disabled:opacity-50" style={{ border: `1px solid ${C.line}`, ...font }} />
              </div>
              <div>
                <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>Zile între etape</label>
                <input type="number" min={1} disabled={selectedLeague.status !== "DRAFT"} value={leagueSettings.daysBetweenRounds} onChange={e => setLeagueSettings(s => ({ ...s, daysBetweenRounds: Number(e.target.value) }))}
                  className="w-full px-3 py-2.5 rounded-lg text-sm outline-hidden disabled:opacity-50" style={{ border: `1px solid ${C.line}`, ...font }} />
              </div>
              <div>
                <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>Locuri Cupa Campionilor</label>
                <input type="number" min={0} disabled={selectedLeague.status !== "DRAFT"} value={leagueSettings.qualifyChampionsSlots} onChange={e => setLeagueSettings(s => ({ ...s, qualifyChampionsSlots: Number(e.target.value) }))}
                  className="w-full px-3 py-2.5 rounded-lg text-sm outline-hidden disabled:opacity-50" style={{ border: `1px solid ${C.line}`, ...font }} />
              </div>
              <div>
                <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>Locuri Cupa Internațională</label>
                <input type="number" min={0} disabled={selectedLeague.status !== "DRAFT"} value={leagueSettings.qualifyInternationalSlots} onChange={e => setLeagueSettings(s => ({ ...s, qualifyInternationalSlots: Number(e.target.value) }))}
                  className="w-full px-3 py-2.5 rounded-lg text-sm outline-hidden disabled:opacity-50" style={{ border: `1px solid ${C.line}`, ...font }} />
              </div>
            </div>

            <div className="flex items-end gap-3 flex-wrap p-3 rounded-lg" style={{ background: "#F7F8F6" }}>
              <div>
                <label className="text-xs uppercase tracking-widest mb-1.5 flex items-center gap-1.5" style={{ color: C.slate, ...font }}>
                  Steag <LeagueFlag flag={(leagueSettings.flag || "").trim().toUpperCase()} size={14} />
                  {leagueSettings.flag && <span className="normal-case tracking-normal" style={{ color: C.slate }}>· {countryName((leagueSettings.flag || "").trim().toUpperCase())}</span>}
                </label>
                <input value={leagueSettings.flag} onChange={e => setLeagueSettings(s => ({ ...s, flag: e.target.value }))} placeholder="ES · INT · (gol)" maxLength={3}
                  className="w-40 px-3 py-2.5 rounded-lg text-sm outline-hidden uppercase" style={{ border: `1px solid ${C.line}`, ...font }} />
              </div>
              <GhostButton onClick={saveFlag}>Salvează steag</GhostButton>
              <span className="text-[11px] self-center" style={{ color: C.slate, ...font }}>Editabil oricând. Cupa Națională a ligii primește același steag.</span>
            </div>

            <label className="flex items-center gap-2 text-sm" style={{ color: C.ink, ...font }}>
              <input type="checkbox" disabled={selectedLeague.status !== "DRAFT"} checked={leagueSettings.doubleRoundRobin} onChange={e => setLeagueSettings(s => ({ ...s, doubleRoundRobin: e.target.checked }))} />
              Tur-retur (fiecare pereche joacă acasă și în deplasare)
            </label>
            <div className="flex gap-3">
              {selectedLeague.status === "DRAFT" && <PrimaryButton onClick={saveSettings}>Salvează setările</PrimaryButton>}
              {selectedLeague.status === "DRAFT" && <GhostButton onClick={doStart} disabled={(selectedLeague.teams?.length || 0) < 2}>Pornește liga</GhostButton>}
              <button onClick={() => setToDeleteLeague(selectedLeague)} className="flex items-center gap-1.5 text-xs font-bold uppercase ml-auto px-4" style={{ color: C.red, ...font }}>
                <Trash2 size={13} /> Șterge liga
              </button>
            </div>
            {selectedLeague.status === "DRAFT" && (selectedLeague.teams?.length || 0) < 2 && (
              <p className="text-xs" style={{ color: C.slate, ...font }}>Sunt necesare minimum 2 echipe pentru a porni liga (are {selectedLeague.teams?.length || 0}).</p>
            )}
          </div>
        )}
      </Card>

      {toDeleteLeague && (
        <ConfirmModal
          title="Confirmă ștergerea ligii"
          confirmLabel="Șterge definitiv"
          onConfirm={confirmDeleteLeague}
          onCancel={() => setToDeleteLeague(null)}
        >
          Ești sigur că vrei să ștergi <b>{toDeleteLeague.name}</b>? Toate meciurile ei (inclusiv Cupa Națională asociată, dacă există) vor fi șterse definitiv, iar echipele din ea rămân fără ligă.
        </ConfirmModal>
      )}

      {toCloseSeason && (
        <ConfirmModal
          title="Încheie sezonul global"
          confirmLabel="Încheie sezonul"
          danger={false}
          onConfirm={confirmCloseSeason}
          onCancel={() => setToCloseSeason(false)}
        >
          Toate campionatele active {readiness?.leagues?.length > 1 ? `(${readiness.leagues.length})` : ""} vor fi încheiate, trofeele de campionat și de Cupă Națională vor fi acordate echipelor câștigătoare, premiile în cash vor fi distribuite cluburilor și jucătorilor, iar Cupa Campionilor și Cupa Internațională ale sezonului se vor genera din echipele calificate în toate campionatele. Această acțiune nu poate fi anulată.
        </ConfirmModal>
      )}
    </div>
  );
}

/* ---------------------------------------------------------
   ECHIPE
--------------------------------------------------------- */
function TeamsTab({ leagues, teams, teamAssign, setTeamAssign, setMsg, load }) {
  const [newTeam, setNewTeam] = useState({ name: "", city: "", colorHex: "#1F6F4A", colorHex2: "#FFFFFF", logoUrl: "", leagueId: "" });
  const [editingTeam, setEditingTeam] = useState(null);
  const [editName, setEditName] = useState("");
  const [editLogo, setEditLogo] = useState("");
  const [editColor1, setEditColor1] = useState("#1F6F4A");
  const [editColor2, setEditColor2] = useState("#FFFFFF");
  const [editRival, setEditRival] = useState("");
  const [toDeleteTeam, setToDeleteTeam] = useState(null);

  const createTeam = async () => {
    setMsg({});
    if (!newTeam.name.trim()) return;
    try {
      await api.createTeam({ ...newTeam, logoUrl: newTeam.logoUrl || undefined, leagueId: newTeam.leagueId || undefined });
      setNewTeam({ name: "", city: "", colorHex: "#1F6F4A", colorHex2: "#FFFFFF", logoUrl: "", leagueId: "" });
      load();
      setMsg({ type: "ok", text: "Echipă creată." });
    } catch (e) { setMsg({ type: "err", text: e.message }); }
  };

  const saveAssign = async (teamId) => {
    setMsg({});
    try {
      await api.assignTeamLeague(teamId, teamAssign[teamId] || null);
      load();
      setMsg({ type: "ok", text: "Echipă reasignată." });
    } catch (e) { setMsg({ type: "err", text: e.message }); }
  };

  const startEditTeam = (t) => {
    setEditingTeam(t.id);
    setEditName(t.name);
    setEditLogo(t.logoUrl || "");
    setEditColor1(t.colorHex || "#1F6F4A");
    setEditColor2(t.colorHex2 || "#FFFFFF");
    setEditRival(t.rivalTeamId || "");
  };

  const saveTeamName = async (teamId) => {
    setMsg({});
    try {
      await api.updateTeam(teamId, { name: editName, logoUrl: editLogo, colorHex: editColor1, colorHex2: editColor2, rivalTeamId: editRival });
      setEditingTeam(null);
      load();
      setMsg({ type: "ok", text: "Echipă actualizată." });
    } catch (e) { setMsg({ type: "err", text: e.message }); }
  };

  const confirmDeleteTeam = async () => {
    setMsg({});
    const name = toDeleteTeam.name;
    try {
      await api.deleteTeam(toDeleteTeam.id);
      setToDeleteTeam(null);
      load();
      setMsg({ type: "ok", text: `Echipa ${name} a fost ștearsă.` });
    } catch (e) {
      setToDeleteTeam(null);
      setMsg({ type: "err", text: e.message });
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <h3 className="font-bold uppercase mb-4 text-sm flex items-center gap-2" style={{ color: C.ink, ...font }}><Building2 size={15} /> Creează echipă nouă</h3>
        <div className="mb-4">
          <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>Logo echipă</label>
          <LogoPicker value={newTeam.logoUrl} onChange={v => setNewTeam(t => ({ ...t, logoUrl: v }))} />
        </div>
        <div className="grid md:grid-cols-4 gap-4 items-end">
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>Culori tricou</label>
            <div className="flex items-center gap-2">
              <input type="color" value={newTeam.colorHex} onChange={e => setNewTeam(t => ({ ...t, colorHex: e.target.value }))}
                title="Culoare 1" className="w-1/2 h-10 rounded-lg cursor-pointer" style={{ border: `1px solid ${C.line}` }} />
              <input type="color" value={newTeam.colorHex2} onChange={e => setNewTeam(t => ({ ...t, colorHex2: e.target.value }))}
                title="Culoare 2" className="w-1/2 h-10 rounded-lg cursor-pointer" style={{ border: `1px solid ${C.line}` }} />
              <Jersey primary={newTeam.colorHex} secondary={newTeam.colorHex2} size={34} />
            </div>
          </div>
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>Nume echipă</label>
            <input value={newTeam.name} onChange={e => setNewTeam(t => ({ ...t, name: e.target.value }))} placeholder="ex. Aurora FC"
              className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, ...font }} />
          </div>
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>Oraș</label>
            <input value={newTeam.city} onChange={e => setNewTeam(t => ({ ...t, city: e.target.value }))} placeholder="ex. Iași"
              className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, ...font }} />
          </div>
          <div>
            <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>Ligă (opțional)</label>
            <select value={newTeam.leagueId} onChange={e => setNewTeam(t => ({ ...t, leagueId: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-lg text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, ...font }}>
              <option value="">Fără ligă</option>
              {leagues.filter(l => l.type === "LIGA").map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </div>
        </div>
        <div className="mt-4"><PrimaryButton onClick={createTeam} disabled={!newTeam.name.trim()}>Creează echipa</PrimaryButton></div>
      </Card>

      <Card>
        <h3 className="font-bold uppercase mb-4 text-sm flex items-center gap-2" style={{ color: C.ink, ...font }}><Shield size={15} /> Echipe — editare, ligă, ștergere</h3>
        <table className="w-full text-sm">
          <thead>
            <tr>
              {["Echipă", "Ligă curentă", "Reasignează", "", ""].map((h, i) => (
                <th key={i} className="text-left px-3 py-2 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {teams.map(t => (
              <tr key={t.id} style={{ borderTop: `1px solid ${C.line}` }}>
                <td className="px-3 py-2.5 font-semibold" style={{ color: C.ink, ...font }}>
                  {editingTeam === t.id ? (
                    <div className="flex flex-col gap-2.5 py-1" style={{ minWidth: 340 }}>
                      <div className="flex items-center gap-2">
                        <Badge team={{ ...normalizeTeam(t), logoUrl: editLogo }} size={28} />
                        <input value={editName} onChange={e => setEditName(e.target.value)} autoFocus
                          className="flex-1 px-2 py-1 rounded-sm text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, ...font }} />
                      </div>
                      <LogoPicker value={editLogo} onChange={setEditLogo} size={44} />
                      <div className="flex items-center gap-2">
                        <span className="text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>Tricou</span>
                        <input type="color" value={editColor1} onChange={e => setEditColor1(e.target.value)}
                          title="Culoare 1" className="w-10 h-8 rounded-sm cursor-pointer" style={{ border: `1px solid ${C.line}` }} />
                        <input type="color" value={editColor2} onChange={e => setEditColor2(e.target.value)}
                          title="Culoare 2" className="w-10 h-8 rounded-sm cursor-pointer" style={{ border: `1px solid ${C.line}` }} />
                        <Jersey primary={editColor1} secondary={editColor2} size={30} />
                      </div>
                      {/* Derby partner — a match between the two pays ×1.5 XP and rewards. */}
                      <div className="flex items-center gap-2">
                        <span className="text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>Rival (derby)</span>
                        <select value={editRival} onChange={e => setEditRival(e.target.value)}
                          className="flex-1 px-2 py-1 rounded-sm text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, background: "#fff", ...font }}>
                          <option value="">— fără rival —</option>
                          {teams.filter(x => x.id !== t.id).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
                        </select>
                      </div>
                      <div className="flex items-center gap-3">
                        <button onClick={() => saveTeamName(t.id)} className="text-xs font-bold uppercase" style={{ color: C.turf, ...font }}>Salvează</button>
                        <button onClick={() => setEditingTeam(null)} className="text-xs font-bold uppercase" style={{ color: C.slate, ...font }}>Anulează</button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Badge team={normalizeTeam(t)} size={24} />
                      {t.name}
                      <button onClick={() => startEditTeam(t)} title="Editează echipa" className="ml-1" style={{ color: C.slate }}><Pencil size={13} /></button>
                    </div>
                  )}
                </td>
                <td className="px-3 py-2.5"><Pill tone="slate">{t.league?.name || "—"}</Pill></td>
                <td className="px-3 py-2.5">
                  <select
                    value={teamAssign[t.id] || ""}
                    onChange={e => setTeamAssign(a => ({ ...a, [t.id]: e.target.value }))}
                    className="px-3 py-1.5 rounded-lg text-sm outline-hidden"
                    style={{ border: `1px solid ${C.line}`, ...font }}
                  >
                    <option value="">Fără ligă</option>
                    {leagues.filter(l => l.type === "LIGA").map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                  </select>
                </td>
                <td className="px-3 py-2.5"><button onClick={() => saveAssign(t.id)} className="text-xs font-bold uppercase" style={{ color: C.turf, ...font }}>Salvează</button></td>
                <td className="px-3 py-2.5 text-right">
                  <button onClick={() => setToDeleteTeam(t)} className="flex items-center gap-1.5 text-xs font-bold uppercase ml-auto" style={{ color: C.red, ...font }}>
                    <Trash2 size={13} /> Șterge
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {toDeleteTeam && (
        <ConfirmModal
          title="Confirmă ștergerea echipei"
          confirmLabel="Șterge definitiv"
          onConfirm={confirmDeleteTeam}
          onCancel={() => setToDeleteTeam(null)}
        >
          Ești sigur că vrei să ștergi <b>{toDeleteTeam.name}</b>? Toți jucătorii vor deveni liberi de contract. Meciurile deja jucate rămân în istoric, dar fără referință la această echipă.
        </ConfirmModal>
      )}
    </div>
  );
}

/* ---------------------------------------------------------
   SETĂRI GLOBALE
--------------------------------------------------------- */
const SETTINGS_GROUPS = [
  {
    title: "Premii campionat",
    fields: [
      ["leagueWinnerTeamPrize", "Premiu echipă campioană"],
      ["championsQualifyTeamPrize", "Premiu calificare Cupa Campionilor"],
      ["internationalQualifyTeamPrize", "Premiu calificare Cupa Internațională"],
      ["leagueWinnerPlayerBonus", "Bonus jucător campion"],
      ["leaguePlayerMaxCash", "Cash jucător — locul 1"],
      ["leaguePlayerMinCash", "Cash jucător — ultimul loc"],
    ],
  },
  {
    title: "Premii Cupă Națională",
    fields: [
      ["cupWinnerTeamPrize", "Echipă — câștigătoare"],
      ["cupFinalistTeamPrize", "Echipă — finalistă"],
      ["cupSemifinalistTeamPrize", "Echipă — semifinalistă"],
      ["cupQuarterfinalistTeamPrize", "Echipă — sfertfinalistă"],
      ["cupWinnerPlayerBonus", "Jucător — bonus câștigătoare"],
      ["cupFinalistPlayerPrize", "Jucător — finalistă"],
      ["cupSemifinalistPlayerPrize", "Jucător — semifinalistă"],
      ["cupQuarterfinalistPlayerPrize", "Jucător — sfertfinalistă"],
    ],
  },
  {
    title: "Premii cupe continentale",
    fields: [
      ["championsCupWinnerTeamPrize", "Cupa Campionilor — echipă"],
      ["championsCupWinnerPlayerBonus", "Cupa Campionilor — jucător"],
      ["internationalCupWinnerTeamPrize", "Cupa Internațională — echipă"],
      ["internationalCupWinnerPlayerBonus", "Cupa Internațională — jucător"],
    ],
  },
  {
    title: "Premii supercupe",
    fields: [
      ["nationalSupercupWinnerTeamPrize", "Supercupa Națională — echipă"],
      ["nationalSupercupWinnerPlayerBonus", "Supercupa Națională — jucător"],
      ["internationalSupercupWinnerTeamPrize", "Supercupa Internațională — echipă"],
      ["internationalSupercupWinnerPlayerBonus", "Supercupa Internațională — jucător"],
    ],
  },
  {
    title: "Programare competiții",
    fields: [
      ["supercupDay", "Supercupa Națională — ziua din sezon (cea Internațională e a doua zi; se mută automat dacă se suprapune cu altă cupă)"],
      ["nationalCupStartRound", "Cupa Națională — etapa de start (o fază pe zi)"],
      ["continentalCupStartRound", "Cupe continentale — etapa de start (o fază pe zi)"],
      ["cupMatchDayStartHour", "Cupe & supercupe — ora start meciuri"],
      ["cupMatchDayEndHour", "Cupe & supercupe — ora sfârșit meciuri"],
    ],
  },
  {
    title: "Meciuri live",
    fields: [
      ["liveMatchMinutes", "Durata transmisiunii live (minute reale; 0 = rezultat instant)"],
    ],
  },
  {
    title: "Reguli implicite — ligă nouă",
    fields: [
      ["defaultMatchDayStartHour", "Ora start meciuri"],
      ["defaultMatchDayEndHour", "Ora sfârșit meciuri"],
      ["defaultDaysBetweenRounds", "Zile între etape"],
      ["defaultQualifyChampionsSlots", "Locuri Cupa Campionilor"],
      ["defaultQualifyInternationalSlots", "Locuri Cupa Internațională"],
    ],
  },
];

/** Sends a test email and shows the provider's exact answer (no log digging). */
function EmailTestCard() {
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(null);
  const run = async () => {
    setBusy(true); setRes(null);
    try { setRes(await api.testEmail(to.trim() || undefined)); }
    catch (e) { setRes({ ok: false, error: e.message }); }
    finally { setBusy(false); }
  };
  const PROVIDER = { "resend-api": "Resend API (HTTPS)", smtp: "SMTP", none: "neconfigurat" };
  return (
    <Card>
      <h3 className="font-bold uppercase mb-1 text-sm flex items-center gap-2" style={{ color: C.ink, ...font }}>
        <SlidersHorizontal size={15} /> Test trimitere email
      </h3>
      <p className="text-xs mb-3" style={{ color: C.slate, ...font }}>Trimite un email de test (implicit către contul tău de admin) și vezi răspunsul exact al furnizorului.</p>
      <div className="flex flex-wrap items-center gap-2">
        <input value={to} onChange={e => setTo(e.target.value)} placeholder="adresa (opțional)"
          className="flex-1 min-w-[220px] max-w-sm px-3 py-2.5 rounded-lg text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, ...font }} />
        <PrimaryButton onClick={run} disabled={busy}>{busy ? "Se trimite…" : "Trimite test"}</PrimaryButton>
      </div>
      {res && (
        <div className="mt-3">
          {res.ok ? <SuccessNote>Trimis către {res.to} în {res.ms} ms. Verifică inbox-ul (și Spam).</SuccessNote> : <ErrorNote>{res.error}</ErrorNote>}
          {res.info && (
            <p className="text-xs mt-2" style={{ color: C.slate, ...font }}>
              Furnizor: <b>{PROVIDER[res.info.provider] || res.info.provider}</b> · Expeditor: <b>{res.info.from}</b>
              {res.info.smtp && <> · SMTP {res.info.smtp.host}:{res.info.smtp.port}{res.info.smtp.auth ? "" : " (fără autentificare)"}</>}
              {res.info.rateLimit && <> · max {res.info.rateLimit}/s</>}
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

function GlobalSettingsTab() {
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.getGameSettings().then(({ settings }) => setSettings(settings)).catch(e => setError(e.message));
  }, []);

  const setField = (key, value) => { setSuccess(false); setSettings(s => ({ ...s, [key]: value })); };

  const save = async () => {
    setSaving(true); setError(""); setSuccess(false);
    try {
      const { settings: updated } = await api.updateGameSettings(settings);
      setSettings(updated);
      setSuccess(true);
    } catch (e) { setError(e.message); }
    finally { setSaving(false); }
  };

  if (!settings) return <Loader />;

  return (
    <div className="flex flex-col gap-6">
      {error && <ErrorNote>{error}</ErrorNote>}
      {success && <SuccessNote>Setări salvate.</SuccessNote>}

      <EmailTestCard />

      {SETTINGS_GROUPS.map(group => (
        <Card key={group.title}>
          <h3 className="font-bold uppercase mb-4 text-sm flex items-center gap-2" style={{ color: C.ink, ...font }}>
            <SlidersHorizontal size={15} /> {group.title}
          </h3>
          <div className="grid md:grid-cols-3 gap-4">
            {group.fields.map(([key, label]) => (
              <div key={key}>
                <label className="text-xs uppercase tracking-widest mb-1.5 block" style={{ color: C.slate, ...font }}>{label}</label>
                <input
                  type="number" value={settings[key]} onChange={e => setField(key, Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-lg text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, ...font }}
                />
              </div>
            ))}
          </div>
          {group.title.startsWith("Reguli") && (
            <label className="flex items-center gap-2 text-sm mt-4" style={{ color: C.ink, ...font }}>
              <input type="checkbox" checked={settings.defaultDoubleRoundRobin} onChange={e => setField("defaultDoubleRoundRobin", e.target.checked)} />
              Tur-retur implicit pentru ligi noi
            </label>
          )}
        </Card>
      ))}

      <div><PrimaryButton onClick={save} disabled={saving}>{saving ? "Se salvează…" : "Salvează setările"}</PrimaryButton></div>
    </div>
  );
}

/* ---------------------------------------------------------
   ARHIVĂ & ISTORIC
--------------------------------------------------------- */
function ArchiveTab() {
  const [seasons, setSeasons] = useState([]);
  const [seasonNumber, setSeasonNumber] = useState(null);
  const [archives, setArchives] = useState([]);
  const [openArchiveId, setOpenArchiveId] = useState(null);
  const [records, setRecords] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.listSeasons().then(({ seasons }) => {
      const finished = seasons.filter(s => s.status === "FINISHED");
      setSeasons(finished);
      if (finished.length) setSeasonNumber(finished[0].number);
    }).catch(e => setError(e.message));
    api.getRecords().then(setRecords).catch(() => {});
  }, []);

  useEffect(() => {
    if (seasonNumber == null) return;
    setLoading(true);
    api.getSeasonArchive(seasonNumber).then(({ archives }) => setArchives(archives)).catch(e => setError(e.message)).finally(() => setLoading(false));
  }, [seasonNumber]);

  return (
    <div className="flex flex-col gap-6">
      {error && <ErrorNote>{error}</ErrorNote>}

      <Card>
        <h3 className="font-bold uppercase mb-4 text-sm flex items-center gap-2" style={{ color: C.ink, ...font }}><Archive size={15} /> Arhivă sezoane</h3>
        {seasons.length === 0 && <p className="text-sm" style={{ color: C.slate, ...font }}>Niciun sezon încheiat încă.</p>}
        {seasons.length > 0 && (
          <div className="mb-4">
            <Dropdown
              value={seasonNumber} options={seasons.map(s => s.number)} onChange={v => setSeasonNumber(Number(v))}
              labels={Object.fromEntries(seasons.map(s => [s.number, `Sezonul ${s.number}`]))}
            />
          </div>
        )}
        {loading && <Loader />}
        {!loading && seasons.length > 0 && archives.length === 0 && (
          <p className="text-sm" style={{ color: C.slate, ...font }}>Niciun rezultat arhivat pentru acest sezon.</p>
        )}
        <div className="flex flex-col gap-3">
          {archives.map(a => (
            <ArchiveCard key={a.id} archive={a} open={openArchiveId === a.id} onToggle={() => setOpenArchiveId(o => (o === a.id ? null : a.id))} />
          ))}
        </div>
      </Card>

      {records && <RecordsCard records={records} />}
    </div>
  );
}

function ArchiveCard({ archive, open, onToggle }) {
  const isLeague = archive.leagueType === "LIGA";
  return (
    <div className="rounded-lg overflow-hidden" style={{ border: `1px solid ${C.line}` }}>
      <button onClick={onToggle} className="w-full flex items-center justify-between px-4 py-3 text-left">
        <div className="flex items-center gap-2 min-w-0">
          <Medal size={15} color={C.amberDeep} />
          <span className="text-sm font-bold truncate" style={{ color: C.ink, ...font }}>{archive.leagueName}</span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {archive.championTeamName && <Pill tone="amber">Campioană: {archive.championTeamName}</Pill>}
          <ChevronDown size={16} color={C.slate} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform 150ms" }} />
        </div>
      </button>
      {open && (
        <div className="px-4 pb-4 flex flex-col gap-4" style={{ borderTop: `1px solid ${C.line}` }}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm mt-3">
              <thead>
                <tr>
                  {["#", "Echipă", ...(isLeague ? ["MJ", "V", "E", "Î", "GM", "GP", "Pct"] : [])].map(h => (
                    <th key={h} className="text-left px-2 py-1.5 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {archive.standings.map(s => (
                  <tr key={s.id} style={{ borderTop: `1px solid ${C.line}` }}>
                    <td className="px-2 py-1.5" style={mono}>{s.position}</td>
                    <td className="px-2 py-1.5 font-semibold" style={{ color: C.ink, ...font }}>{s.teamName}</td>
                    {isLeague && (
                      <>
                        <td className="px-2 py-1.5" style={mono}>{s.played}</td>
                        <td className="px-2 py-1.5" style={mono}>{s.wins}</td>
                        <td className="px-2 py-1.5" style={mono}>{s.draws}</td>
                        <td className="px-2 py-1.5" style={mono}>{s.losses}</td>
                        <td className="px-2 py-1.5" style={mono}>{s.goalsFor}</td>
                        <td className="px-2 py-1.5" style={mono}>{s.goalsAgainst}</td>
                        <td className="px-2 py-1.5 font-bold" style={mono}>{s.points}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {archive.topScorers.length > 0 && (
            <div>
              <div className="text-xs uppercase tracking-widest mb-2" style={{ color: C.slate, ...font }}>Golgheteri</div>
              <div className="flex flex-col gap-1">
                {archive.topScorers.map(s => (
                  <div key={s.id} className="flex items-center justify-between text-sm px-2 py-1">
                    <span style={{ color: C.ink, ...font }}>{s.playerName} <span style={{ color: C.slate }}>({s.teamName})</span></span>
                    <span style={mono}>{s.goals} goluri · {s.assists} pase</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function RecordsCard({ records }) {
  return (
    <Card>
      <h3 className="font-bold uppercase mb-4 text-sm flex items-center gap-2" style={{ color: C.ink, ...font }}><Star size={15} /> Recorduri all-time</h3>
      <div className="grid md:grid-cols-3 gap-6">
        <RecordList title="Golgheteri" rows={records.topScorers} valueKey="totalGoals" unit="goluri" />
        <RecordList title="Pase decisive" rows={records.topAssists} valueKey="totalAssists" unit="pase" />
        <RecordList title="Meciuri jucate" rows={records.topMatches} valueKey="totalMatches" unit="meciuri" />
      </div>
    </Card>
  );
}

function RecordList({ title, rows, valueKey, unit }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-widest mb-2" style={{ color: C.slate, ...font }}>{title}</div>
      <div className="flex flex-col gap-1.5">
        {rows.length === 0 && <span className="text-xs" style={{ color: C.slate, ...font }}>—</span>}
        {rows.map((r, i) => (
          <div key={r.id} className="flex items-center justify-between text-sm gap-2">
            <span className="truncate" style={{ color: C.ink, ...font }}>{i + 1}. {r.firstName} {r.lastName}</span>
            <span className="shrink-0" style={mono}>{r[valueKey]} {unit}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------
   EVENIMENTE — start / extend / cancel timed game events
--------------------------------------------------------- */
const EVENT_STATUS_TONE = { SCHEDULED: "amber", ACTIVE: "green", ENDED: "slate", CANCELLED: "slate" };
const EVENT_STATUS_LABEL = { SCHEDULED: "Programat", ACTIVE: "Activ", ENDED: "Încheiat", CANCELLED: "Anulat" };

const inputCls = "w-full px-3 py-2.5 rounded-lg text-sm outline-hidden";
const labelCls = "text-xs uppercase tracking-widest mb-1.5 block";

function EventAdminRow({ ev, onExtend, onCancel }) {
  const meta = eventMeta(ev.type);
  const Icon = meta.icon;
  const cd = useCountdown(ev.status === "SCHEDULED" ? null : ev.endsAt);
  return (
    <div className="flex items-center gap-3 px-3 py-2.5 rounded-lg flex-wrap" style={{ background: "#F7F8F6" }}>
      <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: meta.tint }}>
        <Icon size={15} color={meta.accent} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-bold" style={{ color: C.ink, ...font }}>{meta.label}</div>
        <div className="text-[11px] inline-flex items-center gap-1" style={{ color: C.slate, ...mono }}>
          <Clock size={11} />
          {ev.status === "SCHEDULED"
            ? `Începe ${new Date(ev.startsAt).toLocaleString("ro-RO")}`
            : `Se termină în ${cd.label}`}
        </div>
      </div>
      <Pill tone={EVENT_STATUS_TONE[ev.status]}>{EVENT_STATUS_LABEL[ev.status] || ev.status}</Pill>
      <button onClick={() => onExtend(ev, 30)} className="text-xs font-bold uppercase px-2 py-1 rounded-sm" style={{ border: `1px solid ${C.line}`, color: C.ink, ...font }}>+30m</button>
      <button onClick={() => onExtend(ev, 60)} className="text-xs font-bold uppercase px-2 py-1 rounded-sm" style={{ border: `1px solid ${C.line}`, color: C.ink, ...font }}>+1h</button>
      <button onClick={onCancel} className="text-xs font-bold uppercase px-2 py-1 rounded-sm" style={{ color: C.red, ...font }}>Oprește</button>
    </div>
  );
}

function EventsTab() {
  const [types, setTypes] = useState([]);
  const [events, setEvents] = useState([]);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);
  const [toCancel, setToCancel] = useState(null);

  const [type, setType] = useState("");
  const [hours, setHours] = useState(3);
  const [minutes, setMinutes] = useState(0);
  const [startAt, setStartAt] = useState("");
  const [configText, setConfigText] = useState("{}");

  const load = useCallback(() => {
    api.listEvents().then(({ events }) => setEvents(events)).catch(e => setError(e.message));
  }, []);
  useEffect(() => {
    api.getEventTypes().then(({ types }) => setTypes(types)).catch(e => setError(e.message));
    load();
    const stopPoll = setVisibleInterval(load, 20000);
    return stopPoll;
  }, [load]);

  const selectedType = types.find(t => t.type === type);
  const chooseType = (val) => {
    setType(val);
    const t = types.find(x => x.type === val);
    setConfigText(t ? JSON.stringify(t.defaults, null, 2) : "{}");
  };

  const durationMinutes = Number(hours) * 60 + Number(minutes);

  const create = async () => {
    setError(""); setOk("");
    let config;
    try { config = JSON.parse(configText || "{}"); }
    catch { setError("Config JSON invalid."); return; }
    setBusy(true);
    try {
      await api.createEvent({ type, durationMinutes, startsAt: startAt || undefined, config });
      setOk("Eveniment creat.");
      setType(""); setConfigText("{}"); setHours(3); setMinutes(0); setStartAt("");
      load();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const extend = async (ev, mins) => {
    setError(""); setOk("");
    try {
      const newEnd = new Date(new Date(ev.endsAt).getTime() + mins * 60000).toISOString();
      await api.updateEvent(ev.id, { endsAt: newEnd });
      load();
    } catch (e) { setError(e.message); }
  };

  const doCancel = async () => {
    const ev = toCancel; setToCancel(null);
    setError(""); setOk("");
    try { await api.cancelEvent(ev.id); load(); } catch (e) { setError(e.message); }
  };

  const live = events.filter(e => e.status === "ACTIVE" || e.status === "SCHEDULED");
  const past = events.filter(e => e.status === "ENDED" || e.status === "CANCELLED").slice(0, 12);

  return (
    <div className="flex flex-col gap-6">
      {error && <ErrorNote>{error}</ErrorNote>}
      {ok && <SuccessNote>{ok}</SuccessNote>}

      <Card>
        <h3 className="font-bold uppercase mb-4 text-sm flex items-center gap-2" style={{ color: C.ink, ...font }}>
          <Sparkles size={15} /> Pornește un eveniment
        </h3>
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className={labelCls} style={{ color: C.slate, ...font }}>Tip eveniment</label>
            <select value={type} onChange={e => chooseType(e.target.value)} className={inputCls} style={{ border: `1px solid ${C.line}`, ...font }}>
              <option value="">Alege un tip…</option>
              {types.map(t => <option key={t.type} value={t.type}>{t.label}</option>)}
            </select>
            {selectedType && <p className="text-xs mt-1.5" style={{ color: C.slate, ...font }}>{selectedType.blurb}</p>}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className={labelCls} style={{ color: C.slate, ...font }}>Ore</label>
              <input type="number" min={0} value={hours} onChange={e => setHours(e.target.value)} className={inputCls} style={{ border: `1px solid ${C.line}`, ...font }} />
            </div>
            <div>
              <label className={labelCls} style={{ color: C.slate, ...font }}>Minute</label>
              <input type="number" min={0} max={59} value={minutes} onChange={e => setMinutes(e.target.value)} className={inputCls} style={{ border: `1px solid ${C.line}`, ...font }} />
            </div>
            <div>
              <label className={labelCls} style={{ color: C.slate, ...font }}>Start</label>
              <input type="datetime-local" value={startAt} onChange={e => setStartAt(e.target.value)} className={inputCls} style={{ border: `1px solid ${C.line}`, ...font }} />
            </div>
          </div>
        </div>
        <div className="mt-4">
          <label className={labelCls} style={{ color: C.slate, ...font }}>Configurare (JSON) — se combină peste valorile implicite ale tipului</label>
          <textarea
            value={configText}
            onChange={e => setConfigText(e.target.value)}
            rows={selectedType?.type === "REWARD_WHEEL" ? 14 : 5}
            spellCheck={false}
            className="w-full px-3 py-2.5 rounded-lg text-xs outline-hidden"
            style={{ border: `1px solid ${C.line}`, ...mono }}
          />
        </div>
        <div className="mt-4">
          <PrimaryButton onClick={create} disabled={busy || !type || durationMinutes <= 0}>
            {busy ? "Se pornește…" : `Pornește evenimentul${durationMinutes > 0 ? ` (${durationMinutes} min)` : ""}`}
          </PrimaryButton>
        </div>
        <p className="text-[11px] mt-2" style={{ color: C.slate, ...font }}>
          Lasă „Start” gol pentru a porni imediat. Un singur eveniment activ sau programat per tip.
        </p>
      </Card>

      <Card>
        <h3 className="font-bold uppercase mb-4 text-sm flex items-center gap-2" style={{ color: C.ink, ...font }}>
          <Clock size={15} /> Active & programate
        </h3>
        {live.length === 0 && <p className="text-sm" style={{ color: C.slate, ...font }}>Niciun eveniment activ sau programat.</p>}
        <div className="flex flex-col gap-2">
          {live.map(ev => <EventAdminRow key={ev.id} ev={ev} onExtend={extend} onCancel={() => setToCancel(ev)} />)}
        </div>
      </Card>

      {past.length > 0 && (
        <Card>
          <h3 className="font-bold uppercase mb-4 text-sm flex items-center gap-2" style={{ color: C.ink, ...font }}>
            <Archive size={15} /> Evenimente încheiate
          </h3>
          <div className="flex flex-col gap-1.5">
            {past.map(ev => (
              <div key={ev.id} className="flex items-center justify-between px-3 py-2 rounded-sm" style={{ background: "#F7F8F6" }}>
                <span className="text-sm" style={{ color: C.ink, ...font }}>{eventMeta(ev.type).label}</span>
                <Pill tone="slate">{EVENT_STATUS_LABEL[ev.status] || ev.status}</Pill>
              </div>
            ))}
          </div>
        </Card>
      )}

      {toCancel && (
        <ConfirmModal title="Oprește evenimentul" confirmLabel="Oprește" onConfirm={doCancel} onCancel={() => setToCancel(null)}>
          Sigur oprești <b>{eventMeta(toCancel.type).label}</b>? Efectele lui încetează imediat.
        </ConfirmModal>
      )}
    </div>
  );
}

/* ---------------------------------------------------------
   POSTĂRI GENERALE — game-wide announcements shown on every
   player's dashboard feed regardless of team.
--------------------------------------------------------- */
function AnnouncementsAdminTab() {
  const { t } = useI18n();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [confirmId, setConfirmId] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    api.listAnnouncementsAdmin()
      .then(({ announcements }) => setRows(announcements || []))
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  const create = async () => {
    if (text.trim().length < 3) return;
    setBusy(true); setError(""); setOk("");
    try {
      await api.createAnnouncement({ title: title.trim() || undefined, text: text.trim() });
      setTitle(""); setText("");
      setOk(t("annadm.created"));
      load();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  const toggleActive = async (row) => {
    setBusy(true); setError("");
    try {
      await api.updateAnnouncement(row.id, { active: !row.active });
      load();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  const remove = async (id) => {
    setBusy(true); setError(""); setConfirmId(null);
    try {
      await api.deleteAnnouncement(id);
      setOk(t("annadm.deleted"));
      load();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col gap-6">
      {error && <ErrorNote>{error}</ErrorNote>}
      {ok && <SuccessNote>{ok}</SuccessNote>}

      <Card>
        <SectionTitle eyebrow={t("annadm.eyebrow")} title={t("annadm.newTitle")} />
        <div className="flex flex-col gap-3">
          <input
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder={t("annadm.titlePlaceholder")}
            className="w-full text-sm outline-hidden px-3 py-2 rounded-lg"
            style={{ border: `1px solid ${C.line}`, ...font }}
          />
          <textarea
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder={t("annadm.textPlaceholder")}
            rows={3}
            className="w-full text-sm outline-hidden resize-none px-3 py-2 rounded-lg"
            style={{ border: `1px solid ${C.line}`, ...font }}
          />
          <div className="flex justify-end">
            <PrimaryButton onClick={create} disabled={busy || text.trim().length < 3}>
              <span className="inline-flex items-center gap-1.5"><Plus size={14} /> {t("annadm.publish")}</span>
            </PrimaryButton>
          </div>
        </div>
      </Card>

      <Card style={{ padding: 0 }}>
        <div className="px-5 py-4" style={{ borderBottom: `1px solid ${C.line}` }}>
          <span className="text-sm font-bold uppercase" style={{ color: C.ink, ...font }}>{t("annadm.listTitle")}</span>
        </div>
        {loading ? (
          <div className="p-5"><Loader /></div>
        ) : rows.length === 0 ? (
          <p className="p-5 text-sm" style={{ color: C.slate, ...font }}>{t("annadm.empty")}</p>
        ) : (
          <div className="flex flex-col">
            {rows.map(r => (
              <div key={r.id} className="flex items-start gap-3 px-5 py-4" style={{ borderBottom: `1px solid ${C.line}` }}>
                <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: "#FCEED2" }}>
                  <Megaphone size={15} color={C.amberDeep} />
                </div>
                <div className="flex-1 min-w-0">
                  {r.title && <div className="text-sm font-bold" style={{ color: C.ink, ...font }}>{r.title}</div>}
                  <p className="text-sm whitespace-pre-wrap" style={{ color: C.ink, ...font }}>{r.text}</p>
                  <div className="text-[11px] mt-1" style={{ color: C.slate, ...font }}>
                    {fmtDate(r.createdAt)}{r.author ? ` · ${r.author.firstName} ${r.author.lastName}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => toggleActive(r)}
                    disabled={busy}
                    className="px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wide"
                    style={{ background: r.active ? C.turf : "#EEE", color: r.active ? C.chalk : C.slate, ...font }}
                  >
                    {r.active ? t("annadm.active") : t("annadm.hidden")}
                  </button>
                  <button onClick={() => setConfirmId(r.id)} disabled={busy} className="p-1.5 rounded-md hover:bg-black/5" title={t("annadm.delete")}>
                    <Trash2 size={15} color={C.slate} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {confirmId && (
        <ConfirmModal
          title={t("annadm.confirmDeleteTitle")}
          confirmLabel={t("annadm.delete")}
          onConfirm={() => remove(confirmId)}
          onCancel={() => setConfirmId(null)}
        >
          {t("annadm.confirmDeleteMsg")}
        </ConfirmModal>
      )}
    </div>
  );
}

/* ---------------------------------------------------------
   ACTUALIZĂRI — admin editor for the player-facing Update log
--------------------------------------------------------- */
const CL_TYPE_META = { new: Sparkles, improved: Wrench, fixed: Bug };

function blankChangelogForm(lang) {
  return { version: "", releaseDate: "", published: true, formLang: lang, title: "", intro: "", items: [{ type: "new", text: "" }] };
}

function ChangelogAdminTab() {
  const { t, lang } = useI18n();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [editing, setEditing] = useState(null); // null | "new" | entryId
  const [form, setForm] = useState(() => blankChangelogForm(lang));
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    api.listChangelogAdmin()
      .then(setData)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  const langLabel = (code) => code.toUpperCase();
  const trFor = (translations, code) =>
    translations[code] || translations.en || translations.ro || Object.values(translations)[0] || {};

  const startNew = () => { setEditing("new"); setForm(blankChangelogForm(lang)); setOk(""); setError(""); };

  const startEdit = (entry) => {
    setEditing(entry.id);
    setOk(""); setError("");
    const useLang = entry.translations[lang] ? lang
      : entry.translations.en ? "en"
        : entry.translations.ro ? "ro"
          : (Object.keys(entry.translations)[0] || lang);
    const tr = entry.translations[useLang] || {};
    setForm({
      version: entry.version,
      releaseDate: entry.releaseDate,
      published: entry.published,
      formLang: useLang,
      title: tr.title || "",
      intro: tr.intro || "",
      items: (tr.items && tr.items.length ? tr.items : [{ type: "new", text: "" }]).map(it => ({ type: it.type, text: it.text })),
    });
  };

  const pickFormLang = (code) => {
    setForm(f => {
      if (editing && editing !== "new" && data) {
        const entry = data.entries.find(e => e.id === editing);
        const tr = (entry && entry.translations[code]) || {};
        return {
          ...f, formLang: code,
          title: tr.title || "", intro: tr.intro || "",
          items: (tr.items && tr.items.length ? tr.items : [{ type: "new", text: "" }]).map(it => ({ type: it.type, text: it.text })),
        };
      }
      return { ...f, formLang: code };
    });
  };

  const setItem = (i, patch) => setForm(f => ({ ...f, items: f.items.map((it, idx) => idx === i ? { ...it, ...patch } : it) }));
  const addItem = () => setForm(f => ({ ...f, items: [...f.items, { type: "new", text: "" }] }));
  const removeItem = (i) => setForm(f => ({ ...f, items: f.items.filter((_, idx) => idx !== i) }));

  const save = async () => {
    setError(""); setOk("");
    if (!form.version.trim()) { setError(t("cadm.needVersion")); return; }
    if (!form.releaseDate.trim()) { setError(t("cadm.needDate")); return; }
    if (!form.title.trim()) { setError(t("cadm.needTitle")); return; }
    const payload = {
      version: form.version.trim(),
      releaseDate: form.releaseDate.trim(),
      published: form.published,
      lang: form.formLang,
      title: form.title.trim(),
      intro: form.intro.trim() || null,
      items: form.items.map(it => ({ type: it.type, text: it.text.trim() })).filter(it => it.text),
    };
    setBusy(true);
    try {
      if (editing === "new") { await api.createChangelogEntry(payload); setOk(t("cadm.created")); }
      else { await api.updateChangelogEntry(editing, payload); setOk(t("cadm.updated")); }
      setEditing(null);
      load();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const doDelete = async () => {
    const entry = toDelete; setToDelete(null);
    setError(""); setOk("");
    try { await api.deleteChangelogEntry(entry.id); setOk(t("cadm.deleted")); load(); }
    catch (e) { setError(e.message); }
  };

  if (loading) return <Loader />;

  return (
    <div className="flex flex-col gap-6">
      {error && <ErrorNote>{error}</ErrorNote>}
      {ok && <SuccessNote>{ok}</SuccessNote>}

      <div className="flex items-center justify-between flex-wrap gap-3">
        <p className="text-sm max-w-xl" style={{ color: C.slate, ...font }}>{t("cadm.hint")}</p>
        {!editing && (
          <button onClick={startNew} className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-bold uppercase tracking-wide" style={{ background: C.ink, color: C.chalk, ...font }}>
            <Plus size={15} /> {t("cadm.new")}
          </button>
        )}
      </div>

      {editing && (
        <Card>
          <h3 className="font-bold uppercase mb-4 text-sm flex items-center gap-2" style={{ color: C.ink, ...font }}>
            <Sparkles size={15} /> {editing === "new" ? t("cadm.new") : t("cadm.edit")}
          </h3>

          <div className="grid md:grid-cols-3 gap-4">
            <div>
              <label className={labelCls} style={{ color: C.slate, ...font }}>{t("cadm.version")}</label>
              <input value={form.version} onChange={e => setForm(f => ({ ...f, version: e.target.value }))} placeholder="1.4.0" className={inputCls} style={{ border: `1px solid ${C.line}`, ...font }} />
            </div>
            <div>
              <label className={labelCls} style={{ color: C.slate, ...font }}>{t("cadm.date")}</label>
              <input value={form.releaseDate} onChange={e => setForm(f => ({ ...f, releaseDate: e.target.value }))} placeholder={t("cadm.datePlaceholder")} className={inputCls} style={{ border: `1px solid ${C.line}`, ...font }} />
            </div>
            <div>
              <label className={labelCls} style={{ color: C.slate, ...font }}>{t("cadm.language")}</label>
              <select value={form.formLang} onChange={e => pickFormLang(e.target.value)} className={inputCls} style={{ border: `1px solid ${C.line}`, ...font }}>
                {(data && data.langs ? data.langs : ["ro", "en"]).map(code => <option key={code} value={code}>{langLabel(code)}</option>)}
              </select>
            </div>
          </div>

          <div className="mt-4">
            <label className={labelCls} style={{ color: C.slate, ...font }}>{t("cadm.entryTitle")} · {langLabel(form.formLang)}</label>
            <input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} className={inputCls} style={{ border: `1px solid ${C.line}`, ...font }} />
          </div>

          <div className="mt-4">
            <label className={labelCls} style={{ color: C.slate, ...font }}>{t("cadm.intro")} · {langLabel(form.formLang)}</label>
            <textarea value={form.intro} onChange={e => setForm(f => ({ ...f, intro: e.target.value }))} rows={2} className="w-full px-3 py-2.5 rounded-lg text-sm outline-hidden resize-y" style={{ border: `1px solid ${C.line}`, ...font }} />
          </div>

          <div className="mt-4">
            <label className={labelCls} style={{ color: C.slate, ...font }}>{t("cadm.items")} · {langLabel(form.formLang)}</label>
            <div className="flex flex-col gap-2">
              {form.items.map((it, i) => (
                <div key={i} className="flex items-center gap-2">
                  <select value={it.type} onChange={e => setItem(i, { type: e.target.value })} className="px-2 py-2 rounded-lg text-xs outline-hidden shrink-0" style={{ border: `1px solid ${C.line}`, ...font }}>
                    {["new", "improved", "fixed"].map(tp => <option key={tp} value={tp}>{t(`changelog.tag.${tp}`)}</option>)}
                  </select>
                  <input value={it.text} onChange={e => setItem(i, { text: e.target.value })} placeholder={t("cadm.itemText")} className="flex-1 px-3 py-2 rounded-lg text-sm outline-hidden" style={{ border: `1px solid ${C.line}`, ...font }} />
                  <button onClick={() => removeItem(i)} className="p-2 rounded-lg shrink-0" style={{ color: C.red }} aria-label={t("cadm.removeItem")}><X size={14} /></button>
                </div>
              ))}
            </div>
            <button onClick={addItem} className="mt-2 flex items-center gap-1.5 text-xs font-bold uppercase" style={{ color: C.turf, ...font }}>
              <Plus size={13} /> {t("cadm.addItem")}
            </button>
          </div>

          <label className="flex items-center gap-2 mt-4 text-sm" style={{ color: C.ink, ...font }}>
            <input type="checkbox" checked={form.published} onChange={e => setForm(f => ({ ...f, published: e.target.checked }))} />
            {t("cadm.published")}
          </label>

          <div className="flex items-center gap-3 mt-5">
            <PrimaryButton onClick={save} disabled={busy}>{busy ? t("common.saving") : t("common.save")}</PrimaryButton>
            <GhostButton onClick={() => setEditing(null)}>{t("common.cancel")}</GhostButton>
          </div>
        </Card>
      )}

      {data && data.entries.length === 0 && !editing && (
        <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("cadm.empty")}</p></Card>
      )}

      <div className="flex flex-col gap-3">
        {(data && data.entries ? data.entries : []).map(entry => {
          const tr = trFor(entry.translations, lang);
          const present = Object.keys(entry.translations).filter(k => entry.translations[k] && entry.translations[k].title);
          return (
            <Card key={entry.id}>
              <div className="flex items-center gap-2 flex-wrap mb-1.5">
                <span className="text-base font-bold" style={{ color: C.ink, ...font }}>v{entry.version}</span>
                {!entry.published && <Pill tone="slate">{t("cadm.draft")}</Pill>}
                <span className="text-[11px]" style={{ color: C.mist, ...mono }}>{entry.releaseDate}</span>
                <span className="text-[11px] ml-auto" style={{ color: C.mist, ...font }}>{t("cadm.langsPresent")}: {present.map(p => p.toUpperCase()).join(" · ") || "—"}</span>
              </div>
              <div className="text-sm font-bold" style={{ color: C.ink, ...font }}>{tr.title || <span style={{ color: C.mist }}>—</span>}</div>
              {tr.items && tr.items.length > 0 && (
                <ul className="mt-1.5 flex flex-col gap-1">
                  {tr.items.map((it, i) => {
                    const Icon = CL_TYPE_META[it.type] || Sparkles;
                    return (
                      <li key={i} className="flex items-start gap-2 text-sm" style={{ color: C.slate, ...font }}>
                        <Icon size={13} className="mt-0.5 shrink-0" color={C.mist} />
                        <span>{it.text}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
              <div className="flex items-center gap-2 mt-3">
                <button onClick={() => startEdit(entry)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold uppercase" style={{ border: `1px solid ${C.line}`, color: C.ink, ...font }}>
                  <Pencil size={12} /> {t("cadm.edit")}
                </button>
                <button onClick={() => setToDelete(entry)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold uppercase" style={{ color: C.red, ...font }}>
                  <Trash2 size={12} /> {t("cadm.delete")}
                </button>
              </div>
            </Card>
          );
        })}
      </div>

      {toDelete && (
        <ConfirmModal title={t("cadm.delete")} confirmLabel={t("cadm.delete")} onConfirm={doDelete} onCancel={() => setToDelete(null)}>
          {t("cadm.deleteConfirm", { version: toDelete.version })}
        </ConfirmModal>
      )}
    </div>
  );
}
