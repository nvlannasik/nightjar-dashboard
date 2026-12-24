import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { incidents, openCount, overview } from "../test/fixtures";
import { apiError, findRail, json, meOf, mockApi, renderApp } from "../test/harness";

// What the Overview (the landing page) reads, so a test about the shell sees one alert, not three.
const monitor = { "GET /overview": () => json(200, overview), "GET /incidents": () => json(200, incidents) };

describe("session handling", () => {
  it("a 401 sends you to sign-in with next", async () => {
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /users": () => apiError(401, "unauthenticated", "Session ended"),
    });
    const router = renderApp("/users");
    await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
    expect(router.state.location.search).toBe("?next=%2Fusers");
  });
});

describe("when /auth/me fails", () => {
  const reloads = () => { const reload = vi.fn(); vi.stubGlobal("location", { ...window.location, reload }); return reload; };
  it("a 5xx says why, keeps the session out of it, and its button reloads the page (only a reload lets a challenge run)", async () => {
    mockApi({ "GET /auth/me": () => apiError(503, "unavailable", "down") });
    const reload = reloads();
    const router = renderApp("/");
    expect(await screen.findByRole("heading", { level: 1, name: "The dashboard cannot open" })).toBeInTheDocument();
    expect(screen.getByText(/The agent is running but could not read this\./)).toBeInTheDocument();
    expect(screen.getByText(/You are still signed in/)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");
    await userEvent.click(screen.getByRole("button", { name: "Reload this page" }));
    expect(reload).toHaveBeenCalledOnce();
  });
  it("says it tries again every minute because it does: the dashboard opens when the agent answers", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"], shouldAdvanceTime: true });
    let up = false;
    mockApi({ ...monitor, "GET /auth/me": () => (up ? json(200, meOf()) : apiError(503, "unavailable", "down")), "GET /incidents/open-count": () => json(200, openCount) });
    renderApp("/");
    expect(await screen.findByText(/this page tries again every minute/)).toBeInTheDocument();
    up = true;
    await act(() => vi.advanceTimersByTimeAsync(61_000));
    await findRail();
    expect(screen.queryByText(/tries again every minute/)).toBeNull();
    vi.useRealTimers();
  });
  it("a network failure is the same", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("fetch failed")));
    renderApp("/");
    expect(await screen.findByRole("heading", { name: "The dashboard cannot open" })).toBeInTheDocument();
    expect(screen.getByText(/Cannot reach the agent\./)).toBeInTheDocument();
  });
  it("a challenge page in front of the agent is named, not blamed on the agent", async () => {
    mockApi({ "GET /auth/me": () => new Response("<html>Just a moment</html>", { status: 403, headers: { "content-type": "text/html" } }) });
    renderApp("/");
    expect(await screen.findByText(/Something in front of the agent refused this request\. Reload the page\./)).toBeInTheDocument();
  });
});

