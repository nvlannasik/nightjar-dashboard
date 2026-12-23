import { Link, Navigate, useLocation, useParams } from "react-router";
import { IconPostmortem } from "../app/icons";
import { usePostmortem } from "../api/queries";
import { downloadText } from "../lib/download";
import { useNow } from "../lib/useNow";
import { Empty } from "../ui/blocks";
import { QueryView } from "../ui/query";
import { When } from "../ui/time";
import { Markdown } from "../text/markdown";
import { Who } from "./incident/Remediations";

function NoDraft({ id }: { id: number | null }) {
  return (
    <div className="doc">
      <title>No postmortem draft yet · Nightjar</title>
      <h1>No postmortem draft yet</h1>
      <Empty icon={<IconPostmortem />} headline={id ? `Incident #${id} has none.` : "There is nothing at this address."}
        next="Mention the agent with @agent postmortem in the incident's Slack thread, and the draft appears here." />
      <p className="actions">
        {id && <Link className="standalone" to={`/incidents/${id}`}>Incident #{id}</Link>}
        <Link className="standalone" to="/postmortems">All postmortems</Link>
      </p>
    </div>
  );
}

function Draft({ id }: { id: number }) {
  const q = usePostmortem(id);
  const now = useNow();
  return (
    <QueryView query={q} notFound={<NoDraft id={id} />}>
      {(pm) => (
        <div className="doc">
          <title>Postmortem draft · Nightjar</title>
          <p className="eyebrow">Incident #{id}</p>
          <h1>Postmortem draft</h1>
          <div className="title-meta">
            <span className="meta">
              Generated <When at={pm.created_at} now={now} />{pm.requested_by ? <> by <Who p={pm.requested_by} /></> : ", automatically"} · backend <span translate="no">{pm.backend ?? "unknown"}</span>
            </span>
            <span className="page-actions">
              <Link className="standalone" to="/postmortems">← All postmortems</Link>
              <Link className="standalone" to={`/incidents/${id}`}>← Incident #{id}</Link>
              <button type="button" className="standalone primary" onClick={() => downloadText(`postmortem-${id}.md`, pm.markdown)}>Download Markdown</button>
            </span>
          </div>
          <p className="meta">A draft: facts (timeline, durations) are rendered from data and the model never writes them; the narrative sections are drafted by the model and marked as a draft for review. Review before sharing.</p>
          <h2 className="sr-only">Draft</h2>
          <div className="card rca-card pm-doc"><Markdown source={pm.markdown} /></div>
        </div>
      )}
    </QueryView>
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
  return Number.isSafeInteger(id) ? <Draft id={id} /> : <NoDraft id={null} />;
}
