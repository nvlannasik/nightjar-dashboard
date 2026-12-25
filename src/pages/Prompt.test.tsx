import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOW, openCount } from "../test/fixtures";
import { agentPrompt, skillBig, skills } from "../test/agent";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";

const scrolled: (string | null)[] = [];
Element.prototype.scrollIntoView = function (this: Element) { scrolled.push(this.id); };
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); scrolled.length = 0; });

const api = (answer: () => Response = () => json(200, agentPrompt), role: "admin" | "developer" | "read_only" = "developer") =>
  mockApi({
    "GET /auth/me": () => json(200, meOf({ role })),
    "GET /incidents/open-count": () => json(200, openCount),
    "GET /agent/prompt": answer,
  });
const open = async (path = "/prompt") => {
  const router = renderApp(path);
  await screen.findByRole("heading", { level: 1, name: "The rules" });
  return router;
};
const head = () => within(document.querySelector<HTMLElement>(".nj-pagehead")!);
const doc = () => document.querySelector<HTMLElement>(".nj-doc")!;
const aside = () => within(screen.getByRole("complementary", { name: "About the rules" }));

describe("the rules", () => {
  it("say that they are the text the running process sends", async () => {
    api();
    await open();
    expect(document.title).toBe("The rules · Nightjar");
    expect(document.querySelector(".nj-scene__lede")).toHaveTextContent("The text the running process sends as the system prompt of every investigation, as it holds it now.");
  });
  it("are read as a document: headings, lists, a fence that keeps its comment, no markup from the text", async () => {
    api();
    await open();
    expect(within(doc()).getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Scope of Work", "Evidence and Reasoning Rules", "Loki", "Prometheus", "Execution & Remediation", "Safety Guidelines", "Output"]);
    expect(within(doc()).getByRole("heading", { level: 3, name: "Reading time" })).toBeInTheDocument();
    expect(doc()).toHaveTextContent("# a comment in a fence is not a heading");
    expect(doc().querySelector("pre")).toHaveTextContent('{namespace="shop", app="checkout-gateway"} |= "error"');
  });
  it("say what they hold in the pane, in the data's figures", async () => {
    api();
    await open();
    expect(aside().getByText("Lines").nextElementSibling).toHaveTextContent("38");
    expect(aside().getByText("Characters").nextElementSibling).toHaveTextContent("1,062");
    expect(aside().getByText("Tokens").nextElementSibling).toHaveTextContent("about 8,140");
  });
  it("list their parts in the pane, each a hash link to its own heading", async () => {
    api();
    await open();
    const links = within(aside().getByRole("navigation")).getAllByRole<HTMLAnchorElement>("link");
    expect(links.map((a) => [a.textContent, a.hash])).toEqual([
      ["Scope of Work", "#md-scope-of-work"], ["Evidence and Reasoning Rules", "#md-evidence-and-reasoning-rules"], ["Loki", "#md-loki"],
      ["Prometheus", "#md-prometheus"], ["Execution & Remediation", "#md-execution-remediation"], ["Safety Guidelines", "#md-safety-guidelines"], ["Output", "#md-output"],
    ]);
    for (const a of links) expect(document.getElementById(a.hash.slice(1))!.tagName).toBe("H2");
  });
  it("a link of the pane lands on its heading and keeps the page", async () => {
    api();
    const router = await open();
    await userEvent.click(aside().getByRole("link", { name: "Prometheus" }));
    expect(scrolled).toContain("md-prometheus");
    expect(router.state.location.pathname).toBe("/prompt");
    expect(router.state.location.hash).toBe("#md-prometheus");
    expect(doc()).toBeInTheDocument();
  });
  it("an address with a hash, from the context's chip, scrolls to that part once the text is there", async () => {
    api();
    await open("/prompt#md-loki");
    expect(scrolled).toContain("md-loki");
  });
  it("a part that is not in the text does nothing", async () => {
    api();
    await open("/prompt#md-nothing-here");
    expect(scrolled).toEqual([]);
  });
  it("have a crumb back to the Context, and are under Context in the rail", async () => {
    api();
    await open();
    expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toHaveTextContent("Context/The rules");
    expect(within(screen.getByRole("navigation", { name: "Breadcrumb" })).getByRole("link", { name: "Context" })).toHaveAttribute("href", "/context");
    expect(within(screen.getByRole("navigation", { name: "Agent" })).getByRole("link", { name: "Context" })).toHaveAttribute("aria-current", "page");
  });
  it("a read that failed says so", async () => {
    api(() => apiError(503, "unavailable", "x"));
    renderApp("/prompt");
    expect(await screen.findByText("The rules could not be read")).toBeInTheDocument();
  });
  it("a reader gets the page that says so, and no request is sent", async () => {
    const seen = api(() => json(200, agentPrompt), "read_only");
    renderApp("/prompt");
    expect(await screen.findByText(/^Only developers and admins can open/)).toBeInTheDocument();
    expect(seen.filter((s) => s.path.startsWith("/agent"))).toEqual([]);
  });
});

describe("Copy", () => {
  const clipboard = (writeText: (t: string) => Promise<void>) => vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
  it("copies the exact text, says Copied and announces it", async () => {
    api();
    const write = vi.fn(async () => {});
    clipboard(write);
    await open();
    await act(async () => { head().getByRole("button", { name: "Copy" }).click(); });
    expect(write).toHaveBeenCalledWith(agentPrompt.body);
    expect(head().getByRole("button", { name: "Copied" })).toBeInTheDocument();
    expect(screen.getAllByRole("status").some((s) => s.textContent === "Copied")).toBe(true);
  });
  it("a copy that is refused does not say Copied", async () => {
    api();
    clipboard(async () => { throw new Error("denied"); });
    await open();
    await act(async () => { head().getByRole("button", { name: "Copy" }).click(); });
    expect(head().getByRole("button", { name: "Could not copy" })).toBeInTheDocument();
    expect(screen.queryByText("Copied")).toBeNull();
  });
  it("with no clipboard there is no button", async () => {
    api();
    vi.stubGlobal("navigator", { ...navigator, clipboard: undefined });
    await open();
    expect(head().queryByRole("button", { name: "Copy" })).toBeNull();
  });
});

describe("a playbook", () => {
  const sk = (name: string, answer?: () => Response) =>
    mockApi({
      "GET /auth/me": () => json(200, meOf({ role: "developer" })),
      "GET /incidents/open-count": () => json(200, openCount),
      [`GET /agent/skills/${name}`]: answer ?? (() => (skills[name] ? json(200, skills[name]) : apiError(404, "not_found", "no such skill"))),
    });
  const openSkill = async (name: string) => {
    const router = renderApp(`/context/${name}`);
    await screen.findByRole("heading", { level: 1, name });
    return router;
  };
  const pane = () => within(screen.getByRole("complementary", { name: "About this playbook" }));
  it("is headed by its name and what it adds, with the pattern whole in the pane", async () => {
    sk("high-error-rate");
    await openSkill("high-error-rate");
    expect(document.title).toBe("high-error-rate · Nightjar");
    expect(document.querySelector(".nj-scene__lede")).toHaveTextContent("Follow failing requests from the service that alerts to the dependency that answers badly");
    expect(pane().getByText("Loaded for").nextElementSibling).toHaveTextContent("When this pattern matches, ignoring case");
    const pre = pane().getByText(skills["high-error-rate"]!.when, { selector: "pre" });
    expect(pre).toHaveAttribute("translate", "no");
    expect(pane().getByText("Characters").nextElementSibling).toHaveTextContent("4,870 of 8,000");
  });
  it("a playbook loaded by a kind of run says so in words, with no pattern box", async () => {
    sk("rca-format", () => json(200, { ...skills["rca-format"]!, when: "mode:postmortem" }));
    await openSkill("rca-format");
    expect(pane().getByText("Loaded for").nextElementSibling).toHaveTextContent("for a postmortem draft");
    expect(pane().queryByRole("region", { name: "The pattern" })).toBeNull();
  });
  it("a pattern of 26 lines is in a box that breaks after a bar, scrolls, can be focused and is named; the text is whole", async () => {
    const when = Array.from({ length: 80 }, (_, i) => `a-trigger-${i}`).join("|");
    sk("high-error-rate", () => json(200, { ...skills["high-error-rate"]!, when }));
    await openSkill("high-error-rate");
    const box = pane().getByRole("region", { name: "The pattern" });
    expect(box).toHaveAttribute("tabindex", "0");
    expect(box.textContent).toBe(when);
    expect(box.querySelectorAll("wbr")).toHaveLength(79);
    expect(box.previousSibling?.textContent ?? "").toContain("ignoring case");
  });
  it("says 'always' for one that is always carried, and shows no pattern", async () => {
    sk("house-rules");
    await openSkill("house-rules");
    expect(pane().getByText("Loaded for").nextElementSibling).toHaveTextContent("Always, in every investigation");
    expect(pane().getByText("Loaded for").nextElementSibling!.querySelector("pre")).toBeNull();
    expect(pane().getByText("Characters").nextElementSibling).toHaveTextContent("1,240 of 8,000");
  });
  it("is read as a document, with its code in a block that copies", async () => {
    sk("high-error-rate");
    await openSkill("high-error-rate");
    expect(doc().querySelectorAll("ol > li")).toHaveLength(3);
    expect(doc().querySelector("pre")).toHaveTextContent('max_over_time(container_memory_working_set_bytes{pod="X"}[1h])');
  });
  it("one of 7,000 characters with fences, tables and a heading twice is all there, and its pane lists the headings once each", async () => {
    sk("rca-format");
    await openSkill("rca-format");
    expect(skillBig.body.length).toBeGreaterThan(6900);
    expect(doc().querySelectorAll("table")).toHaveLength(20);
    expect(doc().querySelectorAll(".nj-code")).toHaveLength(20);
    const links = within(pane().getByRole("navigation")).getAllByRole<HTMLAnchorElement>("link");
    expect(links).toHaveLength(20);
    expect(new Set(links.map((a) => a.hash)).size).toBe(20);
    for (const a of links) expect(document.getElementById(a.hash.slice(1))).not.toBeNull();
  });
  it("the pattern is text, never markup", async () => {
    const s = { ...skills["high-error-rate"]!, when: "<b>x</b>|a*b*" };
    sk("high-error-rate", () => json(200, s));
    await openSkill("high-error-rate");
    expect(pane().getByText("<b>x</b>|a*b*", { selector: "pre" })).toBeInTheDocument();
    expect(pane().getByText("Loaded for").nextElementSibling!.querySelector("b")).toBeNull();
  });
  it("one that does not exist says so, with the way back, and the page keeps the rail", async () => {
    sk("nothing");
    renderApp("/context/nothing");
    expect(await screen.findByRole("heading", { level: 1, name: "There is no playbook of that name." })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the context" })).toHaveAttribute("href", "/context");
    expect(document.title).toBe("Playbook not found · Nightjar");
  });
  it("a name no playbook can have is answered without a request", async () => {
    const seen = sk("x");
    renderApp(`/context/${encodeURIComponent("a/b c?d")}`);
    expect(await screen.findByRole("heading", { level: 1, name: "There is no playbook of that name." })).toBeInTheDocument();
    expect(seen.filter((s) => s.path.startsWith("/agent"))).toEqual([]);
  });
  it("a name of 129 characters is not asked for either", async () => {
    const seen = sk("x");
    renderApp(`/context/${"a".repeat(129)}`);
    expect(await screen.findByRole("heading", { level: 1, name: "There is no playbook of that name." })).toBeInTheDocument();
    expect(seen.filter((s) => s.path.startsWith("/agent"))).toEqual([]);
  });
  it("a name of 128 characters is asked for, whole", async () => {
    const name = "a".repeat(128);
    const seen = sk(name, () => json(200, { ...skills["house-rules"]!, name }));
    await openSkill(name);
    expect(seen.some((s) => s.path === `/agent/skills/${name}`)).toBe(true);
  });
  it("a read that failed says so, with a retry", async () => {
    sk("high-error-rate", () => apiError(503, "unavailable", "x"));
    renderApp("/context/high-error-rate");
    expect(await screen.findByText("The playbook could not be read")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument());
  });
  it("another playbook shows nothing of the last", async () => {
    mockApi({
      "GET /auth/me": () => json(200, meOf({ role: "developer" })),
      "GET /incidents/open-count": () => json(200, openCount),
      "GET /agent/skills/house-rules": () => json(200, skills["house-rules"]),
      "GET /agent/skills/high-error-rate": () => json(200, skills["high-error-rate"]),
    });
    const router = await openSkill("house-rules");
    await act(async () => { await router.navigate("/context/high-error-rate"); });
    expect(await screen.findByRole("heading", { level: 1, name: "high-error-rate" })).toBeInTheDocument();
    expect(doc()).not.toHaveTextContent("Evidence before advice");
    expect(pane().getByText("Loaded for").nextElementSibling).not.toHaveTextContent("Always");
  });
});
