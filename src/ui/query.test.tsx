import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ApiError } from "../api/client";
import { QueryView } from "./query";

const KEY = ["thing"];
const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

function Probe({ fn, notFound }: { fn: () => Promise<string>; notFound?: React.ReactNode }) {
  const q = useQuery({ queryKey: KEY, queryFn: fn });
  return <QueryView query={q} notFound={notFound}>{(d) => <p>data: {d}</p>}</QueryView>;
}
const show = (fn: () => Promise<string>, notFound?: React.ReactNode, qc = client()) =>
  render(<QueryClientProvider client={qc}><Probe fn={fn} notFound={notFound} /></QueryClientProvider>);

it("says Loading… in a status while the first answer is out", () => {
  show(() => new Promise(() => {}));
  expect(screen.getByRole("status")).toHaveTextContent("Loading…");
});

it("renders its children with the data", async () => {
  show(async () => "hello");
  expect(await screen.findByText("data: hello")).toBeInTheDocument();
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

it("with no data and an error, says so, says why, and Try again refetches", async () => {
  const fn = vi.fn<() => Promise<string>>()
    .mockRejectedValueOnce(new ApiError(503, "unavailable", "store down"))
    .mockResolvedValueOnce("back");
  show(fn);
  expect(await screen.findByText("Could not load this.")).toBeInTheDocument();
  expect(screen.getByText("The agent is running but could not read this. Try again in a minute.")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("data: back")).toBeInTheDocument();
  expect(fn).toHaveBeenCalledTimes(2);
});

it("with older data and an error, keeps the data under a note that says how old it is", async () => {
  const qc = client();
  qc.setQueryData(KEY, "old", { updatedAt: Date.now() - 3 * 60_000 });
  show(() => Promise.reject(new ApiError(503, "unavailable", "store down")), undefined, qc);
  expect(screen.getByText("data: old")).toBeInTheDocument();
  const note = await screen.findByRole("status");
  // Only the fact is announced: the age moves every minute and would be read out again each time.
  expect(note).toHaveTextContent(/^Could not refresh\.$/);
  expect(note.closest("p")).toHaveTextContent("Could not refresh. Showing data from 3m ago.");
  expect(screen.getByText("data: old")).toBeInTheDocument();
  expect(screen.queryByText("Could not load this.")).not.toBeInTheDocument();
});

it("a later successful refetch clears the 'Could not refresh' note", async () => {
  const qc = client();
  qc.setQueryData(KEY, "old", { updatedAt: Date.now() - 3 * 60_000 });
  const fn = vi.fn<() => Promise<string>>()
    .mockRejectedValueOnce(new ApiError(503, "unavailable", "x"))
    .mockResolvedValueOnce("fresh");
  show(fn, undefined, qc);
  expect(await screen.findByRole("status")).toHaveTextContent("Could not refresh");
  await act(async () => { await qc.refetchQueries({ queryKey: KEY }); });
  expect(await screen.findByText("data: fresh")).toBeInTheDocument();
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

it("a disabled query draws nothing: it is not loading", () => {
  function Off() {
    const q = useQuery({ queryKey: ["off"], queryFn: async () => "x", enabled: false });
    return <QueryView query={q}>{(d) => <p>{d}</p>}</QueryView>;
  }
  const { container } = render(<QueryClientProvider client={client()}><Off /></QueryClientProvider>);
  expect(container).toBeEmptyDOMElement();
});

it("renders notFound for a 404 when the caller gave one", async () => {
  show(() => Promise.reject(new ApiError(404, "not_found", "no such incident")), <p>No incident 42.</p>);
  expect(await screen.findByText("No incident 42.")).toBeInTheDocument();
  expect(screen.queryByText("Could not load this.")).not.toBeInTheDocument();
});

it("shows the ordinary failure for a 404 nobody gave a notFound for", async () => {
  show(() => Promise.reject(new ApiError(404, "not_found", "no such incident")));
  expect(await screen.findByText("Could not load this.")).toBeInTheDocument();
  expect(screen.getByText("No such incident")).toBeInTheDocument();
});

it("a failure that is not a 404 is not the notFound page", async () => {
  show(() => Promise.reject(new ApiError(503, "unavailable", "x")), <p>No incident 42.</p>);
  await waitFor(() => expect(screen.getByText("Could not load this.")).toBeInTheDocument());
  expect(screen.queryByText("No incident 42.")).not.toBeInTheDocument();
});
