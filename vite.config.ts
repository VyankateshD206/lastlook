import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: { target: "es2022" },
  optimizeDeps: { include: ["pdfjs-dist", "mammoth", "jszip", "tesseract.js"] },
  server: { host: "127.0.0.1", strictPort: true },
});
