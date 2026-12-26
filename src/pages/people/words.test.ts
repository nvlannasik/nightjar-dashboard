import { describe, expect, it } from "vitest";
import { people, peopleLeft, peopleMany, peopleNone, peopleOpen, peopleReal } from "../../test/people";
import { namesNote, policyRows, slackApprovers, tidy, titleOf, unknownToSlack } from "./words";

describe("the title says what the policy says", () => {
  it("counts the people who can really approve in Slack and the admins of the dashboard, each in its own words", () => {
    expect(titleOf(people)).toBe("One person in Slack and the two admins of this dashboard can approve a fix");
    expect(titleOf(peopleMany)).toBe("One person in Slack and the three admins of this dashboard can approve a fix");
    const three = { ...people, members: ["U0EXAMPLE1", "U0EXAMPLE7", "U0EXAMPLE8"].map((id) => ({ ...people.members[1]!, id, name: id })) };
    expect(titleOf({ ...three, policy: { ...people.policy, dashboard_admins: 1 } })).toBe("Three people in Slack and the one admin of this dashboard can approve a fix");
    expect(titleOf({ ...three, policy: { ...people.policy, dashboard_admins: 0 } })).toBe("Three people in Slack can approve a fix, and nobody on the dashboard");
  });
  it("does not count somebody who left Slack, or an id Slack does not know", () => {
    expect(peopleLeft.policy.approve.count).toBe(3);
    expect(titleOf(peopleLeft)).toBe("One person in Slack and the two admins of this dashboard can approve a fix");
  });
  it("counts a nameless approver when Slack gave a reason: a missing name says nothing then", () => {
    expect(titleOf({ ...peopleLeft, names_error: "timeout" })).toBe("Two people in Slack and the two admins of this dashboard can approve a fix");
  });
  it("an id of another shape is never asked of Slack, so an error code says nothing about it", () => {
    const odd = { ...peopleLeft, names_error: "timeout", members: [{ ...peopleLeft.members[2]!, id: "not-an-id" }, { ...peopleLeft.members[2]!, id: "U0EXAMPLE9" }] };
    expect(slackApprovers(odd).map((m) => m.id)).toEqual(["U0EXAMPLE9"]);
    expect(unknownToSlack(odd.members[0]!, "timeout")).toBe(true);
    expect(unknownToSlack(odd.members[1]!, "timeout")).toBe(false);
  });
  it("says so when none of the listed can, with and without an admin", () => {
    const none = { ...peopleLeft, members: peopleLeft.members.slice(1) };
    expect(titleOf(none)).toBe("Nobody in Slack can approve a fix, only the two admins of this dashboard");
    expect(titleOf({ ...none, policy: { ...none.policy, dashboard_admins: 1 } })).toBe("Nobody in Slack can approve a fix, only the admin of this dashboard");
    expect(titleOf({ ...none, policy: { ...none.policy, dashboard_admins: 0 } })).toBe("Nobody can approve a fix");
  });
  it("leads with an open rule, and says nothing about the admins then", () => {
    expect(titleOf(peopleOpen)).toBe("Anyone in Slack can approve a fix");
  });
});

describe("who may do what", () => {
  it("is one row for each thing, and a fourth for the dashboard, set by the role", () => {
    expect(policyRows(people).map((r) => [r.what, r.who, r.open, r.setting])).toEqual([
      ["Approve or reject a fix in Slack", "1 person", false, "SLACK_APPROVER_USERS"],
      ["Ask the agent something or confirm a cause", "2 people, on-call and approvers included, of 4 on the list: one has left Slack and one is not known to Slack", false, "SLACK_ALLOWED_USERS"],
      ["Get paged when the agent is unsure", "2 people", false, "SLACK_ONCALL_USERS"],
      ["Approve or reject on the dashboard", "2 people", false, null],
    ]);
  });
  it("says what the API says about an open rule, and never derives it from a count", () => {
    expect(policyRows(peopleOpen).map((r) => [r.who, r.open])).toEqual([["Anyone in Slack", true], ["Anyone in Slack", true], ["Nobody", true], ["1 person", false]]);
    // a count of zero that is not open (the agent never sends it) stays a count
    expect(policyRows({ ...people, policy: { ...people.policy, approve: { ...people.policy.approve, count: 0 } }, members: [] })[0]!.who).toBe("Nobody");
  });
  it("says that the on-call list stands in for an empty approvers' list", () => {
    expect(policyRows(peopleReal)[0]).toMatchObject({ who: "2 people, from the on-call list", open: false });
    expect(policyRows(peopleReal)[1]).toMatchObject({ who: "Anyone in Slack", open: true });
  });
  it("names the on-call list as the setting that holds the people then, and the approvers' setting as the one that is empty", () => {
    expect(policyRows(peopleReal)[0]).toMatchObject({ setting: "SLACK_ONCALL_USERS", whileEmpty: "SLACK_APPROVER_USERS" });
    expect(policyRows(people)[0]).toMatchObject({ setting: "SLACK_APPROVER_USERS", whileEmpty: null });
  });
  it("says how many of the list can really do it, and why the others cannot", () => {
    expect(policyRows(peopleLeft).map((r) => r.who)).toEqual([
      "1 person, of 3 on the list: one has left Slack and one is not known to Slack",
      "1 person, on-call and approvers included, of 3 on the list: one has left Slack and one is not known to Slack",
      "1 person",
      "2 people",
    ]);
    expect(policyRows(people)[1]!.who).toBe("2 people, on-call and approvers included, of 4 on the list: one has left Slack and one is not known to Slack");
  });
  it("counts the on-call list that stands in the same way", () => {
    const p = { ...peopleReal, names_error: null, members: peopleReal.members.map((m) => (m.id === "U0EXAMPLE2" ? { ...m, deactivated: true, name: "Jun Sample" } : m)) };
    expect(policyRows(p)[0]!.who).toBe("Nobody, from the on-call list, of 2 on it: one has left Slack and one is not known to Slack");
  });
  it("does not say 'one admin' for a count of none", () => {
    expect(policyRows(peopleNone)[3]!.who).toBe("1 person");
    expect(policyRows({ ...peopleNone, policy: { ...peopleNone.policy, dashboard_admins: 0 } })[3]!.who).toBe("Nobody");
  });
});

