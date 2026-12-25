import { act, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeFinder, useFinderOpen } from "../app/finder";
import { Aside, Columns, Live, Page, PageHead, Pick, Picks, Section, Split } from "./page";

const wrap = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>);
afterEach(() => act(() => closeFinder()));

describe("PageHead", () => {
  it("prints the title of the document: the last crumb, then Nightjar, or the title it was given", () => {
    wrap(<PageHead crumbs={["Overview"]} />);
    expect(document.title).toBe("Overview · Nightjar");
    wrap(<PageHead crumbs={[{ label: "Incidents", to: "/incidents" }, "#112"]} title="KubernetesOom · Nightjar" />);
    expect(document.title).toBe("KubernetesOom · Nightjar");
    wrap(<PageHead crumbs={["Overview"]} title="Not found" />);
    expect(document.title).toBe("Not found · Nightjar");
  });
  it("is a bar for the phone and a head: the bird on the first level, with the last crumb and the finder", async () => {
    const { container } = wrap(<PageHead crumbs={["Overview"]} live={<span>live</span>}><button>Control</button></PageHead>);
    const bar = container.querySelector(".nj-bar")!;
    expect(bar).toHaveClass("nj-night");
    expect(bar.firstElementChild!.querySelector("svg rect")).not.toBeNull();
    expect(bar.querySelector("b")).toHaveTextContent("Overview");
    expect(within(bar as HTMLElement).queryByRole("link")).toBeNull();
    const head = container.querySelector(".nj-pagehead")!;
    expect(head).toHaveClass("nj-night");
    expect(head.querySelector(".nj-crumb")).toHaveTextContent("Overview");
    expect(head).toHaveTextContent("liveControl");
    // the finder
    const Probe = () => <i data-testid="o">{String(useFinderOpen())}</i>;
    wrap(<Probe />);
    await userEvent.click(within(bar as HTMLElement).getByRole("button", { name: "Find anything" }));
    expect(screen.getByTestId("o")).toHaveTextContent("true");
  });
  it("is a back link to the parent on a page below the first level, and the crumbs link up", () => {
    const { container } = wrap(<PageHead crumbs={[{ label: "Incidents", to: "/incidents" }, "#112"]} />);
    const bar = container.querySelector(".nj-bar")!;
    const back = within(bar as HTMLElement).getByRole("link", { name: "Back" });
    expect(back).toHaveAttribute("href", "/incidents");
    expect(bar.querySelector("b")).toHaveTextContent("#112");
    expect(bar.querySelector("svg rect")).toBeNull();
    const crumb = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(crumb).toHaveClass("nj-crumb");
    expect(within(crumb).getByRole("link", { name: "Incidents" })).toHaveAttribute("href", "/incidents");
    expect(crumb).toHaveTextContent("Incidents/#112");
    expect(within(crumb).getByText("#112")).toHaveAttribute("aria-current", "page");
  });
});

describe("Live", () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date("2026-12-22T09:00:00Z") }));
  afterEach(() => vi.useRealTimers());
  const at = (agoMs: number) => Date.now() - agoMs;

  it("says how old what is shown is, and ages by itself", () => {
    render(<Live at={at(2000)} failed={false} />);
    const l = screen.getByText(/^Updated/);
    expect(l).toHaveClass("nj-live");
    expect(l).not.toHaveAttribute("data-state");
    expect(l).toHaveTextContent("Updated just now");
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(l).toHaveTextContent("Updated 12 seconds ago");
    act(() => { vi.advanceTimersByTime(48_000); });
    expect(l).toHaveTextContent("Updated 1 minute ago");
    act(() => { vi.advanceTimersByTime(3 * 3_600_000); });
    expect(l).toHaveTextContent("Updated 3 hours ago");
  });
  it("takes its word from the page: 'Read' for what is asked of other machines", () => {
    render(<Live at={at(2000)} failed={false} word="Read" />);
    expect(screen.getByText(/^Read/)).toHaveTextContent("Read just now");
    act(() => { vi.advanceTimersByTime(24_000); });
    expect(screen.getByText(/^Read/)).toHaveTextContent("Read 26 seconds ago");
  });
  it("announces a failure that is there from the first render: the status element comes first, its text after", () => {
    // on the server nothing runs after the first render: the element must already be there, empty
    expect(renderToString(<Live at={at(60_000)} failed />)).toMatch(/role="status"[^>]*><\/span>/);
    render(<Live at={at(60_000)} failed />);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    act(() => { vi.advanceTimersByTime(1); });
    expect(screen.getByRole("status")).toHaveTextContent(/^Could not refresh$/);
  });
  it("says it could not refresh, with how old this is, and announces that once", () => {
    const { rerender } = render(<Live at={at(6 * 60_000)} failed={false} />);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    rerender(<Live at={at(6 * 60_000)} failed />);
    act(() => { vi.advanceTimersByTime(1); });
    const l = screen.getByText(/^Could not refresh, this is from/);
    expect(l).toHaveAttribute("data-state", "old");
    expect(l).toHaveTextContent("Could not refresh, this is from 6 minutes ago");
    expect(screen.getByRole("status")).toHaveTextContent(/^Could not refresh$/);
    act(() => { vi.advanceTimersByTime(120_000); });
    expect(l).toHaveTextContent("8 minutes ago");
    expect(screen.getByRole("status")).toHaveTextContent(/^Could not refresh$/);
    expect(l).not.toHaveAttribute("role");
    expect(l).not.toHaveAttribute("aria-live");
  });
});

