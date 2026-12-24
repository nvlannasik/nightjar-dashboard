import { useState } from "react";
import type { FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, call } from "../api/client";
import { describe } from "../api/messages";
import type { Role, User } from "../api/client";
import { Button } from "../ui/old/button";
import { Dialog } from "../ui/old/dialog";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Select } from "../ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/old/table";

const ROLES: { value: Role; label: string }[] = [
  { value: "read_only", label: "read only" },
  { value: "developer", label: "developer" },
  { value: "admin", label: "admin" },
];
const KEY = ["users"] as const;

// Numeric and locale-independent (2026-12-21 08:00, local time): short enough not to wrap.
const fmt = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeStyle: "short" });
const when = (iso: string | null) => (iso ? <time dateTime={iso}>{fmt.format(new Date(iso))}</time> : "Never");

type Dlg = { kind: "create" } | { kind: "password"; user: User } | null;

export function Users() {
  const qc = useQueryClient();
  const [dlg, setDlg] = useState<Dlg>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  const list = useQuery({ queryKey: KEY, queryFn: () => call(api.GET("/users")).then((r) => r.items) });

  // One mutation path for the row actions: clear the last message, run, refresh, and show the
  // API's own words if it refuses (409 last_admin included).
  const act = useMutation({
    mutationFn: async ({ run }: { run: () => Promise<unknown>; ok?: string }) => run(),
    onMutate: () => { setError(""); setNote(""); },
    onSuccess: async (_d, v) => { if (v.ok) setNote(v.ok); await qc.invalidateQueries({ queryKey: KEY }); },
    onError: (e) => setError(describe(e)),
  });

  const patch = (u: User, body: { role?: Role; disabled?: boolean }) =>
    act.mutate({ run: () => call(api.PATCH("/users/{id}", { params: { path: { id: u.id } }, body })) });

  return (
    <div className="doc">
      <title>Users · Nightjar</title>
      <div className="page-head">
        <div className="page-title">
          <p className="eyebrow">Admin</p>
          <h1>Users</h1>
          <p className="meta">{list.data ? `${list.data.length} ${list.data.length === 1 ? "user" : "users"}` : "Loading"}</p>
        </div>
        <Button onClick={() => setDlg({ kind: "create" })}>Create user</Button>
      </div>

      {error && <p className="formerror" role="alert">{error}</p>}
      {note && <p className="note" role="status">{note}</p>}
      {list.error && (
        <p className="formerror" role="alert">{describe(list.error)}</p>
      )}

      {list.data && (
        <Table aria-label="Users">
          <TableHeader>
            <TableRow>
              <TableHead>Username</TableHead><TableHead>Display name</TableHead><TableHead>Role</TableHead>
              <TableHead>Status</TableHead><TableHead>Last sign-in</TableHead><TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.data.map((u) => (
              <TableRow key={u.id}>
                <TableCell label="Username" className="wrapany"><strong>{u.username}</strong></TableCell>
                <TableCell label="Display name" className="wrapany">{u.display_name || "\u2014"}</TableCell>
                <TableCell label="Role">
                  <Select
                    aria-label={`Role for ${u.username}`} className="h-8 w-auto text-xs" value={u.role}
                    onChange={(e) => patch(u, { role: e.target.value as Role })}
                  >
                    {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                  </Select>
                </TableCell>
                <TableCell label="Status">
                  <span className="state" data-off={u.disabled ? "" : undefined}>{u.disabled ? "Disabled" : "Active"}</span>
                </TableCell>
                <TableCell label="Last sign-in" className="when">{when(u.last_login_at)}</TableCell>
                <TableCell label="Actions">
                  <div className="actions row">
                    <Button variant="outline" size="sm" aria-label={`${u.disabled ? "Enable" : "Disable"} ${u.username}`} onClick={() => patch(u, { disabled: !u.disabled })}>
                      {u.disabled ? "Enable" : "Disable"}
                    </Button>
                    <Button variant="outline" size="sm" aria-label={`Set password for ${u.username}`} onClick={() => setDlg({ kind: "password", user: u })}>
                      Set password
                    </Button>
                    <Button
                      variant="outline" size="sm" aria-label={`Sign out everywhere: ${u.username}`}
                      onClick={() => act.mutate({
                        run: () => call(api.DELETE("/users/{id}/sessions", { params: { path: { id: u.id } } })),
                        ok: `Signed ${u.username} out everywhere.`,
                      })}
                    >
                      Sign out everywhere
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <Dialog
        open={dlg !== null} onClose={() => setDlg(null)}
        title={dlg?.kind === "password" ? `Set password for ${dlg.user.username}` : "Create user"}
        description={dlg?.kind === "password" ? "12 to 128 characters. Tell them through another channel." : "They can change the password after signing in."}
      >
        {dlg?.kind === "create" && (
          <CreateForm onCancel={() => setDlg(null)} onDone={() => { setDlg(null); setError(""); setNote("User created."); void qc.invalidateQueries({ queryKey: KEY }); }} />
        )}
        {dlg?.kind === "password" && (
          <PasswordForm user={dlg.user} onCancel={() => setDlg(null)} onDone={() => { setDlg(null); setError(""); setNote(`Password set for ${dlg.user.username}.`); }} />
        )}
      </Dialog>
    </div>
  );
}

function useFormCall(run: (f: FormData) => Promise<unknown>, onDone: () => void) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await run(new FormData(e.currentTarget));
      onDone();
    } catch (err) {
      setError(describe(err));
      setBusy(false);
    }
  };
  return { error, busy, submit };
}

function CreateForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const { error, busy, submit } = useFormCall(
    (f) => {
      const email = String(f.get("email") ?? "").trim();
      return call(api.POST("/users", {
        body: {
          username: String(f.get("username")),
          display_name: String(f.get("display_name") ?? ""),
          ...(email ? { email } : {}),
          role: String(f.get("role")) as Role,
          password: String(f.get("password")),
        },
      }));
    },
    onDone,
  );
  return (
    <form onSubmit={(e) => void submit(e)}>
        {error && <p className="formerror" role="alert">{error}</p>}
        <div className="field"><Label htmlFor="c-username">Username</Label><Input id="c-username" name="username" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} required /></div>
        <div className="field"><Label htmlFor="c-name">Display name</Label><Input id="c-name" name="display_name" autoComplete="off" /></div>
        <div className="field"><Label htmlFor="c-email">Email</Label><Input id="c-email" name="email" type="email" autoComplete="off" /></div>
        <div className="field">
          <Label htmlFor="c-role">Role</Label>
          <Select id="c-role" name="role" defaultValue="read_only">
            {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </Select>
        </div>
        <div className="field"><Label htmlFor="c-password">Password</Label><Input id="c-password" name="password" type="password" autoComplete="new-password" required /></div>
        <div className="actions end">
          <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
          <Button type="submit" disabled={busy}>Create</Button>
        </div>
    </form>
  );
}

function PasswordForm({ user, onDone, onCancel }: { user: User; onDone: () => void; onCancel: () => void }) {
  const { error, busy, submit } = useFormCall(
    (f) => call(api.POST("/users/{id}/password", { params: { path: { id: user.id } }, body: { password: String(f.get("password")) } })),
    onDone,
  );
  return (
    <form onSubmit={(e) => void submit(e)}>
        {error && <p className="formerror" role="alert">{error}</p>}
        <div className="field"><Label htmlFor="p-password">New password</Label><Input id="p-password" name="password" type="password" autoComplete="new-password" required /></div>
        <div className="actions end">
          <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
          <Button type="submit" disabled={busy}>Set password</Button>
        </div>
    </form>
  );
}
