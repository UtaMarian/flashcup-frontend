import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, RefreshCw, CalendarDays } from "lucide-react";
import { api } from "./lib/api";
import { C, font, mono, Card, SectionTitle, ErrorNote, Badge, normalizeTeam, COMPETITION_META, LeagueFlag } from "./ui.jsx";

/* ---------------------------------------------------------
   ADMIN · PROGRAM COMPETIȚII — month calendar of every match
   in every competition (league, national cup, supercups,
   continental cups). Each day shows one chip per competition
   with its match count; click a day for the full list.
   Data: GET /api/admin/fixtures?from&to (admin.controller).
--------------------------------------------------------- */

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ["Lu", "Ma", "Mi", "Jo", "Vi", "Sâ", "Du"];
const COMP_ORDER = ["LIGA", "CUPA_INTERNA", "SUPERCUPA_NATIONALA", "CUPA_CAMPIONILOR", "CUPA_INTERNATIONALA", "SUPERCUPA_INTERNATIONALA"];
const STATUS_LABEL = { SCHEDULED: "Programat", LIVE: "Live", PLAYED: "Jucat" };
const ROUND_LABEL = { F: "Finală", SF: "Semifinală", QF: "Sferturi", R16: "Optimi", R32: "Șaisprezecimi" };

const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const dayKey = (d) => { const x = new Date(d); return `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`; };
const sameDay = (a, b) => dayKey(a) === dayKey(b);
const meta = (type) => COMPETITION_META[type] || { label: type, accent: C.slate, tint: "#EEF0ED" };

function roundText(m) {
  if (m.bracketRound) return ROUND_LABEL[m.bracketRound] || m.bracketRound;
  return m.round ? `Etapa ${m.round}` : "";
}

