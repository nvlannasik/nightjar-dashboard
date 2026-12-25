import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Markdown } from "./markdown";

const dom = (source: string) => render(<Markdown source={source} />).container.firstElementChild as HTMLElement;

describe("an item that goes on in the next line", () => {
  const first = (c: HTMLElement) => [...c.querySelectorAll(":scope > ol > li")].map((l) => l.textContent);
  it("holds the line that follows it, indented or not, and the list keeps its numbers", () => {
    const c = dom("1. read `k8s_describe_node` (Ready),\n   `taints`, and capacity\n2. read the events\nand what they say\n3. say it");
    expect(c.querySelectorAll("ol")).toHaveLength(1);
    expect(c.querySelector("ol")).not.toHaveAttribute("start");
    expect(first(c)).toEqual(["read k8s_describe_node (Ready),\ntaints, and capacity", "read the events\nand what they say", "say it"]);
    expect(c.querySelectorAll("p")).toHaveLength(0);
  });
  it("starts at the number written", () => {
    const c = dom("4. four\n   still four\n5. five");
    expect(c.querySelector("ol")).toHaveAttribute("start", "4");
  });
  it("a blank line between two items of one list does not end it, and an indented line after a blank belongs to the item", () => {
    const c = dom("1. a\n\n2. b\n\n   more of b\n\n3. c");
    expect(c.querySelectorAll("ol")).toHaveLength(1);
    expect(first(c)).toEqual(["a", "b\nmore of b", "c"]);
  });
  it("goes on in the deepest item, and a nested list, a fence, a heading and a table still end it", () => {
    const c = dom("- a\n  - b\n    goes on\n- c\n```\ncode\n```\nafter\n\n## H\n\n- d\n\n| x | y |\n|---|---|\n| 1 | 2 |");
    expect(c.querySelector("li li")!.textContent).toBe("b\ngoes on");
    expect(c.querySelector(".nj-code")).toHaveTextContent("code");
    expect(c.querySelectorAll("table")).toHaveLength(1);
    expect(c.querySelectorAll("h2")).toHaveLength(1);
    expect([...c.querySelectorAll("p")].map((p) => p.textContent)).toEqual(["after"]);
  });
  it("a paragraph after a blank line that is not indented is not part of the item", () => {
    const c = dom("- a\n\nplain");
    expect(c.querySelector("li")).toHaveTextContent(/^a$/);
    expect(c.querySelector("p")).toHaveTextContent("plain");
  });
});

describe("emphasis around code", () => {
  it("**`code` text.** begins with code and prints no star", () => {
    const c = dom("**`Ready: Unknown` is not pressure.** It means more.");
    expect(c.querySelector("strong")!.innerHTML).toBe('<code translate="no">Ready: Unknown</code> is not pressure.');
    expect(c).not.toHaveTextContent("*");
  });
  it("ends with code, and holds code in the middle, and an italic may hold code", () => {
    const c = dom("**say `a`** and **x `b` y** and _see `c`_");
    expect([...c.querySelectorAll("strong")].map((e) => e.textContent)).toEqual(["say a", "x b y"]);
    expect(c.querySelector("em")).toHaveTextContent("see c");
    expect(c).not.toHaveTextContent(/[*_]/);
  });
  it("a star or an underscore inside code stays as written", () => {
    const c = dom("**a** `x*y*z` and `snake_case_name` _b_");
    expect([...c.querySelectorAll("code")].map((e) => e.textContent)).toEqual(["x*y*z", "snake_case_name"]);
    expect(c.querySelectorAll("em")).toHaveLength(1);
  });
  it("a model's own private-use characters cannot make a code span", () => {
    const c = dom("a \uE000\uE100 b `real`");
    expect([...c.querySelectorAll("code")].map((e) => e.textContent)).toEqual(["real"]);
  });
});
