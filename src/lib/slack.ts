import type { components } from "../api/schema";

// app_redirect needs no workspace domain. Each component is encoded: a stray & or # in a value
// must not add a query parameter or a fragment.
export const slackHref = (s: NonNullable<components["schemas"]["IncidentDetail"]["slack"]>) =>
  `https://slack.com/app_redirect?channel=${encodeURIComponent(s.channel)}&message_ts=${encodeURIComponent(s.thread_ts)}`;
