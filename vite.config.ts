/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// The /api/v1 proxy is for development against a port-forwarded agent; tests never use it
// (they stub fetch) and production is nginx's job.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The CSP has no font-src, so default-src 'self' refuses a data: font: every font stays a file, however small.
  build: { assetsInlineLimit: (file) => (file.endsWith(".woff2") ? false : undefined) },
  // Not the string form: it rewrites Host, and the agent then refuses sign-in (Origin must match Host).
  server: { proxy: { "/api/v1": { target: "http://localhost:3000", changeOrigin: false } } },
  test: {
    environment: "jsdom",
    setupFiles: ["src/test/setup.ts"],
    css: false,
    // userEvent typing in the page tests is slow on a loaded Pi or runner: 5 s was missed once in six runs under load.
    testTimeout: 20_000,
  },
});
