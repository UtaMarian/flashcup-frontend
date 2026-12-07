import React, { useState, useEffect, useCallback, useRef } from "react";
import { Trophy, Medal, Lock, ArrowUpRight } from "lucide-react";
import { api } from "../../lib/api";
import {
  C, font, mono, fmtTime, fmtCompact, normalizeTeam,
  Badge, Pill, Card, SectionTitle, ErrorNote, ResourceIcon, RESOURCE_ICON, ScoreBoxes, LeagueFlag, Loader,
  Skeleton, SkeletonMatchRow, TabSwap,
} from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import { BacklogCard } from "./BacklogCard.jsx";
import { ShareButton } from "../share/ShareButton.jsx";

function isCupType(type) {
  return type && type !== "LIGA";
}

// Every pick pays a fixed x2; a superbet pays x{multiplier} in total instead.
// Mirrors backend src/utils/predictions.js. Not shown as "odds" in the UI.
const FIXED_PAYOUT_MULTIPLIER = 2;
function potentialWin(mine) {
  return Math.round(mine.stake * (mine.superMultiplier || FIXED_PAYOUT_MULTIPLIER));
}

function toMyPrediction(prediction) {
  return {
    id: prediction.id,
    choice: prediction.choice,
    stake: prediction.stake,
    outcome: prediction.outcome,
    payout: prediction.payout,
    collected: !!prediction.collectedAt,
    superMultiplier: prediction.superMultiplier ?? null,
  };
}

