import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { incident, incidentRows, incidents, openCount } from "../test/fixtures";
import { waiting } from "../test/incidents";
import { json, meOf, mockApi } from "../test/harness";
import { readerInJakarta } from "../test/overview";
import { open } from "../test/list";

readerInJakarta();

describe("the preview of an incident whose approval window is over by the clock", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reads the incident again, as the page does, so that the line 'Reading the incident again.' is true", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("1200"), media: q, addEventListener: () => {}, removeEventListener: () => {} }));
    const id = incidentRows[0]!.id;
    let reads = 0;
    const ended = { ...incident, ...incidentRows[0]!, progress: { stage: "needs_you" as const, until: new Date(Date.now() - 60_000).toISOString() }, remediations: [{ ...waiting.remediations[0]!, status: "proposed" as const }] };
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /incidents": () => json(200, incidents),
      "GET /incidents/open-count": () => json(200, openCount),
      [`GET /incidents/${id}`]: () => { reads++; return json(200, ended); },
    });
    await open("/incidents");
    await screen.findByText("Reading the incident again.");
    await new Promise((r) => setTimeout(r, 2_500));
    expect(reads).toBeGreaterThanOrEqual(3);
  });
});
