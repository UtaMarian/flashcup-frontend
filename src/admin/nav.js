import {
  RiDashboardLine, RiTrophyLine, RiShieldLine, RiFootballLine, RiCalendarLine, RiSparklingLine,
  RiGroupLine, RiInboxLine, RiMegaphoneLine, RiFileList3Line, RiSettings4Line, RiArchiveLine, RiRobot2Line, RiStackLine, RiAwardLine, RiUserSharedLine, RiChatPollLine,
} from "@remixicon/react";

/*
  Admin navigation, grouped by job. `id` is also the URL hash segment
  (#/admin/<id>) and, for the original tabs, the suffix of the existing
  `adm.tab.<id>` translation key.
*/
export const ADMIN_NAV = [
  {
    group: "overview",
    items: [{ id: "stats", icon: RiDashboardLine, labelKey: "adm.page.dashboard" }],
  },
  {
    group: "competitions",
    items: [
      { id: "leagues", icon: RiTrophyLine, labelKey: "adm.tab.leagues" },
      { id: "pyramid", icon: RiStackLine, labelKey: "adm.page.pyramid" },
      { id: "teams", icon: RiShieldLine, labelKey: "adm.tab.teams" },
      { id: "fixtures", icon: RiFootballLine, labelKey: "adm.tab.fixtures" },
      { id: "calendar", icon: RiCalendarLine, labelKey: "adm.tab.calendar" },
      { id: "events", icon: RiSparklingLine, labelKey: "adm.tab.events" },
      { id: "seasonPass", icon: RiAwardLine, labelKey: "adm.page.seasonPass" },
    ],
  },
  {
    group: "community",
    items: [
      { id: "users", icon: RiGroupLine, labelKey: "adm.tab.users" },
      { id: "bots", icon: RiRobot2Line, labelKey: "adm.tab.bots" },
      { id: "referrals", icon: RiUserSharedLine, labelKey: "adm.page.referrals" },
      { id: "forms", icon: RiInboxLine, labelKey: "nav.forms" },
      { id: "announcements", icon: RiMegaphoneLine, labelKey: "adm.tab.announcements" },
      { id: "polls", icon: RiChatPollLine, labelKey: "adm.page.polls" },
    ],
  },
  {
    group: "content",
    items: [{ id: "changelog", icon: RiFileList3Line, labelKey: "adm.tab.changelog" }],
  },
  {
    group: "system",
    items: [
      { id: "settings", icon: RiSettings4Line, labelKey: "adm.tab.settings" },
      { id: "archive", icon: RiArchiveLine, labelKey: "adm.tab.archive" },
    ],
  },
];

export const ADMIN_PAGES = ADMIN_NAV.flatMap((g) => g.items.map((it) => ({ ...it, group: g.group })));
export const DEFAULT_ADMIN_PAGE = "stats";
export const findAdminPage = (id) => ADMIN_PAGES.find((p) => p.id === id);
