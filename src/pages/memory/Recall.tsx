import type { components } from "../../api/schema";
import { Section } from "../../ui/page";
import { Code } from "../../ui/code";

type Recall = components["schemas"]["MemoryKeyDetail"]["recall"];

/**
 * The text the agent's own recall puts in front of the model, as it is. `null` is a read that failed, which is not an empty text:
 * the first says nothing about the alert, the second says the model starts without a memory of it.
 */
export function RecallPane({ recall, anyNamespace }: { recall: Recall; anyNamespace: boolean }) {
  const parts: [string, string, string][] = recall ? [
    ["About earlier incidents", recall.incidents, "Nothing about earlier incidents."],
    ["About earlier fixes", recall.remediations, "Nothing about earlier fixes."],
  ] : [];
  const none = recall !== null && parts.every(([, text]) => text.trim() === "");
  return (
    <Section title="What the model reads first">
      {anyNamespace && <p className="nj-muted nj-small">This alert has no namespace. The agent's recall reads incidents of any namespace for it, so the text can name a cause that is not among the rows on this page.</p>}
      {recall === null ? <p>The agent's memory could not be read.</p>
        : none ? <p>Nothing: the model starts without a memory of this alert.</p>
        : parts.map(([label, text, empty]) => text.trim() === "" ? <p key={label} className="nj-muted">{empty}</p> : <Code key={label} label={label} text={text} />)}
      {/* The agent's recall for a live alert also looks for wording; this read is made without the alert's text. */}
      {recall !== null && <p className="nj-muted nj-small">A live alert can also bring earlier incidents of other alerts whose recorded cause shares wording with it. This page is asked without the alert's text, so it does not show them.</p>}
    </Section>
  );
}
