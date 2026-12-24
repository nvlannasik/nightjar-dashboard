import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { api, call, ME_KEY } from "../api/client";
import { setSessionEnded, useSessionEnded } from "../api/session";
import { describe } from "../api/messages";
import { useBare } from "../app/useBare";
import { Button } from "../ui/old/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { safeNext } from "./next";

export function SignIn() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const ended = useSessionEnded();

  useBare();

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const me = await call(
        api.POST("/auth/login", {
          body: { username: String(f.get("username")), password: String(f.get("password")) },
        }),
      );
      // Entries now live for an hour, and the next user of this browser may have a lower role.
      qc.clear();
      setSessionEnded(false);
      qc.setQueryData(ME_KEY, me);
      void navigate(safeNext(params.get("next")), { replace: true });
    } catch (err) {
      setError(describe(err));
      setBusy(false);
    }
  }

  return (
    <div className="pane">
      <title>Sign in · Nightjar</title>
      <main id="main">
        <section className="signin">
          <h1>Sign in</h1>
          <p className="signin-lede">
            {ended ? "Your session ended. Sign in to go back to where you were." : "Nightjar dashboard. Use the account an admin created for you."}
          </p>
          {error && (
            <p className="formerror" role="alert">
              {error}
            </p>
          )}
          <form onSubmit={(e) => void submit(e)} className="signin-form">
            <Label htmlFor="username">Username</Label>
            <Input id="username" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required autoFocus />
            <Label htmlFor="password">Password</Label>
            <Input id="password" name="password" type="password" autoComplete="current-password" required />
            <Button type="submit" disabled={busy} className="mt-4 w-full h-11">
              Sign in
            </Button>
          </form>
        </section>
      </main>
    </div>
  );
}
