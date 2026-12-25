import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { components } from "../api/schema";
import { NOW, openCount } from "../test/fixtures";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";
import { people, peopleMany, peopleNone, peopleOpen, peopleReal } from "../test/people";

type P = components["schemas"]["People"];

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
afterEach(() => vi.useRealTimers());

const api = (answer: () => Response = () => json(200, people)) =>
  mockApi({ "GET /auth/me": () => json(200, meOf()), "GET /incidents/open-count": () => json(200, openCount), "GET /people": answer });
const h1 = () => screen.getByRole("heading", { level: 1 });
const open = async (p: P = people) => {
  api(() => json(200, p));
  renderApp("/people");
  await waitFor(() => expect(h1()).toHaveTextContent(/\S/));
};
const table = (name: string) => within(screen.getByRole("table", { name }));
const rows = (name: string) => table(name).getAllByRole("row").slice(1);
const cells = (tr: HTMLElement) => [...tr.children].map((c) => c.textContent);
/** A person's row without the person: what they may do, the decisions, the last approval. */
const facts = (tr: HTMLElement) => within(tr).getAllByRole("cell").map((c) => c.textContent);
/** The name and what stands under it, without the letter in the circle. */
const who = (tr: HTMLElement) => within(tr).getByRole("rowheader").querySelector(".nj-person > span:last-child")!.textContent;
const rowOf = (name: string) => rows("Everyone the agent knows").find((r) => within(r).queryByText(name))!;

describe("the sentence", () => {
  it("says who can approve a fix in Slack and on the dashboard, and the lede keeps People apart from Users", async () => {
    await open();
    expect(h1()).toHaveTextContent("One person can approve a fix in Slack and the two admins of this dashboard");
    expect(document.title).toBe("People · Nightjar");
    expect(document.querySelector(".nj-scene__lede")).toHaveTextContent("These lists live in the agent's settings and decide what it listens to in Slack. Accounts for this dashboard are under Users.");
    expect(document.querySelector(".nj-bad")).toBeNull();
  });
  it("an open rule leads, in ember, and the setting that closes it stands in the row", async () => {
    await open(peopleOpen);
    expect(h1()).toHaveTextContent(/^Anyone in Slack can approve a fix$/);
    expect(h1().querySelector(".nj-bad")).not.toBeNull();
    expect(cells(rows("Who may do what")[0]!)).toEqual(["Approve or reject a fix in Slack", "Anyone in Slack", "SLACK_APPROVER_USERS is empty"]);
  });
});

describe("who may do what", () => {
  it("is three rows of Slack and one of the dashboard, each with who and what sets it", async () => {
    await open();
    expect(table("Who may do what").getAllByRole("columnheader").map((c) => c.textContent)).toEqual(["Permission", "Who", "Set by"]);
    expect(rows("Who may do what").map(cells)).toEqual([
      ["Approve or reject a fix in Slack", "1 person", "SLACK_APPROVER_USERS"],
      ["Ask the agent something", "4 people, on-call and approvers included", "SLACK_ALLOWED_USERS"],
      ["Get paged when the agent is unsure", "2 people", "SLACK_ONCALL_USERS"],
      ["Approve or reject on the dashboard", "2 people", "the role Admin"],
    ]);
  });
  it("marks an open row, and says 'Nobody' for nobody paged", async () => {
    await open(peopleOpen);
    const r = rows("Who may do what");
    expect(cells(r[2]!)).toEqual(["Get paged when the agent is unsure", "Nobody", "SLACK_ONCALL_USERS is empty"]);
    expect(within(r[1]!).getByText("Anyone in Slack")).toHaveClass("nj-bad");
    expect(within(r[3]!).getByText("1 person")).not.toHaveClass("nj-bad");
  });
  it("what the API sent when Slack did not answer: the on-call list stands in, the people who may ask are not limited", async () => {
    await open(peopleReal);
    expect(rows("Who may do what").map((r) => cells(r)[1])).toEqual(["2 people, from the on-call list", "Anyone in Slack", "2 people", "1 person"]);
  });
});

