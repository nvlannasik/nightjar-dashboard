// Serves dist/ the way the nginx image does, for the screenshot run (scripts/shots.cjs):
//   - the response headers are read from nginx/snippets/security.conf, so the CSP under test is
//     the one that ships, not a copy of it;
//   - an unknown path answers index.html (the SPA's history routes);
//   - /api/v1 is answered from src/test/fixtures.ts, or proxied to API=<url> with the browser's
//     own Host (the agent refuses a sign-in whose Origin does not match Host).
// OVERVIEW=drawn|real|empty (default drawn) picks what the Overview shows; the variants one (1 open, 0 waiting),
// twelve (12 open, 3 waiting), spike (a day of 60 incidents), openfail and ovfail (that read answers 503) are
// for looking at the page's other nights.
// The incident page's variants, by number: 112 the drawn one (five fixes), 301 a real analysis, 302 a fix waiting (approve it: it
// goes on to applying), 303 a 63-character namespace and an 80-character alert, 304 no analysis, 305 applying, 306 checking,
// 307 waiting for a pull request, 308 did not hold, 309 held, 106 a merged alert, 314 an investigation that did not finish, 315 an analysis with talk before its report.
// A question asked from the incident 112's page or from the conversation 1797920640.104529 is played (see `played`): words in it (none, refuse, slow, vanish, warn, lose, busy, gone) pick the turn.
// Fixture mode: ROLE=admin|developer|read_only (default admin) is what /auth/me says, and every
// write answers 501. PORT defaults to 4173. Node 26 strips the types of the .ts import itself.
import { createServer, request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { readFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import * as fx from "../src/test/fixtures.ts";
import * as ov from "../src/test/overviews.ts";
import * as ic from "../src/test/incidents.ts";
import * as hx from "../src/test/hosts.ts";
import * as tp from "../src/test/topology.ts";
import * as cx from "../src/test/cluster.ts";
import * as mm from "../src/test/memory.ts";
import * as ag from "../src/test/agent.ts";
import * as gt from "../src/test/gates.ts";
import * as bn from "../src/test/bench.ts";
import * as pp from "../src/test/people.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const dist = join(root, "dist");
const port = Number(process.env.PORT || 4173);
const upstream = process.env.API ? new URL(process.env.API) : null;
const role = process.env.ROLE || "admin";
if (!["admin", "developer", "read_only"].includes(role)) throw new Error(`ROLE must be admin, developer or read_only, got ${role}`);

const headers = [...readFileSync(join(root, "nginx/snippets/security.conf"), "utf8")
  .matchAll(/^add_header\s+(\S+)\s+"([^"]*)"\s+always;/gm)].map((m) => [m[1], m[2]]);
if (!headers.some(([k]) => k === "Content-Security-Policy")) throw new Error("no CSP in nginx/snippets/security.conf");

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2",
  ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".json": "application/json", ".txt": "text/plain",
};

const me = { id: 1, username: "alice", display_name: "Alice Admin", email: null, role, disabled: false, created_at: "2026-12-01T00:00:00Z", last_login_at: "2026-12-21T01:00:00Z" };
const users = [me,
  { ...me, id: 2, username: "bob", display_name: "Bob Builder", role: "developer", last_login_at: "2026-12-19T09:30:00Z" },
  { ...me, id: 3, username: "carol", display_name: "", role: "read_only", disabled: true, last_login_at: null }];

// One 30-day overview: 7d is its tail, and 24h is 25 hourly buckets (the one in progress and the
// 24 before it, as the API returns them) with the same counts cycled, so each range link shows
// something different.
const night = process.env.OVERVIEW || "drawn";
const STATES = ["drawn", "real", "empty", "one", "twelve", "spike", "openfail", "ovfail", "left"];
if (!STATES.includes(night)) throw new Error(`OVERVIEW must be one of ${STATES.join(", ")}, got ${night}`);
const needsMany = [ov.needsRow, { ...ov.needsRow, id: 211, progress: { stage: "needs_you", until: new Date(Date.parse(fx.NOW) + 7 * 60_000).toISOString() } },
  { ...ov.needsRow, id: 212, progress: { stage: "needs_you", until: new Date(Date.parse(fx.NOW) + 20 * 60_000).toISOString() } }];
const quiet = ov.drawnOpen.items.filter((r) => r.progress.stage !== "needs_you");
const twelve = { ...ov.drawnOpen, items: [...Array.from({ length: 9 }, (_, i) => ({ ...quiet[i % 2], id: 220 + i })), needsMany[2]], total: 12, has_more: true };
const openPage = () => ({ one: { ...ov.drawnOpen, items: [quiet[0]], total: 1, has_more: false }, twelve, real: ov.realOpen, empty: ov.emptyPage }[night] ?? ov.drawnOpen);
const resolvedPage = () => ({ real: ov.realResolved, empty: ov.emptyPage }[night] ?? ov.drawnResolved);
const overviewFor = (range) => {
  const base = { real: ov.overviewReal, empty: ov.overviewEmpty }[night] ?? fx.overviewCaused;
  const o = overview(range, base);
  if (night === "spike") o.series[o.series.length - 12] = { ...o.series[o.series.length - 12], count: 60, critical: 35, warning: 15, lower: 10 };
  return o;
};

const overview = (range, base) => {
  if (range === "24h") {
    const hour = Date.parse(fx.NOW) - (Date.parse(fx.NOW) % 3_600_000);
    const counts = base.series.map((p) => p.count);
    const series = Array.from({ length: 25 }, (_, i) => fx.bucket(new Date(hour - (24 - i) * 3_600_000).toISOString().replace(".000Z", "Z"), counts[i % counts.length]));
    return { ...base, range, bucket: "hour", series };
  }
  const n = { "7d": 7, "30d": 31 }[range] ?? 31;
  return { ...base, range, bucket: "day", series: base.series.slice(-n) };
};

function incidents(q) {
  const st = q.get("state");
  if (st === "open") return openPage();
  if (st === "resolved") return resolvedPage();
  if (st === "needs_you") return night === "twelve" ? { ...twelve, items: needsMany, total: 3, has_more: false } : ov.drawnNeeds;
  // The list's own states: a fresh database, a quiet month that really happened, and the drawn one.
  if (night === "empty" && !q.get("q")) return ov.emptyPage;
  let rows = night === "real" ? ov.realResolved.items : fx.incidents.items;
  const text = q.get("q")?.toLowerCase();
  if (text) rows = rows.filter((r) => `${r.alertname} ${r.namespace} ${r.root_cause}`.toLowerCase().includes(text));
  const eq = (k, v) => v && (rows = rows.filter((r) => (r[k] ?? "unknown") === v));
  eq("alertname", q.get("alertname")); eq("namespace", q.get("namespace")); eq("severity", q.get("severity")); eq("cluster", q.get("cluster"));
  const state = q.get("state");
  if (state) rows = rows.filter((r) => (r.resolved_at === null) === (state === "open"));
  const filtered = rows.length !== (night === "real" ? ov.realResolved.items : fx.incidents.items).length;
  const page = Number(q.get("page") || 1);
  // Later pages of the drawn list are its rows again with other numbers; 54 incidents are six pages.
  if (page > 1) return { ...fx.incidents, items: rows.map((r) => ({ ...r, id: r.id - 10 * (page - 1) })), has_more: page < 6 };
  if (night === "real") return { ...fx.incidents, items: rows, total: ov.realResolved.total, has_more: ov.realResolved.has_more, clusters: ["dev"] };
  return filtered ? { ...fx.incidents, items: rows, total: rows.length, has_more: false } : fx.incidents;
}

// The hosts, by the Overview's state: the drawn fleet, the real one (a k3s server and two agents, nothing else), none, and the one with 120-character names.
const fleetNow = () => ({ real: hx.fleetReal, empty: hx.fleetEmpty, twelve: hx.fleetLong }[night] ?? hx.fleet);

// The wiring, by the same state: the drawn router, one provider with 70 tools, a tool list that could not be read, long names.
const wiringNow = () => ({ real: tp.topologyReal, empty: tp.topologyNoTools, twelve: tp.topologyLong }[night] ?? tp.topology);

// The clusters, by the same state: the drawn two (stg does not answer), one with 24 namespaces and a model that never comes, none in it, long names.
const clustersNow = () => ({ real: cx.oneCluster, empty: cx.oneCluster, twelve: cx.oneCluster }[night] ?? cx.clusters);
const inventoryNow = () => ({ real: cx.inventoryBig, empty: cx.inventoryEmpty, twelve: cx.inventoryLong }[night] ?? cx.inventory);
const modelNow = () => ({ real: cx.noModelYet, empty: cx.noModelYet }[night] ?? cx.modelAnswer);

// The agent's memory, by the same state: the drawn one, none (a fresh agent, an agent that keeps conversations in its own memory), and the awkward one.
function memory(path, q) {
  const long = night === "twelve";
  if (path === "/memory/alerts") {
    const page = night === "empty" ? { items: [], total: 0, has_more: false } : long ? mm.memoryKeysLong : mm.memoryKeys;
    const p = { ...page, items: [...page.items] };
    const keep = (k, v) => v && (p.items = p.items.filter((r) => r[k] === v));
    keep("alertname", q.get("alertname")); keep("namespace", q.get("namespace"));
    return [200, p.items.length !== page.items.length ? { ...p, total: p.items.length, has_more: false } : p];
  }
  // "left": the key's answers from a person that confirm nothing (an outcome of unresolved, no cause written) beside the ones that do
  const answers = night === "left" ? [{ ...mm.memoryKey.learned[0], incident_id: 390, outcome: "unresolved" }, { ...mm.memoryKey.learned[0], incident_id: 380, confirmed_root_cause: null }] : [];
  if (path === "/memory/alerts/key") return [200, q.get("name") === "Watchdog" ? mm.memoryKeyEmpty : long ? mm.memoryKeyLong : { ...mm.memoryKey, learned: [...mm.memoryKey.learned, ...answers], alertname: q.get("name"), namespace: q.get("ns") }];
  if (path === "/memory/threads") return [200, night === "empty" ? mm.threadsEmpty : long ? mm.threadsLong : mm.threads];
  const ts = path.split("/")[3];
  if (ts === mm.threadGone.thread_ts) return [200, mm.threadGone];
  // The incident 112's own thread is this conversation too.
  if (ts === mm.thread.thread_ts || ts === fx.incident.slack?.thread_ts) return [200, played({ ...(long ? mm.threadLong : mm.thread), thread_ts: ts })];
  return [404, NOT_FOUND];
}

// A question asked from a page is played, and the thread's `question` says how it is doing: read 1 is `posting`, reads 2 and 3 `open`
// (the answer stands on read 3, with a warning when the question says "warn"), from read 4 it is over. The words in the question pick the turn:
// "none" ends `failed`, "refuse" is `not_posted`, "slow" never ends, "vanish" is forgotten when it would end, "busy" and "gone" are refused,
// "lose" answers 503 after taking it. Finished turns stay in the thread; the conversation keeps 50 messages.
let turn = null;
let earlier = []; // what the turns that are over added to the thread, which stays there
const said = (role, text) => ({ role, texts: [text], calls: [], results: [], other: [] });
const answerOf = (k) => `*Yes.* You asked: ${k.text}\nThe limit is the cause, and the rollback is still the fix.`;
const added = (k) => [said("user", mm.personTurn(1797921400, k.text, { followUp: true, anchor: true })), ...(k.kind === "none" ? [] : [said("agent", answerOf(k))])];
const over = (k) => k.kind !== "slow" && k.reads > 3;
const asked = (k, status, o = {}) => ({ id: k.id, by: me.username, text: k.text, asked_at: k.at, status, answer: null, warning: null, ended_at: null, ...o });
function questionOf(k) {
  if (!k) return null;
  if (k.kind === "refuse") return asked(k, k.reads < 2 ? "posting" : "not_posted", k.reads < 2 ? {} : { ended_at: new Date().toISOString() });
  if (k.reads < 2) return asked(k, "posting");
  if (k.kind === "vanish" && k.reads > 3) return null;
  if (!over(k)) return asked(k, "open", k.kind === "slow" || k.kind === "none" || k.reads < 3 ? {} : { answer: answerOf(k), warning: /warn/.test(k.text) ? "Not backed by evidence: names no tool returned. Verify before acting." : null });
  const end = { ended_at: new Date().toISOString() };
  return k.kind === "none" ? asked(k, "failed", end) : asked(k, "answered", { ...end, answer: answerOf(k), warning: /warn/.test(k.text) ? "Not backed by evidence: names no tool returned. Verify before acting." : null });
}
function played(t) {
  const fifty = Array.from({ length: 50 }, (_, i) => t.messages[i % t.messages.length]);
  const base = { ...t, messages: [...fifty.slice(0, 50 - earlier.length), ...earlier] };
  if (!turn) return { ...base, question: null };
  turn.reads += 1;
  const done = over(turn) && turn.kind !== "vanish" && turn.kind !== "refuse";
  return { ...base, messages: done ? [...base.messages, ...added(turn)] : base.messages, question: questionOf(turn) };
}
function ask(path, body) {
  if (role === "read_only") return [403, { error: { code: "forbidden", message: "forbidden" } }];
  let text = "", id = "";
  try { const b = JSON.parse(body); text = String(b.text ?? "").trim(); id = String(b.id ?? ""); } catch { /* not JSON */ }
  if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) return [422, { error: { code: "invalid_id", message: "invalid id" } }];
  if (!text || [...text].length > 4000) return [422, { error: { code: "invalid_text", message: "invalid" } }];
  if (turn && turn.id === id && turn.text === text && turn.kind !== "refuse") return [202, { status: "queued" }];
  if (turn && !over(turn) && turn.kind !== "vanish" && turn.kind !== "refuse") return [409, { error: { code: "busy", message: "busy" } }];
  if (/busy/.test(text)) return [409, { error: { code: "busy", message: "busy" } }];
  if (/gone/.test(text)) return [404, { error: { code: "not_found", message: "not found" } }];
  if (turn && over(turn) && turn.kind !== "vanish" && turn.kind !== "refuse") earlier = [...earlier, ...added(turn)];
  const kind = ["none", "refuse", "slow", "vanish"].find((w) => text.includes(w)) ?? "answer";
  turn = { id, text, at: new Date().toISOString(), reads: 0, kind };
  return /lose/.test(text) ? [503, { error: { code: "unavailable", message: "unavailable" } }] : [202, { status: "queued" }];
}