/* ---------------------------------------------------------
   PREDICȚII — matches for the selected day, grouped by ligă/cupă.
   GET /api/predictions/board, POST /api/predictions,
   POST /api/predictions/:id/collect, POST /api/predictions/rewards/:id/collect.
--------------------------------------------------------- */
export default function Predictions({ onUserChanged, onOpenMatch, onOpenClub }) {
  const { t } = useI18n();
  const TABS = [
    { id: "yesterday", label: t("pred.tabYesterday") },
    { id: "today", label: t("pred.tabToday") },
    { id: "tomorrow", label: t("pred.tabTomorrow") },
  ];
  const [day, setDay] = useState("today");
  const [data, setData] = useState(null); // { stake, groups: [{ league, progress, rewards, matches }] } — matches: null=loading, []=none/error
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyKey, setBusyKey] = useState(null);
  const [pulse, setPulse] = useState(null);
  const [clearing, setClearing] = useState(null);
  const [receipts, setReceipts] = useState({}); // matchId -> { id, text, tone }
  const [superbet, setSuperbet] = useState(null);
  // Uncollected winnings from before yesterday — listed on the Ieri tab.
  const [backlog, setBacklog] = useState(null);
  const loadToken = useRef(0);

  const flashReceipt = (matchId, text, tone) => {
    const id = Date.now();
    setReceipts(r => ({ ...r, [matchId]: { id, text, tone } }));
    setTimeout(() => setReceipts(r => (r[matchId]?.id === id ? { ...r, [matchId]: null } : r)), 1200);
  };

  // Two-phase load: first the lightweight list of the day's competitions
  // (no match/team detail — one small query), then each competition's rows
  // via its own request, rendered as it lands. Bounded concurrency keeps the
  // page painting fast without firing every heavy query at once.
  const load = useCallback(async () => {
    const token = ++loadToken.current;
    setLoading(true);
    setError("");
    setData(null);
    try {
      const board = await api.getPredictionsBoard(day);
      if (loadToken.current !== token) return;
      const groups = (board.groups || []).map(g => ({ ...g, matches: null }));
      setData({ stake: board.stake, groups });
      setLoading(false);

      const hydrate = async (g) => {
        try {
          const { matches } = await api.getPredictionsBoardGroup(day, g.league.id);
          if (loadToken.current !== token) return;
          setData(d => d && { ...d, groups: d.groups.map(x => x.league.id === g.league.id ? { ...x, matches } : x) });
        } catch {
          if (loadToken.current !== token) return;
          setData(d => d && { ...d, groups: d.groups.map(x => x.league.id === g.league.id ? { ...x, matches: [] } : x) });
        }
      };
      const queue = [...groups];
      const worker = async () => { while (queue.length && loadToken.current === token) await hydrate(queue.shift()); };
      await Promise.all([worker(), worker(), worker()]);
    } catch (e) {
      if (loadToken.current !== token) return;
      setError(e.message);
      setLoading(false);
    }
  }, [day]);

  const loadSuperbet = useCallback(() => {
    api.getActiveEvents()
      .then(({ events }) => setSuperbet((events || []).find(e => e.type === "SUPERBET") || null))
      .catch(() => setSuperbet(null));
  }, []);

  useEffect(() => { load(); }, [load]);
  // On open (for the Ieri tab dot) and every time Ieri is shown.
  useEffect(() => {
    if (backlog && day !== "yesterday") return;
    api.getPredictionsBacklog().then(setBacklog).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day]);
  useEffect(loadSuperbet, [loadSuperbet]);

  const updateMatch = (matchId, patch) => {
    setData(d => !d ? d : {
      ...d,
      groups: d.groups.map(g => ({
        ...g,
        matches: g.matches ? g.matches.map(m => m.id === matchId ? { ...m, ...patch } : m) : g.matches,
      })),
    });
  };

  const patchReward = (leagueId, rewardId, patch) => {
    setData(d => !d ? d : {
      ...d,
      groups: d.groups.map(g => g.league.id === leagueId
        ? { ...g, rewards: (g.rewards || []).map(r => r.id === rewardId ? { ...r, ...patch } : r) }
        : g),
    });
  };

  const findMatch = (matchId) => {
    for (const g of data?.groups ?? []) for (const m of g.matches ?? []) if (m.id === matchId) return m;
    return null;
  };

  // All bet actions update the UI immediately (optimistically) and only roll
  // back + surface an error if the server rejects — no waiting on the round trip.
  const pick = async (matchId, choice, wasNew) => {
    if (busyKey === `match:${matchId}`) return;
    setError("");
    const current = findMatch(matchId);
    const prev = current?.myPrediction ?? null;
    const stake = prev?.stake ?? data?.stake ?? 0;
    updateMatch(matchId, {
      myPrediction: {
        id: prev?.id ?? `tmp-${matchId}`, choice, stake,
        outcome: "PENDING", payout: null, collected: false,
        superMultiplier: prev?.superMultiplier ?? null,
      },
    });
    setPulse(`${matchId}:${choice}`);
    setTimeout(() => setPulse(null), 420);
    if (wasNew && stake) flashReceipt(matchId, `−${fmtCompact(stake)}`, "red");
    setBusyKey(`match:${matchId}`);
    try {
      const { prediction } = await api.placePrediction(matchId, choice);
      updateMatch(matchId, { myPrediction: toMyPrediction(prediction) });
      onUserChanged?.();
    } catch (e) {
      updateMatch(matchId, { myPrediction: prev });
      setError(e.message);
    } finally {
      setBusyKey(k => (k === `match:${matchId}` ? null : k));
    }
  };

  const cancelPick = async (predictionId, matchId, choice) => {
    if (busyKey === `match:${matchId}`) return;
    setError("");
    const prev = findMatch(matchId)?.myPrediction ?? null;
    setClearing(`${matchId}:${choice}`);
    setTimeout(() => setClearing(null), 340);
    updateMatch(matchId, { myPrediction: null });
    flashReceipt(matchId, `+${fmtCompact(prev?.stake ?? data?.stake ?? 0)}`, "green");
    setBusyKey(`match:${matchId}`);
    try {
      await api.cancelPrediction(predictionId);
      onUserChanged?.();
    } catch (e) {
      updateMatch(matchId, { myPrediction: prev });
      setError(e.message);
    } finally {
      setBusyKey(k => (k === `match:${matchId}` ? null : k));
    }
  };

  const collectCash = async (predictionId, matchId) => {
    if (busyKey === `collect:${predictionId}`) return;
    setError("");
    const prev = findMatch(matchId)?.myPrediction ?? null;
    if (!prev) return;
    updateMatch(matchId, { myPrediction: { ...prev, collected: true } });
    flashReceipt(matchId, `+${fmtCompact(prev.payout ?? 0)}`, "green");
    setBusyKey(`collect:${predictionId}`);
    try {
      await api.collectPrediction(predictionId);
      onUserChanged?.();
    } catch (e) {
      updateMatch(matchId, { myPrediction: prev });
      setError(e.message);
    } finally {
      setBusyKey(k => (k === `collect:${predictionId}` ? null : k));
    }
  };

  const collectToken = async (rewardId, leagueId) => {
    if (busyKey === `reward:${rewardId}`) return;
    setError("");
    patchReward(leagueId, rewardId, { collected: true });
    setBusyKey(`reward:${rewardId}`);
    try {
      await api.collectPredictionReward(rewardId);
      onUserChanged?.();
    } catch (e) {
      patchReward(leagueId, rewardId, { collected: false });
      setError(e.message);
    } finally {
      setBusyKey(k => (k === `reward:${rewardId}` ? null : k));
    }
  };

  const applySuperbet = async (matchId) => {
    if (!superbet || busyKey === `super:${matchId}`) return;
    setError("");
    const prev = findMatch(matchId)?.myPrediction ?? null;
    const mult = superbet.me?.multiplier ?? 10;
    if (prev) updateMatch(matchId, { myPrediction: { ...prev, superMultiplier: mult } });
    setBusyKey(`super:${matchId}`);
    try {
      await api.applySuperbet(superbet.id, matchId);
      loadSuperbet();
      onUserChanged?.();
    } catch (e) {
      if (prev) updateMatch(matchId, { myPrediction: prev });
      setError(e.message);
    } finally {
      setBusyKey(k => (k === `super:${matchId}` ? null : k));
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <SectionTitle
        eyebrow={data ? <span className="hidden sm:inline">{t("pred.stakeEyebrow", { stake: fmtCompact(data.stake) })}</span> : undefined}
        title={t("nav.predictions")}
        right={
          <div className="relative flex rounded-lg overflow-hidden" style={{ border: `1px solid ${C.line}` }}>
            <span
              aria-hidden="true"
              style={{
                position: "absolute", top: 0, bottom: 0, width: `${100 / TABS.length}%`,
                left: `${TABS.findIndex(x => x.id === day) * (100 / TABS.length)}%`,
                background: C.ink,
                transition: "left .26s cubic-bezier(.22,1,.36,1)",
              }}
            />
            {TABS.map(tb => (
              <button
                key={tb.id}
                onClick={() => setDay(tb.id)}
                className="relative flex-1 text-center px-4 py-2 text-xs font-bold uppercase tracking-wide transition-colors whitespace-nowrap"
                style={{ color: day === tb.id ? C.chalk : C.ink, ...font }}
              >
                {tb.label}
                {tb.id === "yesterday" && (backlog?.totals?.count || 0) > 0 && (
                  <span className="absolute top-1 right-1.5 flex w-2 h-2" title={t("pred.backlogTitle")}>
                    <span className="fl-badge-ring absolute inset-0 rounded-full" style={{ background: C.amber }} />
                    <span className="relative w-2 h-2 rounded-full" style={{ background: C.amber }} />
                  </span>
                )}
              </button>
            ))}
          </div>
        }
      />

      {error && <ErrorNote>{error}</ErrorNote>}
      {loading && (
        <div className="flex flex-col gap-6">
          <span className="sr-only" role="status" aria-live="polite">{t("common.loading")}</span>
          {[0, 1].map(g => (
            <Card key={g} style={{ padding: 0 }}>
              <div className="flex items-center justify-between gap-4 px-5 py-4" style={{ borderBottom: `1px solid ${C.line}` }} aria-hidden="true">
                <Skeleton w={160} h={13} />
                <Skeleton w={90} h={13} />
              </div>
              <div className="flex flex-col gap-4 px-5 py-4">
                <SkeletonMatchRow /><SkeletonMatchRow /><SkeletonMatchRow />
              </div>
            </Card>
          ))}
        </div>
      )}

      {superbet && (superbet.me?.grantsRemaining ?? 0) > 0 && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl" style={{ background: "#F6E1DF", border: `1px solid ${C.red}33` }}>
          <ArrowUpRight size={16} color={C.red} />
          <div className="text-sm" style={{ color: C.ink, ...font }}>
            {t("pred.superbetBanner", { m: superbet.me?.multiplier ?? 10, n: superbet.me?.grantsRemaining })}
          </div>
        </div>
      )}

      {!loading && data && (
        <TabSwap k={day} className="flex flex-col gap-6">
          {day === "yesterday" && (
            <BacklogCard backlog={backlog} onChange={setBacklog} onUserChanged={onUserChanged} onOpenMatch={onOpenMatch} />
          )}
          {data.groups.length === 0 && (
            <Card><p className="text-sm" style={{ color: C.slate, ...font }}>{t("pred.noMatches")}</p></Card>
          )}
          {data.groups.map(g => (
            <PredictionGroup
              key={g.league.id}
              group={g}
              busyKey={busyKey}
              pulse={pulse}
              clearing={clearing}
              receipts={receipts}
              onPick={pick}
              onCancelPick={cancelPick}
              onCollectCash={collectCash}
              onCollectToken={collectToken}
              onOpenMatch={onOpenMatch}
              onOpenClub={onOpenClub}
              superbet={superbet}
              onApplySuperbet={applySuperbet}
            />
          ))}
        </TabSwap>
      )}
    </div>
  );
}

