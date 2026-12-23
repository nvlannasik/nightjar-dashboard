import { render, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Rca } from "./RcaView";
import { parseRca } from "./rca";

// The shape the agent's system prompt asks the model for, down to the emoji and the em dashes.
// A prompt edit that renames a section should surface here as a red test.
const TEMPLATE = [
  "*🔴 Severity:* `Critical`",
  "",
  "*📍 Root Cause*",
  "The api-gateway deployment in `prod` was OOMKilled 14 times in the last hour: its memory",
  "limit of 256Mi sits below the steady-state working set of ~380Mi after the v2.4 rollout.",
  "",
  "*📊 Evidence*",
  "• Container restarted 14 times, reason OOMKilled — _k8s_list_pods_ `prod/api-gateway`",
  "• Working set peaked at 391Mi — _prometheus_query_ `prod/api-gateway`",
  "",
  "*🚫 Ruled Out*",
  "• Node memory pressure — no node reported MemoryPressure in the window",
  "• Bad image — the same digest ran for six days without a restart",
  "",
  "*🔧 Recommended Actions*",
  "1. *Immediate:* raise `resources.limits.memory` to 512Mi",
  "2. *Short-term:* alert at 80% of the limit",
  "3. *Long-term:* profile the v2.4 allocation path",
  "",
  "*⚠️ Impact if Unresolved*",
  "Requests fail with 502 for the duration of each restart cycle.",
  "",
  "*📈 Confidence:* `High` — three independent signals agree.",
].join("\n");

const sect = (rca: NonNullable<ReturnType<typeof parseRca>>, title: string) => rca.sections.find((s) => s.title === title)!.body;
const dom = (text: string) => render(<Rca text={text} />).container;

