import { useState } from "react";
import type { FormEvent } from "react";
import { api, ApiError, call } from "../api/client";
import type { Role } from "../api/client";
import { describe } from "../api/messages";
import { THEMES, useTheme } from "../app/theme";
import type { Theme } from "../app/theme";
import { useSignOut } from "../app/signOut";
import { useMe } from "../auth/useMe";
import { Button } from "../ui/button";
import { Field, Input } from "../ui/field";
import { Page, PageHead, Section } from "../ui/page";
import { Scene } from "../ui/scene";
import { SegButtons } from "../ui/seg";
import { Kv } from "../ui/rows";
import { At } from "../ui/time";
import { useNow } from "../lib/useNow";

const MAY: Record<Role, string> = {
  read_only: "You can see incidents, postmortems, digests and hosts.",
  developer: "You can also see how the agent works.",
  admin: "You can approve fixes, manage users and see how the agent works.",
};
const THEME_WORD: Record<Theme, string> = { auto: "System", light: "Light", dark: "Dark" };

function Password() {
  const [wrong, setWrong] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setBusy(true);
    setWrong("");
    setError("");
    setDone(false);
    try {
      await call(api.POST("/auth/password", { body: { current_password: String(f.get("current")), new_password: String(f.get("next")) } }));
      setDone(true);
      form.reset();
    } catch (err) {
      // A wrong current password is the one fault that belongs under its own field.
      if (err instanceof ApiError && err.code === "invalid_credentials") setWrong("Your current password is wrong.");
      else setError(describe(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="nj-form" onSubmit={(e) => void submit(e)}>
      <Field label="Current password" error={wrong}>
        {(a) => <Input {...a} name="current" type="password" autoComplete="current-password" required />}
      </Field>
      <Field label="New password" help="12 to 128 characters. This session stays; your other sessions end." error={error}>
        {(a) => <Input {...a} name="next" type="password" autoComplete="new-password" required />}
      </Field>
      <div className="nj-actions">
        <Button kind="primary" type="submit" busy={busy}>Change password</Button>
        <span className="nj-muted nj-small" role="status">{done && "Password changed. Your other sessions were signed out."}</span>
      </div>
    </form>
  );
}

export function Account() {
  const { data: me } = useMe();
  const [theme, setTheme] = useTheme();
  const signOut = useSignOut();
  const now = useNow();
  if (!me) return null;
  const { username, display_name, email, role, last_login_at } = me.user;
  return (
    <>
      <PageHead crumbs={["Your account"]} title="Account" />
      <Scene title={display_name || username} lede={MAY[role]} />
      <Page>
        <Section title="Profile">
          <div className="nj-form"><Kv rows={[["Username", username], ["Email", email ?? "—"], ["Signed in", <At at={last_login_at} now={now} />]]} /></div>
        </Section>
        <Section title="Look">
          <div className="nj-form">
            <div><SegButtons label="Theme" value={theme} onChange={setTheme} options={THEMES.map((t) => ({ value: t, label: THEME_WORD[t] }))} /></div>
            <p className="nj-muted nj-small">System follows your device.</p>
          </div>
        </Section>
        <Section title="Password"><Password /></Section>
        <div className="nj-ruled"><Button icon="sign-out" onClick={() => void signOut()}>Sign out</Button></div>
      </Page>
    </>
  );
}
