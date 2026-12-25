import { useEffect, useState, type ComponentType } from "react";
import { Button } from "../ui/button";
import { Bone } from "../ui/read";

type Loaded<P> = { state: "loading" } | { state: "failed" } | { state: "ready"; View: ComponentType<P> };

/**
 * A map that is loaded when its page opens, not with the app. While it comes the frame holds its place; when it cannot (a lost
 * connection, a new release that took the old file away) the page stays whole: one sentence stands where the map would be, with a
 * way to ask again. Everything the map shows is also in the page's text, so nothing is lost but the picture.
 */
export function LazyMap<P extends object>({ load, props, what, onLost }: {
  load: () => Promise<{ default: ComponentType<P> }>; props: P; what: string; onLost?: (lost: boolean) => void;
}) {
  const [loaded, setLoaded] = useState<Loaded<P>>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [failures, setFailures] = useState(0);
  useEffect(() => {
    let live = true;
    load().then(
      (m) => { if (live) { setLoaded({ state: "ready", View: m.default }); onLost?.(false); } },
      () => { if (live) { setLoaded({ state: "failed" }); setFailures((n) => n + 1); onLost?.(true); } },
    );
    return () => { live = false; };
    // `load` is a literal import() of the page's: asking again is the attempt, not a new function.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);
  if (loaded.state === "ready") return <loaded.View {...props} />;
  if (loaded.state === "failed") {
    return (
      <div className="nj-map-lost" role="alert">
        <p>The map could not be loaded. {what}</p>
        {/* a browser may keep the failed import for the life of the page: the second press starts the page over */}
        {failures >= 2
          ? <Button onClick={() => window.location.reload()}>Reload the page</Button>
          : <Button onClick={() => { setLoaded({ state: "loading" }); setAttempt((n) => n + 1); }}>Try again</Button>}
      </div>
    );
  }
  return <div className="nj-map-lost" role="status" aria-label="Loading the map"><Bone w="min(420px, 80%)" h={16} /></div>;
}