describe("parseRca", () => {
  it("parses the template into its fields and its sections, in order", () => {
    const rca = parseRca(TEMPLATE)!;
    expect(rca.fields.map((f) => f.label)).toEqual(["Severity", "Confidence"]);
    expect(rca.sections.map((s) => s.title)).toEqual(["Root Cause", "Evidence", "Ruled Out", "Recommended Actions", "Impact if Unresolved"]);
  });
  it("keeps an argument as prose and turns a set of facts into two columns", () => {
    const rca = parseRca(TEMPLATE)!;
    expect(sect(rca, "Root Cause").kind).toBe("prose");
    expect(sect(rca, "Impact if Unresolved").kind).toBe("prose");
    const ev = sect(rca, "Evidence");
    if (ev.kind !== "rows") throw new Error("Evidence is not rows");
    expect(ev.columns).toEqual(["Finding", "Source"]);
    expect(ev.rows).toHaveLength(2);
    expect(ev.rows[0]).toEqual({ left: "Container restarted 14 times, reason OOMKilled", right: "_k8s_list_pods_ `prod/api-gateway`" });
  });
  it("turns the ordered actions into horizon and action", () => {
    const acts = sect(parseRca(TEMPLATE)!, "Recommended Actions");
    if (acts.kind !== "rows") throw new Error("not rows");
    expect(acts.columns).toEqual(["Horizon", "Action"]);
    expect(acts.rows.map((r) => r.left)).toEqual(["Immediate", "Short-term", "Long-term"]);
    expect(acts.rows[0]!.right).toBe("raise `resources.limits.memory` to 512Mi");
  });
  it("keeps bullets with nothing to split on as a list, not a dead column", () => {
    const rca = parseRca(["*Root Cause*", "It broke.", "", "*Evidence*", "• the pod is not ready", "• the endpoint has no addresses"].join("\n"))!;
    const ev = sect(rca, "Evidence");
    if (ev.kind !== "list") throw new Error("not a list");
    expect(ev.items).toEqual(["the pod is not ready", "the endpoint has no addresses"]);
  });
  it.each(["Constructor", "toString", "__proto__", "hasOwnProperty"])("a section titled %s is a plain section, and its bullets still split", (title) => {
    const text = ["*Root Cause*", "x", "", `*${title}*`, "• a — b", "• c — d"].join("\n");
    // sections[1]: clean() strips a leading underscore, so "__proto__" is titled "proto__"
    const body = parseRca(text)!.sections[1]!.body;
    expect(body.kind).toBe("list");
    expect(() => dom(text)).not.toThrow();
    expect(within(dom(text)).getAllByRole("heading")).toHaveLength(2);
  });
  it("keeps a wrapped bullet's continuation", () => {
    const rca = parseRca([
      "*Root Cause*", "It broke.", "", "*Evidence*",
      "• The container was OOMKilled 14 times in the last hour — _k8s_list_pods_", "  `prod/api-gateway`", "• Second fact — _prometheus_query_",
    ].join("\n"))!;
    const ev = sect(rca, "Evidence");
    if (ev.kind !== "rows") throw new Error("not rows");
    expect(ev.rows).toHaveLength(2);
    expect(ev.rows[0]!.right).toBe("_k8s_list_pods_ `prod/api-gateway`");
  });
  it("does not scan a code fence for headings or bullets", () => {
    const rca = parseRca(FENCED)!;
    expect(rca.sections.map((s) => s.title)).toEqual(["Root Cause", "Evidence"]);
    const ev = rca.sections[1]!.body;
    if (ev.kind !== "prose") throw new Error("a stack trace was tabulated");
    expect(ev.blocks).toHaveLength(1);
    expect(ev.blocks[0]!.code).toBe(true);
  });
  it("keeps a titled section with an empty body, and counts the threshold as before", () => {
    const rca = parseRca(["*Root Cause*", "x", "", "*Evidence*", "• a — b", "", "*Impact*", "", "*Confidence*"].join("\n"))!;
    expect(rca.sections.map((s) => s.title)).toEqual(["Root Cause", "Evidence", "Impact", "Confidence"]);
    expect(within(dom(["*Root Cause*", "x", "", "*Evidence*", "• a — b", "", "*Impact*"].join("\n"))).getByRole("heading", { name: "Impact" })).toBeInTheDocument();
    // two headings of which one is empty is still not a template
    expect(parseRca("*A*\n*B*\ntext")).toBeNull();
  });
  it("reads a fence opened and closed on one line as a code block of its own", () => {
    const rca = parseRca(["*Root Cause*", "before", "```kubectl get pods```", "after", "", "*Evidence*", "• a — b"].join("\n"))!;
    const body = sect(rca, "Root Cause");
    if (body.kind !== "prose") throw new Error("not prose");
    expect(body.blocks).toEqual([{ code: false, text: "before" }, { code: true, text: "kubectl get pods" }, { code: false, text: "after" }]);
  });
  it("keeps a Kubernetes reason typed after the fence, and a fence a U+2028 line would have hidden", () => {
    const reason = sect(parseRca(["*Root Cause*", "```OOMKilled", "exit 137", "```", "", "*Evidence*", "• a — b"].join("\n"))!, "Root Cause");
    if (reason.kind !== "prose") throw new Error("not prose");
    expect(reason.blocks).toEqual([{ code: true, text: "OOMKilled\nexit 137" }]);
    const rca = parseRca(["*Root Cause*", "```a\u2028b", "*not a heading*", "```", "", "*Evidence*", "• a — b"].join("\n"))!;
    expect(rca.sections.map((s) => s.title)).toEqual(["Root Cause", "Evidence"]);
  });
  it("keeps text after an opening fence that is not a language word as the block's first line", () => {
    const body = sect(parseRca(["*Root Cause*", "```error: boom", "second", "```", "", "*Evidence*", "• a — b"].join("\n"))!, "Root Cause");
    if (body.kind !== "prose") throw new Error("not prose");
    expect(body.blocks).toEqual([{ code: true, text: "error: boom\nsecond" }]);
    const lang = sect(parseRca(["*Root Cause*", "```json", "{}", "```", "", "*Evidence*", "• a — b"].join("\n"))!, "Root Cause");
    if (lang.kind !== "prose") throw new Error("not prose");
    expect(lang.blocks).toEqual([{ code: true, text: "{}" }]);
  });
  it("refuses text that does not look like the template", () => {
    expect(parseRca("The pods are restarting.\n*This is the important part.*\nNothing else.")).toBeNull();
    for (const raw of ["", "   \n\n  ", "\n"]) expect(parseRca(raw)).toBeNull();
  });

  describe("the causal chain", () => {
    const CHAIN = [
      "*\u{1F4CD} Root Cause*",
      "1. Checkout returns 500 at `3.2 req/s` — _prometheus_query_ `sample-apps/checkout-gateway`",
      "2. ← gateway cannot parse the body — _loki_query_ `unexpected field`",
      "3. ⛔ why the value changed is in GitOps history — no tool here reaches the manifest repo",
      "",
      "*\u{1F4CA} Evidence*",
      "• `0/3` ready — _k8s_get_endpoints_ `sample-apps/orders-api`",
    ].join("\n");
    it("splits into claim and citation, not into a blank column", () => {
      const rc = sect(parseRca(CHAIN)!, "Root Cause");
      if (rc.kind !== "rows") throw new Error("not rows");
      expect(rc.columns).toEqual(["Step", "Evidence"]);
      expect(rc.rows).toHaveLength(3);
      expect(rc.rows.every((r) => r.left !== "")).toBe(true);
      expect(rc.rows[0]!.left).toMatch(/Checkout returns 500/);
      expect(rc.rows[0]!.right).toMatch(/prometheus_query/);
      expect(rc.rows[2]!.left).toMatch(/⛔/);
      expect(rc.rows[2]!.right).toMatch(/no tool here reaches/);
    });
    it("still reads the labels of an ordered section that has them", () => {
      const acts = sect(parseRca(["*\u{1F527} Recommended Actions*", "1. *Immediate:* roll `orders-api` back", "2. *Short-term:* pin the contract in CI", "",
        "*\u{1F4CA} Evidence*", "• a — b"].join("\n"))!, "Recommended Actions");
      if (acts.kind !== "rows") throw new Error("not rows");
      expect(acts.columns).toEqual(["Horizon", "Action"]);
      expect(acts.rows.map((r) => r.left)).toEqual(["Immediate", "Short-term"]);
    });
    it("falls to a list when an ordered section has nothing to split by", () => {
      const rc = sect(parseRca(["*\u{1F4CD} Root Cause*", "1. the gateway timed out", "2. the upstream never answered", "", "*\u{1F4CA} Evidence*", "• a — b"].join("\n"))!, "Root Cause");
      expect(rc.kind).toBe("list");
    });
  });

  describe("the verdict fields, however the model writes them", () => {
    const BODY = "\n\n*⚡ TL;DR*\n• `sample-apps/storefront` is returning HTTP 504s.\n\n*📍 Root Cause*\n1. checkout-gateway probes are failing.\n";
    const severityOf = (raw: string) => parseRca(raw)?.fields.find((f) => /severity/i.test(f.label))?.value;
    it.each([
      ["the template, unchanged", "*🔴 Severity:* `Critical`", "`Critical`"],
      ["bold moved onto the value", "🔴 Severity: *Critical*", "Critical"],
      ["no markup at all", "🔴 Severity: Critical", "Critical"],
      ["one bold span over the whole line", "*🟡 Severity: Medium*", "Medium"],
    ])("Severity written as %s", (_shape, line, expected) => {
      expect(severityOf(line + BODY)).toBe(expected);
    });
    it("reads Confidence the same way", () => {
      const conf = (line: string) => parseRca("*🔴 Severity:* `Critical`" + BODY + "\n" + line)?.fields.find((f) => /confidence/i.test(f.label))?.value;
      expect(conf("*📈 Confidence:* `Low` — thin evidence")).toMatch(/Low/);
      expect(conf("📈 Confidence: Low — thin evidence")).toMatch(/Low/);
    });
    it("keeps a bold line that is not a verdict label as a heading", () => {
      const parsed = parseRca("*🔴 Severity:* `Critical`" + BODY + "\n*⚠️ Impact: what breaks next*\nOrders stall.\n");
      expect(parsed?.sections.some((s) => /Impact/.test(s.title))).toBe(true);
      expect(parsed?.fields.some((f) => /Impact/i.test(f.label))).toBe(false);
    });
    it("keeps a verdict label with no value on its line as a heading", () => {
      const parsed = parseRca("*🔴 Severity:* `Critical`" + BODY + "\n*📈 Confidence*\nLow\n");
      expect(parsed?.fields.some((f) => /confidence/i.test(f.label) && !f.value)).toBe(false);
    });
    it("does not carry the closing bracket of a bracketed Severity line into its value", () => {
      const rca = ["*[🟡 Severity:* `Medium`]*", "", "*⚡ TL;DR*", "web: pods report Ready; the alert is stale.", "", "*📍 Root Cause*",
        "1. Alert fired on a stale readiness sample — _k8s_describe_pod_ `bench/web`", "", "*📈 Confidence:* `Low` — the snapshot is healthy"].join("\n");
      expect(parseRca(rca)?.fields.find((f) => f.label === "Severity")?.value).toBe("`Medium`");
    });
    it("keeps a bracket that ends a value whose label opens none", () => {
      const rca = ["*🔴 Severity:* `Critical`", "", "*⚡ TL;DR*", "x", "", "*📍 Root Cause*", "1. y — _tool_ `ns/res`", "", "*📈 Confidence:* High [see runbook]"].join("\n");
      expect(parseRca(rca)?.fields.find((f) => f.label === "Confidence")?.value).toBe("High [see runbook]");
    });
  });
});

