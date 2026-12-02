import { useState, useEffect, useCallback, useRef } from "react";
import { ChevronLeft, ChevronRight, Lock, Paintbrush, Type, Hash, Eraser, Minus, Plus as PlusIcon, Sparkles, Megaphone, Users, Shirt, AlertTriangle, Sticker as StickerIcon, Clock, Zap, Loader2, PaintBucket, Copy, X as XIcon, RotateCcw } from "lucide-react";
import { api, newRequestId, withNetworkRetry } from "./lib/api";
import { C, font, mono, Badge, Pill, Card, PrimaryButton, PositionBadge, positionColor, ErrorNote, normalizeTeam, fmtDate, fmtDateShort, fmtTime, Tabs, TabSwap, COVERS, COMPETITION_META, ScoreBoxes, StickerSprite, STICKERS, FlagIcon, fmtCompact, RESOURCE_ICON, ResourceIcon, FORMATIONS, Loader, Skeleton, SkeletonMatchRow, GridCells, HOME_BLUE, AWAY_RED, isDerbyPair, LivePill } from "./ui.jsx";
import { useI18n } from "./i18n.jsx";
import { useReducedMotion } from "./lib/motion";
import MatchDayLive from "./MatchDay.jsx";
import LiveMatch from "./LiveMatch.jsx";

const OPEN_WINDOW_MS = 3 * 24 * 60 * 60 * 1000; // matches within 3 days are open

const COLOR_SWATCHES = ["#1F6F4A", "#F2A93B", "#C4483C", "#3A5A8C", "#F5F7F2", "#0B1420", "#8C3A3A", "#5C7D2E"];
// Per-cell cash cost — MUST stay in sync with CELL_COST in
// flashleague-backend/src/controllers/matches.controller.js.
const CELL_COST = { color: 10, letter: 30, number: 30, sticker: 100 };

/* How "attacking" each tactical style reads on the 0–1 Stil de atac meter,
   the nod to the reference screenshot's slider. */
const STYLE_OFFENSIVENESS = { OFENSIV: 0.92, POSESIE: 0.7, CONTRAATAC: 0.58, ECHILIBRAT: 0.5, DEFENSIV: 0.16 };
function offensivenessLabel(v, t) {
  if (v >= 0.8) return t("off.veryOffensive");
  if (v >= 0.6) return t("off.offensive");
  if (v >= 0.4) return t("off.balanced");
  if (v >= 0.22) return t("off.cautious");
  return t("off.defensive");
}

/* ---------------------------------------------------------
   CHOREOGRAPHY GRID — shared render for editor + read-only cards
--------------------------------------------------------- */
function ChoreographyCard({ choreography, fresh }) {
  const { t } = useI18n();
  const grid = JSON.parse(choreography.cellsJson);
  const pending = !!choreography.pending;
  return (
    <Card style={{ padding: 14, ...(pending ? { opacity: 0.72 } : {}), ...(fresh ? { boxShadow: `0 0 0 2px ${C.amber}, 0 1px 2px rgba(11,20,32,0.04)` } : {}) }}>
      <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
        <div className="flex items-center gap-1.5 text-sm font-bold" style={{ color: C.ink, ...font }}>
          {choreography.author.nationality && <FlagIcon nationality={choreography.author.nationality} size={13} />}
          {choreography.author.firstName} {choreography.author.lastName}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs" style={{ color: C.slate, ...font }}>{t("comp.lvlAbbr", { n: choreography.author.level })} · {fmtCompact(choreography.cost)} cash</span>
          {pending ? (
            <span className="text-xs font-bold px-2 py-0.5 rounded-sm inline-flex items-center gap-1" style={{ background: "#FCEED2", color: C.amberDeep, ...font }}>
              <Loader2 size={11} className="animate-spin" /> {t("choreo.sending")}
            </span>
          ) : (
            <span className="text-xs font-bold px-2 py-0.5 rounded-sm" style={{ background: "#E4F1E9", color: C.turf, ...mono }}>+{fmtCompact(choreography.influence)} {t("vs.influence").toLowerCase()}</span>
          )}
        </div>
      </div>
      <div style={{ containerType: "inline-size" }}>
        <GridCells grid={grid} fluid />
      </div>
      {choreography.createdAt && !pending && (
        <div className="text-[10px] mt-2" style={{ color: C.mist, ...font }}>{fmtDate(choreography.createdAt)}</div>
      )}
    </Card>
  );
}

function emptyGrid(rows) {
  return Array.from({ length: rows }, () => Array.from({ length: 10 }, () => null));
}

// Last published choreography, kept on this device so it can be repeated.
const LAST_CHOREO_KEY = "flashcup.lastChoreography";
function readLastChoreo() {
  try {
    const v = JSON.parse(localStorage.getItem(LAST_CHOREO_KEY) || "null");
    return v && Array.isArray(v.grid) && v.grid.length >= 1 && v.grid.length <= 10 ? v : null;
  } catch { return null; }
}
function saveLastChoreo(draft) {
  try { localStorage.setItem(LAST_CHOREO_KEY, JSON.stringify(draft)); } catch { /* storage blocked */ }
}
const gridCost = (g) => g.flat().reduce((sum, cell) => sum + (cell ? CELL_COST[cell.type] : 0), 0);

function RowTool({ title, onClick, disabled, children }) {
  return (
    <button onClick={onClick} disabled={disabled} title={title} aria-label={title}
      className="w-6 h-6 rounded-sm flex items-center justify-center shrink-0 disabled:opacity-30 hover:bg-black/8"
      style={{ background: "#EDEEEB", color: C.ink }}>
      {children}
    </button>
  );
}

