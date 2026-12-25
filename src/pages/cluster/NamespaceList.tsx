import { useEffect, useRef } from "react";
import { Pick, Picks } from "../../ui/page";
import { nsNote, type Ns } from "../../lib/cluster";

/** The namespaces to pick from: application ones as the inventory lists them, system ones last and marked. On a phone it is a strip, scrolled to the chosen one. */
export function NamespaceList({ all, current, to }: { all: Ns[]; current: string; to: (ns: string) => string }) {
  const strip = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = strip.current;
    const at = nav?.querySelector<HTMLElement>("[aria-current=true]");
    if (!nav || !at) return;
    const a = at.getBoundingClientRect();
    const n = nav.getBoundingClientRect();
    nav.scrollTo?.({ left: nav.scrollLeft + a.left - n.left - 20 });
  }, [current]);
  const ordered = [...all.filter((n) => !n.system), ...all.filter((n) => n.system)];
  return (
    <Picks label="Namespaces" ref={strip}>
      {ordered.map((n) => {
        const note = nsNote(n);
        return <Pick key={n.name} to={to(n.name)} title={n.name} sub={note.text} bad={note.bad} isName name={`${n.name}, ${note.text}`} current={n.name === current} />;
      })}
    </Picks>
  );
}
