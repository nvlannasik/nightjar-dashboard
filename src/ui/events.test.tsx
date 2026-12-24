import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { Chain, Events } from "./events";

it("Events is a list of times, each with its kind, title and text", () => {
  const { container } = render(
    <Events items={[
      { at: "2026-12-22T07:55:00Z", time: "07:55", kind: "alert", title: "The alert fired", text: "HighErrorRate" },
      { at: null, time: "08:56", kind: "needs", title: "Fix 2" },
    ]} />,
  );
  const ol = container.querySelector("ol")!;
  expect(ol).toHaveClass("nj-events");
  const [a, b] = ol.querySelectorAll("li");
  expect(a).toHaveAttribute("data-kind", "alert");
  expect(a!.querySelector("time")).toHaveAttribute("datetime", "2026-12-22T07:55:00Z");
  expect(a!.querySelector("time")).toHaveTextContent("07:55");
  expect(a!.querySelector("p b")).toHaveTextContent("The alert fired");
  expect(a!.querySelector("p")).toHaveTextContent("The alert firedHighErrorRate");
  expect(b!.querySelector("time")).not.toHaveAttribute("datetime");
  expect(b!.getAttribute("data-kind")).toBe("needs");
  expect(b!.querySelector("i")).toHaveAttribute("aria-hidden", "true");
});

it("Chain is the steps of a cause, each with where it was read", () => {
  const { container } = render(<Chain items={[{ title: "The cache grew", note: "measured in Prometheus" }, { title: "It is killed" }]} />);
  const ol = container.querySelector("ol")!;
  expect(ol).toHaveClass("nj-chain");
  expect(ol.querySelectorAll("li")).toHaveLength(2);
  expect(ol.querySelector("li b")).toHaveTextContent("The cache grew");
  expect(ol.querySelector("li small")).toHaveTextContent("measured in Prometheus");
  expect(ol.querySelectorAll("small")).toHaveLength(1);
});

it("Events writes the day before the entry where it changes", () => {
  const { container } = render(<Events items={[{ at: null, time: "23:50", day: "Dec 22", kind: "alert", title: "a" }, { at: null, time: "00:10", day: null, kind: "agent", title: "b" }]} />);
  const [marker, a, b] = container.querySelectorAll("li");
  expect(marker).toHaveClass("nj-marker");
  expect(marker).toHaveTextContent("Dec 22");
  expect(a).toHaveAttribute("data-kind", "alert");
  expect(b).toHaveAttribute("data-kind", "agent");
  expect(container.querySelectorAll("li")).toHaveLength(3);
});

it("a long step of a Chain says so, for the stylesheet", () => {
  const { container } = render(<Chain items={[{ title: "x", long: true }, { title: "y" }]} />);
  const [a, b] = container.querySelectorAll("li");
  expect(a).toHaveAttribute("data-long");
  expect(b).not.toHaveAttribute("data-long");
});
