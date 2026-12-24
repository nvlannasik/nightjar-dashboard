import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { apiError, json } from "../test/harness";
import { drawnOpen, needsRow, proposed } from "../test/overviews";
import { mount, readerInJakarta, sentence } from "../test/overview";
import type { Page } from "../test/overview";

readerInJakarta();
const quiet = drawnOpen.items.filter((r) => r.progress.stage !== "needs_you");
// 12 open, and the three that wait are not on the page of ten
const longer: Page = { ...drawnOpen, items: quiet, total: 12, has_more: true };
const three: Page = { ...drawnOpen, total: 3, has_more: false, items: [needsRow, { ...needsRow, id: 211, progress: { stage: "needs_you", until: "2026-12-22T09:20:00Z" } }, { ...needsRow, id: 212, progress: { stage: "needs_you", until: "2026-12-22T09:30:00Z" } }] };
const live = () => document.querySelector(".nj-live")!;

describe("what waits, when the open list is longer than its page", () => {
  it("while the rows that wait are on their way the page says only how many are open, and that it is checking", async () => {
    await mount({ open: longer, needs: () => new Promise<Response>(() => {}) });
    expect(sentence()).toBe("12 incidents are open.");
    expect(screen.getByText("Checking what waits for you.")).toBeInTheDocument();
    expect(screen.queryByText("Needs your approval")).toBeNull();
  });
  it("when that read failed it says so, offers Try again, and the head says it could not refresh; answered, the sentence counts them", async () => {
    let n = 0;
    await mount({ open: longer, needs: () => (n++ === 0 ? apiError(503, "unavailable", "down") : json(200, three)) });
    expect(await screen.findByText("What waits for you could not be read.")).toBeInTheDocument();
    expect(sentence()).toBe("12 incidents are open.");
    await waitFor(() => expect(live()).toHaveAttribute("data-state", "old"));
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(sentence()).toBe("12 incidents are open. Three are waiting for you."));
    expect(screen.queryByText(/could not be read/)).toBeNull();
    expect(await screen.findByText("Needs your approval")).toBeInTheDocument();
  });
});

describe("the detail is fresher than the list", () => {
  it("a row that says it waits and whose detail says it is being applied leaves the sentence, the block and the rows, and the list is asked again once", async () => {
    const asked: URLSearchParams[] = [];
    const applying = { ...proposed, progress: { stage: "applying" as const, until: null } };
    await mount({ asked, detail: () => json(200, applying) });
    await waitFor(() => expect(screen.queryByText("Needs your approval")).toBeNull());
    expect(sentence()).toBe("Three incidents are open.");
    await waitFor(() => expect(asked.filter((q) => q.get("state") === "open")).toHaveLength(2));
    await new Promise((r) => setTimeout(r, 300));
    expect(asked.filter((q) => q.get("state") === "open")).toHaveLength(2);
  });
});

describe("an incident taken out, and the next one that waits", () => {
  const wait = (id: number, minutes: number) => ({ ...needsRow, id, progress: { stage: "needs_you" as const, until: `2026-12-22T09:${10 + minutes}:00Z` } });
  const four: Page = { ...drawnOpen, total: 4, has_more: false, items: [wait(201, 1), wait(211, 2), wait(212, 3), wait(213, 4)] };
  const detailOf = (id: number, stage: "needs_you" | "applying") => () => json(200, { ...proposed, id, progress: { stage, until: stage === "needs_you" ? "2026-12-22T09:14:00Z" : null } });
  const opens = (asked: URLSearchParams[]) => asked.filter((q) => q.get("state") === "open").length;

  it("four wait, the details of the first three say they are decided: the block is about the fourth and the sentence counts one", async () => {
    const asked: URLSearchParams[] = [];
    await mount({ asked, open: four, detail: detailOf(201, "applying"),
      details: { 211: detailOf(211, "applying"), 212: detailOf(212, "applying"), 213: detailOf(213, "needs_you") } });
    await waitFor(() => expect(screen.getByRole("link", { name: "Review the fix" })).toHaveAttribute("href", "/incidents/213"));
    expect(sentence()).toBe("Four incidents are open. One is waiting for you.");
    expect(screen.queryByRole("link", { name: /more wait/ })).toBeNull();
    // one read of the lists per incident taken out, and then it stays still
    await waitFor(() => expect(opens(asked)).toBe(4));
    await new Promise((r) => setTimeout(r, 300));
    expect(opens(asked)).toBe(4);
  });
  it("all decided: no block and nobody is waiting", async () => {
    await mount({ open: four, detail: detailOf(201, "applying"),
      details: { 211: detailOf(211, "applying"), 212: detailOf(212, "applying"), 213: detailOf(213, "applying") } });
    await waitFor(() => expect(sentence()).toBe("Four incidents are open."));
    expect(screen.queryByText("Needs your approval")).toBeNull();
    expect(screen.queryByText(/waiting for you/)).toBeNull();
  });
  it("a decided incident that comes back with a later `until` is shown again", async () => {
    let n = 0;
    let reads = 0;
    const one: Page = { ...drawnOpen, total: 1, has_more: false, items: [wait(201, 1)] };
    const again: Page = { ...one, items: [wait(201, 20)] };
    await mount({ open: () => { if (n++ > 0) vi.setSystemTime(new Date("2026-12-22T09:00:30Z")); return json(200, n > 1 ? again : one); }, // the detail says "decided" once, then a new proposal
      detail: () => detailOf(201, reads++ === 0 ? "applying" : "needs_you")() });
    await waitFor(() => expect(n).toBeGreaterThan(1));
    // the first proposal ended at 09:11, the new one ends at 09:30
    expect(await screen.findByText(/29 minutes left/)).toBeInTheDocument();
    expect(screen.getByText("Needs your approval")).toBeInTheDocument();
    expect(sentence()).toBe("One incident is open and waiting for you.");
  });
});
