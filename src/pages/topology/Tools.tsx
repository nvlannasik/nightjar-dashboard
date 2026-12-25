import { useId, useState } from "react";
import { Icon } from "../../ui/icon";
import { Empty } from "../../ui/read";
import { find, size, split, toolsNote, type Family } from "./tools";

function FamilyRow({ family, open: first }: { family: Family; open: boolean }) {
  const id = useId();
  // the first state is the page's (a search or ?family=), a press turns it over
  const [turned, setTurned] = useState(false);
  const open = first !== turned;
  return (
    <div className="nj-fam">
      <button type="button" className="nj-line" aria-expanded={open} aria-controls={id} onClick={() => setTurned(!turned)}>
        <span className="nj-line__grow nj-medium" translate="no">{family.label}</span>{" "}
        <span className="nj-dim nj-fam__split">{split(family)}</span>{" "}
        <span className="nj-num nj-fam__size">{size(family)}</span>{" "}
        <span className="nj-muted nj-fam__open"><Icon name="open" /></span>
      </button>
      <ul id={id} className="nj-tools" hidden={!open}>
        {family.tools.map((t) => (
          <li key={t.name}>
            <span className="nj-mono" translate="no">{t.name}</span>
            {t.write && <span className="nj-strong nj-small">changes something</span>}
            {t.summary && <span className="nj-dim">{t.summary}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The tool families, closed, each a button that opens its tools in place. A search opens what matches (and a family named in the
 * address opens too); `query` and `open` come from the address, so a search can be shared. The tool list is the agent's own and
 * has no parameters in it, so there is no dialog of them: what the API says about a tool is its name, its first sentence and
 * whether it changes something.
 */
export function Tools({ families, error, query, open, onQuery }: {
  families: Family[]; error: string | null; query: string; open: string | null; onQuery: (q: string) => void;
}) {
  const found = find(families, query);
  const searching = query.trim() !== "";
  if (error !== null) {
    return <Empty title="There is no list of tools">{error}. This page asks again every minute.</Empty>;
  }
  if (families.length === 0) return <Empty title="The tool server offers no tools" />;
  return (
    <div className="nj-tool-list">
      <div className="nj-filter" role="search" aria-label="Tools">
        <Icon name="search" />
        <label className="nj-sr" htmlFor="tool-find">Find a tool</label>
        <input id="tool-find" type="text" value={query} placeholder="Find a tool: logs, rollout, node" autoCapitalize="none" autoComplete="off" spellCheck={false} maxLength={120} onChange={(e) => onQuery(e.target.value)} />
      </div>
      <p className="nj-sr" role="status">{searching ? (found.length === 0 ? "No tool matches" : `${toolsNote(found)} match`) : ""}</p>
      {found.length === 0 ? <Empty title="No tool matches">Nothing the tool server offers has “{query.trim()}” in its name or its sentence.</Empty> : (
        <div className="nj-lines" key={query}>
          {found.map((f) => <FamilyRow key={f.name} family={f} open={searching || f.name === open} />)}
        </div>
      )}
    </div>
  );
}
