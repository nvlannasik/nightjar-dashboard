import type { ReactNode } from "react";
import { Button } from "../ui/button";
import { Gate } from "../ui/gate";
import { Icon } from "../ui/icon";

/**
 * The notice when the dashboard itself cannot open (the agent does not answer, or the app crashed). It is no
 * page of the shell: there may be no session to show one for. A reload, not a refetch: a challenge in front of
 * the agent can only run in a page load.
 */
export function CannotOpen({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Gate>
      <title>{`${title} · Nightjar`}</title>
      <div className="nj-empty" role="alert">
        <span className="nj-bad"><Icon name="failed" size={30} /></span>
        <h1>{title}</h1>
        <p>{children}</p>
        <div className="nj-actions"><Button kind="primary" icon="refresh" onClick={() => window.location.reload()}>Reload this page</Button></div>
      </div>
    </Gate>
  );
}
