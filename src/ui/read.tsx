import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ApiError } from "../api/client";
import { describe } from "../api/messages";
import { fmtElapsed } from "../lib/format";
import { useNow } from "../lib/useNow";
import { Button } from "./button";
import { Scene } from "./scene";

/** A few words under a title, with what to do next. */
export const Empty = ({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) => (
  <div className="nj-empty"><h3>{title}</h3>{children && <p>{children}</p>}{action}</div>
);

/** Old data stands under this, with how old it is and a way to try again. Only the fact is announced: the age would be read again. */
export function Stale({ at, busy, onRetry }: { at: number; busy: boolean; onRetry: () => void }) {
  const now = useNow(15_000);
  return (
    <div className="nj-stale">
      <p><b role="status">Could not refresh.</b> This is from {fmtElapsed(now.getTime() - at)} ago.</p>
      <Button busy={busy} onClick={onRetry}>Try now</Button>
    </div>
  );
}

export const Bone = ({ w, h }: { w: string; h: number }) => <span className="nj-bone" style={{ width: w, height: h }} />;

/** The shape of rows to come, so that nothing jumps. */
export const RowBones = ({ n = 3, label }: { n?: number; label: string }) => (
  <div className="nj-rows" role="status" aria-label={label}>
    {Array.from({ length: n }, (_, i) => (
      <div className="nj-row" key={i}>
        <Bone w="16px" h={16} />
        <span className="nj-row__text"><Bone w={`${58 - (i % 3) * 12}%`} h={14} /><Bone w={`${34 - (i % 3) * 6}%`} h={12} /></span>
        <Bone w="112px" h={12} />
        <Bone w="52px" h={12} />
      </div>
    ))}
  </div>
);

export const SceneBones = ({ label }: { label: string }) => (
  <section className="nj-scene nj-scene--flat nj-night" role="status" aria-label={label}>
    <div className="nj-scene__head"><Bone w="min(420px, 80%)" h={34} /><Bone w="min(560px, 92%)" h={16} /></div>
  </section>
);

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * The one answer to "the read failed" for every page that reads. Data is shown with whatever it has: in a
 * section a failed refresh stands over it as `Stale`; on a page the head's `Live` says it. With no data, a
 * failed read says so and why, and offers a retry; it is never an empty page or a row of zeros.
 */
export function Read<T>({ query, what, place = "page", loading, notFound, children }: {
  query: UseQueryResult<T>; what: string; place?: "page" | "section"; loading?: ReactNode; notFound?: ReactNode; children: (data: T) => ReactNode;
}) {
  if (query.data !== undefined) {
    return (
      <>
        {place === "section" && query.isError && <Stale at={query.dataUpdatedAt} busy={query.isFetching} onRetry={() => void query.refetch()} />}
        {children(query.data)}
      </>
    );
  }
  if (query.isError) {
    if (notFound && query.error instanceof ApiError && query.error.status === 404) return <>{notFound}</>;
    const title = `${what} could not be read`;
    const retry = <Button icon="refresh" busy={query.isFetching} onClick={() => void query.refetch()}>Try again</Button>;
    return place === "page"
      ? <Scene role="alert" title={title} lede={describe(query.error)} actions={retry} />
      : <div role="alert"><Empty title={title} action={retry}>{describe(query.error)}</Empty></div>;
  }
  // A disabled query is not loading: it was never asked.
  if (query.fetchStatus === "idle") return null;
  if (loading) return <>{loading}</>;
  const label = `Loading ${lower(what)}`;
  return place === "page" ? <SceneBones label={label} /> : <RowBones label={label} />;
}