const MILESTONE_STEP = 5;

/* Segmented progress bar — one segment per match in the group, filled for
   WON picks. Coin markers sit at each +5-wins threshold (campionat only) and
   at the very end (the "all picks won" bonus). A marker is amber once its
   token is earned, solid green once collected. */
function TokenMilestoneBar({ total, won, isLiga, rewards }) {
  const { t } = useI18n();
  const safeTotal = Math.max(1, total);
  const markers = [];
  if (isLiga) {
    for (let k = MILESTONE_STEP; k < total; k += MILESTONE_STEP) markers.push({ at: k, milestone: k });
  }
  markers.push({ at: total, milestone: 0 }); // all-in bonus, at the end
  const rewardFor = (ms) => (rewards || []).find(r => r.milestone === ms) || null;

  return (
    <div className="relative shrink-0 w-24 sm:w-40" style={{ paddingRight: 6 }}>
      <div className="flex gap-[3px] h-2 rounded-full overflow-hidden" style={{ background: "#EEF0EC" }}>
        {Array.from({ length: safeTotal }).map((_, i) => (
          <span key={i} className="flex-1" style={{ background: i < won ? C.turf : "#E1E4DF" }} />
        ))}
      </div>
      {markers.map(({ at, milestone }) => {
        const r = rewardFor(milestone);
        const earned = !!r;
        const done = !!r?.collected;
        return (
          <span
            key={milestone}
            className="absolute -translate-x-1/2"
            style={{ left: `${Math.min(100, (at / safeTotal) * 100)}%`, top: -5 }}
            title={milestone === 0 ? t("pred.tokenAllWon") : t("pred.tokenMilestone", { n: milestone })}
          >
            <span
              className="flex items-center justify-center rounded-full"
              style={{
                width: 18, height: 18,
                background: done ? C.turf : earned ? "#FBE7C6" : "#EFF0ED",
                border: `1.5px solid ${done ? C.turf : earned ? C.amber : "#D6D9D3"}`,
                opacity: earned ? 1 : 0.65,
              }}
            >
              <ResourceIcon cell={RESOURCE_ICON.TOKENS} size={11} />
            </span>
          </span>
        );
      })}
    </div>
  );
}

