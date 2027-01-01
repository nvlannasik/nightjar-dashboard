import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useParams } from "react-router";
import type { components } from "../api/schema";
import { ApiError } from "../api/client";
import { useHarness, useIncident, useIncidents } from "../api/queries";
import { atLeast, useMe } from "../auth/useMe";
import { titleOf } from "../lib/titles";
import { useHashScroll } from "../lib/useHashScroll";
import { useNowAt } from "../lib/useNow";
import { LinkButton } from "../ui/button";
import { Ask } from "../ui/ask";
import { Live, Page, PageHead } from "../ui/page";
import { Bone, Read, SceneBones } from "../ui/read";
import { Perch, Scene } from "../ui/scene";
import { Turn } from "./memory/Turn";
import { Body, partsOf } from "./incident/Body";
import { DecideDialog, type Decision } from "./incident/DecideDialog";
import { useFollow, useRereading } from "./incident/useFollow";
import { CheckAwaited, useUnchecked } from "./incident/useUnchecked";
import { blockOf } from "./incident/IncidentBlock";
import { harnessEvents } from "./incident/Harness";
import { Opening } from "./incident/Opening";
import { NOT_KNOWN, SENT } from "./incident/said";
import { closing } from "./incident/way";

const FOLLOW_EVERY_MS = 2000;

const talkOf = (fresh: components["schemas"]["ThreadMessage"][]) => <div className="nj-talk">{fresh.map((m, i) => <Turn key={i} m={m} />)}</div>;

function Missing({ id }: { id: string }) {
  return (
    <Scene title={`There is no incident #${id}`} lede="It may have been removed, or the address has a typing mistake." foot={<LinkButton to="/incidents" kind="primary">All incidents</LinkButton>}>
      <Perch units={[]} label="" bird="asleep" />
    </Scene>
  );
}

const Waiting = () => (
  <>
    <SceneBones label="Loading the incident" />
    <Page><Bone w="min(720px, 100%)" h={96} /><Bone w="min(560px, 90%)" h={24} /><Bone w="min(640px, 100%)" h={160} /></Page>
  </>
);

function Loaded({ id }: { id: number }) {
  const qc = useQueryClient();
  // After a decision the page asks every 2 seconds, until the stage has left `needs_you` and `applying` or for 3 minutes.
  // `fix` is set while it is not known whether the decision on that fix was taken (its answer was lost): that is followed until a read says.
  const [follow, setFollow, slowed] = useFollow();
  const unchecked = useUnchecked();
  const fast = (follow !== null && slowed !== follow.at) || unchecked.fresh();
  const q = useIncident(id, true, fast ? FOLLOW_EVERY_MS : true);
  const [asking, setAsking] = useState<{ kind: Decision; id: number } | null>(null);
  // A read_only user's request would be a 403, and a 403 replaces the whole page with Forbidden.
  const role = useMe().data?.user.role;
  const dev = !!role && atLeast(role, "developer");
  const h = useHarness(id, dev);
  // The cluster is named in the night only where there is more than one: the list knows how many there are.
  const list = useIncidents({ state: "open" }, { live: false });
  const d = q.data;
  const stage = d?.progress.stage;
  const now = useNowAt(
    stage === "needs_you" ? [d?.progress.until] : [],
    [d?.progress.until, unchecked.until, ...(d?.remediations.map((r) => r.check?.due_at) ?? [])],
  );
  useHashScroll(d !== undefined);

  const last = d?.remediations.at(-1);
  // The window ended and the last read still says it is open: the read happens now, and again until it says what became of it.
  useRereading(!!d && !!last && closing(d, last, now) && !(follow !== null && slowed === follow.at), id);
  const waiting = unchecked.observe(d, now);
  if (follow !== null && d && q.dataUpdatedAt >= follow.at) {
    // The first read made after a lost answer: a fix still proposed was not taken; anything else goes on as after an accepted one.
    // After 3 minutes a follow with a read behind it ends whatever the stage says.
    const fix = d.remediations.find((r) => r.id === follow.fix);
    if (follow.fix !== undefined) setFollow(fix?.status === "proposed" ? null : { at: follow.at });
    else if (slowed === follow.at || (stage !== undefined && stage !== "needs_you" && stage !== "applying" && !waiting)) setFollow(null);
  }
  const said = follow === null ? null : follow.fix === undefined ? SENT : NOT_KNOWN;

  const missing = h.error instanceof ApiError && h.error.status === 404;
  const harness = dev && !missing && (!h.data || harnessEvents(h.data.items).length > 0) ? h : null;
  const title = d ? titleOf(d) : `Incident #${id}`;
  // A decision that was sent (accepted, or its answer lost) is followed: no live buttons until the read says what became of it.
  const block = d ? blockOf(q, now, !!role && atLeast(role, "admin"), said, waiting, (kind, rid) => setAsking({ kind, id: rid })) : null;
  // Parsed once per text, not on every tick of the clock.
  const rca = d?.rca ?? "";
  const merged = d?.parent_id != null;
  const { parts, lede } = useMemo(() => partsOf(rca, merged), [rca, merged]);

  // The button that opened the dialog may be gone when it closes (the block has moved on): the focus goes to the block, or what took its place.
  function closed() {
    setAsking(null);
    setTimeout(() => document.querySelector<HTMLElement>(".nj-block")?.focus(), 50);
  }
  function sent() {
    closed();
    setFollow({ at: Date.now() });
    void qc.invalidateQueries({ queryKey: ["incident", id] });
    void qc.invalidateQueries({ queryKey: ["incidents"] });
    void qc.invalidateQueries({ queryKey: ["open-count"] });
  }
  // The answer may have led to an approval card or changed the incident.
  function answered() {
    void qc.invalidateQueries({ queryKey: ["incident", id] });
    void qc.invalidateQueries({ queryKey: ["incidents"] });
    void qc.invalidateQueries({ queryKey: ["open-count"] });
  }
  return (
    <CheckAwaited.Provider value={waiting}>
      <PageHead crumbs={[{ label: "Incidents", to: "/incidents" }, d?.headline?.trim() ? title : `#${id}`]} title={title} live={d && <Live at={q.dataUpdatedAt} failed={q.isError} />} />
      <Read query={q} what={`Incident #${id}`} loading={<Waiting />} notFound={<Missing id={String(id)} />}>
        {(d) => (
          <>
            <Opening d={d} now={now} lede={lede} clusters={list.isError || (list.data?.clusters.length ?? 0) > 1} block={block !== null} />
            <Body d={d} now={now} block={block} harness={harness} parts={parts} ask={<Ask ts={d.slack?.thread_ts} label="Ask about this incident" send="Ask" talk={talkOf} onAnswered={answered} />} />
            {asking && <DecideDialog d={d} id={asking.id} kind={asking.kind} now={now} readAt={q.dataUpdatedAt} onClose={closed} onSent={sent} onFollow={() => setFollow({ at: Date.now(), fix: asking.id })} />}
            <p className="nj-sr" role="status">{said}</p>
          </>
        )}
      </Read>
    </CheckAwaited.Provider>
  );
}

export function Incident() {
  const raw = useParams().id ?? "";
  // Only a positive integer the API can take; anything else is answered without a request.
  const id = /^[1-9]\d*$/.test(raw) ? Number(raw) : NaN;
  if (Number.isSafeInteger(id)) return <Loaded key={id} id={id} />;
  return (
    <>
      <PageHead crumbs={[{ label: "Incidents", to: "/incidents" }, "Not found"]} title={`There is no incident #${raw}`} />
      <Missing id={raw} />
    </>
  );
}
