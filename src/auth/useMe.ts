import { useQuery } from "@tanstack/react-query";
import { api, ME_KEY, call } from "../api/client";
import type { Me, Role } from "../api/client";

export { ME_KEY };

/** GET /auth/me. A 401 is an answer ("signed out"), so it resolves to null instead of failing. */
export async function fetchMe(): Promise<Me | null> {
  const { data, error, response } = await api.GET("/auth/me");
  if (response.status === 401) return null;
  return call(Promise.resolve({ data, error, response }));
}

export const useMe = () => useQuery({ queryKey: ME_KEY, queryFn: fetchMe, staleTime: 30_000 });

const RANK: Record<Role, number> = { read_only: 0, developer: 1, admin: 2 };
export const atLeast = (have: Role, min: Role): boolean => RANK[have] >= RANK[min];
