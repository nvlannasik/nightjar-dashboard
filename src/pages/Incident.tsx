import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router";
import { ApiError } from "../api/client";
import { useHarness, useIncident, useIncidents } from "../api/queries";
import { atLeast, useMe } from "../auth/useMe";
import { titleOf } from "../lib/titles";
import { useHashScroll } from "../lib/useHashScroll";
import { useNowAt } from "../lib/useNow";
import { LinkButton } from "../ui/button";
import { Live, Page, PageHead } from "../ui/page";
import { Bone, Read, SceneBones } from "../ui/read";
import { Perch, Scene } from "../ui/scene";
import { Body, partsOf } from "./incident/Body";
import { DecideDialog, type Decision } from "./incident/DecideDialog";
import { blockOf } from "./incident/IncidentBlock";
import { harnessEvents } from "./incident/Harness";
import { Opening } from "./incident/Opening";
import { NOT_KNOWN, SENT } from "./incident/said";
import { waitsFor } from "./incident/way";

const FOLLOW_EVERY_MS = 2000;
const FOLLOW_FOR_MS = 3 * 60_000;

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
  // `fix` is set while it is not known whether the decision on that fix was taken (its answer was lost).
  const [follow, setFollow] = useState<{ at: number; fix?: number } | null>(null);
  const q = useIncident(id, true, follow === null ? true : FOLLOW_EVERY_MS);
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
    [d?.progress.until, ...(d?.remediations.map((r) => r.check?.due_at) ?? [])],
  );
  useHashScroll(d !== undefined);

  useEffect(() => {
    if (follow === null) return;
    const t = setTimeout(() => setFollow(null), Math.max(0, follow.at + FOLLOW_FOR_MS - Date.now()));
    return () => clearTimeout(t);
  }, [follow]);
  if (follow !== null && d && q.dataUpdatedAt >= follow.at) {
    // The first read made after a lost answer: a fix still waiting was not taken; anything else goes on as after an accepted one.
    const fix = d.remediations.find((r) => r.id === follow.fix);
    if (follow.fix !== undefined) setFollow(fix && waitsFor(d, fix, now) ? null : { at: follow.at });
    else if (stage !== undefined && stage !== "needs_you" && stage !== "applying") setFollow(null);
  }
  const said = follow === null ? null : follow.fix === undefined ? SENT : NOT_KNOWN;

  const missing = h.error instanceof ApiError && h.error.status === 404;
  const harness = dev && !missing && (!h.data || harnessEvents(h.data.items).length > 0) ? h : null;
  const title = d ? titleOf(d) : `Incident #${id}`;
  // A decision that was sent (accepted, or its answer lost) is followed: no live buttons until the read says what became of it.
  const block = d ? blockOf(q, now, !!role && atLeast(role, "admin"), said, (kind, rid) => setAsking({ kind, id: rid })) : null;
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
  return (
    <>
      <PageHead crumbs={[{ label: "Incidents", to: "/incidents" }, `#${id}`]} title={title} live={d && <Live at={q.dataUpdatedAt} failed={q.isError} />} />
      <Read query={q} what={`Incident #${id}`} loading={<Waiting />} notFound={<Missing id={String(id)} />}>
        {(d) => (
          <>
            <Opening d={d} now={now} lede={lede} clusters={list.isError || (list.data?.clusters.length ?? 0) > 1} block={block !== null} />
            <Body d={d} now={now} block={block} harness={harness} parts={parts} />
            {asking && <DecideDialog d={d} id={asking.id} kind={asking.kind} now={now} readAt={q.dataUpdatedAt} onClose={closed} onSent={sent} onFollow={() => setFollow({ at: Date.now(), fix: asking.id })} />}
            <p className="nj-sr" role="status">{said}</p>
          </>
        )}
      </Read>
    </>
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
