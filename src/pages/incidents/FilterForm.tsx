import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "../../ui/old/button";
import { Input } from "../../ui/input";
import { Label } from "../../ui/label";
import { Select } from "../../ui/select";
import { incidentsHref, parseFilters, toSearch } from "./filters";
import type { Filters } from "./filters";

const SEVERITIES = ["critical", "warning", "info", "unknown"];

// The fields as the form holds them: strings, until Apply sends them through parseFilters.
const draftOf = (f: Filters) => ({
  from: f.from ?? "", to: f.to ?? "", alertname: f.alertname ?? "", namespace: f.namespace ?? "",
  severity: f.severity ?? "", resolved: f.resolved === null ? "" : String(f.resolved),
});
type Draft = ReturnType<typeof draftOf>;

// The two free-text fields take identifiers, not words: no autocomplete (the browser has no
// saved value that belongs in "Namespace"), no capital (`Prod` matches nothing), no squiggle.
// maxLength: the API refuses a longer value with a 422 that "Try again" cannot cure.
const ident = { maxLength: 256, autoComplete: "off", autoCapitalize: "none", spellCheck: false } as const;

/** The table's toolbar. Verdict and cluster have no field: they are kept as they are when Apply runs. */
export function FilterForm({ f, filtered }: { f: Filters; filtered: boolean }) {
  const navigate = useNavigate();
  const key = toSearch({ ...f, page: 1 });
  const [draft, setDraft] = useState(() => draftOf(f));
  const [seen, setSeen] = useState(key);
  // The URL changed under the form (Back, Clear, a chip's ×): the fields follow it. Adjusting
  // state while rendering, not an effect, so the form never paints a stale field.
  if (seen !== key) { setSeen(key); setDraft(draftOf(f)); }
  const on = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setDraft({ ...draft, [k]: e.target.value });
  const severities = draft.severity && !SEVERITIES.includes(draft.severity) ? [...SEVERITIES, draft.severity] : SEVERITIES;

  return (
    <form className="filters" role="search" aria-label="Filter incidents" onSubmit={(e) => {
      e.preventDefault();
      // Applying a filter always returns to page 1: page 7 of the old result is not a place in the new one.
      const next = parseFilters(new URLSearchParams(draft));
      const to = incidentsHref({ ...next, verdict: f.verdict, cluster: f.cluster, page: 1 });
      // Nothing changed: the same address again must not add an entry, or Back looks dead.
      void navigate(to, { replace: to === incidentsHref(f) });
    }}>
      <Label>From<Input type="date" name="from" value={draft.from} onChange={on("from")} /></Label>
      <Label>To<Input type="date" name="to" value={draft.to} onChange={on("to")} /></Label>
      <Label>Alert<Input type="text" name="alertname" value={draft.alertname} onChange={on("alertname")} placeholder="KubePodCrashLooping" {...ident} /></Label>
      <Label>Namespace<Input type="text" name="namespace" value={draft.namespace} onChange={on("namespace")} placeholder="prod" {...ident} /></Label>
      <Label>Severity
        <Select name="severity" value={draft.severity} onChange={on("severity")}>
          <option value="">any</option>
          {severities.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
      </Label>
      <Label>State
        <Select name="resolved" value={draft.resolved} onChange={on("resolved")}>
          <option value="">any</option><option value="true">resolved</option><option value="false">firing</option>
        </Select>
      </Label>
      <div className="actions">
        <Button type="submit">Apply filters</Button>
        {filtered && <Link to="/incidents">Clear</Link>}
      </div>
    </form>
  );
}
