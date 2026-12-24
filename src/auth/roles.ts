import type { Role } from "../api/client";

/** The role in words, everywhere the UI says it. */
export const ROLE_WORD: Record<Role, string> = { read_only: "reader", developer: "developer", admin: "admin" };

const RANK: Record<Role, number> = { read_only: 0, developer: 1, admin: 2 };
export const atLeast = (have: Role, min: Role): boolean => RANK[have] >= RANK[min];

/** The roles that may do something that needs `min`, as a plural: "admins", "developers and admins". */
export const rolesFrom = (min: Role): string =>
  (Object.keys(RANK) as Role[]).filter((r) => atLeast(r, min) && r !== "read_only").map((r) => `${ROLE_WORD[r]}s`).join(" and ");
