import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Written } from "./Said";

describe("what a person or a model wrote, rendered", () => {
  it.each([["a run of line breaks", `a${"\n".repeat(80_000)}b`], ["line breaks then a fence", `${"\n".repeat(80_000)}x\n\`\`\`\n${"\n".repeat(80_000)}\`\`\``]])("takes the line breaks off both ends in linear time: %s", (_n, text) => {
    const run = () => render(<Written text={text} />).unmount();
    run();
    const at = performance.now();
    run();
    expect(performance.now() - at).toBeLessThan(1000);
  });
  it("loses no word", () => {
    const { container } = render(<Written text={"\n\nfirst\n\n\n\nsecond\n\n"} />);
    expect(container.textContent).toBe("first\n\n\n\nsecond");
  });
});
