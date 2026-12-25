import { useParams } from "react-router";
import { useAgentSkill } from "../api/queries";
import { fmtInt } from "../lib/format";
import { NotHere } from "../ui/nothere";
import { PageHead } from "../ui/page";
import { Read, SceneBones } from "../ui/read";
import { Kv } from "../ui/rows";
import { modeWords } from "./context/budget";
import { DocPage } from "./context/DocPage";
import { Pattern } from "./context/Pattern";

const CONTEXT = { label: "Context", to: "/context" };
const BACK = { to: "/context", label: "Back to the context" };
const NOT_HERE = "There is no playbook of that name.";
// What the agent gives a playbook as its name (lower case, digits, hyphens); any other address names none, and nothing is asked for it.
const NAME = /^[a-z0-9-]{1,128}$/;

/** One playbook, whole: what it adds, when it is carried, and its text. */
export const Skill = () => <One key={useParams().skill} name={useParams().skill ?? ""} />;

function One({ name }: { name: string }) {
  const valid = NAME.test(name);
  const q = useAgentSkill(name, valid);
  const gone = <><PageHead crumbs={[CONTEXT, "Not found"]} title="Playbook not found" /><NotHere title={NOT_HERE} back={BACK} /></>;
  if (!valid) return gone;
  return (
    <Read query={q} what="The playbook" loading={<><PageHead crumbs={[CONTEXT, name]} /><SceneBones label="Loading the playbook" /></>} notFound={gone}>
      {(s) => (
        <DocPage parent={CONTEXT} crumb={s.name} label="About this playbook" source={s.body}
          title={<span translate="no">{s.name}</span>} lede={s.description}
          about={<Kv rows={[
            ["Loaded for", s.always ? "Always, in every investigation" : modeWords(s.when) ? <span className="nj-cap">{modeWords(s.when)}</span> : <>When this pattern matches, ignoring case<Pattern text={s.when} /></>],
            ["Characters", `${fmtInt(s.chars)} of ${fmtInt(s.max_chars)}`],
          ]} />} />
      )}
    </Read>
  );
}
