import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  // Prevent Vite's file watcher from touching the Rust build dir, which
  // Cargo is actively writing .exe files to (avoids EBUSY crashes under tauri dev).
  clearScreen: false,
  server: {
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  // NOTE: sql.js must NOT be excluded from optimizeDeps. It ships as a
  // CJS/UMD bundle; when excluded, Vite serves it unbundled in dev with no
  // ESM interop and `import("sql.js")` yields no callable initializer,
  // which left the app stuck on the loading screen. Prebundling is what
  // makes the browser (dev) storage path work.
});
