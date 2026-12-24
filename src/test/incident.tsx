import { screen } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import type { components } from "../api/schema";
import { titleOf } from "../lib/titles";
import { harness, incident, incidents, NOW, openCount } from "./fixtures";
import { json, meOf, mockApi, renderApp } from "./harness";

// Shared by the incident page's tests: the clock is the fixtures' own, the API is a route table.
export type D = components["schemas"]["IncidentDetail"];
export type R = components["schemas"]["Remediation"];

/** The reader is in UTC (so 07:55Z is "07:55") and the clock is the fixtures' own (only Date: the queries keep their timers). */
export function fixedClock() {
  const TZ = process.env.TZ;
  beforeEach(() => { process.env.TZ = "UTC"; vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
  afterEach(() => { vi.useRealTimers(); if (TZ === undefined) delete process.env.TZ; else process.env.TZ = TZ; });
}

export const MIN = 60_000;
export const ago = (ms: number) => new Date(Date.parse(NOW) - ms).toISOString();
export const api = (d: D = incident, role = "admin", extra: Record<string, () => Response | Promise<Response>> = {}) =>
  mockApi({
    "GET /auth/me": () => json(200, meOf({ role: role as never })),
    [`GET /incidents/${d.id}`]: () => json(200, d),
    [`GET /incidents/${d.id}/harness`]: () => json(200, d === incident ? harness : { items: [] }),
    "GET /incidents/open-count": () => json(200, openCount),
    "GET /incidents": () => json(200, incidents),
    ...extra,
  });
export const open = async (d: D = incident, role = "admin", path = `/incidents/${d.id}`, extra: Record<string, () => Response | Promise<Response>> = {}) => {
  const seen = api(d, role, extra);
  const router = renderApp(path);
  await screen.findByRole("heading", { level: 1, name: titleOf(d) });
  return { seen, router };
};
/** A section by its heading. */
export const section = (name: string) => screen.getByRole("heading", { level: 2, name }).closest<HTMLElement>("section, nav")!;
export const withRem = (o: Partial<R>, extra: Partial<D> = {}): D => ({ ...incident, remediations: [{ ...incident.remediations[0]!, check: null, ...o }], ...extra });
export const check = (o: Partial<NonNullable<R["check"]>>): NonNullable<R["check"]> => ({ status: "pending", verdict: null, detail: null, checked_at: null, due_at: ago(-4 * MIN), ...o });
