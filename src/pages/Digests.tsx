import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router";
import { useDigests } from "../api/queries";
import { fmtInt } from "../lib/format";
import { useHashScroll } from "../lib/useHashScroll";
import { useNow } from "../lib/useNow";
import { DigestBody, digestPlain, parseDigest } from "../text/digest";
import { Live, Page, PageHead, Pick, Picks, Split } from "../ui/page";
import { Bone, Read, SceneBones } from "../ui/read";
import { Scene } from "../ui/scene";
import { dayInWords, dayName, dayOfHash, gist } from "./digests/days";

/** The API returns at most this many days (the newest); a list of exactly this many is cut. */
const DIGEST_CUT = 30;

const Waiting = () => (
  <>
    <SceneBones label="Loading the digests" />
    <Page><Bone w="min(560px, 90%)" h={24} /><Bone w="min(640px, 100%)" h={160} /></Page>
  </>
);

/** What the agent posted each morning, newest first; one day at a time, the one the address names or the newest. */
export function Digests() {
  const q = useDigests();
  const now = useNow();
  const { hash } = useLocation();
  const items = q.data?.items;
  // Parsed once per read, not on every tick of the clock.
  const parsed = useMemo(() => new Map((items ?? []).map((r) => [r.day, parseDigest(r.text)])), [items]);
  // The day the reader found: a newer one that arrives while the page is open does not move them.
  const [first, setFirst] = useState<string | null>(null);
  if (first === null && items?.length) setFirst(items[0]!.day);
  const named = dayOfHash(hash);
  const shown = items?.find((r) => r.day === named) ?? items?.find((r) => r.day === first) ?? items?.[0];
  // On a phone the days are a strip: it is scrolled so that the one shown is seen.
  const strip = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = strip.current;
    const at = nav?.querySelector<HTMLElement>("[aria-current=true]");
    if (!nav || !at) return;
    const a = at.getBoundingClientRect();
    const n = nav.getBoundingClientRect();
    nav.scrollTo?.({ left: nav.scrollLeft + a.left - n.left - 20 });
  }, [shown?.day]);
  useHashScroll(items !== undefined);
  // Choosing a day is said (not on arrival): the focus stays on the link, and this is what a screen reader hears.
  const [prev, setPrev] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  if (shown && shown.day !== prev) {
    setPrev(shown.day);
    if (prev !== null) setSaid(`Showing ${dayInWords(shown.day, now)}`);
  }

  const note = items?.length ? `${items.length === DIGEST_CUT ? "The latest " : ""}${fmtInt(items.length)} day${items.length === 1 ? "" : "s"}` : null;
  return (
    <>
      <PageHead crumbs={["Digests"]} live={q.data && <><Live at={q.dataUpdatedAt} failed={q.isError} />{note && <span className="nj-muted nj-small">{note}</span>}</>} />
      <p className="nj-sr" role="status">{said}</p>
      <Read query={q} what="The daily digests" loading={<Waiting />}>
        {({ items }) => {
          if (!shown) return <Scene title="No digest yet" lede={<>The first one is posted to the alert channel at the time set for it. <code translate="no">@agent digest</code> shows today&apos;s in Slack.</>} />;
          const d = parsed.get(shown.day)!;
          const words = dayInWords(shown.day, now);
          return (
            <>
              <Scene id={`digest-${shown.day}`} title={d.summary ? digestPlain(d.summary) : `The digest of ${words}`} lede={`${words}. Counted from the record, no model was asked.`} />
              <Split side="left">
                <Picks label="Days" ref={strip}>
                  {items.map((r) => {
                    const line = parsed.get(r.day)!.summary;
                    const whole = line ? digestPlain(line) : undefined;
                    const title = dayName(r.day, now);
                    return <Pick key={r.day} to={`#digest-${r.day}`} title={title} sub={whole && gist(whole)} name={whole && `${title}, ${whole}`} current={r.day === shown.day} />;
                  })}
                </Picks>
                <Page><DigestBody digest={d} /></Page>
              </Split>
            </>
          );
        }}
      </Read>
    </>
  );
}
