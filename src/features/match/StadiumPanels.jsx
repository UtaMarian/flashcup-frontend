import { Shirt, AlertTriangle } from "lucide-react";
import { C, font, mono, Badge, Card, PositionBadge, positionColor, FlagIcon, fmtCompact, FORMATIONS, HOME_BLUE, AWAY_RED } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";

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

export function VersusPanel({ homeTeam, awayTeam, homeInfluence, awayInfluence, homeLevel, awayLevel, onOpenClub }) {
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
export function StadiumTabs({ tabs, active, onChange }) {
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

export function InfluenceAuthorsTab({ match, homeTeam, awayTeam }) {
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

export function LineupsTab({ match, homeTeam, awayTeam }) {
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
