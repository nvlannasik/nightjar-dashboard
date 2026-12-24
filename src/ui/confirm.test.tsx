import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CONFIRM_AFTER_MS, useConfirmGuard } from "./confirm";

beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }));
afterEach(() => vi.useRealTimers());

function Probe({ onConfirm }: { onConfirm: () => void }) {
  const may = useConfirmGuard();
  return <button onClick={() => { if (may()) onConfirm(); }}>Confirm</button>;
}

describe("useConfirmGuard", () => {
  it("is 600 ms", () => expect(CONFIRM_AFTER_MS).toBe(600));
  it("swallows a press before 600 ms and takes the first one after, counted from the mount", async () => {
    const onConfirm = vi.fn();
    render(<Probe onConfirm={onConfirm} />);
    const press = () => userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) }).click(screen.getByRole("button"));
    await press();
    act(() => { vi.advanceTimersByTime(CONFIRM_AFTER_MS - 1); });
    await press();
    expect(onConfirm).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    await press();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