function ChoreographyEditor({ cash, tokens, onSubmit }) {
  const { t } = useI18n();
  const [rows, setRows] = useState(1);
  const [grid, setGrid] = useState(() => emptyGrid(1));
  const [last, setLast] = useState(readLastChoreo);
  const painting = useRef(false);
  const [tool, setTool] = useState({ type: "color", value: COLOR_SWATCHES[0] });
  const [charInput, setCharInput] = useState("A");
  const [error, setError] = useState("");
  const gridRef = useRef(grid);
  gridRef.current = grid;

  const setRowCount = (n) => {
    n = Math.max(1, Math.min(10, n));
    setRows(n);
    setGrid(g => {
      const next = emptyGrid(n);
      for (let r = 0; r < Math.min(n, g.length); r++) next[r] = g[r];
      return next;
    });
  };

  const paintValue = () => (tool === "erase" ? null : tool);
  const clickCell = (ri, ci) => {
    setGrid(g => {
      if (g[ri]?.[ci] === paintValue()) return g;
      const next = g.map(row => [...row]);
      next[ri][ci] = paintValue();
      return next;
    });
  };

  // Drag-to-paint (mouse and touch): every cell the pointer passes over gets the current tool.
  const cellAt = (e) => {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest?.("[data-cell]");
    if (!el) return null;
    const [ri, ci] = el.getAttribute("data-cell").split("-").map(Number);
    return { ri, ci };
  };
  const onPaintDown = (e) => {
    const c = cellAt(e);
    if (!c) return;
    e.preventDefault();
    painting.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    clickCell(c.ri, c.ci);
  };
  const onPaintMove = (e) => {
    if (!painting.current) return;
    const c = cellAt(e);
    if (c) clickCell(c.ri, c.ci);
  };
  const stopPaint = () => { painting.current = false; };

  // Row / grid shortcuts.
  const fillRow = (ri) => setGrid(g => g.map((row, r) => (r === ri ? row.map(() => paintValue()) : row)));
  const clearRow = (ri) => setGrid(g => g.map((row, r) => (r === ri ? row.map(() => null) : row)));
  const duplicateRow = (ri) => {
    if (rows >= 10) return;
    setGrid(g => [...g.slice(0, ri + 1), [...g[ri]], ...g.slice(ri + 1)]);
    setRows(n => n + 1);
  };
  const fillAll = () => setGrid(g => g.map(row => row.map(() => paintValue())));
  const clearAll = () => setGrid(g => g.map(row => row.map(() => null)));
  const repeatLast = () => {
    if (!last) return;
    setRows(last.grid.length);
    setGrid(last.grid.map(row => [...row]));
  };

  const cost = gridCost(grid);

  const submit = async () => {
    setError("");
    if (cost === 0) { setError(t("choreo.needCell")); return; }
    if (cost > cash) { setError(t("choreo.notEnoughCash", { cost: fmtCompact(cost), avail: fmtCompact(cash) })); return; }
    if (tokens < 1) { setError(t("choreo.needToken")); return; }

    // Optimistic: the parent shows the choreography right away and the editor
    // is cleared for the next one. If the server rejects it, the draft comes
    // back (unless the player has already started a new drawing) with the error.
    const draft = { rows, grid };
    setRows(1);
    setGrid(emptyGrid(1));
    try {
      await onSubmit({ rows: draft.rows, cells: draft.grid, cost });
      saveLastChoreo(draft);
      setLast(draft);
    } catch (e) {
      setError(`${t("choreo.failed")} ${e.message}`);
      if (!gridRef.current.flat().some(Boolean)) {
        setRows(draft.rows);
        setGrid(draft.grid);
      }
    }
  };

  return (
    <Card>
      <h4 className="font-bold uppercase text-xs mb-3 flex items-center gap-1.5" style={{ color: C.ink, ...font }}>
        <Sparkles size={13} color={C.amberDeep} /> {t("choreo.addTitle")}
      </h4>
      {error && <div className="mb-3"><ErrorNote>{error}</ErrorNote></div>}

      <div className="flex flex-wrap items-center gap-4 mb-4">
        <div className="flex items-center gap-2">
          <span className="text-xs" style={{ color: C.slate, ...font }}>{t("choreo.rows")}</span>
          <button onClick={() => setRowCount(rows - 1)} className="w-7 h-7 rounded-sm flex items-center justify-center" style={{ background: "#EDEEEB" }}><Minus size={13} /></button>
          <span className="w-5 text-center font-bold text-sm" style={mono}>{rows}</span>
          <button onClick={() => setRowCount(rows + 1)} className="w-7 h-7 rounded-sm flex items-center justify-center" style={{ background: "#EDEEEB" }}><PlusIcon size={13} /></button>
        </div>

        <div className="flex items-center gap-1.5">
          <Paintbrush size={13} color={C.slate} />
          {COLOR_SWATCHES.map(c => (
            <button key={c} onClick={() => setTool({ type: "color", value: c })}
              className="w-6 h-6 rounded-full shrink-0"
              style={{ background: c, border: tool?.type === "color" && tool.value === c ? `2px solid ${C.ink}` : `1px solid ${C.line}` }} />
          ))}
          <span className="text-[10px]" style={{ color: C.slate, ...font }}>{t("choreo.cashN", { n: 10 })}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <input value={charInput} maxLength={1} onChange={e => setCharInput(e.target.value.slice(-1))}
            className="w-9 px-2 py-1.5 rounded-sm text-sm text-center outline-hidden" style={{ border: `1px solid ${C.line}`, ...mono }} />
          <button onClick={() => setTool({ type: "letter", value: charInput || "A" })}
            className="px-2.5 py-1.5 rounded-sm flex items-center gap-1 text-xs font-bold" style={{ background: tool?.type === "letter" ? C.ink : "#EDEEEB", color: tool?.type === "letter" ? "#fff" : C.ink }}>
            <Type size={12} /> {t("choreo.letter")}
          </button>
          <button onClick={() => setTool({ type: "number", value: charInput || "1" })}
            className="px-2.5 py-1.5 rounded-sm flex items-center gap-1 text-xs font-bold" style={{ background: tool?.type === "number" ? C.ink : "#EDEEEB", color: tool?.type === "number" ? "#fff" : C.ink }}>
            <Hash size={12} /> {t("choreo.number")}
          </button>
          <span className="text-[10px]" style={{ color: C.slate, ...font }}>{t("choreo.cashN", { n: 30 })}</span>
        </div>

        <button onClick={() => setTool("erase")} className="px-2.5 py-1.5 rounded-sm flex items-center gap-1 text-xs font-bold" style={{ background: tool === "erase" ? C.red : "#EDEEEB", color: tool === "erase" ? "#fff" : C.ink }}>
          <Eraser size={12} /> {t("choreo.erase")}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <span className="inline-flex items-center gap-1 text-xs" style={{ color: C.slate, ...font }}><StickerIcon size={13} /> {t("choreo.stickers")}</span>
        {STICKERS.map(s => {
          const on = tool?.type === "sticker" && tool.value === s.key;
          return (
            <button
              key={s.key}
              onClick={() => setTool({ type: "sticker", value: s.key })}
              title={s.label}
              className="relative w-9 h-9 rounded-md overflow-hidden shrink-0 transition-transform hover:scale-105"
              style={{ border: on ? `2px solid ${C.ink}` : `1px solid ${C.line}`, background: "#F1F1F1" }}
            >
              <StickerSprite sticker={s.key} />
            </button>
          );
        })}
        <span className="text-[10px]" style={{ color: C.slate, ...font }}>{t("choreo.cashN", { n: 100 })}</span>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-2">
        <button onClick={fillAll} className="px-2.5 py-1.5 rounded-sm flex items-center gap-1 text-xs font-bold" style={{ background: "#EDEEEB", color: C.ink }}>
          <PaintBucket size={12} /> {t("choreo.fillAll")}
        </button>
        <button onClick={clearAll} className="px-2.5 py-1.5 rounded-sm flex items-center gap-1 text-xs font-bold" style={{ background: "#EDEEEB", color: C.ink }}>
          <XIcon size={12} /> {t("choreo.clearAll")}
        </button>
        {last && (
          <button onClick={repeatLast} className="px-2.5 py-1.5 rounded-sm flex items-center gap-1 text-xs font-bold" style={{ background: "#FCEED2", color: C.amberDeep }}>
            <RotateCcw size={12} /> {t("choreo.repeatLast", { cost: fmtCompact(gridCost(last.grid)) })}
          </button>
        )}
        <span className="text-[10px]" style={{ color: C.slate, ...font }}>{t("choreo.dragHint")}</span>
      </div>

      <div className="overflow-x-auto mb-4">
        <div className="inline-flex items-start gap-2">
          <div onPointerDown={onPaintDown} onPointerMove={onPaintMove} onPointerUp={stopPaint} onPointerCancel={stopPaint} onPointerLeave={stopPaint}
            style={{ touchAction: "none", userSelect: "none" }}>
            <GridCells grid={grid} cellSize={24} onCellClick={() => {}} />
          </div>
          {/* Per-row shortcuts, aligned with the grid rows (24px cells, 2px gaps, 2px padding). */}
          <div className="flex flex-col gap-[2px] pt-[2px]">
            {grid.map((_, ri) => (
              <div key={ri} className="flex items-center gap-1" style={{ height: 24 }}>
                <RowTool title={t("choreo.fillRow")} onClick={() => fillRow(ri)}><PaintBucket size={12} /></RowTool>
                <RowTool title={t("choreo.dupRow")} onClick={() => duplicateRow(ri)} disabled={rows >= 10}><Copy size={12} /></RowTool>
                <RowTool title={t("choreo.clearRow")} onClick={() => clearRow(ri)}><XIcon size={12} /></RowTool>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="text-sm" style={{ color: C.ink, ...font }}>
          {t("choreo.costLine1")} <b style={mono}>{fmtCompact(cost)}</b> cash <span style={{ color: C.slate }}>{t("choreo.costHave", { n: fmtCompact(cash) })}</span>
          <span style={{ color: C.slate }}> · </span>
          <b style={{ ...mono, color: tokens < 1 ? C.red : C.ink }}>1</b> {t("choreo.tokenWord")} <span style={{ color: C.slate }}>{t("choreo.costHave", { n: fmtCompact(tokens) })}</span>
        </div>
        <PrimaryButton onClick={submit} disabled={cost === 0 || cost > cash || tokens < 1}>{t("choreo.publish")}</PrimaryButton>
      </div>
    </Card>
  );
}

/* ---------------------------------------------------------
   TEAM COLUMN — the "add influence" editor is pinned to the top;
   published choreographies stack below it, newest first.
--------------------------------------------------------- */
function TeamChoreographyColumn({ team, choreographies, canAdd, cash, tokens, onSubmit }) {
  const { t } = useI18n();
  const ordered = [...choreographies].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Badge team={team} size={28} />
        <span className="font-bold text-sm" style={{ color: C.ink, ...font }}>{team ? team.name : t("stad.tbd")}</span>
        <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: "#EEF0ED", color: C.slate, ...mono }}>{ordered.length}</span>
      </div>

      {canAdd && <ChoreographyEditor cash={cash} tokens={tokens} onSubmit={onSubmit} />}

      {ordered.length === 0
        ? <span className="text-xs" style={{ color: C.slate, ...font }}>{t("choreo.noneYet")}</span>
        : ordered.map((c, i) => <ChoreographyCard key={c.id} choreography={c} fresh={i === 0 && !c.pending} />)}
    </div>
  );
}

