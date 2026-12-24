import { useState, type FormEvent } from "react";
import { api, call } from "../../api/client";
import type { Role, User } from "../../api/client";
import { ROLE_MAY, ROLE_WORD } from "../../auth/roles";
import { proposePassword } from "../../lib/password";
import { Button } from "../../ui/button";
import { Dialog } from "../../ui/dialog";
import { Field, Input, RadioCards } from "../../ui/field";
import { PasswordField } from "./PasswordField";
import { Fault, useWrite } from "./write";

export const ROLES: Role[] = ["read_only", "developer", "admin"];
export const roleName = (r: Role) => ROLE_WORD[r].charAt(0).toUpperCase() + ROLE_WORD[r].slice(1);
export const nameOf = (u: User) => u.display_name || u.username;
const OPTIONS = ROLES.map((r) => ({ value: r, label: roleName(r), help: ROLE_MAY[r].card }));

type Common = { onClose: () => void; onDone: (said: string) => void };

/** Cancel and the confirming button, side by side; the confirm is busy while its call is out. */
const Buttons = ({ onClose, busy, go, disabled }: { onClose: () => void; busy: boolean; go: string; disabled?: boolean }) => (
  <div className="nj-actions">
    <Button onClick={onClose}>Cancel</Button>
    <Button kind="primary" type="submit" busy={busy} disabled={disabled}>{go}</Button>
  </div>
);
const submitting = (go: () => void) => (e: FormEvent) => { e.preventDefault(); go(); };

export function AddDialog({ onClose, onDone }: Common) {
  const [username, setUsername] = useState("");
  const [display, setDisplay] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("read_only");
  const [password, setPassword] = useState(proposePassword);
  const name = username.trim();
  const w = useWrite(
    () => call(api.POST("/users", { body: { username: name, ...(display.trim() ? { display_name: display.trim() } : {}), ...(email.trim() ? { email: email.trim() } : {}), role, password } })),
    () => onDone(`Added ${name}. They can sign in with the password you gave them.`),
  );
  const at = (k: string) => (w.fault?.where === k ? w.fault.text : undefined);
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !w.busy) onClose(); }} title="Add a user">
      <form className="nj-form" onSubmit={submitting(() => w.go())}>
        {w.fault?.where === "top" && <Fault text={w.fault.text} />}
        <Field label="Username" help="Lower-case letters, digits, dot, dash or underscore." error={at("username")}>
          {(a) => <Input {...a} name="username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} required />}
        </Field>
        <Field label="Display name" optional>
          {(a) => <Input {...a} name="display_name" value={display} onChange={(e) => setDisplay(e.target.value)} autoComplete="off" />}
        </Field>
        <Field label="Email" optional error={at("email")}>
          {(a) => <Input {...a} name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />}
        </Field>
        <RadioCards legend="Role" name="role" value={role} onChange={setRole} options={OPTIONS} />
        <PasswordField label="First password" value={password} onChange={setPassword} error={at("password")} />
        <Buttons onClose={onClose} busy={w.busy} go={name ? `Add ${name}` : "Add the user"} />
      </form>
    </Dialog>
  );
}

export function RoleDialog({ u, onClose, onDone }: Common & { u: User }) {
  const [role, setRole] = useState<Role>(u.role);
  const w = useWrite(
    () => call(api.PATCH("/users/{id}", { params: { path: { id: u.id } }, body: { role } })),
    () => onDone(`${u.username} is now ${roleName(role) === "Admin" ? "an admin" : `a ${ROLE_WORD[role]}`}.`),
  );
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !w.busy) onClose(); }} title={`Change the role of ${nameOf(u)}`}>
      <form className="nj-form" onSubmit={submitting(() => w.go())}>
        {w.fault && <Fault text={w.fault.text} />}
        <RadioCards legend="Role" name="role" value={role} onChange={setRole} options={OPTIONS} />
        <Buttons onClose={onClose} busy={w.busy} go="Change the role" disabled={role === u.role} />
      </form>
    </Dialog>
  );
}

export function PasswordDialog({ u, onClose, onDone }: Common & { u: User }) {
  const [password, setPassword] = useState(proposePassword);
  const w = useWrite(
    () => call(api.POST("/users/{id}/password", { params: { path: { id: u.id } }, body: { password } })),
    () => onDone(`New password set for ${u.username}.`),
  );
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !w.busy) onClose(); }} title={`New password for ${nameOf(u)}`}>
      <form className="nj-form" onSubmit={submitting(() => w.go())}>
        {w.fault?.where === "top" && <Fault text={w.fault.text} />}
        <PasswordField label="New password" value={password} onChange={setPassword} error={w.fault?.where === "password" ? w.fault.text : undefined} />
        <Buttons onClose={onClose} busy={w.busy} go="Set the password" />
      </form>
    </Dialog>
  );
}

/** A question before a write that cannot be taken back by the page itself: what happens, then the way out and the way on. */
export function AskDialog({ title, lede, keep, go, run, said, onClose, onDone }: Common & {
  title: string; lede: string; keep: string; go: string; run: () => Promise<unknown>; said: string;
}) {
  const w = useWrite(run, () => onDone(said));
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !w.busy) onClose(); }} title={title} lede={lede}>
      {w.fault && <Fault text={w.fault.text} />}
      <div className="nj-actions">
        <Button onClick={onClose}>{keep}</Button>
        <Button kind="primary" busy={w.busy} onClick={() => w.go()}>{go}</Button>
      </div>
    </Dialog>
  );
}
