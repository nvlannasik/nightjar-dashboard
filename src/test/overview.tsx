import { screen, waitFor } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, beforeEach, expect, vi } from "vitest";
import type { components } from "../api/schema";
import { NOW, overview, openCount } from "./fixtures";
import { drawnNeeds, drawnOpen, drawnResolved, proposed } from "./overviews";
import { json, meOf, mockApi, renderApp } from "./harness";

export type O = components["schemas"]["Overview"];
export type Page = components["schemas"]["IncidentPage"];
export type Row = components["schemas"]["IncidentRow"];
type Answer = () => Response | Promise<Response>;

/** The reader is in WIB and the clock is the fixtures' own (only Date: the queries keep their timers). */
export function readerInJakarta() {
  const TZ = process.env.TZ;
  beforeAll(() => { process.env.TZ = "Asia/Jakarta"; });
  afterAll(() => { if (TZ === undefined) delete process.env.TZ; else process.env.TZ = TZ; });
  beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
  afterEach(() => vi.useRealTimers());
}

export type Given = { overview?: O | Answer; open?: Page | Answer; resolved?: Page | Answer; needs?: Page | Answer; detail?: Answer; details?: Record<number, Answer>; asked?: URLSearchParams[] };
const answer = <T,>(v: T | Answer): Response | Promise<Response> => (typeof v === "function" ? (v as Answer)() : json(200, v));

/** The Overview's reads, drawn unless said otherwise; `asked` collects the list queries and `GET /overview` ones. */
export function api(g: Given = {}) {
  return mockApi({
    "GET /auth/me": () => json(200, meOf()),
    "GET /overview": (r) => { g.asked?.push(new URL(r.url).searchParams); return answer(g.overview ?? overview); },
    "GET /incidents": (r) => {
      const q = new URL(r.url).searchParams;
      g.asked?.push(q);
      const s = q.get("state");
      return s === "open" ? answer(g.open ?? drawnOpen) : s === "resolved" ? answer(g.resolved ?? drawnResolved) : s === "needs_you" ? answer(g.needs ?? drawnNeeds) : json(200, drawnOpen);
    },
    "GET /incidents/open-count": () => json(200, openCount),
    "GET /incidents/201": g.detail ?? (() => json(200, proposed)),
    ...Object.fromEntries(Object.entries(g.details ?? {}).map(([id, a]) => [`GET /incidents/${id}`, a])),
  });
}

/** Renders the page and waits until its first sentence is a sentence (`settle: false` keeps the loading one). */
export async function mount(g: Given = {}, path = "/", settle = true) {
  const seen = api(g);
  const router = renderApp(path);
  await screen.findByRole("heading", { level: 1 });
  if (settle) await waitFor(() => expect(sentence()).not.toMatch(/^Loading/));
  return { seen, router };
}

export const sentence = () => screen.getByRole("heading", { level: 1 }).textContent;
export const asleep = () => document.querySelector(".nj-perch__bird path[stroke]") !== null;
export const quiet = (o: O): O => ({ ...o, tokens: { calls: 0, input: 0, output: 0, cache_read: 0, cache_creation: 0, by_backend: [] } });