/* ---------------------------------------------------------
   VERSUS PANEL — influence + squad-level face-off. Fixed blue
   (home) vs red (away) split, sized by each team's value.
--------------------------------------------------------- */

function VersusBar({ label, home, away, fmt = fmtCompact }) {
  const total = (home + away) || 1;
  const homePct = Math.max(3, Math.min(97, (home / total) * 100));
  const lead = home === away ? null : home > away ? "home" : "away";
  const num = (v, side) => (
    <span
      className="text-2xl font-bold tabular-nums"
      style={{ ...mono, color: side === "home" ? HOME_BLUE : AWAY_RED, opacity: lead && lead !== side ? 0.5 : 1 }}
    >
      {fmt(v)}
    </span>
  );
  return (
    <div>
      <div className="flex items-end justify-between mb-1.5">
        {num(home, "home")}
        <span className="text-[10px] uppercase tracking-[0.28em] pb-1" style={{ color: C.slate, ...font }}>{label}</span>
        {num(away, "away")}
      </div>
      <div className="relative h-3 rounded-full overflow-hidden" style={{ background: "#EDEFEA" }}>
        <div className="absolute inset-y-0 left-0 transition-all" style={{ width: `${homePct}%`, background: `linear-gradient(90deg, ${HOME_BLUE}, ${HOME_BLUE}CC)` }} />
        <div className="absolute inset-y-0 right-0 transition-all" style={{ width: `${100 - homePct}%`, background: `linear-gradient(90deg, ${AWAY_RED}CC, ${AWAY_RED})` }} />
        <div className="absolute inset-y-0" style={{ left: `${homePct}%`, width: 3, marginLeft: -1.5, background: "#fff", boxShadow: "0 0 3px rgba(0,0,0,0.25)" }} />
      </div>
    </div>
  );
}

function VersusPanel({ homeTeam, awayTeam, homeInfluence, awayInfluence, homeLevel, awayLevel, onOpenClub }) {
  const { t } = useI18n();
  return (
    <div className="rounded-xl p-5 flex flex-col gap-5 bg-white" style={{ border: `1px solid ${C.line}`, boxShadow: "0 1px 2px rgba(11,20,32,0.04)" }}>
      <div className="flex items-center justify-between gap-3">
        <button onClick={() => homeTeam && onOpenClub?.(homeTeam.id)} disabled={!homeTeam || !onOpenClub} className="flex items-center gap-2 min-w-0 disabled:cursor-default">
          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: HOME_BLUE }} />
          <Badge team={homeTeam} size={28} />
          <span className="font-bold text-sm truncate hover:underline" style={{ color: C.ink, ...font }}>{homeTeam ? homeTeam.name : t("stad.tbd")}</span>
        </button>
        <span className="text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full shrink-0" style={{ background: "#F1F3F0", color: C.slate, ...font }}>{t("stad.vsLabel")}</span>
        <button onClick={() => awayTeam && onOpenClub?.(awayTeam.id)} disabled={!awayTeam || !onOpenClub} className="flex items-center gap-2 min-w-0 justify-end disabled:cursor-default">
          <span className="font-bold text-sm truncate text-right hover:underline" style={{ color: C.ink, ...font }}>{awayTeam ? awayTeam.name : t("stad.tbd")}</span>
          <Badge team={awayTeam} size={28} />
          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: AWAY_RED }} />
        </button>
      </div>
      <VersusBar label={t("vs.influence")} home={homeInfluence} away={awayInfluence} />
      <VersusBar label={t("vs.totalLevel")} home={homeLevel} away={awayLevel} />
    </div>
  );
}