function PredictionGroup({ group, busyKey, pulse, clearing, receipts, onPick, onCancelPick, onCollectCash, onCollectToken, onOpenMatch, onOpenClub, superbet, onApplySuperbet }) {
  const { t } = useI18n();
  const { league, progress, rewards = [], matches } = group;
  const Icon = isCupType(league.type) ? Trophy : Medal;
  const isLiga = league.type === "LIGA";
  const claimables = rewards.filter(r => !r.collected);
  const anyCollected = rewards.some(r => r.collected);

  return (
    <Card style={{ padding: 0 }}>
      <div className="flex items-center justify-between gap-4 px-5 py-4" style={{ borderBottom: `1px solid ${C.line}` }}>
        <div className="flex items-center gap-2 min-w-0">
          <Icon size={17} color={C.amberDeep} />
          <LeagueFlag flag={league.flag} size={15} fallbackGlobe />
          <span className="text-sm font-bold uppercase truncate" style={{ color: C.ink, ...font }}>{league.name}</span>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <TokenMilestoneBar total={progress.total} won={progress.won} isLiga={isLiga} rewards={rewards} />
          <span className="text-xs font-bold" style={{ color: C.slate, ...mono }}>{progress.won}/{progress.total}</span>
          {claimables.length > 0 ? (
            claimables.map(r => (
              <button
                key={r.id}
                disabled={busyKey === `reward:${r.id}`}
                onClick={() => onCollectToken(r.id, league.id)}
                title={r.milestone === 0 ? t("pred.tokenAllWon") : t("pred.tokenMilestone", { n: r.milestone })}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-bold uppercase transition-opacity disabled:opacity-50"
                style={{ background: C.turf, color: C.chalk, ...font }}
              >
                <ResourceIcon cell={RESOURCE_ICON.TOKENS} size={13} /> +1
              </button>
            ))
          ) : anyCollected ? (
            <Pill tone="green"><span className="inline-flex items-center gap-1"><ResourceIcon cell={RESOURCE_ICON.TOKENS} size={12} /> {t("pred.tokenCollected")}</span></Pill>
          ) : null}
        </div>
      </div>

      {matches == null ? (
        <div className="flex flex-col gap-4 px-5 py-4" aria-hidden="true">
          <SkeletonMatchRow /><SkeletonMatchRow />
        </div>
      ) : matches.length === 0 ? (
        <p className="px-5 py-4 text-sm" style={{ color: C.slate, ...font }}>{t("pred.noMatches")}</p>
      ) : (
        <div className="overflow-x-auto">
        <table className="w-full" style={{ tableLayout: "fixed", minWidth: 520 }}>
          <colgroup>
            <col style={{ width: "auto" }} />
            <col style={{ width: 36 }} />
            <col style={{ width: 92 }} />
            <col style={{ width: 36 }} />
            <col style={{ width: "auto" }} />
            <col style={{ width: 96 }} />
            <col style={{ width: 132 }} />
          </colgroup>
          <tbody>
            {matches.map(m => (
              <PredictionRow
                key={m.id}
                match={m}
                busy={busyKey === `match:${m.id}` || busyKey === `collect:${m.myPrediction?.id}` || busyKey === `super:${m.id}`}
                pulse={pulse}
                clearing={clearing}
                receipt={receipts?.[m.id]}
                onPick={onPick}
                onCancelPick={onCancelPick}
                onCollectCash={onCollectCash}
                onOpenMatch={onOpenMatch}
                onOpenClub={onOpenClub}
                superbetAvailable={!!superbet && (superbet.me?.grantsRemaining ?? 0) > 0}
                superMult={superbet?.me?.multiplier ?? 10}
                onApplySuperbet={onApplySuperbet}
              />
            ))}
          </tbody>
        </table>
        </div>
      )}
    </Card>
  );
}

