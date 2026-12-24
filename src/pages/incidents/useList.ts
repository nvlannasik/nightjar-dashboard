import { useEffect, useRef, useState, useSyncExternalStore } from "react";

/** From this width the preview stands beside the list; below it, nothing of it is read or drawn. */
const WIDE = "(min-width: 1200px)";
const media = () => (typeof matchMedia === "function" ? matchMedia(WIDE) : null);

export function useWide(): boolean {
  return useSyncExternalStore(
    (on) => { const m = media(); m?.addEventListener("change", on); return () => m?.removeEventListener("change", on); },
    () => media()?.matches ?? false,
  );
}

/** The pointer has to rest this long on a row before the preview follows it: crossing ten rows asks for none of them. */
export const REST_MS = 120;

/** The row the preview is about: the first, until the pointer or the focus has rested on another. It stays when they leave. */
export function usePointed(ids: number[]): [number | undefined, (id: number) => void, () => void] {
  const [at, setAt] = useState<number>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const point = (id: number) => {
    clearTimeout(timer.current);
    if (id !== at) timer.current = setTimeout(() => setAt(id), REST_MS);
  };
  // Leaving a row before it has rested stops the wait: a pointer on its way to the preview chooses nothing.
  return [at !== undefined && ids.includes(at) ? at : ids[0], point, () => clearTimeout(timer.current)];
}
