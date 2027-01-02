import type { Sent } from "./asking";
// What a person has typed to the agent and the question sent and not settled, per thread, for the life of the tab. Storage may be blocked or
// full: the field works without it, and then a lost answer cannot be repeated under the same name.
const TEXT = "nj-ask:";
const NAME = "nj-ask-id:";

const get = (k: string): string | null => { try { return sessionStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string | null) => { try { if (v) sessionStorage.setItem(k, v); else sessionStorage.removeItem(k); } catch { /* not kept */ } };

// The keys carry the username: somebody else who signs in in the same tab sees nothing of the first person's words.
export const readDraft = (me: string, ts: string): string => get(`${TEXT}${me}:${ts}`) ?? "";
export const writeDraft = (me: string, ts: string, text: string) => put(`${TEXT}${me}:${ts}`, text);

/** `crypto.randomUUID` exists only in a secure context, and the dashboard is also opened over plain http on the LAN. */
export const newId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

/** The last question sent from this tab that no read has settled; what it holds is a name and its words, and a lost answer can be repeated under that name. */
export function readSent(me: string, ts: string): Sent | null {
  try {
    const k = JSON.parse(get(`${NAME}${me}:${ts}`) ?? "null") as Partial<Sent> | null;
    return k && typeof k.id === "string" && typeof k.text === "string" ? { id: k.id, text: k.text } : null;
  } catch { return null; }
}
export const writeSent = (me: string, ts: string, s: Sent | null) => put(`${NAME}${me}:${ts}`, s && JSON.stringify(s));

/** Signing out: nothing typed stays in the tab for the next person. */
export function clearDrafts() {
  try { for (const k of Object.keys(sessionStorage)) if (k.startsWith(TEXT) || k.startsWith(NAME)) sessionStorage.removeItem(k); } catch { /* none kept */ }
}
