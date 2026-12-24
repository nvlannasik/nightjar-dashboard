import { useEffect, useState } from "react";

type Seen = { scope: string | null; stages: Map<number, string> };

/** How long a row wears its mark: the length of the flash, `--time-notice` in styles/tokens.css (one value in two places: change both). After it the row is as any other, and a second change flashes again. */
const FLASH_MS = 1600;

/**
 * The rows whose words changed since they were last drawn: the page says so once (`nj-changed`) for the time of
 * the flash, and not again for the minute ticking, nor when a row moves to another group afterwards. Nothing is
 * marked by the first answer, by a changed `scope` (another page, another filter) or while `pending` (the rows on
 * screen answer the previous request). With `markNew`, a row that was not there before is marked as well.
 */
export function useChanged(rows: { id: number; progress: { stage: string } }[], scope: string, pending = false, markNew = false): ReadonlySet<number> {
  const [seen, setSeen] = useState<Seen>({ scope: null, stages: new Map() });
  const [lit, setLit] = useState<ReadonlySet<number>>(new Set());
  const stages = new Map(rows.map((r) => [r.id, r.progress.stage]));
  const same = seen.scope === scope && stages.size === seen.stages.size && [...stages].every(([id, s]) => seen.stages.get(id) === s);
  if (!pending && !same) {
    const known = seen.scope === scope;
    const now = new Set(known ? lit : []);
    if (known) for (const [id, s] of stages) if (seen.stages.get(id) !== s && (seen.stages.has(id) || markNew)) now.add(id);
    setSeen({ scope, stages });
    setLit(now);
  }
  useEffect(() => {
    if (lit.size === 0) return;
    const id = setTimeout(() => setLit(new Set()), FLASH_MS);
    return () => clearTimeout(id);
  }, [lit]);
  return seen.scope === scope ? lit : new Set();
}
