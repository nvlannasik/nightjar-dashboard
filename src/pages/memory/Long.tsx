import { useState, type ReactNode } from "react";
import { Button } from "../../ui/button";

/** A text is long from this many lines, or this many characters when it has few lines (one line of 40 KB is as long as 300 of them). */
export const FOLD_LINES = 20;
export const FOLD_CHARS = 1200;

/** The start of a long text, or null when the text is not long. Never half of a surrogate pair. */
export function startOf(text: string): string | null {
  const lines = text.split("\n");
  if (lines.length <= FOLD_LINES && text.length <= FOLD_CHARS) return null;
  let head = lines.slice(0, FOLD_LINES).join("\n");
  if (head.length > FOLD_CHARS) head = head.slice(0, FOLD_CHARS - (/[\ud800-\udbff]$/.test(head.slice(0, FOLD_CHARS)) ? 1 : 0));
  return head;
}

/**
 * What a long text shows: its start, and a button that shows all of it. The button stays where it is when it is pressed, so the
 * focus stays with it; it says `aria-expanded` and turns into "Show less".
 */
export function Long({ text, children }: { text: string; children: (shown: string) => ReactNode }) {
  const [all, setAll] = useState(false);
  const head = startOf(text);
  return (
    <>
      {children(head === null || all ? text : head)}
      {head !== null && <Button kind="quiet" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show less" : "Show all of it"}</Button>}
    </>
  );
}