/* ---------------------------------------------------------
   STADIUM TABS — pill strip, light theme
--------------------------------------------------------- */
function StadiumTabs({ tabs, active, onChange }) {
  return (
    <div className="flex gap-1.5 flex-wrap">
      {tabs.map(t => {
        const on = active === t.id;
        const Icon = t.icon;
        return (
          <button
            key={t.id}
            onClick={() => onChange(t.id)}
            className="px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wide inline-flex items-center gap-1.5 transition-colors"
            style={{
              background: on ? C.ink : "#FFFFFF",
              color: on ? C.chalk : C.slate,
              border: `1px solid ${on ? C.ink : C.line}`,
              ...font,
            }}
          >
            {Icon && <Icon size={13} />} {t.label}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------
   INFLUENȚĂ TAB — who bankrolled the crowd, ranked per team
--------------------------------------------------------- */
function aggregateAuthors(choreos) {
  const map = new Map();
  for (const c of choreos) {
    const cur = map.get(c.author.id) || { author: c.author, teamId: c.teamId, influence: 0, cost: 0, count: 0 };
    cur.influence += c.influence;
    cur.cost += c.cost;
    cur.count += 1;
    map.set(c.author.id, cur);
  }
  return [...map.values()].sort((a, b) => b.influence - a.influence);
}

function InfluenceContributorColumn({ team, rows }) {
  const { t } = useI18n();
  const totalInfluence = rows.reduce((s, r) => s + r.influence, 0);
  const max = rows[0]?.influence || 1;
  return (
    <Card style={{ padding: 16 }}>
      <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
        <div className="flex items-center gap-2">
          <Badge team={team} size={26} />
          <span className="font-bold text-sm" style={{ color: C.ink, ...font }}>{team ? team.name : "TBD"}</span>
        </div>
        <div className="text-right">
          <div className="text-lg font-bold" style={{ ...mono, color: C.turf }}>+{fmtCompact(totalInfluence)}</div>
          <div className="text-[10px] uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("inf.contributors", { n: rows.length })}</div>
        </div>
      </div>
      {rows.length === 0 && <span className="text-xs" style={{ color: C.slate, ...font }}>{t("inf.noneAdded")}</span>}
      <div className="flex flex-col gap-2.5">
        {rows.map((r, i) => (
          <div key={r.author.id} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-5 text-center text-xs font-bold" style={{ ...mono, color: i === 0 ? C.amberDeep : C.slate }}>{i + 1}</span>
                {r.author.nationality && <FlagIcon nationality={r.author.nationality} size={13} />}
                <span className="text-sm font-semibold truncate" style={{ color: C.ink, ...font }}>{r.author.firstName} {r.author.lastName}</span>
                <span className="text-[10px] shrink-0" style={{ color: C.slate, ...font }}>{t("stad.lvlAbbr", { n: r.author.level })}</span>
              </div>
              <span className="text-xs font-bold px-2 py-0.5 rounded-sm shrink-0" style={{ background: "#E4F1E9", color: C.turf, ...mono }}>+{fmtCompact(r.influence)}</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: C.line }}>
                <div className="h-full rounded-full" style={{ width: `${Math.max(6, (r.influence / max) * 100)}%`, background: i === 0 ? C.amber : C.turf }} />
              </div>
              <span className="text-[10px]" style={{ color: C.mist, ...font }}>{t("inf.rowMeta", { n: r.count, cost: fmtCompact(r.cost) })}</span>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function InfluenceAuthorsTab({ match, homeTeam, awayTeam }) {
  const { t } = useI18n();
  const all = match.choreographies || [];
  const home = aggregateAuthors(all.filter(c => c.teamId === match.homeTeamId));
  const away = aggregateAuthors(all.filter(c => c.teamId === match.awayTeamId));
  if (all.length === 0) {
    return <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("inf.noneAddedMatch")}</p></Card>;
  }
  return (
    <div className="grid md:grid-cols-2 gap-5">
      <InfluenceContributorColumn team={homeTeam} rows={home} />
      <InfluenceContributorColumn team={awayTeam} rows={away} />
    </div>
  );
}

/* ---------------------------------------------------------
   PRIMUL 11 TAB — read-only pitch + tactics per team,
   inspired by the reference match screenshot
--------------------------------------------------------- */
function StilDeAtacMeter({ style }) {
  const { t } = useI18n();
  const v = STYLE_OFFENSIVENESS[style] ?? 0.5;
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-[10px] uppercase tracking-widest" style={{ color: C.slate, ...font }}>{t("stad.atkStyle")}</span>
        <span className="text-[10px] font-bold uppercase" style={{ color: C.ink, ...font }}>{offensivenessLabel(v, t)}</span>
      </div>
      <div className="relative h-2 rounded-full" style={{ background: `linear-gradient(90deg, ${C.slate}, ${C.amber}, ${C.red})` }}>
        <div
          className="absolute top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full"
          style={{ left: `calc(${v * 100}% - 7px)`, background: C.chalk, border: `2px solid ${C.ink}`, boxShadow: "0 1px 4px rgba(0,0,0,0.3)" }}
        />
      </div>
    </div>
  );
}

function LineupPitch({ team, lineup, side }) {
  const { t } = useI18n();
  const color = team?.color || (side === "home" ? C.turf : C.red);
  if (!lineup) {
    return (
      <Card style={{ padding: 16 }}>
        <div className="flex items-center gap-2 mb-3">
          <Badge team={team} size={26} />
          <span className="font-bold text-sm" style={{ color: C.ink, ...font }}>{team ? team.name : "TBD"}</span>
        </div>
        <p className="text-sm" style={{ color: C.slate, ...font }}>{t("stad.noFormation")}</p>
      </Card>
    );
  }

  let cursor = 0;
  const rows = FORMATIONS[lineup.formation].map(row => {
    const r = row.map((pos, i) => ({ pos, slot: lineup.slots[cursor + i] }));
    cursor += row.length;
    return r;
  });

  return (
    <Card style={{ padding: 16 }}>
      <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Badge team={team} size={26} />
          <span className="font-bold text-sm" style={{ color: C.ink, ...font }}>{team ? team.name : "TBD"}</span>
        </div>
        <span className="text-xs font-bold px-2 py-0.5 rounded-sm" style={{ background: C.ink, color: C.chalk, ...mono }}>{lineup.formation}</span>
      </div>

      <div
        className="relative w-full rounded-xl flex flex-col-reverse justify-around py-3 mb-4"
        style={{ background: `linear-gradient(180deg, ${C.pitch}, ${C.pitchDeep})`, aspectRatio: "3 / 4" }}
      >
        <div className="absolute inset-0 pointer-events-none rounded-xl" style={{ border: "2px solid rgba(255,255,255,0.18)", margin: 12 }} />
        <div className="absolute left-1/2 -translate-x-1/2 rounded-full pointer-events-none" style={{ width: "34%", aspectRatio: "1", border: "2px solid rgba(255,255,255,0.14)", top: "50%", marginTop: "-17%" }} />
        {rows.map((row, ri) => (
          <div key={ri} className="relative flex justify-center gap-2.5 flex-wrap px-3">
            {row.map(({ pos, slot }, i) => {
              const p = slot?.player;
              const mismatch = p && p.position !== pos;
              return (
                <div key={i} className="flex flex-col items-center gap-0.5" style={{ width: 52 }}>
                  <div className="relative w-8 h-8 rounded-full flex items-center justify-center" style={{ background: "rgba(255,255,255,0.14)" }}>
                    <Shirt size={17} color={p ? positionColor(pos).bg : "rgba(255,255,255,0.4)"} strokeWidth={2.3} />
                    {p && p.id === lineup.captainId && (
                      <span className="absolute -top-1 -left-1 w-3.5 h-3.5 rounded-full flex items-center justify-center text-[8px] font-bold" style={{ background: C.chalk, color: C.ink, ...mono }} title={t("lu.captain")}>C</span>
                    )}
                    {mismatch && (
                      <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full flex items-center justify-center" style={{ background: C.amber }} title={t("stad.outOfPosition")}>
                        <AlertTriangle size={8} color={C.ink} strokeWidth={3} />
                      </span>
                    )}
                  </div>
                  {p ? (
                    <>
                      <span className="text-[9px] font-bold text-center leading-tight" style={{ color: C.chalk, ...font }}>{p.lastName}</span>
                      <span className="flex items-center gap-0.5">
                        <PositionBadge pos={pos} size="xs" />
                        {mismatch && <PositionBadge pos={p.position} size="xs" />}
                      </span>
                      <span className="text-[8px]" style={{ color: C.amber, ...mono }}>{t("stad.lvlAbbr", { n: p.level })}</span>
                    </>
                  ) : (
                    <PositionBadge pos={pos} size="xs" />
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2 mb-3">
        {[
          [t("tac.lblStyle"), t("tac.style." + lineup.style) === "tac.style." + lineup.style ? lineup.style : t("tac.style." + lineup.style)],
          [t("tac.lblMarking"), t("tac.mark." + lineup.marking) === "tac.mark." + lineup.marking ? lineup.marking : t("tac.mark." + lineup.marking)],
          [t("tac.lblPressing"), t("tac.press." + lineup.pressing) === "tac.press." + lineup.pressing ? lineup.pressing : t("tac.press." + lineup.pressing)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg px-2 py-1.5 text-center" style={{ background: "#F5F7F2" }}>
            <div className="text-[9px] uppercase tracking-widest" style={{ color: C.slate, ...font }}>{k}</div>
            <div className="text-xs font-bold" style={{ color: C.ink, ...font }}>{v}</div>
          </div>
        ))}
      </div>

      <StilDeAtacMeter style={lineup.style} />
    </Card>
  );
}

function LineupsTab({ match, homeTeam, awayTeam }) {
  if (!match.homeLineup && !match.awayLineup) {
    return <Card><p className="text-sm" style={{ color: C.slate, ...font }}>Niciuna dintre echipe nu are un prim 11 salvat.</p></Card>;
  }
  return (
    <div className="grid md:grid-cols-2 gap-5">
      <LineupPitch team={homeTeam} lineup={match.homeLineup} side="home" />
      <LineupPitch team={awayTeam} lineup={match.awayLineup} side="away" />
    </div>
  );
}

/* ---------------------------------------------------------
   STADIUM — full match panel, set against the pitch backdrop
--------------------------------------------------------- */
export default function Stadium({ matchId, user, isAdmin, onBack, onUserChanged, onUserPatch, onOpenClub }) {
  const { t } = useI18n();
  const reducedMotion = useReducedMotion();
  const [match, setMatch] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [simBusy, setSimBusy] = useState(false);
  const [tab, setTab] = useState("coregrafii");
  // Choreographies shown optimistically while their POST is in flight.
  const [pendingChoreos, setPendingChoreos] = useState([]);
  const inFlight = useRef(0);

  const load = useCallback(() => {
    api.getMatch(matchId).then(({ match }) => setMatch(match)).catch(e => setError(e.message)).finally(() => setLoading(false));
  }, [matchId]);

  useEffect(() => { load(); }, [load]);

  /**
   * Optimistic choreography submit (slow-network UX): the card and the wallet
   * change appear instantly; the server answer either confirms it (the card is
   * swapped for the stored one) or rolls everything back and rejects, so the
   * editor can show the error and restore the draft. Network failures are
   * retried — safe, because the clientRequestId makes the POST idempotent.
   */
  const submitChoreography = async ({ rows, cells, cost }) => {
    const clientRequestId = newRequestId();
    const temp = {
      id: `pending-${clientRequestId}`,
      pending: true,
      teamId: user.teamId,
      rows,
      cost,
      influence: null,
      cellsJson: JSON.stringify(cells),
      createdAt: new Date().toISOString(),
      author: { id: user.id, firstName: user.firstName, lastName: user.lastName, level: user.level, nationality: user.nationality },
    };
    setPendingChoreos(list => [...list, temp]);
    onUserPatch?.(u => ({ cash: u.cash - cost, tokens: u.tokens - 1 }));
    inFlight.current += 1;
    try {
      const res = await withNetworkRetry(() => api.addChoreography(matchId, { rows, cells, clientRequestId }));
      setMatch(m => (m ? { ...m, choreographies: [...(m.choreographies || []).filter(c => c.id !== res.choreography.id), res.choreography] } : m));
    } catch (e) {
      onUserPatch?.(u => ({ cash: u.cash + cost, tokens: u.tokens + 1 }));
      throw e;
    } finally {
      setPendingChoreos(list => list.filter(c => c.id !== temp.id));
      inFlight.current -= 1;
      // Once nothing is in flight, re-sync wallet + match totals from the server.
      if (inFlight.current === 0) { load(); onUserChanged?.(); }
    }
  };

  const simulate = async () => {
    setSimBusy(true); setError("");
    try {
      await api.simulateMatch(matchId);
      load();
    } catch (e) { setError(e.message); } finally { setSimBusy(false); }
  };

  if (loading) return <Loader full label={t("stad.loading")} />;
  if (!match) return <ErrorNote>{error || t("stad.notFound")}</ErrorNote>;

  const homeTeam = normalizeTeam(match.homeTeam);
  const awayTeam = normalizeTeam(match.awayTeam);
  const played = match.status === "PLAYED";
  const now = Date.now();
  const withinWindow = new Date(match.scheduledAt).getTime() - now <= OPEN_WINDOW_MS;
  const locked = !played && !withinWindow;
  // Live broadcast: the match is LIVE, or its kickoff has passed and the
  // worker is about to start it (LiveMatch polls and reloads when it does).
  const kickoffPending = match.status === "SCHEDULED" && !!match.homeTeamId && !!match.awayTeamId
    && new Date(match.scheduledAt).getTime() <= now;
  const broadcasting = match.status === "LIVE" || kickoffPending;
  const choreoOpen = match.status === "SCHEDULED" && !kickoffPending && !locked;

  const allChoreo = [...(match.choreographies || []), ...pendingChoreos];
  const homeChoreo = allChoreo.filter(c => c.teamId === match.homeTeamId);
  const awayChoreo = allChoreo.filter(c => c.teamId === match.awayTeamId);
  const canAddHome = choreoOpen && user.teamId === match.homeTeamId;
  const canAddAway = choreoOpen && user.teamId === match.awayTeamId;

  const tabs = [
    { id: "coregrafii", label: t("stad.tabChoreo"), icon: Sparkles },
    { id: "influenta", label: t("stad.tabInfluence"), icon: Megaphone },
    { id: "primul11", label: t("stad.tabXI"), icon: Users },
  ];

  return (
    <div
      className="rounded-2xl p-4 md:p-6 flex flex-col gap-6"
      style={{
        background:
          "repeating-linear-gradient(90deg, rgba(31,111,74,0.045) 0 56px, rgba(31,111,74,0.075) 56px 112px), " +
          "linear-gradient(180deg, #F4F7F2 0%, #E8EFE7 100%)",
        border: `1px solid ${C.line}`,
      }}
    >
      <button onClick={onBack} className="flex items-center gap-1.5 text-sm font-bold uppercase self-start" style={{ color: C.slate, ...font }}>
        <ChevronLeft size={16} /> {t("stad.back")}
      </button>

      {error && <ErrorNote>{error}</ErrorNote>}

      {/* Match header — pre-kickoff VS face-off, or the full Match Day Live
          replay once the match has been played (see matchService.js: a
          match resolves instantly at kickoff, so "played" already means
          "fully known" — MatchDayLive scripts a replay of that result). */}
      {broadcasting ? (
        <div className="flex flex-col gap-3">
          <LiveMatch
            match={match} homeTeam={homeTeam} awayTeam={awayTeam} user={user}
            homeChoreo={homeChoreo} awayChoreo={awayChoreo}
            onFinished={load} onUserPatch={onUserPatch}
          />
          {isAdmin && match.status === "LIVE" && (
            <div><PrimaryButton onClick={simulate} disabled={simBusy}>{simBusy ? t("stad.simulating") : t("live.adminFinish")}</PrimaryButton></div>
          )}
        </div>
      ) : !played ? (
        <div className="relative rounded-xl overflow-hidden" style={{ boxShadow: "0 8px 24px rgba(11,20,32,0.18)" }}>
          <div
            className="absolute inset-0"
            style={{
              backgroundImage: `linear-gradient(180deg, rgba(11,20,32,0.72), rgba(11,20,32,0.82)), url(${COVERS.stadion})`,
              backgroundSize: "cover",
              backgroundPosition: "center",
            }}
          />
          {!reducedMotion && (
            <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
              <div className="fl-anim-drift absolute rounded-full" style={{ width: 300, height: 300, left: "-10%", top: "-30%", background: `radial-gradient(circle, ${HOME_BLUE}2E, transparent 70%)`, filter: "blur(28px)" }} />
              <div className="fl-anim-drift absolute rounded-full" style={{ width: 300, height: 300, right: "-10%", top: "0%", background: `radial-gradient(circle, ${AWAY_RED}26, transparent 70%)`, filter: "blur(28px)", animationDelay: "-7s" }} />
            </div>
          )}
          <div className="relative z-10 p-6">
            <div className="flex items-center justify-center gap-8 py-2">
              <button
                onClick={() => homeTeam && onOpenClub?.(homeTeam.id)}
                disabled={!homeTeam || !onOpenClub}
                className="flex flex-col items-center gap-2 disabled:cursor-default"
              >
                <Badge team={homeTeam} size={56} />
                <span className="font-bold text-sm text-center hover:underline" style={{ color: C.chalk, ...font }}>{homeTeam ? homeTeam.name : "TBD"}</span>
              </button>
              <div className="flex flex-col items-center gap-1">
                <div className="text-4xl font-bold" style={{ ...mono, color: C.chalk }}>vs</div>
                <span className="text-xs" style={{ color: "rgba(245,247,242,0.7)", ...font }}>{fmtDate(match.scheduledAt)}</span>
                <Pill tone={locked ? "slate" : "amber"}>{locked ? t("stad.badgeLocked") : t("stad.badgeOpen")}</Pill>
                {match.isDerby && <Pill tone="red">{t("derby.badge")}</Pill>}
              </div>
              <button
                onClick={() => awayTeam && onOpenClub?.(awayTeam.id)}
                disabled={!awayTeam || !onOpenClub}
                className="flex flex-col items-center gap-2 disabled:cursor-default"
              >
                <Badge team={awayTeam} size={56} />
                <span className="font-bold text-sm text-center hover:underline" style={{ color: C.chalk, ...font }}>{awayTeam ? awayTeam.name : "TBD"}</span>
              </button>
            </div>

            {isAdmin && match.homeTeamId && match.awayTeamId && (
              <div className="mt-4 pt-4" style={{ borderTop: "1px solid rgba(255,255,255,0.15)" }}>
                <PrimaryButton onClick={simulate} disabled={simBusy}>{simBusy ? t("stad.simulating") : t("stad.simulateAdmin")}</PrimaryButton>
              </div>
            )}
          </div>
        </div>
      ) : (
        <MatchDayLive match={match} homeTeam={homeTeam} awayTeam={awayTeam} />
      )}

      {!played && !broadcasting && (
        <VersusPanel
          homeTeam={homeTeam} awayTeam={awayTeam}
          homeInfluence={match.homeInfluence} awayInfluence={match.awayInfluence}
          homeLevel={match.homeTotalLevel} awayLevel={match.awayTotalLevel}
          onOpenClub={onOpenClub}
        />
      )}

      {locked && !played && (
        <Card>
          <div className="flex items-center gap-2">
            <Lock size={16} color={C.slate} />
            <p className="text-sm" style={{ color: C.slate, ...font }}>
              {t("stad.lockedNote", { date: fmtDateShort(match.scheduledAt) })}
            </p>
          </div>
        </Card>
      )}

      <StadiumTabs tabs={tabs} active={tab} onChange={setTab} />

      <TabSwap k={tab} className="flex flex-col gap-6">
      {tab === "coregrafii" && (
        <div className="grid md:grid-cols-2 gap-6">
          <TeamChoreographyColumn
            team={homeTeam} choreographies={homeChoreo} canAdd={canAddHome}
            cash={user.cash} tokens={user.tokens} onSubmit={submitChoreography}
          />
          <TeamChoreographyColumn
            team={awayTeam} choreographies={awayChoreo} canAdd={canAddAway}
            cash={user.cash} tokens={user.tokens} onSubmit={submitChoreography}
          />
        </div>
      )}

      {tab === "influenta" && <InfluenceAuthorsTab match={match} homeTeam={homeTeam} awayTeam={awayTeam} />}

      {tab === "primul11" && <LineupsTab match={match} homeTeam={homeTeam} awayTeam={awayTeam} />}
      </TabSwap>
    </div>
  );
}

/* ---------------------------------------------------------
   PLAYER MATCHES — the "Meciuri" screen for player/manager roles.
   Only their team's fixtures (league + its cups), grouped by
   calendar day (matches sharing a day sit side by side), never
   by matchday. Three tabs: Jucate / Deschise (open now) / Toate.
   A compact header previews the next fixture with a shortcut
   straight into the stadium choreography editor.
--------------------------------------------------------- */

const DAY_MS = 24 * 60 * 60 * 1000;

function dayKey(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}
function fmtDayLabel(iso) {
  const now = new Date();
  const k = dayKey(iso);
  if (k === dayKey(now)) return "Azi";
  if (k === dayKey(new Date(now.getTime() + DAY_MS))) return "Mâine";
  if (k === dayKey(new Date(now.getTime() - DAY_MS))) return "Ieri";
  const s = new Date(iso).toLocaleDateString("ro-RO", { weekday: "long", day: "numeric", month: "long" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
/** A fixture is "open" once it's within the choreography window (or played). */
const isMatchOpen = (m) =>
  m.status === "PLAYED" ||
  new Date(m.scheduledAt).getTime() - Date.now() <= OPEN_WINDOW_MS;

/** Level in a small framed chip with the level icon — sits at the outer end of
 *  a team name, roughly half the name's height. */
function LevelChip({ n }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-sm shrink-0 leading-none"
      style={{ height: 21, padding: "0 6px", border: `1px solid ${C.amber}80`, background: `${C.amber}22` }}
      title={`Nivel ${n}`}
    >
      <ResourceIcon cell={RESOURCE_ICON.LEVEL} size={13} />
      <span className="text-[12px] font-bold tabular-nums" style={{ color: C.amber, ...mono }}>{n}</span>
    </span>
  );
}

/** [lvl name crest] · [center glyph] · [crest name lvl] — the trio centred as
 *  one group. Level chips (preview only) sit on the outer flank of each team,
 *  mirrored. When `onTeamClick` is given each team side becomes its own link
 *  (crest + name) that stops propagation, so a clickable card can still route
 *  the teams to their club page. */
function FixtureRow({ home, away, center, crest = 42, homeLevel = null, awayLevel = null, onTeamClick }) {
  const { t } = useI18n();
  const nm = (team) => team?.name || t("stad.tbd");
  const side = (team, chip, isHome) => {
    const cls = `min-w-0 flex items-center gap-2 ${isHome ? "flex-row-reverse" : ""}`;
    const inner = (
      <>
        <Badge team={team} size={crest} />
        <span className="truncate text-sm font-bold uppercase tracking-wide" style={{ color: C.chalk, ...font }}>{nm(team)}</span>
        {chip}
      </>
    );
    return onTeamClick && team?.id ? (
      <button
        type="button"
        className={`${cls} cursor-pointer transition-opacity hover:opacity-70`}
        onClick={(e) => { e.stopPropagation(); onTeamClick(team.id); }}
      >
        {inner}
      </button>
    ) : (
      <div className={cls}>{inner}</div>
    );
  };
  return (
    <div className="flex items-center justify-center gap-3 md:gap-4">
      {side(home, homeLevel != null && <LevelChip n={homeLevel} />, true)}
      {center}
      {side(away, awayLevel != null && <LevelChip n={awayLevel} />, false)}
    </div>
  );
}

/** VS glyph for a scheduled fixture / score plate for a played one. */
function MatchCenter({ m, played }) {
  if (played) {
    return (
      <div className="flex flex-col items-center gap-1 shrink-0">
        <ScoreBoxes home={m.homeGoals} away={m.awayGoals} size={30} />
        {m.penaltyScore && (
          <span className="text-[9px] uppercase tracking-wide" style={{ color: C.mist, ...mono }}>pen. {m.penaltyScore}</span>
        )}
      </div>
    );
  }
  return (
    <div
      className="shrink-0 flex items-center justify-center rounded-lg"
      style={{ width: 34, height: 34, background: `${C.amber}1F`, border: `1px solid ${C.amber}66` }}
    >
      <span className="text-[11px] font-black tracking-wider" style={{ color: C.amber, ...font }}>VS</span>
    </div>
  );
}

/** Fantasy-styled fixture card. The whole card links to the match (stadium /
 *  report); the two team sides link to their club page instead. */
function MatchCard({ m, onOpenMatch, onOpenClub }) {
  const { t } = useI18n();
  const meta = COMPETITION_META[m._comp] || COMPETITION_META.LIGA;
  const compLabel = COMPETITION_META[m._comp] ? t(`comp.${m._comp}`) : t("comp.LIGA");
  const played = m.status === "PLAYED";
  const open = isMatchOpen(m);
  const home = normalizeTeam(m.homeTeam);
  const away = normalizeTeam(m.awayTeam);
  const hi = m.homeInfluence || 0;
  const ai = m.awayInfluence || 0;
  const totInf = hi + ai;
  const opensDate = new Date(new Date(m.scheduledAt).getTime() - OPEN_WINDOW_MS);
  const go = () => onOpenMatch(m.id);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={go}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } }}
      className="group relative rounded-xl overflow-hidden cursor-pointer transition-transform hover:-translate-y-px focus:outline-hidden"
      style={{ background: C.ink, border: `1px solid ${meta.accent}44`, boxShadow: "0 6px 20px rgba(11,20,32,0.22)" }}
    >
      <div className="absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(120% 100% at 0% 0%, ${meta.accent}3D, transparent 55%)` }} />
      <div className="absolute inset-0 pointer-events-none" style={{ background: "linear-gradient(115deg, transparent 42%, rgba(255,255,255,0.05) 50%, transparent 58%)" }} />
      <div className="absolute left-0 inset-y-0 w-[3px]" style={{ background: meta.accent, boxShadow: `0 0 14px ${meta.accent}` }} />
      <div
        className="absolute inset-0 pointer-events-none opacity-0 group-hover:opacity-100 group-focus:opacity-100 transition-opacity"
        style={{ background: `${meta.accent}12`, boxShadow: `inset 0 0 0 1px ${meta.accent}` }}
      />

      <div className="relative px-4 py-3 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-sm shrink-0" style={{ background: meta.accent, color: "#fff", ...font }}>
              {compLabel}
            </span>
            {isDerbyPair(m.homeTeam, m.awayTeam) && (
              <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-sm shrink-0" style={{ background: C.red, color: "#fff", ...font }} title={t("derby.badge")}>Derby</span>
            )}
            {m.bracketRound && (
              <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-sm shrink-0" style={{ background: "rgba(255,255,255,0.10)", color: C.chalk, ...font }}>
                {t(`bracket.${m.bracketRound}`)}
              </span>
            )}
          </div>
          <span className="text-[9px] font-bold uppercase tracking-widest shrink-0 inline-flex items-center gap-1" style={{ color: open && !played ? C.amber : C.mist, ...font }}>
            {m.status === "LIVE"
              ? <LivePill small />
              : played
              ? t("pm.tabPlayed")
              : open
                ? <><Zap size={10} /> {t("pm.openNow")}</>
                : <><Lock size={10} /> {t("pm.opensOn", { date: fmtDateShort(opensDate) })}</>}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="shrink-0 inline-flex items-center gap-1.5 text-xs w-[52px]" style={{ color: C.mist, ...mono }}>
            <Clock size={12} /> {fmtTime(m.scheduledAt)}
          </span>
          <div className="flex-1 min-w-0">
            <FixtureRow home={home} away={away} onTeamClick={onOpenClub} center={<MatchCenter m={m} played={played} />} />
          </div>
          <ChevronRight size={18} className="shrink-0 opacity-40 group-hover:opacity-80 transition-opacity" color={C.mist} />
        </div>

        {!played && totInf > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-[9px] font-bold uppercase tracking-widest shrink-0" style={{ color: C.amber, ...mono }}>+{fmtCompact(hi)}</span>
            <div className="flex-1 h-1.5 rounded-full overflow-hidden flex" style={{ background: "rgba(255,255,255,0.08)" }}>
              <div style={{ width: `${(hi / totInf) * 100}%`, background: C.amber }} />
              <div style={{ width: `${(ai / totInf) * 100}%`, background: "#5C7D9E" }} />
            </div>
            <span className="text-[9px] font-bold uppercase tracking-widest shrink-0" style={{ color: "#8FB2D4", ...mono }}>+{fmtCompact(ai)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

/** Compact header preview of the next fixture — crests, kickoff, squad levels,
 *  crowd influence, and a shortcut into the choreography editor. */
function NextMatchPreview({ fixture, onOpenMatch }) {
  const { t } = useI18n();
  const [rich, setRich] = useState(null);

  useEffect(() => {
    setRich(null);
    if (!fixture?.id) return;
    let alive = true;
    api.getMatch(fixture.id).then(({ match }) => { if (alive) setRich(match); }).catch(() => {});
    return () => { alive = false; };
  }, [fixture?.id]);

  const m = rich || fixture;
  const home = normalizeTeam(m.homeTeam);
  const away = normalizeTeam(m.awayTeam);
  const open = isMatchOpen(m);
  const hl = rich ? rich.homeTotalLevel : null;
  const al = rich ? rich.awayTotalLevel : null;
  const hi = m.homeInfluence || 0;
  const ai = m.awayInfluence || 0;

  return (
    <div className="rounded-lg px-3.5 py-3 flex flex-col gap-2.5" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.10)" }}>
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-widest inline-flex items-center gap-1.5" style={{ color: C.mist, ...font }}>
          <Sparkles size={11} color={C.amber} /> {t("pm.nextMatch")}
        </span>
        <span className="text-[10px] uppercase tracking-widest" style={{ color: C.amber, ...mono }}>{fmtDate(m.scheduledAt)}</span>
      </div>

      <FixtureRow
        home={home}
        away={away}
        crest={40}
        homeLevel={hl}
        awayLevel={al}
        center={
          <div className="shrink-0 flex items-center justify-center rounded-lg" style={{ width: 32, height: 32, background: `${C.amber}1F`, border: `1px solid ${C.amber}66` }}>
            <span className="text-[10px] font-black tracking-wider" style={{ color: C.amber, ...font }}>VS</span>
          </div>
        }
      />

      <div className="flex items-center gap-2.5">
        <span className="text-[11px] font-bold tabular-nums shrink-0" style={{ color: C.amber, ...mono }}>+{fmtCompact(hi)}</span>
        <div className="flex-1 h-2 rounded-full overflow-hidden flex" style={{ background: "rgba(255,255,255,0.08)" }}>
          <div style={{ width: `${hi + ai > 0 ? (hi / (hi + ai)) * 100 : 50}%`, background: C.amber }} />
          <div style={{ width: `${hi + ai > 0 ? (ai / (hi + ai)) * 100 : 50}%`, background: "#5C7D9E" }} />
        </div>
        <span className="text-[11px] font-bold tabular-nums shrink-0" style={{ color: "#8FB2D4", ...mono }}>+{fmtCompact(ai)}</span>
      </div>

      <div className="flex items-center justify-between gap-3 pt-0.5">
        <span className="text-[9px] font-bold uppercase tracking-[0.2em]" style={{ color: C.mist, ...font }}>
          {t("vs.influence")}
          {!open && <span style={{ color: "rgba(245,247,242,0.5)" }}> · {t("pm.opensOn", { date: fmtDateShort(new Date(new Date(m.scheduledAt).getTime() - OPEN_WINDOW_MS)) })}</span>}
        </span>
        <button
          onClick={() => onOpenMatch(m.id)}
          className="px-3.5 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wide inline-flex items-center gap-1.5 transition-opacity hover:opacity-90"
          style={{ background: C.amber, color: C.ink, ...font }}
        >
          <Sparkles size={12} /> {t("pm.addChoreo")}
        </button>
      </div>
    </div>
  );
}

export function PlayerMatches({ team, onOpenMatch, onOpenClub }) {
  const { t } = useI18n();
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("deschise");

  // Every match of the team this season, in every competition — league,
  // national cup, continental cups and both supercups (GET /teams/:id/matches).
  useEffect(() => {
    if (!team?.id) { setLoading(false); return; }
    setLoading(true);
    api.getTeamMatches(team.id)
      .then(({ matches }) => setMatches(matches.map(m => ({ ...m, _comp: m.league?.type || "LIGA" }))))
      .catch(() => setMatches([]))
      .finally(() => setLoading(false));
  }, [team?.id]);

  if (!team) return <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("squad.noTeam")}</p></Card>;
  if (loading) {
    return (
      <div className="flex flex-col gap-5">
        <span className="sr-only" role="status" aria-live="polite">{t("common.loading")}</span>
        <div className="rounded-xl p-4 flex items-center justify-between gap-3" style={{ background: C.ink }} aria-hidden="true">
          <div className="flex flex-col gap-2">
            <Skeleton dark w={100} h={10} />
            <Skeleton dark w={140} h={18} />
          </div>
          <Skeleton dark w={44} h={44} rounded={999} />
        </div>
        <div className="flex gap-2" aria-hidden="true">
          <Skeleton w={90} h={30} rounded={8} />
          <Skeleton w={90} h={30} rounded={8} />
          <Skeleton w={90} h={30} rounded={8} />
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {[0, 1, 2, 3].map(i => (
            <div key={i} className="rounded-xl p-4 flex flex-col gap-3" style={{ background: C.ink }} aria-hidden="true">
              <Skeleton dark w={70} h={10} />
              <SkeletonMatchRow dark />
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (!team.league) return <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("pm.noLeague")}</p></Card>;

  const played = matches.filter(m => m.status === "PLAYED");
  // LIVE matches stay in the open list (with a LIVE tag) until their final whistle.
  const scheduled = matches.filter(m => m.status === "SCHEDULED" || m.status === "LIVE");
  const openNow = scheduled.filter(isMatchOpen);
  const nextFixture = scheduled[0] || null;

  const view =
    tab === "jucate" ? [...played].reverse()
    : tab === "deschise" ? openNow
    : matches;

  // Group the visible, date-sorted list into runs of the same calendar day.
  const groups = [];
  view.forEach(m => {
    const k = dayKey(m.scheduledAt);
    const last = groups[groups.length - 1];
    if (last && last.key === k) last.items.push(m);
    else groups.push({ key: k, iso: m.scheduledAt, items: [m] });
  });

  const emptyMsg = tab === "deschise" ? t("pm.noOpenMatches") : t("pm.noneInCategory");

  return (
    <div className="flex flex-col gap-5">
      {/* compact header + next-fixture preview */}
      <div className="relative rounded-xl overflow-hidden">
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `linear-gradient(105deg, rgba(11,20,32,0.95), rgba(11,20,32,0.55)), url(${COVERS.stadion})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        />
        <div className="relative z-10 p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[10px] uppercase tracking-[0.22em]" style={{ color: C.amber, fontWeight: 700, ...font }}>{team.league.name}</div>
              <h2 className="text-xl md:text-2xl font-bold uppercase" style={{ color: C.chalk, ...font, letterSpacing: 0.5 }}>{t("nav.match")}</h2>
            </div>
            <Badge team={normalizeTeam(team)} size={44} />
          </div>
          {nextFixture
            ? <NextMatchPreview fixture={nextFixture} onOpenMatch={onOpenMatch} />
            : <div className="text-xs" style={{ color: "rgba(245,247,242,0.6)", ...font }}>{t("pm.seasonDone")}</div>}
        </div>
      </div>

      <Tabs
        tabs={[
          { id: "jucate", label: t("pm.tabPlayed") },
          { id: "deschise", label: t("pm.tabOpen") },
          { id: "toate", label: t("pm.tabAll") },
        ]}
        active={tab}
        onChange={setTab}
      />

      <div key={tab} className="flex flex-col gap-6 fl-anim-tab">
        {groups.length === 0 && <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{emptyMsg}</p></Card>}
        {groups.map(g => (
          <div key={g.key} className="flex flex-col gap-2.5">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold uppercase tracking-widest" style={{ color: C.slate, ...font }}>{fmtDayLabel(g.iso)}</span>
              <span className="h-px flex-1" style={{ background: C.line }} />
              <span className="text-[10px] uppercase tracking-widest" style={{ color: C.mist, ...mono }}>
                {g.items.length} {g.items.length === 1 ? "meci" : "meciuri"}
              </span>
            </div>
            <div className={`grid gap-3 ${g.items.length > 1 ? "md:grid-cols-2" : ""}`}>
              {g.items.map(m => <MatchCard key={m.id} m={m} onOpenMatch={onOpenMatch} onOpenClub={onOpenClub} />)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