// What the agent starts with, by the same state: the drawn three backends, one backend and 21 playbooks, a tool list that could not be read, six long names over the window.
const contextNow = () => ({ real: ag.agentContextReal, empty: ag.agentContextUnread, twelve: ag.agentContextLong }[night] ?? ag.agentContext);
function agentApi(path) {
  if (path === "/agent/context") return [200, contextNow()];
  if (path === "/agent/prompt") return [200, ag.agentPrompt];
  const name = decodeURIComponent(path.split("/")[3] ?? "");
  const skill = night === "twelve" && name === ag.skillLong.name ? ag.skillLong : name === "rca-format" ? ag.skillBig : ag.skills[name];
  return skill ? [200, skill] : [404, NOT_FOUND];
}

// The checks around the model, by the same state: the drawn week, a quiet one, none, and 120-character names.
// A check's page: the step limit has days of its own, log-gap a nudge and its fates, deadline none; another name of the closed list has the step limit's days.
function harnessApi(path) {
  if (path === "/harness") return [200, { drawn: gt.harness, real: gt.harnessQuiet, empty: gt.harnessNone, twelve: gt.harnessOdd }[night] ?? gt.harness];
  const name = decodeURIComponent(path.split("/")[3] ?? "");
  if (!gt.GATE_NAMES.includes(name)) return [404, NOT_FOUND];
  const g = { "iteration-ceiling": gt.harnessGate, "log-gap": gt.harnessGateNudge }[name] ?? { ...gt.harnessGateNone, name };
  return [200, night === "empty" ? { ...gt.harnessGateNone, name } : g];
}

