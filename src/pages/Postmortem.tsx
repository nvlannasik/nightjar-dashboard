import { useMemo } from "react";
import { Link, Navigate, useLocation, useParams } from "react-router";
import { ApiError } from "../api/client";
import { usePostmortem } from "../api/queries";
import { downloadText } from "../lib/download";
import { useHashScroll } from "../lib/useHashScroll";
import { Markdown, outlineOf, takeTitle } from "../text/markdown";
import { Button, LinkButton } from "../ui/button";
import { useCopy } from "../ui/code";
import { Aside, OnThisPage, Page, PageHead, Split } from "../ui/page";
import { Bone, Read, SceneBones } from "../ui/read";
import { Kv } from "../ui/rows";
import { Perch, Scene } from "../ui/scene";
import { At } from "../ui/time";
import { whoText } from "../ui/who";
import { useNow } from "../lib/useNow";
import { HowMade } from "./postmortem/How";

const NONE = "No postmortem draft yet";

/** Nothing to read at this address: an incident with no draft, or an address that is no incident. */
function NoDraft({ id }: { id: number | null }) {
  return (
    <Scene title={NONE} lede={<>{id ? `Incident #${id} has none.` : "There is nothing at this address."} <HowMade /></>}
      foot={<>{id && <LinkButton to={`/incidents/${id}`}>Incident #{id}</LinkButton>}<LinkButton to="/postmortems" kind="primary">All postmortems</LinkButton></>}>
      <Perch units={[]} label="" bird="asleep" />
    </Scene>
  );
}

const Waiting = () => (
  <>
    <SceneBones label="Loading the draft" />
    <Page><Bone w="min(720px, 100%)" h={96} /><Bone w="min(560px, 90%)" h={24} /><Bone w="min(640px, 100%)" h={160} /></Page>
  </>
);

function Draft({ id }: { id: number }) {
  const q = usePostmortem(id);
  const now = useNow();
  const pm = q.data;
  const copy = useCopy(pm?.markdown ?? "");
  useHashScroll(pm !== undefined);
  // The draft's own `# heading` is the page's heading and is not said again in the text.
  const { title, rest, toc } = useMemo(() => {
    const t = takeTitle(pm?.markdown ?? "");
    const rest = t ? t.rest : (pm?.markdown ?? "");
    const outline = outlineOf(rest);
    const top = Math.min(...outline.map((h) => h.level));
    return { title: t?.title ?? null, rest, toc: outline.filter((h) => h.level === top).map((h) => ({ id: h.id, title: h.text })) };
  }, [pm?.markdown]);
  const none = !pm && q.error instanceof ApiError && q.error.status === 404;
  const heading = none ? NONE : title ?? `Postmortem of incident #${id}`;
  return (
    <>
      <PageHead crumbs={[{ label: "Postmortems", to: "/postmortems" }, `Incident #${id}`]} title={heading}>
        {pm && copy.can && <Button kind="quiet" icon={copy.said === "copied" ? "cleared" : "copy"} onClick={copy.copy}>{copy.said === "copied" ? "Copied" : copy.said === "failed" ? "Could not copy" : "Copy Markdown"}</Button>}
        {pm && <Button icon="download" onClick={() => downloadText(`postmortem-${id}.md`, pm.markdown)}>Download</Button>}
        <span className="nj-sr" role="status">{copy.said === "copied" ? "Copied" : copy.said === "failed" ? "Could not copy" : ""}</span>
      </PageHead>
      <Read query={q} what={`The draft of incident #${id}`} loading={<Waiting />} notFound={<NoDraft id={id} />}>
        {(pm) => (
          <>
            <Scene title={heading} lede="A draft. Times and durations come from the record, the story around them was written by the model. Read it before you share it." />
            <Split side="right">
              <Page><Markdown source={rest} /></Page>
              <Aside label="About this draft">
                <Kv rows={[
                  ["Drafted", <At key="at" at={pm.created_at} now={now} />],
                  ["Asked for by", pm.requested_by ? whoText(pm.requested_by) : "Nobody, the agent wrote it by itself"],
                  ["Written by", <span key="b" translate="no">{pm.backend ?? "unknown"}</span>],
                  ["Incident", <Link key="i" className="nj-link" to={`/incidents/${id}`}>#{id}</Link>],
                ]} />
                {toc.length > 0 && <OnThisPage entries={toc} />}
              </Aside>
            </Split>
          </>
        )}
      </Read>
    </>
  );
}

/** The old address of the download: the file is made in the browser now (nginx forwards only /api/v1/). */
export function DraftFile() {
  const { search, hash } = useLocation();
  return <Navigate replace to={`/incidents/${useParams().id ?? ""}/postmortem${search}${hash}`} />;
}

export function Postmortem() {
  const raw = useParams().id ?? "";
  // Only a positive integer the API can take; anything else is answered without a request.
  const id = /^[1-9]\d*$/.test(raw) ? Number(raw) : NaN;
  if (Number.isSafeInteger(id)) return <Draft key={id} id={id} />;
  return (
    <>
      <PageHead crumbs={[{ label: "Postmortems", to: "/postmortems" }, "Not found"]} title={NONE} />
      <NoDraft id={null} />
    </>
  );
}
