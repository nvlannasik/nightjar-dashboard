import type { Role } from "../api/client";

/** The role in words, everywhere the UI says it. */
export const ROLE_WORD: Record<Role, string> = { read_only: "reader", developer: "developer", admin: "admin" };

const RANK: Record<Role, number> = { read_only: 0, developer: 1, admin: 2 };
export const atLeast = (have: Role, min: Role): boolean => RANK[have] >= RANK[min];

/** The roles that may do something that needs `min`, as a plural: "admins", "developers and admins". */
export const rolesFrom = (min: Role): string =>
  (Object.keys(RANK) as Role[]).filter((r) => atLeast(r, min) && r !== "read_only").map((r) => `${ROLE_WORD[r]}s`).join(" and ");

/** What a role may do, in one place: the cards of the role dialog say `card`, the lede of the Users page says `A reader ${lede}`. */
export const ROLE_MAY: Record<Role, { card: string; lede: string }> = {
  read_only: { card: "Sees incidents, postmortems, digests, hosts, and what runs in the clusters.", lede: "sees incidents, postmortems, digests, hosts, and what runs in the clusters." },
  developer: { card: "Also sees how the agent worked on an incident, its alert memory and conversations, its rules and playbooks, how its harness works, and the benchmark.", lede: "also sees how the agent worked on an incident, its alert memory and conversations, its rules and playbooks, how its harness works, and the benchmark." },
  admin: { card: "Also approves fixes, sees who may do what, and manages users.", lede: "also approves fixes, sees who may do what, and manages accounts." },
};

/** One role's sentence: "A reader sees incidents, postmortems, digests, hosts, and what runs in the clusters.", "An admin also approves fixes and manages accounts." */
export const roleMay = (r: Role): string => `${/^[aeiou]/.test(ROLE_WORD[r]) ? "An" : "A"} ${ROLE_WORD[r]} ${ROLE_MAY[r].lede}`;
