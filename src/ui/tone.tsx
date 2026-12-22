// Ported from the TS dashboard's parts.ts. `.badge`, `[data-tone]` and the state marks are in
// content.css and atlas.css.
export type Tone = "" | "critical" | "warning" | "info" | "ok";

// An allowlist: severity and status text arrive from Alertmanager and the database, and the
// value selects a colour. Anything unknown renders neutral instead of inventing a name.
// Nothing severity-shaped maps to `ok`: green would call a low-severity incident good news.
// `inconclusive` is absent on purpose: "we looked and the evidence says nothing" is not a claim
// a colour may make.
const TONE: Record<string, Tone> = {
  critical: "critical", warning: "warning", info: "info", ok: "ok",
  high: "warning", medium: "info", low: "info",
  resolved: "ok", succeeded: "ok", confirmed: "ok", approved: "ok",
  failed: "critical", rejected: "critical",
  executing: "warning", proposed: "info",
  recovered: "ok", unchanged: "warning", worse: "critical",
};
// Own keys only: the text is not trusted, and "constructor" must not come back as a function.
export const tone = (s: unknown): Tone => {
  const k = String(s ?? "").toLowerCase();
  return Object.hasOwn(TONE, k) ? TONE[k]! : "";
};

export function ToneBadge({ label, tone: t = tone(label) }: { label: string; tone?: Tone }) {
  return <span className="badge" data-tone={t || undefined}>{label}</span>;
}

export const Dash = () => <span className="meta">—</span>;

export const SeverityBadge = ({ severity }: { severity: string | null }) =>
  severity ? <ToneBadge label={severity} /> : <Dash />;

// Firing and resolved spend weight and contrast, not colour: colour belongs to severity, and
// the row already states its severity one cell to the left.
export const StateBadge = ({ resolvedAt }: { resolvedAt: string | null }) =>
  resolvedAt ? <span className="badge" data-done>resolved</span> : <span className="badge" data-live>firing</span>;
