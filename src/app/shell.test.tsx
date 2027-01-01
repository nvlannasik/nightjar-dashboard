import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ME_KEY } from "../api/client";
import { queryClient } from "../api/queryClient";
import { digests, incidents, openCount, overview, postmortems } from "../test/fixtures";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";

const routes = {
  "GET /auth/me": () => json(200, meOf()), "GET /overview": () => json(200, overview), "GET /incidents": () => json(200, incidents),
  "GET /incidents/open-count": () => json(200, openCount), "GET /postmortems": () => json(200, postmortems), "GET /digests": () => json(200, digests),
};
const announced = () => document.querySelector<HTMLElement>('[aria-live="polite"]');

describe("what a screen reader is told", () => {
  it("one polite region says the new page's title after a navigation to another path, and nothing on first load", async () => {
    mockApi(routes);
    const router = renderApp("/postmortems");
    await screen.findByRole("heading", { level: 1, name: /have a draft to review/ });
    expect(announced()).toBeInTheDocument();
    expect(announced()).toHaveClass("nj-sr");
    expect(announced()).toBeEmptyDOMElement();
    await act(() => router.navigate("/digests"));
    await waitFor(() => expect(announced()).toHaveTextContent(/^Digests$/));
    expect(document.querySelectorAll('[aria-live="polite"]')).toHaveLength(1);
  });
  it("a change of filters (the same path) is not announced as a page", async () => {
    mockApi(routes);
    const router = renderApp("/incidents");
    await screen.findByRole("heading", { level: 1, name: "Incidents" });
    await act(() => router.navigate("/incidents?severity=critical"));
    expect(announced()).toBeEmptyDOMElement();
  });
});

describe("an error in the shell itself", () => {
  it("shows a page of ours with a reload button, not the router's default screen", async () => {
    // A session with no user, which the generated types forbid: the shell reads it outside any page's own boundary.
    mockApi({ ...routes, "GET /auth/me": () => json(200, { csrf_token: "x" }) });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    renderApp("/");
    expect(await screen.findByRole("heading", { level: 1, name: "The dashboard could not be drawn." })).toBeInTheDocument();
    expect(screen.queryByText(/Unexpected Application Error/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Reload this page" }));
    expect(reload).toHaveBeenCalledOnce();
  });
});

describe("when a session ends", () => {
  const SAYS = "Your session ended. Sign in to go back to where you were.";
  const endOn = (path: string) => {
    let alive = true;
    mockApi({ ...routes, "GET /auth/me": () => (alive ? json(200, meOf()) : apiError(401, "unauthenticated", "x")),
      "GET /postmortems": () => (alive ? json(200, postmortems) : apiError(401, "unauthenticated", "Session ended")) });
    const router = renderApp(path);
    return { router, end: () => { alive = false; } };
  };
  it("the way back keeps the address's hash, and the sign-in page says why the reader is there", async () => {
    const { router, end } = endOn("/postmortems#top");
    await screen.findByRole("heading", { level: 1, name: /have a draft to review/ });
    end();
    await act(() => queryClient.refetchQueries({ queryKey: ["postmortems"] }).catch(() => {}));
    await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
    expect(router.state.location.search).toBe("?next=%2Fpostmortems%23top");
    expect(await screen.findByText(SAYS)).toBeInTheDocument();
  });
  it("a first visit with no session is not told its session ended, but keeps its hash", async () => {
    mockApi({ ...routes, "GET /auth/me": () => apiError(401, "unauthenticated", "x") });
    const router = renderApp("/incidents/42#rca");
    await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
    expect(router.state.location.search).toBe("?next=%2Fincidents%2F42%23rca");
    expect(screen.queryByText(SAYS)).toBeNull();
  });
  it("signing out is not an ended session", async () => {
    mockApi({ ...routes, "POST /auth/logout": () => json(204) });
    const router = renderApp("/account");
    await userEvent.click(await screen.findByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
    expect(queryClient.getQueryData(ME_KEY)).toBeNull();
    expect(screen.queryByText(SAYS)).toBeNull();
  });
  it("signing out clears what was typed to the agent and the names of its questions; a session that merely ended keeps them", async () => {
    sessionStorage.setItem("nj-ask:1797920640.104529", "half a thought");
    sessionStorage.setItem("nj-ask-id:1797920640.104529", "{}");
    const { router, end } = endOn("/postmortems");
    await screen.findByRole("heading", { level: 1, name: /have a draft to review/ });
    end();
    await act(() => queryClient.refetchQueries({ queryKey: ["postmortems"] }).catch(() => {}));
    await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
    expect(sessionStorage.getItem("nj-ask:1797920640.104529")).toBe("half a thought");
    mockApi({ ...routes, "POST /auth/logout": () => json(204) });
    renderApp("/account");
    await userEvent.click(await screen.findByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(sessionStorage.length).toBe(0));
  });
  it("signing out when the session was already gone (a 401) is still not one", async () => {
    mockApi({ ...routes, "POST /auth/logout": () => apiError(401, "unauthenticated", "x") });
    const router = renderApp("/account");
    await userEvent.click(await screen.findByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
    expect(screen.queryByText(SAYS)).toBeNull();
  });
});
