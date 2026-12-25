import { screen, within } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import { ME_KEY } from "../api/client";
import { queryClient } from "../api/queryClient";
import { Forbidden } from "../pages/Forbidden";
import { findRail, json, meOf, mockApi, renderApp } from "../test/harness";
import { NAV, TABS } from "./nav";
import { Tabs } from "./Tabs";

const signedIn = (role: "admin" | "developer" | "read_only" = "admin") =>
  mockApi({ "GET /auth/me": () => json(200, meOf({ role })), "GET /incidents/open-count": () => json(200, { count: 0, capped: false }), "GET /users": () => json(200, { items: [] }) });
const tabs = async () => within(await screen.findByRole("navigation", { name: "Primary" }));
const current = (nav: Awaited<ReturnType<typeof tabs>>) => nav.getAllByRole("link").filter((a) => a.getAttribute("aria-current") === "page").map((a) => a.textContent);

describe("the tabs", () => {
  it("are Overview, Incidents, Hosts and More", async () => {
    signedIn();
    renderApp("/account");
    const t = await tabs();
    expect(t.getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")])).toEqual([["Overview", "/"], ["Incidents", "/incidents"], ["Hosts", "/nodes"], ["More", "/more"]]);
  });
  it.each([["/", "Overview"], ["/incidents", "Incidents"], ["/incidents/42", "Incidents"], ["/nodes", "Hosts"], ["/nodes/h/node-b", "Hosts"], ["/nodes/c/dev", "Hosts"],
    ["/digests", "More"], ["/postmortems", "More"], ["/incidents/42/postmortem", "More"], ["/users", "More"], ["/account", "More"], ["/more", "More"], ["/nowhere", "More"]])(
    "%s: the tab that is current is %s", async (path, tab) => {
      signedIn();
      renderApp(path);
      expect(current(await tabs())).toEqual([tab]);
    });
});

describe("the tabs follow the role", () => {
  const kept = [...TABS];
  afterEach(() => { TABS.splice(0, TABS.length, ...kept); });
  it.each([["read_only", ["Overview", "More"]], ["admin", ["Overview", "Users", "More"]]] as const)("a tab for a place only an admin may open: %s sees %j", (role, names) => {
    TABS.splice(0, TABS.length, "/", "/users");
    render(<MemoryRouter><Tabs pathname="/" role={role} /></MemoryRouter>);
    expect(screen.getAllByRole("link").map((a) => a.textContent)).toEqual(names);
  });
});

describe("the sidebar", () => {
  it("shows the groups the role may open, the current page, and the account with the role in words", async () => {
    signedIn("read_only");
    renderApp("/digests");
    const rail = await findRail();
    expect(rail.getByRole("navigation", { name: "Monitor" })).toBeInTheDocument();
    expect(rail.queryByRole("navigation", { name: "Admin" })).toBeNull();
    expect(rail.getByRole("link", { name: "Digests" })).toHaveAttribute("aria-current", "page");
    expect(rail.getByRole("link", { name: /alice/i })).toHaveTextContent("Alicereader");
  });
  it("has the group Agent for a developer and not for a reader, and the conversations are not the alert memory", async () => {
    signedIn("developer");
    renderApp("/memory/threads");
    const rail = await findRail();
    const agent = within(rail.getByRole("navigation", { name: "Agent" }));
    expect(agent.getAllByRole("link").map((a) => [a.textContent, a.getAttribute("aria-current")])).toEqual([["Alert memory", null], ["Conversations", "page"], ["Context", null], ["Harness", null], ["Benchmark", null]]);
  });
  it("has the group Infrastructure with Hosts for every role, between Monitor and Admin", async () => {
    signedIn("read_only");
    renderApp("/nodes");
    const rail = await findRail();
    expect(within(rail.getByRole("navigation", { name: "Infrastructure" })).getByRole("link", { name: "Hosts" })).toHaveAttribute("href", "/nodes");
    expect(rail.getAllByRole("navigation").map((n) => n.getAttribute("aria-label"))).toEqual(["Monitor", "Infrastructure", "You"]);
    expect(within(rail.getByRole("navigation", { name: "Infrastructure" })).getByRole("link", { name: "Hosts" })).toHaveAttribute("aria-current", "page");
  });
  it("has no theme and no sign-out in it", async () => {
    signedIn();
    renderApp("/");
    const rail = await findRail();
    expect(rail.queryByRole("button", { name: /Dark|Light|Sign out/ })).toBeNull();
  });
});

describe("the pages that say no", () => {
  it("an address that is nothing says so, with a way home and the bird asleep", async () => {
    signedIn();
    renderApp("/nowhere");
    expect(await screen.findByRole("heading", { level: 1, name: "There is no page at this address." })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the overview" })).toHaveAttribute("href", "/");
    expect(document.querySelector(".nj-perch--lone .nj-perch__bird")).not.toBeNull();
    expect(document.title).toBe("Not found · Nightjar");
  });
  it("a role that may not open a page is told who may, and what they are", async () => {
    signedIn("developer");
    renderApp("/users");
    expect(await screen.findByRole("heading", { level: 1, name: "Only admins can open Users." })).toBeInTheDocument();
    expect(screen.getByText("You are signed in as a developer. An admin can change your role.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the overview" })).toBeInTheDocument();
    expect(document.querySelector(".nj-perch--lone")).not.toBeNull();
  });

  describe("a page for developers", () => {
    afterEach(() => { NAV.pop(); });
    it("says developers and admins, from nav.ts by the address", async () => {
      NAV.push({ label: "Agent", min: "developer", items: [{ to: "/harness", label: "Harness", icon: "harness" }] });
      queryClient.setQueryData(ME_KEY, meOf({ role: "read_only" }));
      render(<QueryClientProvider client={queryClient}><MemoryRouter initialEntries={["/harness"]}><Forbidden /></MemoryRouter></QueryClientProvider>);
      expect(await screen.findByRole("heading", { level: 1, name: "Only developers and admins can open Harness." })).toBeInTheDocument();
      expect(screen.getByText("You are signed in as a reader. An admin can change your role.")).toBeInTheDocument();
    });
  });
  it("an address nav.ts does not know is only 'You cannot open this page.'", async () => {
    queryClient.setQueryData(ME_KEY, meOf({ role: "admin" }));
    render(<QueryClientProvider client={queryClient}><MemoryRouter initialEntries={["/secret"]}><Forbidden /></MemoryRouter></QueryClientProvider>);
    expect(await screen.findByRole("heading", { level: 1, name: "You cannot open this page." })).toBeInTheDocument();
    expect(screen.getByText("You are signed in as an admin.")).toBeInTheDocument();
    expect(screen.queryByText(/can change your role/)).toBeNull();
  });
});

