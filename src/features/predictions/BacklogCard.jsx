import { useState } from "react";
import { History, Check } from "lucide-react";
import { api } from "../../lib/api";
import { C, font, mono, fmtCompact, normalizeTeam, Badge, Card, ResourceIcon, RESOURCE_ICON, ScoreBoxes, LeagueFlag } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";

/* ---------------------------------------------------------
   UNCOLLECTED FROM EARLIER DAYS — shown on the Ieri tab.
   The board only lists yesterday / today / tomorrow; WON picks and
   token rewards from before yesterday are gathered here
   (GET /api/predictions/backlog) so players can still collect them:
   one by one, or all at once (POST /api/predictions/backlog/collect).
--------------------------------------------------------- */

export function BacklogCard({ backlog, onChange, onUserChanged, onOpenMatch }) {
  const { t, lang } = useI18n();
  const [busy, setBusy] = useState(null); // "all" | item id
  const [done, setDone] = useState(null); // { cash, tokens } after "collect all"
  const [error, setError] = useState("");

  if (done) {
    return (
      <Card style={{ padding: 0, overflow: "hidden" }}>
        <div className="fl-anim-pop flex items-center gap-3 px-5 py-4" style={{ background: "linear-gradient(90deg, rgba(31,111,74,0.12), rgba(31,111,74,0.04))" }}>
          <span className="w-9 h-9 rounded-full flex items-center justify-center shrink-0" style={{ background: C.turf, color: C.chalk }}><Check size={18} /></span>
          <div className="text-sm font-bold" style={{ color: C.ink, ...font }}>
            {t("pred.backlogDone", { cash: fmtCompact(done.cash), tokens: done.tokens })}
          </div>
        </div>
      </Card>
    );
  }
  if (!backlog || !backlog.totals?.count) return null;

  const { predictions = [], rewards = [], totals, hasMore } = backlog;
  const day = (iso) => new Date(iso).toLocaleDateString(lang, { day: "numeric", month: "short" });

  const drop = (kind, id, cash, tokens) => onChange({
    ...backlog,
    predictions: kind === "p" ? predictions.filter(p => p.id !== id) : predictions,
    rewards: kind === "r" ? rewards.filter(r => r.id !== id) : rewards,
    totals: { cash: totals.cash - cash, tokens: totals.tokens - tokens, count: totals.count - 1 },
  });

  const collectOne = async (kind, item) => {
    if (busy) return;
    setBusy(item.id);
    setError("");
    try {
      if (kind === "p") await api.collectPrediction(item.id);
      else await api.collectPredictionReward(item.id);
      drop(kind, item.id, kind === "p" ? item.payout || 0 : 0, kind === "r" ? 1 : 0);
      onUserChanged?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };

  const collectAll = async () => {
    if (busy) return;
    setBusy("all");
    setError("");
    try {
      const out = await api.collectPredictionsBacklog();
      setDone({ cash: out.cash, tokens: out.tokens });
      onChange({ predictions: [], rewards: [], totals: { cash: 0, tokens: 0, count: 0 }, hasMore: false });
      onUserChanged?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };

  const collectBtn = (label, onClick, id) => (
    <button
      disabled={!!busy}
      onClick={onClick}
      className="shrink-0 inline-flex items-center justify-center gap-1 min-w-[92px] px-3 py-1.5 rounded-md text-xs font-bold uppercase transition-opacity disabled:opacity-50"
      style={{ background: C.turf, color: C.chalk, ...font }}
    >
      {busy === id ? "…" : label}
    </button>
  );

  return (
    <Card style={{ padding: 0, overflow: "hidden", border: `1px solid rgba(242,169,59,0.45)` }}>
      {/* Header: what this is + the total + Collect all */}
      <div
        className="flex flex-wrap items-center gap-3 px-5 py-4"
        style={{ background: "linear-gradient(90deg, rgba(242,169,59,0.18), rgba(242,169,59,0.05))", borderBottom: `1px solid ${C.line}` }}
      >
        <span className="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style={{ background: C.amber, color: C.ink, boxShadow: "0 2px 8px rgba(242,169,59,0.45)" }}>
          <History size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold uppercase tracking-wide" style={{ color: C.ink, ...font }}>{t("pred.backlogTitle")}</div>
          <div className="text-xs" style={{ color: C.slate, ...font }}>{t("pred.backlogSub")}</div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="inline-flex items-center gap-1.5 text-sm font-bold tabular-nums" style={{ color: C.ink, ...mono }}>
            {totals.cash > 0 && <>+{fmtCompact(totals.cash)} <ResourceIcon cell={RESOURCE_ICON.CASH} size={15} /></>}
            {totals.tokens > 0 && <>{totals.cash > 0 && <span style={{ color: C.mist }}>·</span>} +{totals.tokens} <ResourceIcon cell={RESOURCE_ICON.TOKENS} size={15} /></>}
          </span>
          <button
            disabled={!!busy}
            onClick={collectAll}
            className="px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wide transition-transform hover:scale-[1.03] disabled:opacity-60"
            style={{ background: C.turf, color: C.chalk, boxShadow: "0 2px 10px rgba(31,111,74,0.35)", ...font }}
          >
            {busy === "all" ? t("pred.backlogCollecting") : t("pred.backlogCollectAll")}
          </button>
        </div>
      </div>

      {error && <p className="px-5 pt-3 text-xs" style={{ color: C.red, ...font }}>{error}</p>}

      <ul className="flex flex-col">
        {predictions.map(p => {
          const m = p.match;
          const home = normalizeTeam(m.homeTeam);
          const away = normalizeTeam(m.awayTeam);
          return (
            <li key={p.id} className="flex items-center gap-3 px-5 py-3" style={{ borderBottom: `1px solid ${C.line}` }}>
              <div className="w-14 shrink-0 text-[11px] font-bold uppercase" style={{ color: C.slate, ...mono }}>{day(m.scheduledAt)}</div>
              <button
                onClick={onOpenMatch ? () => onOpenMatch(m.id) : undefined}
                className="min-w-0 flex-1 flex items-center gap-2 text-left"
                title={m.league?.name}
              >
                <Badge team={home} size={22} />
                <span className="hidden sm:inline truncate text-sm font-semibold" style={{ color: C.ink, ...font }}>{home?.name}</span>
                <ScoreBoxes home={m.homeGoals} away={m.awayGoals} size={22} variant="invert" />
                <span className="hidden sm:inline truncate text-sm font-semibold" style={{ color: C.ink, ...font }}>{away?.name}</span>
                <Badge team={away} size={22} />
                {p.superMultiplier && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full" style={{ background: "#F6E1DF", color: C.red, ...font }}>×{p.superMultiplier}</span>
                )}
              </button>
              {collectBtn(`+${fmtCompact(p.payout || 0)} ${t("pred.cashSuffix")}`, () => collectOne("p", p), p.id)}
            </li>
          );
        })}
        {rewards.map(r => (
          <li key={r.id} className="flex items-center gap-3 px-5 py-3" style={{ borderBottom: `1px solid ${C.line}` }}>
            <div className="w-14 shrink-0 text-[11px] font-bold uppercase" style={{ color: C.slate, ...mono }}>{day(r.day)}</div>
            <div className="min-w-0 flex-1 flex items-center gap-2">
              <ResourceIcon cell={RESOURCE_ICON.TOKENS} size={18} />
              <LeagueFlag flag={r.league?.flag} size={13} fallbackGlobe />
              <span className="truncate text-sm font-semibold" style={{ color: C.ink, ...font }}>
                {r.milestone === 0 ? t("pred.tokenAllWon") : t("pred.tokenMilestone", { n: r.milestone })}
                <span className="font-normal" style={{ color: C.slate }}> · {r.league?.name}</span>
              </span>
            </div>
            {collectBtn("+1", () => collectOne("r", r), r.id)}
          </li>
        ))}
      </ul>
      {hasMore && (
        <p className="px-5 py-2.5 text-[11px]" style={{ color: C.slate, ...font }}>{t("pred.backlogMore")}</p>
      )}
    </Card>
  );
}
