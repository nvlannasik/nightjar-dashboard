import { useState } from "react";
import type { FormEvent } from "react";
import { api, call } from "../api/client";
import { describe } from "../api/messages";
import { Button } from "../ui/old/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";

export function Account() {
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setBusy(true);
    setError("");
    setDone(false);
    try {
      await call(
        api.POST("/auth/password", {
          body: { current_password: String(f.get("current")), new_password: String(f.get("next")) },
        }),
      );
      setDone(true);
      form.reset();
    } catch (err) {
      setError(describe(err, { invalid_credentials: "Your current password is wrong." }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="doc">
      <title>Account · Nightjar</title>
      <div className="page-head">
        <div>
          <h1>Account</h1>
          <p className="meta">Change your own password. This session stays; your other sessions end.</p>
        </div>
      </div>
      <form className="card" onSubmit={(e) => void submit(e)}>
        {error && <p className="formerror" role="alert">{error}</p>}
        {done && <p className="note" role="status">Password changed. Your other sessions were signed out.</p>}
        <div className="field">
          <Label htmlFor="current">Current password</Label>
          <Input id="current" name="current" type="password" autoComplete="current-password" required />
        </div>
        <div className="field">
          <Label htmlFor="next">New password</Label>
          <Input id="next" name="next" type="password" autoComplete="new-password" required />
          <span className="note">12 to 128 characters.</span>
        </div>
        <Button type="submit" disabled={busy}>Change password</Button>
      </form>
    </div>
  );
}
