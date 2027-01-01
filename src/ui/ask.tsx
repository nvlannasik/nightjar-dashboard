import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router";
import { api, ApiError, call } from "../api/client";
import { describe } from "../api/messages";
import { threadQuery, useThread } from "../api/queries";
import type { components } from "../api/schema";
import { atLeast, useMe } from "../auth/useMe";
import { fmtDuration, fmtInt } from "../lib/format";
import { Button } from "./button";

type Message = components["schemas"]["ThreadMessage"];
/** `baseline`: how many messages the thread held before the question; `at`: when it was sent; `end`: how the turn ended, once a read said so. */
type Asked = { baseline: number; at: number; end?: "answered" | "ended" };

export const MAX_CHARS = 4000;
/** The count appears from here, not before. */
export const COUNT_FROM = 3600;
export const POLL_MS = 3000;
export const GIVE_UP_MS = 5 * 60_000;

const key = (ts: string) => `nj-ask:${ts}`;
// A draft is a convenience: storage may be blocked or full, and the field works without it.
const readDraft = (ts: string): string => { try { return sessionStorage.getItem(key(ts)) ?? ""; } catch { return ""; } };
const writeDraft = (ts: string, text: string) => { try { if (text) sessionStorage.setItem(key(ts), text); else sessionStorage.removeItem(key(ts)); } catch { /* no draft kept */ } };

const UNSURE = "The question may not have been sent. Look in the Slack thread before you ask again.";

/** What a refused question says; null when the answer does not say whether it was posted (the caller reads the thread). */
function refusal(e: unknown): string | null {
  if (!(e instanceof ApiError)) return null;
  if (e.status === 409) return "The agent is still answering a question here. Wait for that one.";
  if (e.status === 429) return `Ten questions in ten minutes is the most. Try again in ${e.retryAfter ? fmtDuration(e.retryAfter * 1000) : "a few minutes"}.`;
  if (e.status === 404) return "The agent does not know this thread any more. Ask in Slack.";
  if (e.status === 422) return "That question cannot be sent. It is empty, longer than 4,000 characters, or holds a control character.";
  if (e.status === 503 && e.code === "stopping") return "The agent is restarting. Try again in a minute.";
  if (e.status === 503 && e.code === "busy") return "The agent is busy. Try again in a moment.";
  if (e.status >= 500) return null;
  return describe(e, { forbidden: "Only a developer or an admin can ask here." });
}

const SAID = {
  reading: "The agent is reading. The answer comes here and in the Slack thread.",
  answered: "The agent answered.",
  ended: "The agent ended without an answer. The Slack thread says why.",
  stopped: "Still no answer. The page stopped looking; the Slack thread will have it.",
};

/**
 * The field that asks the agent something in a Slack thread, for a developer and an admin. `talk` draws what is new since the question
 * (the conversation's page has the talk itself and draws nothing); `onAnswered` runs once when the turn is over. Give it a `key` per thread.
 */
export function Ask({ ts, label, send, talk, onAnswered }: {
  ts: string | null | undefined; label: string; send: string; talk?: (fresh: Message[]) => ReactNode; onAnswered?: () => void;
}) {
  const role = useMe().data?.user.role;
  if (!ts || !role || !atLeast(role, "developer")) return null;
  return <Field key={ts} ts={ts} label={label} send={send} talk={talk} onAnswered={onAnswered} />;
}

