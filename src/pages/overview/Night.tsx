import { memo, type ReactNode } from "react";
import type { components } from "../../api/schema";
import { Perch, Scene, type Unit } from "../../ui/scene";
import { fmtInt } from "../../lib/format";
import { CLASSES, blocksOf, classTotals, dayLink, peakOf } from "./model";
import { WINDOW_LABEL, bucketLabel } from "./series";

type O = components["schemas"]["Overview"];
type Point = O["series"][number];

const incidents = (n: number) => `${fmtInt(n)} ${n === 1 ? "incident" : "incidents"}`;
const long = (at: string, bucket: O["bucket"]) => (bucket === "day" ? new Date(at).toLocaleDateString("en-US", { month: "long", day: "numeric" }) : bucketLabel(at, bucket));

const unit = (p: Point, bucket: O["bucket"]): Unit => {
  const when = bucketLabel(p.at, bucket);
  const split = CLASSES.filter((c) => p[c] > 0).map((c) => `${fmtInt(p[c])} ${c}`).join(", ");
  return {
    key: p.at, blocks: blocksOf(p), to: dayLink(p), label: `${when}, ${incidents(p.count)}`,
    tip: <><b>{when}: {incidents(p.count)}</b>{split}</>,
  };
};

function describe(o: O): string {
  const first = o.series[0];
  const last = o.series.at(-1);
  if (!first || !last) return "";
  const peak = peakOf(o.series);
  const the = peak && peak.count >= 2 ? ` The most was ${fmtInt(peak.count)} ${o.bucket === "day" ? "on" : "at"} ${long(peak.at, o.bucket)}.` : "";
  return `Incidents per ${o.bucket} from ${long(first.at, o.bucket)} to ${long(last.at, o.bucket)}.${the}`;
}

/** Under the branch: where it starts, what stands out, what the colours count, where it ends. */
function Foot({ o }: { o: O }) {
  const peak = peakOf(o.series);
  const note = o.total === 0 ? `No alert in these ${WINDOW_LABEL[o.range]}`
    : peak && peak.count >= 2 ? `${bucketLabel(peak.at, o.bucket)}: ${incidents(peak.count)}, the most in ${o.bucket === "day" ? "a day" : "an hour"}` : null;
  const totals = classTotals(o.series);
  return (
    <>
      <span>{o.series[0] ? bucketLabel(o.series[0].at, o.bucket) : ""}</span>
      {note && <span className="nj-scene__note">{note}</span>}
      {totals.length > 0 && <ul className="nj-legend">{totals.map(([c, n]) => <li key={c}><i data-sev={c} />{c} {fmtInt(n)}</li>)}</ul>}
      <span>{o.bucket === "day" ? "Today" : "Now"}</span>
    </>
  );
}

/** The opening of the Overview: the sentence, then the window's incidents as blocks on the branch, one column per day or hour. */
function NightView({ title, lede, actions, o, asleep }: { title: ReactNode; lede?: ReactNode; actions?: ReactNode; o: O | undefined; asleep: boolean }) {
  const bird = asleep ? "asleep" : "awake";
  if (!o || o.series.length === 0) {
    return <Scene title={title} lede={lede} actions={actions}><Perch units={[]} label="" bird={bird} /></Scene>;
  }
  return (
    <Scene title={title} lede={lede} actions={actions} foot={<Foot o={o} />} footEnds>
      <Perch units={o.series.map((p) => unit(p, o.bucket))} label={describe(o)} bird={bird} />
    </Scene>
  );
}

/** Memoised: a tick of the page's clock does not draw the picture again. */
export const Night = memo(NightView);
