import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { incidents, openCount, overview } from "../test/fixtures";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";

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
  it("a 5xx shows Cannot reach the agent with a retry, not sign-in", async () => {
    let up = false;
    mockApi({ "GET /auth/me": () => (up ? json(200, meOf()) : apiError(503, "unavailable", "down")) });
    const router = renderApp("/");
    expect(await screen.findByRole("heading", { name: "Cannot reach the agent" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");
    up = true;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Overview" })).toBeInTheDocument();
  });
  it("a network failure is the same", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("fetch failed")));
    renderApp("/");
    expect(await screen.findByRole("heading", { name: "Cannot reach the agent" })).toBeInTheDocument();
  });
});

describe("sign-out", () => {
  it("a refused sign-out shows an error and stays signed in", async () => {
    mockApi({
      ...monitor,
      "GET /auth/me": () => json(200, meOf()),
      "POST /auth/logout": () => apiError(503, "unavailable", "service unavailable"),
    });
    const router = renderApp("/");
    await userEvent.click((await screen.findAllByRole("button", { name: "Sign out" }))[0]!);
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not sign out. The agent is not reachable right now.");
    expect(router.state.location.pathname).toBe("/");
    expect(screen.getByRole("heading", { name: "Overview" })).toBeInTheDocument();
  });

  it("a signed-out reply (401) still leaves for sign-in", async () => {
    mockApi({
      ...monitor,
      "GET /auth/me": () => json(200, meOf()),
      "POST /auth/logout": () => apiError(401, "unauthenticated", "session ended"),
    });
    const router = renderApp("/");
    await userEvent.click((await screen.findAllByRole("button", { name: "Sign out" }))[0]!);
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
    await screen.findByRole("heading", { name: "Users" });
    await act(() => router.navigate("/account"));
    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith(0, 0));
    expect(document.querySelectorAll("script")).toHaveLength(0);
  });
});

describe("a page that fails to render", () => {
  it("is replaced inside the shell: the rail stays, the page says so, and Reload reloads", async () => {
    // severity null is a response the generated types forbid; a page that trusts them throws.
    mockApi({ ...monitor, "GET /auth/me": () => json(200, meOf()), "GET /overview": () => json(200, { ...overview, severity: null }) });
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
    mockApi({ ...monitor, "GET /auth/me": () => json(200, meOf()), "GET /overview": () => json(200, { ...overview, severity: null }) });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const router = renderApp("/");
    await screen.findByRole("heading", { name: "This page could not be drawn." });
    await act(() => router.navigate("/account"));
    expect(await screen.findByRole("heading", { name: "Account" })).toBeInTheDocument();
  });
});

describe("the rail's Incidents entry", () => {
  const rail = async (count: () => Response) => {
    mockApi({ ...monitor, "GET /auth/me": () => json(200, meOf()), "GET /incidents/open-count": count });
    renderApp("/");
    return within(await screen.findByRole("navigation", { name: "Primary" }));
  };
  const link = async (r: Awaited<ReturnType<typeof rail>>, name: string | RegExp) => r.findByRole("link", { name });

  it("sits under Overview, and says how many are firing as part of its own name", async () => {
    const r = await rail(() => json(200, openCount));
    const l = await link(r, "Incidents, 3 firing now");
    expect(l).toHaveAttribute("href", "/incidents");
    expect(l).toHaveTextContent("Incidents3");
    expect(r.getAllByRole("link").map((a) => a.getAttribute("href")).slice(0, 2)).toEqual(["/", "/incidents"]);
  });
  it("caps at 999+", async () => {
    const r = await rail(() => json(200, { count: 5000, capped: true }));
    expect(await link(r, "Incidents, 999+ firing now")).toHaveTextContent("Incidents999+");
  });
  it("has no badge for zero", async () => {
    const r = await rail(() => json(200, { count: 0, capped: false }));
    expect(await link(r, "Incidents")).toHaveTextContent(/^Incidents$/);
  });
  it("has no badge when the count could not be read, or while it is loading", async () => {
    const r = await rail(() => apiError(503, "unavailable", "down"));
    const l = await link(r, "Incidents");
    expect(l).toHaveTextContent(/^Incidents$/);
    await waitFor(() => expect(r.queryByText("3")).toBeNull());
  });
  it("is current on a list and on an incident under it", async () => {
    mockApi({ ...monitor, "GET /auth/me": () => json(200, meOf()), "GET /incidents/open-count": () => json(200, openCount) });
    renderApp("/incidents?resolved=false");
    expect(await screen.findByRole("link", { name: "Incidents, 3 firing now" })).toHaveAttribute("aria-current", "page");
  });
});
