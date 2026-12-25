import type { ReactNode } from "react";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A sentence with the names in it marked as names (`translate="no"`): a browser that translates the page leaves them alone. */
export function withNames(text: string, names: (string | null | undefined)[]): ReactNode {
  const ns = [...new Set(names.filter((n): n is string => !!n))].sort((a, b) => b.length - a.length);
  if (ns.length === 0) return text;
  const parts = text.split(new RegExp(`(?<![\\w-])(${ns.map(esc).join("|")})(?![\\w-])`, "g"));
  return parts.map((p, i) => (i % 2 ? <span key={i} translate="no">{p}</span> : p));
}
