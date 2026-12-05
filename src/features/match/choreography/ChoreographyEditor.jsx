import { useState, useRef } from "react";
import { Paintbrush, Type, Hash, Eraser, Minus, Plus as PlusIcon, Sparkles, Sticker as StickerIcon, Loader2, PaintBucket, Copy, X as XIcon, RotateCcw } from "lucide-react";
import { C, font, mono, Badge, Card, PrimaryButton, ErrorNote, fmtDate, StickerSprite, STICKERS, FlagIcon, fmtCompact, GridCells } from "../../../ui.jsx";
import { useI18n } from "../../../i18n.jsx";

const COLOR_SWATCHES = ["#1F6F4A", "#F2A93B", "#C4483C", "#3A5A8C", "#F5F7F2", "#0B1420", "#8C3A3A", "#5C7D2E"];

// Per-cell cash cost — MUST stay in sync with CELL_COST in
// flashleague-backend/src/controllers/matches.controller.js.
const CELL_COST = { color: 10, letter: 30, number: 30, sticker: 100 };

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
export function TeamChoreographyColumn({ team, choreographies, canAdd, cash, tokens, onSubmit }) {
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
