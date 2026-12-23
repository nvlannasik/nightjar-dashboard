import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { Cost } from "./cost";

const line = (o: object) => ({ backend: "b", model: "m", calls: 1, input: 10, output: 5, cache_read: 0, cache_creation: 0, cost_usd: 0.42, ...o });

it("a priced backend shows dollars", () => {
  expect(render(<Cost line={line({})} />).container).toHaveTextContent("$0.42");
});
it("an unpriced one says so, and is not zero", () => {
  expect(render(<Cost line={line({ cost_usd: null })} />).container).toHaveTextContent("not priced");
});
it("a backend that reported no tokens says that first", () => {
  expect(render(<Cost line={line({ input: 0, output: 0, cost_usd: null })} />).container).toHaveTextContent("not reported");
});
