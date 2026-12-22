import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";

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
