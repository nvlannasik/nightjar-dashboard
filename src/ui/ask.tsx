import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { api, ApiError, call } from "../api/client";
import { describe } from "../api/messages";
import { threadQuery, useThread } from "../api/queries";
import type { components } from "../api/schema";
import { atLeast, useMe } from "../auth/useMe";
import { fmtDuration, fmtInt } from "../lib/format";
import { forget, idFor, readDraft, writeDraft } from "../lib/draft";
import { Button } from "./button";

type Question = components["schemas"]["AskedQuestion"];

const MAX_CHARS = 4000;
/** The count appears from here, not before. */
const COUNT_FROM = 3600;
const POLL_MS = 3000;
const GIVE_UP_MS = 5 * 60_000;

const NOT_SENT = "The question was not sent. Try again.";
const NOT_POSTED = "Slack did not take the question. Nothing was sent.";

/** What a refused question says; null when the answer does not say whether it was taken (the caller reads the thread). */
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

/** What the thread's last question says about itself, in words. */
function said(q: Question | null | undefined): string {
  switch (q?.status) {
    case "posting": return "Sending…";
    case "open": return q.answer ? "The agent is finishing." : "The agent is reading. The answer comes here and in the Slack thread.";
    case "answered": return "The agent answered.";
    case "failed": return "The agent ended without an answer. Look in the Slack thread.";
    default: return "";
  }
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
  return <Field key={ts} ts={ts} me={me.username} label={label} send={send} talk={talk} onAnswered={onAnswered} />;
}

function Field({ ts, me, label, send, talk, onAnswered }: { ts: string; me: string; label: string; send: string; talk?: (q: Question, me: string) => ReactNode; onAnswered?: () => void }) {
  const qc = useQueryClient();
  const [text, setText] = useState(() => readDraft(ts));
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  // A question sent and not yet seen in a read made after it: `id` is its name, `at` when it was sent.
  const [pending, setPending] = useState<{ id: string; at: number } | null>(null);
  // The question this field saw open, to say so when it is gone; the one the page stopped waiting for; when it was last asked to look again.
  const [open, setOpen] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const [stopped, setStopped] = useState<string | null>(null);
  const [lookedAt, setLookedAt] = useState(0);
  const sending = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const line = useRef<HTMLParagraphElement>(null);
  const told = useRef<string | null>(null);

  const [poll, setPoll] = useState(false);
  const r = useThread(ts, true, poll ? POLL_MS : false);
  const d = r.data;
  const q = d?.question;
  const active = q?.status === "posting" || q?.status === "open";
  const waiting = active && stopped !== q.id;
  if (poll !== (pending !== null || waiting)) setPoll(pending !== null || waiting);

  // Only a read made after the question can say what became of it.
  if (pending && d && r.dataUpdatedAt >= pending.at) {
    const mine = q?.id === pending.id && q.by === me;
    if (!mine) { setRefused(NOT_SENT); setPending(null); }
    else if (q.status === "not_posted") { setRefused(NOT_POSTED); setPending(null); }
    else if (q.status !== "posting") { forget(ts); setText(""); setPending(null); }
  }
  if (active && open !== q.id) { setOpen(q.id); setGone(false); }
  else if (open && q?.id !== open) { setOpen(null); setGone(true); }
  else if (open && !active) setOpen(null);

  // Only a question this page saw open ends for it: one already over when the page opened changes nothing.
  const followed = useRef<string | null>(null);
  useEffect(() => {
    if (!q) return;
    if (q.status === "posting" || q.status === "open") followed.current = q.id;
    else if (followed.current === q.id && told.current !== q.id) { told.current = q.id; onAnswered?.(); }
  }, [q, onAnswered]);
  // Five minutes after the question was taken with nothing said: one last read, and then the sentence.
  const { refetch } = r;
  const quiet = q?.status === "open" && !q.answer ? q : null;
  useEffect(() => {
    if (!quiet || stopped === quiet.id) return;
    const wait = Math.max(Date.parse(quiet.asked_at), lookedAt) + GIVE_UP_MS - Date.now();
    const id = setTimeout(() => { void refetch().finally(() => setStopped(quiet.id)); }, Math.max(0, wait));
    return () => clearTimeout(id);
  }, [quiet, stopped, lookedAt, refetch]);

  const trimmed = text.trim();
  const n = [...trimmed].length;
  const over = n > MAX_CHARS;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (sending.current || !trimmed || over) return;
    sending.current = true;
    setBusy(true);
    setRefused(null);
    const id = idFor(ts, trimmed);
    try {
      await call(api.POST("/threads/{ts}/messages", { params: { path: { ts } }, body: { text: trimmed, id } }));
    } catch (err) {
      const no = refusal(err);
      if (no !== null) { setRefused(no); sending.current = false; setBusy(false); input.current?.focus(); return; }
    }
    // Taken, or not known: the thread says which.
    setPending({ id, at: Date.now() });
    await qc.fetchQuery({ ...threadQuery(ts), staleTime: 0 }).catch(() => null);
    sending.current = false;
    setBusy(false);
    input.current?.focus();
  }
  function again() {
    setStopped(null);
    setLookedAt(Date.now());
    void refetch();
    line.current?.focus();
  }

  const state = pending ? "Sending…" : gone ? "The agent restarted before it answered. The Slack thread says so." : said(q);
  // An older agent does not say how a question is doing: there is nothing to follow, so there is no field.
  if (d && q === undefined) return null;
  if (!d) return null;
  return (
    <div className="nj-askwrap">
      <form className="nj-ask" onSubmit={(e) => void submit(e)}>
        <label className="nj-sr" htmlFor={`ask-${ts}`}>{label}</label>
        <input ref={input} id={`ask-${ts}`} type="text" placeholder={label} value={text} readOnly={busy} autoComplete="off" aria-describedby={n >= COUNT_FROM ? `ask-count-${ts}` : undefined}
          onChange={(e) => { setText(e.target.value); setRefused(null); writeDraft(ts, e.target.value); }} />
        <Button kind="primary" type="submit" busy={busy} disabled={!trimmed || over}>{over ? `${fmtInt(n - MAX_CHARS)} over the limit` : send}</Button>
      </form>
      {n >= COUNT_FROM && <p id={`ask-count-${ts}`} className="nj-muted nj-small">{fmtInt(n)} of {fmtInt(MAX_CHARS)}</p>}
      {refused && <p role="alert" className="nj-bad">{refused}</p>}
      <p ref={line} tabIndex={-1} className="nj-muted nj-small" role="status">{stopped === q?.id && quiet ? "Still no answer. The page stopped looking; the Slack thread will have it." : state}{r.isError && " The conversation could not be read."}</p>
      {stopped === q?.id && quiet && <div><Button onClick={again}>Look again</Button></div>}
      <p className="nj-muted nj-small">Asked in the Slack thread, under your name.</p>
      {/* A question Slack did not take stands nowhere: it is not drawn as asked. */}
      {talk && q && q.status !== "not_posted" && talk(q, me)}
    </div>
  );
}
