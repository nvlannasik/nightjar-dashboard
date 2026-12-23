import { screen } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import type { components } from "../api/schema";
import { harness, incident, NOW, openCount } from "./fixtures";
import { json, meOf, mockApi, renderApp } from "./harness";

// Shared by the incident page's tests: the clock is the fixtures' own, the API is a route table.
export type D = components["schemas"]["IncidentDetail"];
export type R = components["schemas"]["Remediation"];

export function fixedClock() {
  beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
  afterEach(() => vi.useRealTimers());
}

export const MIN = 60_000;
export const ago = (ms: number) => new Date(Date.parse(NOW) - ms).toISOString();
export const api = (d: D = incident, role = "admin", extra: Record<string, () => Response> = {}) =>
  mockApi({
    "GET /auth/me": () => json(200, meOf({ role: role as never })),
    [`GET /incidents/${d.id}`]: () => json(200, d),
    [`GET /incidents/${d.id}/harness`]: () => json(200, d === incident ? harness : { items: [] }),
    "GET /incidents/open-count": () => json(200, openCount),
    ...extra,
  });
export const open = async (d: D = incident, role = "admin", path = `/incidents/${d.id}`) => {
  const seen = api(d, role);
  const router = renderApp(path);
  await screen.findByRole("heading", { level: 1, name: d.alertname });
  return { seen, router };
};
export const panel = (name: string) => screen.getByRole("heading", { level: 2, name }).closest("section")!;
export const withRem = (o: Partial<R>): D => ({ ...incident, remediations: [{ ...incident.remediations[0]!, check: null, ...o }] });
export const verdictCell = () => document.querySelector<HTMLElement>('#remediation td[data-label="Verdict"]')!;
export const row = () => document.querySelector<HTMLElement>("#remediation tbody tr")!;
export const check = (o: Partial<NonNullable<R["check"]>>): NonNullable<R["check"]> => ({ status: "pending", verdict: null, detail: null, checked_at: null, due_at: ago(-4 * MIN), ...o });