const FENCED = ["*Root Cause*", "The gateway panicked on a nil pointer.", "", "*Evidence*", "```", "• not a bullet", "*not a heading*",
  "panic: runtime error: invalid memory address <nil>", "```"].join("\n");

describe("<Rca> on a template RCA", () => {
  it("makes a paragraph of each blank-line-separated block, and keeps a single newline inside one", () => {
    const c = dom(["*Root Cause*", "The probe moved.", "", "The port did not.", "", "*Evidence*", "limit: 256Mi", "working set: 380Mi", "", "• a — b"].join("\n"));
    const paras = [...c.querySelectorAll("p.prose-text")].map((p) => p.textContent);
    expect(paras).toEqual(["The probe moved.", "The port did not.", "limit: 256Mi\nworking set: 380Mi"]);
  });
  it("wraps a heading and its body in one section, however many blocks the body is", () => {
    const c = dom(TEMPLATE);
    const secs = [...c.querySelectorAll("section.rca-sec")];
    expect(secs).toHaveLength(5);
    for (const s of secs) {
      expect(s.querySelectorAll("h3.rca-head")).toHaveLength(1);
      expect(s.firstElementChild).toHaveClass("rca-head");
    }
    const two = dom(["*Root Cause*", "The probe moved.", "", "*Evidence*", "Every pod, not one node.", "• a — b"].join("\n"));
    const ev = within(two).getByRole("heading", { name: "Evidence" }).parentElement!;
    expect([...ev.children].map((e) => e.className)).toEqual(["rca-head", "prose", "table-wrap"]);
  });
  it("draws a table with a phone form, and each cell carries its caption", () => {
    const c = dom(TEMPLATE);
    const evidence = within(c).getByRole("heading", { name: "Evidence" }).parentElement!;
    const table = within(evidence).getByRole("table");
    expect(table).toHaveAttribute("data-stack");
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Finding", "Source"]);
    const cells = within(table).getAllByRole("cell");
    expect(cells.map((x) => x.getAttribute("data-label"))).toEqual(["Finding", "Source", "Finding", "Source"]);
    expect(cells[1]!.querySelector("em")).toHaveTextContent("k8s_list_pods");
    expect(cells[1]!.querySelector("code")).toHaveTextContent("prod/api-gateway");
  });
  it("shows the model's fields first and a one-line verdict section last", () => {
    const c = dom(TEMPLATE);
    const strips = [...c.querySelectorAll("dl.rca-fields")];
    expect(strips).toHaveLength(1);
    expect(strips[0]).toHaveTextContent("SeverityCritical");
    expect(strips[0]).toHaveTextContent("ConfidenceHigh — three independent signals agree.");
    const c2 = dom(["*Root Cause*", "x", "", "*Evidence*", "• a — b", "", "*Confidence*", "High, three signals agree."].join("\n"));
    expect(c2.querySelector("dl.verdicts")).toHaveTextContent("ConfidenceHigh, three signals agree.");
    expect(within(c2).queryByRole("heading", { name: "Confidence" })).toBeNull();
  });
  it("uses a fixed, small tag vocabulary", () => {
    const tags = new Set([...dom(TEMPLATE).querySelectorAll("*")].map((e) => e.tagName.toLowerCase()));
    const allowed = new Set(["div", "section", "dl", "dt", "dd", "h3", "p", "ul", "li", "pre", "code", "strong", "em", "table", "thead", "tbody", "tr", "th", "td", "span"]);
    for (const t of tags) expect(allowed.has(t), `unexpected <${t}>`).toBe(true);
  });
});