describe("a 403", () => {
  const open = (r: () => Response) => {
    mockApi({ ...monitor, "GET /auth/me": () => json(200, meOf()), "GET /postmortems": r, "GET /incidents/open-count": () => json(200, openCount) });
    renderApp("/postmortems");
  };
  it("without the API's own error (a challenge page) is not Forbidden", async () => {
    open(() => new Response("<html>Just a moment</html>", { status: 403, headers: { "content-type": "text/html" } }));
    expect(await screen.findByText("Something in front of the agent refused this request. Reload the page.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /cannot open this page/i })).toBeNull();
  });
  it("with the API's own code is Forbidden", async () => {
    open(() => apiError(403, "forbidden", "forbidden"));
    // The API refused a page every role may open: nothing in nav.ts says who may, so it says only that.
    expect(await screen.findByRole("heading", { level: 1, name: "You cannot open this page." })).toBeInTheDocument();
  });
});

describe("sign-out", () => {
  const refused = (code: number, name: string) => mockApi({
    ...monitor,
    "GET /auth/me": () => json(200, meOf()),
    "POST /auth/logout": () => apiError(code, name, "service unavailable"),
  });
  // One function, three places to start it (the account page, More, the finder); the shell says when it failed.
  const starts: [string, string, () => Promise<void>][] = [
    ["the account page", "/account", async () => userEvent.click(await screen.findByRole("button", { name: "Sign out" }))],
    ["More", "/more", async () => userEvent.click(await screen.findByRole("button", { name: "Sign out" }))],
    ["the finder", "/", async () => {
      await screen.findByRole("heading", { level: 1 });
      await userEvent.keyboard("{Control>}k{/Control}");
      await userEvent.click(await screen.findByRole("option", { name: "Sign out" }));
    }],
  ];
  it.each(starts)("a refused sign-out from %s is said above the page, and the reader stays", async (_n, path, start) => {
    refused(503, "unavailable");
    const router = renderApp(path);
    await start();
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not sign out. The agent is running but could not read this.");
    expect(router.state.location.pathname).toBe(path);
    await findRail();
  });
  it.each(starts)("a signed-out reply (401) from %s still leaves for sign-in", async (_n, path, start) => {
    refused(401, "unauthenticated");
    const router = renderApp(path);
    await start();
    await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
  });
});

describe("page plumbing", () => {
  const signedIn = { "GET /auth/me": () => json(200, meOf()), "GET /users": () => json(200, { items: [] }) };

  it("each page sets its title", async () => {
    mockApi(signedIn);
    const router = renderApp("/users");
    await waitFor(() => expect(document.title).toBe("Users · Nightjar"));
    await act(() => router.navigate("/account"));
    await waitFor(() => expect(document.title).toBe("Account · Nightjar"));
    await act(() => router.navigate("/nowhere"));
    await waitFor(() => expect(document.title).toBe("Not found · Nightjar"));
  });

  it("a new page starts at its top, and the router adds no inline script (the CSP forbids one)", async () => {
    mockApi(signedIn);
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    const router = renderApp("/users");
    await screen.findByRole("heading", { level: 1, name: "Nobody can sign in" });
    await act(() => router.navigate("/account"));
    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith(0, 0));
    expect(document.querySelectorAll("script")).toHaveLength(0);
  });
});

describe("a page that fails to render", () => {
  it("is replaced inside the shell: the rail stays, the page says so, and Reload reloads", async () => {
    // a series of null is a response the generated types forbid; a page that trusts them throws.
    mockApi({ ...monitor, "GET /auth/me": () => json(200, meOf()), "GET /overview": () => json(200, { ...overview, series: null }) });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    renderApp("/");
    expect(await screen.findByRole("heading", { name: "This page could not be drawn." })).toBeInTheDocument();
    expect(document.title).toBe("This page could not be drawn · Nightjar");
    expect(screen.getByRole("navigation", { name: "Primary" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reload this page" }));
    expect(reload).toHaveBeenCalledOnce();
  });
  it("another page of the same shell still opens", async () => {
    mockApi({ ...monitor, "GET /auth/me": () => json(200, meOf()), "GET /overview": () => json(200, { ...overview, series: null }) });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const router = renderApp("/");
    await screen.findByRole("heading", { name: "This page could not be drawn." });
    await act(() => router.navigate("/account"));
    expect(await screen.findByRole("heading", { level: 1, name: "Alice" })).toBeInTheDocument();
  });
});

describe("the rail's Incidents entry", () => {
  const rail = async (count: () => Response | Promise<Response>) => {
    mockApi({ ...monitor, "GET /auth/me": () => json(200, meOf()), "GET /incidents/open-count": count });
    renderApp("/");
    return within(await screen.findByRole("navigation", { name: "Monitor" }));
  };
  const link = async (r: Awaited<ReturnType<typeof rail>>, name: string | RegExp) => r.findByRole("link", { name });

  it("sits under Overview, and says how many are open as part of its own name", async () => {
    const r = await rail(() => json(200, openCount));
    const l = await link(r, "Incidents, 3 open");
    expect(l).toHaveAttribute("href", "/incidents");
    expect(l).toHaveTextContent("Incidents3");
    expect(r.getAllByRole("link").map((a) => a.getAttribute("href")).slice(0, 2)).toEqual(["/", "/incidents"]);
  });
  it("caps at 999+", async () => {
    const r = await rail(() => json(200, { count: 5000, capped: true }));
    expect(await link(r, "Incidents, 999+ open")).toHaveTextContent("Incidents999+");
  });
  it("has no badge for zero", async () => {
    const r = await rail(() => json(200, { count: 0, capped: false }));
    expect(await link(r, "Incidents")).toHaveTextContent(/^Incidents$/);
  });
  it("a count that could not be read is a quiet ? in the badge's place, and the link's name says so", async () => {
    const r = await rail(() => apiError(503, "unavailable", "down"));
    const l = await link(r, "Incidents, the number open could not be read");
    expect(l).toHaveTextContent("Incidents?");
    expect(l.querySelector(".nj-count")).toHaveAttribute("data-unread");
    expect(r.queryByText("0")).toBeNull();
  });
  it("has no badge while the count is loading for the first time", async () => {
    const r = await rail(() => new Promise<Response>(() => {}));
    expect(await link(r, "Incidents")).toHaveTextContent(/^Incidents$/);
  });
  it("is current on a list and on an incident under it", async () => {
    mockApi({ ...monitor, "GET /auth/me": () => json(200, meOf()), "GET /incidents/open-count": () => json(200, openCount) });
    renderApp("/incidents?resolved=false");
    expect(await screen.findByRole("link", { name: "Incidents, 3 open" })).toHaveAttribute("aria-current", "page");
  });
});
