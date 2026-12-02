# BoardUI (vendored)

Free BoardUI components (MIT, https://www.boardui.com — `boardui` CLI v0.5.11),
copied here with `npx boardui add …` and used **only by the admin panel**
(`src/admin`). Files import each other through the `@/` alias, which
`vite.config.js` points at this folder.

## Local changes

- `styles/globals.css` → `styles/boardui.css`: dropped the `tailwindcss` import
  and moved the html/body/form-control resets under `.admin-root`, so the
  player UI is untouched.
- `styles/theme.css`: accent ramp re-tinted to the FlashCup green; `--font-sans`
  and `--font-mono` fall back to Tailwind's defaults outside `.admin-root`.
- `breadcrumb.tsx`: `next/link` replaced with a plain `<a>`.
- Removed demo-only pieces (template sidebar/menus, settings modal, theme
  toggle, medical cards).

To add another component, run the CLI in a scratch project
(`BOARDUI_TELEMETRY_DISABLED=1 npx boardui add <name> -y -d src`) and copy the
new files here, keeping the changes above.