describe("<Rca> on a code fence", () => {
  it("shows fenced text verbatim, with no emphasis and its brackets as text", () => {
    const c = dom(FENCED);
    const pre = c.querySelector("pre.rca-code")!;
    expect(pre).toHaveAttribute("translate", "no");
    expect(pre).toHaveTextContent("*not a heading*");
    expect(pre).toHaveTextContent("invalid memory address <nil>");
    expect(pre.querySelector("strong, nil")).toBeNull();
  });
  it("gives each line of an excerpt its own block, with no newline between", () => {
    const code = dom(FENCED).querySelector("pre.rca-code code")!;
    expect([...code.querySelectorAll("span")].map((s) => s.textContent)).toEqual(
      ["• not a bullet", "*not a heading*", "panic: runtime error: invalid memory address <nil>"]);
    expect(code.textContent).not.toMatch(/\n/);
  });
  it("renders an unclosed fence as code to the end", () => {
    const c = dom(["*Root Cause*", "x", "", "*Evidence*", "```", "stranded", "*kept*"].join("\n"));
    expect(c.querySelector("pre.rca-code")).toHaveTextContent("stranded*kept*");
  });
});

describe("<Rca> on text that is not the template", () => {
  it("renders plainly, every character, nothing restructured", () => {
    const raw = "The api-gateway pods are restarting.\n*This is the important part.*\nNothing else.";
    const c = dom(raw);
    expect(c.querySelector(".prose > p.prose-text")).toBeInTheDocument();
    expect(c).toHaveTextContent("*This is the important part.*");
    expect(c.querySelector("table, strong, em, code")).toBeNull();
    expect(c.textContent).toBe(raw);
  });
  it("keeps its paragraphs and interprets nothing", () => {
    const c = dom("It broke.\n*Badly.*\n\nA second paragraph with _underscores_ in it.");
    expect([...c.querySelectorAll("p.prose-text")].map((p) => p.textContent)).toEqual(["It broke.\n*Badly.*", "A second paragraph with _underscores_ in it."]);
    expect(c.querySelector("strong, em, code")).toBeNull();
  });
  it("renders empty and whitespace-only analyses without throwing", () => {
    for (const raw of ["", "   \n\n  ", "\n"]) expect(() => dom(raw)).not.toThrow();
  });
});