export default function AdminFixtures() {
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [hidden, setHidden] = useState(() => new Set());
  const [selected, setSelected] = useState(() => startOfDay(new Date()));

  // 6-week grid starting on the Monday on/before the 1st.
  const cells = useMemo(() => {
    const first = new Date(month);
    const offset = (first.getDay() + 6) % 7;
    const start = new Date(first.getTime() - offset * DAY_MS);
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  }, [month]);

  const load = () => {
    setLoading(true); setError("");
    const from = startOfDay(cells[0]);
    const to = new Date(startOfDay(cells[41]).getTime() + DAY_MS);
    api.getAdminFixtures(from.toISOString(), to.toISOString())
      .then(({ matches }) => setMatches(matches))
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, [cells]); // eslint-disable-line react-hooks/exhaustive-deps

  const types = useMemo(() => {
    const present = new Set(matches.map(m => m.league?.type).filter(Boolean));
    return COMP_ORDER.filter(t => present.has(t)).concat([...present].filter(t => !COMP_ORDER.includes(t)));
  }, [matches]);
  const shown = matches.filter(m => !hidden.has(m.league?.type));

  const byDay = useMemo(() => {
    const map = new Map();
    for (const m of shown) {
      const k = dayKey(m.scheduledAt);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(m);
    }
    return map;
  }, [shown]);

  const toggle = (type) => setHidden(h => { const n = new Set(h); n.has(type) ? n.delete(type) : n.add(type); return n; });

  const today = new Date();
  const monthLabel = month.toLocaleDateString("ro-RO", { month: "long", year: "numeric" });
  const dayMatches = byDay.get(dayKey(selected)) || [];
  // Detail list grouped by competition (league name for championships).
  const groups = useMemo(() => {
    const g = new Map();
    for (const m of dayMatches) {
      const key = m.league?.id || "?";
      if (!g.has(key)) g.set(key, { league: m.league, matches: [] });
      g.get(key).matches.push(m);
    }
    return [...g.values()].sort((a, b) => COMP_ORDER.indexOf(a.league?.type) - COMP_ORDER.indexOf(b.league?.type));
  }, [dayMatches]);

  return (
    <div className="flex flex-col gap-5">
      {error && <ErrorNote>{error}</ErrorNote>}

      <Card>
        <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
          <div className="flex items-center gap-2">
            <button onClick={() => setMonth(m => new Date(m.getFullYear(), m.getMonth() - 1, 1))} className="p-1.5 rounded-lg" style={{ border: `1px solid ${C.line}` }} aria-label="Luna anterioară"><ChevronLeft size={16} /></button>
            <h3 className="text-base font-bold capitalize min-w-[150px] text-center" style={{ color: C.ink, ...font }}>{monthLabel}</h3>
            <button onClick={() => setMonth(m => new Date(m.getFullYear(), m.getMonth() + 1, 1))} className="p-1.5 rounded-lg" style={{ border: `1px solid ${C.line}` }} aria-label="Luna următoare"><ChevronRight size={16} /></button>
            <button onClick={() => { const d = new Date(); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); setSelected(startOfDay(d)); }}
              className="px-2.5 py-1.5 rounded-lg text-xs font-bold" style={{ border: `1px solid ${C.line}`, color: C.ink, ...font }}>Azi</button>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs" style={{ color: C.slate, ...font }}>{shown.length} meciuri în calendar</span>
            <button onClick={load} className="p-1.5 rounded-lg" style={{ border: `1px solid ${C.line}`, color: C.slate }} title="Reîncarcă">
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            </button>
          </div>
        </div>

        {/* Legend doubles as the competition filter. */}
        {types.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-3">
            {types.map(type => {
              const mt = meta(type);
              const off = hidden.has(type);
              const n = matches.filter(m => m.league?.type === type).length;
              return (
                <button key={type} onClick={() => toggle(type)} aria-pressed={!off}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold"
                  style={{ background: off ? C.paper : mt.tint, color: off ? C.mist : mt.accent, border: `1px solid ${off ? C.line : `${mt.accent}55`}`, textDecoration: off ? "line-through" : "none", ...font }}>
                  <span style={{ width: 8, height: 8, borderRadius: 2, background: off ? C.line : mt.accent }} />
                  {mt.label} <span style={{ opacity: 0.7, ...mono }}>{n}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-7 gap-px rounded-lg overflow-hidden" style={{ background: C.line }}>
          {WEEKDAYS.map(d => <div key={d} className="text-center text-[10px] font-bold uppercase py-1.5" style={{ background: "#F7F8F6", color: C.slate, ...font }}>{d}</div>)}
          {cells.map(day => {
            const inMonth = day.getMonth() === month.getMonth();
            const isToday = sameDay(day, today);
            const isSel = sameDay(day, selected);
            const list = byDay.get(dayKey(day)) || [];
            const perType = types.map(type => [type, list.filter(m => m.league?.type === type).length]).filter(([, n]) => n);
            return (
              <div key={day.toISOString()} role="button" tabIndex={0}
                onClick={() => setSelected(startOfDay(day))}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setSelected(startOfDay(day)); }}
                className="min-h-[80px] p-1 flex flex-col gap-0.5 text-left cursor-pointer"
                style={{ background: isSel ? "#FFF8E8" : inMonth ? C.paper : "#FAFBF9", boxShadow: isSel ? `inset 0 0 0 2px ${C.amber}` : "none" }}>
                <span className="text-[11px] font-bold self-end w-5 h-5 flex items-center justify-center rounded-full"
                  style={{ color: isToday ? "#fff" : inMonth ? C.ink : C.mist, background: isToday ? C.turf : "transparent", ...mono }}>
                  {day.getDate()}
                </span>
                {perType.map(([type, n]) => {
                  const mt = meta(type);
                  return (
                    <span key={type} title={`${mt.label}: ${n} ${n === 1 ? "meci" : "meciuri"}`}
                      className="text-[9px] font-bold truncate px-1 py-0.5 rounded-sm"
                      style={{ background: mt.tint, color: mt.accent, borderLeft: `3px solid ${mt.accent}`, ...font }}>
                      {mt.label}{n > 1 ? ` ×${n}` : ""}
                    </span>
                  );
                })}
              </div>
            );
          })}
        </div>
        <p className="text-[11px] mt-2" style={{ color: C.mist, ...font }}>Apasă pe o zi ca să vezi toate meciurile ei. Apasă pe o competiție din legendă ca s-o ascunzi sau s-o arăți.</p>
      </Card>

      <Card>
        <SectionTitle title={selected.toLocaleDateString("ro-RO", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} />
        {groups.length === 0 && (
          <p className="text-sm inline-flex items-center gap-2" style={{ color: C.slate, ...font }}><CalendarDays size={14} /> Niciun meci în această zi.</p>
        )}
        <div className="flex flex-col gap-4">
          {groups.map(({ league, matches: ms }) => {
            const mt = meta(league?.type);
            return (
              <div key={league?.id || "?"}>
                <div className="flex items-center gap-2 mb-1.5">
                  <span style={{ width: 10, height: 10, borderRadius: 2, background: mt.accent }} />
                  {league?.flag && <LeagueFlag flag={league.flag} size={14} />}
                  <span className="text-xs font-bold uppercase tracking-wide" style={{ color: mt.accent, ...font }}>{league?.name || mt.label}</span>
                  {league?.seasonNumber != null && <span className="text-[11px]" style={{ color: C.slate, ...font }}>· Sezonul {league.seasonNumber}</span>}
                  <span className="text-[11px]" style={{ color: C.mist, ...mono }}>{ms.length}</span>
                </div>
                <div className="flex flex-col rounded-lg overflow-hidden" style={{ border: `1px solid ${C.line}` }}>
                  {ms.map(m => (
                    <div key={m.id} className="grid grid-cols-[52px_1fr_auto_1fr_auto] items-center gap-2 px-3 py-2 text-sm" style={{ borderTop: `1px solid ${C.line}`, ...font }}>
                      <span className="text-xs" style={{ color: C.slate, ...mono }}>{new Date(m.scheduledAt).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" })}</span>
                      <span className="flex items-center gap-1.5 justify-end min-w-0">
                        <span className="truncate" style={{ color: C.ink }}>{m.homeTeam?.name || "De stabilit"}</span>
                        {m.homeTeam && <Badge team={normalizeTeam(m.homeTeam)} size={18} />}
                      </span>
                      <span className="text-xs font-bold px-2 text-center min-w-[48px]" style={{ color: C.ink, ...mono }}>
                        {m.status === "PLAYED" ? `${m.homeGoals}–${m.awayGoals}${m.penaltyScore ? ` (p ${m.penaltyScore})` : ""}` : "vs"}
                      </span>
                      <span className="flex items-center gap-1.5 min-w-0">
                        {m.awayTeam && <Badge team={normalizeTeam(m.awayTeam)} size={18} />}
                        <span className="truncate" style={{ color: C.ink }}>{m.awayTeam?.name || "De stabilit"}</span>
                      </span>
                      <span className="flex items-center gap-2 justify-end">
                        <span className="text-[10px] hidden sm:inline" style={{ color: C.mist }}>{roundText(m)}</span>
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-sm"
                          style={{ background: m.status === "LIVE" ? "#F6E1DF" : m.status === "PLAYED" ? "#EEF0ED" : "#E4F1E9", color: m.status === "LIVE" ? C.red : m.status === "PLAYED" ? C.slate : C.turf }}>
                          {STATUS_LABEL[m.status] || m.status}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
