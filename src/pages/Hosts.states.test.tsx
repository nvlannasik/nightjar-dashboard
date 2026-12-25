import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { json, meOf, mockApi, renderApp } from "../test/harness";
import { allRead, k8sNotRead, noHostRows, notInRegistry, oldSnapshot } from "../test/hostStates";

const api = (f: unknown) => mockApi({ "GET /auth/me": () => json(200, meOf()), "GET /hosts": () => json(200, f), "GET /incidents/open-count": () => json(200, { count: 0, capped: false }) });
const open = async () => {
  renderApp("/nodes");
  await screen.findByRole("heading", { level: 1 });
  await waitFor(() => expect(document.querySelector(".nj-fleet, .nj-scene--flat")).not.toBeNull());
};
const h1 = () => screen.getByRole("heading", { level: 1 });
const h2s = () => screen.getAllByRole("heading", { level: 2 }).map((x) => x.textContent);

describe("the fleet says fine only for what was read", () => {
  it.each([
    ["all read", allRead, "All three hosts are fine", ["Fine"]],
    ["no host rows", noHostRows, "No host is known to need a look, three were not fully read", ["Not fully read", "Not everything could be read"]],
    ["Kubernetes not read", k8sNotRead, "No host is known to need a look: dev did not answer", ["Not fully read"]],
    ["a snapshot 6 hours old", oldSnapshot, "One host needs a look", ["Needs a look", "Fine"]],
    ["a cluster not in the registry", notInRegistry, "No host is known to need a look: the agent has no connection to stg", ["Not fully read"]],
  ] as const)("%s", async (_n, make, head, h2) => {
    api(make());
    await open();
    expect(h1()).toHaveTextContent(head);
    expect(h2s().filter((t) => ["Needs a look", "Not fully read", "Fine"].includes(t!))).toEqual(h2.filter((t) => ["Needs a look", "Not fully read", "Fine"].includes(t)));
  });
  it("a cluster the agent has no registry entry for was never asked: no 'did not answer', no 'Try now'", async () => {
    api(notInRegistry());
    await open();
    expect(document.body.textContent).not.toMatch(/did not answer/);
    expect(screen.queryByRole("button", { name: "Try now" })).toBeNull();
    expect(screen.getByText(/The agent has no connection to stg\. The agent's reason: not in the agent's cluster registry/)).toBeInTheDocument();
  });
  it("a node whose pods were not read (no figure, no flag) is not fine", async () => {
    const f = allRead();
    f.clusters[0]!.cards[1]!.pods = null;
    api(f);
    await open();
    expect(h1()).toHaveTextContent("One of three hosts needs a look".replace("One of three hosts needs a look", "No host is known to need a look, one was not fully read"));
    expect(within(screen.getByRole("table", { name: "Hosts that were not fully read" })).getAllByRole("row")[1]).toHaveTextContent("What its pods use was not read.");
  });
  it("a host Kubernetes does not list says that once, not 'Kubernetes was not read' too", async () => {
    const f = allRead();
    const c = f.clusters[0]!.cards[1]!;
    c.k8s = null; c.pods = null;
    c.flags = [{ text: "not a node of this cluster", tone: "warning" }];
    api(f);
    await open();
    const row = within(screen.getByRole("table", { name: "Hosts that need a look" })).getAllByRole("row")[1]!;
    expect(row).toHaveTextContent("Kubernetes does not list it as a node of this cluster.");
    expect(row).not.toHaveTextContent("Kubernetes was not read");
  });
  it("with the host rows unread a cordoned node still says there is no report", async () => {
    const f = noHostRows();
    f.clusters[0]!.cards[1]!.flags = [{ text: "cordoned", tone: "warning" }];
    api(f);
    await open();
    expect(within(screen.getByRole("table", { name: "Hosts that need a look" })).getAllByRole("row")[1]).toHaveTextContent("No report.");
  });
  it("says what is missing in What to know", async () => {
    api(noHostRows());
    await open();
    expect(within(screen.getByRole("table", { name: "Hosts that were not fully read" })).getAllByRole("row")[1]).toHaveTextContent("No report.");
  });
  it("Kubernetes not read is said beside the report that was read", async () => {
    api(k8sNotRead());
    await open();
    expect(within(screen.getByRole("table", { name: "Hosts that were not fully read" })).getAllByRole("row")[1]).toHaveTextContent("Kubernetes was not read.");
  });
});
