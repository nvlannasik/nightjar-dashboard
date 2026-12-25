import { apiError, json, meOf, mockApi, type Handler } from "./harness";
import { clusters, inventory, modelAnswer } from "./cluster";

/** The reads of the Cluster page, each replaceable: the clusters, the inventory and the model of `dev`, and of `stg`. */
export type Reads = { clusters?: unknown; inventory?: Handler; model?: Handler; stg?: Handler };
export const unreachable = (reason = "stg did not answer within 10s") => apiError(503, "cluster_unreachable", reason);

export function clusterApi(r: Reads = {}) {
  return mockApi({
    "GET /auth/me": () => json(200, meOf()),
    "GET /incidents/open-count": () => json(200, { count: 0, capped: false }),
    "GET /clusters": () => json(200, r.clusters ?? clusters),
    "GET /clusters/dev/inventory": r.inventory ?? (() => json(200, inventory)),
    "GET /clusters/dev/model": r.model ?? (() => json(200, modelAnswer)),
    "GET /clusters/stg/inventory": r.stg ?? (() => unreachable()),
    "GET /clusters/stg/model": () => json(200, { model: null }),
  });
}
