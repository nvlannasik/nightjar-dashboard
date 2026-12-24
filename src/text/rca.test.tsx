import { render, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { analysisOf } from "./RcaView";
import { Rca } from "../test/rca";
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

const doc = (c: HTMLElement) => [...c.querySelectorAll(".nj-doc")].map((d) => d.textContent).join("");
const secs = (c: HTMLElement) => [...c.querySelectorAll("section.nj-sec")].map((s) => s.querySelector("h2")!.textContent);

describe("<Rca> on a template RCA", () => {
  it("makes a paragraph of each blank-line-separated block, and keeps a single newline inside one", () => {
    const c = dom(["*Root Cause*", "The probe moved.", "", "The port did not.", "", "*Evidence*", "limit: 256Mi", "working set: 380Mi", "", "• a — b"].join("\n"));
    expect([...c.querySelectorAll(".nj-doc p")].map((p) => p.textContent)).toEqual(["The probe moved.", "The port did not.", "limit: 256Mi\nworking set: 380Mi"]);
  });
  it("gives each section its own heading, in the model's order, with Evidence and Ruled out after the rest", () => {
    expect(secs(dom(TEMPLATE))).toEqual(["Why it happens", "What to do", "If nothing is done", "As the agent rated it", "Evidence", "Ruled out"]);
  });
  it("the headings are the template's, and any other title is the model's own", () => {
    const c = dom(["*TL;DR*", "a", "", "*Impact if Unresolved*", "b", "", "*Recommended Actions*", "• c", "", "*Runbook*", "d", "", "*Root Cause*", "e", "", "*Evidence*", "f", "", "*Ruled Out*", "g", "", "*Blast Radius*", "h"].join("\n"));
    expect(secs(c)).toEqual(["In short", "If nothing is done", "What to do", "Runbook", "Why it happens", "Blast Radius", "Evidence", "Ruled out"]);
  });
  it("Evidence is a list: the finding, then its source small and muted at the end, with no table", () => {
    const c = dom(TEMPLATE);
    const evidence = within(c).getByRole("heading", { name: "Evidence" }).closest("section")!;
    expect(evidence.querySelector("table")).toBeNull();
    const items = [...evidence.querySelectorAll("li")];
    expect(items).toHaveLength(2);
    const source = items[0]!.querySelector(".nj-muted")!;
    expect(source.querySelector("em")).toHaveTextContent("k8s_list_pods");
    expect(source.querySelector("code")).toHaveTextContent("prod/api-gateway");
    expect(items[0]!.querySelector("b")).toBeNull();
    expect(evidence.querySelector(".nj-doc")).toHaveClass("nj-doc--compact");
  });
  it("What to do is a numbered list whose first half, the horizon, is bold", () => {
    const c = dom(TEMPLATE);
    const items = [...within(c).getByRole("heading", { name: "What to do" }).closest("section")!.querySelectorAll("ol > li")];
    expect(items.map((li) => li.querySelector("b")!.textContent)).toEqual(["Immediate:", "Short-term:", "Long-term:"]);
    expect(items[0]).toHaveTextContent("raise resources.limits.memory to 512Mi");
  });
  it("Why it happens is a chain of claims with the source under each, and no Symptom or Because", () => {
    const text = ["*TL;DR*", "x", "", "*Root Cause*",
      "1. *Symptom:* the container is killed at its limit — _k8s_describe_pod_ `shop/orders-api`",
      `2. *Because:* ${"the cache grows without a bound after revision fourteen, ".repeat(4)}— _prometheus_query_range_ \`container_memory_working_set_bytes\``.replace(/\\`/g, "`"),
      "3. *Because:* nothing evicts"].join("\n");
    const c = dom(text);
    const chain = within(c).getByRole("heading", { name: "Why it happens" }).closest("section")!.querySelector("ol.nj-chain")!;
    const li = [...chain.querySelectorAll("li")];
    expect(li).toHaveLength(3);
    expect(li[0]!.querySelector("b")).toHaveTextContent(/^The container is killed at its limit$/);
    expect(li[0]!.querySelector("small")).toHaveTextContent("k8s_describe_pod shop/orders-api");
    expect(chain.textContent).not.toMatch(/Symptom|Because/);
    expect(li[1]).toHaveAttribute("data-long");
    expect(li[0]).not.toHaveAttribute("data-long");
    expect(li[2]!.querySelector("small")).toBeNull();
    expect(li[2]).toHaveTextContent("Nothing evicts");
  });
  it("a step with no label keeps its claim and its source", () => {
    const c = dom(["*TL;DR*", "x", "", "*Root Cause*", "1. The pod is killed — _k8s_describe_pod_ `shop/a`", "2. It restarts — _k8s_list_pods_ `shop`"].join("\n"));
    const li = [...c.querySelectorAll("ol.nj-chain li")];
    expect(li.map((x) => x.querySelector("b")!.textContent)).toEqual(["The pod is killed", "It restarts"]);
    expect(li[1]!.querySelector("small")).toHaveTextContent("k8s_list_pods shop");
  });
  it("only Symptom and Because are dropped: a hypothesis says so, and both halves of a short claim stay", () => {
    const c = dom(["*Root Cause*",
      "1. *Symptom:* the pods restart — _k8s_list_pods_ `shop`",
      "2. *Because (hypothesis):* the order cache never evicts",
      "3. *Hypothesis:* a leak in 1.9.0 — _git_history_ `orders-api`",
      "4. *Unconfirmed:* the node is short of memory",
      "5. OOM kill — exit code 137 on both pods — _k8s_describe_pod_ `shop/orders-api`",
      "", "*Evidence*", "• a — b"].join("\n"));
    const li = [...c.querySelectorAll("ol.nj-chain li")].map((x) => x.querySelector("b")!.textContent);
    expect(li).toEqual(["The pods restart", "Because (hypothesis): the order cache never evicts", "Hypothesis: a leak in 1.9.0", "Unconfirmed: the node is short of memory", "OOM kill — exit code 137 on both pods"]);
    expect(c.querySelectorAll(".nj-chain li")[4]!.querySelector("small")).toHaveTextContent("k8s_describe_pod shop/orders-api");
  });
  it("the sentence before the steps stands above the chain, and the template's last line under it, as paragraphs of their own", () => {
    const c = dom(["*Root Cause*", "The checkout slowed down after the rollout.", "1. *Symptom:* a", "2. *Because:* b — _tool_ `x`",
      "⛔ *Not visible from here:* which request fills the cache", "", "*Evidence*", "• a — b"].join("\n"));
    const sec = within(c).getByRole("heading", { name: "Why it happens" }).closest("section")!;
    expect(sec.textContent).toContain("The checkout slowed down after the rollout.");
    const chain = sec.querySelector(".nj-chain")!;
    expect(chain.previousElementSibling).toHaveTextContent("The checkout slowed down after the rollout.");
    expect(chain.nextElementSibling).toHaveTextContent("⛔ Not visible from here: which request fills the cache");
    expect(chain.querySelector("li:last-child small")!.textContent).not.toContain("Not visible");
  });
  it("a claim whose label was dropped begins with a capital, unless it begins with code", () => {
    const c = dom(["*Root Cause*", "1. *Symptom:* the pods restart", "2. *Because:* `orders-api` is killed", "", "*Evidence*", "• a — b"].join("\n"));
    expect([...c.querySelectorAll(".nj-chain b")].map((b) => b.textContent)).toEqual(["The pods restart", "orders-api is killed"]);
  });
  it("a cause of bullets is a list, not a chain", () => {
    const c = dom(["*Root Cause*", "• the pods restart — the kernel kills them", "• the cache grows", "", "*Evidence*", "• a — b"].join("\n"));
    expect(c.querySelector(".nj-chain")).toBeNull();
    expect(within(c).getByRole("heading", { name: "Why it happens" }).closest("section")!.querySelectorAll("ul > li")).toHaveLength(2);
  });
  it("the separators stay: a label keeps its colon, a claim and its reason keep a dash", () => {
    const c = dom(TEMPLATE);
    expect(within(c).getByRole("heading", { name: "What to do" }).closest("section")).toHaveTextContent("Immediate: raise resources.limits.memory to 512Mi");
    expect(within(c).getByRole("heading", { name: "Ruled out" }).closest("section")).toHaveTextContent("Node memory pressure — no node reported MemoryPressure in the window");
  });
  it("a text in the model's own order keeps its spaces and its breaks", () => {
    const c = dom(["*Root Cause*", "x", "", "*Runbook*", "1. step", "   indented line", "", "*Evidence*", "• a — b"].join("\n"));
    expect(c.querySelector(".nj-doc--model p")).toBeInTheDocument();
  });
  it.each([
    ["bold labels", "*Root Cause*\n1. *Symptom:* checkout is slow — _prom_ `rate(x[5m])`\n2. *Because:* the cache grows — _loki_ `{a=\"b\"}`"],
    ["a lead and a tail", "*Root Cause*\nIt began after the rollout.\n1. *Symptom:* slow\n2. *Because (hypothesis):* a leak\n⛔ *Not visible from here:* the request mix"],
    ["wrapped steps", "*Root Cause*\n1. *Symptom:* the pods restart\n   and are killed again\n2. *Because:* the limit is low"],
    ["plain labels", "*Root Cause*\n1. Symptom: slow checkout\n2. Because: low limit — _k8s_ `shop`"],
    ["a short claim", "*Root Cause*\n1. OOM kill — exit code 137 on both pods\n2. restarts — _k8s_ `shop`"],
    ["hypothesis labels", "*Root Cause*\n1. *Hypothesis:* the cache never evicts\n2. *Unconfirmed:* the node is short"],
    ["numbers inside", "*Root Cause*\n1. *Symptom:* exit code 137, 6 restarts in 40 minutes\n2. *Because:* limit 256Mi, peak 251Mi"],
    ["bullets", "*Root Cause*\n• the pods restart\n• the cache grows — _loki_"],
    ["prose", "*Root Cause*\nThe probe moved. The port did not."],
    ["blank lines between steps", "*Root Cause*\n1. *Symptom:* slow\n\n2. *Because:* the cache grows\n\n3. *Because:* no eviction"],
    ["a wrapped line that opens with a dash", "*Root Cause*\n1. *Symptom:* slow\n2. *Because:* the cache grows\n— _k8s_events_ `orders-api`\n3. *Because:* no eviction"],
    ["emoji marks", "*📍 Root Cause*\n1. *Symptom:* slow ⚠️\n⛔ *Not visible from here:* x"],
  ])("every word of the cause (%s) is on the page, but for the two labels, the marks and the step numbers", (_n, cause) => {
    const text = `${cause.replace(/\\n/g, "\n")}\n\n*Evidence*\n• a — b`.replace(/\\"/g, '"');
    // the text of every node, a space between two: block elements are not words run together
    const nodes: string[] = [];
    const walk = document.createTreeWalker(dom(text), NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) nodes.push(n.textContent!);
    const page = nodes.join(" ").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ");
    const section = text.split("*Evidence*")[0]!;
    const words = section.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").split(" ").filter((w) => w && !/^\d{1,2}$/.test(w) && w !== "root" && w !== "cause");
    // the two labels are the only words allowed to go (once each, as many times as a step has one)
    const dropped = new Set(["symptom", "because"]);
    for (const w of words) if (!dropped.has(w)) expect(` ${page} `.includes(` ${w} `), `"${w}" is missing`).toBe(true);
  });
  it("blank lines between the steps do not end the chain; a dash that opens a wrapped line stays in its step", () => {
    const c = dom(["*Root Cause*", "1. *Symptom:* slow", "", "2. *Because:* the cache grows", "— _k8s_events_ `orders-api`", "", "3. *Because:* no eviction", "", "A closing remark.", "", "*Evidence*", "• a — b"].join("\n"));
    expect(c.querySelectorAll("ol.nj-chain > li")).toHaveLength(3);
    expect(c.querySelectorAll(".nj-chain li")[1]).toHaveTextContent("orders-api");
    expect(c.querySelector(".nj-chain")!.nextElementSibling).toHaveTextContent("A closing remark.");
  });
  it("an emoji code ends the steps like a pictograph", () => {
    const c = dom(["*Root Cause*", "1. *Symptom:* slow", ":no_entry: *Not visible from here:* x", "", "*Evidence*", "• a — b"].join("\n"));
    expect(c.querySelectorAll(".nj-chain li")).toHaveLength(1);
    expect(c.querySelector(".nj-chain")!.nextElementSibling).toHaveTextContent(":no_entry:");
  });
  it("a cause that is not steps is text", () => {
    const c = dom(["*Root Cause*", "The probe moved.", "", "*Evidence*", "• a — b"].join("\n"));
    expect(c.querySelector(".nj-chain")).toBeNull();
    expect(within(c).getByRole("heading", { name: "Why it happens" }).closest("section")).toHaveTextContent("The probe moved.");
  });
  it("shows the model's fields and a one-line verdict section as one list, last of the analysis", () => {
    const c = dom(TEMPLATE);
    const kv = c.querySelector("dl.nj-kv")!;
    expect(kv).toHaveTextContent("SeverityCritical");
    expect(kv).toHaveTextContent("ConfidenceHigh — three independent signals agree.");
    const c2 = dom(["*Root Cause*", "x", "", "*Evidence*", "• a — b", "", "*Confidence*", "High, three signals agree."].join("\n"));
    expect(c2.querySelector("dl.nj-kv")).toHaveTextContent("ConfidenceHigh, three signals agree.");
    expect(within(c2).queryByRole("heading", { name: "Confidence" })).toBeNull();
  });
  it("#rca lands on the cause, or the first section; no two sections share an id, and none takes a page's own", () => {
    const ids = (t: string) => [...dom(t).querySelectorAll("section.nj-sec")].map((s) => s.id);
    expect(ids(TEMPLATE)).toContain("rca");
    expect(dom(TEMPLATE).querySelector("#rca h2")).toHaveTextContent("Why it happens");
    const taken = ids(["*Changes*", "a", "", "*Changes*", "b", "", "*Usage*", "c"].join("\n"));
    expect(new Set(taken).size).toBe(taken.length);
    expect(taken.filter((i) => ["changes", "usage"].includes(i))).toEqual([]);
  });
  it("counts what a section lists, and the numbered steps of one with code in it", () => {
    const parts = analysisOf(TEMPLATE).parts;
    expect(parts.find((p) => p.title === "Evidence")!.count).toBe("2");
    expect(parts.find((p) => p.title === "What to do")!.count).toBe("3");
    expect(analysisOf(["*Runbook*", "1. *Verify:* a", "```", "k get pods", "```", "2. *Fix:* b", "", "*Evidence*", "• a"].join("\n")).parts.find((p) => p.title === "Runbook")!.count).toBe("2 steps");
  });
  it("its lede is the first sentence of the TL;DR, cut at 240 characters; without one, of the first section", () => {
    expect(analysisOf(["*TL;DR*", "`shop/orders-api` is killed every few minutes. Raise the limit.", "", "*Evidence*", "• a"].join("\n")).lede).toBe("shop/orders-api is killed every few minutes.");
    expect(analysisOf(["*TL;DR*", "word ".repeat(100), "", "*Evidence*", "• a"].join("\n")).lede.length).toBeLessThanOrEqual(240);
    expect(analysisOf(["*Root Cause*", "The probe moved. More.", "", "*Evidence*", "• a"].join("\n")).lede).toBe("The probe moved.");
    expect(analysisOf("It broke. Badly.").lede).toBe("It broke.");
  });
  it("uses a fixed, small tag vocabulary", () => {
    const tags = new Set([...dom(TEMPLATE).querySelectorAll("*")].map((e) => e.tagName.toLowerCase()));
    const allowed = new Set(["div", "section", "header", "h2", "dl", "dt", "dd", "p", "ul", "ol", "li", "pre", "code", "strong", "em", "b", "small", "span", "button", "svg", "path", "rect", "circle", "line"]);
    for (const t of tags) expect(allowed.has(t), `unexpected <${t}>`).toBe(true);
  });
});

describe("<Rca> on a code fence", () => {
  it("shows fenced text verbatim, with no emphasis and its brackets as text, under a Copy button", () => {
    const c = dom(FENCED);
    const pre = c.querySelector(".nj-code pre")!;
    expect(pre).toHaveAttribute("translate", "no");
    expect(pre).toHaveTextContent("*not a heading*");
    expect(pre).toHaveTextContent("invalid memory address <nil>");
    expect(pre.querySelector("strong, nil")).toBeNull();
    expect(pre.textContent).toBe("• not a bullet\n*not a heading*\npanic: runtime error: invalid memory address <nil>");
  });
  it("renders an unclosed fence as code to the end", () => {
    const c = dom(["*Root Cause*", "x", "", "*Evidence*", "```", "stranded", "*kept*"].join("\n"));
    expect(c.querySelector(".nj-code pre")).toHaveTextContent("stranded *kept*");
  });
});

describe("<Rca> on text that is not the template", () => {
  it("renders plainly, every character, nothing restructured", () => {
    const raw = "The api-gateway pods are restarting.\n*This is the important part.*\nNothing else.";
    const c = dom(raw);
    expect(c.querySelector(".nj-doc > p")).toBeInTheDocument();
    expect(c).toHaveTextContent("*This is the important part.*");
    expect(c.querySelector("table, strong, em, code")).toBeNull();
    expect(doc(c)).toBe(raw);
  });
  it("keeps its paragraphs and interprets nothing", () => {
    const c = dom("It broke.\n*Badly.*\n\nA second paragraph with _underscores_ in it.");
    expect([...c.querySelectorAll(".nj-doc p")].map((p) => p.textContent)).toEqual(["It broke.\n*Badly.*", "A second paragraph with _underscores_ in it."]);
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
  expect(c.querySelectorAll("section.nj-sec").length).toBeLessThanOrEqual(6);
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
    expect(c.querySelectorAll("section.nj-sec")).toHaveLength(5);
    expect(c.querySelector("[onerror]")).toBeNull();
  });
  it.each(HOSTILE)("%s, in a refused (non-template) RCA", (h) => {
    const c = dom(`${h}\njust one line of prose`);
    noMarkup(c);
    expect(doc(c)).toBe(`${h}\njust one line of prose`);
  });
  it("renders every character of a body that is not the template", () => {
    const raw = "*Not* a template\n```\nunclosed `fence`\n• still text _here_\n\nOK <b>b</b>";
    expect(doc(dom(raw)).replace(/\s/g, "")).toBe(raw.replace(/\s/g, ""));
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
