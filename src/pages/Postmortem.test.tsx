import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOW, openCount, postmortem } from "../test/fixtures";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const api = (answer: () => Response = () => json(200, postmortem)) =>
  mockApi({
    "GET /auth/me": () => json(200, meOf()),
    "GET /incidents/112/postmortem": answer,
    "GET /incidents/open-count": () => json(200, openCount),
  });
const open = async (path = "/incidents/112/postmortem") => {
  const router = renderApp(path);
  await screen.findByRole("heading", { level: 1, name: "Postmortem draft" });
  return router;
};

describe("the draft", () => {
  it("names the incident, who asked, when and with which backend, and says it is a draft", async () => {
    api();
    await open();
    expect(document.title).toBe("Postmortem draft · Nightjar");
    expect(screen.getByText("Incident #112")).toBeInTheDocument();
    const meta = document.querySelector(".title-meta .meta")!;
    expect(meta).toHaveTextContent("Generated 3m ago by Alice Example U0AAAA111 · backend heavy-a");
    expect(screen.getByText(/Review before sharing\./)).toBeInTheDocument();
  });
  it("links back to the list and to the incident", async () => {
    api();
    await open();
    expect(screen.getByRole("link", { name: "← All postmortems" })).toHaveAttribute("href", "/postmortems");
    expect(screen.getByRole("link", { name: "← Incident #112" })).toHaveAttribute("href", "/incidents/112");
  });
  it("renders the markdown inside the element the Timeline rule keys on, as text", async () => {
    api();
    await open();
    expect(screen.getByRole("heading", { level: 2, name: "Draft" })).toHaveClass("sr-only");
    const doc = document.querySelector(".pm-doc")!;
    expect(doc.querySelector(".md")).not.toBeNull();
    expect(within(doc as HTMLElement).getByText("Bound the cache")).toBeInTheDocument();
    expect(within(doc as HTMLElement).getByText(/keeps recent orders in memory/)).toBeInTheDocument();
  });
  it("a draft nobody asked for was written by the agent itself; no backend reads 'unknown'", async () => {
    api(() => json(200, { ...postmortem, requested_by: null, backend: null }));
    await open();
    expect(document.querySelector(".title-meta .meta")).toHaveTextContent("Generated 3m ago, automatically · backend unknown");
  });
  it("a person without a name shows the id", async () => {
    api(() => json(200, { ...postmortem, requested_by: { id: "U0BBBB222", name: null } }));
    await open();
    expect(document.querySelector(".title-meta .meta")).toHaveTextContent("by U0BBBB222 ·");
  });
});

describe("Download Markdown", () => {
  it("saves postmortem-<id>.md with the draft's exact markdown, from a Blob URL", async () => {
    api();
    const blobs: Blob[] = [];
    const create = vi.fn((b: Blob) => { blobs.push(b); return "blob:mock-1"; });
    const revoke = vi.fn();
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }));
    const saved: { name: string; href: string }[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { saved.push({ name: this.download, href: this.href }); });
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Download Markdown" }));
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
    await screen.findByRole("heading", { level: 1, name: "Postmortem draft" });
    expect(router.state.location.pathname).toBe("/incidents/42/postmortem");
  });
  it("the old download address keeps the query and the hash", async () => {
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /incidents/42/postmortem": () => json(200, { ...postmortem, incident_id: 42 }),
      "GET /incidents/open-count": () => json(200, openCount),
    });
    const router = renderApp("/incidents/42/postmortem.md?x=1#summary");
    await screen.findByRole("heading", { level: 1, name: "Postmortem draft" });
    expect(router.state.location.pathname + router.state.location.search + router.state.location.hash).toBe("/incidents/42/postmortem?x=1#summary");
  });
  it("no draft says so and how to ask for one in Slack", async () => {
    api(() => apiError(404, "not_found", "no draft"));
    renderApp("/incidents/112/postmortem");
    expect(await screen.findByRole("heading", { level: 1, name: "No postmortem draft yet" })).toBeInTheDocument();
    expect(document.title).toBe("No postmortem draft yet · Nightjar");
    expect(screen.getByText(/@agent postmortem/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Incident #112" })).toHaveAttribute("href", "/incidents/112");
    expect(screen.getByRole("link", { name: "All postmortems" })).toHaveAttribute("href", "/postmortems");
  });
  it.each(["abc", "0", "-3", "1e3", "007", "4.5", "99999999999999999999"])("the id %s shows the not-found text and asks nothing", async (id) => {
    const seen = api();
    renderApp(`/incidents/${id}/postmortem`);
    expect(await screen.findByRole("heading", { level: 1, name: "No postmortem draft yet" })).toBeInTheDocument();
    expect(seen.some((s) => s.path.includes("postmortem"))).toBe(false);
  });
  it("a failed read says so instead of 'no draft yet'", async () => {
    api(() => apiError(503, "unavailable", "down"));
    renderApp("/incidents/112/postmortem");
    expect(await screen.findByText("Could not load this.")).toBeInTheDocument();
    expect(screen.queryByText("No postmortem draft yet")).toBeNull();
  });
});
