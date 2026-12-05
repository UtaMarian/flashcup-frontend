import React from "react";
import { RiArrowLeftLine, RiLogoutBoxRLine, RiSearchLine, RiSideBarFill, RiCloseLine } from "@remixicon/react";
import { Kbd } from "@/components/base/kbd/kbd";
import { cx } from "@/utils/cx";
import logoImg from "../img_background/logo.webp";
import { ADMIN_NAV } from "./nav.js";
import { useAdminT } from "./i18n.js";
import { adminHref } from "./route.js";

/*
  Admin sidebar, built on BoardUI's dashboard-sidebar recipe (floating panel,
  gradient selected row, labels that fade as the rail collapses) but with
  FlashCup's grouped sections instead of the template's demo menus.
*/

function Fade({ collapsed, children, className }) {
  return (
    <span
      className={cx(
        "flex min-w-0 items-center overflow-hidden transition-[max-width,opacity,filter] duration-300 ease-in-out",
        collapsed ? "max-w-0 opacity-0 blur-[3px]" : "max-w-full opacity-100 blur-0",
        className,
      )}
    >
      {children}
    </span>
  );
}

function NavRow({ icon: Icon, label, selected, collapsed, onClick, href }) {
  return (
    <a
      href={href}
      onClick={(e) => { if (onClick) { e.preventDefault(); onClick(); } }}
      aria-current={selected ? "page" : undefined}
      title={collapsed ? label : undefined}
      className={cx(
        "flex items-center overflow-hidden rounded-2lg p-2 outline-none",
        "transition-[width,background-color] duration-300 ease-in-out",
        "focus-visible:ring-2 focus-visible:ring-border-focus-ring",
        collapsed ? "w-9" : "w-full",
        selected
          ? "bg-linear-to-b from-accent-500 to-accent-600 shadow-nav-selected"
          : "hover:bg-white/8",
      )}
    >
      <span className="flex min-w-0 items-center gap-2">
        <Icon className={cx("size-5 shrink-0", selected ? "text-white" : "text-foreground-icon-secondary")} aria-hidden />
        <Fade collapsed={collapsed}>
          <span className={cx("text-body-medium whitespace-nowrap", selected ? "text-white" : "text-text-secondary")}>
            {label}
          </span>
        </Fade>
      </span>
    </a>
  );
}

export default function AdminSidebar({
  page, onNavigate, collapsed = false, onToggleCollapsed, mobile = false, onClose,
  onOpenPalette, onExit, onLogout, user,
}) {
  const { at } = useAdminT();
  const isCollapsed = mobile ? false : collapsed;
  const name = [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.email || "";
  const initials = name.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase() || "A";

  return (
    <aside
      className={cx(
        // Always dark, whatever the panel theme: `dark` flips the BoardUI tokens inside.
        "dark flex h-full shrink-0 flex-col justify-between overflow-hidden text-text-primary",
        mobile ? "w-full p-3" : "rounded-3xl border border-white/8 bg-[#0b1420] shadow-sidebar",
        !mobile && "transition-[width] duration-300 ease-in-out",
        !mobile && (isCollapsed ? "w-[60px] px-[11px] py-3" : "w-[248px] p-3"),
      )}
    >
      <div className="-m-2 flex min-h-0 w-[calc(100%+16px)] flex-col gap-4 overflow-y-auto p-2 [scrollbar-width:none]">
        {/* Brand + collapse control */}
        <div className={cx("flex w-full", isCollapsed ? "flex-col-reverse items-start gap-2.5" : "items-center justify-between")}>
          <div className="flex min-w-0 items-center gap-2.5">
            <img src={logoImg} alt="" className="size-9 shrink-0 rounded-xl object-contain" />
            <Fade collapsed={isCollapsed} className="flex-col items-start">
              <span className="text-body-semibold whitespace-nowrap text-text-primary">{at("shell.brand")}</span>
              <span className="text-caption-1-medium whitespace-nowrap text-text-tertiary">{at("shell.brandSub")}</span>
            </Fade>
          </div>
          {mobile ? (
            <button type="button" aria-label={at("shell.closeMenu")} onClick={onClose} className="cursor-pointer p-1 text-foreground-icon-secondary">
              <RiCloseLine className="size-5" aria-hidden />
            </button>
          ) : (
            <button
              type="button"
              aria-label={isCollapsed ? at("shell.expand") : at("shell.collapse")}
              aria-expanded={!isCollapsed}
              onClick={onToggleCollapsed}
              className={cx("cursor-pointer text-foreground-icon-secondary", isCollapsed && "flex w-9 items-center justify-center")}
            >
              <RiSideBarFill className={cx("size-5 transition-transform duration-300", isCollapsed ? "" : "-scale-x-100")} aria-hidden />
            </button>
          )}
        </div>

        {/* Search → command palette */}
        <button
          type="button"
          onClick={onOpenPalette}
          title={isCollapsed ? at("shell.search") : undefined}
          className={cx(
            "flex cursor-pointer items-center gap-2 rounded-full bg-white/8 p-2 hover:bg-white/12",
            "transition-[width] duration-300 ease-in-out",
            isCollapsed ? "w-9" : "w-full",
          )}
        >
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <RiSearchLine className="size-5 shrink-0 text-foreground-icon-secondary" aria-hidden />
            <Fade collapsed={isCollapsed}>
              <span className="text-body-medium whitespace-nowrap text-text-secondary">{at("shell.search")}</span>
            </Fade>
          </span>
          <Fade collapsed={isCollapsed}><Kbd>Ctrl K</Kbd></Fade>
        </button>

        {/* Grouped navigation */}
        <nav className="flex w-full flex-col gap-4">
          {ADMIN_NAV.map((g) => (
            <div key={g.group} className="flex flex-col gap-1">
              <div className={cx("h-4 px-2 transition-opacity duration-300", isCollapsed ? "opacity-0" : "opacity-100")}>
                <span className="text-caption-1-medium whitespace-nowrap uppercase tracking-wide text-text-tertiary">
                  {at(`group.${g.group}`)}
                </span>
              </div>
              {g.items.map((it) => (
                <NavRow
                  key={it.id}
                  icon={it.icon}
                  label={at(it.labelKey)}
                  href={adminHref(it.id)}
                  selected={page === it.id}
                  collapsed={isCollapsed}
                  onClick={() => { onNavigate(it.id); if (mobile) onClose?.(); }}
                />
              ))}
            </div>
          ))}
        </nav>
      </div>

      {/* Footer: back to game, account */}
      <div className="flex w-full shrink-0 flex-col gap-2 pt-3">
        <NavRow icon={RiArrowLeftLine} label={at("shell.backToGame")} collapsed={isCollapsed} onClick={onExit} href="#" />
        <div className={cx("flex items-center gap-2.5 rounded-2xl bg-white/6 p-1.5", isCollapsed ? "w-9 justify-center p-0.5" : "w-full")}>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-100 text-caption-1-semibold text-accent-800">
            {initials}
          </span>
          <Fade collapsed={isCollapsed} className="flex-1 flex-col items-start">
            <span className="w-full truncate text-body-2-medium text-text-primary">{name}</span>
            <span className="text-caption-1-regular text-text-tertiary">{at("shell.admin")}</span>
          </Fade>
          {!isCollapsed && (
            <button type="button" onClick={onLogout} aria-label={at("shell.logout")} title={at("shell.logout")} className="cursor-pointer rounded-lg p-1.5 text-foreground-icon-secondary hover:bg-white/10">
              <RiLogoutBoxRLine className="size-[18px]" aria-hidden />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
