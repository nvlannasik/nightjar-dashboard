import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { api, ApiError, call } from "../api/client";
import { describe } from "../api/messages";
import { useThread } from "../api/queries";
import type { components } from "../api/schema";
import { atLeast, useMe } from "../auth/useMe";
import { fmtDuration, fmtInt } from "../lib/format";
import { judge, nextSent, STILL, type Seen } from "../lib/asking";
import { newId, readDraft, readSent, writeDraft, writeSent } from "../lib/draft";
import { Button } from "./button";

type Question = components["schemas"]["AskedQuestion"];

const MAX_CHARS = 4000;
/** The count appears from here, not before. */
const COUNT_FROM = 3600;
const POLL_MS = 3000;
const POST_MS = 20_000;

const BUSY = "The agent is still answering a question here. Wait for that one.";

/** What a refused question says; null when the answer does not say whether it was taken (the caller reads the thread). */
function refusal(e: unknown): string | null {
  if (!(e instanceof ApiError)) return null;
  if (e.status === 409) return BUSY;
  if (e.status === 429) return `Ten questions in ten minutes is the most. Try again in ${e.retryAfter ? fmtDuration(e.retryAfter * 1000) : "a few minutes"}.`;
  if (e.status === 404) return "The agent does not know this thread any more. Ask in Slack.";
  if (e.status === 422) return "That question cannot be sent. It is empty, longer than 4,000 characters, or holds a control character.";
  if (e.status === 503 && e.code === "stopping") return "The agent is restarting. Try again in a minute.";
  if (e.status === 503 && e.code === "busy") return "The agent is busy. Try again in a moment.";
  if (e.status >= 500) return null;
  return describe(e, { forbidden: "Only a developer or an admin can ask here." });
}

/**
 * The field that asks the agent something in a Slack thread, for a developer and an admin, drawn only where the agent says how a question
 * is doing (`question` on the thread). Everything it says comes from that; it counts nothing and guesses nothing. `talk` draws the last question
 * and its answer (the conversation's page has the talk itself and draws nothing); `onAnswered` runs once a question of the thread is over.
 */
export function Ask({ ts, label, send, talk, onAnswered }: {
  ts: string | null | undefined; label: string; send: string; talk?: (q: Question, me: string) => ReactNode; onAnswered?: () => void;
}) {
  const me = useMe().data?.user;
  if (!ts || !me || !atLeast(me.role, "developer")) return null;
  return <Field key={`${me.username}:${ts}`} ts={ts} me={me.username} label={label} send={send} talk={talk} onAnswered={onAnswered} />;
}

