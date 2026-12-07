import React, { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { RiArrowLeftLine, RiMenuLine, RiSearchLine, RiMoonLine, RiSunLine } from "@remixicon/react";
import { Breadcrumb, BreadcrumbItem } from "@/components/base/breadcrumb/breadcrumb";
import { Button } from "@/components/base/buttons/button";
import { CommandPalette, CommandPaletteItem, CommandPaletteSection } from "@/components/base/command-palette/command-palette";
import { Drawer } from "@/components/base/drawer/drawer";
import { Toaster } from "@/components/base/toast/toast";
import { TemplateCopyProvider } from "@/components/foundations/template-copy/template-copy";
import { Loader } from "../ui.jsx";
import { mountAdminStyles } from "./styles.js";
import { AdminThemeProvider, useAdminTheme } from "./theme.jsx";
import AdminSidebar from "./AdminSidebar.jsx";
import { ADMIN_NAV, findAdminPage } from "./nav.js";
import { useAdminRoute } from "./route.js";
import { useAdminT, boarduiTranslator } from "./i18n.js";

const COLLAPSE_KEY = "fc.admin.sidebarCollapsed";

/**
 * Mounts the admin stylesheet (and removes it on the way out) before the
 * panel first renders, so nothing measures or paints unstyled.
 */
export default function AdminApp(props) {
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const unmount = mountAdminStyles();
    setReady(true);
    return unmount;
  }, []);
  if (!ready) return null;
  return (
    <AdminThemeProvider>
      <AdminShell {...props} />
    </AdminThemeProvider>
  );
}

/** Light / dark switch for the top bar. */
function ThemeToggle() {
  const { at } = useAdminT();
  const { theme, toggle } = useAdminTheme();
  const dark = theme === "dark";
  return (
    <Button
      variant="secondary" size="small" iconOnly
      leadingIcon={dark ? RiSunLine : RiMoonLine}
      aria-label={dark ? at("shell.lightMode") : at("shell.darkMode")}
      title={dark ? at("shell.lightMode") : at("shell.darkMode")}
      onClick={toggle}
    />
  );
}

