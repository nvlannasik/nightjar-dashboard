import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { queryClient } from "../api/queryClient";
import { apiError, json } from "../test/harness";
import { overview } from "../test/fixtures";
import { drawnOpen, drawnResolved } from "../test/overviews";
import { mount, readerInJakarta, sentence } from "../test/overview";

readerInJakarta();
const down = () => apiError(503, "unavailable", "store down");

describe("each read stands alone", () => {
  it("an overview that cannot be read takes away its own parts, says so with a retry, and leaves the rest", async () => {
    let n = 0;
    await mount({ overview: () => (n++ === 0 ? down() : json(200, overview)) });
    expect(sentence()).toBe("Three incidents are open. One is waiting for you.");
    expect(await screen.findByText("The figures could not be read")).toBeInTheDocument();
    expect(screen.getByText("Needs your approval")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Recently resolved" })).toBeInTheDocument();
    expect(document.querySelector(".nj-strip")).toBeNull();
    expect(document.querySelector(".nj-units")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(document.querySelector(".nj-strip")).not.toBeNull());
  });
  it("a resolved list that cannot be read is told in its own place, and nothing else goes", async () => {
    await mount({ resolved: down });
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("The resolved incidents could not be read");
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(document.querySelector(".nj-strip")).not.toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: "What keeps coming back" })).toBeInTheDocument();
  });
  it("while the overview loads its place has bones, not zeros", async () => {
    await mount({ overview: () => new Promise<Response>(() => {}) });
    expect(screen.getByRole("status", { name: "Loading the figures" })).toBeInTheDocument();
    expect(document.querySelector(".nj-strip")).toBeNull();
    expect(sentence()).toBe("Three incidents are open. One is waiting for you.");
  });
});

describe("old data stands, and the head says how old", () => {
  it("a refetch that fails keeps the sentence, the block and the figures, and the head says it could not refresh", async () => {
    let ok = true;
    await mount({ open: () => (ok ? json(200, drawnOpen) : down()), resolved: drawnResolved });
    expect(document.querySelector(".nj-live")).toHaveTextContent("Updated just now");
    ok = false;
    void queryClient.refetchQueries({ queryKey: ["incidents"] });
    await waitFor(() => expect(document.querySelector(".nj-live")).toHaveTextContent(/^Could not refresh, this is from .* ago$/));
    expect(sentence()).toBe("Three incidents are open. One is waiting for you.");
    expect(screen.getByText("Needs your approval")).toBeInTheDocument();
    expect(within(document.querySelector(".nj-pagehead")!).getByRole("status")).toBeInTheDocument();
  });
});
