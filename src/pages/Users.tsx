import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router";
import { api, call } from "../api/client";
import type { User } from "../api/client";
import { describe } from "../api/messages";
import { ROLE_MAY, ROLE_WORD } from "../auth/roles";
import { useMe } from "../auth/useMe";
import { count } from "../lib/words";
import { useNow } from "../lib/useNow";
import { Button } from "../ui/button";
import { Menu, type MenuItem } from "../ui/menu";
import { Live, Page, PageHead } from "../ui/page";
import { Read } from "../ui/read";
import { Scene } from "../ui/scene";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHead } from "../ui/table";
import { When } from "../ui/time";
import { AddDialog, AskDialog, nameOf, PasswordDialog, ROLES, roleName, RoleDialog } from "./users/Dialogs";

const KEY = ["users"] as const;
const LEDE = ROLES.map((r) => `${/^[aeiou]/.test(ROLE_WORD[r]) ? "An" : "A"} ${ROLE_WORD[r]} ${ROLE_MAY[r].lede}`).join(" ");
const headline = (n: number) => (n === 0 ? "Nobody can sign in" : `${count(n)} ${n === 1 ? "person" : "people"} can sign in`);

type Dlg = { kind: "add" } | { kind: "role" | "password" | "disable" | "signout"; u: User } | null;

/** The row's own button, by its name: the dialog that came from its menu gives the focus back to it, the menu item being gone. */
const actionsOf = (u: User) => [...document.querySelectorAll<HTMLElement>("button")].find((b) => b.getAttribute("aria-label") === `Actions for ${u.username}`);

export function Users() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const now = useNow();
  const me = useMe().data?.user.id;
  const q = useQuery({ queryKey: KEY, queryFn: () => call(api.GET("/users")).then((r) => r.items) });
  const [dlg, setDlg] = useState<Dlg>(null);
  const [said, setSaid] = useState("");
  const [problem, setProblem] = useState("");
  const enable = useMutation({
    retry: false,
    mutationFn: (u: User) => call(api.PATCH("/users/{id}", { params: { path: { id: u.id } }, body: { disabled: false } })),
    onSuccess: (_d, u) => { setProblem(""); setSaid(`${u.username} can sign in again.`); void qc.invalidateQueries({ queryKey: KEY }); },
    onError: (e) => { setSaid(""); setProblem(describe(e)); },
  });

  const close = () => {
    const back = dlg && "u" in dlg ? dlg.u : null;
    setDlg(null);
    // After the dialog has gone from the page: a menu's item that opened it is gone too, and the focus would fall to the body.
    if (back) setTimeout(() => actionsOf(back)?.focus(), 0);
  };
  // A new question starts clean: the last answer goes, so that the same words said twice are heard twice.
  const ask = (d: NonNullable<Dlg>) => { setSaid(""); setProblem(""); setDlg(d); };
  const done = (text: string) => { setProblem(""); setSaid(text); close(); void qc.invalidateQueries({ queryKey: KEY }); };

  const items = (u: User): MenuItem[] => u.id === me
    ? [{ label: "Change your password", icon: "key", onSelect: () => void navigate("/account") }, { label: "Sign out everywhere", icon: "sign-out", onSelect: () => ask({ kind: "signout", u }) }]
    : [
      { label: "Change the role", icon: "users", onSelect: () => ask({ kind: "role", u }) },
      { label: "New password", icon: "key", onSelect: () => ask({ kind: "password", u }) },
      { label: "Sign out everywhere", icon: "sign-out", onSelect: () => ask({ kind: "signout", u }) },
      "line",
      u.disabled
        ? { label: "Enable the account", icon: "lock", onSelect: () => { if (!enable.isPending) enable.mutate(u); } }
        : { label: "Disable the account", icon: "lock", onSelect: () => ask({ kind: "disable", u }) },
    ];

  return (
    <>
      <PageHead crumbs={["Users"]} live={q.data && <Live at={q.dataUpdatedAt} failed={q.isError} />} />
      <Read query={q} what="The users">
        {(users) => (
          <>
            <Scene title={headline(users.filter((u) => !u.disabled).length)} lede={LEDE}
              actions={<Button kind="primary" icon="plus" onClick={() => ask({ kind: "add" })}>Add a user</Button>} />
            <Page>
              {said && <p className="nj-panel nj-panel--sticky" aria-hidden="true">{said}</p>}
              {problem && <p className="nj-stale" role="alert">{problem}</p>}
              <div className="nj-ruled">
                <Table label="Users" fixed widths={["27%", "28%", "16%", "17%", "56px"]}>
                  <TableHeader>
                    <TableRow>
                      <TableHead>User</TableHead><TableHead>Email</TableHead><TableHead>Role</TableHead><TableHead>Last signed in</TableHead>
                      <TableHead act><span className="nj-sr">Actions</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {users.map((u) => (
                      <TableRow key={u.id} data-off={u.disabled ? "" : undefined}>
                        <TableRowHead>
                          <span className="nj-person">
                            <span className="nj-face" aria-hidden="true">{[...u.username][0]?.toUpperCase()}</span>
                            <span>
                              <span translate="no">{u.username}</span>
                              <small>{[u.display_name && u.display_name !== u.username ? u.display_name : null, u.id === me ? "you" : u.disabled ? "disabled" : "active"].filter(Boolean).join(" · ")}</small>
                            </span>
                          </span>
                        </TableRowHead>
                        <TableCell label="Email">{u.email ? <span translate="no">{u.email}</span> : <span className="nj-muted">none</span>}</TableCell>
                        <TableCell label="Role">{roleName(u.role)}</TableCell>
                        <TableCell label="Last signed in">{u.last_login_at ? <When at={u.last_login_at} now={now} /> : "Never"}</TableCell>
                        <TableCell label="Actions" act><Menu label={`Actions for ${u.username}`} items={items(u)} /></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </Page>
          </>
        )}
      </Read>
      <p className="nj-sr" role="status">{said}</p>
      {dlg?.kind === "add" && <AddDialog onClose={close} onDone={done} />}
      {dlg?.kind === "role" && <RoleDialog u={dlg.u} onClose={close} onDone={done} />}
      {dlg?.kind === "password" && <PasswordDialog u={dlg.u} onClose={close} onDone={done} />}
      {dlg?.kind === "disable" && (
        <AskDialog title={`Sign ${nameOf(dlg.u)} out and disable the account?`} lede={`${nameOf(dlg.u)} cannot sign in until an admin enables the account again.`}
          keep="Keep the account" go={`Disable ${nameOf(dlg.u)}`} said={`${dlg.u.username} is disabled.`} onClose={close} onDone={done}
          run={() => call(api.PATCH("/users/{id}", { params: { path: { id: dlg.u.id } }, body: { disabled: true } }))} />
      )}
      {dlg?.kind === "signout" && (
        <AskDialog title={`Sign ${nameOf(dlg.u)} out everywhere?`}
          lede={dlg.u.id === me ? "Every session of yours ends, this one too. You sign in again with your password." : `Every session of ${nameOf(dlg.u)} ends now. They sign in again with their password.`}
          keep="Cancel" go={dlg.u.id === me ? "Sign me out" : `Sign ${nameOf(dlg.u)} out`} said={`${dlg.u.username} was signed out everywhere.`} onClose={close} onDone={done}
          run={() => call(api.DELETE("/users/{id}/sessions", { params: { path: { id: dlg.u.id } } }))} />
      )}
    </>
  );
}
