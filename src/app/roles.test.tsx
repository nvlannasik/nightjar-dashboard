import { screen, waitFor, within } from "@testing-library/react";
import type { RouteObject } from "react-router";
import { describe, expect, it } from "vitest";
import type { Role } from "../api/client";
import { atLeast } from "../auth/roles";
import { openCount } from "../test/fixtures";
import { fixedClock } from "../test/incident";
import { waiting } from "../test/incidents";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";
import { createAppRouter } from "./router";
import { destOf } from "./nav";

// Review Focus 4: what each role gets at each address of the router, in one table. A route added to the router without a row here
// fails the first test, so that nobody adds a page and forgets to ask who may open it.
const ROLES: Role[] = ["read_only", "developer", "admin"];

/** address pattern -> the lowest role that may open it, and an address that matches it. */
const TABLE: Record<string, { min: Role; at: string }> = {
  "/": { min: "read_only", at: "/" },
  "/incidents": { min: "read_only", at: "/incidents" },
  "/incidents/:id": { min: "read_only", at: "/incidents/302" },
  "/incidents/:id/postmortem": { min: "read_only", at: "/incidents/302/postmortem" },
  "/incidents/:id/postmortem.md": { min: "read_only", at: "/incidents/302/postmortem.md" },
  "/postmortems": { min: "read_only", at: "/postmortems" },
  "/digests": { min: "read_only", at: "/digests" },
  "/nodes": { min: "read_only", at: "/nodes" },
  "/nodes/c/:cluster": { min: "read_only", at: "/nodes/c/dev" },
  "/nodes/h/:host": { min: "read_only", at: "/nodes/h/node-b" },
  "/topology": { min: "read_only", at: "/topology" },
  "/cluster": { min: "read_only", at: "/cluster" },
  "/memory": { min: "developer", at: "/memory" },
  "/memory/alert": { min: "developer", at: "/memory/alert?name=HighErrorRate&ns=shop" },
  "/memory/threads": { min: "developer", at: "/memory/threads" },
  "/memory/threads/:ts": { min: "developer", at: "/memory/threads/1797920640.104529" },
  "/context": { min: "developer", at: "/context" },
  "/context/:skill": { min: "developer", at: "/context/high-error-rate" },
  "/harness": { min: "developer", at: "/harness" },
  "/harness/:gate": { min: "developer", at: "/harness/iteration-ceiling" },
  "/bench": { min: "developer", at: "/bench" },
  "/prompt": { min: "developer", at: "/prompt" },
  "/people": { min: "admin", at: "/people" },
  "/users": { min: "admin", at: "/users" },
  "/account": { min: "read_only", at: "/account" },
  "/more": { min: "read_only", at: "/more" },
  "/*": { min: "read_only", at: "/nowhere" },
};
// The sign-in page is the one address that needs no session, and is not a page of the shell.
const PUBLIC = ["/sign-in"];

/** Every address of the router, as the router declares it (pathless layout routes add nothing). */
function addresses(routes: RouteObject[], base = ""): string[] {
  return routes.flatMap((r) => {
    const here = r.index ? base || "/" : r.path ? `${base.replace(/\/$/, "")}/${r.path.replace(/^\//, "")}` : base;
    const below = r.children ? addresses(r.children, here) : [];
    return r.path || r.index ? [here, ...below] : below;
  });
}

// What the rail and a page ask beside the page's own reads.
const SESSION = ["/auth/me", "/incidents/open-count"];

const as = (role: Role | null) => mockApi({
  "GET /auth/me": () => (role ? json(200, meOf({ role })) : apiError(401, "unauthenticated", "no session")),
  "GET /incidents/open-count": () => json(200, openCount),
  "GET /incidents/302": () => json(200, waiting),
  "GET /incidents/302/harness": () => json(200, { items: [] }),
});
const asked = (seen: ReturnType<typeof mockApi>) => seen.filter((s) => !SESSION.includes(s.path));
const title = () => document.title;

describe("the table is the router", () => {
  it("has a row for every address the router declares, and no row for one it does not", () => {
    const declared = addresses(createAppRouter(["/"]).routes).filter((a) => !PUBLIC.includes(a));
    expect([...declared].sort()).toEqual(Object.keys(TABLE).sort());
  });
  it("agrees with the sidebar: the role that nav.ts asks for an address is the role asked here", () => {
    for (const [pattern, { min, at }] of Object.entries(TABLE)) expect([pattern, destOf(at.split("?")[0]!)?.min ?? "read_only"]).toEqual([pattern, min]);
  });
});

describe("every address, every role", () => {
  it.each(Object.entries(TABLE))("%s", { timeout: 60_000 }, async (_pattern, { min, at }) => {
    for (const role of ROLES) {
      const seen = as(role);
      renderApp(at);
      if (atLeast(role, min)) {
        // drawn: the page's own head is there, and it is not the page that says no
        await waitFor(() => expect(document.querySelector(".nj-pagehead")).not.toBeNull());
        expect(title(), `${role} at ${at}`).not.toBe("No access · Nightjar");
        expect(screen.queryByRole("heading", { level: 1, name: /^Only .* can open / })).toBeNull();
      } else {
        // Forbidden: the page that says no, and not one read of the page's data
        expect(await screen.findByRole("heading", { level: 1, name: /^Only (developers and admins|admins) can open / }), `${role} at ${at}`).toBeInTheDocument();
        expect(title()).toBe("No access · Nightjar");
        expect(asked(seen), `${role} at ${at} asked for data`).toEqual([]);
        expect(screen.queryByRole("button", { name: /^(Add a user|Approve|Reject)/ })).toBeNull();
      }
      document.body.innerHTML = "";
    }
  });
  it.each(Object.entries(TABLE))("%s, signed out, leaves for sign-in and asks for nothing", { timeout: 30_000 }, async (_pattern, { at }) => {
    const seen = as(null);
    const router = renderApp(at);
    await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
    expect(router.state.location.search).toBe(`?next=${encodeURIComponent(at)}`);
    expect(asked(seen)).toEqual([]);
  });
});

describe("what writes", () => {
  fixedClock(); // the fix waits until 11 minutes after NOW: a later clock would say that the window has passed
  const sent = (seen: ReturnType<typeof mockApi>) => seen.filter((s) => s.method !== "GET");
  it.each([["read_only"], ["developer"]] as [Role][])("a %s sees a fix waiting for a decision and gets no Approve or Reject, and nothing is sent", async (role) => {
    const seen = as(role);
    renderApp("/incidents/302");
    expect(await screen.findByText("Only an admin can decide here.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^(Approve|Reject)/ })).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(sent(seen)).toEqual([]);
  });
  it("an admin sees the same fix with both buttons: the test above is not for a page that never shows them", async () => {
    as("admin");
    renderApp("/incidents/302");
    const block = await waitFor(() => { const b = document.querySelector<HTMLElement>(".nj-block"); if (!b) throw new Error("no block"); return b; });
    expect(within(block).getByRole("button", { name: "Approve" })).toBeInTheDocument();
    expect(within(block).getByRole("button", { name: "Reject" })).toBeInTheDocument();
  });
  it.each([["read_only"], ["developer"]] as [Role][])("a %s at the users and the people has no page, no button and no request", async (role) => {
    for (const at of ["/users", "/people"]) {
      const seen = as(role);
      renderApp(at);
      await screen.findByRole("heading", { level: 1, name: /^Only admins can open / });
      expect(screen.queryByRole("button", { name: /Add a user|Actions for/ })).toBeNull();
      expect(asked(seen)).toEqual([]);
      document.body.innerHTML = "";
    }
  });
});
