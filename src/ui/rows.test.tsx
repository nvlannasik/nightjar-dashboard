import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { Kv, Line, Lines, Links, Row, Rows } from "./rows";

const wrap = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe("Rows", () => {
  it("is a list of links, each a row with its text, what stands between, and the time", () => {
    wrap(
      <Rows>
        <Row to="/incidents/1" lead={<b>L</b>} title="orders-api runs out" sub="OomKiller, shop" end="1h 05m" current changed><i>track</i></Row>
        <Row to="/incidents/2" title="second" />
      </Rows>,
    );
    const list = screen.getByRole("list");
    expect(list).toHaveClass("nj-rows");
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    const a = within(items[0]!).getByRole("link");
    expect(a).toHaveClass("nj-row", "nj-changed");
    expect(a).toHaveAttribute("href", "/incidents/1");
    expect(a).toHaveAttribute("aria-current", "true");
    expect(a.querySelector(".nj-row__title")).toHaveTextContent("orders-api runs out");
    expect(a.querySelector(".nj-row__sub")).toHaveTextContent("OomKiller, shop");
    expect(a.querySelector(".nj-row__time")).toHaveTextContent("1h 05m");
    // lead, text, children, time: in that order
    expect([...a.children].map((e) => e.className || e.tagName)).toEqual(["B", "nj-row__text", "I", "nj-row__time"]);
    const b = within(items[1]!).getByRole("link");
    expect(b).not.toHaveAttribute("aria-current");
    expect(b).not.toHaveClass("nj-changed");
    expect(b.querySelector(".nj-row__sub, .nj-row__time")).toBeNull();
  });
});

describe("Lines", () => {
  it("are lines of one small thing each: a link when it has an address, else a block", () => {
    const { container } = wrap(
      <Lines>
        <Line to="/incidents" title="node-b runs out of memory" sub="4 alerts" fill={<b>21</b>} w={116} end="5h ago" />
        <Line title="PodCrashLooping" end="6 times" />
      </Lines>,
    );
    const lines = container.querySelector(".nj-lines")!;
    const [a, b] = lines.children as unknown as HTMLElement[];
    expect(a!.tagName).toBe("A");
    expect(a).toHaveClass("nj-line");
    expect(a!.querySelector(".nj-line__grow")).toHaveTextContent("node-b runs out of memory4 alerts");
    expect(a!.querySelector(".nj-line__fill")).toHaveStyle("--w: 116px");
    expect(a!.querySelector(".nj-line__end")).toHaveTextContent("5h ago");
    expect(b!.tagName).toBe("DIV");
    expect(b!.querySelector(".nj-line__fill")).toBeNull();
  });
});

describe("Kv", () => {
  it("is a list of terms with their values", () => {
    const { container } = render(<Kv rows={[["Started", "Today"], ["Cluster", <a key="c" href="#c">dev</a>]]} />);
    const dl = container.querySelector("dl")!;
    expect(dl).toHaveClass("nj-kv");
    expect([...dl.querySelectorAll("dt")].map((e) => e.textContent)).toEqual(["Started", "Cluster"]);
    expect(dl.querySelectorAll("dd")[1]).toContainElement(screen.getByRole("link", { name: "dev" }));
  });
});

describe("Links", () => {
  it("are one control each: an address in the app, one that leaves, or an action", () => {
    wrap(
      <Links items={[
        { label: "Runbook", to: "/r", icon: "memory", note: "3 steps" },
        { label: "Slack thread", href: "https://example.com/t" },
        { label: "Copy", onClick: () => {} },
        { label: "Bad", href: "javascript:alert(1)" },
      ]} />,
    );
    const r = screen.getByRole("link", { name: /Runbook/ });
    expect(r).toHaveAttribute("href", "/r");
    expect(r.querySelector("small")).toHaveTextContent("3 steps");
    expect(r.querySelector("svg")).not.toBeNull();
    const ext = screen.getByRole("link", { name: /Slack thread/ });
    expect(ext).toHaveAttribute("target", "_blank");
    expect(ext).toHaveAttribute("rel", "noreferrer noopener");
    expect(screen.getByRole("button", { name: "Copy" })).toHaveAttribute("type", "button");
    expect(screen.queryByRole("link", { name: /Bad/ })).toBeNull();
    expect(screen.getByText("Bad")).toBeInTheDocument();
  });
});
