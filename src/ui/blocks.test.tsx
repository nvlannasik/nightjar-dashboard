import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { Breakable, CardHead, Empty, PageHead, Panel, Seg } from "./blocks";

describe("PageHead", () => {
  it("has the eyebrow, the title as the page's h1, and the lede", () => {
    render(<PageHead eyebrow="Monitor" title="Incidents" lede="Everything the agent looked at." tools={<button>Tool</button>} />);
    expect(screen.getByRole("heading", { level: 1, name: "Incidents" })).toBeInTheDocument();
    expect(screen.getByText("Monitor")).toBeInTheDocument();
    expect(screen.getByText("Everything the agent looked at.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tool" })).toBeInTheDocument();
  });
  it("keeps an identifier title out of page translation", () => {
    render(<PageHead eyebrow="Incident 7" title="PodCrashLooping" code />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveAttribute("translate", "no");
  });
});

describe("Panel", () => {
  it("is a titled card whose heading is an h2, with an id to link to", () => {
    const { container } = render(<Panel title="Remediation" id="remediation" trailing={<a href="/x">All</a>}><p>body</p></Panel>);
    expect(screen.getByRole("heading", { level: 2, name: "Remediation" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All" })).toBeInTheDocument();
    expect(screen.getByText("body")).toBeInTheDocument();
    expect(container.querySelector("section#remediation")).not.toBeNull();
  });
  it("CardHead stands alone", () => {
    render(<CardHead title="Tokens" />);
    expect(screen.getByRole("heading", { level: 2, name: "Tokens" })).toBeInTheDocument();
  });
});

describe("Empty", () => {
  it("names the fact and then the next move", () => {
    render(<Empty headline="No incidents match these filters." next="Widen the date range." icon={<svg data-testid="glyph" />} />);
    expect(screen.getByText("No incidents match these filters.")).toBeInTheDocument();
    expect(screen.getByText("Widen the date range.")).toBeInTheDocument();
    expect(screen.getByTestId("glyph").parentElement).toHaveAttribute("aria-hidden", "true");
  });
  it("needs no glyph", () => {
    const { container } = render(<Empty headline="Nothing" next="Come back later." />);
    expect(container.querySelector(".kpi-icon")).toBeNull();
  });
});

describe("Breakable", () => {
  it("offers a break at each CamelCase hump and changes no text", () => {
    const { container } = render(<Breakable name="PersistentVolumeFillingUp" />);
    expect(container.textContent).toBe("PersistentVolumeFillingUp");
    expect(container.querySelectorAll("wbr")).toHaveLength(3);
    expect(container.firstElementChild).toHaveAttribute("translate", "no");
  });
  it("leaves a lower-case name alone", () => {
    const { container } = render(<Breakable name="orders-api" />);
    expect(container.querySelectorAll("wbr")).toHaveLength(0);
  });
});

describe("Seg", () => {
  const items = [
    { label: "All", to: "/incidents", current: false },
    { label: "Firing", to: "/incidents?state=open", current: true, count: 3 },
    { label: "Resolved", to: "/incidents?state=resolved", current: false },
  ];
  it("is a labelled nav of links, with the current one marked", () => {
    render(<MemoryRouter><Seg label="Incident state" items={items} /></MemoryRouter>);
    const nav = screen.getByRole("navigation", { name: "Incident state" });
    const firing = within(nav).getByRole("link", { name: /Firing/ });
    expect(firing).toHaveAttribute("aria-current", "true");
    expect(firing).toHaveAttribute("href", "/incidents?state=open");
    expect(within(nav).getByRole("link", { name: "All" })).not.toHaveAttribute("aria-current");
    expect(within(firing).getByText("3")).toBeInTheDocument();
  });
});
