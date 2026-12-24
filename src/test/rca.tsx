import { analysisOf } from "../text/RcaView";
import { Section } from "../ui/page";

/** The whole analysis, section after section, as the incident page lays it out (Evidence and Ruled out last). */
export function Rca({ text }: { text: string }) {
  const { parts } = analysisOf(text);
  return <>{[...parts.filter((p) => !p.late), ...parts.filter((p) => p.late)].map((p) => <Section key={p.id} id={p.id} title={p.title}>{p.node}</Section>)}</>;
}