// The benchmark, by the same state: the drawn history, one whole run of an old date with a case nobody named, none, and 120-character names.
const benchNow = () => ({ real: bn.benchOdd, empty: bn.benchNone, twelve: bn.benchLong }[night] ?? bn.bench);

const UNAVAILABLE = { error: { code: "unavailable", message: "store down" } };
const NOT_FOUND = { error: { code: "not_found", message: "not found" } };

// [status, body]
const MIN = 60_000;
// Times are from the real clock, so that a window is open and a check is due when the page is looked at.
const iso = (ms) => new Date(Date.now() + ms).toISOString().replace(/\.\d+Z$/, "Z");
const waitingNow = () => ({ ...ic.waiting, created_at: iso(-40 * MIN), fired_at: iso(-65 * MIN), resolved_at: null, progress: { stage: "needs_you", until: iso(11 * MIN) }, remediations: [{ ...ic.waiting.remediations[0], created_at: iso(-4 * MIN) }] });
const fix = (o) => ({ ...ic.waiting.remediations[0], status: "succeeded", approved_by: { id: "dashboard:alice", name: null }, executed_at: iso(-9 * 60_000), created_at: iso(-10 * 60_000), ...o });
const chk = (o) => ({ status: "pending", verdict: null, detail: null, checked_at: null, due_at: iso(3 * 60_000), ...o });
const at = (stage, until, r, o = {}) => ({ ...waitingNow(), progress: { stage, until }, remediations: [r], ...o });
let decided = null;
let repeated = false;
// The incident as D/pages/Incident.html draws it: fired 65 minutes ago, the cause at 40, fix 1 did not hold, fix 2 waits since 4 minutes.
const drawn = () => ({
  ...fx.incident, id: 112, fired_at: iso(-65 * MIN), created_at: iso(-40 * MIN), resolved_at: null, progress: { stage: "needs_you", until: iso(11 * MIN) },
  remediations: [
    { ...fx.incident.remediations[0], id: 31, created_at: iso(-34 * MIN), executed_at: iso(-33 * MIN), check: { status: "done", verdict: "unchanged", detail: "1 of 2 pods was ready ten minutes later", checked_at: iso(-23 * MIN), due_at: null } },
    { ...ic.waiting.remediations[0], id: 501, created_at: iso(-4 * MIN) },
  ],
  feedback: [{ ...fx.incident.feedback[0], created_at: iso(-5 * MIN) }],
});
const variants = {
  112: () => drawn(),
  310: { ...fx.incident, id: 310 },
  // the incidents the memory pages' threads were opened for
  431: { ...fx.incident, id: 431 },
  401: { ...fx.incident, id: 401, resolved_at: iso(-3 * 24 * 60 * MIN) },
  311: { ...ic.merged, id: 311, parent_id: 301 },
  312: { ...ic.real, id: 312, rca: ic.realRca.replace(/\*📍 Root Cause\*[\s\S]*?\n\n/, "*📍 Root Cause*\nThe checkout slowed down after revision 14 of orders-api.\n1. *Symptom:* `checkout-gateway` returns `504` for `12%` of its requests — _prometheus_query_range_ `rate(x[5m])`\n2. *Because (hypothesis):* the order cache never evicts\n3. *Unconfirmed:* the second pod is next\n⛔ *Not visible from here:* which request pattern fills the cache\n\n") },
  313: at("held", null, fix({ params: { gitops: true, workload: "deployment/shop/orders-api", helmRelease: { name: "orders-api", namespace: "shop" }, changes: [{ field: "limits.memory", from: "256Mi", to: "384Mi" }] }, result: "PR opened: https://git.example/shop/deploy/pull/18", check: chk({ status: "expired", detail: "closed without merging", checked_at: iso(-MIN) }) }), { id: 313, resolved_at: iso(-30 * MIN) }),
  301: ic.real,
  302: () => (decided === "approve" ? at("applying", null, fix({ status: "executing", executed_at: null })) : decided === "reject" ? at("no_fix", null, fix({ status: "rejected", executed_at: null })) : waitingNow()),
  303: { ...ic.real, id: 303, alertname: "KubernetesPersistentvolumeclaimPendingWithAnExtremelyLongAlertNameForTheNightWatch1234", namespace: "a-namespace-of-exactly-sixty-three-characters-0123456789-abcdefghij" },
  304: { ...ic.real, id: 304, rca: "", confidence: null },
  305: at("applying", null, fix({ status: "executing", executed_at: null }), { id: 305 }),
  306: at("checking", iso(3 * 60_000), fix({ check: chk({}) }), { id: 306 }),
  307: at("checking", null, fix({ result: "PR opened: https://git.example/shop/deploy/pull/18", check: chk({ status: "awaiting", due_at: null }) }), { id: 307 }),
  308: at("not_held", null, fix({ check: chk({ status: "done", verdict: "unchanged", detail: "1 of 2 pods ready ten minutes later", checked_at: iso(-MIN) }) }), { id: 308 }),
  314: { ...ic.real, id: 314, confidence: "unknown", rca: "⚠️ Investigation ran out of steps before the model wrote a conclusion. Nothing was lost — re-run it, or ask about one specific symptom to narrow the search." },
  315: { ...ic.real, id: 315, rca: `The guard is right: a control-plane node is never drained, and I removed that wording. Complete RCA:\n\n*[RCA]*\n\n---\n\n🟠 *Severity:* \`High\` (impact while active)\n\n${ic.realRca}` },
  309: at("held", null, fix({ check: chk({ status: "done", verdict: "recovered", detail: "2 of 2 pods ready, no restart", checked_at: iso(-MIN) }) }), { id: 309 }),
};
const variant = (id) => (typeof variants[id] === "function" ? variants[id]() : variants[id]);

