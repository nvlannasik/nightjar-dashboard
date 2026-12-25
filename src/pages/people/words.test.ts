import { describe, expect, it } from "vitest";
import { people, peopleMany, peopleNone, peopleOpen, peopleReal } from "../../test/people";
import { namesNote, policyRows, tidy, titleOf } from "./words";

describe("the title says what the policy says", () => {
  it("counts the people who may approve in Slack and the admins of the dashboard, each in its own words", () => {
    expect(titleOf(people)).toBe("One person can approve a fix in Slack and the two admins of this dashboard");
    expect(titleOf({ ...people, policy: { ...people.policy, approve: { ...people.policy.approve, count: 3 }, dashboard_admins: 1 } })).toBe("Three people can approve a fix in Slack and the one admin of this dashboard");
    expect(titleOf({ ...people, policy: { ...people.policy, approve: { ...people.policy.approve, count: 40 } } })).toMatch(/^40 people can approve/);
  });
  it("leads with an open rule, and says nothing about the admins then", () => {
    expect(titleOf(peopleOpen)).toBe("Anyone in Slack can approve a fix");
  });
  it("does not count an admin that the agent did not count", () => {
    expect(titleOf({ ...people, policy: { ...people.policy, dashboard_admins: 0 } })).toBe("One person can approve a fix in Slack, and nobody on the dashboard");
  });
});

describe("who may do what", () => {
  it("is one row for each thing, and a fourth for the dashboard, set by the role", () => {
    expect(policyRows(people).map((r) => [r.what, r.who, r.open, r.setting])).toEqual([
      ["Approve or reject a fix in Slack", "1 person", false, "SLACK_APPROVER_USERS"],
      ["Ask the agent something", "4 people, on-call and approvers included", false, "SLACK_ALLOWED_USERS"],
      ["Get paged when the agent is unsure", "2 people", false, "SLACK_ONCALL_USERS"],
      ["Approve or reject on the dashboard", "2 people", false, null],
    ]);
  });
  it("says what the API says about an open rule, and never derives it from a count", () => {
    expect(policyRows(peopleOpen).map((r) => [r.who, r.open])).toEqual([["Anyone in Slack", true], ["Anyone in Slack", true], ["Nobody", true], ["1 person", false]]);
    // a count of zero that is not open (the agent never sends it) stays a count
    expect(policyRows({ ...people, policy: { ...people.policy, approve: { ...people.policy.approve, count: 0 } } })[0]!.who).toBe("0 people");
  });
  it("says that the on-call list stands in for an empty approvers' list", () => {
    expect(policyRows(peopleReal)[0]).toMatchObject({ who: "2 people, from the on-call list", open: false });
    expect(policyRows(peopleReal)[1]).toMatchObject({ who: "Anyone in Slack", open: true });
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
      "U0EXAMPLE5 decided 1 fix in the last 30 days and is on no list.",
    ]);
    expect(tidy(peopleMany)[0]).toBe("Mina Example has left Slack and is still on the on-call list.");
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
