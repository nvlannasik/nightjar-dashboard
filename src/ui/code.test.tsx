import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Code } from "./code";

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
const clipboard = (writeText: (t: string) => Promise<void>) => vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });

describe("Code", () => {
  it("shows the text as it is, as text", () => {
    const { container } = render(<Code text={"kubectl get pods\n<b>x</b>"} />);
    expect(container.querySelector("pre")!.textContent).toBe("kubectl get pods\n<b>x</b>");
    expect(container.querySelector("b")).toBeNull();
  });
  it("copies the text, says Copied for a moment and announces it", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const write = vi.fn(async () => {});
    clipboard(write);
    render(<Code text="kubectl get pods" />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Copy" })); });
    expect(write).toHaveBeenCalledWith("kubectl get pods");
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Copied");
    await act(async () => { await vi.advanceTimersByTimeAsync(2100); });
    expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
  it("a copy that is refused does not say Copied", async () => {
    clipboard(async () => { throw new Error("denied"); });
    render(<Code text="x" />);
    await userEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(screen.queryByText("Copied")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("Could not copy");
    expect(screen.getByRole("button", { name: "Could not copy" })).toBeInTheDocument();
  });
  it("with no clipboard there is no button, and the text is still there", () => {
    vi.stubGlobal("navigator", { ...navigator, clipboard: undefined });
    render(<Code text="kubectl get pods" />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("kubectl get pods")).toBeInTheDocument();
  });
});
