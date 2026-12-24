import { useEffect, useRef, useState } from "react";
import { Button } from "./button";

const SHOWN_MS = 2000;

/**
 * Copies `text` to the clipboard. `said` is what to tell the reader for a moment ("copied", or "failed" when the browser refused);
 * `can` is false where there is no clipboard (an insecure address, an old browser): then there is nothing to offer.
 */
export function useCopy(text: string) {
  const [said, setSaid] = useState<"copied" | "failed" | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const can = typeof navigator !== "undefined" && typeof navigator.clipboard?.writeText === "function";

  async function copy() {
    let ok = true;
    try { await navigator.clipboard.writeText(text); } catch { ok = false; }
    setSaid(ok ? "copied" : "failed");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSaid(null), SHOWN_MS);
  }
  return { can, said, copy: () => void copy() };
}

/**
 * A block of code or log lines with a button that copies it. "Copied" is said for a moment and announced; a page with no
 * clipboard has no button, and a copy that was refused says so instead of "Copied".
 */
export function Code({ text, label = "Code" }: { text: string; label?: string }) {
  const { can, said, copy } = useCopy(text);
  return (
    <div className="nj-code">
      <header>
        <span>{label}</span>
        {can && <Button kind="quiet" icon={said === "copied" ? "cleared" : "copy"} onClick={copy}>{said === "copied" ? "Copied" : said === "failed" ? "Could not copy" : "Copy"}</Button>}
        <span className="nj-sr" role="status">{said === "copied" ? "Copied" : said === "failed" ? "Could not copy" : ""}</span>
      </header>
      <pre translate="no">{text}</pre>
    </div>
  );
}
