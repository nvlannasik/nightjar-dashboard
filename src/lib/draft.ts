// What a person has typed to the agent and the name of that question, per thread, for the life of the tab. Storage may be blocked or
// full: the field works without it, and then a lost answer cannot be repeated under the same name.
const TEXT = "nj-ask:";
const NAME = "nj-ask-id:";

const get = (k: string): string | null => { try { return sessionStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string | null) => { try { if (v) sessionStorage.setItem(k, v); else sessionStorage.removeItem(k); } catch { /* not kept */ } };

export const readDraft = (ts: string): string => get(TEXT + ts) ?? "";
export const writeDraft = (ts: string, text: string) => put(TEXT + ts, text);

/** `crypto.randomUUID` exists only in a secure context, and the dashboard is also opened over plain http on the LAN. */
const fresh = (): string => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

/** The name of the question with this text: the same while the text is, so a press after a lost answer repeats the question instead of asking it again. */
export function idFor(ts: string, text: string): string {
  try {
    const kept = JSON.parse(get(NAME + ts) ?? "null") as { id: string; text: string } | null;
    if (kept && kept.text === text) return kept.id;
  } catch { /* a name that cannot be read is a new one */ }
  const id = fresh();
  put(NAME + ts, JSON.stringify({ id, text }));
  return id;
}

/** The question was settled: its text and its name go. */
export function forget(ts: string) { put(TEXT + ts, null); put(NAME + ts, null); }

/** Signing out: nothing typed stays in the tab for the next person. */
export function clearDrafts() {
  try { for (const k of Object.keys(sessionStorage)) if (k.startsWith(TEXT) || k.startsWith(NAME)) sessionStorage.removeItem(k); } catch { /* none kept */ }
}
