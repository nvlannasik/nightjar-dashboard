import { describe, expect, it } from "vitest";
import { ROLE_WORD, rolesFrom } from "../auth/roles";
import { destOf, groupsFor, NAV, TABS, tabOf } from "./nav";

describe("nav", () => {
  it("a role sees the groups it may open", () => {
    expect(groupsFor("read_only").map((g) => g.label)).toEqual(["Monitor"]);
    expect(groupsFor("developer").map((g) => g.label)).toEqual(["Monitor"]);
    expect(groupsFor("admin").map((g) => g.label)).toEqual(["Monitor", "Admin"]);
  });
  it("an address belongs to one destination; a draft is under Postmortems; the account and strangers to none", () => {
    expect(destOf("/")?.label).toBe("Overview");
    expect(destOf("/incidents")?.label).toBe("Incidents");
    expect(destOf("/incidents/42")?.label).toBe("Incidents");
    expect(destOf("/incidents/42/postmortem")?.label).toBe("Postmortems");
    expect(destOf("/incidents/42/postmortem/")?.label).toBe("Postmortems");
    expect(destOf("/postmortems")?.label).toBe("Postmortems");
    expect(destOf("/users")).toMatchObject({ label: "Users", min: "admin" });
    expect(destOf("/incidentsx")).toBeNull();
    expect(destOf("/account")).toBeNull();
    expect(destOf("/nowhere")).toBeNull();
  });
  it("More is the tab of every address that has no tab of its own", () => {
    expect(TABS).toEqual(["/", "/incidents", "/digests"]);
    expect(tabOf("/")).toBe("/");
    expect(tabOf("/incidents/42")).toBe("/incidents");
    expect(tabOf("/digests")).toBe("/digests");
    expect(["/postmortems", "/incidents/42/postmortem", "/users", "/account", "/more", "/nowhere"].map(tabOf)).toEqual(Array(6).fill("/more"));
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
});
