import { act, screen, waitFor, within } from "@testing-library/react";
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
    await screen.findByRole("heading", { level: 1, name: "Postmortems" });
    expect(announced()).toBeInTheDocument();
    expect(announced()).toHaveClass("sr-only");
    expect(announced()).toBeEmptyDOMElement();
    await act(() => router.navigate("/digests"));
    await waitFor(() => expect(announced()).toHaveTextContent(/^Daily digests$/));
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

describe("the phone's drawer", () => {
  it("closes on every navigation, also to the path it is on", async () => {
    mockApi(routes);
    const router = renderApp("/incidents?severity=critical");
    await screen.findByRole("heading", { level: 1, name: "Incidents" });
    const toggle = screen.getByRole("checkbox", { name: "Navigation menu" });
    await userEvent.click(toggle);
    expect(toggle).toBeChecked();
    await userEvent.click(within(screen.getByRole("navigation", { name: "Primary" })).getByRole("link", { name: /^Incidents/ }));
    expect(router.state.location.search).toBe("");
    expect(toggle).not.toBeChecked();
  });
});

describe("an error in the shell itself", () => {
  it("shows a page of ours with a reload button, not the router's default screen", async () => {
    // A role the generated types forbid: the shell reads it outside any page's own boundary.
    mockApi({ ...routes, "GET /auth/me": () => json(200, { ...meOf(), user: { ...meOf().user, role: undefined } }) });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    renderApp("/");
    expect(await screen.findByRole("heading", { name: "The dashboard could not be drawn." })).toBeInTheDocument();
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
    await screen.findByRole("heading", { level: 1, name: "Postmortems" });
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
    const router = renderApp("/");
    await userEvent.click((await screen.findAllByRole("button", { name: "Sign out" }))[0]!);
    await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
    expect(queryClient.getQueryData(ME_KEY)).toBeNull();
    expect(screen.queryByText(SAYS)).toBeNull();
  });
  it("signing out when the session was already gone (a 401) is still not one", async () => {
    mockApi({ ...routes, "POST /auth/logout": () => apiError(401, "unauthenticated", "x") });
    const router = renderApp("/");
    await userEvent.click((await screen.findAllByRole("button", { name: "Sign out" }))[0]!);
    await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
    expect(screen.queryByText(SAYS)).toBeNull();
  });
});
