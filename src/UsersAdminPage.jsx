// Lazy-loaded page, split out of App.jsx so it isn't part of the initial bundle.
import { useState, useEffect, useMemo, useCallback } from "react";
import { Plus, Search, Ban, UserPlus } from "lucide-react";
import { api } from "./lib/api";
import { C, font, mono, fmtDate, Pill, Card, SectionTitle, ErrorNote, fmtCompact, fmtExact, RESOURCE_ICON, ResourceIcon, Skeleton } from "./ui.jsx";
import { useI18n } from "./i18n.jsx";

/* ---------------------------------------------------------
   ADMIN — USERS
--------------------------------------------------------- */
const USERS_PAGE = 25;

function UsersAdmin() {
  const { t } = useI18n();
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [teams, setTeams] = useState([]);
  const [query, setQuery] = useState("");
  const [minLevel, setMinLevel] = useState("");
  const [teamFilter, setTeamFilter] = useState("");
  const [posFilter, setPosFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [teamPick, setTeamPick] = useState({});
  const [grantForm, setGrantForm] = useState({});

  const filters = useMemo(() => ({
    search: query || undefined,
    minLevel: minLevel || undefined,
    teamId: teamFilter || undefined,
    position: posFilter || undefined,
    limit: USERS_PAGE,
  }), [query, minLevel, teamFilter, posFilter]);

  // First page — reloads whenever a filter changes (debounced).
  const load = useCallback(() => {
    setLoading(true);
    api.listUsers({ ...filters, offset: 0 })
      .then(({ users, total }) => { setUsers(users); setTotal(total); })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [filters]);

  useEffect(() => {
    const to = setTimeout(load, 250);
    return () => clearTimeout(to);
  }, [load]);

  const loadMore = () => {
    setLoadingMore(true);
    api.listUsers({ ...filters, offset: users.length })
      .then(({ users: more, total }) => { setUsers(prev => [...prev, ...more]); setTotal(total); })
      .catch(e => setError(e.message))
      .finally(() => setLoadingMore(false));
  };

  useEffect(() => {
    api.listTeams().then(({ teams }) => setTeams(teams)).catch(() => {});
  }, []);

  const assignTeam = async (u) => {
    setError("");
    try {
      await api.assignUserTeam(u.id, teamPick[u.id] || null);
      load();
    } catch (e) { setError(e.message); }
  };

  const toggleBan = async (u) => {
    setError("");
    try {
      const banned = u.status === "BANNED";
      await api.setUserBan(u.id, !banned);
      load();
    } catch (e) { setError(e.message); }
  };

  const setRole = async (id, role) => {
    setError("");
    try {
      await api.setUserRole(id, role);
      load();
    } catch (e) { setError(e.message); }
  };

  const grantEconomy = async (u) => {
    setError("");
    const form = grantForm[u.id] || {};
    const cash = Number(form.cash) || 0;
    const tokens = Number(form.tokens) || 0;
    if (!cash && !tokens) return;
    try {
      await api.grantEconomy(u.id, { cash: cash || undefined, tokens: tokens || undefined });
      setGrantForm(f => ({ ...f, [u.id]: { cash: "", tokens: "" } }));
      load();
    } catch (e) { setError(e.message); }
  };

  const statusTone = (s) => s === "ACTIVE" ? "green" : s === "SUSPENDED" ? "amber" : "red";

  const selectCls = "px-3 py-2 rounded-lg text-sm outline-hidden";
  const selectStyle = { background: C.paper, border: `1px solid ${C.line}`, ...font };

  return (
    <div className="flex flex-col gap-6">
      <SectionTitle eyebrow={t("ua.eyebrow", { n: users.length, total })} title={t("nav.users")} />
      {error && <ErrorNote>{error}</ErrorNote>}

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2 px-4 py-2 rounded-lg" style={{ background: C.paper, border: `1px solid ${C.line}` }}>
          <Search size={16} color={C.slate} />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={t("ua.searchNameEmail")}
            className="bg-transparent outline-hidden text-sm w-52"
            style={{ color: C.ink, ...font }}
          />
        </div>
        <input
          type="number" min="1" value={minLevel} onChange={e => setMinLevel(e.target.value)}
          placeholder={t("trf.minLevel")}
          className={`${selectCls} w-28`} style={{ ...selectStyle, ...mono }}
        />
        <select value={teamFilter} onChange={e => setTeamFilter(e.target.value)} className={selectCls} style={selectStyle}>
          <option value="">{t("ua.allTeams")}</option>
          <option value="none">{t("ua.freeAgent")}</option>
          {teams.map(tm => <option key={tm.id} value={tm.id}>{tm.name}</option>)}
        </select>
        <select value={posFilter} onChange={e => setPosFilter(e.target.value)} className={selectCls} style={selectStyle}>
          <option value="">{t("posgrp.ALL")}</option>
          <option value="GK">{t("posgrp.GK")}</option>
          <option value="DEF">{t("posgrp.DEF")}</option>
          <option value="MID">{t("posgrp.MID")}</option>
          <option value="FWD">{t("posgrp.FWD")}</option>
        </select>
        {(query || minLevel || teamFilter || posFilter) && (
          <button
            onClick={() => { setQuery(""); setMinLevel(""); setTeamFilter(""); setPosFilter(""); }}
            className="text-xs font-bold uppercase px-3 py-2" style={{ color: C.slate, ...font }}
          >
            {t("ua.reset")}
          </button>
        )}
      </div>

      <Card style={{ padding: 0 }}>
       <div className="overflow-x-auto">
        <table className="w-full text-sm" style={{ minWidth: 1340 }}>
          <thead>
            <tr style={{ borderBottom: `1px solid ${C.line}` }}>
              {[t("ua.th.user"), t("ua.th.team"), t("ua.th.assignTeam"), t("ua.th.role"), t("ua.th.level"), t("ua.th.cash"), t("ua.th.tokens"), t("ua.th.grant"), t("ua.th.lastLogin"), t("ua.th.status"), ""].map((h, hi) => (
                <th key={hi} className="text-left px-5 py-3 text-xs uppercase tracking-widest" style={{ color: C.slate, ...font }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {users.map(u => (
              <tr key={u.id} style={{ borderBottom: `1px solid ${C.line}` }}>
                <td className="px-5 py-3">
                  <div className="font-semibold" style={{ color: C.ink, ...font }}>{u.firstName} {u.lastName}</div>
                  <div className="text-xs" style={{ color: C.slate, ...font }}>{u.email}</div>
                </td>
                <td className="px-5 py-3" style={{ color: C.ink, ...font }}>{u.team?.name || "—"}</td>
                <td className="px-5 py-3">
                  <div className="flex items-center gap-2">
                    <select
                      value={teamPick[u.id] ?? (u.team?.id || "")}
                      onChange={e => setTeamPick(p => ({ ...p, [u.id]: e.target.value }))}
                      className="px-2.5 py-1.5 rounded-lg text-xs outline-hidden"
                      style={{ border: `1px solid ${C.line}`, ...font }}
                    >
                      <option value="">{t("ua.freeAgent")}</option>
                      {teams.map(tm => <option key={tm.id} value={tm.id}>{tm.name}</option>)}
                    </select>
                    <button onClick={() => assignTeam(u)} title={t("ua.assign")} style={{ color: C.turf }}><UserPlus size={15} /></button>
                  </div>
                </td>
                <td className="px-5 py-3">
                  <select
                    value={u.role}
                    onChange={e => setRole(u.id, e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-bold outline-hidden"
                    style={{ border: `1px solid ${C.line}`, ...font }}
                  >
                    {["PLAYER", "MANAGER", "ADMIN"].map(r => <option key={r} value={r}>{t(`role.${r}`)}</option>)}
                  </select>
                </td>
                <td className="px-5 py-3"><span className="inline-flex items-center gap-1" style={mono}>{u.level}<ResourceIcon cell={RESOURCE_ICON.LEVEL} size={13} /></span></td>
                <td className="px-5 py-3" title={fmtExact(u.cash)}><span className="inline-flex items-center gap-1.5" style={mono}><ResourceIcon cell={RESOURCE_ICON.CASH} size={14} />{fmtCompact(u.cash)}</span></td>
                <td className="px-5 py-3" title={fmtExact(u.tokens)}><span className="inline-flex items-center gap-1.5" style={mono}><ResourceIcon cell={RESOURCE_ICON.TOKENS} size={14} />{fmtCompact(u.tokens)}</span></td>
                <td className="px-5 py-3">
                  <div className="flex items-center gap-1">
                    <input
                      type="number" placeholder="cash" value={grantForm[u.id]?.cash || ""}
                      onChange={e => setGrantForm(f => ({ ...f, [u.id]: { ...f[u.id], cash: e.target.value } }))}
                      className="w-16 px-1.5 py-1 rounded-sm text-xs outline-hidden" style={{ border: `1px solid ${C.line}`, ...mono }}
                    />
                    <input
                      type="number" placeholder="tok" value={grantForm[u.id]?.tokens || ""}
                      onChange={e => setGrantForm(f => ({ ...f, [u.id]: { ...f[u.id], tokens: e.target.value } }))}
                      className="w-12 px-1.5 py-1 rounded-sm text-xs outline-hidden" style={{ border: `1px solid ${C.line}`, ...mono }}
                    />
                    <button onClick={() => grantEconomy(u)} title={t("ua.add")} style={{ color: C.turf }}><Plus size={15} /></button>
                  </div>
                </td>
                <td className="px-5 py-3 text-xs" style={{ color: C.slate, ...mono }}>{u.lastLoginAt ? fmtDate(u.lastLoginAt) : t("ua.never")}</td>
                <td className="px-5 py-3"><Pill tone={statusTone(u.status)}>{t(`ua.status.${u.status}`)}</Pill></td>
                <td className="px-5 py-3 text-right">
                  {u.status !== "SUSPENDED" && (
                    <button onClick={() => toggleBan(u)} className="flex items-center gap-1.5 text-xs font-bold uppercase ml-auto whitespace-nowrap" style={{ color: u.status === "BANNED" ? C.turf : C.red, ...font }}>
                      <Ban size={13} /> {u.status === "BANNED" ? t("ua.reactivate") : t("ua.ban")}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {loading && Array.from({ length: 6 }, (_, i) => (
              <tr key={`sk-${i}`} style={{ borderBottom: `1px solid ${C.line}` }} aria-hidden="true">
                {Array.from({ length: 11 }, (_, ci) => (
                  <td key={ci} className="px-5 py-3"><Skeleton h={12} /></td>
                ))}
              </tr>
            ))}
            {loading && <tr className="sr-only" role="status" aria-live="polite"><td>{t("ua.loading")}</td></tr>}
            {!loading && users.length === 0 && (
              <tr><td colSpan={11} className="px-5 py-8 text-center text-sm" style={{ color: C.slate, ...font }}>{t("ua.noUsers")}</td></tr>
            )}
          </tbody>
        </table>
       </div>
       {!loading && users.length < total && (
         <div className="px-5 py-3 flex items-center justify-center" style={{ borderTop: `1px solid ${C.line}` }}>
           <button
             onClick={loadMore}
             disabled={loadingMore}
             className="px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wide disabled:opacity-50"
             style={{ background: C.ink, color: C.chalk, ...font }}
           >
             {loadingMore ? t("ua.loading") : t("ua.loadMore", { n: total - users.length })}
           </button>
         </div>
       )}
      </Card>
    </div>
  );
}

export default UsersAdmin;