// The RCA is model output built from log lines anyone's workload can print. Every position the
// parser routes text through must show it as text and build nothing from it.
const HOSTILE = [`<img src=x onerror="alert(1)">`, "</section>", "&lt;b&gt;", "[x](javascript:alert(1))"];
const count = (c: HTMLElement, h: string) => c.textContent!.split(h).length - 1;
const noMarkup = (c: HTMLElement) => {
  expect(c.querySelector("img, script, b")).toBeNull();
  expect(c.querySelector("a")).toBeNull();
  expect(c.querySelectorAll("section.rca-sec").length).toBeLessThanOrEqual(6);
};

describe("<Rca> never builds markup from the text", () => {
  it.each(HOSTILE)("%s, in every position of a parsed RCA", (h) => {
    const c = dom([
      `*Severity ${h}:* ${h}`, "",
      "*Root Cause*", h, "",
      "*Evidence*", `• ${h} — ${h}`, "",
      `*Ruled Out ${h}*`, `• ${h}`, `• a code span: \`${h}\``, "",
      "*Impact if Unresolved*", "```", h, "```",
    ].join("\n"));
    noMarkup(c);
    expect(count(c, h)).toBe(9);
    expect(c.querySelectorAll("section.rca-sec")).toHaveLength(4);
    expect(c.querySelector("[onerror]")).toBeNull();
  });
  it.each(HOSTILE)("%s, in a refused (non-template) RCA", (h) => {
    const c = dom(`${h}\njust one line of prose`);
    noMarkup(c);
    expect(c.textContent).toBe(`${h}\njust one line of prose`);
  });
  it("renders every character of a body that is not the template", () => {
    const raw = "*Not* a template\n```\nunclosed `fence`\n• still text _here_\n\nOK <b>b</b>";
    expect(dom(raw).textContent!.replace(/\s/g, "")).toBe(raw.replace(/\s/g, ""));
  });
  // Wall time under load is not the test's business: it has its own, generous, limit.
  it("parses a 200 KB RCA in linear time", { timeout: 60_000 }, () => {
    const filler = "• a finding that is long enough to count — _k8s_describe_pod_ `ns/pod-0123456789`\n";
    const text = (bytes: number) => `*Root Cause*\nx\n\n*Evidence*\n${filler.repeat(Math.ceil(bytes / filler.length))}`;
    // Wall time depends on the machine's load; the ratio between a tenth of the text and the whole
    // does not. Linear is about 10, quadratic about 100; best of three drops a stall.
    const best = (raw: string) => Math.min(...[0, 1, 2].map(() => { const t = performance.now(); parseRca(raw); return performance.now() - t; }));
    const raw = text(200_000);
    expect(raw.length).toBeGreaterThanOrEqual(200_000);
    expect(parseRca(raw)).not.toBeNull();
    expect(best(raw) / Math.max(best(text(20_000)), 0.05)).toBeLessThan(40);
  });
  it("renders a 200 KB RCA", { timeout: 60_000 }, () => {
    const filler = "• a finding that is long enough to count — _k8s_describe_pod_ `ns/pod-0123456789`\n";
    expect(() => dom(`*Root Cause*\nx\n\n*Evidence*\n${filler.repeat(Math.ceil(200_000 / filler.length))}`)).not.toThrow();
  });
});
