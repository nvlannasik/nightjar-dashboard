// What each check of the agent does, in words, and what each outcome it records means. The ONE map of the harness pages, taken from
// the Go code of the agent (nightjar, internal/agent): the gate names are trace/names.go (GateNames); the outcomes and their moments
// are the calls of Recorder.Gate in investigation/loop (gates.go, gates_rca.go, execute.go, toolround.go, runner.go, finalize.go,
// delegates.go), intake (alert.go, followup.go) and remediation (refusal.go, propose.go, approval/flow.go). A check or an outcome
// that is not here is shown by its own name (gates.ts): nothing is dropped for being new.

type Say = (n: number) => string;
/** `steps: false` is an outcome in which the check looked and left the answer as it was: it is not counted as stepping in. */
type Outcome = { then: Say | null; steps?: false };
export type Known = { title: string; does: string; said: Say; out: Record<string, Outcome> };

const times = (n: number): string => (n === 1 ? "1 time" : `${n} times`);
const answers = (n: number): string => (n === 1 ? "1 answer" : `${n} answers`);
const calls = (n: number): string => (n === 1 ? "1 call" : `${n} calls`);
/** A check that only ever asks again: its outcome "nudge" is the step, and what became of it is the three fates (gates.ts). */
const asks = (title: string, does: string, said: Say, more: Record<string, Outcome> = {}): Known => ({ title, does, said, out: { nudge: { then: null }, ...more } });
/** A check with one outcome that is a step. */
const one = (title: string, does: string, outcome: string, then: Say, said: Say = then): Known => ({ title, does, said, out: { [outcome]: { then } } });
/** A refusal of a fix: the outcome is always "refused". */
const refuses = (title: string, does: string): Known => one(title, does, "refused", (n) => `${n} refused`, (n) => `refused ${n} proposed ${n === 1 ? "fix" : "fixes"}`);

export const FATES: Record<string, Say> = {
  accepted: (n) => `${n} used the new answer`,
  restored: (n) => `${n} went back to the earlier answer, nothing new was read`,
  "kept-earlier": (n) => `${n} went back to the earlier answer, the new one was worse`,
};

