import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { api, ApiError, call } from "../../api/client";
import { describe } from "../../api/messages";
import type { components } from "../../api/schema";
import { describeFix } from "../../lib/titles";
import { Button } from "../../ui/button";
import { Dialog } from "../../ui/dialog";
import { Kv } from "../../ui/rows";
import { Params } from "./params";
import { waitsFor } from "./way";

type D = components["schemas"]["IncidentDetail"];
type R = D["remediations"][number];
export type Decision = "approve" | "reject";

/** A confirm button takes no press for this long after the dialog opens: a double tap on the block's button lands on it. */
export const CONFIRM_AFTER_MS = 600;

const REFUSED = { expired: "The approval window has passed. Nothing ran.", already_decided: "Somebody decided this already." };

/** A fix that is written to Git and applied by Flux, not run on the cluster by the agent. */
export const isPullRequest = (r: R) => r.params?.gitops === true;

/**
 * The question before a write on a live cluster: what will run, where, why, and every parameter that is sent. One call
 * goes out however many times the button is pressed (a held Enter included), and a failed call is never sent again
 * by itself. Accepted: the dialog closes (`onSent`). Refused (the window has passed, somebody decided first), or the
 * window ending while it is open: it says so, nothing more can be sent from it, and its button is "Close".
 */
export function DecideDialog({ d, id, kind, now, onClose, onSent }: {
  d: D; id: number; kind: Decision; now: Date; onClose: () => void; onSent: () => void;
}) {
  const qc = useQueryClient();
  // The fix as the page knows it now, not as it was when the button was pressed.
  const r = d.remediations.find((x) => x.id === id);
  const sent = useRef(false);
  const opened = useRef(Date.now());
  const m = useMutation({
    retry: false,
    mutationFn: (decision: Decision) => call(api.POST("/remediations/{id}/decision", { params: { path: { id } }, body: { decision } })),
  });
  const refused = m.error instanceof ApiError && (m.error.code === "expired" || m.error.code === "already_decided");
  // The window ends, or somebody decides in Slack, while the dialog is open: what the agent would say if asked.
  const over = !m.isPending && !m.isSuccess && (!r || !waitsFor(d, r, now)) ? (r?.status === "proposed" || !r ? "expired" : "already_decided") : null;
  const said = refused ? REFUSED[(m.error as ApiError).code as keyof typeof REFUSED] : over ? REFUSED[over] : null;

  async function send() {
    // Whatever the press (a tap, Enter, Space), it is the same click: one too soon is not an answer to the question.
    if (sent.current || !r || Date.now() - opened.current < CONFIRM_AFTER_MS) return;
    sent.current = true;
    try {
      await m.mutateAsync(kind);
      onSent();
    } catch (e) {
      // Refused for good: nothing else can come of this dialog. Any other failure may be tried again (a second decision is refused by the agent).
      sent.current = e instanceof ApiError && (e.code === "expired" || e.code === "already_decided");
    }
    // The page's own reading of the fix follows what the agent says now.
    void qc.invalidateQueries({ queryKey: ["incident", d.id] });
  }

  const fix = r ? describeFix(r) : null;
  const pr = !!r && isPullRequest(r);
  const rows: [string, React.ReactNode][] = [];
  if (kind === "approve" && fix) {
    const on = [d.cluster, fix.target].filter(Boolean).join(", ");
    if (on) rows.push(["Runs on", <span translate="no" key="on">{on}</span>]);
    if (fix.why) rows.push(["Why", fix.why]);
  }
  const approve = kind === "approve";
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !m.isPending) onClose(); }}
      title={approve ? "Approve this fix?" : "Reject this fix?"}
      lede={approve ? fix?.what : "Nothing runs. The agent may propose another one later."}>
      {approve && r && <>
        {rows.length > 0 && <Kv rows={rows} />}
        {Object.keys(r.params ?? {}).length > 0 && <><p>What is sent</p><Params params={r.params} /></>}
        {pr && <p>Opens a pull request. Merging it applies the change.</p>}
      </>}
      {!approve && fix && <p className="nj-medium">{fix.what}</p>}
      {said && <p role="alert">{said}</p>}
      {!said && m.isError && <p role="alert">{describe(m.error)}</p>}
      <div className="nj-actions">
        {said ? <Button kind="primary" onClick={onClose}>Close</Button> : (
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
