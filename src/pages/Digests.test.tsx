import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "../api/queryClient";
import { digests, NOW, openCount } from "../test/fixtures";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";

const scrolled: (string | null)[] = [];
Element.prototype.scrollIntoView = function (this: Element) { scrolled.push(this.id); };
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
afterEach(() => { vi.useRealTimers(); scrolled.length = 0; });

const api = (answer: () => Response = () => json(200, digests)) =>
  mockApi({
    "GET /auth/me": () => json(200, meOf()),
    "GET /digests": answer,
    "GET /incidents/open-count": () => json(200, openCount),
  });
const open = async (path = "/digests") => {
  const router = renderApp(path);
  await screen.findByRole("heading", { level: 1, name: "Daily digests" });
  await screen.findByText("Tue 22 Dec 2026");
  return router;
};
const day = (d: string) => document.getElementById(`digest-${d}`) as HTMLDetailsElement;

describe("an archive that is cut", () => {
  const days = (n: number) => ({ items: Array.from({ length: n }, (_, i) => ({ ...digests.items[0]!, day: new Date(Date.UTC(2026, 11, 22 - i)).toISOString().slice(0, 10) })) });
  const first = (n: number) => { api(() => json(200, days(n))); renderApp("/digests"); return screen.findByRole("heading", { level: 1, name: "Daily digests" }); };
  it("says the latest 30 days when it holds exactly 30", async () => {
    await first(30);
    expect(await screen.findByText(/^The latest 30 days/)).toBeInTheDocument();
  });
  it("does not at 29", async () => {
    await first(29);
    expect(await screen.findByText(/^29 days/)).toBeInTheDocument();
    expect(screen.queryByText(/latest/i)).toBeNull();
  });
});

describe("the archive", () => {
  it("is one card per day, newest first, and only the newest is open", async () => {
    api();
    await open();
    expect(document.title).toBe("Daily digests · Nightjar");
    expect(screen.getByText(/^3 days/)).toBeInTheDocument();
    const cards = [...document.querySelectorAll("details.digest-day")];
    expect(cards.map((c) => c.id)).toEqual(["digest-2026-12-22", "digest-2026-12-21", "digest-2026-12-20"]);
    expect(cards.map((c) => (c as HTMLDetailsElement).open)).toEqual([true, false, false]);
  });
  it("a folded day still shows its summary line, with its mrkdwn read rather than shown raw", async () => {
    api();
    await open();
    const folded = day("2026-12-21");
    const gist = folded.querySelector("summary .digest-gist")!;
    expect(gist).toHaveTextContent("3 hosts healthy · nothing firing · 1 investigation");
    expect(day("2026-12-22").querySelector("summary .digest-gist strong")).toHaveTextContent("1 needs a look");
    expect(day("2026-12-22").querySelector("summary")!.textContent).not.toContain("*");
  });
  it("a summary holds phrasing and heading content only", async () => {
    api();
    await open();
    for (const s of document.querySelectorAll("details.digest-day > summary")) expect(s.querySelector("p, div, ul, section")).toBeNull();
    expect(within(day("2026-12-22").querySelector("summary")!).getByRole("heading", { level: 2 })).toBeInTheDocument();
  });
  it("reads a calendar day the same in every zone, west of UTC included", async () => {
    const tz = process.env.TZ;
    try {
      for (const z of ["America/Los_Angeles", "Pacific/Kiritimati", "UTC"]) {
        process.env.TZ = z;
        api();
        document.body.innerHTML = "";
        await open();
        expect(screen.getByText("Tue 22 Dec 2026")).toHaveAttribute("datetime", "2026-12-22");
        expect(screen.getByText("Mon 21 Dec 2026")).toBeInTheDocument();
        expect(screen.getByText("Sun 20 Dec 2026")).toBeInTheDocument();
      }
    } finally { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; }
  });
  it("shows the sections of an open day, a warning row with its mark, and a ↳ line", async () => {
    api();
    await open();
    const body = day("2026-12-22");
    expect(within(body).getByRole("heading", { level: 3, name: /Hosts/ })).toBeInTheDocument();
    expect(body.querySelector('li[data-tone="warning"]')).toHaveTextContent("⚠️ node-b");
    expect(body.querySelector(".digest-sub")).toHaveTextContent("↳ the lowest point was at 04:10Z");
  });
  it("a day can be opened and folded by hand", async () => {
    api();
    await open();
    await userEvent.click(day("2026-12-21").querySelector("summary")!);
    expect(day("2026-12-21").open).toBe(true);
    await userEvent.click(day("2026-12-22").querySelector("summary")!);
    expect(day("2026-12-22").open).toBe(false);
  });
});

describe("a link to one day", () => {
  it("#digest-2026-12-20 opens that day and scrolls to it, though the data arrives after the page", async () => {
    api();
    await open("/digests#digest-2026-12-20");
    await waitFor(() => expect(day("2026-12-20").open).toBe(true));
    expect(scrolled).toContain("digest-2026-12-20");
    expect(day("2026-12-22").open).toBe(true);
  });
  it("a hash that changes on the open page opens that day too, and leaves the others as they were", async () => {
    api();
    const router = await open();
    expect(day("2026-12-21").open).toBe(false);
    await act(() => router.navigate("/digests#digest-2026-12-21"));
    await waitFor(() => expect(day("2026-12-21").open).toBe(true));
    expect(scrolled).toContain("digest-2026-12-21");
    expect(day("2026-12-20").open).toBe(false);
  });
  it("a hash that names no day opens nothing more", async () => {
    api();
    await open("/digests#digest-1999-01-01");
    expect([...document.querySelectorAll<HTMLDetailsElement>("details.digest-day")].map((d) => d.open)).toEqual([true, false, false]);
  });
});

describe("the states", () => {
  it("with no digest says when the first is posted", async () => {
    api(() => json(200, { items: [] }));
    renderApp("/digests");
    expect(await screen.findByText("No digest yet.")).toBeInTheDocument();
    expect(screen.getByText(/@agent digest/)).toBeInTheDocument();
  });
  it("a failed read says so and is not 'No digest yet'", async () => {
    api(() => apiError(503, "unavailable", "down"));
    renderApp("/digests");
    expect(await screen.findByText("Could not load this.")).toBeInTheDocument();
    expect(screen.queryByText("No digest yet.")).toBeNull();
  });
  it("a single day is singular", async () => {
    api(() => json(200, { items: digests.items.slice(0, 1) }));
    renderApp("/digests");
    expect(await screen.findByText(/^1 day ·/)).toBeInTheDocument();
  });
});

describe("a refetch while the page is open", () => {
  it("a newer day arriving leaves the day the reader has open open, and starts itself open", async () => {
    let items = digests.items;
    api(() => json(200, { items }));
    await open();
    await userEvent.click(day("2026-12-21").querySelector("summary")!);
    items = [{ day: "2026-12-23", text: digests.items[0]!.text, posted_at: "2026-12-23T01:00:00Z" }, ...digests.items];
    await act(() => queryClient.invalidateQueries({ queryKey: ["digests"] }));
    await screen.findByText("Wed 23 Dec 2026");
    expect(day("2026-12-23").open).toBe(true);
    expect(day("2026-12-22").open).toBe(true);
    expect(day("2026-12-21").open).toBe(true);
    expect(day("2026-12-20").open).toBe(false);
  });
});
