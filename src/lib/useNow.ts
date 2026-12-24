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
const SLOW = 10 * SECOND;

/**
 * The current time, for a page that counts down. It ticks every second only while a `fast` deadline is ahead (a
 * proposal's window: "11 minutes left" and the seconds at the end), every ten seconds while a `slow` one is ("Checking,
 * 3 min left"), else every `idleMs`; and it wakes at each deadline itself, so what ends then goes at that moment.
 */
export function useNowAt(fast: (string | null | undefined)[], slow: (string | null | undefined)[] = [], idleMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  const f = fast.join();
  const s = slow.join();
  useEffect(() => {
    const t = now.getTime();
    const ahead = (k: string) => k.split(",").map((d) => Date.parse(d)).filter((d) => d > t);
    const [a, b] = [ahead(f), ahead(s)];
    const tick = a.length ? SECOND : b.length ? SLOW : idleMs;
    const wait = Math.min(tick, ...[...a, ...b].map((d) => d - t + 1));
    const id = setTimeout(() => setNow(new Date()), wait);
    return () => clearTimeout(id);
  }, [now, f, s, idleMs]);
  return now;
}