describe("why the names are missing", () => {
  it("is said in words for the codes the agent sends, and the code itself for one it does not know", () => {
    expect(namesNote(null)).toBeNull();
    expect(namesNote("missing_scope")).toBe("Some names could not be read: the agent's Slack app is not allowed to read names. Those people show as their ids.");
    expect(namesNote("unavailable")).toContain("Slack did not answer");
    expect(namesNote("timeout")).toContain("Slack took too long");
    expect(namesNote("ratelimited")).toContain("asked the agent to wait");
    expect(namesNote("token_revoked")).toContain("refused the agent's access");
    expect(namesNote("fatal_error")).toContain('Slack answered with "fatal_error"');
  });
});

describe("things to tidy hold only what the data proves", () => {
  it("is somebody who left Slack and is still on a list, said with the lists they are on", () => {
    expect(tidy(people)).toEqual([
      "Tari Placeholder has left Slack and is still on the list of people who may ask.",
      "U0EXAMPLE4 is on the list of people who may ask, and Slack knows nobody by that id.",
      "U0EXAMPLE5 decided 1 fix in the last 30 days and is on no list.",
    ]);
    expect(tidy(peopleMany)[0]).toBe("Mina Example has left Slack and is still on the on-call list.");
  });
  it("says of an id that Slack knows nobody by that it is on a list and that Slack does not know it, and says nothing when Slack gave a reason for the missing names", () => {
    expect(tidy(peopleLeft)).toEqual([
      "Jun Sample has left Slack and is still on the approvers' list.",
      "U0EXAMPLE9 is on the approvers' list, and Slack knows nobody by that id.",
    ]);
    expect(tidy({ ...peopleLeft, names_error: "timeout" })).toEqual(["Jun Sample has left Slack and is still on the approvers' list."]);
  });
  it("names every list, and the approvers' list only when it is a list of its own", () => {
    const m = { ...people.members[2]!, on_call: true, approver: true, allowed: true };
    expect(tidy({ ...people, members: [m] })).toEqual(["Tari Placeholder has left Slack and is still on the on-call list, the approvers' list and the list of people who may ask."]);
    expect(tidy({ ...people, policy: { ...people.policy, approve: { ...people.policy.approve, via_on_call: true } }, members: [m] })[0]).toContain("the on-call list and the list of people who may ask.");
  });
  it("leaves out somebody who left and is on no list, a decider on the dashboard, and a decider when nobody is limited", () => {
    expect(tidy({ ...people, members: [{ ...people.members[2]!, listed: false, allowed: false }] })).toEqual([]);
    expect(tidy(peopleReal)).toEqual([]);
    expect(tidy(peopleOpen)).toEqual([]);
  });
  it("is nothing for nobody, and a person who has not decided and is on no list is not a decider", () => {
    expect(tidy(peopleNone)).toEqual([]);
    expect(tidy({ ...people, members: [{ ...people.members[4]!, approved: 0, rejected: 0, last_approval: null }] })).toEqual([]);
  });
  it("counts rejections as decisions, and says 'fixes' for more than one", () => {
    expect(tidy({ ...people, members: [{ ...people.members[4]!, approved: 2, rejected: 1 }] })).toEqual(["U0EXAMPLE5 decided 3 fixes in the last 30 days and is on no list."]);
  });
});
