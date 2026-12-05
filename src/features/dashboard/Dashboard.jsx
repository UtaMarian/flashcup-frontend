import { useState, useEffect, useCallback } from "react";
import { Users, Trophy, Swords, Newspaper, ArrowRightLeft, ArrowUpRight, Megaphone, Clock } from "lucide-react";
import MissionsCard from "../../Missions.jsx";
import { AchievementSpotlight } from "../../Achievements.jsx";
import { api } from "../../lib/api";
import { C, font, mono, initials, normalizeTeam, fmtDate, fmtDateShort, Badge, Bar, Card, SectionTitle, PrimaryButton, ErrorNote, fmtCompact, postFont, RESOURCE_ICON, IconStat, CoverHeader, COVERS, Loader, SkeletonPost } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import { TeamPicker } from "../team/TeamPicker.jsx";
import { TrophyBanner, FeedPostCard, FeedEventRow } from "../feed/FeedPostCard.jsx";
import { RewardsPanel } from "./RewardsPanel.jsx";
import { ManagerPollFeed, TransferOffersFeed } from "../manager/ManageTeam.jsx";
import { DashboardEvents } from "../events/EventBanners.jsx";

function UpcomingMatchesCard({ fixtures, team, onOpenMatch, onOpenClub, onSeeAll }) {
  const { t } = useI18n();
  return (
    <div
      className="rounded-2xl overflow-hidden"
      style={{ border: "1px solid rgba(242,169,59,0.28)", boxShadow: "0 10px 30px -12px rgba(11,20,32,0.55)" }}
    >
      <div style={{ height: 3, background: `linear-gradient(90deg, transparent, ${C.amber}, transparent)` }} />
      <div className="px-5 py-3.5 flex items-center gap-2.5" style={{ background: "linear-gradient(135deg, #0B1420 0%, #123726 60%, #0B1420 100%)" }}>
        <span className="inline-flex items-center justify-center shrink-0" style={{ width: 26, height: 26, borderRadius: 7, background: `linear-gradient(135deg, ${C.amber}, ${C.amberDeep})`, boxShadow: `0 0 12px -2px ${C.amber}` }}>
          <Swords size={14} color="#0B1420" strokeWidth={2.6} />
        </span>
        <span className="text-sm font-bold uppercase tracking-[0.18em]" style={{ color: C.chalk, ...font }}>{t("umc.title")}</span>
      </div>
      <div className="p-3 flex flex-col gap-2" style={{ background: "radial-gradient(120% 80% at 50% 0%, #12281C 0%, #0B140F 100%)" }}>
        {fixtures.length === 0 && <span className="text-sm px-2 py-3" style={{ color: C.mist, ...font }}>{t("umc.none")}</span>}
        {fixtures.map(f => {
          const home = f.homeTeamId === team.id;
          const opp = home ? f.awayTeam : f.homeTeam;
          const accent = home ? "#2F9E5A" : "#D8483D";
          return (
            <div key={f.id} onClick={() => onOpenMatch(f.id)}
              className="group relative flex items-center gap-3 rounded-xl pl-4 pr-3 py-2.5 text-left transition-transform hover:scale-[1.015] cursor-pointer overflow-hidden"
              style={{ background: "linear-gradient(120deg, rgba(255,255,255,0.08), rgba(255,255,255,0.02))", border: "1px solid rgba(255,255,255,0.09)" }}>
              <span className="absolute left-0 inset-y-0" style={{ width: 4, background: accent, boxShadow: `0 0 10px 0 ${accent}` }} />
              <span
                className="inline-flex items-center justify-center shrink-0 text-[11px] font-bold"
                style={{ width: 22, height: 22, borderRadius: 6, background: `${accent}22`, color: accent, border: `1px solid ${accent}66`, ...font }}
                title={home ? t("umc.home") : t("umc.away")}
              >
                {home ? t("umc.homeAbbr") : t("umc.awayAbbr")}
              </span>
              <button
                onClick={(e) => { e.stopPropagation(); opp && onOpenClub?.(opp.id); }}
                className="min-w-0 flex-1 flex items-center gap-3 text-left"
              >
                <Badge team={normalizeTeam(opp)} size={26} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold truncate hover:underline" style={{ color: C.chalk, ...font }}>{opp?.name || t("umc.tbd")}</div>
                  <div className="text-[11px] inline-flex items-center gap-1 flex-wrap" style={{ color: C.mist, ...mono }}>
                    <Clock size={10} /> {fmtDate(f.scheduledAt)}
                    {f.league?.type && f.league.type !== "LIGA" && <span style={{ color: C.amber, ...font }}>· {t(`comp.${f.league.type}`)}</span>}
                  </div>
                </div>
              </button>
              <ArrowUpRight size={16} color={C.amber} className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
            </div>
          );
        })}
        <button
          onClick={onSeeAll}
          className="mt-1 w-full py-2 rounded-lg text-[11px] font-bold uppercase tracking-[0.18em] transition-colors hover:bg-[rgba(242,169,59,0.12)]"
          style={{ background: "transparent", color: C.amber, border: `1px solid ${C.amber}55`, ...font }}
        >
          {t("umc.allMatches")}
        </button>
      </div>
    </div>
  );
}

