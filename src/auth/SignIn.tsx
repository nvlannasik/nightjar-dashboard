import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { api, ApiError, call, ME_KEY } from "../api/client";
import { setSessionEnded, useSessionEnded } from "../api/session";
import { describe } from "../api/messages";
import { Button } from "../ui/button";
import { Field, Input } from "../ui/field";
import { Gate } from "../ui/gate";
import { Icon } from "../ui/icon";
import { safeNext } from "./next";

export function SignIn() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [error, setError] = useState("");
  // Only a wrong name or password marks the fields: being throttled or unable to reach the agent is nothing either field did.
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);
  const ended = useSessionEnded();
  const password = useRef<HTMLInputElement>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    setWrong(false);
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
      setWrong(err instanceof ApiError && err.code === "invalid_credentials");
      setBusy(false);
      // The name stays as typed (the form is not reset); the next thing to do is the password.
      password.current?.focus();
    }
  }

  return (
    <Gate foot="No account, or a lost password? Ask an admin.">
      <title>Sign in · Nightjar</title>
      <form onSubmit={(e) => void submit(e)}>
        <div className="nj-top"><h1>Sign in</h1></div>
        {ended && (
          <p className="nj-panel nj-panel--row"><Icon name="clock" /><span>Your session ended. Sign in to go back to where you were.</span></p>
        )}
        <Field label="Username" invalid={wrong}>
          {(a) => <Input {...a} name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required autoFocus />}
        </Field>
        <Field label="Password" error={error}>
          {(a) => <Input {...a} ref={password} name="password" type="password" autoComplete="current-password" required aria-invalid={wrong ? true : undefined} />}
        </Field>
        <Button kind="primary" type="submit" busy={busy}>Sign in</Button>
      </form>
    </Gate>
  );
}