export const KNOWN: Record<string, Known> = {
  "no-evidence": asks("No evidence read", "Sends the model back to look when it answered without reading anything", (n) => `sent ${answers(n)} back to look`),
  "log-gap": asks("No logs read", "Asks for the container's logs when an alert was answered with no log line, though a playbook reads them", (n) => `asked for logs ${times(n)}`),
  "image-gap": asks("Image tag", "Asks again when the answer names an image only as the one that failed to pull", (n) => `asked for a working image tag ${times(n)}`),
  "rca-completeness": asks("Unfinished answer", "Asks for the part of the analysis that is missing", (n) => `asked for a missing part ${times(n)}`),
  "nudge-lost-rca": one("Analysis lost", "Keeps the analysis when the extra round replaced it with something that is not one", "kept", (n) => `${n} kept the analysis`, (n) => `kept an analysis ${times(n)}`),
  "scope-decline": asks("Out-of-scope answer", "An alert cannot be out of scope: asks once more, then puts a visible failure in the place of the line", (n) => `stopped ${answers(n)} that called an alert out of scope`,
    { replaced: { then: (n) => `${n} replaced by a visible failure` } }),
  "tool-budget": one("Tool budget", "Ends the tool calls of a conversation turn when its rounds are spent and asks for the answer", "forced", (n) => `${n} told to answer`, (n) => `ended the tool calls ${times(n)}`),
  "iteration-ceiling": { title: "Step limit", does: "Ends the model calls of a run at its step limit and asks it to answer with what it has", said: (n) => `hit the step limit ${times(n)}`,
    out: { forced: { then: (n) => `${n} told to answer with what they had` }, exhausted: { then: (n) => `${n} ended without a conclusion` } } },
  deadline: { title: "Out of time", does: "Ends a run at its time limit", said: (n) => `ran out of time ${times(n)}`,
    out: { forced: { then: (n) => `${n} told to answer with what they had` }, apology: { then: (n) => `${n} ended with an apology` } } },
  delegate: one("Delegate", "Refuses a side investigation when too little time is left", "refused", (n) => `${n} refused`, (n) => `refused ${n} ${n === 1 ? "side investigation" : "side investigations"}`),
  placeholder: one("Placeholder in a call", "Refuses a tool call that carries a placeholder as a value", "refused", (n) => `${n} refused`, (n) => `refused ${calls(n)} with a placeholder`),
  injection: one("Injected text", "Marks what a tool returned as data when it reads like an instruction to the model", "framed", (n) => `${n} marked as data, not blocked`, (n) => `marked ${n} tool ${n === 1 ? "result" : "results"} as data`),
  "repeat-call": one("Same call twice", "Answers a repeated tool call from what it returned the first time, without running it again", "memo", (n) => `${n} answered from memory`, (n) => `answered ${n} repeated ${n === 1 ? "call" : "calls"} from memory`),
  "log-fanout": one("Many pods' logs", "In a conversation, asks which pod when a turn would read the logs of more than two", "refused", (n) => `${n} refused`, (n) => `refused ${n} log ${n === 1 ? "sweep" : "sweeps"}`),
  "scope-lock": one("Out-of-scope call", "Refuses tool calls outside the namespace a question is about", "refused", (n) => `${n} refused`, (n) => `refused ${calls(n)} outside the question's namespace`),
  "write-blocked": one("Write tool", "Refuses a call to a tool that changes the cluster during an investigation", "refused", (n) => `${n} refused`, (n) => `refused ${calls(n)} to a write tool`),
  "confidence-cap": { title: "Too sure", does: "Lowers High to Medium when the answer reports no logs", said: (n) => `capped ${answers(n)}`,
    out: { capped: { then: (n) => `${n} capped` }, "kept-high": { then: (n) => `${n} left High as it was`, steps: false } } },
  "cluster-cap": one("Unknown cluster", "Caps Confidence at Low when the alert names no known cluster", "capped", (n) => `${n} capped`, (n) => `capped ${answers(n)} for an unknown cluster`),
  "template-echo": one("Template left in", "Removes placeholders copied from the answer template", "dropped", (n) => `${n} cleaned`, (n) => `took template text out of ${answers(n)}`),
  "fabricated-note": one("Invented note", "Removes a [system note] line the model wrote itself", "dropped", (n) => `${n} cleaned`, (n) => `took an invented note out of ${answers(n)}`),
  runbook: one("Bad command", "Drops a Runbook command that is not a read-only kubectl, helm or flux command", "dropped", (n) => `${n} dropped`, (n) => `dropped commands from ${answers(n)}`),
  offer: one("Offer line", "Takes the [OFFER] line out of the answer before it is posted", "stripped", (n) => `${n} removed`, (n) => `took the offer line out of ${answers(n)}`),
  grounding: asks("Unknown name", "Asks again when the answer names a workload that no tool returned; after a follow-up, warns instead", (n) => `caught a name no tool returned ${times(n)}`,
    { gap: { then: (n) => `${n} warned in the thread` } }),
  "rca-structure": { title: "Answer shape", does: "Notes whether the answer is a full analysis or a conversation reply", said: () => "", out: { card: { then: (n) => `${n} posted as a card`, steps: false }, conversation: { then: (n) => `${n} posted as a conversation`, steps: false } } },
  "unsafe-advice": asks("Unsafe advice", "Asks once for a rewrite of advice that must never be done here (cordon a control plane, restart etcd), then marks it", (n) => `flagged unsafe advice ${times(n)}`,
    { footer: { then: (n) => `${n} posted with a warning` } }),
  "remediation-kind": refuses("Wrong kind", "Refuses a fix that names a workload under a kind it is not"),
  "remediation-node": refuses("Node action", "Refuses a node or host action that the thread does not support"),
  "remediation-replacement": refuses("Pointless restart", "Refuses a restart that cannot fix what was found: a healthy workload, a passing probe, a permission denial"),
  "remediation-quarantine": refuses("Scale to zero", "Refuses scaling a workload to zero without evidence that it is idle"),
  "remediation-orphan": refuses("Delete of a resource", "Refuses deleting a resource that no cleanup search of the thread named"),
  "remediation-rollback": refuses("Rollback", "Refuses a rollback that the timeline of changes does not support, or whose revision is stale"),
  "remediation-offer": refuses("Fix off the offer", "Refuses a fix that wandered off the [OFFER] of the answer"),
  "remediation-target": refuses("Unseen workload", "Refuses a fix for a workload that nothing in the thread showed"),
  "remediation-resource-fault": refuses("Resize without a fault", "Refuses a resize when no fault that resizing addresses was found"),
  "remediation-scale": refuses("Scale out unmeasured", "Refuses scaling out when nothing measured the workload as short"),
  "remediation-image": refuses("Image not seen", "Refuses an image change to an image that nothing in the thread showed, or that already runs"),
  "remediation-other": refuses("Other refusal", "Refuses a fix by a rule that has no name of its own"),
  "dry-run": one("Dry run", "Drops a proposal whose test run on the cluster was refused", "failed", (n) => `${n} dropped`, (n) => `dropped ${n} proposed ${n === 1 ? "fix" : "fixes"} after a test run`),
  proposal: { title: "Fix proposal", does: "Records what became of a proposed fix: a card, none, or a refusal", said: (n) => `refused ${n} proposed ${n === 1 ? "fix" : "fixes"}`,
    out: { posted: { then: (n) => `${n} became a card`, steps: false }, null: { then: (n) => `${n} had no proposal`, steps: false },
      "refused-hidden": { then: (n) => `${n} refused, not posted` }, "refused-posted": { then: (n) => `${n} refused, said in the thread` }, "refused-corrected": { then: (n) => `${n} refused, with a correction posted` } } },
};
