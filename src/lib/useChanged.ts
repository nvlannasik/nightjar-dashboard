import { useState } from "react";

type Seen = { scope: string | null; stages: Map<number, string>; changed: Set<number> };

/**
 * The rows whose words changed since they were last drawn: the page says so once (`nj-changed`), and does not say
 * it again for the minute ticking. Nothing is marked by the first answer, by a changed `scope` (another page,
 * another filter) or while `pending` (the rows on screen answer the previous request). With `markNew`, a row
 * that was not there before is marked as well.
 */
export function useChanged(rows: { id: number; progress: { stage: string } }[], scope: string, pending = false, markNew = false): ReadonlySet<number> {
  const [seen, setSeen] = useState<Seen>({ scope: null, stages: new Map(), changed: new Set() });
  const stages = new Map(rows.map((r) => [r.id, r.progress.stage]));
  const same = seen.scope === scope && stages.size === seen.stages.size && [...stages].every(([id, s]) => seen.stages.get(id) === s);
  if (!pending && !same) {
    const known = seen.scope === scope;
    const changed = new Set(known ? seen.changed : []);
    if (known) for (const [id, s] of stages) if (seen.stages.get(id) !== s && (seen.stages.has(id) || markNew)) changed.add(id);
    setSeen({ scope, stages, changed });
  }
  return seen.scope === scope ? seen.changed : new Set();
}
