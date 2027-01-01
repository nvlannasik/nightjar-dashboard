import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Alert, Related, Said, Written } from "./Said";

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
  // Slack hands a mention over with & < > as entities, and the agent keeps a question the same way.
  it("turns the three entities of what a person or an alert wrote back into characters, once", () => {
    const wrote = "a &amp;&amp; b, &lt;c&gt;, &amp;lt;d&amp;gt; and <@U0EXAMPLE1|alice>";
    const shown = "a && b, <c>, &lt;d&gt; and @alice";
    expect(render(<Said who="A person" face="person" texts={[wrote]} />).container.querySelector(".nj-said__text")).toHaveTextContent(shown);
    expect(render(<Alert text={wrote} before="" />).container.querySelector(".nj-said__text")).toHaveTextContent(shown);
    expect(render(<Related text={wrote} before="" />).container.querySelector(".nj-said__text")).toHaveTextContent(shown);
  });
  it("leaves the agent's own words as they are: it writes no entities", () => {
    expect(render(<Said who="The agent" face="agent" texts={["a &amp;&amp; b"]} />).container.querySelector(".nj-said__text")).toHaveTextContent("a &amp;&amp; b");
  });
  it("names mentions in linear time when a label never closes", () => {
    const text = "<@A|".repeat(60_000);
    const run = () => render(<Said who="A person" face="person" texts={[text]} />).unmount();
    run();
    const at = performance.now();
    run();
    expect(performance.now() - at).toBeLessThan(1500);
  });
});
