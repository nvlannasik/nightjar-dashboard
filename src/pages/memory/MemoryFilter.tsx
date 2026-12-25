import type { FormEvent } from "react";
import { useNavigate } from "react-router";
import { Button, LinkButton } from "../../ui/button";
import { Icon } from "../../ui/icon";
import { memoryHref, NAME_MAX, type MemoryFilters } from "./keys";

/**
 * The two fields that narrow the list: an alert and a namespace, each an exact name (the agent matches whole names, not parts).
 * Nothing is asked until Enter or the button: typing moves nothing. A new filter starts at page one and keeps the scroll.
 */
export function MemoryFilter({ f }: { f: MemoryFilters }) {
  const navigate = useNavigate();
  function apply(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const get = (k: string) => String(d.get(k) ?? "").trim() || null;
    const to = memoryHref({ alertname: get("alertname"), namespace: get("namespace"), page: 1 });
    // The same address again must not add an entry, or Back looks dead.
    void navigate(to, { replace: to === memoryHref(f), preventScrollReset: true });
  }
  const filtered = !!(f.alertname || f.namespace);
  // Keyed by the address: a link that changes the filter (Clear, Back) puts its values in the fields.
  return (
    <form key={memoryHref({ ...f, page: 1 })} className="nj-filter" role="search" aria-label="Alert memory filter" onSubmit={apply}>
      <Icon name="search" />
      <label className="nj-sr" htmlFor="memory-alert">Alert</label>
      <input id="memory-alert" name="alertname" type="text" placeholder="Alert" defaultValue={f.alertname ?? ""} maxLength={NAME_MAX} autoComplete="off" autoCapitalize="none" spellCheck={false} />
      <label className="nj-sr" htmlFor="memory-namespace">Namespace</label>
      <input id="memory-namespace" name="namespace" type="text" placeholder="Namespace" defaultValue={f.namespace ?? ""} maxLength={NAME_MAX} autoComplete="off" autoCapitalize="none" spellCheck={false} />
      <Button kind="quiet" type="submit">Filter</Button>
      {filtered && <LinkButton to="/memory" kind="quiet">Clear</LinkButton>}
    </form>
  );
}
