import type { components } from "../../api/schema";
import { Alert, Harness, Related, Said } from "./Said";
import { Trace } from "./Trace";
import { cutTurn, isHarnessNotice } from "./turns";

type Message = components["schemas"]["ThreadMessage"];

// The record has no time and no name for a message, so a person is "A person" and nothing is dated.
const SPEAKERS: Record<string, { who: string; face: "person" | "agent" | "other" }> = {
  user: { who: "A person", face: "person" },
  agent: { who: "The agent", face: "agent" },
};

/** What a user turn's text is: the alert the agent gave the model, a person's words, or the harness' own notice. */
function UserText({ text }: { text: string }) {
  if (isHarnessNotice(text)) return <Harness text={text} />;
  const c = cutTurn(text);
  if (c.kind === "related") return <Related text={c.text} before={c.before} />;
  if (c.kind === "harness") return <Harness text={c.text} before={c.before} />;
  return c.kind === "alert" ? <Alert text={c.text} before={c.before} /> : <Said who={SPEAKERS.user!.who} face="person" texts={[c.text]} before={c.before} />;
}

/**
 * One message of the conversation. A person and the agent speak; a tool's answer and the harness's own words are lines between
 * the speakers, because nobody said them. A role this page does not know is named as that and its text is still shown.
 */
export function Turn({ m }: { m: Message }) {
  const empty = m.texts.length + m.calls.length + m.results.length + m.other.length === 0;
  if (empty) return <p className="nj-marker">An empty message.</p>;
  const voice = m.role === "tool" || m.role === "harness";
  const speaker = SPEAKERS[m.role] ?? { who: "A speaker this page does not know", face: "other" as const };
  return (
    <>
      {m.role === "user" ? m.texts.map((t, i) => <UserText key={i} text={t} />)
        : m.texts.length > 0 && (voice ? m.texts.map((t, i) => <Harness key={i} text={t} />) : <Said who={speaker.who} face={speaker.face} texts={m.texts} />)}
      <Trace calls={m.calls} results={m.results} />
      {m.other.length > 0 && <p className="nj-marker">This message also holds {m.other.length === 1 ? "a block that is" : "blocks that are"} not shown: {m.other.join(", ")}.</p>}
    </>
  );
}
