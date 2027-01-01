import { Dialog as Base } from "@base-ui/react/dialog";
import { Command } from "cmdk";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import type { Me } from "../api/client";
import type { components } from "../api/schema";
import { useHosts, useIncidents } from "../api/queries";
import { fmtElapsed } from "../lib/format";
import { progressView } from "../lib/progress";
import { enc, fmtMi, missing } from "../lib/hosts";
import { alertLine, titleOf } from "../lib/titles";
import { useNow } from "../lib/useNow";
import { Icon, type IconName } from "../ui/icon";
import { closeFinder, openFinder, useFinderOpen } from "./finder";
import { groupsFor } from "./nav";
import { setTheme } from "./theme";
import { useSignOut } from "./signOut";

type Row = components["schemas"]["IncidentRow"];
const OPEN_MAX = 5;
const FOUND_MAX = 8;
const HOSTS_MAX = 5;
const FROM = 3;
const DEBOUNCE_MS = 250;

/** Every word typed is somewhere in the label, in any case. */
const matches = (label: string, typed: string): boolean => {
  const l = label.toLowerCase();
  return typed.toLowerCase().split(/\s+/).filter(Boolean).every((w) => l.includes(w));
};

function useDebounced(v: string): string {
  const [d, setD] = useState(v);
  useEffect(() => {
    const id = setTimeout(() => setD(v), DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [v]);
  return d;
}

/** Ctrl K and Command K, on any device. Not over another dialog, and not out of a field whose own suggestions are open. */
export function useFinderKey(): void {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "k") return;
      if (document.querySelector('[role="dialog"]:not(.nj-finder), dialog[open]')) return;
      // Inside the finder itself the key is already answered (its own input says it has suggestions open).
      if (e.target instanceof Element && e.target.closest(".nj-finder")) { e.preventDefault(); return; }
      if (e.target instanceof Element && e.target.closest('[aria-expanded="true"]')) return;
      e.preventDefault();
      openFinder();
    };
    document.addEventListener("keydown", on);
    return () => document.removeEventListener("keydown", on);
  }, []);
}

type Entry = { id: string; label: string; icon: IconName; note?: string; run: () => void };

function Item({ e }: { e: Entry }) {
  return (
    // A row that is cut has its whole text as its title.
    <Command.Item value={e.id} onSelect={e.run} title={[e.label, e.note].filter(Boolean).join(", ")}>
      <Icon name={e.icon} /><span>{e.label}</span>{e.note && <small>{e.note}</small>}
    </Command.Item>
  );
}

