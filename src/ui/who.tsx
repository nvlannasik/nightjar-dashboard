import type { components } from "../api/schema";
import { Dash } from "./tone";

type P = components["schemas"]["Person"];

/** A Slack id as its name when the lookup had one, the id kept beside it for matching the config. */
export const Who = ({ p }: { p: P | null }) => {
  if (!p) return <Dash />;
  return p.name ? <>{p.name} <span className="nj-muted nj-small" translate="no">{p.id}</span></> : <code translate="no">{p.id}</code>;
};
