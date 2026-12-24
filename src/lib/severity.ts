export type SeverityClass = "critical" | "warning" | "lower";

/** The classification the API's series uses: warning and high are one class, everything else (and none) is the lowest. */
export function severityClass(s: string | null): SeverityClass {
  const v = s?.toLowerCase();
  return v === "critical" ? "critical" : v === "warning" || v === "high" ? "warning" : "lower";
}
