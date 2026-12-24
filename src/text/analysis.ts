/**
 * What an analysis is, from its text alone: `unfinished` (the agent stored its own sentence for running out of time or steps,
 * which begins "⚠️ Investigation", and no report follows it), `found` (it has a "Root Cause" section) or `posted` (anything else). The way, the events
 * and through them the preview all read it here, so they tell one story.
 */
export type AnalysisKind = "unfinished" | "found" | "posted";

const UNFINISHED = /^\s*⚠️?\s*Investigation/u;
const CAUSE = /^[ \t]*\*[^\p{L}\p{N}*\n]*root cause\*[ \t]*$/imu;

export const analysisKind = (rca: string): AnalysisKind => (CAUSE.test(rca) ? "found" : UNFINISHED.test(rca) ? "unfinished" : "posted");

/** A confidence that is null or the word "unknown" was not rated. */
export const ratedConfidence = (c: string | null | undefined): string | null => (c && c.trim().toLowerCase() !== "unknown" ? c : null);
