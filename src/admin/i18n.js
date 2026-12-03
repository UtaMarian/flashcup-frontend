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
    "shell.darkMode": "Temă întunecată",
    "shell.lightMode": "Temă luminoasă",
    "palette.toggleTheme": "Schimbă tema (luminoasă / întunecată)",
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
    "common.all": "Toate",
    "common.allMasc": "Toți",
    "common.cancel": "Renunță",
    "common.save": "Salvează",
    "common.filters": "Filtre",
    "users.count": "{n} utilizatori",
    "users.allRoles": "Toate rolurile",
    "users.allStatuses": "Toate statusurile",
    "users.registered": "Înregistrat",
    "users.position": "Poziție",
    "users.team": "Echipă",
    "users.role": "Rol",
    "users.details": "Detalii utilizator",
    "users.grant": "Acordă resurse",
    "users.grantHint": "Se adaugă la soldul actual. Un număr negativ scade.",
    "users.grantBtn": "Acordă",
    "users.danger": "Acces la cont",
    "users.banTitle": "Banezi contul lui {name}?",
    "users.banDesc": "Jucătorul nu se mai poate conecta până îl reactivezi.",
    "users.unbanTitle": "Reactivezi contul lui {name}?",
    "users.unbanDesc": "Jucătorul se va putea conecta din nou.",
    "users.adminTitle": "Faci din {name} administrator?",
    "users.adminDesc": "Va avea acces complet la panoul admin.",
    "users.suspended": "Contul e suspendat automat (ex. vot de neîncredere); nu se poate bana sau reactiva de aici.",
    "users.toast.team": "Echipa a fost actualizată",
    "users.toast.role": "Rolul a fost schimbat",
    "users.toast.grant": "Resursele au fost acordate",
    "users.toast.ban": "Contul a fost banat",
    "users.toast.unban": "Contul a fost reactivat",
    "users.toast.error": "Acțiunea a eșuat",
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
    "shell.darkMode": "Dark mode",
    "shell.lightMode": "Light mode",
    "palette.toggleTheme": "Toggle light / dark theme",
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
    "common.all": "All",
    "common.allMasc": "All",
    "common.cancel": "Cancel",
    "common.save": "Save",
    "common.filters": "Filters",
    "users.count": "{n} users",
    "users.allRoles": "All roles",
    "users.allStatuses": "All statuses",
    "users.registered": "Registered",
    "users.position": "Position",
    "users.team": "Team",
    "users.role": "Role",
    "users.details": "User details",
    "users.grant": "Grant resources",
    "users.grantHint": "Added to the current balance. A negative number subtracts.",
    "users.grantBtn": "Grant",
    "users.danger": "Account access",
    "users.banTitle": "Ban {name}'s account?",
    "users.banDesc": "They can't sign in until you reactivate the account.",
    "users.unbanTitle": "Reactivate {name}'s account?",
    "users.unbanDesc": "They will be able to sign in again.",
    "users.adminTitle": "Make {name} an administrator?",
    "users.adminDesc": "They will get full access to the admin panel.",
    "users.suspended": "The account is suspended automatically (e.g. a no-confidence vote); it can't be banned or reactivated here.",
    "users.toast.team": "Team updated",
    "users.toast.role": "Role changed",
    "users.toast.grant": "Resources granted",
    "users.toast.ban": "Account banned",
    "users.toast.unban": "Account reactivated",
    "users.toast.error": "The action failed",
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