function PredictionRow({ match, busy, pulse, clearing, receipt, onPick, onCancelPick, onCollectCash, onOpenMatch, onOpenClub, superbetAvailable, superMult = 10, onApplySuperbet }) {
  const { t } = useI18n();
  const home = normalizeTeam(match.homeTeam);
  const away = normalizeTeam(match.awayTeam);
  const played = match.status === "PLAYED";
  const mine = match.myPrediction;
  const collectible = played && mine?.outcome === "WON" && !mine.collected;
  const openMatch = onOpenMatch ? () => onOpenMatch(match.id) : undefined;
  const hasSuper = !!mine?.superMultiplier;
  const canSuper = superbetAvailable && !hasSuper && !played && !match.locked;
  // On phones only the crest is shown — the name is hidden to save width.
  const teamName = (tm) => tm?.id && onOpenClub
    ? <button onClick={() => onOpenClub(tm.id)} className="hidden sm:block text-sm font-semibold truncate hover:underline max-w-full" style={{ color: C.ink, ...font }}>{tm.name}</button>
    : <span className="hidden sm:block text-sm font-semibold truncate" style={{ color: C.ink, ...font }}>{tm?.name || t("pred.tbd")}</span>;

  // The match line has no bottom border: the advantage bar row below closes it.
  const cell = "px-2 pt-3 pb-1 align-middle";
  const border = {};

  const edge = matchEdge(match);

  return (
    <>
    <tr>
      <td className={`${cell} text-right`} style={border}>
        <div className="flex flex-col items-end">{teamName(home)}</div>
      </td>
      <td className={cell} style={border}>
        <div className="flex justify-center"><Badge team={home} size={26} /></div>
      </td>
      <td className={`${cell} text-center`} style={border}>
        <button
          onClick={openMatch}
          disabled={!openMatch}
          title={t("pred.openMatch")}
          className="mx-auto flex items-center justify-center group/link disabled:cursor-default"
        >
          {played
            ? <ScoreBoxes home={match.homeGoals} away={match.awayGoals} size={28} variant="invert" />
            : <span className="text-xs whitespace-nowrap group-hover/link:underline" style={{ color: C.slate, ...mono }}>{fmtTime(match.scheduledAt)}</span>}
        </button>
      </td>
      <td className={cell} style={border}>
        <div className="flex justify-center"><Badge team={away} size={26} /></div>
      </td>
      <td className={`${cell} text-left`} style={border}>
        <div className="flex flex-col items-start">{teamName(away)}</div>
      </td>
      <td className={`${cell} text-center`} style={border}>
        {played && mine?.outcome === "WON" ? (
          <span className="inline-flex items-center gap-1.5">
            {hasSuper && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: "#F6E1DF", color: C.red, ...font }}>×{mine.superMultiplier}</span>}
            <ShareButton iconOnly type="prediction" id={mine.id} label={t("share.predictionButton")}
              text={t("share.text.prediction", { home: home?.name || "?", away: away?.name || "?", score: `${match.homeGoals}-${match.awayGoals}` })} />
          </span>
        ) : hasSuper ? (
          <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: "#F6E1DF", color: C.red, ...font }}>×{mine.superMultiplier}</span>
        ) : canSuper ? (
          <button
            disabled={busy}
            onClick={() => onApplySuperbet?.(match.id)}
            className="inline-block text-[10px] font-bold px-2 py-1 rounded-md uppercase transition-opacity disabled:opacity-50"
            style={{ background: C.red, color: "#fff", ...font }}
            title={t("pred.applySuperbet", { m: superMult })}
          >
            ×{superMult}
          </button>
        ) : mine ? (
          <span
            className="hidden sm:inline text-[11px] whitespace-nowrap" style={{ color: C.slate, ...mono }}
            title={!played ? t("pred.toWin", { n: fmtCompact(potentialWin(mine)) }) : undefined}
          >
            {t("pred.stakeShort", { n: mine.stake })}
          </span>
        ) : null}
      </td>
      <td className={cell} style={border}>
        {collectible ? (
          <button
            disabled={busy}
            onClick={() => onCollectCash(mine.id, match.id)}
            className="w-full px-3 py-1.5 rounded-md text-xs font-bold uppercase transition-opacity disabled:opacity-50"
            style={{ background: C.turf, color: C.chalk, ...font }}
          >
            +{fmtCompact(mine.payout)} {t("pred.cashSuffix")}
          </button>
        ) : (match.locked && !played && !mine) ? (
          <div className="flex justify-center">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wide" style={{ background: "#F3F4F1", color: C.slate, ...font }}>
              <Lock size={11} /> {t("pred.locked")}
            </span>
          </div>
        ) : (
          <div className="relative flex items-center justify-center gap-1.5">
            {receipt && (
              <span
                key={receipt.id}
                className="fl-anim-float-up"
                style={{
                  position: "absolute", top: -6, right: 0, fontSize: 11, fontWeight: 700, pointerEvents: "none",
                  color: receipt.tone === "green" ? C.turf : C.red, ...mono,
                }}
              >
                {receipt.text}
              </span>
            )}
            {["1", "X", "2"].map(choice => {
              const isMine = mine?.choice === choice;
              const removable = isMine && !played && !match.locked;
              const clickable = !busy && !match.locked && (removable || !isMine);
              const pulsing = pulse === `${match.id}:${choice}`;
              const clearingThis = clearing === `${match.id}:${choice}`;
              let bg = "#F3F4F1", color = C.slate, opacity = 1;
              if (isMine) {
                if (played && mine.outcome === "WON") { bg = "#E4F1E9"; color = C.turf; }
                else if (played && mine.outcome === "LOST") { bg = "#F6E1DF"; color = C.red; }
                else { bg = C.ink; color = C.chalk; }
              } else if (match.locked) {
                opacity = 0.35;
              }
              return (
                <button
                  key={choice}
                  disabled={!clickable}
                  title={removable ? t("pred.removeBet") : undefined}
                  onClick={() => {
                    if (!clickable) return;
                    if (removable) onCancelPick(mine.id, match.id, choice);
                    else onPick(match.id, choice, !mine);
                  }}
                  className={`w-8 h-9 rounded-md text-xs font-bold flex flex-col items-center justify-center leading-none gap-0.5 disabled:cursor-not-allowed shrink-0 group/chip ${pulsing ? "fl-anim-bet-place" : ""} ${clearingThis ? "fl-anim-bet-clear" : ""}`}
                  style={{
                    background: bg, color, opacity, ...font,
                    transition: "opacity 150ms ease-out, background 150ms ease-out",
                  }}
                >
                  <span className={removable ? "group-hover/chip:hidden" : ""}>{choice}</span>
                  {removable && <span className="hidden group-hover/chip:inline">×</span>}
                </button>
              );
            })}
          </div>
        )}
      </td>
    </tr>
    <tr>
      <td colSpan={5} className="px-2 pb-3 pt-1" style={{ borderBottom: `1px solid ${C.line}` }}>
        <AdvantageBar edge={edge} homeName={home?.name} awayName={away?.name} />
      </td>
      <td colSpan={2} style={{ borderBottom: `1px solid ${C.line}` }} />
    </tr>
    </>
  );
}

