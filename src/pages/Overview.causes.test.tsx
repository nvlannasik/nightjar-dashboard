import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { overview, overviewCaused } from "../test/fixtures";
import { mount, readerInJakarta } from "../test/overview";

readerInJakarta();
const section = (name: string) => screen.getByRole("heading", { level: 2, name }).closest("section")!;
const lines = (name: string) => [...section(name).querySelectorAll<HTMLElement>(".nj-line")];

describe("what is behind them", () => {
  it("is a line per cause: label, its alerts, a bar, the number, when it was last seen, a link to the list of it", async () => {
    await mount({ overview: overviewCaused });
    expect(screen.queryByRole("heading", { level: 2, name: "What keeps coming back" })).toBeNull();
    const rows = lines("What is behind them");
    expect(rows).toHaveLength(4);
    expect(rows[0]).toHaveAttribute("href", "/incidents?cause=7");
    expect(rows[0]).toHaveTextContent("Order cache grows without a bound4 alerts20");
    expect(rows[0]).toHaveTextContent("20m ago");
    expect(rows[1]).toHaveTextContent("1 alert");
    expect(rows[1]).not.toHaveTextContent("1 alerts");
    expect(section("What is behind them")).toHaveTextContent("42 of 54 incidents, 4 causes");
  });
  it("says how many have no known cause, and a switch shows the alerts as before and back", async () => {
    await mount({ overview: overviewCaused });
    expect(section("What is behind them")).toHaveTextContent("12 have no known cause");
    await userEvent.click(within(section("What is behind them")).getByRole("button", { name: "Show the alerts" }));
    expect(lines("What keeps coming back")).toHaveLength(5);
    await userEvent.click(within(section("What keeps coming back")).getByRole("button", { name: "Show the causes" }));
    expect(lines("What is behind them")).toHaveLength(4);
  });
  it("keeps the focus on the switch that took the pressed one's place, both ways", async () => {
    await mount({ overview: overviewCaused });
    await userEvent.click(within(section("What is behind them")).getByRole("button", { name: "Show the alerts" }));
    expect(screen.getByRole("button", { name: "Show the causes" })).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: "Show the causes" }));
    expect(screen.getByRole("button", { name: "Show the alerts" })).toHaveFocus();
  });
  it("says nothing of incidents without a cause when there are none, and one is 'has'", async () => {
    await mount({ overview: { ...overviewCaused, without_cause: 0 } });
    expect(section("What is behind them")).not.toHaveTextContent("no known cause");
    expect(section("What is behind them")).toHaveTextContent("54 incidents, 4 causes");
  });
  it("one without a cause says 'has'", async () => {
    await mount({ overview: { ...overviewCaused, without_cause: 1 } });
    expect(section("What is behind them")).toHaveTextContent("1 has no known cause");
  });
  it("five causes are the five most frequent, not all of them", async () => {
    const five = [...overviewCaused.causes, { id: 12, label: "Quota is reached", incidents: 2, alerts: 1, last_seen: "2026-12-20T06:00:00Z" }];
    await mount({ overview: { ...overviewCaused, causes: five } });
    expect(lines("What is behind them")).toHaveLength(5);
    expect(section("What is behind them")).toHaveTextContent("the 5 most frequent causes");
    expect(section("What is behind them")).not.toHaveTextContent("54 incidents");
  });
  it("a label is text, never markup", async () => {
    await mount({ overview: { ...overviewCaused, causes: [{ ...overviewCaused.causes[0]!, label: "<b>x</b> & <@U1>" }] } });
    expect(lines("What is behind them")[0]).toHaveTextContent("<b>x</b> & <@U1>");
  });
  it.each([
    ["no cause at all", { ...overview, causes: [], without_cause: 0 }],
    ["only causes of one incident", { ...overview, causes: [{ id: 1, label: "Once", incidents: 1, alerts: 1, last_seen: "2026-12-22T06:00:00Z" }], without_cause: 5 }],
    ["an older agent that sends neither", { ...overview, causes: undefined, without_cause: undefined } as unknown as typeof overview],
  ])("is as it was with %s", async (_n, o) => {
    await mount({ overview: o });
    expect(screen.queryByRole("heading", { level: 2, name: "What is behind them" })).toBeNull();
    expect(lines("What keeps coming back")).toHaveLength(5);
    expect(screen.queryByRole("button", { name: "Show the causes" })).toBeNull();
  });
});
