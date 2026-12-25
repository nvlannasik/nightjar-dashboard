import { Icon } from "../../ui/icon";
import { Aside, Section } from "../../ui/page";
import { Kv, Line, Lines } from "../../ui/rows";
import { glyph } from "../../maps/icons";
import type { Pane } from "./facts";

/** What one node of the map is, as sentences under its name and its settings as pairs. Everything here is also what the node's card says, and more. */
export function NodePane({ pane }: { pane: Pane }) {
  return (
    <Aside label={pane.title}>
      <div className="nj-top">
        <span className="nj-lead"><Icon name={glyph(pane.icon)} size={22} /></span>
        <h2 id="node-title" tabIndex={-1} translate="no">{pane.title}</h2>
        {pane.what && <p className="nj-dim">{pane.what}</p>}
      </div>
      {pane.rows.length > 0 && <Kv rows={pane.rows.map((r) => [r.k, r.mono ? <span className="nj-mono" key={r.k}>{r.v}</span> : r.v])} />}
      {pane.holds.length > 0 && (
        <Section title="What it holds">
          <Lines>{pane.holds.map((h) => <Line key={h.label} title={<span className="nj-mono" translate="no">{h.label}</span>} sub={h.detail} />)}</Lines>
        </Section>
      )}
      {pane.stops.length > 0 && (
        <Section title={pane.stopsHeading}>
          <ul className="nj-lines">{pane.stops.map((s) => <li key={s}>{s}</li>)}</ul>
        </Section>
      )}
    </Aside>
  );
}
