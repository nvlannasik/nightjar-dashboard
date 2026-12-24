import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ApiError } from "../api/client";
import { describe } from "../api/messages";
import { fmtAgo } from "../lib/format";
import { useNow } from "../lib/useNow";
import { Button } from "./old/button";
import { Empty } from "./blocks";

/**
 * The one answer to "the read failed", for every page that reads. A failed read is never an
 * empty page or a row of zeros: with no data it says it could not load and offers a retry; with
 * older data it keeps that data under a note that says how old it is.
 */
export function QueryView<T>({ query, notFound, children }: {
  query: UseQueryResult<T>;
  /** Shown for a 404 instead of the failure, for a page about one thing that may not exist. */
  notFound?: ReactNode;
  children: (data: T) => ReactNode;
}) {
  const now = useNow();
  if (query.data !== undefined) {
    return (
      <>
        {query.isError && (
          // Only the fact is the live region: the age changes every minute and would be read out again.
          <p className="note">
            <span role="status">Could not refresh.</span> Showing data from {fmtAgo(new Date(query.dataUpdatedAt).toISOString(), now)}.
          </p>
        )}
        {children(query.data)}
      </>
    );
  }
  if (query.isError) {
    if (notFound && query.error instanceof ApiError && query.error.status === 404) return <>{notFound}</>;
    return (
      <div role="alert">
        <Empty headline="Could not load this." next={describe(query.error)} />
        <div className="actions justify-center mt-3">
          <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>Try again</Button>
        </div>
      </div>
    );
  }
  // A disabled query is not loading: it was never asked (the caller's role check said no).
  if (query.fetchStatus === "idle") return null;
  return <p role="status" className="note">Loading…</p>;
}
