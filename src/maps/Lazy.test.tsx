import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LazyMap } from "./Lazy";

const View = ({ word }: { word: string }) => <p>the map says {word}</p>;

describe("LazyMap", () => {
  it("holds its place while the file comes, then draws it", async () => {
    render(<LazyMap load={() => Promise.resolve({ default: View })} props={{ word: "hello" }} what="Listed below." />);
    expect(screen.getByRole("status", { name: "Loading the map" })).toBeInTheDocument();
    expect(await screen.findByText("the map says hello")).toBeInTheDocument();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("a file that does not come leaves one sentence and a way to ask again, and asking again loads it", async () => {
    const load = vi.fn<() => Promise<{ default: typeof View }>>()
      .mockRejectedValueOnce(new Error("Failed to fetch dynamically imported module"))
      .mockResolvedValue({ default: View });
    render(<LazyMap load={load} props={{ word: "again" }} what="What it shows is listed below." />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("The map could not be loaded. What it shows is listed below.");
    expect(alert).not.toHaveTextContent("Failed to fetch");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("the map says again")).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("a map that fails again offers the page to be reloaded instead of the same press", async () => {
    const load = vi.fn<() => Promise<{ default: typeof View }>>().mockRejectedValue(new Error("x"));
    render(<LazyMap load={load} props={{ word: "w" }} what="." />);
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Reload the page" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("a second press while it is loading again asks nothing more (the button is gone)", async () => {
    let release: (v: { default: typeof View }) => void = () => {};
    const load = vi.fn<() => Promise<{ default: typeof View }>>()
      .mockRejectedValueOnce(new Error("x"))
      .mockImplementation(() => new Promise((r) => { release = r; }));
    render(<LazyMap load={load} props={{ word: "w" }} what="." />);
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(load).toHaveBeenCalledTimes(2);
    release({ default: View });
    expect(await screen.findByText("the map says w")).toBeInTheDocument();
  });
});
