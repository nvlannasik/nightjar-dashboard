import { useRef, useState } from "react";
import { api, ApiError } from "../../api/client";
import { describe } from "../../api/messages";
import { downloadText } from "../../lib/download";
import { Button } from "../../ui/button";

/** The refusals this download can meet, in words; any other is said in the API's own. */
function refusal(status: number, body: unknown): string {
  let code = "", message = "";
  try { const e = ((typeof body === "string" ? JSON.parse(body) : body) as { error?: { code?: unknown; message?: unknown } }).error; code = String(e?.code ?? ""); message = String(e?.message ?? ""); } catch { /* not JSON */ }
  if (status === 404) return "No steps are recorded for this conversation.";
  if (status === 413) return "This trace is too large to download here.";
  if (status === 503 && code === "busy") return "Another trace is being downloaded. Try again in a moment.";
  return describe(new ApiError(status, code || "error", message || `Request failed (${status})`));
}

/**
 * The steps of a conversation, whole: the page fetches them (the agent may refuse, and a refusal is said here, not shown as JSON in a tab)
 * and saves them as trace-<ts>.json. A press while one is under way is swallowed by the button.
 */
export function DownloadSteps({ ts }: { ts: string }) {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  // A ref, not the state: a second press in the same moment sees it before the page has drawn "busy".
  const running = useRef(false);
  async function go() {
    if (running.current) return;
    running.current = true;
    setBusy(true); setSaid("");
    try {
      const { data, error, response } = await api.GET("/traces/{ts}", { params: { path: { ts } }, parseAs: "text" });
      if (response.ok) downloadText(`trace-${ts}.json`, data ?? "", "application/json");
      else if (response.status !== 401) setSaid(refusal(response.status, error));
    } catch (e) { setSaid(describe(e)); } finally { running.current = false; setBusy(false); }
  }
  return (
    <div className="nj-download">
      <Button kind="quiet" icon="download" busy={busy} onClick={() => void go()}>Download the steps</Button>
      <p className="nj-muted nj-small" role="status">{said}</p>
    </div>
  );
}
