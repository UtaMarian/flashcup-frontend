import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

/*
  Admin light / dark theme. BoardUI's semantic tokens flip under `.dark`
  (src/boardui/styles/theme.css); the class goes on <html> so dialogs,
  drawers and toasts — portalled to <body> — follow it as well. The choice
  is remembered per browser; the first visit follows the OS setting.
*/
const KEY = "fc.admin.theme";
const ThemeContext = createContext({ theme: "light", toggle: () => {}, setTheme: () => {} });

function initialTheme() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch { /* ignore */ }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function AdminThemeProvider({ children }) {
  const [theme, setThemeState] = useState(initialTheme);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const setTheme = useCallback((t) => {
    setThemeState(t);
    try { localStorage.setItem(KEY, t); } catch { /* ignore */ }
  }, []);
  const toggle = useCallback(() => setTheme(theme === "dark" ? "light" : "dark"), [theme, setTheme]);

  const value = useMemo(() => ({ theme, setTheme, toggle }), [theme, setTheme, toggle]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useAdminTheme = () => useContext(ThemeContext);

/*
  Chart palette per theme — the validated data-viz defaults: the dark column
  is the same hues stepped for a dark surface, not an automatic flip.
*/
const VIZ_LIGHT = {
  series1: "#257de0", series2: "#f47230", negative: "#ec4647",
  grid: "#ebebeb", baseline: "#c9c9c9", axis: "#666666", text: "#191919",
};
const VIZ_DARK = {
  series1: "#338ced", series2: "#e76624", negative: "#eb6263",
  grid: "#2e2e2e", baseline: "#555555", axis: "#9c9c9c", text: "#efefef",
};

export function useViz() {
  const { theme } = useAdminTheme();
  return theme === "dark" ? VIZ_DARK : VIZ_LIGHT;
}
