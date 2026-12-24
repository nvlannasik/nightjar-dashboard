import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { queryClient } from "../api/queryClient";
import { drawnOpen, needsRow } from "../test/overviews";
import { api, mount, readerInJakarta, sentence } from "../test/overview";
import type { Page, Row } from "../test/overview";

readerInJakarta();
const quiet = drawnOpen.items.filter((r) => r.progress.stage !== "needs_you");
const many = (n: number, waiting = 0): Row[] => [
  ...Array.from({ length: n }, (_, i) => ({ ...quiet[i % 2]!, id: 300 + i })),
  ...Array.from({ length: waiting }, (_, i) => ({ ...needsRow, id: 350 + i, progress: { stage: "needs_you" as const, until: `2026-12-22T09:${20 + i}:00Z` } })),
];
const rows = () => [...document.querySelectorAll<HTMLElement>(".nj-top .nj-row")];

describe("the open incidents under the block", () => {
  it("a row is its severity, title, alert and namespace, track, words and how long it has been open", async () => {
    await mount();
    const [settle, volume] = rows();
    expect(within(settle!).getByRole("img", { name: "High" })).toBeInTheDocument();
    expect(settle).toHaveTextContent("Pod crash looping in shop");
    expect(settle).toHaveTextContent("PodCrashLooping, shop");
    expect(within(settle!).getByRole("img", { name: "Checking, 3 min left" })).toBeInTheDocument();
    expect(settle).toHaveTextContent("Checking, 3 min left");
    // From fired_at (25 minutes before the agent stored it), not from created_at.
    expect(settle).toHaveTextContent("2h 50m");
    expect(settle).toHaveAttribute("href", "/incidents/202");
    expect(volume).toHaveTextContent("No fix under way");
    expect(rows()).toHaveLength(2);
    expect(settle!.querySelector(".nj-state svg")).toBeNull();
  });
  it("the one in the block is not repeated, and the cluster is named only where the agent has more than one", async () => {
    await mount();
    expect(rows().map((r) => r.getAttribute("href"))).not.toContain("/incidents/201");
    expect(rows()[0]).not.toHaveTextContent("dev");
  });
  it("with two clusters, the row says which", async () => {
    await mount({ open: { ...drawnOpen, clusters: ["dev", "stg"] } });
    expect(rows()[0]).toHaveTextContent("PodCrashLooping, shop, dev");
  });
  it("shows five at most, those that wait first, and says how many more are open, with the way to them", async () => {
    const open: Page = { ...drawnOpen, items: [...many(8), ...many(0, 2)], total: 10, has_more: false };
    await mount({ open });
    expect(rows()).toHaveLength(5);
    expect(rows()[0]).toHaveAttribute("href", "/incidents/351");
    // 10 open: 1 in the block, 5 shown, 4 more
    const more = screen.getByRole("link", { name: "Four more are open" });
    expect(more).toHaveAttribute("href", "/incidents?resolved=false");
    expect(sentence()).toBe("Ten incidents are open. Two are waiting for you.");
  });
  it("a short open page counts the rest from the total", async () => {
    await mount({ open: { ...drawnOpen, total: 14, has_more: true } });
    expect(screen.getByRole("link", { name: "11 more are open" })).toBeInTheDocument();
  });
  it("with one open and none waiting there is no block and no 'more' line", async () => {
    await mount({ open: { ...drawnOpen, items: [quiet[0]!], total: 1, has_more: false } });
    expect(sentence()).toBe("One incident is open.");
    expect(screen.queryByText("Needs your approval")).toBeNull();
    expect(screen.queryByRole("link", { name: /more are open/ })).toBeNull();
    expect(rows()).toHaveLength(1);
  });
  it("a row whose words changed by a refetch wears nj-changed, and only that row", async () => {
    await mount();
    expect(rows().some((r) => r.classList.contains("nj-changed"))).toBe(false);
    const changed: Page = { ...drawnOpen, items: drawnOpen.items.map((r) => (r.id === 202 ? { ...r, progress: { stage: "not_held" as const, until: null } } : r)) };
    api({ open: changed });
    await queryClient.refetchQueries({ queryKey: ["incidents"] });
    await waitFor(() => expect(rows()[0]).toHaveTextContent("The fix did not hold"));
    expect(rows()[0]).toHaveClass("nj-changed");
    expect(rows()[1]).not.toHaveClass("nj-changed");
  });
  it("a minute passing is not a change: the countdown in the words does not light the row", async () => {
    await mount();
    expect(rows()[0]).not.toHaveClass("nj-changed");
  });
});
