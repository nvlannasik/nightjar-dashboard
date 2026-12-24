import { onlineManager } from "@tanstack/react-query";
import { act, cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { postmortems, overview, incidents, openCount } from "../test/fixtures";
import { apiError, json, meOf, mockApi, renderApp, user } from "../test/harness";
import { queryClient } from "./queryClient";

// What the app does when the browser has no network, and after the agent was away: one place,
// because all of it rests on the defaults in queryClient.ts.
const down = () => Promise.reject(new TypeError("Failed to fetch"));
const me = { "GET /auth/me": () => json(200, meOf()), "GET /incidents/open-count": () => json(200, openCount) };

afterEach(() => { onlineManager.setOnline(true); vi.useRealTimers(); });

describe("offline", () => {
  it("a page opened offline says it could not load, never Loading… for ever", async () => {
    onlineManager.setOnline(false);
    mockApi({ ...me, "GET /postmortems": down });
    renderApp("/postmortems");
    expect(await screen.findByText("The postmortem drafts could not be read")).toBeInTheDocument();
    expect(screen.queryByText("Loading…")).toBeNull();
  });

  it("an open page keeps its data under the 'Could not refresh' note", async () => {
    let up = true;
    mockApi({ ...me, "GET /postmortems": () => (up ? json(200, postmortems) : down()) });
    renderApp("/postmortems");
    await screen.findByText("Three incidents have a draft to review");
    up = false;
    onlineManager.setOnline(false);
    void queryClient.refetchQueries({ queryKey: ["postmortems"] });
    expect(await screen.findByText(/^Could not refresh, this is from/)).toBeInTheDocument();
    expect(screen.getByText("Three incidents have a draft to review")).toBeInTheDocument();
  });

  it("an admin's click fails at once with a sentence, and is never replayed when the network returns", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const seen = mockApi({ ...me, "GET /users": () => json(200, { items: [user(), user({ id: 2, username: "bob" })] }), "PATCH /users/2": down });
    renderApp("/users");
    await screen.findByText("bob");
    await userEvent.click(screen.getByRole("button", { name: "Actions for bob" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Disable the account" }));
    const dialog = await screen.findByRole("dialog");
    vi.setSystemTime(Date.now() + 700); // the confirm button takes no press in its first 600 ms
    onlineManager.setOnline(false);
    await userEvent.click(within(dialog).getByRole("button", { name: /^Disable / }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Cannot reach the agent.");
    const sent = seen.filter((s) => s.method === "PATCH").length;
    onlineManager.setOnline(true);
    await new Promise((r) => setTimeout(r, 30));
    expect(seen.filter((s) => s.method === "PATCH")).toHaveLength(sent);
  });
});

describe("after an outage", () => {
  it("a page that failed comes back by itself within a minute", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    let up = false;
    mockApi({ ...me, "GET /postmortems": () => (up ? json(200, postmortems) : apiError(503, "unavailable", "down")) });
    renderApp("/postmortems");
    await screen.findByText("The postmortem drafts could not be read");
    up = true;
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(await screen.findByText("Three incidents have a draft to review")).toBeInTheDocument();
  });

  it("'Cannot reach the agent' too", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    let up = false;
    mockApi({
      "GET /auth/me": () => (up ? json(200, meOf()) : apiError(503, "unavailable", "down")),
      "GET /overview": () => json(200, overview), "GET /incidents": () => json(200, incidents),
      "GET /incidents/open-count": () => json(200, openCount),
    });
    renderApp("/");
    await screen.findByRole("heading", { name: "The dashboard cannot open" });
    up = true;
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(await within(await screen.findByRole("navigation", { name: "Breadcrumb" })).findByText("Overview")).toBeInTheDocument();
  });
});

describe("Back", () => {
  it("finds a page read ten minutes ago still in the cache, so it lands where the reader was", async () => {
    mockApi({ ...me, "GET /postmortems": () => json(200, postmortems) });
    renderApp("/postmortems");
    await screen.findByText("Three incidents have a draft to review");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    cleanup(); // the page unmounts: its entry now only waits for the garbage collector
    act(() => { vi.advanceTimersByTime(10 * 60_000); });
    expect(queryClient.getQueryData(["postmortems"])).toBeDefined();
  });
});
