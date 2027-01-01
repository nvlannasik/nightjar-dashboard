import { Command } from "cmdk";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useNavigate } from "react-router";
import { Button } from "../../ui/button";
import { Icon } from "../../ui/icon";
import { incidentsHref, Q_MAX } from "./filters";
import type { Filters } from "./filters";
import { chipsOf, suggest, take, type Cause, type Chip } from "./suggest";

/**
 * The one field of the list: what is filtered stands in it as chips, in the order of the address, and what is typed
 * is offered as what it can mean. Nothing is taken until a suggestion is chosen (Enter, a click): text that was typed
 * and left stays where it is and filters nothing.
 */
export function FilterBar({ f, clusters, causes, now }: { f: Filters; clusters: string[]; causes: Cause[]; now: Date }) {
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  // The focus came back by itself (a chip was removed): the list of suggestions is not what the reader asked for.
  const quiet = useRef(false);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState("s0");
  const chips = chipsOf(f, now, causes);
  const options = suggest(text, now, clusters, causes);
  // cmdk says "expanded" for ever, and names the highlighted option only once it has been moved; the list is not always there.
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.setAttribute("aria-expanded", String(open));
    const on = open ? el.closest(".nj-filter")?.querySelectorAll("[cmdk-item]")[Number(chosen.slice(1))] : null;
    if (on) el.setAttribute("aria-activedescendant", on.id); else el.removeAttribute("aria-activedescendant");
  });

  const go = (next: Filters) => {
    const to = incidentsHref({ ...next, page: 1 });
    // The same address again must not add an entry, or Back looks dead.
    void navigate(to, { replace: to === incidentsHref(f) });
  };
  const remove = (c: Chip) => { quiet.current = document.activeElement !== input.current; go({ ...f, ...c.clear }); input.current?.focus(); };
  const type = (v: string) => { setText(v); setOpen(true); setChosen("s0"); };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" && (open || text)) {
      // The first closes the list and keeps the text, the second empties the field.
      e.preventDefault(); e.stopPropagation();
      if (open) setOpen(false); else setText("");
    } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !open) {
      // The list was closed with Escape: the arrow asks for it again, and moves nothing yet.
      e.preventDefault(); e.stopPropagation(); setOpen(true);
    } else if (e.key === "Backspace" && !text && chips.length > 0) remove(chips.at(-1)!);
    else if (e.key === "Tab") setOpen(false);
  };

  return (
    <div className="nj-filter" role="search" aria-label="Incident filter" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <Icon name="search" />
      {chips.map((c) => (
        <button key={c.key} type="button" className="nj-chip" aria-label={`Remove ${c.label}`} onClick={() => remove(c)}>{c.label}<Icon name="close" size={15} /></button>
      ))}
      <Command shouldFilter={false} label="Filter incidents" value={chosen} onValueChange={setChosen}>
        <Command.Input ref={input} value={text} onValueChange={type} onKeyDown={onKey} maxLength={Q_MAX} autoCapitalize="none" placeholder="Alert or namespace" aria-label="Filter incidents"
          onFocus={() => { if (quiet.current) quiet.current = false; else setOpen(true); }} onClick={() => setOpen(true)} />
        {open && (
          <Command.List className="nj-suggest" label="Suggestions" onMouseDown={(e) => e.preventDefault()}>
            {options.map((s, i) => (
              <Command.Item key={s.label} value={`s${i}`} onSelect={() => { go(take(f, s.patch)); setText(""); setOpen(false); }}>
                <span>{s.label}</span>{s.note && <small>{s.note}</small>}
              </Command.Item>
            ))}
          </Command.List>
        )}
      </Command>
      {chips.length > 1 && <Button kind="quiet" onClick={() => remove({ key: "all", label: "", clear: { from: null, to: null, alertname: null, namespace: null, severity: null, verdict: null, cluster: null, cause: null, q: null } })}>Clear</Button>}
    </div>
  );
}
