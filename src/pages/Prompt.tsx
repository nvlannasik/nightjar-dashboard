import { useAgentPrompt } from "../api/queries";
import { fmtInt } from "../lib/format";
import { PageHead } from "../ui/page";
import { Read, SceneBones } from "../ui/read";
import { Kv } from "../ui/rows";
import { DocPage } from "./context/DocPage";

const CONTEXT = { label: "Context", to: "/context" };

/** The rules: the text the running process sends as the system prompt, whole. */
export function Prompt() {
  const q = useAgentPrompt();
  return (
    <Read query={q} what="The rules" loading={<><PageHead crumbs={[CONTEXT, "The rules"]} /><SceneBones label="Loading the rules" /></>}>
      {(p) => (
        <DocPage parent={CONTEXT} crumb="The rules" title="The rules" label="About the rules" source={p.body}
          lede="The text the running process sends as the system prompt of every investigation, as it holds it now."
          about={<Kv rows={[["Lines", fmtInt(p.lines)], ["Characters", fmtInt(p.chars)], ["Tokens", `about ${fmtInt(p.tokens)}`]]} />} />
      )}
    </Read>
  );
}