function fixtureApi(method, url, body = "") {
  const path = url.pathname.replace(/^\/api\/v1/, "");
  // The first decision is taken; a second one (reload the page and press again) is refused, as the agent does.
  if (method === "POST" && path === "/remediations/501/decision") return repeated ? [409, { error: { code: "already_decided", message: "decided already" } }] : [202, { status: "executing" }];
  if (method === "POST" && /^\/threads\/[^/]+\/messages$/.test(path)) return ask(path, body);
  if (method !== "GET") return [501, { error: { code: "not_implemented", message: "fixture mode answers no writes" } }];
  const id = Number(path.match(/^\/incidents\/(\d+)/)?.[1]);
  switch (true) {
    case path === "/auth/me": return [200, { user: me, csrf_token: "t" }];
    case path === "/users": return [200, { items: users }];
    case path === "/people": return role !== "admin" ? [403, { error: { code: "forbidden", message: "forbidden" } }] : [200, { real: pp.peopleReal, empty: pp.peopleOpen, left: pp.peopleLeft, twelve: pp.peopleMany }[night] ?? pp.people];
    case path === "/overview": return night === "ovfail" ? [503, UNAVAILABLE] : [200, overviewFor(url.searchParams.get("range") || "30d")];
    case path === "/incidents": return night === "openfail" && url.searchParams.get("state") === "open" ? [503, UNAVAILABLE] : [200, incidents(url.searchParams)];
    case path === "/incidents/open-count": return [200, { count: { real: 0, empty: 0, one: 1, twelve: 12 }[night] ?? 3, capped: false }];
    case /^\/incidents\/\d+$/.test(path) && variant(id) !== undefined: return [200, variant(id)];
    case /^\/incidents\/\d+$/.test(path): return id === ov.proposed.id || id === 211 || id === 212 ? [200, { ...ov.proposed, id, progress: needsMany.find((r) => r.id === id)?.progress ?? ov.proposed.progress }] : id === fx.incident.id ? [200, fx.incident] : id === fx.incidentEmpty.id ? [200, fx.incidentEmpty] : fx.incidents.items.some((r) => r.id === id) ? [200, { ...fx.incident, ...fx.incidents.items.find((r) => r.id === id), remediations: [], slack: null }] : [404, NOT_FOUND];
    case /^\/incidents\/\d+\/harness$/.test(path): return role === "read_only" ? [403, { error: { code: "forbidden", message: "forbidden" } }] : id === fx.incident.id ? [200, fx.harness] : id === fx.incidentEmpty.id ? [200, { items: [] }] : [404, NOT_FOUND];
    case /^\/incidents\/\d+\/postmortem$/.test(path): return id === fx.postmortem.incident_id ? [200, fx.postmortem] : [404, NOT_FOUND];
    case path === "/postmortems": return [200, fx.postmortems];
    case path === "/digests": return [200, fx.digests];
    case path === "/topology": return [200, wiringNow()];
    case path === "/hosts": return [200, fleetNow()];
    case /^\/clusters\/[^/]+\/hosts$/.test(path): return hx.clusterOf(decodeURIComponent(path.split("/")[2]), fleetNow()) ? [200, hx.clusterOf(decodeURIComponent(path.split("/")[2]), fleetNow())] : [404, NOT_FOUND];
    case /^\/hosts\/[^/]+$/.test(path): return hx.hostOf(decodeURIComponent(path.split("/")[2]), fleetNow()) ? [200, hx.hostOf(decodeURIComponent(path.split("/")[2]), fleetNow())] : [404, NOT_FOUND];
    case path.startsWith("/memory/"): return memory(path, url.searchParams);
    case path === "/bench/history": return role === "read_only" ? [403, { error: { code: "forbidden", message: "forbidden" } }] : [200, benchNow()];
    case path === "/harness" || path.startsWith("/harness/"): return role === "read_only" ? [403, { error: { code: "forbidden", message: "forbidden" } }] : harnessApi(path);
    case path.startsWith("/agent/"): return role === "read_only" ? [403, { error: { code: "forbidden", message: "forbidden" } }] : agentApi(path);
    case path === "/clusters": return [200, clustersNow()];
    case /^\/clusters\/[^/]+\/(inventory|model)$/.test(path): {
      const [, , name, what] = path.split("/");
      if (!clustersNow().items.some((c) => c.name === decodeURIComponent(name))) return [404, NOT_FOUND];
      if (decodeURIComponent(name) === "stg") return [503, { error: { code: "cluster_unreachable", message: "stg did not answer within 10s" } }];
      return [200, what === "inventory" ? inventoryNow() : modelNow()];
    }
    default: return [404, NOT_FOUND];
  }
}

