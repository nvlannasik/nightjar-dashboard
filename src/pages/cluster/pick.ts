import type { components } from "../../api/schema";
import { isShort, unmanaged } from "./facts";

type S = components["schemas"];

/**
 * The namespace the page shows: the one the address names; else (an address with none, or one this cluster does not have) the first
 * application namespace with a workload short of its count, then the first one, then a system one.
 * `fellBack` says the address named one that is not here, so that the page can say so.
 */
export function pickNamespace(inv: S["Inventory"], wanted: string | null): { ns: S["InventoryNamespace"] | null; fellBack: boolean } {
  const found = wanted === null ? undefined : inv.namespaces.find((n) => n.name === wanted);
  if (found) return { ns: found, fellBack: false };
  const user = inv.namespaces.filter((n) => !n.system);
  const ns = user.find((n) => n.workloads.some(isShort)) ?? user[0] ?? inv.namespaces[0] ?? null;
  return { ns, fellBack: wanted !== null };
}
