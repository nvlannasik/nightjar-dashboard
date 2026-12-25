import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { modelAnswer, modelNoRepo, noModelYet } from "../test/cluster";
import { NOW } from "../test/fixtures";
import { clusterApi } from "../test/clusterApi";
import { apiError, json, renderApp } from "../test/harness";

const h1 = () => screen.getByRole("heading", { level: 1 });
const row = (name: string) => within(screen.getByRole("table", { name: /^Workloads in/ })).getAllByRole("row").find((r) => within(r).queryByText(name))!;
const declared = (name: string) => row(name).querySelectorAll("td")[3]!;
const open = async (reads: Parameters<typeof clusterApi>[0] = {}) => {
  const seen = clusterApi(reads);
  const router = renderApp("/cluster");
  await screen.findByRole("heading", { level: 1 });
  await screen.findByRole("table", { name: /^Workloads in/ });
  return { seen, router };
};
const asks = (seen: { path: string }[]) => seen.filter((s) => s.path === "/clusters/dev/model").length;

describe("where each workload is declared", () => {
  it("is the path and the line, with what Git says only for the one that drifted", async () => {
    await open();
    await waitFor(() => expect(declared("orders-api")).toHaveTextContent("apps/base/shop/orders-api.yaml:24 Git says 1.8.0"));
    expect(declared("storefront")).toHaveTextContent(/^apps\/base\/shop\/storefront\.yaml:21$/);
    expect(declared("storefront")).not.toHaveTextContent("Git says");
  });

  it("is four different facts when it is not a place", async () => {
    await open();
    await waitFor(() => expect(declared("orders-api")).toHaveTextContent("orders-api.yaml"));
    expect(declared("debug-shell")).toHaveTextContent("not managed by Flux or Helm");
    expect(declared("settlement-worker")).toHaveTextContent("no line for it found in Git");
    expect(declared("nightly-report")).toHaveTextContent("no line for it found in Git");
  });

  it("a model built without the repository says Git was not read, not that nothing was found", async () => {
    await open({ model: () => json(200, { model: modelNoRepo }) });
    await waitFor(() => expect(declared("settlement-worker")).toHaveTextContent("Git was not read"));
    expect(declared("debug-shell")).toHaveTextContent("not managed by Flux or Helm");
    expect(screen.queryByText(/Git says \d/)).toBeNull();
  });

  it("what could not be read is listed under the table, as the model wrote it", async () => {
    await open();
    expect(await screen.findByText("Not known:")).toBeInTheDocument();
    expect(screen.getByText("git history: the worker did not answer for HelmRelease/report")).toBeInTheDocument();
  });

  it("a model that failed to come is Git not read, and the inventory is still there", async () => {
    await open({ model: () => apiError(503, "unavailable", "x") });
    await waitFor(() => expect(declared("settlement-worker")).toHaveTextContent("Git was not read"));
    expect(h1()).toHaveTextContent("shop: four of five");
    expect(screen.queryByText("Not known:")).toBeNull();
  });
});

