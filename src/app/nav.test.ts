import { describe, expect, it } from "vitest";
import { ROLE_MAY, ROLE_WORD, rolesFrom } from "../auth/roles";
import { destOf, groupsFor, NAV, TABS, tabOf } from "./nav";

describe("nav", () => {
  it("a role sees the groups it may open", () => {
    expect(groupsFor("read_only").map((g) => g.label)).toEqual(["Monitor", "Infrastructure"]);
    expect(groupsFor("developer").map((g) => g.label)).toEqual(["Monitor", "Infrastructure", "Agent"]);
    expect(groupsFor("admin").map((g) => g.label)).toEqual(["Monitor", "Infrastructure", "Agent", "Admin"]);
  });
  it("an address belongs to one destination; a draft is under Postmortems; the account and strangers to none", () => {
    expect(destOf("/")?.label).toBe("Overview");
    expect(destOf("/incidents")?.label).toBe("Incidents");
    expect(destOf("/incidents/42")?.label).toBe("Incidents");
    expect(destOf("/incidents/42/postmortem")?.label).toBe("Postmortems");
    expect(destOf("/incidents/42/postmortem/")?.label).toBe("Postmortems");
    expect(destOf("/postmortems")?.label).toBe("Postmortems");
    expect(destOf("/nodes")?.label).toBe("Hosts");
    expect(destOf("/nodes/c/dev")?.label).toBe("Hosts");
    expect(destOf("/nodes/h/node-b")?.label).toBe("Hosts");
    expect(destOf("/users")).toMatchObject({ label: "Users", min: "admin" });
    expect(destOf("/people")).toMatchObject({ label: "People", min: "admin" });
    // the longest address wins: the conversations are not a page of the alert memory
    expect(destOf("/memory")).toMatchObject({ label: "Alert memory", min: "developer" });
    expect(destOf("/memory/alert")?.label).toBe("Alert memory");
    expect(destOf("/memory/threads")?.label).toBe("Conversations");
    expect(destOf("/memory/threads/1797920640.104529")).toMatchObject({ label: "Conversations", min: "developer" });
    // the rules and a playbook are read from Context
    expect(destOf("/context")).toMatchObject({ label: "Context", min: "developer" });
    expect(destOf("/context/high-error-rate")?.label).toBe("Context");
    expect(destOf("/prompt")?.label).toBe("Context");
    expect(destOf("/prompt/")?.label).toBe("Context");
    expect(destOf("/harness")).toMatchObject({ label: "Harness", min: "developer" });
    expect(destOf("/harness/repeat-call")?.label).toBe("Harness");
    expect(destOf("/bench")).toMatchObject({ label: "Benchmark", min: "developer" });
    expect(destOf("/benchmark")).toBeNull();
    expect(destOf("/prompts")).toBeNull();
    expect(destOf("/incidentsx")).toBeNull();
    expect(destOf("/account")).toBeNull();
    expect(destOf("/nowhere")).toBeNull();
  });
  it("More is the tab of every address that has no tab of its own", () => {
    expect(TABS).toEqual(["/", "/incidents", "/nodes"]);
    expect(tabOf("/")).toBe("/");
    expect(tabOf("/incidents/42")).toBe("/incidents");
    expect(tabOf("/nodes/h/node-b")).toBe("/nodes");
    expect(["/digests", "/postmortems", "/incidents/42/postmortem", "/users", "/account", "/more", "/nowhere", "/memory", "/memory/threads/1.2"].map(tabOf)).toEqual(Array(9).fill("/more"));
  });
  it("every tab is a destination, and no address is listed twice", () => {
    const to = NAV.flatMap((g) => g.items.map((d) => d.to));
    expect(new Set(to).size).toBe(to.length);
    for (const t of TABS) expect(to).toContain(t);
  });
  it("roles are said in words, from one map", () => {
    expect(ROLE_WORD).toEqual({ read_only: "reader", developer: "developer", admin: "admin" });
    expect(rolesFrom("admin")).toBe("admins");
    expect(rolesFrom("developer")).toBe("developers and admins");
  });
  it("the words for what a role may see name every destination that needs it, in the card and in the lede", () => {
    // a destination added to NAV without a phrase here fails, so that nobody is told less than they can open
    const phrase: Record<string, string> = {
      "Alert memory": "alert memory", Conversations: "conversations", Context: "rules and playbooks", Harness: "harness", Benchmark: "benchmark",
      People: "who may do what", Users: "manages",
    };
    for (const g of NAV.filter((x) => x.min !== "read_only")) {
      for (const d of g.items) {
        expect(phrase[d.label], `a phrase for ${d.label}`).toBeDefined();
        expect(ROLE_MAY[g.min].card.toLowerCase(), `${d.label} in the card of ${g.min}`).toContain(phrase[d.label]);
        expect(ROLE_MAY[g.min].lede.toLowerCase(), `${d.label} in the lede of ${g.min}`).toContain(phrase[d.label]);
      }
    }
  });
});