function Body({ me, go }: { me: Me; go: (to: string) => void }) {
  const [typed, setTyped] = useState("");
  const term = useDebounced(typed.trim());
  const now = useNow();
  const signOut = useSignOut();
  const done = () => closeFinder();
  const open = useIncidents({ state: "open" }, { live: false });
  const found = useIncidents({ q: term }, { live: false, enabled: term.length >= FROM });
  // Asked for only once something is typed, and from the entry the Hosts page keeps.
  const hosts = useHosts(typed.trim() !== "");
  const readingHosts = typed.trim() !== "" && hosts.isPending;
  const searching = readingHosts || (typed.trim().length >= FROM && (found.isFetching || term !== typed.trim()));

  const incident = (r: Row): Entry => {
    const v = progressView(r.progress, now);
    return { id: `i${r.id}`, label: titleOf(r), icon: "incidents", note: [alertLine(r), v.words].filter(Boolean).join(", "), run: () => go(`/incidents/${r.id}`) };
  };
  // The ones that wait for a person come first; the page already ordered the rest.
  const mine = [...(open.data?.items ?? [])].sort((a, b) => Number(progressView(b.progress, now).kind === "needs") - Number(progressView(a.progress, now).kind === "needs"))
    .map(incident).filter((e) => matches(`${e.label} ${e.note}`, typed)).slice(0, OPEN_MAX);
  const listed = new Set(mine.map((e) => e.id));
  const byText = term.length >= FROM && found.data ? found.data.items.map(incident).filter((e) => !listed.has(e.id)).slice(0, FOUND_MAX) : [];

  // A host is found by what was typed; with nothing typed they would only crowd out the incidents.
  const hostEntries: Entry[] = typed.trim() ? (hosts.data ? [...hosts.data.clusters.flatMap((g) => g.cards), ...hosts.data.standalone] : []).map((c): Entry => ({
    id: `h${c.cluster}/${c.id}`, label: c.id, icon: "hosts", run: () => go(`/nodes/h/${enc(c.id)}`),
    note: [c.cluster ?? "standalone", c.host ? `${fmtMi(c.host.available_mi)} left${c.host.stale ? `, ${fmtElapsed(c.host.age_seconds * 1000)} ago` : ""}` : "no report", ...missing(c).filter((m) => m !== "no report").map((m) => (m.startsWith("Kubernetes") ? "Kubernetes not read" : "pods not read"))].join(", "),
  })).filter((e) => matches(`${e.label} ${e.note}`, typed)).slice(0, HOSTS_MAX) : [];
  const pages: Entry[] = [
    ...groupsFor(me.user.role).flatMap((g) => g.items).map((d) => ({ id: `p${d.to}`, label: d.label, icon: d.icon, run: () => go(d.to) })),
    { id: "p/account", label: "Account", icon: "account" as const, run: () => go("/account") },
  ].filter((e) => matches(e.label, typed));
  const theme = (label: string, icon: IconName, t: "dark" | "light" | "auto"): Entry => ({ id: `t${t}`, label, icon, run: () => { setTheme(t); done(); } });
  const todo = [
    theme("Dark theme", "dark", "dark"), theme("Light theme", "light", "light"), theme("Follow the device", "system", "auto"),
    { id: "out", label: "Sign out", icon: "sign-out" as const, run: () => { done(); void signOut(); } },
  ].filter((e) => matches(e.label, typed));

  // Nothing typed: what is open comes first. With text, what the reader named (a page, a command) is the
  // first answer and the incidents follow: "users" and Enter opens Users, whatever an incident's text says.
  const groups: [string, Entry[]][] = typed.trim()
    ? [["Pages", pages], ["Do", todo], ["Open incidents", mine], ["Incidents", byText], ["Hosts", hostEntries]]
    : [["Open incidents", mine], ["Pages", pages], ["Do", todo]];
  // The choice is the first of what is listed, and goes back to the first when the list changes. A reader who
  // moved it with the keys keeps it while it is still listed: what the server found arrives below the pages,
  // and must not take the choice away from the row they are on.
  const ids = groups.flatMap(([, es]) => es.map((e) => e.id));
  const first = ids[0] ?? "";
  const [chosen, setChosen] = useState(first);
  const [moved, setMoved] = useState(false);
  const [shown, setShown] = useState(ids.join());
  if (shown !== ids.join()) {
    setShown(ids.join());
    if (!(moved && ids.includes(chosen))) { setChosen(first); setMoved(false); }
  }
  const none = groups.every(([, es]) => es.length === 0) && !searching && !open.isFetching;
  return (
    <Command label="Find anything" shouldFilter={false} value={chosen} onValueChange={setChosen}
      onKeyDown={(e) => { if (["ArrowDown", "ArrowUp", "Home", "End", "PageDown", "PageUp"].includes(e.key)) setMoved(true); }}>
      <div className="nj-finder__input">
        <Icon name="search" />
        <Command.Input value={typed} onValueChange={(v) => { setTyped(v); setMoved(false); }} aria-label="Find anything" placeholder="An incident, a host, a page" />
      </div>
      <Command.List>
        {groups.map(([name, es]) => es.length > 0 && <Command.Group heading={name} key={name}>{es.map((e) => <Item key={e.id} e={e} />)}</Command.Group>)}
        {searching && <p className="nj-finder__note" role="status">Searching</p>}
        {found.isError && term.length >= FROM && <p className="nj-finder__note" role="alert">The incidents could not be searched.</p>}
        {hosts.isError && !hosts.data && typed.trim() && <p className="nj-finder__note" role="alert">The hosts could not be read.</p>}
        {open.isError && !found.isError && <p className="nj-finder__note" role="alert">The open incidents could not be read.</p>}
        {none && !found.isError && !open.isError && <p className="nj-finder__note" role="status">Nothing matches &ldquo;{typed.trim()}&rdquo;.</p>}
      </Command.List>
    </Command>
  );
}

/** Find anything: the open incidents, the incidents the server finds by what was typed, the pages and a few commands. */
export function Finder({ me }: { me: Me }) {
  const open = useFinderOpen();
  const navigate = useNavigate();
  const { key } = useLocation();
  const went = useRef(false);
  useFinderKey();
  // It closes on any navigation, whoever started it.
  useEffect(() => closeFinder(), [key]);
  const go = (to: string) => { went.current = true; void navigate(to); closeFinder(); };
  return (
    <Base.Root open={open} onOpenChange={(o) => { if (o) openFinder(); else closeFinder(); }}>
      <Base.Portal>
        <Base.Backdrop className="nj-scrim" />
        {/* Back to where it was only when it closed without going anywhere: after a move the new page has its own start. */}
        <Base.Popup className="nj-dialog nj-finder" aria-label="Find anything" finalFocus={() => { const stay = !went.current; went.current = false; return stay; }}>
          <Body me={me} go={go} />
        </Base.Popup>
      </Base.Portal>
    </Base.Root>
  );
}
