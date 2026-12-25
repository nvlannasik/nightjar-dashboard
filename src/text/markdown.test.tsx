import { render, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { postmortem } from "../test/fixtures";
import { Markdown, outlineOf, takeTitle } from "./markdown";

const dom = (source: string) => render(<Markdown source={source} />).container.firstElementChild as HTMLElement;

// The constructs the agent's prompt and skills use, in the proportions they use them: one
// nesting level, `**bold**`, code spans full of underscores, a PromQL comment inside a fence,
// ordered steps, and a pipe table outside a fence.
const PROMPT = [
  "## Core rules",
  "",
  "**Always** read `k8s_describe_pod` first; never guess `field_selector=a_b_c`.",
  "",
  "- TIMEOUT_MS was lowered, and snake_case stays literal",
  "  - a nested point with `code`",
  "- a second point",
  "",
  "1. first step",
  "2. second step",
  "",
  "### Loki — LogQL patterns",
  "",
  "```logql",
  "# a comment, not a heading",
  '{namespace="x"} |= `**not bold**`',
  "```",
  "",
  "## Pod State Awareness",
  "",
  "| Pod Status | Meaning |",
  "|---|---|",
  "| `CrashLoopBackOff` | restarting, see _logs_ |",
].join("\n");

describe("<Markdown> never builds markup from the source", () => {
  const HOSTILE = [`<img src=x onerror="alert(1)">`, "</section>", "&lt;b&gt;", "[x](javascript:alert(1))"];
  it.each(HOSTILE)("%s, in a heading, an item, bold, code, a fence and a table cell", (h) => {
    const c = dom([`# ${h}`, "", `- an ${h} item`, "", `**${h}** and \`${h}\``, "", "```", h, "```", "", "| A | B |", "|---|---|", `| ${h} | ok |`].join("\n"));
    expect(c.querySelector("img, script, b, section")).toBeNull();
    expect(c.querySelector("a")).toBeNull();
    expect(c.querySelector("[onerror]")).toBeNull();
    expect(c.querySelector("h2")).toHaveTextContent(h);
    expect(c.querySelector("li")).toHaveTextContent(`an ${h} item`);
    expect(c.querySelector("pre")).toHaveTextContent(h);
    expect(c.querySelector("td")).toHaveTextContent(h);
    expect(c.querySelector("strong")).toHaveTextContent(h);
  });
  it("has no link syntax: [x](url) stays the characters it is", () => {
    const c = dom("see [the runbook](https://x.example/r) and <https://x.example>");
    expect(c.querySelector("a")).toBeNull();
    expect(c).toHaveTextContent("see [the runbook](https://x.example/r) and <https://x.example>");
  });
});

describe("headings", () => {
  const levels = (src: string) => [...dom(src).querySelectorAll("h1,h2,h3,h4,h5,h6")].map((h) => `${h.tagName.toLowerCase()}#${h.id}`);
  it("continue the page's hierarchy: the shallowest heading is h2 whatever its source depth", () => {
    expect(levels("# One")).toEqual(["h2#md-one"]);
    expect(levels("# One\n## Two")).toEqual(["h2#md-one", "h3#md-two"]);
    expect(levels("# One\n### Three")).toEqual(["h2#md-one", "h4#md-three"]);
    expect(levels("## Two\n### Sub")).toEqual(["h2#md-two", "h3#md-sub"]);
    expect(levels("```\n# comment\n```\n## Two")).toEqual(["h2#md-two"]);
  });
  it("numbers a repeated heading, and outlineOf gives the ids the text gets, skipping fenced comments", () => {
    const src = "## Loki `logs`\n\n```\n# not a heading\n```\n\n## Loki logs\n### Deep";
    const outline = outlineOf(src);
    expect(outline.map((h) => [h.level, h.id])).toEqual([[2, "md-loki-logs"], [2, "md-loki-logs-2"], [3, "md-deep"]]);
    expect(outline[0]!.text).toBe("Loki logs");
    const c = dom(src);
    for (const h of outline) expect(c.querySelector(`#${h.id}`)).toBeInTheDocument();
    expect(c.querySelector("#md-not-a-heading")).toBeNull();
  });
});

describe("code", () => {
  it("shows a fence verbatim, with no inline markup", () => {
    const pre = dom(["```logql", '{namespace="x"} |= `**not bold**`', "```"].join("\n")).querySelector(".nj-code pre")!;
    expect(pre).toHaveAttribute("translate", "no");
    expect(pre.querySelector("strong")).toBeNull();
    expect(pre).toHaveTextContent('{namespace="x"} |= `**not bold**`');
  });
  it("ends an unclosed fence at the end of the text instead of eating the page", () => {
    const c = dom("```\nstranded\n");
    expect(c.querySelector("pre")).toHaveTextContent("stranded");
  });
  it("lets inline code win over bold, and leaves an unmatched backtick literal", () => {
    expect(dom("`a ** b`").querySelector("code")).toHaveTextContent("a ** b");
    expect(dom("**b**").querySelector("strong")).toHaveTextContent("b");
    const c = dom("a ` b");
    expect(c.querySelector("code")).toBeNull();
    expect(c).toHaveTextContent("a ` b");
  });
  it("never swallows a section heading into a code block", () => {
    const c = dom(PROMPT);
    for (const pre of c.querySelectorAll(".nj-code pre")) expect(pre.textContent).not.toMatch(/^#{2,6} \S/m);
  });
});

describe("a line the TS loop never got past", () => {
  // "```a``` x" ends a paragraph yet opens no fence (an info string has no backticks): TS looped on it forever.
  it("is a paragraph, and the rest of the document still renders", () => {
    const c = dom("before\n```a``` x\nafter\n\n## Next");
    expect(c.querySelector("p")).toHaveTextContent("before");
    // the odd line is shown, in the paragraph that continues into "after"
    expect([...c.querySelectorAll("p")][1]!.textContent).toMatch(/x\nafter$/);
    expect(c.querySelector("h2")).toHaveTextContent("Next");
  });
});

describe("fences with an info string", () => {
  it.each(["c++", "js", "logql"])("%s is an info string: it opens a fence and the closing line closes it", (info) => {
    const c = dom(["```" + info, "# not a heading", "key: v", "```", "", "after"].join("\n"));
    expect(c.querySelector("pre")).toHaveTextContent("# not a heading");
    expect(c.querySelector("h2")).toBeNull();
    expect(c.querySelector("p")).toHaveTextContent("after");
    expect(outlineOf("```" + info + "\n# x\n```")).toEqual([]);
    expect(c.querySelector("pre")!.textContent).not.toContain(info);
  });
  it("keeps text typed on the opening fence line as the block's first line", () => {
    const c = dom(["```kubectl get pods -n shop", "NAME   READY", "```"].join("\n"));
    expect(c.querySelector("pre")!.textContent).toBe("kubectl get pods -n shop\nNAME   READY");
    expect(outlineOf("```yaml title\n# x\n```")).toEqual([]);
  });
});

describe("emphasis", () => {
  it("reads _x_ and *x* as <em>, including the postmortem draft's own italic lines", () => {
    expect(dom("_Resolved. Draft generated by the agent at 2026-10-14T10:25:00.000Z; review before sharing._").innerHTML)
      .toBe("<p><em>Resolved. Draft generated by the agent at 2026-10-14T10:25:00.000Z; review before sharing.</em></p>");
    expect(dom("_Not drafted — the model returned no text for this section._").querySelector("em")).not.toBeNull();
    const li = dom("- Add a bound check on TIMEOUT_MS in the chart's values schema. _(draft — needs an owner)_").querySelector("li")!;
    expect(li.querySelector("em")).toHaveTextContent("(draft — needs an owner)");
    expect(li.textContent).toContain("TIMEOUT_MS in the chart's");
    expect(dom("a *word* in prose").querySelector("em")).toHaveTextContent("word");
  });
  it("does not fire inside a word: TIMEOUT_MS and snake_case stay literal", () => {
    for (const t of ["TIMEOUT_MS was lowered", "a snake_case identifier", "field_selector and tail_lines are params"]) {
      const c = dom(t);
      expect(c.querySelector("em")).toBeNull();
      expect(c).toHaveTextContent(t);
    }
  });
  it("never reaches inside a code span", () => {
    expect(dom("`k8s_describe_pod` is the tool").querySelector("code")!.innerHTML).toBe("k8s_describe_pod");
    expect(dom("run `field_selector=a_b_c` here").querySelector("code")).toHaveTextContent("field_selector=a_b_c");
    expect(dom("`_not_italic_`").querySelector("em")).toBeNull();
  });
  it("keeps **bold** working next to italics, with no stray asterisk", () => {
    const c = dom("**bold** and _italic_ together");
    expect(c.innerHTML).toBe("<p><strong>bold</strong> and <em>italic</em> together</p>");
  });
});

describe("lists", () => {
  it("nest one level, the nested list inside its item", () => {
    const c = dom(["- one", "   - nested", "- two"].join("\n"));
    const outer = c.querySelector("ul")!;
    expect(outer.querySelectorAll(":scope > li")).toHaveLength(2);
    expect(within(outer.querySelector("li")!).getByRole("list")).toHaveTextContent("nested");
    expect(c.querySelectorAll("ul")).toHaveLength(2);
  });
  it("renders every nested item when the marker changes, in both orders", () => {
    for (const src of [
      "- fix the chart\n  1. add the check\n  2. test it\n  - owner: TBD",
      "- fix the chart\n  - owner: TBD\n  1. add the check\n  2. test it",
    ]) {
      const c = dom(src);
      expect(c.querySelectorAll("li")).toHaveLength(4);
      const subs = [...c.querySelectorAll("li > ul, li > ol")].map((l) => l.tagName.toLowerCase() + ":" + l.querySelectorAll(":scope > li").length);
      expect(subs.sort()).toEqual(["ol:2", "ul:1"]);
      for (const t of ["add the check", "test it", "owner: TBD"]) expect(c).toHaveTextContent(t);
    }
  });
  it("gives a list indented from its first item no empty outer item, and keeps its items siblings", () => {
    const c = dom("  1. stop\n  2. fix\n  3. start");
    expect([...c.querySelectorAll("ol > li")].map((l) => l.textContent)).toEqual(["stop", "fix", "start"]);
    expect(c.querySelectorAll("li li")).toHaveLength(0);
    const d = dom("  - a\n  - b\n- c");
    expect([...d.querySelectorAll(":scope > ul > li")].map((l) => l.textContent)).toEqual(["a", "b", "c"]);
  });
  it("renders a numbered step, a blank line and indented details with nothing nested or empty", () => {
    const c = dom("1. stop\n\n  - first detail\n  - second detail\n2. fix\n\n   more words");
    const items = [...c.querySelectorAll("li")];
    expect(items.every((l) => l.textContent !== "")).toBe(true);
    // an indented line after a blank line goes on with its item
    expect(items.map((l) => l.textContent)).toEqual(["stop", "first detail", "second detail", "fix\nmore words"]);
    expect(c.querySelectorAll("li li")).toHaveLength(0);
  });
  it("still nests deeper items under the shallowest", () => {
    const c = dom("  - a\n      - deep\n  - b");
    expect(c.querySelectorAll(":scope > ul > li")).toHaveLength(2);
    expect(c.querySelector("li li")).toHaveTextContent("deep");
  });
  it("keeps a numbered list apart from a bullet list", () => {
    const c = dom(["- bullet", "1. numbered"].join("\n"));
    expect([...c.children].map((e) => e.tagName.toLowerCase())).toEqual(["ul", "ol"]);
  });
  it("flattens deeper indents into the second level instead of opening lists nothing closes", () => {
    const c = dom(["- a", "  - b", "      - c"].join("\n"));
    expect(c.querySelectorAll("ul")).toHaveLength(2);
    expect(c.querySelectorAll("li")).toHaveLength(3);
  });
});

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

describe("pipe tables", () => {
  it("renders a real table with the phone form, each cell captioned by its header", () => {
    const c = dom(["## Timeline", "", "| Time (UTC) | Event |", "|---|---|", "| 2026-10-14 10:00 | alert fired |", "| 2026-10-14 10:05 | `<script>` ran |"].join("\n"));
    const t = within(c).getByRole("table");
    expect(t).toHaveAttribute("aria-label", "Time (UTC), Event");
    expect(within(t).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Time (UTC)", "Event"]);
    const cells = within(t).getAllByRole("cell");
    expect(cells.map((x) => x.getAttribute("data-label"))).toEqual(["Time (UTC)", "Event", "Time (UTC)", "Event"]);
    expect(cells[3]!.querySelector("code")).toHaveTextContent("<script>");
    expect(c.querySelector("script")).toBeNull();
  });
  it("captions a cell with its header's text, not its markup", () => {
    const c = dom(["| `Pod` | **Why** |", "|---|---|", "| a | b |"].join("\n"));
    expect(within(c).getAllByRole("cell").map((x) => x.getAttribute("data-label"))).toEqual(["Pod", "Why"]);
  });
  it("turns an escaped pipe into a literal pipe, not a new column", () => {
    const c = dom(["| A | B |", "|---|---|", "| one \\| two | three |"].join("\n"));
    expect(within(c).getAllByRole("cell").map((x) => x.textContent)).toEqual(["one | two", "three"]);
  });
  it("keeps a bare pipe in prose a paragraph", () => {
    const c = dom("a | b is not a table");
    expect(c.querySelector("table")).toBeNull();
    expect(c.querySelector("p")).toHaveTextContent("a | b is not a table");
  });
});

describe("a prompt-shaped document", () => {
  it("renders its constructs and nothing swallowed", () => {
    const c = dom(PROMPT);
    expect(c).toHaveClass("nj-doc");
    expect([...c.querySelectorAll("h2,h3")].map((h) => h.textContent)).toEqual(["Core rules", "Loki — LogQL patterns", "Pod State Awareness"]);
    expect(c.querySelector("pre")).toHaveTextContent("# a comment, not a heading");
    expect(within(c).getByRole("columnheader", { name: "Pod Status" })).toBeInTheDocument();
    expect(within(c).getByRole("table").querySelector("em")).toHaveTextContent("logs");
    for (const code of c.querySelectorAll("code")) expect(code.querySelector("em, strong")).toBeNull();
    expect(c.querySelector("ol")!.querySelectorAll("li")).toHaveLength(2);
  });
  it("renders the postmortem draft, its blockquote marker kept as the character it is", () => {
    const c = dom(postmortem.markdown);
    expect(c.querySelector("h2")).toHaveTextContent("Postmortem draft — KubernetesContainerOomKiller in shop (incident #112)");
    expect(c).toHaveTextContent("Draft generated by the DevOps AI agent");
    expect(c.querySelectorAll("h2, h3").length).toBeGreaterThanOrEqual(5);
    expect(c.querySelector("pre")).toHaveTextContent("max_over_time(");
  });
});

describe("takeTitle", () => {
  it("takes the first line with text when it is a # heading with words", () => {
    expect(takeTitle("\n\n# `A` **b**\n\ntext")).toEqual({ title: "A b", rest: "\n\n\ntext" });
  });
  it("leaves the text alone when the heading is not the first line with text, or has no words", () => {
    expect(takeTitle("## Summary\n\n# Late")).toBeNull();
    expect(takeTitle("intro\n# Late")).toBeNull();
    expect(takeTitle("#  \n\ntext")).toBeNull();
    expect(takeTitle("# ``\n\ntext")).toBeNull();
    expect(takeTitle("```\n# in a fence\n```")).toBeNull();
  });
});

describe("a table row longer than its head", () => {
  it("keeps every cell of the row, the extra one with no caption, and does not fail", () => {
    const c = dom(["| A |", "|---|", "| one | two |"].join("\n"));
    expect(within(c).getAllByRole("cell").map((x) => [x.textContent, x.getAttribute("data-label")])).toEqual([["one", "A"], ["two", ""]]);
  });
});