function Field({ ts, label, send, talk, onAnswered }: { ts: string; label: string; send: string; talk?: (fresh: Message[]) => ReactNode; onAnswered?: () => void }) {
  const qc = useQueryClient();
  const [text, setText] = useState(() => readDraft(ts));
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [asked, setAsked] = useState<Asked | null>(null);
  const [stopped, setStopped] = useState(false);
  const sending = useRef(false);
  const told = useRef<Asked | null>(null);

  const q = useThread(ts, true, asked && !asked.end && !stopped ? POLL_MS : false);
  const d = q.data;
  // A page opened while a question is open (another tab, a reload) follows it from what is there now.
  if (!asked && d?.answering) setAsked({ baseline: d.messages.length, at: q.dataUpdatedAt });
  const fresh: Message[] = asked && d ? d.messages.slice(asked.baseline) : [];
  // Only a read made after the question can say it is over: the one before it says "not answering" too.
  if (asked && !asked.end && d && !d.answering && q.dataUpdatedAt > asked.at) {
    setAsked({ ...asked, end: fresh.some((m) => m.role === "agent" && m.texts.length > 0) ? "answered" : "ended" });
  }
  const phase = asked ? asked.end ?? (stopped ? "stopped" : "reading") : null;

  useEffect(() => {
    if (phase !== "reading" || !asked) return;
    const id = setTimeout(() => setStopped(true), Math.max(0, asked.at + GIVE_UP_MS - Date.now()));
    return () => clearTimeout(id);
  }, [phase, asked]);
  useEffect(() => {
    if (!asked?.end || told.current === asked) return;
    told.current = asked;
    onAnswered?.();
  }, [asked, onAnswered]);

  const trimmed = text.trim();
  const n = [...trimmed].length;
  const over = n > MAX_CHARS;

  async function baselineNow(): Promise<number> {
    try { return (await qc.fetchQuery({ ...threadQuery(ts), staleTime: 0 })).messages.length; } catch { return d?.messages.length ?? 0; }
  }
  function sent(baseline: number) {
    writeDraft(ts, "");
    setText("");
    setStopped(false);
    setAsked({ baseline, at: Date.now() });
    void qc.invalidateQueries({ queryKey: threadQuery(ts).queryKey });
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (sending.current || !trimmed || over) return;
    sending.current = true;
    setBusy(true);
    setRefused(null);
    const baseline = await baselineNow();
    try {
      await call(api.POST("/threads/{ts}/messages", { params: { path: { ts } }, body: { text: trimmed } }));
      sent(baseline);
    } catch (err) {
      const said = refusal(err);
      if (said !== null) setRefused(said);
      else {
        // It may have been posted: the thread says whether a question is open.
        const now = await qc.fetchQuery({ ...threadQuery(ts), staleTime: 0 }).catch(() => null);
        if (now?.answering) sent(baseline); else setRefused(UNSURE);
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  function again() {
    if (!asked) return;
    setAsked({ baseline: asked.baseline, at: Date.now() });
    setStopped(false);
    void q.refetch();
  }

  return (
    <div className="nj-askwrap">
      <form className="nj-ask" onSubmit={(e) => void submit(e)}>
        <label className="nj-sr" htmlFor={`ask-${ts}`}>{label}</label>
        <input id={`ask-${ts}`} type="text" placeholder={label} value={text} readOnly={busy} autoComplete="off" aria-describedby={n >= COUNT_FROM ? `ask-count-${ts}` : undefined}
          onChange={(e) => { setText(e.target.value); setRefused(null); writeDraft(ts, e.target.value); }} />
        <Button kind="primary" type="submit" busy={busy} disabled={!trimmed || over}>{over ? `${fmtInt(n - MAX_CHARS)} over the limit` : send}</Button>
      </form>
      {n >= COUNT_FROM && <p id={`ask-count-${ts}`} className="nj-muted nj-small">{fmtInt(n)} of {fmtInt(MAX_CHARS)}</p>}
      {refused && <p role="alert" className="nj-bad">{refused}</p>}
      <p className="nj-muted nj-small" role="status">{phase ? SAID[phase] : ""}</p>
      {phase === "stopped" && <div><Button onClick={again}>Look again</Button></div>}
      <p className="nj-muted nj-small">Asked in the Slack thread, under your name.</p>
      {talk && fresh.length > 0 && (
        <>
          {talk(fresh)}
          <Link className="nj-link" to={`/memory/threads/${encodeURIComponent(ts)}`}>Read the whole conversation</Link>
        </>
      )}
    </div>
  );
}
