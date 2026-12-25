import { Fragment, useState, type ComponentProps, type KeyboardEvent, type ReactNode } from "react";
import { Link } from "react-router";
import { cx } from "../lib/cx";
import { Bird, Eye } from "./brand";
import { Icon } from "./icon";
import type { Step } from "./status";
import { Tip } from "./tip";

type SceneProps = Omit<ComponentProps<"section">, "title" | "children"> & {
  title: ReactNode; above?: ReactNode; lede?: ReactNode; actions?: ReactNode; foot?: ReactNode; footEnds?: boolean; children?: ReactNode;
};

// A long name (an alert's) may break where its words do: between a lower-case letter and the capital after it. The text is the same.
const breakable = (title: ReactNode): ReactNode =>
  typeof title !== "string" ? title : title.split(/(\S{17,})/).map((part, i) =>
    i % 2 === 0 ? part : part.split(/(?<=\p{Ll})(?=\p{Lu})/u).map((w, k) => <Fragment key={k}>{k > 0 && <wbr />}{w}</Fragment>));

/** How a page opens: a night with one sentence on how things are. With nothing standing in it, it is flat. `footEnds`: on a phone the foot's first and last parts stand at the two ends of the branch. */
export function Scene({ title, above, lede, actions, foot, footEnds = false, children, className, ...rest }: SceneProps) {
  const head = (
    <>
      {above && <p className="nj-scene__above">{above}</p>}
      <h1>{breakable(title)}</h1>
      {lede && <p className="nj-scene__lede">{lede}</p>}
    </>
  );
  return (
    <section {...rest} className={cx("nj-scene nj-night", !children && "nj-scene--flat", className)}>
      <div className={cx("nj-scene__head", !!actions && "nj-scene__head--act")}>
        {actions ? <><div className="nj-top">{head}</div><div className="nj-actions">{actions}</div></> : head}
      </div>
      {children}
      {foot && <div className={cx("nj-scene__foot", footEnds && "nj-scene__foot--ends")}>{foot}</div>}
    </section>
  );
}

export type Unit = { key: string; blocks: ("critical" | "warning" | "lower" | "plain")[]; tip: ReactNode; label: string; to?: string };

// The stylesheet shrinks the blocks to fit 32; more would not be seen, and the tip says the number.
export const MAX_BLOCKS = 32;
// From here the gap between blocks is 1px, so that 32 fit the column on the desktop and on the phone.
const DENSE_FROM = 21;
const KEY_STEP = new Map([["ArrowRight", 1], ["ArrowDown", 1], ["ArrowLeft", -1], ["ArrowUp", -1]]);

/**
 * One block is one incident, a column of them one unit (a day), and the bird sits at the newest end. The
 * units that lead somewhere are ONE tab stop (the newest): the arrow keys, Home and End move between them,
 * Enter opens the one in focus. A unit that leads nowhere is only a picture and has no name of its own. `low`: no bird,
 * for a picture that is about one thing and not about today (one check's days).
 */
export function Perch({ units, label, bird = "awake", low = false }: { units: Unit[]; label: string; bird?: "awake" | "asleep"; low?: boolean }) {
  const open = units.filter((u) => u.to !== undefined);
  const [stop, setStop] = useState<string | null>(null);
  const tabStop = open.some((u) => u.key === stop) ? stop : open.at(-1)?.key;

  function move(e: KeyboardEvent<HTMLElement>) {
    if (e.altKey || e.ctrlKey || e.metaKey) return; // the browser's own (history, tabs)
    const links = [...e.currentTarget.querySelectorAll("a")];
    const at = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (at < 0) return;
    const to = e.key === "Home" ? 0 : e.key === "End" ? links.length - 1 : (KEY_STEP.has(e.key) ? Math.min(links.length - 1, Math.max(0, at + KEY_STEP.get(e.key)!)) : null);
    if (to === null) return;
    e.preventDefault();
    links[to]!.focus();
  }

  const cells = units.map((u) => {
    const marks = u.blocks.slice(0, MAX_BLOCKS).map((b, i) => <i key={i} data-sev={b === "plain" ? undefined : b} />);
    return (
      <Tip key={u.key} content={u.tip}>
        {u.to === undefined ? <span data-dense={u.blocks.length >= DENSE_FROM ? "" : undefined}>{marks}</span> : (
          <Link to={u.to} aria-label={u.label} data-dense={u.blocks.length >= DENSE_FROM ? "" : undefined} tabIndex={u.key === tabStop ? 0 : -1} onFocus={() => setStop(u.key)}>{marks}</Link>
        )}
      </Tip>
    );
  });
  return (
    <>
      <div className={cx("nj-perch", low && "nj-perch--wide", units.length === 0 && "nj-perch--lone")}>
        {units.length > 0 && (open.length > 0
          ? <div className="nj-units" role="group" aria-label={label} onKeyDown={move}>{cells}</div>
          : <div className="nj-units" role="img" aria-label={label}>{cells}</div>)}
        {!low && <Bird width={units.length === 0 ? 180 : 150} className="nj-perch__bird" asleep={bird === "asleep"} />}
      </div>
      <div className="nj-branch" aria-hidden="true" />
    </>
  );
}

const WORDS: Record<Step, string> = {
  done: "done", needs: "waits for you", working: "under way", failed: "needs a look", held: "held", none: "not done", todo: "still to come",
};

/** The way of one incident along the branch. Each step says its state in words; the first one not done is the current one. */
export function Way({ steps, over = false }: { steps: { step: Step; title: ReactNode; note?: ReactNode }[]; over?: boolean }) {
  // An incident that is over has no current step.
  const now = over ? -1 : steps.findIndex((s) => s.step !== "done");
  return (
    <ol className="nj-way">
      {steps.map((s, i) => (
        <li key={i} data-step={s.step} aria-current={i === now ? "step" : undefined}>
          <i>{s.step === "needs" && <Eye size={26} />}{s.step === "working" && <Icon name="checking" turn />}</i>
          <b>{s.title}<span className="nj-sr">, {WORDS[s.step]}</span></b>
          {s.note && <span>{s.note}</span>}
        </li>
      ))}
    </ol>
  );
}
