import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
  },
  build: {
    // flag-icons ships ~540 small SVGs; Vite's default inlines each as a
    // data: URI, putting every flag (~400 kB) into the main CSS. Emit them as
    // files instead so the browser only downloads the flags actually shown.
    assetsInlineLimit: (filePath) => (filePath.includes("flag-icons") ? false : undefined),
    rollupOptions: {
      output: {
        // Vendor code changes far less often than app code — splitting it
        // into its own chunk lets browsers cache it across deploys.
        manualChunks: {
          vendor: ["react", "react-dom"],
        },
      },
    },
  },
});
