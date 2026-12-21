import { useState } from "react";
import type { FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError, call, describe } from "../api/client";
import type { Role, User } from "../api/client";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Dialog, DialogClose, DialogContent } from "../ui/dialog";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Select } from "../ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { Forbidden } from "./Forbidden";

const ROLES: { value: Role; label: string }[] = [
  { value: "read_only", label: "read only" },
  { value: "developer", label: "developer" },
  { value: "admin", label: "admin" },
];
const roleLabel = (r: Role) => ROLES.find((x) => x.value === r)?.label ?? r;
const KEY = ["users"] as const;

const when = (iso: string | null) =>
  iso ? <time dateTime={iso}>{new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</time> : "Never";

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

  if (list.error instanceof ApiError && list.error.status === 403) return <Forbidden />;

  const patch = (u: User, body: { role?: Role; disabled?: boolean }) =>
    act.mutate({ run: () => call(api.PATCH("/users/{id}", { params: { path: { id: u.id } }, body })) });

  return (
    <div className="doc">
      <div className="page-head">
        <div>
          <h1>Users</h1>
          <p className="meta">{list.data ? `${list.data.length} ${list.data.length === 1 ? "user" : "users"}` : "Loading"}</p>
        </div>
        <Button onClick={() => setDlg({ kind: "create" })}>Create user</Button>
      </div>

      {error && <p className="formerror" role="alert">{error}</p>}
      {note && <p className="note" role="status">{note}</p>}
      {list.error && !(list.error instanceof ApiError && list.error.status === 403) && (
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
                <TableCell label="Username"><strong>{u.username}</strong></TableCell>
                <TableCell label="Display name">{u.display_name || "—"}</TableCell>
                <TableCell label="Role">
                  <Badge>{roleLabel(u.role)}</Badge>
                </TableCell>
                <TableCell label="Status">
                  <span className="state" data-off={u.disabled ? "" : undefined}>{u.disabled ? "Disabled" : "Active"}</span>
                </TableCell>
                <TableCell label="Last sign-in">{when(u.last_login_at)}</TableCell>
                <TableCell label="Actions">
                  <div className="actions">
                    <Select
                      aria-label={`Role for ${u.username}`} className="h-8 w-auto text-xs" value={u.role}
                      onChange={(e) => patch(u, { role: e.target.value as Role })}
                    >
                      {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                    </Select>
                    <Button variant="outline" size="sm" onClick={() => patch(u, { disabled: !u.disabled })}>
                      {u.disabled ? "Enable" : "Disable"}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setDlg({ kind: "password", user: u })}>
                      Set password
                    </Button>
                    <Button
                      variant="outline" size="sm"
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

      <Dialog open={dlg !== null} onOpenChange={(o) => { if (!o) setDlg(null); }}>
        {dlg?.kind === "create" && (
          <CreateDialog onDone={() => { setDlg(null); setError(""); setNote("User created."); void qc.invalidateQueries({ queryKey: KEY }); }} />
        )}
        {dlg?.kind === "password" && (
          <PasswordDialog user={dlg.user} onDone={() => { setDlg(null); setError(""); setNote(`Password set for ${dlg.user.username}.`); }} />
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

function CreateDialog({ onDone }: { onDone: () => void }) {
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
    <DialogContent title="Create user" description="They can change the password after signing in.">
      <form onSubmit={(e) => void submit(e)}>
        {error && <p className="formerror" role="alert">{error}</p>}
        <div className="field"><Label htmlFor="c-username">Username</Label><Input id="c-username" name="username" autoComplete="off" required /></div>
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
          <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
          <Button type="submit" disabled={busy}>Create</Button>
        </div>
      </form>
    </DialogContent>
  );
}

function PasswordDialog({ user, onDone }: { user: User; onDone: () => void }) {
  const { error, busy, submit } = useFormCall(
    (f) => call(api.POST("/users/{id}/password", { params: { path: { id: user.id } }, body: { password: String(f.get("password")) } })),
    onDone,
  );
  return (
    <DialogContent title={`Set password for ${user.username}`} description="12 to 128 characters. Tell them through another channel.">
      <form onSubmit={(e) => void submit(e)}>
        {error && <p className="formerror" role="alert">{error}</p>}
        <div className="field"><Label htmlFor="p-password">New password</Label><Input id="p-password" name="password" type="password" autoComplete="new-password" required /></div>
        <div className="actions end">
          <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
          <Button type="submit" disabled={busy}>Set password</Button>
        </div>
      </form>
    </DialogContent>
  );
}
