import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { When } from "./time";

const now = new Date("2026-08-24T12:00:00Z");

it("carries the relative reading, with the instant as data and on hover", () => {
  render(<When at="2026-08-24T11:48:00.000Z" now={now} />);
  const t = screen.getByText("12m ago");
  expect(t.tagName).toBe("TIME");
  expect(t).toHaveAttribute("datetime", "2026-08-24T11:48:00.000Z");
  expect(t).toHaveAttribute("title", "2026-08-24 11:48Z");
});

it("renders a missing instant as a dash, not an empty <time>", () => {
  const { container } = render(<When at={null} now={now} />);
  expect(screen.getByText("—")).toBeInTheDocument();
  expect(container.querySelector("time")).toBeNull();
});