function Field({ ts, me, label, send, talk, onAnswered }: { ts: string; me: string; label: string; send: string; talk?: (q: Question, me: string) => ReactNode; onAnswered?: () => void }) {
  const [text, setText] = useState(() => readDraft(me, ts));
  const [sent, setSent] = useState(() => readSent(me, ts));
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [seen, setSeen] = useState<Seen | null>(null);
  const [poll, setPoll] = useState(false);
  // A read that landed before this moment began before the POST was over (or before this page was): it cannot say what became of the question.
  // `lost`: the POST got no answer, or one that does not say whether the question was taken.
  const [post, setPost] = useState(() => ({ end: Date.now(), lost: false }));
  const sending = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const line = useRef<HTMLParagraphElement>(null);
  const told = useRef<string | null>(null);

  // 0, not false: a stopped page reads again when it comes back into view.
  const r = useThread(ts, true, poll ? POLL_MS : 0);
  const { refetch } = r;
  const d = r.data;
  const q = d?.question;
  // Every rule is in `judge`; this component draws what it says and applies it.
  const fresh = r.dataUpdatedAt >= post.end;
  const v = d && q !== undefined ? judge({ q, me, sent, text, posting: busy, fresh, lost: post.lost, seen, at: r.dataUpdatedAt }) : null;
  if (v) {
    // After a 409, read until one read says how that other question stands.
    const reading = v.poll || (refused === BUSY && !fresh);
    if (poll !== reading) setPoll(reading);
    // "Wait for that one" goes when a read made after the refusal says that one is over (or gone).
    if (refused === BUSY && fresh && !busy && q?.status !== "posting" && q?.status !== "open") setRefused(null);
    if (seen !== v.seen) setSeen(v.seen);
    if (v.settled) { writeSent(me, ts, null); setSent(null); }
    if (v.clear) { writeDraft(me, ts, ""); setText(""); setRefused(null); }
    if (v.restore && sent) { writeDraft(me, ts, sent.text); setText(sent.text); }
  }
  // Only a question this page saw open ends for it: one already over when the page opened changes nothing.
  const over = seen?.over ? seen.id : null;
  useEffect(() => {
    if (over && told.current !== over) { told.current = over; onAnswered?.(); }
  }, [over, onAnswered]);
  // At the end of the five minutes: one read, whatever the poll does.
  const deadline = v?.deadline ?? null;
  useEffect(() => {
    if (deadline === null) return;
    const id = setTimeout(() => void refetch(), Math.max(0, deadline - Date.now()));
    return () => clearTimeout(id);
  }, [deadline, refetch]);

  const trimmed = text.trim();
  const n = [...trimmed].length;
  const long = n > MAX_CHARS;

  // The focus goes back to the field unless the person went to something else meanwhile.
  function refocus() {
    const at = document.activeElement;
    if (!at || at === document.body || input.current?.form?.contains(at)) input.current?.focus();
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (sending.current || !trimmed || long) return;
    sending.current = true;
    setBusy(true);
    setRefused(null);
    const before = sent;
    const now = nextSent(sent, trimmed, newId);
    writeSent(me, ts, now);
    setSent(now);
    // A write has no timer in the API client; an answer the agent has not given in 20 s (it answers within 10) is not coming.
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), POST_MS);
    let lost = false;
    try {
      await call(api.POST("/threads/{ts}/messages", { params: { path: { ts } }, body: { text: trimmed, id: now.id }, signal: stop.signal }));
    } catch (err) {
      const no = refusal(err);
      // Refused: the agent did not take it, so what was unsettled before this press is all there is. Anything else: the thread says.
      if (no !== null) {
        writeSent(me, ts, before); setSent(before); setRefused(no);
        // A 409 means somebody's question is open here: read anew to follow it.
        if (no === BUSY) { setPost({ end: Date.now(), lost: false }); await refetch(); }
        clearTimeout(timer);
        sending.current = false; setBusy(false); refocus(); return;
      }
      lost = true;
    }
    clearTimeout(timer);
    setPost({ end: Date.now(), lost });
    await refetch();
    sending.current = false;
    setBusy(false);
    refocus();
  }
  function again() {
    setSeen((s) => s && { ...s, since: Date.now(), stopped: false });
    void refetch();
    line.current?.focus();
  }

  if (!v) return r.isError && !d ? <p role="status" className="nj-muted nj-small">The conversation could not be read.</p> : null;
  const stillNo = v.line === STILL;
  return (
    <div className="nj-askwrap">
      <form className="nj-ask" onSubmit={(e) => void submit(e)}>
        <label className="nj-sr" htmlFor={`ask-${ts}`}>{label}</label>
        <input ref={input} id={`ask-${ts}`} type="text" placeholder={label} value={text} readOnly={busy} autoComplete="off" aria-describedby={n >= COUNT_FROM ? `ask-count-${ts}` : undefined}
          onChange={(e) => {
            setText(e.target.value); setRefused(null); writeDraft(me, ts, e.target.value);
            // Emptied under a line that already told the person: what was sent is let go, and the line with it.
            if (sent && v.bad && e.target.value.trim() === "") { writeSent(me, ts, null); setSent(null); }
          }} />
        <Button kind="primary" type="submit" busy={busy} disabled={!trimmed || long}>{long ? `${fmtInt(n - MAX_CHARS)} over the limit` : send}</Button>
      </form>
      {n >= COUNT_FROM && <p id={`ask-count-${ts}`} className="nj-muted nj-small">{fmtInt(n)} of {fmtInt(MAX_CHARS)}</p>}
      {(refused || v.bad) && <p role="alert" className="nj-bad">{refused ?? v.line}</p>}
      <p ref={line} tabIndex={-1} className="nj-muted nj-small" role="status">{v.bad ? "" : v.line}{r.isError && " The conversation could not be read."}</p>
      {stillNo && <div><Button onClick={again}>Look again</Button></div>}
      <p className="nj-muted nj-small">Questions go to the Slack thread, under your name.</p>
      {/* A question Slack did not take stands nowhere: it is not drawn as asked. */}
      {talk && q && q.status !== "not_posted" && talk(q, me)}
    </div>
  );
}
