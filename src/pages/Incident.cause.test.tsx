import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HEADLINE_80, HEADLINE_MARKUP, incident } from "../test/fixtures";
import { fixedClock, open } from "../test/incident";

fixedClock();
const pane = () => within(screen.getByRole("complementary", { name: "Details" }));
const cause = { id: 7, label: "Order cache grows without a bound" };

describe("the cause in the pane", () => {
  it("is a link to the list of it, with how many others share it", async () => {
    await open({ ...incident, cause, cause_others: 3 });
    expect(pane().getByRole("link", { name: cause.label })).toHaveAttribute("href", "/incidents?cause=7");
    expect(pane().getByText("3 other incidents in 30 days")).toBeInTheDocument();
  });
  it("one other is singular, none says so", async () => {
    await open({ ...incident, cause, cause_others: 1 });
    expect(pane().getByText("1 other incident in 30 days")).toBeInTheDocument();
  });
  it("none says so", async () => {
    await open({ ...incident, cause, cause_others: 0 });
    expect(pane().getByText("no other incident in 30 days")).toBeInTheDocument();
  });
  it("a count that is not known is not said", async () => {
    await open({ ...incident, cause, cause_others: null });
    expect(pane().getByRole("link", { name: cause.label })).toBeInTheDocument();
    expect(pane().queryByText(/in 30 days/)).toBeNull();
  });
  it.each([["null", { ...incident, cause: null, cause_others: null }], ["an older agent", { ...incident, cause: undefined, cause_others: undefined } as unknown as typeof incident]])("has no row with %s", async (_n, d) => {
    await open(d);
    expect(pane().queryByText("Cause")).toBeNull();
  });
});

describe("a headline as the title", () => {
  it("is the page's heading, its document title and its crumb, whole, as text; the alert's name stays above", async () => {
    await open({ ...incident, headline: HEADLINE_MARKUP });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(HEADLINE_MARKUP);
    expect(document.title).toBe(`${HEADLINE_MARKUP} · Nightjar`);
    expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toHaveTextContent(`Incidents/${HEADLINE_MARKUP}`);
    expect(document.querySelector<HTMLElement>(".nj-scene__above")).toHaveTextContent("KubernetesContainerOomKillershop");
  });
  it("of 80 characters is not cut", async () => {
    await open({ ...incident, headline: HEADLINE_80 });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(HEADLINE_80);
  });
  it("is the old title when an older agent sends none", async () => {
    await open({ ...incident, headline: undefined } as unknown as typeof incident);
    expect(document.title).toBe("Kubernetes container oom killer in shop · Nightjar");
  });
});
