import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: {
    // BoardUI components (src/boardui, copied from the boardui CLI) import
    // each other through "@/…". Only the admin panel uses them.
    alias: { "@": fileURLToPath(new URL("./src/boardui", import.meta.url)) },
  },
  server: {
    port: 5173,
  },
  build: {
    // flag-icons ships ~540 small SVGs; Vite's default inlines each as a
    // data: URI, putting every flag (~400 kB) into the main CSS. Emit them as
    // files instead so the browser only downloads the flags actually shown.
    assetsInlineLimit: (filePath) => (filePath.includes("flag-icons") ? false : undefined),
    rollupOptions: {
      // BoardUI files start with Next.js's "use client" directive, which is
      // meaningless in a Vite SPA; silence the per-file warning about it.
      onwarn(warning, warn) {
        if (warning.code === "MODULE_LEVEL_DIRECTIVE" && /use client/.test(warning.message)) return;
        warn(warning);
      },
      output: {
        // Vendor code changes far less often than app code — splitting it
        // into its own chunk lets browsers cache it across deploys.
        manualChunks: {
          vendor: ["react", "react-dom", "react-dom/client"],
        },
      },
    },
  },
});
