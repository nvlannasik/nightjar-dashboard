import { act, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { queryClient } from "../api/queryClient";
import { apiError, json, mockApi, renderApp, meOf } from "../test/harness";
import { overview, openCount } from "../test/fixtures";
import { drawnNeeds, drawnOpen, drawnResolved, needsRow, proposed } from "../test/overviews";
import { api, mount, readerInJakarta, sentence } from "../test/overview";
import type { Page, Row } from "../test/overview";

readerInJakarta();
const block = () => screen.getByText("Needs your approval").closest("section")!;
const stage = (r: Row, stage: Row["progress"]["stage"], until: string | null = null): Row => ({ ...r, progress: { stage, until } });

describe("the block that asks", () => {
  it("says what the fix does and why, when it was proposed and how long is left, and leads to the incident", async () => {
    await mount();
    await within(block()).findByText("Change the memory limit of orders-api from 256Mi to 384Mi");
    const b = within(block());
    expect(b.getByText(/^proposed 4 minutes ago, 11 minutes left$/)).toBeInTheDocument();
    expect(b.getByText(/Its order cache grew from 90Mi to 251Mi after revision 14/)).toBeInTheDocument();
    expect(b.getByRole("link", { name: "Review the fix" })).toHaveAttribute("href", "/incidents/201");
    expect(b.queryByRole("button")).toBeNull();
  });
  it("without a reason of its own the why is the first sentence of the cause", async () => {
    const bare = { ...proposed, remediations: [{ ...proposed.remediations[0]!, params: { ...proposed.remediations[0]!.params, reason: undefined } }] };
    await mount({ detail: () => json(200, bare) });
    expect(await within(block()).findByText(/^Symptom: shop\/orders-api is OOMKilled at its 256Mi limit/)).toBeInTheDocument();
  });
  it("while the detail loads the block has its place, its placeholders and the way to the incident", async () => {
    await mount({ detail: () => new Promise<Response>(() => {}) });
    const b = block();
    expect(within(b).getByRole("link", { name: "Review the fix" })).toHaveAttribute("href", "/incidents/201");
    expect(b.querySelectorAll(".nj-bone").length).toBeGreaterThan(0);
    expect(within(b).getByText("11 minutes left")).toBeInTheDocument();
  });
  it("when the detail cannot be read it names the incident, says so, and still leads there", async () => {
    await mount({ detail: () => apiError(503, "unavailable", "down") });
    const b = within(block());
    expect(await b.findByText("What the agent proposes could not be read.")).toBeInTheDocument();
    expect(b.getByText("Kubernetes container oom killer in shop")).toBeInTheDocument();
    expect(b.getByRole("link", { name: "Open the incident" })).toHaveAttribute("href", "/incidents/201");
  });
  it("takes the one whose window ends first, and says how many more wait", async () => {
    const soon = stage({ ...needsRow, id: 211 }, "needs_you", "2026-12-22T09:05:00Z");
    const later = stage({ ...needsRow, id: 212 }, "needs_you", "2026-12-22T09:30:00Z");
    const ids: string[] = [];
    mockApi({
      "GET /auth/me": () => json(200, meOf()), "GET /overview": () => json(200, overview), "GET /incidents/open-count": () => json(200, openCount),
      "GET /incidents": (r) => { const s = new URL(r.url).searchParams.get("state"); return json(200, s === "open" ? { ...drawnOpen, items: [later, needsRow, soon], total: 3 } : drawnResolved); },
      "GET /incidents/211": () => { ids.push("211"); return json(200, { ...proposed, id: 211 }); },
    });
    renderApp("/");
    expect(await screen.findByRole("link", { name: "Review the fix" })).toHaveAttribute("href", "/incidents/211");
    expect(screen.getByText("5 minutes left", { exact: false })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Two more wait for you" })).toHaveAttribute("href", "/incidents?resolved=false");
    expect(sentence()).toBe("Three incidents are open and waiting for you.");
  });
  it("goes at the moment its window ends, and the sentence changes with it (on a clock that is moved by hand)", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-22T09:00:00Z"));
    const soon = { ...drawnOpen, items: drawnOpen.items.map((r) => (r.id === 201 ? stage(r, "needs_you", "2026-12-22T09:00:02Z") : r)) } as Page;
    api({ open: soon });
    renderApp("/");
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    expect(sentence()).toBe("Three incidents are open. One is waiting for you.");
    expect(screen.getByText("Needs your approval")).toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(screen.getByText("Needs your approval")).toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(screen.queryByText("Needs your approval")).toBeNull();
    expect(sentence()).toBe("Three incidents are open.");
    expect(queryClient.getQueryState(["incident", 201])).toBeDefined();
  });
});

describe("a headline in the block", () => {
  it("names the alert under it where the block has no fix to say", async () => {
    const bare = { ...proposed, remediations: [] };
    await mount({ open: { ...drawnOpen, items: [{ ...needsRow, headline: "Orders fail after the rollout" }] }, needs: { ...drawnNeeds, items: [{ ...needsRow, headline: "Orders fail after the rollout" }] }, detail: () => json(200, bare) });
    const b = within(block());
    expect(await b.findByText("KubernetesContainerOomKiller, shop")).toBeInTheDocument();
    expect(b.getByText(/Orders fail after the rollout/)).toBeInTheDocument();
  });
});
