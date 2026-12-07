import { useState, useEffect, useCallback } from "react";
import { ArrowUpRight, Medal } from "lucide-react";
import { api } from "../../lib/api";
import { C, font, mono, Card, ErrorNote, ModalShell, fmtCompact, RESOURCE_ICON, ResourceIcon, LEVELUP_ART, MvpLigaTrophy, TeamLink } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import SeasonPassBadge from "../seasonPass/SeasonPassBadge.jsx";
import xpIcon from "../../img_background/xp_icon.webp";

/* ---------------------------------------------------------
   DASHBOARD — club feed (posts + comments + reactions + club
   events from the last 10 days), rewards to collect, upcoming
   matches. Manager proposal / poll live in the right rail.
--------------------------------------------------------- */
const COMP_TYPES = ["LIGA", "CUPA_INTERNA", "CUPA_CAMPIONILOR", "CUPA_INTERNATIONALA", "SUPERCUPA_NATIONALA", "SUPERCUPA_INTERNATIONALA"];

function RewardChip({ cell, value, suffix }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-bold" style={{ color: C.ink, ...mono }}>
      <ResourceIcon cell={cell} size={15} /> +{value}{suffix ? ` ${suffix}` : ""}
    </span>
  );
}

function LevelUpModal({ reward, onClose }) {
  const { t } = useI18n();
  return (
    <ModalShell onClose={onClose}>
      <div className="w-full max-w-sm rounded-2xl overflow-hidden fl-anim-pop" style={{ background: C.ink }} onClick={e => e.stopPropagation()}>
        <div className="relative" style={{ height: 200, backgroundImage: `linear-gradient(180deg, rgba(11,20,32,0.05), rgba(11,20,32,0.92)), url(${LEVELUP_ART})`, backgroundSize: "cover", backgroundPosition: "center" }}>
          <div className="absolute bottom-3 left-0 right-0 text-center">
            <div className="text-[11px] uppercase tracking-[0.3em] font-bold" style={{ color: C.amber, ...font }}>{t("lvlup.eyebrow")}</div>
            <div className="text-4xl font-bold" style={{ color: C.chalk, ...mono }}>{t("lvlup.level", { n: reward.level })}</div>
          </div>
        </div>
        <div className="p-6 text-center">
          <p className="text-base font-bold mb-4" style={{ color: C.chalk, ...font }}>{t("lvlup.congrats", { n: reward.level })}</p>
          <div className="flex items-center justify-center gap-5 mb-5">
            <span className="inline-flex items-center gap-1.5 text-sm font-bold" style={{ color: C.chalk, ...mono }}><ResourceIcon cell={RESOURCE_ICON.CASH} size={17} /> +{fmtCompact(reward.cash)}</span>
            <span className="inline-flex items-center gap-1.5 text-sm font-bold" style={{ color: C.chalk, ...mono }}><ResourceIcon cell={RESOURCE_ICON.TOKENS} size={17} /> +{reward.tokens}</span>
          </div>
          <button onClick={onClose} className="w-full py-2.5 rounded-lg text-sm font-bold uppercase tracking-wide" style={{ background: C.amber, color: C.ink, ...font }}>{t("lvlup.continue")}</button>
        </div>
      </div>
    </ModalShell>
  );
}

