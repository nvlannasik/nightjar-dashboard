import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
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
