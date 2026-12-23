import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import { IconRepeat } from "../app/icons";
import { useDigests } from "../api/queries";
import type { components } from "../api/schema";
import { fmtDay, fmtInt } from "../lib/format";
import { useHashScroll } from "../lib/useHashScroll";
import { Empty, PageHead } from "../ui/blocks";
import { QueryView } from "../ui/query";
import { DigestBody, digestInline, parseDigest } from "../text/digest";

type Row = components["schemas"]["Digest"];

// A <summary> takes phrasing and heading content only, so the day (a heading) and the summary
// line (a span) are its direct children, laid out by the stylesheet's grid.
function Day({ row, first }: { row: Row; first: boolean }) {
  const id = `digest-${row.day}`;
  const d = parseDigest(row.text);
  const el = useRef<HTMLDetailsElement>(null);
  // Where the day STARTS: a newer day arriving makes this one no longer the first, and React
  // would then shut it under the reader. After mount only the reader and the hash change it.
  const [start] = useState(first);
  // A link to a folded day opens it, on the DOM element itself: the browser owns the open state
  // (the reader's own clicks), and `first` only sets where it starts. The hash is followed on
  // the open page too; a day the reader folded stays folded until a navigation names it again.
  const { hash, key } = useLocation();
  useEffect(() => {
    let h = hash.slice(1);
    try { h = decodeURIComponent(h); } catch { /* the raw text is the best guess */ }
    if (h === id && el.current) el.current.open = true;
  }, [hash, key, id]);
  return (
    <details ref={el} className="card flush digest-day" id={id} open={start}>
      <summary>
        <h2 className="card-title"><time dateTime={row.day}>{fmtDay(row.day)}</time></h2>
        {d.summary && <span className="digest-gist">{digestInline(d.summary)}</span>}
      </summary>
      <DigestBody digest={d} />
    </details>
  );
}

/** The API returns at most this many days (the newest); a list of exactly this many is cut. */
const DIGEST_CUT = 30;

/** What the agent posted each morning, newest first; only the newest day is open. */
export function Digests() {
  const q = useDigests();
  const n = q.data?.items.length;
  // The days are not there until the data is: a hash in the address scrolls once they are.
  useHashScroll(q.data !== undefined);
  return (
    <>
      <title>Daily digests · Nightjar</title>
      <PageHead eyebrow="Monitor" title="Daily digests"
        lede={<>{n ? `${n === DIGEST_CUT ? "The latest " : ""}${fmtInt(n)} day${n === 1 ? "" : "s"} · ` : ""}what the agent posted each morning, newest first: hosts, control plane, what was firing, GitOps, the last day's investigations and the noisy alerts. Built from data, no model.</>} />
      <QueryView query={q}>
        {({ items }) => items.length === 0 ? (
          <Empty headline="No digest yet." icon={<IconRepeat />}
            next="The first one is posted to the alert channel at DIGEST_TIME (08:00 Asia/Jakarta on dev); @agent digest shows today's in Slack." />
        ) : <>{items.map((r, i) => <Day key={r.day} row={r} first={i === 0} />)}</>}
      </QueryView>
    </>
  );
}