// Same strength formula the match sim uses (backend utils/matchSim.js):
// squad level, +5% at home, plus 0.05 strength per crowd-influence point.
const HOME_ADVANTAGE = 1.05;
const INFLUENCE_WEIGHT = 0.05;

/** Home share of the combined strength (0..1), or null when there's nothing to compare. */
function matchEdge(match) {
  const hs = (match.homeTotalLevel || 0) * HOME_ADVANTAGE + (match.homeInfluence || 0) * INFLUENCE_WEIGHT;
  const as = (match.awayTotalLevel || 0) + (match.awayInfluence || 0) * INFLUENCE_WEIGHT;
  if (hs + as <= 0) return null;
  return hs / (hs + as);
}

/**
 * A hairline under the match: it fills from the centre toward the favoured
 * side. Strength gaps are usually small, so the gap is amplified (a 62/38
 * split already reaches the team's end of the bar).
 */
function AdvantageBar({ edge, homeName, awayName }) {
  const { t } = useI18n();
  if (edge == null) return <div style={{ height: 3 }} />;
  const diff = edge - 0.5;
  const reach = Math.min(1, Math.abs(diff) * 4); // 0..1 of one half
  const even = reach < 0.04;
  const favHome = diff > 0;
  const pct = Math.round(Math.max(edge, 1 - edge) * 100);
  const title = even
    ? t("pred.edgeEven")
    : t("pred.edgeFavored", { team: (favHome ? homeName : awayName) || "", n: pct });
  return (
    <div
      className="relative w-full rounded-full overflow-hidden"
      style={{ height: 3, background: C.line }}
      title={title}
      aria-label={title}
    >
      {even ? (
        <div className="absolute top-0 h-full" style={{ left: "calc(50% - 4px)", width: 8, background: C.slate }} />
      ) : (
        <div
          className="absolute top-0 h-full"
          style={{
            [favHome ? "right" : "left"]: "50%",
            width: `${Math.max(4, reach * 50)}%`,
            background: favHome ? "#2E74C9" : C.red, // home (left) blue, away (right) red
            borderRadius: 999,
            transition: "width 300ms ease-out",
          }}
        />
      )}
    </div>
  );
}