// The decision of the fixture incident 302 is remembered, so that the page can be looked at going on from asking to under way.
function readBody(req, done) { let b = ""; req.on("data", (c) => { b += c; }); req.on("end", () => done(b)); }

function proxy(req, res) {
  const up = httpsOrHttp(upstream)({
    protocol: upstream.protocol, hostname: upstream.hostname, port: upstream.port, method: req.method,
    path: req.url, headers: req.headers, // the browser's Host is kept on purpose
  }, (r) => { res.writeHead(r.statusCode ?? 502, r.headers); r.pipe(res); });
  up.on("error", () => { res.writeHead(502); res.end(); });
  req.pipe(up);
}
const httpsOrHttp = (u) => (u.protocol === "https:" ? httpsRequest : httpRequest);

function file(req, res) {
  const url = new URL(req.url, "http://x");
  let path;
  try { path = join(dist, normalize(decodeURIComponent(url.pathname))); } catch { res.writeHead(400); return res.end("bad path"); } // a malformed %-escape
  if (!path.startsWith(dist + sep) || !existsSync(path) || !statSync(path).isFile()) path = join(dist, "index.html");
  res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream", ...Object.fromEntries(headers) });
  res.end(readFileSync(path));
}

createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname.startsWith("/api/v1/")) {
    if (upstream) return proxy(req, res);
    let sent = "";
    const answer = () => {
      const [status, out] = fixtureApi(req.method, url, sent);
      res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
      res.end(JSON.stringify(out));
    };
    if (req.method !== "POST") return answer();
    return readBody(req, (b) => { sent = b; repeated = decided !== null; try { decided ??= JSON.parse(b).decision; } catch { /* not JSON */ } answer(); });
  }
  file(req, res);
}).listen(port, () => console.log(`dist on http://localhost:${port}  ${upstream ? `api -> ${upstream.origin}` : `fixtures as ${role}`}`));
