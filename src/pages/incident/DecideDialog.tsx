import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { api, ApiError, call } from "../../api/client";
import { describe } from "../../api/messages";
import type { components } from "../../api/schema";
import { describeFix } from "../../lib/titles";
import { Button } from "../../ui/button";
import { useMe } from "../../auth/useMe";
import { useConfirmGuard } from "../../ui/confirm";
import { Dialog } from "../../ui/dialog";
import { Kv } from "../../ui/rows";
import { Sent } from "./params";
import { DECIDED, EXPIRED, NOT_TAKEN, saidOf, UNKNOWN } from "./said";

type D = components["schemas"]["IncidentDetail"];
type R = D["remediations"][number];
export type Decision = "approve" | "reject";

/** A fix that is written to Git and applied by Flux, not run on the cluster by the agent. */
export const isPullRequest = (r: R) => r.params?.gitops === true;

/**
 * The question before a write on a live cluster: what will run, where, why, and every parameter that is sent. One call
 * goes out however many times the button is pressed (a held Enter included), and a failed call is never sent again
 * by itself. Accepted: the dialog closes (`onSent`). Refused (the window has passed, somebody decided first), or the
 * window ending while it is open: it says so, nothing more can be sent from it, and its button is "Close".
 */
export function DecideDialog({ d, id, kind, now, readAt, onClose, onSent, onFollow }: {
  d: D; id: number; kind: Decision; now: Date; readAt: number; onClose: () => void; onSent: () => void; onFollow: () => void;
}) {
  const qc = useQueryClient();
  const me = useMe().data?.user.username;
  // The fix as the page knows it now, not as it was when the button was pressed.
  const r = d.remediations.find((x) => x.id === id);
  const sent = useRef(false);
  const mayConfirm = useConfirmGuard();
  // The call went out and no answer came back: whether it was taken is not known until a read made after it says so.
  const [lost, setLost] = useState<number | null>(null);
  const m = useMutation({
    retry: false,
    mutationFn: (decision: Decision) => call(api.POST("/remediations/{id}/decision", { params: { path: { id } }, body: { decision } })),
  });
  const refused = m.error instanceof ApiError && (m.error.code === "expired" || m.error.code === "already_decided");
  const said = refused
    ? { text: (m.error as ApiError).code === "expired" ? EXPIRED : DECIDED, final: true }
    : m.isPending || m.isSuccess ? null : saidOf(d, r, now, kind, me, lost === null ? null : { read: readAt >= lost });

  // The agent says that what was sent never landed: the buttons are back, and one more press may be made.
  const notTaken = lost !== null && said?.text === NOT_TAKEN;
  // A role that may not decide cannot by pressing again.
  const forbidden = m.error instanceof ApiError && m.error.status === 403;
  const close = forbidden || (said !== null && (said.final || said.text === UNKNOWN));

  async function send() {
    // Whatever the press (a tap, Enter, Space), it is the same click: one too soon is not an answer to the question.
    if ((sent.current && !notTaken) || !r || !mayConfirm()) return;
    sent.current = true;
    setLost(null);
    try {
      await m.mutateAsync(kind);
      onSent();
    } catch (e) {
      // Any answer of 500 or more (Cloudflare's 520 to 530 too) is a gateway or a crash: whether the call was taken is not known.
      if (e instanceof ApiError && e.status < 500) {
        // Refused for good: nothing else can come of this dialog. Another answer may be tried again (a second decision is refused by the agent).
        sent.current = e.code === "expired" || e.code === "already_decided";
      } else {
        // No answer at all (the network, a timeout, a gateway): the page reads until it knows, as after an accepted one.
        sent.current = true;
        setLost(Date.now());
        onFollow();
      }
    }
    // The page's own reading of the fix follows what the agent says now.
    void qc.invalidateQueries({ queryKey: ["incident", d.id], exact: true });
  }
  const fix = r ? describeFix(r) : null;
  const pr = !!r && isPullRequest(r);
  const rows: [string, React.ReactNode][] = [];
  if (r) rows.push(["Action", <code key="act" translate="no">{r.action}</code>]);
  if (kind === "approve" && fix) {
    // A host is not in a cluster: the fix on `postgresql.service on db-1` runs there.
    const on = [r?.action.startsWith("vm_") ? null : d.cluster, fix.target].filter(Boolean).join(", ");
    if (on) rows.push(["Runs on", <span translate="no" key="on">{on}</span>]);
    if (fix.why) rows.push(["Why", fix.why]);
  }
  const approve = kind === "approve";
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !m.isPending) onClose(); }}
      title={approve ? "Approve this fix?" : "Reject this fix?"}
      lede={approve ? fix?.what : "Nothing runs. The agent may propose another one later."}>
      {r && rows.length > 0 && <Kv rows={rows} />}
      {approve && r && <>
        <Sent params={r.params} />
        {pr && <p>Opens a pull request. Merging it applies the change.</p>}
      </>}
      {!approve && fix && <p className="nj-medium">{fix.what}</p>}
      {said && <p role="alert">{said.text}</p>}
      {!said && m.isError && <p role="alert">{describe(m.error, { forbidden: "Only an admin can decide here." })}</p>}
      <div className="nj-actions">
        {close ? <Button kind="primary" onClick={onClose}>Close</Button> : (
          <>
            <Button disabled={m.isPending} onClick={onClose}>Cancel</Button>
            <Button kind="primary" busy={m.isPending} onClick={() => void send()}>
              {approve ? (pr ? "Approve and open the pull request" : "Approve and run it") : "Reject it"}
            </Button>
          </>
        )}
      </div>
    </Dialog>
  );
}
