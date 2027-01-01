import { Link } from "react-router";
import type { components } from "../../api/schema";
import { fmtWhenIn } from "../../lib/format";
import { Said, spoken, Written } from "../memory/Said";
import { threadHref } from "../memory/threads";

/** The last question of the dashboard in the incident's thread and what the agent said to it, as the agent gives them, whoever asked. */
export function Asked({ q, me, ts }: { q: components["schemas"]["AskedQuestion"]; me: string; ts: string }) {
  return (
    <>
      <div className="nj-talk">
        {/* What was typed is not Slack's text: "other" shows the mentions and leaves & < > as they are. */}
        <Said who={`${q.by === me ? "You" : q.by}, ${fmtWhenIn(q.asked_at, new Date())}`} face="other" texts={[q.text]} />
        {q.answer && <Said who="The agent" face="agent" texts={[q.answer]} posted />}
        {q.answer && q.warning && <><p className="nj-marker">A warning, posted under the answer</p><div className="nj-said__text nj-bad"><Written text={spoken(q.warning)} /></div></>}
      </div>
      <Link className="nj-link" to={threadHref(ts)}>Read the whole conversation</Link>
    </>
  );
}
