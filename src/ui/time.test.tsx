import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { At, When } from "./time";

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

it("At writes the moment out, with the exact UTC stamp as data and on hover", () => {
  render(<At at="2026-08-24T11:48:00.000Z" now={now} />);
  const t = screen.getByText(/^(Today|Yesterday|[A-Z][a-z]{2} \d+), \d{2}:\d{2}$/);
  expect(t.tagName).toBe("TIME");
  expect(t).toHaveAttribute("datetime", "2026-08-24T11:48:00.000Z");
  expect(t).toHaveAttribute("title", "2026-08-24 11:48Z");
});
