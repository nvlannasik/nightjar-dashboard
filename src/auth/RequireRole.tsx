import type { ReactNode } from "react";
import type { Role } from "../api/client";
import { Forbidden } from "../pages/Forbidden";
import { atLeast, useMe } from "./useMe";

/** Hides nothing by itself: the API enforces every role. This only keeps a page from rendering. */
export function RequireRole({ min, children }: { min: Role; children: ReactNode }) {
  const { data: me } = useMe();
  if (!me) return null;
  return atLeast(me.user.role, min) ? children : <Forbidden />;
}
