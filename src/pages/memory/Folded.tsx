/**
 * A text of a few lines, whole: the first line shows, and the rest is one press away. Nothing is cut: the words the model wrote
 * are all on the page, and a reader who wants the rest has the control for it.
 */
export function Folded({ text }: { text: string }) {
  const lines = text.split("\n");
  const at = Math.max(0, lines.findIndex((l) => l.trim() !== ""));
  const rest = lines.slice(at + 1).join("\n");
  return (
    <>
      <span className="nj-pre">{lines[at]}</span>
      {rest.trim() !== "" && <details className="nj-fold"><summary>Show the rest</summary><span className="nj-pre">{rest}</span></details>}
    </>
  );
}
