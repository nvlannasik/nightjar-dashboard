/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// The /api/v1 proxy is for development against a port-forwarded agent; tests never use it
// (they stub fetch) and production is nginx's job.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy: { "/api/v1": "http://localhost:3000" } },
  test: {
    environment: "jsdom",
    setupFiles: ["src/test/setup.ts"],
    css: false,
  },
});
