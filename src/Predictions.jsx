import React, { useState, useEffect, useCallback } from "react";
import { Trophy, Medal, Lock, Megaphone, ArrowUpRight } from "lucide-react";
import { api } from "./lib/api";
import {
  C, font, mono, fmtTime, fmtCompact, normalizeTeam,
  Badge, Bar, Pill, Card, SectionTitle, ErrorNote, ResourceIcon, RESOURCE_ICON, ScoreBoxes, LeagueFlag, Loader,
  Skeleton, SkeletonMatchRow, TabSwap,
} from "./ui.jsx";
import { useI18n } from "./i18n.jsx";

function isCupType(type) {
  return type && type !== "LIGA";
}

function toMyPrediction(prediction) {
  return {
    id: prediction.id,
    choice: prediction.choice,
    stake: prediction.stake,
    outcome: prediction.outcome,
    payout: prediction.payout,
    collected: !!prediction.collectedAt,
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
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyKey, setBusyKey] = useState(null);
  const [pulse, setPulse] = useState(null);
  const [clearing, setClearing] = useState(null);
  const [receipts, setReceipts] = useState({}); // matchId -> { id, text, tone }
  const [superbet, setSuperbet] = useState(null);

  const flashReceipt = (matchId, text, tone) => {
    const id = Date.now();
    setReceipts(r => ({ ...r, [matchId]: { id, text, tone } }));
    setTimeout(() => setReceipts(r => (r[matchId]?.id === id ? { ...r, [matchId]: null } : r)), 1200);
  };

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    api.getPredictionsBoard(day)
      .then(setData)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [day]);

  const loadSuperbet = useCallback(() => {
    api.getActiveEvents()
      .then(({ events }) => setSuperbet((events || []).find(e => e.type === "SUPERBET") || null))
      .catch(() => setSuperbet(null));
  }, []);

  useEffect(load, [load]);
  useEffect(loadSuperbet, [loadSuperbet]);

  const updateMatch = (matchId, patch) => {
    setData(d => !d ? d : {
      ...d,
      groups: d.groups.map(g => ({
        ...g,
        matches: g.matches.map(m => m.id === matchId ? { ...m, ...patch } : m),
      })),
    });
  };

  const updateReward = (leagueId, patch) => {
    setData(d => !d ? d : {
      ...d,
      groups: d.groups.map(g => g.league.id === leagueId ? { ...g, reward: { ...g.reward, ...patch } } : g),
    });
  };

  // Background call only — no board reload. On success, the picked button
  // pulses briefly and the row's own state updates in place.
  const pick = async (matchId, choice, wasNew) => {
    setBusyKey(`match:${matchId}`);
    setError("");
    try {
      const { prediction } = await api.placePrediction(matchId, choice);
      updateMatch(matchId, { myPrediction: toMyPrediction(prediction) });
      setPulse(`${matchId}:${choice}`);
      setTimeout(() => setPulse(null), 420);
      if (wasNew && data?.stake) flashReceipt(matchId, `−${fmtCompact(data.stake)}`, "red");
      onUserChanged?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyKey(null);
    }
  };

  const cancelPick = async (predictionId, matchId, choice) => {
    setBusyKey(`match:${matchId}`);
    setError("");
    setClearing(`${matchId}:${choice}`);
    setTimeout(() => setClearing(null), 340);
    try {
      const { refunded } = await api.cancelPrediction(predictionId);
      updateMatch(matchId, { myPrediction: null });
      flashReceipt(matchId, `+${fmtCompact(refunded ?? data?.stake ?? 0)}`, "green");
      onUserChanged?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyKey(null);
    }
  };

  const collectCash = async (predictionId, matchId) => {
    setBusyKey(`collect:${predictionId}`);
    setError("");
    try {
      const { prediction } = await api.collectPrediction(predictionId);
      updateMatch(matchId, { myPrediction: toMyPrediction(prediction) });
      flashReceipt(matchId, `+${fmtCompact(prediction.payout ?? 0)}`, "green");
      onUserChanged?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyKey(null);
    }
  };

  const collectToken = async (rewardId, leagueId) => {
    setBusyKey(`reward:${rewardId}`);
    setError("");
    try {
      const { reward } = await api.collectPredictionReward(rewardId);
      updateReward(leagueId, { collected: !!reward.collectedAt });
      onUserChanged?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyKey(null);
    }
  };

  const applySuperbet = async (matchId) => {
    if (!superbet) return;
    setBusyKey(`super:${matchId}`);
    setError("");
    try {
      await api.applySuperbet(superbet.id, matchId);
      load();
      loadSuperbet();
      onUserChanged?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <SectionTitle
        eyebrow={data ? t("pred.stakeEyebrow", { stake: fmtCompact(data.stake) }) : undefined}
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

function PredictionGroup({ group, busyKey, pulse, clearing, receipts, onPick, onCancelPick, onCollectCash, onCollectToken, onOpenMatch, onOpenClub, superbet, onApplySuperbet }) {
  const { t } = useI18n();
  const { league, progress, reward, matches } = group;
  const Icon = isCupType(league.type) ? Trophy : Medal;
  const claimable = reward && !reward.collected;
  const collected = reward && reward.collected;

  return (
    <Card style={{ padding: 0 }}>
      <div className="flex items-center justify-between gap-4 px-5 py-4" style={{ borderBottom: `1px solid ${C.line}` }}>
        <div className="flex items-center gap-2 min-w-0">
          <Icon size={17} color={C.amberDeep} />
          <LeagueFlag flag={league.flag} size={15} fallbackGlobe />
          <span className="text-sm font-bold uppercase truncate" style={{ color: C.ink, ...font }}>{league.name}</span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {claimable ? (
            <button
              disabled={busyKey === `reward:${reward.id}`}
              onClick={() => onCollectToken(reward.id, league.id)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold uppercase transition-opacity disabled:opacity-50"
              style={{ background: C.turf, color: C.chalk, ...font }}
            >
              <ResourceIcon cell={RESOURCE_ICON.TOKENS} size={14} /> {t("pred.collectToken")}
            </button>
          ) : collected ? (
            <Pill tone="green"><span className="inline-flex items-center gap-1"><ResourceIcon cell={RESOURCE_ICON.TOKENS} size={12} /> {t("pred.tokenCollected")}</span></Pill>
          ) : (
            <>
              <div className="w-28"><Bar value={progress.won} max={Math.max(1, progress.total)} height={6} color={C.turf} /></div>
              <span className="text-xs font-bold" style={{ color: C.slate, ...mono }}>{progress.won}/{progress.total}</span>
              <ResourceIcon cell={RESOURCE_ICON.TOKENS} size={14} />
            </>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
      <table className="w-full" style={{ tableLayout: "fixed", minWidth: 560 }}>
        <colgroup>
          <col style={{ width: "auto" }} />
          <col style={{ width: 36 }} />
          <col style={{ width: 92 }} />
          <col style={{ width: 36 }} />
          <col style={{ width: "auto" }} />
          <col style={{ width: 96 }} />
          <col style={{ width: 132 }} />
          <col style={{ width: 34 }} />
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
  const teamName = (tm) => tm?.id && onOpenClub
    ? <button onClick={() => onOpenClub(tm.id)} className="text-sm font-semibold truncate block hover:underline max-w-full" style={{ color: C.ink, ...font }}>{tm.name}</button>
    : <span className="text-sm font-semibold truncate block" style={{ color: C.ink, ...font }}>{tm?.name || t("pred.tbd")}</span>;

  const cell = "px-2 py-3 align-middle";
  const border = { borderBottom: `1px solid ${C.line}` };

  // On row hover, a small line under each team name cycles between the
  // team's crowd influence and its total squad level, each with its icon.
  const [hover, setHover] = useState(false);
  const [metric, setMetric] = useState("influence");
  useEffect(() => {
    if (!hover) { setMetric("influence"); return; }
    const iv = setInterval(() => setMetric(m => (m === "influence" ? "level" : "influence")), 1600);
    return () => clearInterval(iv);
  }, [hover]);

  const peek = (side, align) => {
    const isInf = metric === "influence";
    const val = isInf
      ? (side === "home" ? match.homeInfluence : match.awayInfluence)
      : (side === "home" ? match.homeTotalLevel : match.awayTotalLevel);
    return (
      <span
        className={`flex items-center gap-1 text-[10px] font-bold mt-0.5 ${align === "right" ? "justify-end" : "justify-start"}`}
        style={{ height: 13, color: C.slate, ...mono, opacity: hover ? 1 : 0, transition: "opacity 140ms ease-out", pointerEvents: "none" }}
        title={isInf ? t("pred.influence") : t("pred.totalLevel")}
      >
        {isInf ? <Megaphone size={11} color={C.turf} /> : <ResourceIcon cell={RESOURCE_ICON.LEVEL} size={11} />}
        {fmtCompact(val ?? 0)}
      </span>
    );
  };

  return (
    <tr onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <td className={`${cell} text-right`} style={border}>
        <div className="flex flex-col items-end">{teamName(home)}</div>
        {peek("home", "right")}
      </td>
      <td className={cell} style={border}>
        <div className="flex justify-center"><Badge team={home} size={26} /></div>
      </td>
      <td className={`${cell} text-center`} style={border}>
        <button
          onClick={openMatch}
          disabled={!openMatch}
          title={t("pred.openMatch")}
          className="mx-auto flex flex-col items-center gap-0.5 group/link disabled:cursor-default"
        >
          {played
            ? <ScoreBoxes home={match.homeGoals} away={match.awayGoals} size={28} variant="invert" />
            : <span className="text-xs whitespace-nowrap group-hover/link:underline" style={{ color: C.slate, ...mono }}>{fmtTime(match.scheduledAt)}</span>}
          {openMatch && (
            <span className="inline-flex items-center gap-0.5 text-[9px] font-bold uppercase tracking-wide opacity-0 group-hover/link:opacity-100 transition-opacity" style={{ color: C.turf, ...font }}>{t("pred.matchLink")} <ArrowUpRight size={10} />
            </span>
          )}
        </button>
      </td>
      <td className={cell} style={border}>
        <div className="flex justify-center"><Badge team={away} size={26} /></div>
      </td>
      <td className={`${cell} text-left`} style={border}>
        <div className="flex flex-col items-start">{teamName(away)}</div>
        {peek("away", "left")}
      </td>
      <td className={`${cell} text-center`} style={border}>
        {hasSuper ? (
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
          <span className="text-[11px] whitespace-nowrap" style={{ color: C.slate, ...mono }}>{t("pred.stakeShort", { n: mine.stake })}</span>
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
                  className={`w-8 h-8 rounded-md text-xs font-bold flex items-center justify-center disabled:cursor-not-allowed shrink-0 group/chip ${pulsing ? "fl-anim-bet-place" : ""} ${clearingThis ? "fl-anim-bet-clear" : ""}`}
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
      <td className={`${cell} text-center`} style={border}>
        <button
          onClick={openMatch}
          disabled={!openMatch}
          title={t("pred.openMatch")}
          className="w-7 h-7 rounded-md inline-flex items-center justify-center transition-colors hover:bg-black/[0.05] disabled:opacity-30 disabled:cursor-default"
        >
          <ArrowUpRight size={15} color={C.slate} />
        </button>
      </td>
    </tr>
  );
}
