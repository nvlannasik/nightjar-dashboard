import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LONG_NAME, inventoryBig, inventoryLong } from "../test/cluster";
import { clusterApi } from "../test/clusterApi";
import { json, renderApp } from "../test/harness";

const open = async (path: string, inv = inventoryBig) => {
  clusterApi({ inventory: () => json(200, inv) });
  renderApp(path);
  await screen.findByRole("table", { name: /^Workloads in/ });
};
const rows = () => within(screen.getByRole("table", { name: /^Workloads in/ })).getAllByRole("row").slice(1);
const names = () => [...document.querySelectorAll(".nj-names li")];
const units = (i: number) => [...document.querySelectorAll(".nj-stand > span")[i]!.children].map((u) => u.getAttribute("data-unit"));

describe("a namespace of 30 workloads", () => {
  it("the picture holds twelve, the ones that are not ready first, and says where the rest are", async () => {
    await open("/cluster?ns=batch");
    expect(names()).toHaveLength(12);
    const shown = names().map((li) => li.querySelector("b")!.textContent);
    expect(shown.slice(0, 4)).toEqual(["job-runner-12", "job-runner-20", "job-runner-26", "job-runner-29"]);
    expect(names().slice(0, 4).every((li) => li.getAttribute("data-tone") === "hot")).toBe(true);
    const more = screen.getByRole("link", { name: "18 more are ready" });
    expect(more).toHaveAttribute("href", "/cluster?ns=batch#workloads");
    expect(document.getElementById("workloads")).not.toBeNull();
  });

  it("a name under the picture, the card on the map and the link to the rest each bring the reader to a row of the table", async () => {
    await open("/cluster?ns=batch");
    const seen: string[] = [];
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (this: Element) { seen.push(this.id); });
    await userEvent.click(screen.getByRole("link", { name: "job-runner-12, 1 of 3" }));
    await waitFor(() => expect(seen).toContain("w-Deployment-job-runner-12"));
    await userEvent.click(screen.getByRole("link", { name: "18 more are ready" }));
    await waitFor(() => expect(seen).toContain("workloads"));
    await waitFor(() => expect(document.querySelector(".nj-map a.nj-node")).not.toBeNull());
    // the library's drag handler reads the pointer event's window, which user-event does not give it: a click is enough here
    fireEvent.click(document.querySelector<HTMLElement>(".nj-map a.nj-node[href*='job-runner-20']")!);
    await waitFor(() => expect(seen.at(-1)).toBe("w-Deployment-job-runner-20"));
  });

  it("the table has all 30, the ones that are not ready first", async () => {
    await open("/cluster?ns=batch");
    expect(rows()).toHaveLength(30);
    expect(rows().slice(0, 4).map((r) => r.querySelector("th")!.textContent)).toEqual(["job-runner-12Deployment", "job-runner-20Deployment", "job-runner-26Deployment", "job-runner-29Deployment"]);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("batch: 25 of 29 workloads are ready");
  });

  it("a block is one pod, and says so; a workload that wants none is an outline, not an empty column", async () => {
    await open("/cluster?ns=batch");
    expect(screen.getByText("one block is one pod")).toBeInTheDocument();
    const at = (name: string) => names().findIndex((li) => li.querySelector("b")!.textContent === name);
    expect(units(at("job-runner-12"))).toEqual(["used", "hot", "hot"]);
    expect(units(at("job-runner-04"))).toEqual(["free"]);
    expect(names()[at("job-runner-04")]!.querySelector("small")).toHaveTextContent("none wanted");
    expect(rows().find((r) => within(r).queryByText("job-runner-04"))!.querySelectorAll("td")[0]).toHaveTextContent("none wanted");
  });

  it("an image with a digest is cut to a short one and whole in its title; a name of 60 characters stays whole and is a name", async () => {
    await open("/cluster?ns=batch");
    const digest = within(rows().find((r) => within(r).queryByText("job-runner-12"))!).getByText(/^importer:3\.1\.0@sha256:0123456789ab$/);
    expect(digest).toHaveAttribute("title", expect.stringContaining("@sha256:0123456789abcdef0123456789abcdef"));
    const long = rows().find((r) => r.textContent!.includes(LONG_NAME))!;
    expect(within(long).getByText(LONG_NAME)).toHaveAttribute("translate", "no");
    expect(screen.getAllByText(LONG_NAME).length).toBeGreaterThan(1);
  });
});

describe("a cluster of 24 namespaces", () => {
  it("lists them all, the system ones last", async () => {
    await open("/cluster");
    const links = within(screen.getByRole("navigation", { name: "Namespaces" })).getAllByRole("link");
    expect(links).toHaveLength(24);
    expect(links.slice(-2).map((l) => l.textContent)).toEqual(["kube-systemsystem, 2 of 2 ready", "flux-systemsystem, 1 of 1 ready"]);
  });
});

describe("a namespace and a host of 60 characters and more", () => {
  it("the page still names them whole, and the host is a link only when it is a host name", async () => {
    await open("/cluster?ns=a-namespace-of-exactly-sixty-three-characters-0123456789-abcdefghij", inventoryLong);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("a-namespace-of-exactly-sixty-three-characters-0123456789-abcdefghij: one of two workloads is ready");
    await waitFor(() => expect(document.querySelector(".nj-map .nj-node")).not.toBeNull());
    const host = [...document.querySelectorAll<HTMLAnchorElement>(".nj-map a.nj-node[target=_blank]")].map((a) => a.getAttribute("href"));
    expect(host).toEqual(["https://a-host-name-that-goes-on-and-on-and-on-and-on-and-on.long-domain.example/"]);
    expect(document.querySelector(".nj-map a.nj-node[target=_blank]")).toHaveAttribute("rel", "noopener noreferrer");
  });
});
