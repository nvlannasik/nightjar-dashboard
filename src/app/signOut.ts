import { useSyncExternalStore } from "react";
import { useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { api, ApiError, call, ME_KEY } from "../api/client";
import { describe } from "../api/messages";
import { setSessionEnded } from "../api/session";
import { clearDrafts } from "../lib/draft";

// What went wrong with the last sign-out, said by the shell above the page: it can be started from the account
// page, from More and from the finder, and none of them is where the reader is looking when it fails.
let error = "";
const subs = new Set<() => void>();
export function setSignOutError(v: string): void {
  if (error === v) return;
  error = v;
  subs.forEach((f) => f());
}
export const useSignOutError = (): string => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => error);

/** The one way out. */
export function useSignOut(): () => Promise<void> {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    setSignOutError("");
    try {
      await call(api.POST("/auth/logout"));
    } catch (e) {
      // 401 means the session is already gone, which is what sign-out wanted. Anything else is a
      // refusal: the session is still valid, so stay put and say so instead of faking it.
      if (!(e instanceof ApiError && e.status === 401)) {
        setSignOutError(`Could not sign out. ${describe(e)}`);
        return;
      }
    }
    // A 401 on the logout call marked the session as ended; the reader meant to leave.
    setSessionEnded(false);
    clearDrafts();
    qc.clear();
    qc.setQueryData(ME_KEY, null);
    void navigate("/sign-in", { replace: true });
  };
}
