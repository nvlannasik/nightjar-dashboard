import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOW, openCount, postmortem } from "../test/fixtures";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";

const scrolled: (string | null)[] = [];
Element.prototype.scrollIntoView = function (this: Element) { scrolled.push(this.id); };
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); scrolled.length = 0; });

const api = (answer: () => Response = () => json(200, postmortem)) =>
  mockApi({
    "GET /auth/me": () => json(200, meOf()),
    "GET /incidents/112/postmortem": answer,
    "GET /incidents/open-count": () => json(200, openCount),
  });
const TITLE = "Postmortem draft — KubernetesContainerOomKiller in shop (incident #112)";
const open = async (path = "/incidents/112/postmortem") => {
  const router = renderApp(path);
  await screen.findByRole("heading", { level: 1, name: TITLE });
  return router;
};
const doc = () => document.querySelector<HTMLElement>(".nj-doc")!;
const aside = () => screen.getByRole("complementary", { name: "About this draft" });

describe("the draft", () => {
  it("is headed by its own first # heading, which the text does not say again", async () => {
    api();
    await open();
    expect(document.title).toBe(`${TITLE} · Nightjar`);
    expect(screen.getAllByText(TITLE)).toHaveLength(1);
    expect(within(doc()).queryByText(TITLE)).toBeNull();
    expect(screen.getByText(/^A draft\. Times and durations come from the record, the story around them was written by the model\. Read it before you share it\.$/)).toBeInTheDocument();
  });
  it("without a # heading is headed 'Postmortem of incident #112'", async () => {
    api(() => json(200, { ...postmortem, markdown: "## Summary\n\nIt broke." }));
    renderApp("/incidents/112/postmortem");
    expect(await screen.findByRole("heading", { level: 1, name: "Postmortem of incident #112" })).toBeInTheDocument();
    expect(within(doc()).getByRole("heading", { level: 2, name: "Summary" })).toBeInTheDocument();
  });
  it("a # heading that is not the first thing is left in the text, and the page is headed by the incident", async () => {
    api(() => json(200, { ...postmortem, markdown: "## Summary\n\nIt broke.\n\n# Late title\n\nmore" }));
    renderApp("/incidents/112/postmortem");
    expect(await screen.findByRole("heading", { level: 1, name: "Postmortem of incident #112" })).toBeInTheDocument();
    expect(within(doc()).getByText("Late title")).toBeInTheDocument();
  });
  it("the crumbs lead to the list, the pane to the incident", async () => {
    api();
    await open();
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByRole("link", { name: "Postmortems" })).toHaveAttribute("href", "/postmortems");
    expect(within(crumbs).getByText("Incident #112")).toHaveAttribute("aria-current", "page");
    expect(within(aside()).getByRole("link", { name: "#112" })).toHaveAttribute("href", "/incidents/112");
  });
  it("reads the text as nj-doc: sections are h2, a nested list stays nested, the timeline is a table, steps stay a numbered list, a fence is code", async () => {
    api();
    await open();
    expect(within(doc()).getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Summary", "Impact", "Timeline", "Numbers", "Root cause", "What went well", "What went poorly", "Action items", "Sources"]);
    expect(doc().querySelector("li ul li")).toHaveTextContent("and its configuration had not changed");
    expect(doc().querySelector("ol")!.querySelectorAll("li")).toHaveLength(2);
    expect(within(doc()).getAllByRole("cell")).toHaveLength(6);
    expect(within(doc()).getByText(/^max_over_time\(/)).toBeInTheDocument();
    expect(within(doc()).getByText("Bound the cache")).toBeInTheDocument();
    expect(doc().querySelector(".md, .md-code")).toBeNull();
  });
  it("loses no word of the draft: every word of the markdown is on the page", async () => {
    api();
    await open();
    const page = document.body.textContent!;
    for (const w of postmortem.markdown.match(/[\p{L}\p{N}]{3,}/gu)!) expect(page).toContain(w);
  });
  it("shows a pipe table of a draft as a table", async () => {
    api(() => json(200, { ...postmortem, markdown: "# T\n\n## Timeline\n\n| Time | Event |\n|---|---|\n| 07:45Z | rollout |\n" }));
    renderApp("/incidents/112/postmortem");
    await screen.findByRole("heading", { level: 1, name: "T" });
    expect(within(doc()).getAllByRole("cell").map((c) => c.getAttribute("data-label"))).toEqual(["Time", "Event"]);
  });
  it("names when it was drafted, who asked, the backend and the incident in the pane", async () => {
    api();
    await open();
    const a = aside();
    expect(a.querySelector("dl")).toHaveTextContent("Drafted");
    expect(within(a).getByText("Alice Example")).toBeInTheDocument();
    expect(within(a).getByText("Asked for by")).toBeInTheDocument();
    expect(within(a).getByText("Written by").nextElementSibling).toHaveTextContent("heavy-a");
  });
  it("a draft nobody asked for says so; no backend reads 'unknown'; a person without a name shows the id", async () => {
    api(() => json(200, { ...postmortem, requested_by: null, backend: null }));
    await open();
    expect(within(aside()).getByText("Asked for by").nextElementSibling).toHaveTextContent("Nobody, the agent wrote it by itself");
    expect(within(aside()).getByText("Written by").nextElementSibling).toHaveTextContent("unknown");
  });
  it("a person Slack could not name is shown by the id", async () => {
    api(() => json(200, { ...postmortem, requested_by: { id: "U0BBBB222", name: null } }));
    await open();
    expect(within(aside()).getByText("Asked for by").nextElementSibling).toHaveTextContent("U0BBBB222");
  });
});

describe("On this page", () => {
  it("lists the h2 headings, each a hash link to its own id, and the ids are unique", async () => {
    api(() => json(200, { ...postmortem, markdown: "# T\n\n## Notes\n\na\n\n## Notes\n\nb\n\n### Deeper\n\n## What `went` well\n" }));
    renderApp("/incidents/112/postmortem");
    await screen.findByRole("heading", { level: 1, name: "T" });
    const nav = within(aside()).getByRole("navigation");
    const links = within(nav).getAllByRole<HTMLAnchorElement>("link");
    expect(links.map((a) => [a.textContent, a.hash])).toEqual([["Notes", "#md-notes"], ["Notes", "#md-notes-2"], ["What went well", "#md-what-went-well"]]);
    for (const a of links) expect(document.getElementById(a.hash.slice(1))!.tagName).toBe("H2");
    expect(new Set([...doc().querySelectorAll("[id]")].map((e) => e.id)).size).toBe(doc().querySelectorAll("[id]").length);
  });
  it("is not there when the draft has no heading", async () => {
    api(() => json(200, { ...postmortem, markdown: "# T\n\njust words" }));
    renderApp("/incidents/112/postmortem");
    await screen.findByRole("heading", { level: 1, name: "T" });
    expect(within(aside()).queryByRole("navigation")).toBeNull();
  });
  it("an address with a hash scrolls to that part once the draft is there", async () => {
    api();
    await open("/incidents/112/postmortem#md-sources");
    expect(scrolled).toContain("md-sources");
  });
});

describe("Copy Markdown", () => {
  const clipboard = (writeText: (t: string) => Promise<void>) => vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
  it("copies the exact markdown, says Copied for a moment and announces it", async () => {
    api();
    const write = vi.fn(async () => {});
    clipboard(write);
    await open();
    await act(async () => { screen.getByRole("button", { name: "Copy Markdown" }).click(); });
    expect(write).toHaveBeenCalledWith(postmortem.markdown);
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
    expect(screen.getAllByRole("status").some((s) => s.textContent === "Copied")).toBe(true);
  });
  it("a copy that is refused does not say Copied", async () => {
    api();
    clipboard(async () => { throw new Error("denied"); });
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Copy Markdown" }));
    expect(screen.queryByRole("button", { name: "Copied" })).toBeNull();
    expect(screen.getByRole("button", { name: "Could not copy" })).toBeInTheDocument();
    expect(screen.getAllByRole("status").some((s) => s.textContent === "Could not copy")).toBe(true);
  });
  it("with no clipboard the button is left out and Download is still there", async () => {
    api();
    vi.stubGlobal("navigator", { ...navigator, clipboard: undefined });
    await open();
    expect(screen.queryByRole("button", { name: /^Copy Markdown/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Download" })).toBeInTheDocument();
  });
});

describe("Download", () => {
  it("saves postmortem-<id>.md with the draft's exact markdown, from a Blob URL", async () => {
    api();
    const blobs: Blob[] = [];
    const create = vi.fn((b: Blob) => { blobs.push(b); return "blob:mock-1"; });
    const revoke = vi.fn();
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }));
    const saved: { name: string; href: string }[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { saved.push({ name: this.download, href: this.href }); });
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Download" }));
    expect(saved).toEqual([{ name: "postmortem-112.md", href: "blob:mock-1" }]);
    expect(blobs[0]!.type).toMatch(/^text\/markdown/);
    expect(await blobs[0]!.text()).toBe(postmortem.markdown);
    // Not at once: iOS Safari asks before it saves, and the URL has to outlive the question (see download.test).
    expect(revoke).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalledTimes(1);
  });
});

describe("old and wrong addresses", () => {
  it("/incidents/42/postmortem.md lands on the draft's page", async () => {
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /incidents/42/postmortem": () => json(200, { ...postmortem, incident_id: 42 }),
      "GET /incidents/open-count": () => json(200, openCount),
    });
    const router = renderApp("/incidents/42/postmortem.md");
    await screen.findByRole("heading", { level: 1, name: TITLE });
    expect(router.state.location.pathname).toBe("/incidents/42/postmortem");
  });
  it("the old download address keeps the query and the hash", async () => {
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /incidents/42/postmortem": () => json(200, { ...postmortem, incident_id: 42 }),
      "GET /incidents/open-count": () => json(200, openCount),
    });
    const router = renderApp("/incidents/42/postmortem.md?x=1#summary");
    await screen.findByRole("heading", { level: 1, name: TITLE });
    expect(router.state.location.pathname + router.state.location.search + router.state.location.hash).toBe("/incidents/42/postmortem?x=1#summary");
  });
  it("no draft says so, how one is made, and leads to the incident and the list", async () => {
    api(() => apiError(404, "not_found", "no draft"));
    renderApp("/incidents/112/postmortem");
    expect(await screen.findByRole("heading", { level: 1, name: "No postmortem draft yet" })).toBeInTheDocument();
    expect(document.title).toBe("No postmortem draft yet · Nightjar");
    expect(screen.getByText("@agent postmortem").tagName).toBe("CODE");
    expect(screen.getByRole("link", { name: "Incident #112" })).toHaveAttribute("href", "/incidents/112");
    expect(screen.getByRole("link", { name: "All postmortems" })).toHaveAttribute("href", "/postmortems");
    expect(screen.queryByRole("button", { name: "Download" })).toBeNull();
  });
  it.each(["abc", "0", "-3", "1e3", "007", "4.5", "99999999999999999999"])("the id %s shows the not-found text and asks nothing", async (id) => {
    const seen = api();
    renderApp(`/incidents/${id}/postmortem`);
    expect(await screen.findByRole("heading", { level: 1, name: "No postmortem draft yet" })).toBeInTheDocument();
    expect(screen.getByText(/There is nothing at this address\./)).toBeInTheDocument();
    expect(seen.some((s) => s.path.includes("postmortem"))).toBe(false);
  });
  it("a failed read says so instead of 'no draft yet'", async () => {
    api(() => apiError(503, "unavailable", "down"));
    renderApp("/incidents/112/postmortem");
    expect(await screen.findByText("The draft of incident #112 could not be read")).toBeInTheDocument();
    expect(screen.queryByText("No postmortem draft yet")).toBeNull();
  });
});
