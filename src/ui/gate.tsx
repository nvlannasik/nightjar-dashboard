import type { ReactNode } from "react";
import { Bird, Wordmark } from "./brand";
import { GateNight } from "./gate-night";

/**
 * What stands before the dashboard opens: the name, the one thing to do (a form, or why nothing opens), and a
 * line under it, beside the picture of the night. It is the page's main landmark.
 */
export function Gate({ children, foot }: { children: ReactNode; foot?: ReactNode }) {
  return (
    <main id="main" className="nj-gate">
      <div className="nj-gate__form">
        <span className="nj-brand"><Bird width={36} /><Wordmark height={22} /></span>
        {children}
        {foot && <p className="nj-muted nj-small">{foot}</p>}
      </div>
      <GateNight />
    </main>
  );
}