describe("a model that is not there yet", () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"], shouldAdvanceTime: true }); vi.setSystemTime(new Date(NOW)); });
  afterEach(() => { vi.useRealTimers(); });
  const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

  it("draws the inventory at once, says Reading Git, asks again after 5 s, and says when Git has come", async () => {
    let n = 0;
    const { seen } = await open({ model: () => json(200, ++n < 3 ? noModelYet : modelAnswer) });
    expect(h1()).toHaveTextContent("shop: four of five");
    expect(declared("storefront")).toHaveTextContent("Reading Git");
    expect(screen.getByText(/^debug-shell is not managed by Flux or Helm\./)).toBeInTheDocument();
    await advance(4000);
    expect(asks(seen)).toBe(1);
    await advance(1500);
    await waitFor(() => expect(asks(seen)).toBe(2));
    await advance(5000);
    await waitFor(() => expect(declared("storefront")).toHaveTextContent("storefront.yaml:21"));
    expect(document.querySelector("p.nj-sr[role=status]")).toHaveTextContent("Where each workload is declared in Git is shown now.");
    await advance(30_000);
    expect(asks(seen)).toBe(3);
  });

  it("a model that comes without the repository does not announce that Git is shown", async () => {
    let n = 0;
    await open({ model: () => json(200, ++n < 2 ? noModelYet : { model: modelNoRepo }) });
    await advance(5500);
    await waitFor(() => expect(document.querySelector("p.nj-sr[role=status]")).toHaveTextContent("Git was not read."));
    expect(document.querySelector("p.nj-sr[role=status]")).not.toHaveTextContent("is shown now");
  });

  it("a model hours old is shown with its age and asked for again until a new one comes", async () => {
    const old = { model: { ...modelAnswer.model!, snapshot: { ...modelAnswer.model!.snapshot, at: new Date(Date.parse(NOW) - 3 * 3_600_000).toISOString() } } };
    let n = 0;
    const { seen } = await open({ model: () => json(200, ++n < 3 ? old : modelAnswer) });
    await waitFor(() => expect(declared("storefront")).toHaveTextContent("storefront.yaml:21"));
    expect(screen.getByText("Git as of 3 hours ago")).toBeInTheDocument();
    await advance(5500);
    await waitFor(() => expect(asks(seen)).toBe(2));
    await advance(5500);
    await waitFor(() => expect(asks(seen)).toBe(3));
    await waitFor(() => expect(screen.getByText(/^Git as of [12] minutes? ago$|^Git as of less than a minute ago$/)).toBeInTheDocument());
    await advance(30_000);
    expect(asks(seen)).toBe(3);
  });

  it("Git's age is not printed under rows that say Git was not read", async () => {
    await open({ model: () => json(200, { model: modelNoRepo }) });
    await waitFor(() => expect(declared("storefront")).toHaveTextContent("Git was not read"));
    expect(screen.queryByText(/^Git as of/)).toBeNull();
  });

  it("on a page that stays open with an old model the asks start again after 5 minutes, twelve at a time", async () => {
    const old = { model: { ...modelAnswer.model!, snapshot: { ...modelAnswer.model!.snapshot, at: new Date(Date.parse(NOW) - 3 * 3_600_000).toISOString() } } };
    const { seen } = await open({ model: () => json(200, old) });
    for (let i = 0; i < 14; i++) await advance(5000);
    await waitFor(() => expect(asks(seen)).toBe(13));
    await advance(4 * 60_000);
    expect(asks(seen)).toBe(13);
    await advance(2 * 60_000);
    await waitFor(() => expect(asks(seen)).toBeGreaterThan(13));
  });

  it("asks at most twelve times more, and then says Git was not read", async () => {
    const { seen } = await open({ model: () => json(200, noModelYet) });
    for (let i = 0; i < 14; i++) await advance(5000);
    await waitFor(() => expect(declared("storefront")).toHaveTextContent("Git was not read"));
    expect(asks(seen)).toBe(13);
    await advance(60_000);
    expect(asks(seen)).toBe(13);
    expect(document.querySelector("p.nj-sr[role=status]")).toHaveTextContent("Git was not read.");
  });

  it("the map says what the table says once the asking has stopped: not read, not reading", async () => {
    await open({ model: () => json(200, noModelYet) });
    await waitFor(() => expect(document.querySelector(".nj-map .nj-node")).not.toBeNull());
    expect(document.querySelector(".nj-map")!.textContent).toContain("reading");
    for (let i = 0; i < 14; i++) await advance(5000);
    await waitFor(() => expect(declared("storefront")).toHaveTextContent("Git was not read"));
    await waitFor(() => expect(document.querySelector(".nj-map")!.textContent).not.toContain("reading"));
    expect(document.querySelector(".nj-map")!.textContent).toContain("not read");
  });

  it("stops when the reader leaves the page", async () => {
    const { seen, router } = await open({ model: () => json(200, noModelYet) });
    await advance(5500);
    await waitFor(() => expect(asks(seen)).toBe(2));
    await act(async () => { await router.navigate("/more"); });
    const before = asks(seen);
    await advance(40_000);
    expect(asks(seen)).toBe(before);
  });

  it("stops when the reader changes the cluster, and the other cluster's model is not asked for until its inventory is there", async () => {
    const { seen } = await open({ model: () => json(200, noModelYet) });
    await userEvent.click(screen.getByRole("link", { name: "stg" }));
    await screen.findByText(/The cluster stg could not be read/);
    const before = asks(seen);
    await advance(30_000);
    expect(asks(seen)).toBe(before);
    expect(seen.filter((s) => s.path === "/clusters/stg/model")).toEqual([]);
  });
});