export function RewardsPanel({ onUserChanged, onOpenMatch, onOpenClub }) {
  const { t } = useI18n();
  const [data, setData] = useState({ matchRewards: [], levelUpRewards: [], seasonRewards: [], seasonPassRewards: [] });
  const [busy, setBusy] = useState(null);
  const [levelUp, setLevelUp] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api.listMyRewards().then(setData).catch(() => {});
  }, []);
  useEffect(load, [load]);

  const collectMatch = async (id) => {
    setBusy(`m:${id}`); setError("");
    try { await api.collectMatchReward(id); load(); onUserChanged?.(); }
    catch (e) { setError(e.message); } finally { setBusy(null); }
  };
  const collectLevel = async (id) => {
    setBusy(`l:${id}`); setError("");
    try {
      const { reward } = await api.collectLevelUpReward(id);
      setLevelUp(reward); load(); onUserChanged?.();
    } catch (e) { setError(e.message); } finally { setBusy(null); }
  };
  const collectSeason = async (id) => {
    setBusy(`s:${id}`); setError("");
    try { await api.collectSeasonReward(id); load(); onUserChanged?.(); }
    catch (e) { setError(e.message); } finally { setBusy(null); }
  };

  // Levels left uncollected in an ended Season Pass — collected all at once.
  const collectPass = async (passId) => {
    setBusy(`p:${passId}`); setError("");
    try { await api.claimSeasonPass(passId, "all"); load(); onUserChanged?.(); }
    catch (e) { setError(e.message); } finally { setBusy(null); }
  };

  const { matchRewards, levelUpRewards, seasonRewards = [], seasonPassRewards = [] } = data;
  const total = matchRewards.length + levelUpRewards.length + seasonRewards.length + seasonPassRewards.length;

  // Nothing to collect: no panel at all. It stays while the level-up card of
  // the last collect (or an error) is still on screen.
  if (total === 0 && !levelUp && !error) return null;

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-bold uppercase tracking-widest" style={{ color: C.ink, ...font }}>{t("rw.title")}</h3>
        {total > 0 && <span className="text-xs font-bold px-2 py-0.5 rounded-full" style={{ background: C.amber, color: C.ink, ...mono }}>{total}</span>}
      </div>
      {error && <div className="mb-3"><ErrorNote>{error}</ErrorNote></div>}

      <div className="flex flex-col gap-3">
        {seasonPassRewards.map(r => (
          <div key={r.passId} className="rounded-xl p-4 flex gap-3" style={{ background: "linear-gradient(135deg, #2A0E12, #0B1420)", border: `1px solid ${C.amber}` }}>
            <SeasonPassBadge season={r.seasonNumber} width={52} className="self-start" style={{ filter: r.completed ? "none" : "grayscale(0.8) brightness(0.8)" }} />
            <div className="min-w-0 flex-1">
              <span className="text-xs font-bold uppercase tracking-widest" style={{ color: C.amber, ...font }}>{t("rw.seasonPass", { n: r.seasonNumber })}</span>
              <div className="text-sm font-semibold mb-2" style={{ color: C.chalk, ...font }}>{t("rw.seasonPassLevels", { n: r.levels })}</div>
              <div className="flex items-center gap-4 mb-3 flex-wrap">
                {r.cash > 0 && <span className="inline-flex items-center gap-1 text-xs font-bold" style={{ color: C.chalk, ...mono }}><ResourceIcon cell={RESOURCE_ICON.CASH} size={15} /> +{fmtCompact(r.cash)}</span>}
                {r.tokens > 0 && <span className="inline-flex items-center gap-1 text-xs font-bold" style={{ color: C.chalk, ...mono }}><ResourceIcon cell={RESOURCE_ICON.TOKENS} size={15} /> +{r.tokens} {t("rw.token")}</span>}
                {r.energy > 0 && <span className="inline-flex items-center gap-1 text-xs font-bold" style={{ color: C.chalk, ...mono }}><ResourceIcon cell={RESOURCE_ICON.ENERGY} size={15} /> +{r.energy}</span>}
                {r.xp > 0 && <span className="inline-flex items-center gap-1 text-xs font-bold" style={{ color: C.chalk, ...mono }}><img src={xpIcon} alt="" style={{ width: 14, height: 15 }} /> +{fmtCompact(r.xp)} XP</span>}
              </div>
              <button onClick={() => collectPass(r.passId)} disabled={busy === `p:${r.passId}`}
                className="w-full py-2 rounded-lg text-xs font-bold uppercase tracking-wide disabled:opacity-50" style={{ background: C.amber, color: C.ink, ...font }}>
                {busy === `p:${r.passId}` ? "…" : t("rw.collectAll")}
              </button>
            </div>
          </div>
        ))}

        {seasonRewards.map(r => (
          <div key={r.id} className="rounded-xl p-4 flex gap-3" style={{ background: "linear-gradient(135deg, #2A2410, #0B1420)", border: `1px solid ${C.amber}` }}>
            <span className="fl-trophy-float shrink-0 inline-flex"><MvpLigaTrophy tier={r.rank} width={52} /></span>
            <div className="min-w-0 flex-1">
              <span className="text-xs font-bold uppercase tracking-widest" style={{ color: C.amber, ...font }}>{t("rw.mvpInfluence")} · {t("podium.n", { n: r.rank })}</span>
              <div className="text-sm font-semibold mb-2 truncate" style={{ color: C.chalk, ...font }}>{r.leagueName} · {t("dash.season", { n: r.seasonNumber })}</div>
              <div className="flex items-center gap-4 mb-3 flex-wrap">
                <span className="inline-flex items-center gap-1 text-xs font-bold" style={{ color: C.chalk, ...mono }}><ResourceIcon cell={RESOURCE_ICON.CASH} size={15} /> +{fmtCompact(r.cash)}</span>
                <span className="inline-flex items-center gap-1 text-xs font-bold" style={{ color: C.chalk, ...mono }}><ResourceIcon cell={RESOURCE_ICON.TOKENS} size={15} /> +{r.tokens} {t("rw.token")}</span>
              </div>
              <button onClick={() => collectSeason(r.id)} disabled={busy === `s:${r.id}`}
                className="w-full py-2 rounded-lg text-xs font-bold uppercase tracking-wide disabled:opacity-50" style={{ background: C.amber, color: C.ink, ...font }}>
                {busy === `s:${r.id}` ? "…" : t("rw.collect")}
              </button>
            </div>
          </div>
        ))}

        {levelUpRewards.map(r => (
          <div key={r.id} className="rounded-xl p-4" style={{ background: "linear-gradient(135deg, #161426, #2f0423)", border: `1px solid ${C.turf}` }}>
            <div className="flex items-center gap-1.5 mb-2">
              <ArrowUpRight size={15} color={C.amber} />
              <span className="text-xs font-bold uppercase tracking-widest" style={{ color: C.amber, ...font }}>{t("rw.levelReached", { n: r.level })}</span>
            </div>
            <div className="flex items-center gap-4 mb-3">
              <span className="inline-flex items-center gap-1 text-xs font-bold" style={{ color: C.chalk, ...mono }}><ResourceIcon cell={RESOURCE_ICON.CASH} size={15} /> +{fmtCompact(r.cash)}</span>
              <span className="inline-flex items-center gap-1 text-xs font-bold" style={{ color: C.chalk, ...mono }}><ResourceIcon cell={RESOURCE_ICON.TOKENS} size={15} /> +{r.tokens} {t("rw.token")}</span>
            </div>
            <button onClick={() => collectLevel(r.id)} disabled={busy === `l:${r.id}`}
              className="w-full py-2 rounded-lg text-xs font-bold uppercase tracking-wide disabled:opacity-50" style={{ background: C.amber, color: C.ink, ...font }}>
              {busy === `l:${r.id}` ? "…" : t("rw.collect")}
            </button>
          </div>
        ))}

        {matchRewards.map(r => {
          const m = r.match;
          return (
            <div key={r.id} className="rounded-xl p-4" style={{ background: r.isMvp ? "#FFF6E6" : "#F7F8F6", border: `1px solid ${r.isMvp ? C.amber : C.line}` }}>
              <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: C.slate, ...font }}>{COMP_TYPES.includes(r.competitionType) ? t("comp." + r.competitionType) : t("rw.matchFallback")}</span>
                {r.isMvp && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full" style={{ background: C.amber, color: C.ink, ...font }}>
                    <Medal size={11} /> MVP
                  </span>
                )}
              </div>
              <div className="text-sm font-semibold mb-2 flex items-center gap-1.5 flex-wrap" style={{ color: C.ink, ...font }}>
                <TeamLink team={m?.homeTeam} size={16} onClick={onOpenClub} nameStyle={{ fontSize: 13 }} />
                <span style={{ color: C.slate }}>vs</span>
                <TeamLink team={m?.awayTeam} size={16} onClick={onOpenClub} nameStyle={{ fontSize: 13 }} />
                {m?.id && onOpenMatch && (
                  <button onClick={() => onOpenMatch(m.id)} className="ml-auto inline-flex items-center gap-0.5 text-[10px] font-bold uppercase" style={{ color: C.turf, ...font }}>
                    {t("rw.matchLink")} <ArrowUpRight size={11} />
                  </button>
                )}
              </div>
              <div className="flex items-center gap-4 mb-3 flex-wrap">
                <RewardChip cell={RESOURCE_ICON.CASH} value={fmtCompact(r.cash)} />
                <RewardChip cell={RESOURCE_ICON.ENERGY} value={r.energy} />
                {r.tokens > 0 && <RewardChip cell={RESOURCE_ICON.TOKENS} value={r.tokens} suffix={t("rw.token")} />}
              </div>
              <button onClick={() => collectMatch(r.id)} disabled={busy === `m:${r.id}`}
                className="w-full py-2 rounded-lg text-xs font-bold uppercase tracking-wide disabled:opacity-50" style={{ background: C.turf, color: C.chalk, ...font }}>
                {busy === `m:${r.id}` ? "…" : t("rw.collect")}
              </button>
            </div>
          );
        })}
      </div>

      {levelUp && <LevelUpModal reward={levelUp} onClose={() => setLevelUp(null)} />}
    </Card>
  );
}
