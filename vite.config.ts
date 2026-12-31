import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { offlinePlugin } from "./scripts/offline-plugin.ts";

export default defineConfig({
  plugins: [react(), offlinePlugin()],
  build: { target: "es2022" },
  optimizeDeps: { include: ["pdfjs-dist", "mammoth", "jszip", "tesseract.js"] },
  server: { host: "127.0.0.1", strictPort: true },
});
