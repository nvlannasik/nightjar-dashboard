import type { components } from "../../api/schema";
import { Alert, Harness, Said } from "./Said";
import { Trace } from "./Trace";

type Message = components["schemas"]["ThreadMessage"];

// The record has no time and no name for a message, so a person is "A person" and nothing is dated.
const SPEAKERS: Record<string, { who: string; face: "person" | "agent" | "other" }> = {
  user: { who: "A person", face: "person" },
  agent: { who: "The agent", face: "agent" },
};

/**
 * One message of the conversation. A person and the agent speak; a tool's answer and the harness's own words are lines between
 * the speakers, because nobody said them. A role this page does not know is named as that and its text is still shown.
 */
// The agent writes the text that opens an alert's thread: it begins with the alert's name (":alert: *Name*"), and a thread that belongs to an incident opens with it.
const ALERT_HEAD = /^(:alert:|🚨)\s/;

export function Turn({ m, opening = false, hasIncident = false }: { m: Message; opening?: boolean; hasIncident?: boolean }) {
  const empty = m.texts.length + m.calls.length + m.results.length + m.other.length === 0;
  if (empty) return <p className="nj-marker">An empty message.</p>;
  if (opening && m.role === "user" && m.texts.length > 0 && (hasIncident || ALERT_HEAD.test(m.texts[0]!))) {
    return <Alert texts={m.texts} />;
  }
  const voice = m.role === "tool" || m.role === "harness";
  const speaker = SPEAKERS[m.role] ?? { who: "A speaker this page does not know", face: "other" as const };
  return (
    <>
      {m.texts.length > 0 && (voice ? m.texts.map((t, i) => <Harness key={i} text={t} />) : <Said who={speaker.who} face={speaker.face} texts={m.texts} />)}
      <Trace calls={m.calls} results={m.results} />
      {m.other.length > 0 && <p className="nj-marker">This message also holds {m.other.length === 1 ? "a block that is" : "blocks that are"} not shown: {m.other.join(", ")}.</p>}
    </>
  );
}