describe("everyone the agent knows", () => {
  it("a person: name, handle and title, what they may do as marks with words, the decisions, and the last approval", async () => {
    await open();
    expect(table("Everyone the agent knows").getAllByRole("columnheader").map((c) => c.textContent)).toEqual(["Person", "On call", "Approves", "Asks", "Decisions, 30 days", "Last approval"]);
    const rina = rowOf("Rina Example");
    expect(who(rina)).toBe("Rina Example@rina, Site reliability");
    expect(within(rina).getByRole("rowheader").querySelector(".nj-face")).toHaveTextContent(/^R$/);
    expect(facts(rina)).toEqual(["yes", "yes", "yes", "11 approved, 2 rejected", "3h ago"]);
    expect(within(rina).getByText("3h ago").closest("time")).toHaveAttribute("datetime", "2026-12-22T06:00:00.000Z");
  });
  it("a column of marks says yes in a mark and in words, and no only in words", async () => {
    await open();
    const ben = rowOf("Ben Sample");
    expect(facts(ben).slice(0, 3)).toEqual(["yes", "no", "yes"]);
    expect(ben.querySelectorAll("td .nj-good svg")).toHaveLength(2);
    expect(within(ben).getByText("no")).toHaveClass("nj-muted");
  });
  it("a rejection is a decision and no approval: 'none' in the last approval, never 'never'", async () => {
    await open();
    const ben = rowOf("Ben Sample");
    expect(facts(ben).slice(3)).toEqual(["1 rejected", "none"]);
    expect(screen.queryByText(/never/i)).toBeNull();
  });
  it("somebody who left Slack says so, and the id stands where Slack gave no name", async () => {
    await open();
    expect(who(rowOf("Tari Placeholder"))).toBe("Tari Placeholderleft Slack");
    const nameless = within(rows("Everyone the agent knows").find((r) => within(r).queryByRole("rowheader", { name: /U0EXAMPLE4/ }))!).getByRole("rowheader");
    expect(nameless.querySelector("[translate=no]")).toHaveTextContent("U0EXAMPLE4");
    expect(nameless.querySelector(".nj-face")).toHaveTextContent(/^U$/);
    expect(facts(rowOf("Tari Placeholder")).slice(3)).toEqual(["none", "none"]);
  });
  it("somebody who decided and is on no list says so", async () => {
    await open();
    const row = rows("Everyone the agent knows").find((r) => within(r).queryByRole("rowheader", { name: /U0EXAMPLE5/ }))!;
    expect(who(row)).toBe("U0EXAMPLE5on no list");
    expect(facts(row).slice(0, 4)).toEqual(["no", "no", "no", "1 approved"]);
    expect(facts(row)[4]).toBe("18d ago");
  });
  it("an approval with no time recorded is not a time", async () => {
    await open({ ...people, members: [{ ...people.members[1]!, last_approval: null }] });
    expect(facts(rowOf("Rina Example")).at(-1)).toBe("time not recorded");
  });
  it("a decision made on the dashboard is its username, on the dashboard, and an admin approves there and does not ask in Slack", async () => {
    await open(peopleReal);
    const alice = rows("Everyone the agent knows")[0]!;
    expect(who(alice)).toBe("alice, on the dashboard");
    expect(within(alice).getByRole("rowheader").querySelector(".nj-face")).toHaveTextContent(/^A$/);
    expect(facts(alice).slice(0, 4)).toEqual(["no", "yes", "no", "2 approved"]);
  });
  it("with no name from Slack for anybody, every row has its id, and nothing says 'left Slack'", async () => {
    await open(peopleReal);
    const ids = rows("Everyone the agent knows").slice(1).map(who);
    expect(ids).toEqual(["U0EXAMPLE1", "U0EXAMPLE2"]);
    expect(screen.queryByText(/left Slack/)).toBeNull();
  });
  it("when the rule is open everyone may approve and ask, so a row says yes for it", async () => {
    await open(peopleOpen);
    expect(facts(rows("Everyone the agent knows")[0]!).slice(0, 3)).toEqual(["no", "yes", "yes"]);
  });
  it("a name is text, and loses no word: 120 characters stay whole", async () => {
    const evil = { ...people, members: [{ ...people.members[0]!, name: "<b>Ben</b> & <i>Co</i>" }, { ...people.members[1]!, name: peopleMany.members[0]!.name }] };
    await open(evil);
    expect(screen.getByText("<b>Ben</b> & <i>Co</i>")).toBeInTheDocument();
    expect(document.querySelector(".nj-person b, .nj-person i")).toBeNull();
    expect(screen.getByText(peopleMany.members[0]!.name!)).toBeInTheDocument();
  });
  it("forty people are forty rows, counted in the section's note", async () => {
    await open(peopleMany);
    expect(rows("Everyone the agent knows")).toHaveLength(40);
    expect(screen.getByText("40 people")).toBeInTheDocument();
  });
  it("nobody is an empty state, and it does not say that Slack was asked in vain", async () => {
    await open(peopleNone);
    expect(screen.getByText("Nobody is on a list and nobody has decided a fix in the last 30 days")).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: "Everyone the agent knows" })).toBeNull();
  });
});

describe("why there are no names", () => {
  it("is said in words, above the people, when the agent gives a reason", async () => {
    await open(peopleOpen);
    expect(screen.getByText("Some names could not be read: the agent's Slack app is not allowed to read names. Those people show as their ids.")).toBeInTheDocument();
  });
  it("is not said when it gave none", async () => {
    await open();
    expect(screen.queryByText(/could not be read/)).toBeNull();
  });
});

describe("things to tidy", () => {
  it("name what the data proves and are counted in the title", async () => {
    await open();
    const sec = screen.getByRole("heading", { level: 2, name: "Two things to tidy" }).closest(".nj-panel")!;
    expect(sec).toHaveTextContent("Tari Placeholder has left Slack and is still on the list of people who may ask.");
    expect(sec).toHaveTextContent("U0EXAMPLE5 decided 1 fix in the last 30 days and is on no list.");
  });
  it("one is 'One thing', and with none the section is not there", async () => {
    await open({ ...people, members: people.members.slice(0, 3) });
    expect(screen.getByRole("heading", { level: 2, name: "One thing to tidy" })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Two things to tidy" })).toBeNull());
  });
  it("is left out when the data proves nothing", async () => {
    await open(peopleReal);
    expect(screen.queryByRole("heading", { name: /to tidy/ })).toBeNull();
  });
});

describe("when the read does not come", () => {
  it("says so, and is not a page of zeros", async () => {
    api(() => apiError(503, "unavailable", "down"));
    renderApp("/people");
    expect(await screen.findByText(/The people could not be read/)).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });
});
