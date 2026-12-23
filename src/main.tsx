import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "react-router/dom";
import { queryClient } from "./api/queryClient";
import { applyTheme, readTheme } from "./app/theme";
import { createAppRouter } from "./app/router";
import "./styles/atlas.css";
import "./styles/content.css";
import "./styles/tables.css";
import "./styles/text.css";
import "./styles/charts.css";
import "./styles/incident.css";
import "./styles/shell.css";
import "./styles/tailwind.css";

// The CSP forbids an inline script, so the stored theme is applied as the first thing the
// bundle does, before React renders (a first paint on the system scheme is the price).
applyTheme(readTheme());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={createAppRouter()} />
    </QueryClientProvider>
  </StrictMode>,
);
