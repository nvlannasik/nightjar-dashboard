import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { Who } from "./who";

it("a person is their name with the id beside it", () => {
  const { container } = render(<Who p={{ id: "U0AAAA111", name: "Alice Example" }} />);
  expect(container).toHaveTextContent("Alice Example U0AAAA111");
});
it("a person Slack could not name is the id, as code", () => {
  const { getByText } = render(<Who p={{ id: "U0BBBB222", name: null }} />);
  expect(getByText("U0BBBB222").tagName).toBe("CODE");
});
it("nobody is a dash", () => {
  const { container } = render(<Who p={null} />);
  expect(container).toHaveTextContent("—");
});