/** Game-wide admin announcement — a distinct amber card at the top of every
 *  player's dashboard feed, regardless of club. */
function AnnouncementCard({ announcement }) {
  const { t } = useI18n();
  const a = announcement;
  return (
    <Card style={{ borderColor: `${C.amber}66`, background: "#FFFBF2" }}>
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: "#FCEED2" }}>
          <Megaphone size={17} color={C.amberDeep} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] uppercase tracking-widest font-bold mb-1" style={{ color: C.amberDeep, ...font }}>
            {t("ann.feedEyebrow")}
          </div>
          {a.title && <div className="text-sm font-bold mb-0.5" style={{ color: C.ink, ...font }}>{a.title}</div>}
          <p className="text-sm whitespace-pre-wrap" style={{ color: C.ink, ...postFont }}>{a.text}</p>
          <div className="text-[11px] mt-1.5" style={{ color: C.slate, ...font }}>{fmtDateShort(a.createdAt)}</div>
        </div>
      </div>
    </Card>
  );
}

function AnnouncementsList({ announcements }) {
  if (!announcements?.length) return null;
  return (
    <div className="flex flex-col gap-3">
      {announcements.map(a => <AnnouncementCard key={a.id} announcement={a} />)}
    </div>
  );
}

export function Dashboard({ team, teamLoading, user,progression, setPage, onTeamChanged, onUserChanged, onOpenClub, onOpenMatch, onOpenPlayer }) {
  const { t } = useI18n();
  const [items, setItems] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [fixtures, setFixtures] = useState([]);
  const [error, setError] = useState("");

  const loadFeed = useCallback(() => {
    if (!team) { setLoading(false); return; }
    setLoading(true);
    api.getTeamFeed(team.id, 10).then(({ items }) => setItems(items)).catch(() => {}).finally(() => setLoading(false));
  }, [team?.id]);

  // Game-wide admin announcements — shown to every player regardless of team.
  useEffect(() => {
    api.listAnnouncements().then(({ announcements }) => setAnnouncements(announcements || [])).catch(() => {});
  }, []);

  useEffect(() => {
    loadFeed();
    if (team?.id) {
      // Next fixtures from every competition (league, cups, supercups), live ones first.
      api.getTeamMatches(team.id, "LIVE,SCHEDULED")
        .then(({ matches }) => setFixtures(matches.slice(0, 5)))
        .catch(() => {});
    }
  }, [team?.id, loadFeed]);

  const publish = async () => {
    if (!draft.trim() || !team) return;
    setError("");
    try {
      const { post } = await api.createTeamPost(team.id, draft.trim());
      setItems(prev => [{ kind: "post", at: post.createdAt, post }, ...prev]);
      setDraft("");
    } catch (e) { setError(e.message); }
  };

  const patchPost = (postId, nextPost) => {
    setItems(prev => nextPost === null
      ? prev.filter(it => !(it.kind === "post" && it.post.id === postId))
      : prev.map(it => (it.kind === "post" && it.post.id === postId) ? { ...it, post: nextPost } : it));
  };

  // The user has a club but its details haven't arrived yet: wait instead of
  // flashing the free-agent "Semnează" picker.
  if (!team && teamLoading) {
    return <div className="flex items-center justify-center py-24"><Loader size={34} /></div>;
  }

  if (!team) {
    return (
      <div className="flex flex-col gap-6">
        <SectionTitle title={t("nav.dashboard")} />
        <AnnouncementsList announcements={announcements} />
        <DashboardEvents setPage={setPage} />
        <TransferOffersFeed onResolved={onTeamChanged} />
        <TeamPicker onSigned={onTeamChanged} />
      </div>
    );
  }

  const xpIntoLevel = progression?.xpIntoLevel ?? 0;
  const xpForNextLevel = progression?.xpForNextLevel ?? null;

  return (
    <div className="flex flex-col gap-6">
      <CoverHeader image={COVERS.echipa} eyebrow={t("dash.feed", { team: team.name })} title={t("nav.dashboard")}>
        <IconStat dark iconCell={RESOURCE_ICON.LEVEL} label={t("dash.stat.level")} value={progression?.level ?? user.level} />
        <IconStat dark icon={Users} label={t("dash.stat.teammates")} value={team.players.length} />
        <IconStat dark icon={Newspaper} label={t("dash.stat.activity10")} value={items.length} />
      </CoverHeader>

      <DashboardEvents setPage={setPage} />

      <div className="grid lg:grid-cols-3 gap-6">
        {/* LEFT — the club feed */}
        <div className="lg:col-span-2 flex flex-col gap-4">
          <AnnouncementsList announcements={announcements} />
          <TransferOffersFeed onResolved={onTeamChanged} />

          <Card>
            <div className="flex gap-3">
              <div className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0" style={{ background: C.ink, color: C.chalk, ...postFont }}>{initials(`${user.firstName} ${user.lastName}`)}</div>
              <div className="flex-1">
                <textarea value={draft} onChange={e => setDraft(e.target.value)} placeholder={t("dash.postPlaceholder", { team: team.name })} rows={2}
                  className="w-full text-sm outline-hidden resize-none px-3.5 py-2.5 rounded-lg" style={{ border: `1px solid ${C.line}`, ...postFont }} />
                {error && <div className="mt-2"><ErrorNote>{error}</ErrorNote></div>}
                <div className="flex justify-end mt-2"><PrimaryButton onClick={publish} disabled={!draft.trim()}>{t("dash.post")}</PrimaryButton></div>
              </div>
            </div>
          </Card>

          {loading && (
            <div className="flex flex-col gap-4">
              <span className="sr-only" role="status" aria-live="polite">{t("common.loading")}</span>
              <SkeletonPost /><SkeletonPost /><SkeletonPost />
            </div>
          )}
          {!loading && items.length === 0 && <span className="text-sm" style={{ color: C.slate, ...font }}>{t("dash.noActivity")}</span>}

          {items.map(it => {
            if (it.kind === "post") {
              return it.post.type === "TROPHY"
                ? <TrophyBanner key={it.post.id} post={it.post} />
                : <FeedPostCard key={it.post.id} post={it.post} currentUser={user} onChanged={(np) => patchPost(it.post.id, np)} />;
            }
            if (it.kind === "transfer") {
              return (
                <FeedEventRow key={`tf-${it.id}`} icon={ArrowRightLeft}
                  accent={it.direction === "IN" ? C.turf : C.amberDeep}
                  tint={it.direction === "IN" ? "#E4F1E9" : "#FFF6E6"}
                  title={`${it.player.firstName} ${it.player.lastName}`}
                  detail={`${it.fromTeam?.name || t("dash.freeAgent")} → ${it.toTeam?.name || "?"}${it.fee > 0 ? ` · ${fmtCompact(it.fee)}` : ""}`}
                  at={it.at} />
              );
            }
            return (
              <FeedEventRow key={`tr-${it.id}`} icon={Trophy} accent={C.amberDeep} tint="#FCEED2"
                title={t("dash.trophyFeed", { name: it.competitionName })} detail={t("dash.season", { n: it.seasonNumber })} at={it.at} />
            );
          })}
        </div>

        {/* RIGHT — club header, then poll, rewards, matches, progress */}
        <div className="flex flex-col gap-6">
    
          <RewardsPanel onUserChanged={onUserChanged} onOpenMatch={onOpenMatch} onOpenClub={onOpenClub} />
          <MissionsCard onUserChanged={onUserChanged} />
          <AchievementSpotlight onUserChanged={onUserChanged} onOpenProfile={onOpenPlayer ? () => onOpenPlayer(user.id) : undefined} />
          <Card>
            <SectionTitle title={t("dash.progress")} />
            <div className="flex flex-col gap-4">
              <div>
                <div className="flex justify-between text-xs mb-1" style={{ ...font, color: C.slate }}>
                  <span>{t("dash.xpCurrent")}</span>
                  <span style={mono}>{xpIntoLevel}{xpForNextLevel ? ` / ${xpForNextLevel}` : ""}</span>
                </div>
                <Bar value={xpIntoLevel} max={xpForNextLevel || 1} color={C.amber} />
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1" style={{ ...font, color: C.slate }}><span>{t("dash.energy")}</span><span style={mono}>{user.energy} / 100</span></div>
                <Bar value={user.energy} color={C.turf} />
              </div>
            </div>
            <div className="mt-5">
              <PrimaryButton full onClick={() => setPage("training")}>{t("dash.goTraining")}</PrimaryButton>
            </div>
          </Card>
          <ManagerPollFeed team={team} onChanged={onTeamChanged} />

          

          <UpcomingMatchesCard fixtures={fixtures} team={team} onOpenMatch={onOpenMatch} onOpenClub={onOpenClub} onSeeAll={() => setPage("match")} />

          
        </div>
      </div>
    </div>
  );
}
