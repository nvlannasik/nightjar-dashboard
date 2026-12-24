import { screen } from "@testing-library/react";
import type { components } from "../api/schema";
import { incidents, openCount } from "./fixtures";
import { json, meOf, mockApi, renderApp } from "./harness";

type Page = components["schemas"]["IncidentPage"];

/** Serves /incidents from `answer`, keeping each request's query for the test to read. */
export function api(answer: (q: URLSearchParams) => Response | Promise<Response> = () => json(200, incidents)) {
  const asked: URLSearchParams[] = [];
  mockApi({
    "GET /auth/me": () => json(200, meOf()),
    "GET /incidents": (req) => { const q = new URL(req.url).searchParams; asked.push(q); return answer(q); },
    "GET /incidents/open-count": () => json(200, openCount),
  });
  return asked;
}
export const pageOf = (o: Partial<Page>): Page => ({ ...incidents, ...o });

export const open = async (path: string) => { const router = renderApp(path); await screen.findByRole("heading", { level: 1 }); return router; };
export const withRows = async (path: string) => { const router = await open(path); await screen.findByText(/^Showing/); return router; };
export const h1 = () => screen.getByRole("heading", { level: 1 }).textContent;
export const rowLinks = () => document.querySelectorAll<HTMLAnchorElement>("a.nj-row");
export const field = () => screen.getByRole("combobox", { name: "Filter incidents" });

/** A /incidents handler that holds every request matching `hold` until `release()`. */
export function gated(hold: (q: URLSearchParams) => boolean, first: Page, then: Page) {
  let release = () => {};
  const gate = new Promise<void>((r) => { release = r; });
  api(async (q) => { if (hold(q)) { await gate; return json(200, then); } return json(200, first); });
  return release;
}
