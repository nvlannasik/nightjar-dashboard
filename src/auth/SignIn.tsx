import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { api, call, describe, ME_KEY } from "../api/client";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { safeNext } from "./next";

export function SignIn() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // No chrome here: body.bare is the one-column grid (atlas.css).
  useEffect(() => {
    document.body.classList.add("bare");
    return () => document.body.classList.remove("bare");
  }, []);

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
      qc.setQueryData(ME_KEY, me);
      void navigate(safeNext(params.get("next")), { replace: true });
    } catch (err) {
      setError(describe(err));
      setBusy(false);
    }
  }

  return (
    <div className="pane">
      <main id="main">
        <section className="signin">
          <h1>Sign in</h1>
          <p className="signin-lede">Nightjar dashboard. Use the account an admin created for you.</p>
          {error && (
            <p className="formerror" role="alert">
              {error}
            </p>
          )}
          <form onSubmit={(e) => void submit(e)} className="signin-form">
            <Label htmlFor="username">Username</Label>
            <Input id="username" name="username" autoComplete="username" required autoFocus />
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
