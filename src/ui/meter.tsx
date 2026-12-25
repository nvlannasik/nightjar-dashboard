import { cx } from "../lib/cx";

export type Fill = "c0" | "c1" | "c2" | "c3" | "c4" | "c5" | "hot" | "warm" | "calm" | "free";
export const FILL_CLASS: Record<Fill, string> = {
  c0: "nj-c0", c1: "nj-c1", c2: "nj-c2", c3: "nj-c3", c4: "nj-c4", c5: "nj-c5", hot: "nj-hot", warm: "nj-warm", calm: "nj-calm", free: "nj-free",
};

/** A bar of parts, each as wide as its share (a number from the data is the one width a component may set). It is for the eye: the figures stand in words beside it. */
export function Meter({ parts, xl = false }: { parts: { fill: Fill; pct: number }[]; xl?: boolean }) {
  return (
    <div className={cx("nj-meter", xl && "nj-meter--xl")} aria-hidden="true">
      {parts.map((p, i) => <i key={i} className={FILL_CLASS[p.fill]} style={{ width: `${Math.max(0, Math.min(100, p.pct)).toFixed(1)}%` }} />)}
    </div>
  );
}
