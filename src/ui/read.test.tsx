import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../api/client";
import { Bone, Empty, Read, RowBones, SceneBones, Stale } from "./read";

const KEY = ["thing"];
const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

function Probe({ fn, place, notFound, loading }: { fn: () => Promise<string>; place?: "page" | "section"; notFound?: React.ReactNode; loading?: React.ReactNode }) {
  const q = useQuery({ queryKey: KEY, queryFn: fn });
  return <Read query={q} what="The incidents" place={place} notFound={notFound} loading={loading}>{(d) => <p>data: {d}</p>}</Read>;
}
const show = (fn: () => Promise<string>, props: Partial<React.ComponentProps<typeof Probe>> = {}, qc = client()) =>
  render(<QueryClientProvider client={qc}><Probe fn={fn} {...props} /></QueryClientProvider>);
const down = () => new ApiError(503, "unavailable", "store down");

describe("Read: loading", () => {
  it("is a night of bones on a page, in one status with a name", () => {
    const { container } = show(() => new Promise(() => {}));
    const s = screen.getByRole("status", { name: "Loading the incidents" });
    expect(s).toHaveClass("nj-scene", "nj-scene--flat", "nj-night");
    expect(container.querySelectorAll(".nj-bone").length).toBeGreaterThan(0);
  });
  it("is rows of bones in a section, and the caller's own when it gave one", () => {
    const { container } = show(() => new Promise(() => {}), { place: "section" });
    expect(screen.getByRole("status", { name: "Loading the incidents" })).toHaveClass("nj-rows");
    expect(container.querySelectorAll(".nj-row")).toHaveLength(3);
  });
  it("is the caller's own when it gave one", () => {
    show(() => new Promise(() => {}), { loading: <p>Soon</p> });
    expect(screen.getByText("Soon")).toBeInTheDocument();
    expect(screen.queryByRole("status")).toBeNull();
  });
  it("draws nothing for a query that was never asked", () => {
    function Off() {
      const q = useQuery({ queryKey: ["off"], queryFn: async () => "x", enabled: false });
      return <Read query={q} what="x">{(d) => <p>{d}</p>}</Read>;
    }
    const { container } = render(<QueryClientProvider client={client()}><Off /></QueryClientProvider>);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("Read: data", () => {
  it("shows the children", async () => {
    show(async () => "hello");
    expect(await screen.findByText("data: hello")).toBeInTheDocument();
    expect(screen.queryByRole("status")).toBeNull();
  });
  it("keeps older data with the old note over it in a section, and says nothing more on a page", async () => {
    for (const place of ["section", "page"] as const) {
      const qc = client();
      qc.setQueryData(KEY, "old", { updatedAt: Date.now() - 6 * 60_000 });
      const { unmount } = show(() => Promise.reject(down()), { place }, qc);
      expect(screen.getByText("data: old")).toBeInTheDocument();
      if (place === "section") {
        expect(await screen.findByRole("status")).toHaveTextContent(/^Could not refresh\.$/);
        expect(document.querySelector(".nj-stale")).toHaveTextContent("Could not refresh. This is from 6 minutes ago.");
        expect(screen.getByRole("button", { name: "Try now" })).toBeInTheDocument();
      } else {
        // the refresh failed (the state says so), and still the page says nothing more: the head's Live does
        await waitFor(() => expect(qc.getQueryState(KEY)?.status).toBe("error"));
        expect(document.querySelector(".nj-stale")).toBeNull();
        expect(screen.queryByRole("alert")).toBeNull();
      }
      unmount();
    }
  });
  it("a later good read clears the note", async () => {
    const qc = client();
    qc.setQueryData(KEY, "old", { updatedAt: Date.now() - 60_000 });
    const fn = vi.fn<() => Promise<string>>().mockRejectedValueOnce(down()).mockResolvedValueOnce("fresh");
    show(fn, { place: "section" }, qc);
    expect(await screen.findByRole("status")).toHaveTextContent("Could not refresh");
    await act(async () => { await qc.refetchQueries({ queryKey: KEY }); });
    expect(await screen.findByText("data: fresh")).toBeInTheDocument();
    expect(document.querySelector(".nj-stale")).toBeNull();
  });
});

describe("Read: failed without data", () => {
  it("on a page it is a flat night that says what, why, and tries again", async () => {
    const fn = vi.fn<() => Promise<string>>().mockRejectedValueOnce(down()).mockResolvedValueOnce("back");
    show(fn);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveClass("nj-scene", "nj-scene--flat");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("The incidents could not be read");
    expect(alert).toHaveTextContent("The agent is running but could not read this. Try again in a minute.");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("data: back")).toBeInTheDocument();
    expect(fn).toHaveBeenCalledTimes(2);
  });
  it("in a section it is an empty box with an alert", async () => {
    show(() => Promise.reject(down()), { place: "section" });
    const alert = await screen.findByRole("alert");
    expect(alert.querySelector(".nj-empty h3")).toHaveTextContent("The incidents could not be read");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
  it("shows notFound for a 404 when given one, and the failure otherwise", async () => {
    const gone = () => Promise.reject(new ApiError(404, "not_found", "no such incident"));
    const a = show(gone, { notFound: <p>No incident 42.</p> });
    expect(await screen.findByText("No incident 42.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    a.unmount();
    client().clear();
    show(gone);
    expect(await screen.findByRole("alert")).toHaveTextContent("No such incident");
  });
  it("a failure that is not a 404 is not the notFound page", async () => {
    show(() => Promise.reject(down()), { notFound: <p>No incident 42.</p> });
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText("No incident 42.")).toBeNull();
  });
});

describe("the pieces", () => {
  it("Empty is a title, a few words and what to do", () => {
    render(<Empty title="Nothing open" action={<button>Show all</button>}>Come back later.</Empty>);
    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent("Nothing open");
    expect(screen.getByText("Come back later.").closest(".nj-empty")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Show all" })).toBeInTheDocument();
    expect(render(<Empty title="x" />).container.querySelector("p")).toBeNull();
  });
  it("Stale says how old and tries now, busy while it does", async () => {
    const onRetry = vi.fn();
    const { rerender } = render(<Stale at={Date.now() - 2 * 3_600_000} busy={false} onRetry={onRetry} />);
    expect(document.querySelector(".nj-stale")).toHaveTextContent("Could not refresh. This is from 2 hours ago.");
    await userEvent.click(screen.getByRole("button", { name: "Try now" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    rerender(<Stale at={Date.now()} busy onRetry={onRetry} />);
    expect(screen.getByRole("button", { name: "Try now" })).toHaveAttribute("aria-busy", "true");
  });
  it("Bone has its size, and the bones of rows and of a scene are named", () => {
    const { container } = render(<><Bone w="40%" h={14} /><RowBones n={2} label="Loading hosts" /><SceneBones label="Loading the overview" /></>);
    const bone = container.querySelector<HTMLElement>(".nj-bone")!;
    expect(bone.style.width).toBe("40%");
    expect(bone.style.height).toBe("14px");
    expect(screen.getByRole("status", { name: "Loading hosts" }).querySelectorAll(".nj-row")).toHaveLength(2);
    expect(screen.getByRole("status", { name: "Loading the overview" })).toHaveClass("nj-scene");
  });
});
