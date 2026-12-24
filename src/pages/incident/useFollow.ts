import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type Dispatch, type SetStateAction } from "react";

export type Follow = { at: number; fix?: number };
const FOLLOW_EVERY_MS = 2000;
const FOLLOW_FOR_MS = 3 * 60_000;

/**
 * The decision the page follows: `[follow, setFollow, slowed]`. After 3 minutes a follow with no `fix` ends; one with a `fix`
 * (its answer was lost) stays until a read says what became of it, and `slowed` is the follow whose reading may go back to the normal interval.
 */
export function useFollow(): [Follow | null, Dispatch<SetStateAction<Follow | null>>, number | null] {
  const [follow, setFollow] = useState<Follow | null>(null);
  const [slowed, setSlowed] = useState<number | null>(null);
  useEffect(() => {
    if (follow === null) return;
    const t = setTimeout(() => (follow.fix === undefined ? setFollow(null) : setSlowed(follow.at)), Math.max(0, follow.at + FOLLOW_FOR_MS - Date.now()));
    return () => clearTimeout(t);
  }, [follow]);
  return [follow, setFollow, slowed];
}

/** While `on`, the incident is read at once and again every 2 seconds. */
export function useRereading(on: boolean, id: number): void {
  const qc = useQueryClient();
  useEffect(() => {
    if (!on) return;
    const read = () => void qc.invalidateQueries({ queryKey: ["incident", id] });
    read();
    const t = setInterval(read, FOLLOW_EVERY_MS);
    return () => clearInterval(t);
  }, [on, qc, id]);
}
