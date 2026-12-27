import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The dev server forwards /api to the Express backend, so the browser only ever talks to one
// origin and no CORS setup is needed (R3 17). The port must match backend/.env (PORT).
// The end-to-end tests point it at their own backend with FENSPACE_API_URL. This file runs in
// Node when Vite starts; it is not part of the code sent to the browser.
const apiUrl = process.env.FENSPACE_API_URL ?? "http://localhost:3001";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": apiUrl,
    },
  },
});