/* ---------------------------------------------------------
   ADMIN SHELL — full-screen dashboard layout (BoardUI): grouped sidebar,
   top bar with breadcrumbs, Ctrl+K command palette, deep-linkable sections.
--------------------------------------------------------- */
function AdminShell({ user, onExit, onLogout }) {
  const { at, lang } = useAdminT();
  const { theme, toggle: toggleTheme } = useAdminTheme();
  const [page, navigate] = useAdminRoute();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(COLLAPSE_KEY) === "1"; } catch { return false; }
  });
  const toggleCollapsed = useCallback(() => {
    setCollapsed((c) => {
      try { localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1"); } catch { /* ignore */ }
      return !c;
    });
  }, []);

  const exit = useCallback(() => { onExit(); }, [onExit]);

  // Each section starts at the top.
  useEffect(() => { document.getElementById("admin-scroll")?.scrollTo({ top: 0 }); }, [page]);

  const current = findAdminPage(page);
  const title = at(current.labelKey);
  const groupLabel = at(`group.${current.group}`);
  const translate = boarduiTranslator(lang);

  const sidebarProps = {
    page, onNavigate: navigate, onOpenPalette: () => setPaletteOpen(true), onExit: exit, onLogout, user,
  };

  const shell = (
    <div className="admin-root flex h-dvh w-full gap-3 overflow-hidden bg-background-full lg:p-3">
      <div className="hidden lg:flex">
        <AdminSidebar {...sidebarProps} collapsed={collapsed} onToggleCollapsed={toggleCollapsed} />
      </div>

      <Drawer isOpen={mobileNav} onOpenChange={setMobileNav} placement="start" size="sm" aria-label={at("shell.openMenu")}
        className="dark !border-white/10 !bg-[#0b1420]">
        <AdminSidebar {...sidebarProps} mobile onClose={() => setMobileNav(false)} />
      </Drawer>

      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top bar */}
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border-table px-4 lg:px-6">
          <button
            type="button"
            onClick={() => setMobileNav(true)}
            aria-label={at("shell.openMenu")}
            className="-ms-1 cursor-pointer rounded-lg p-1.5 text-foreground-icon-secondary hover:bg-background-secondary-hover lg:hidden"
          >
            <RiMenuLine className="size-5" aria-hidden />
          </button>
          <Breadcrumb className="min-w-0 flex-1">
            <BreadcrumbItem onClick={() => navigate("stats")}>{at("shell.brandSub")}</BreadcrumbItem>
            <BreadcrumbItem>{groupLabel}</BreadcrumbItem>
            <BreadcrumbItem current>{title}</BreadcrumbItem>
          </Breadcrumb>
          <Button variant="secondary" size="small" leadingIcon={RiSearchLine} iconOnly aria-label={at("shell.search")} onClick={() => setPaletteOpen(true)} className="lg:hidden" />
          <ThemeToggle />
          <Button variant="secondary" size="small" leadingIcon={RiArrowLeftLine} onClick={exit} className="max-sm:hidden">
            {at("shell.backToGame")}
          </Button>
        </header>

        {/* Section */}
        <div id="admin-scroll" className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6 px-4 py-6 lg:px-8">
            <div className="flex flex-col gap-1">
              <span className="text-caption-1-medium uppercase tracking-wide text-text-tertiary">{groupLabel}</span>
              <h1 className="text-title-2-semibold text-text-primary">{title}</h1>
            </div>
            <React.Suspense fallback={<Loader />}>
              <AdminSection page={page} onNavigate={navigate} />
            </React.Suspense>
          </div>
        </div>
      </main>

      <CommandPalette
        isOpen={paletteOpen}
        onOpenChange={setPaletteOpen}
        aria-label={at("palette.label")}
        placeholder={at("palette.placeholder")}
        emptyState={at("palette.empty")}
        footer={false}
        onAction={(key) => {
          const k = String(key);
          if (k === "action:exit") exit();
          else if (k === "action:theme") toggleTheme();
          else navigate(k);
        }}
      >
        {ADMIN_NAV.map((g) => (
          <CommandPaletteSection key={g.group} title={at(`group.${g.group}`)}>
            {g.items.map((it) => (
              <CommandPaletteItem key={it.id} id={it.id} icon={it.icon} textValue={at(it.labelKey)}>
                {at(it.labelKey)}
              </CommandPaletteItem>
            ))}
          </CommandPaletteSection>
        ))}
        <CommandPaletteSection title={at("palette.actions")}>
          <CommandPaletteItem id="action:theme" icon={theme === "dark" ? RiSunLine : RiMoonLine}>{at("palette.toggleTheme")}</CommandPaletteItem>
          <CommandPaletteItem id="action:exit" icon={RiArrowLeftLine}>{at("palette.goGame")}</CommandPaletteItem>
        </CommandPaletteSection>
      </CommandPalette>

      <Toaster />
    </div>
  );

  return translate ? <TemplateCopyProvider translate={translate}>{shell}</TemplateCopyProvider> : shell;
}

/** Each section is its own lazy page under src/admin/pages. */
const PAGES = {
  stats: React.lazy(() => import("./pages/Dashboard.jsx")),
  leagues: React.lazy(() => import("./pages/Leagues.jsx")),
  pyramid: React.lazy(() => import("./pages/Pyramid.jsx")),
  teams: React.lazy(() => import("./pages/Teams.jsx")),
  fixtures: React.lazy(() => import("./pages/Fixtures.jsx")),
  calendar: React.lazy(() => import("./pages/EventCalendar.jsx")),
  events: React.lazy(() => import("./pages/Events.jsx")),
  seasonPass: React.lazy(() => import("./pages/SeasonPass.jsx")),
  users: React.lazy(() => import("./pages/Users.jsx")),
  bots: React.lazy(() => import("./pages/Bots.jsx")),
  referrals: React.lazy(() => import("./pages/Referrals.jsx")),
  forms: React.lazy(() => import("./pages/Forms.jsx")),
  announcements: React.lazy(() => import("./pages/Announcements.jsx")),
  polls: React.lazy(() => import("./pages/Polls.jsx")),
  changelog: React.lazy(() => import("./pages/Changelog.jsx")),
  settings: React.lazy(() => import("./pages/Settings.jsx")),
  archive: React.lazy(() => import("./pages/Archive.jsx")),
};

function AdminSection({ page, onNavigate }) {
  const Page = PAGES[page];
  return Page ? <Page onNavigate={onNavigate} /> : null;
}
