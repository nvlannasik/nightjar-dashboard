import { useEffect, useState } from "react";

/** The current time, refreshed so "3m ago" ages while a page stays open. */
export function useNow(everyMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

const SECOND = 1000;

/**
 * The current time, for a page that counts down to `deadlines`: it ticks every second while one is ahead (the
 * words "11 minutes left" age by themselves) and wakes at each deadline itself, so what ends then goes at that
 * moment and not at the next tick. With none ahead it ticks every `idleMs`.
 */
export function useNowAt(deadlines: (string | null | undefined)[], idleMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  const key = deadlines.join();
  useEffect(() => {
    const t = now.getTime();
    const ahead = key.split(",").map((d) => Date.parse(d)).filter((d) => d > t);
    const wait = ahead.length ? Math.min(SECOND, Math.min(...ahead) - t + 1) : idleMs;
    const id = setTimeout(() => setNow(new Date()), wait);
    return () => clearTimeout(id);
  }, [now, key, idleMs]);
  return now;
}