it("Live says nothing for what was never read", () => {
  const { container } = render(<Live at={0} failed={false} />);
  expect(container).toBeEmptyDOMElement();
});

describe("the shape of a page", () => {
  it("Section has its title as a heading, with a note and a way on in its header, and its address", () => {
    const { container } = render(<Section title="Recently resolved" id="resolved" note="5 of 54" more={<a href="#all">All</a>}>body</Section>);
    const s = container.querySelector("section")!;
    expect(s).toHaveClass("nj-sec");
    expect(screen.getByRole("heading", { level: 2, name: "Recently resolved" })).toBeInTheDocument();
    expect(screen.queryByRole("region")).toBeNull();
    expect(s).toHaveAttribute("id", "resolved");
    expect(container.querySelector("header h2")).toHaveTextContent("Recently resolved");
    expect(container.querySelector("header .nj-muted")).toHaveTextContent("5 of 54");
    expect(container.querySelector("header")).toContainElement(screen.getByRole("link", { name: "All" }));
  });
  it("Section with only a title has the title directly in it, as a list of days does", () => {
    const { container } = render(<Section title="Yesterday">x</Section>);
    expect(container.querySelector("header")).toBeNull();
    expect(container.querySelector(".nj-sec > h2")).toHaveTextContent("Yesterday");
  });
  it("Page, Columns, Split and Aside carry the design's classes", () => {
    const { container } = render(
      <>
        <Split side="right"><Page><Columns>a</Columns></Page><Aside label="Details">d</Aside></Split>
        <Split side="left">l</Split>
        <Split side="preview">p</Split>
      </>,
    );
    const [r, l, p] = [...container.children];
    expect(r).toHaveClass("nj-split");
    expect(r!.className).toBe("nj-split");
    expect(l).toHaveClass("nj-split", "nj-split--picks");
    expect(p).toHaveClass("nj-split", "nj-split--preview");
    expect(r!.querySelector(".nj-page .nj-cols")).not.toBeNull();
    expect(screen.getByRole("complementary", { name: "Details" })).toHaveClass("nj-aside");
  });
});

it("Picks is a named nav of links that are rows of its own, the chosen one marked", () => {
  wrap(<Picks label="Days"><Pick to="/d/0" title="Today" sub="2 hosts" current /><Pick to="/d/1" title="Mon" /></Picks>);
  const nav = screen.getByRole("navigation", { name: "Days" });
  expect(nav).toHaveClass("nj-picks");
  const [a, b] = within(nav).getAllByRole("link");
  expect(a).toHaveClass("nj-row", "nj-row--stacked");
  expect(a).toHaveAttribute("aria-current", "true");
  expect(a!.parentElement).toBe(nav);
  expect(a).toHaveTextContent("Today2 hosts");
  expect(b).not.toHaveAttribute("aria-current");
  expect(b!.querySelector(".nj-muted")).toBeNull();
});

it("a pick whose note is bad news says it in red, and one that holds a name is not translated", () => {
  wrap(<Picks label="Namespaces"><Pick to="/n/0" title="shop" sub="5 of 6 ready" bad isName /><Pick to="/n/1" title="monitoring" sub="3 of 3" /></Picks>);
  const [a, b] = within(screen.getByRole("navigation", { name: "Namespaces" })).getAllByRole("link");
  expect(a!.querySelector(".nj-bad")).toHaveTextContent("5 of 6 ready");
  expect(a!.querySelector(".nj-strong")).toHaveAttribute("translate", "no");
  expect(b!.querySelector(".nj-muted")).toHaveTextContent("3 of 3");
  expect(b!.querySelector(".nj-bad")).toBeNull();
});
