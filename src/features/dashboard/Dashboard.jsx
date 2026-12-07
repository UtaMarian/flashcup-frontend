import { useState, useEffect, useCallback } from "react";
import { Trophy, ArrowRightLeft, Megaphone } from "lucide-react";
import MissionsCard from "./Missions.jsx";
import { AchievementSpotlight } from "./Achievements.jsx";
import { api } from "../../lib/api";
import { C, font, initials, fmtDateShort, Card, SectionTitle, PrimaryButton, ErrorNote, fmtCompact, postFont, Loader, SkeletonPost } from "../../ui.jsx";
import { useI18n } from "../../i18n.jsx";
import { TeamPicker } from "../team/TeamPicker.jsx";
import { TrophyBanner, FeedPostCard, FeedEventRow } from "../feed/FeedPostCard.jsx";
import { RewardsPanel } from "./RewardsPanel.jsx";
import SeasonPassCard from "../seasonPass/SeasonPassCard.jsx";
import { ManagerPollFeed, TransferOffersFeed } from "../manager/ManageTeam.jsx";
import { DashboardEvents } from "../events/EventBanners.jsx";
import HomeHero from "./HomeHero.jsx";
import UpcomingMatchesCard from "./UpcomingMatches.jsx";
import ProgressCard from "./ProgressCard.jsx";
import { GlobalPolls } from "../polls/GlobalPolls.jsx";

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
        <GlobalPolls />
        <DashboardEvents setPage={setPage} />
        <TransferOffersFeed onResolved={onTeamChanged} />
        <TeamPicker onSigned={onTeamChanged} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <HomeHero team={team} user={user} progression={progression} activityCount={items.length} onOpenTeam={() => setPage("team")} />

      <DashboardEvents setPage={setPage} />

      {/* Desktop: feed on the left (2/3), the rail on the right. On a phone the
          rail is split: what needs a tap now (pass, rewards, next match) comes
          before the feed, the rest after it. */}
      <div className="grid lg:grid-cols-3 lg:grid-rows-[auto_1fr] gap-6 items-start">
        {/* RAIL, top — season pass, rewards to collect, next matches */}
        <div className="flex flex-col gap-6 min-w-0 lg:col-start-3 lg:row-start-1">
          <SeasonPassCard onOpen={() => setPage("seasonPass")} />
          <RewardsPanel onUserChanged={onUserChanged} onOpenMatch={onOpenMatch} onOpenClub={onOpenClub} />
          <UpcomingMatchesCard fixtures={fixtures} team={team} onOpenMatch={onOpenMatch} onOpenClub={onOpenClub} onSeeAll={() => setPage("match")} />
        </div>

        {/* FEED — the club wall */}
        <div className="flex flex-col gap-4 min-w-0 lg:col-span-2 lg:col-start-1 lg:row-start-1 lg:row-span-2">
          <AnnouncementsList announcements={announcements} />
          <GlobalPolls />
          <TransferOffersFeed onResolved={onTeamChanged} />

          <h2 className="text-lg font-bold uppercase tracking-wide -mb-1" style={{ color: C.ink, ...font }}>{t("dash.feed", { team: team.name })}</h2>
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

        {/* RAIL, bottom — missions, progress, achievements, manager vote */}
        <div className="flex flex-col gap-6 min-w-0 lg:col-start-3 lg:row-start-2">
          <MissionsCard onUserChanged={onUserChanged} />
          <ProgressCard user={user} progression={progression} onTrain={() => setPage("training")} />
          <AchievementSpotlight onUserChanged={onUserChanged} onOpenProfile={onOpenPlayer ? () => onOpenPlayer(user.id) : undefined} />
          <ManagerPollFeed team={team} onChanged={onTeamChanged} />
        </div>
      </div>
    </div>
  );
}
