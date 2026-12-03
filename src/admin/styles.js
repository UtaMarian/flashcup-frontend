import adminCss from "./admin.css?inline";

/*
  The admin stylesheet is present only while the admin panel is mounted.

  It carries its own Tailwind utilities (`hidden`, `flex`, …). If it stayed in
  the page after leaving the admin, its rules — loaded after the game's
  stylesheet — would win the cascade over the game's responsive variants
  (e.g. `hidden` over `md:flex`) and break the player layout. So instead of a
  normal CSS import, the processed CSS is inlined into the chunk and added /
  removed as a <style> element around the panel's lifetime.

  `admin-active` on <html> scopes the admin font and page colours, and lets
  portalled overlays (dialogs, drawers, toasts) pick them up too.
*/
let users = 0;
let el = null;

export function mountAdminStyles() {
  if (users++ === 0) {
    el = document.createElement("style");
    el.setAttribute("data-admin-styles", "");
    el.textContent = adminCss;
    document.head.appendChild(el);
    document.documentElement.classList.add("admin-active");
  }
  return () => {
    if (--users === 0) {
      el?.remove();
      el = null;
      document.documentElement.classList.remove("admin-active", "dark");
    }
  };
}
