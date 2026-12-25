import { useMemo, type ReactNode } from "react";
import { useHashScroll } from "../../lib/useHashScroll";
import { Markdown, tocOf } from "../../text/markdown";
import { Button } from "../../ui/button";
import { useCopy } from "../../ui/code";
import { Aside, OnThisPage, Page, PageHead, Split } from "../../ui/page";
import { Scene } from "../../ui/scene";

/**
 * A text the agent is given, read as a document: the text in the reader, "Copy", and a pane with what it is and where its headings are.
 * The rules and a playbook are one kind of page.
 */
export function DocPage({ parent, crumb, title, lede, source, about, label }: {
  parent: { label: string; to: string }; crumb: string; title: ReactNode; lede: ReactNode; source: string; about: ReactNode; label: string;
}) {
  const copy = useCopy(source);
  const toc = useMemo(() => tocOf(source), [source]);
  useHashScroll(true);
  const said = copy.said === "copied" ? "Copied" : copy.said === "failed" ? "Could not copy" : "";
  return (
    <>
      <PageHead crumbs={[parent, crumb]}>
        {copy.can && <Button kind="quiet" icon={copy.said === "copied" ? "cleared" : "copy"} onClick={copy.copy}>{said || "Copy"}</Button>}
        <span className="nj-sr" role="status">{said}</span>
      </PageHead>
      <Scene title={title} lede={lede} />
      <Split side="right">
        <Page><Markdown source={source} /></Page>
        <Aside label={label}>
          {about}
          {toc.length > 0 && <OnThisPage entries={toc} />}
        </Aside>
      </Split>
    </>
  );
}
