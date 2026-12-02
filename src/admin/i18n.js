import { useCallback } from "react";
import { useI18n } from "../i18n.jsx";

/*
  Strings for the redesigned admin shell. They live in the lazy admin chunk
  rather than the main dictionaries, so players never download them. The
  admin is used in Romanian or English; every other language falls back to
  English here. Keys that already exist in the main dictionaries (adm.tab.*,
  nav.*) keep coming from useI18n().
*/
const STRINGS = {
  ro: {
    "shell.brand": "Flash Cup",
    "adm.page.dashboard": "Dashboard",
    "shell.brandSub": "Panou admin",
    "shell.backToGame": "Înapoi la joc",
    "shell.search": "Caută…",
    "shell.openMenu": "Deschide meniul",
    "shell.closeMenu": "Închide meniul",
    "shell.collapse": "Restrânge meniul",
    "shell.expand": "Extinde meniul",
    "shell.logout": "Deconectare",
    "shell.admin": "Administrator",
    "group.overview": "Prezentare",
    "group.competitions": "Competiții",
    "group.community": "Comunitate",
    "group.content": "Conținut",
    "group.system": "Sistem",
    "palette.label": "Paletă de comenzi",
    "palette.placeholder": "Caută o secțiune sau o acțiune…",
    "palette.empty": "Niciun rezultat",
    "palette.pages": "Secțiuni",
    "palette.actions": "Acțiuni",
    "palette.goGame": "Înapoi la joc",
  },
  en: {
    "shell.brand": "Flash Cup",
    "adm.page.dashboard": "Dashboard",
    "shell.brandSub": "Admin panel",
    "shell.backToGame": "Back to game",
    "shell.search": "Search…",
    "shell.openMenu": "Open menu",
    "shell.closeMenu": "Close menu",
    "shell.collapse": "Collapse sidebar",
    "shell.expand": "Expand sidebar",
    "shell.logout": "Log out",
    "shell.admin": "Administrator",
    "group.overview": "Overview",
    "group.competitions": "Competitions",
    "group.community": "Community",
    "group.content": "Content",
    "group.system": "System",
    "palette.label": "Command palette",
    "palette.placeholder": "Search a section or an action…",
    "palette.empty": "No results",
    "palette.pages": "Sections",
    "palette.actions": "Actions",
    "palette.goGame": "Back to game",
  },
};

/** Romanian copy for BoardUI's built-in English labels (pagination, empty states…). */
const BOARDUI_RO = {
  "No results": "Niciun rezultat",
  "Previous": "Înapoi",
  "Next": "Înainte",
  "Close": "Închide",
  "Search": "Caută",
  "Search…": "Caută…",
  "Clear search": "Șterge căutarea",
  "Loading": "Se încarcă",
  "Select all": "Selectează tot",
  "Breadcrumb": "Navigare",
  "Command palette": "Paletă de comenzi",
};

export function useAdminT() {
  const { lang, t } = useI18n();
  const table = STRINGS[lang] || STRINGS.en;
  const at = useCallback(
    (key, vars) => {
      let s = table[key] ?? STRINGS.en[key] ?? t(key, vars);
      if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`));
      return s;
    },
    [table, t],
  );
  return { at, t, lang };
}

/** Translator handed to BoardUI's TemplateCopyProvider. */
export function boarduiTranslator(lang) {
  if (lang !== "ro") return null;
  return (text) => BOARDUI_RO[text] ?? text;
}
