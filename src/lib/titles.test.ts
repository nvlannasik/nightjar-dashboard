import { expect, it } from "vitest";
import { causeOf, describeFix, firstSentence, firstSentences, titleOf } from "./titles";

const t = (alertname: string, namespace: string | null = null) => titleOf({ alertname, namespace });

it("words an alert name, with acronyms whole", () => {
  expect(t("KubernetesApiServerDown")).toBe("Kubernetes api server down");
  expect(t("HighErrorRate", "shop")).toBe("High error rate in shop");
  expect(t("KubernetesPodCrashLooping", "shop")).toBe("Kubernetes pod crash looping in shop");
  expect(t("PVCAlmostFull")).toBe("PVC almost full");
  expect(t("APIServerDown")).toBe("API server down");
  expect(t("HighCPUUsage")).toBe("High CPU usage");
  expect(t("etcdHighCommitDurations")).toBe("Etcd high commit durations");
  expect(t("node_memory_high")).toBe("Node memory high");
  expect(t("node-memory-high")).toBe("Node memory high");
});

it("keeps a name that has spaces, and copes with the odd ones", () => {
  expect(t("pods are down")).toBe("Pods are down");
  expect(t("", "shop")).toBe("Unnamed alert in shop");
  expect(t("   ")).toBe("Unnamed alert");
  expect(t("HighErrorRate", "")).toBe("High error rate");
  expect(t("!!!")).toBe("!!!");
  const long = "A".repeat(80);
  expect(t(long)).toBe(long);
});

const fs = firstSentence;
it("takes the first sentence, markup off", () => {
  expect(fs("*Symptom:* `shop/orders-api` is _restarting_. Then more.")).toBe("Symptom: shop/orders-api is restarting.");
  expect(fs("See <https://example.com/x|the runbook> now. Next.")).toBe("See the runbook now.");
  expect(fs("Open <https://example.com/x> now.")).toBe("Open https://example.com/x now.");
  expect(fs("  one   two\n\nthree. four")).toBe("one two three.");
});

it("does not end a sentence inside a version, an address, a file name, e.g. or i.e.", () => {
  expect(fs("Version 1.9.0 of orders-api keeps orders. Next.")).toBe("Version 1.9.0 of orders-api keeps orders.");
  expect(fs("It calls 10.0.0.12:8080 and main.go often. Next.")).toBe("It calls 10.0.0.12:8080 and main.go often.");
  expect(fs("Some limits, e.g. memory, are low. Next.")).toBe("Some limits, e.g. memory, are low.");
  expect(fs("A node, i.e. node-b, is full! Next.")).toBe("A node, i.e. node-b, is full!");
});

it("drops leading headings, list marks and emoji shortcodes", () => {
  expect(fs("# Summary\nThe pod crashed. More.")).toBe("The pod crashed.");
  expect(fs("*TL;DR*\nThe pod crashed. More.")).toBe("The pod crashed.");
  expect(fs("- the pod crashed. More.")).toBe("the pod crashed.");
  expect(fs("1. the pod crashed. More.")).toBe("the pod crashed.");
  expect(fs(":white_check_mark: The pod crashed.")).toBe("The pod crashed.");
  expect(fs("# Only a heading")).toBe("Only a heading");
});

it("cuts at a word with an ellipsis, never beyond max", () => {
  const out = fs("word ".repeat(100), 160);
  expect(out.length).toBeLessThanOrEqual(160);
  expect(out.endsWith("word…")).toBe(true);
  const one = fs("x".repeat(300), 50);
  expect(one).toBe("x".repeat(49) + "…");
  expect(fs("a sentence that is quite long indeed. Next.", 20)).toBe("a sentence that is…");
  expect(fs("")).toBe("");
});

const fix = (action: string, params: Record<string, unknown>) => describeFix({ action, params });
it("describes a fix in a sentence with its target", () => {
  expect(fix("k8s_rollout_restart", { kind: "deployment", namespace: "shop", name: "orders-api" })).toEqual({
    what: "Restart orders-api", target: "deployment shop/orders-api", why: null });
  expect(fix("k8s_scale", { name: "orders-api", replicas: 3 }).what).toBe("Scale orders-api to 3 replicas");
  expect(fix("k8s_scale", { name: "orders-api", replicas: 1 }).what).toBe("Scale orders-api to 1 replica");
  expect(fix("k8s_scale", { name: "orders-api", replicas: 0 }).what).toBe("Scale orders-api down to 0 replicas");
  expect(fix("k8s_set_image", { name: "orders-api", image: "registry.example/orders-api:1.8.2" }).what)
    .toBe("Change the image of orders-api to registry.example/orders-api:1.8.2");
  expect(fix("k8s_set_resources", { name: "orders-api", memory_limit: "384Mi" }).what).toBe("Set the memory limit of orders-api to 384Mi");
  expect(fix("k8s_set_resources", { name: "orders-api", cpu_request: "250m", memory_limit: "384Mi" }).what)
    .toBe("Set the memory limit to 384Mi and the CPU request to 250m on orders-api");
  expect(fix("k8s_delete_pod", { namespace: "shop", pod: "orders-api-7d9f" })).toMatchObject({ what: "Delete the pod orders-api-7d9f", target: "pod shop/orders-api-7d9f" });
  expect(fix("k8s_delete_orphan", { kind: "configmap", name: "old-settings" }).what).toBe("Delete the unused configmap old-settings");
  expect(fix("k8s_cordon", { node: "node-b" })).toMatchObject({ what: "Keep new pods off node-b", target: "node-b" });
  expect(fix("k8s_uncordon", { node: "node-b" }).what).toBe("Let new pods onto node-b again");
  expect(fix("k8s_drain", { node: "node-b" }).what).toBe("Move every pod off node-b");
  expect(fix("vm_restart_service", { host: "node-b", unit: "kubelet" })).toMatchObject({ what: "Restart kubelet on node-b", target: "kubelet on node-b" });
  expect(fix("k8s_rollout_undo", { name: "orders-api", to_revision: 12 }).what).toBe("Roll orders-api back to revision 12");
  expect(fix("flux_reconcile", { name: "orders-api" }).what).toBe("Restore what Git declares for orders-api");
});

it("says why when the proposal says so", () => {
  expect(fix("k8s_scale", { name: "x", replicas: 2, reason: "  load is up " }).why).toBe("load is up");
  expect(fix("k8s_scale", { name: "x", replicas: 2, reason: "" }).why).toBeNull();
  expect(fix("k8s_scale", { name: "x", replicas: 2, reason: 5 }).why).toBeNull();
});

it("a gitops fix names the change from and to, and a revert the commit", () => {
  const git = { gitops: true, helmRelease: { name: "orders-api", namespace: "shop" }, workload: "deployment/shop/orders-api" };
  const r = fix("k8s_set_resources", { ...git, changes: [{ field: "limits.memory", from: "256Mi", to: "384Mi" }] });
  expect(r.what).toBe("Change the memory limit of orders-api from 256Mi to 384Mi");
  expect(r.target).toBe("deployment shop/orders-api");
  expect(fix("k8s_scale", { gitops: true, helmRelease: { name: "orders-api" }, changes: [{ field: "replicas", from: 2, to: 3 }] }).what)
    .toBe("Change the replicas of orders-api from 2 to 3");
  expect(fix("k8s_set_image", { ...git, changes: [{ field: "image", from: "a:1", to: "a:2" }, { field: "requests.cpu", from: "100m", to: "200m" }] }).what)
    .toBe("Change the image of orders-api from a:1 to a:2 and the CPU request of orders-api from 100m to 200m");
  expect(fix("k8s_set_resources", { ...git, changes: [{ field: "env.FOO", from: "1", to: "2" }] }).what).toBe("Change env.FOO of orders-api from 1 to 2");
  expect(fix("k8s_rollout_undo", { gitops: true, revert: true, sha: "4f1c2d3aabbccdd", helmRelease: { name: "orders-api", namespace: "shop" } }).what)
    .toBe("Undo commit 4f1c2d3 of orders-api");
});

it("anything else is its summary without backticks, or its action in words, and nothing throws or prints undefined", () => {
  expect(fix("foo_bar", { summary: "do `a thing` now" }).what).toBe("do a thing now");
  expect(fix("foo_bar", {}).what).toBe("Foo bar");
  for (const action of ["k8s_rollout_restart", "k8s_scale", "k8s_set_image", "k8s_set_resources", "k8s_delete_pod", "k8s_delete_orphan", "k8s_cordon", "vm_restart_service", "k8s_rollout_undo", "flux_reconcile"]) {
    for (const params of [{}, { name: 5, node: null, replicas: "x", changes: "no", gitops: true }] as Record<string, unknown>[]) {
      const d = fix(action, params);
      expect(`${d.what} ${d.target} ${d.why}`).not.toMatch(/undefined|NaN|\[object/);
    }
  }
  expect(describeFix({ action: "k8s_scale", params: null as unknown as Record<string, unknown> }).what).toBeTruthy();
});

it("digits belong to the word they lead, and a letter outside ASCII is a letter", () => {
  expect(t("HighErrorRate5xx")).toBe("High error rate 5xx");
  expect(t("Http5xxErrors")).toBe("Http 5xx errors");
  expect(t("k8sPodDown")).toBe("K8s pod down");
  expect(t("IPv4Conflict")).toBe("IPv4 conflict");
  expect(t("ÉchecDeSauvegarde")).toBe("Échec de sauvegarde");
  expect(t("étatCritique")).toBe("État critique");
});

it("never prints JS internals for a field named like a property of Object", () => {
  const git = { gitops: true, helmRelease: { name: "h" } };
  for (const field of ["constructor", "__proto__", "toString", "hasOwnProperty", "valueOf"]) {
    const what = fix("k8s_set_image", { ...git, changes: [{ field, from: "a", to: "b" }] }).what;
    expect(what).toBe(`Change ${field} of h from a to b`);
  }
});

it("a workload that ends in a slash is named by its last part that is not empty", () => {
  const git = { gitops: true, helmRelease: { name: "rel" }, changes: [{ field: "image", from: "a", to: "b" }] };
  expect(fix("k8s_set_image", { ...git, workload: "deployment/shop/" }).what).toBe("Change the image of shop from a to b");
  expect(fix("k8s_set_image", { ...git, workload: "///" }).what).toBe("Change the image of rel from a to b");
  expect(fix("k8s_set_image", { ...git, workload: "deployment/shop/" }).target).toBe("HelmRelease rel");
});

it("no path returns an empty what, whatever the params", () => {
  const actions = ["k8s_rollout_restart", "k8s_scale", "k8s_set_image", "k8s_set_resources", "k8s_delete_pod", "k8s_delete_orphan", "k8s_cordon",
    "k8s_uncordon", "k8s_drain", "vm_restart_service", "k8s_rollout_undo", "flux_reconcile", "foo_bar", "", "___", "`"];
  const odd: Record<string, unknown>[] = [{}, { summary: "``" }, { summary: "`" }, { summary: "   " }, { summary: 5 }, { gitops: true, changes: [{}] },
    { gitops: true, changes: [null, 5, "x"], workload: "/" }, { gitops: true, revert: true }, { gitops: true, revert: true, sha: "" },
    { name: "", node: "", pod: "", unit: "", host: "", image: "", replicas: NaN, to_revision: Infinity, memory_limit: {} },
    { changes: [{ field: "", from: {}, to: [] }], gitops: true, helmRelease: "x", workload: 4 }];
  for (const action of actions) for (const params of odd) {
    const d = fix(action, params);
    expect(d.what.trim(), `${action} ${JSON.stringify(params)}`).not.toBe("");
    expect(`${d.what} ${d.target} ${d.why}`).not.toMatch(/undefined|NaN|\[object|native code/);
  }
});

it("a summary of only backticks falls back to the action in words", () => {
  expect(fix("foo_bar", { summary: "```" }).what).toBe("Foo bar");
});

it("a sentence ends after a closing quote or bracket, and a cut never splits a pair of surrogates", () => {
  expect(fs("It stopped (see below.) Next one.")).toBe("It stopped (see below.)");
  expect(fs('He said "stop." Then left.')).toBe('He said "stop."');
  expect(fs("Dr. Smith came. Next.")).toBe("Dr.");
  const emoji = "\u{1F600}".repeat(40);
  const out = fs(emoji, 11);
  expect(out.endsWith("…")).toBe(true);
  expect([...out].every((c) => c === "…" || c === "\u{1F600}")).toBe(true);
});

it("firstSentences takes the first n, with the same rules, and all there is when there are fewer", () => {
  const text = "The cache grew from 90Mi to 251Mi, e.g. after revision 14. It is killed at its limit. A third one.";
  expect(firstSentences(text, 2, 300)).toBe("The cache grew from 90Mi to 251Mi, e.g. after revision 14. It is killed at its limit.");
  expect(firstSentences("One only.", 2, 300)).toBe("One only.");
  expect(firstSentences(text, 2, 40)).toBe("The cache grew from 90Mi to 251Mi, e.g.…");
  expect(firstSentence(text)).toBe("The cache grew from 90Mi to 251Mi, e.g. after revision 14.");
});

it("causeOf: each step of a chain is a sentence, the citation of the tool is left out, two at most", () => {
  const chain = "1. *Symptom:* `shop/orders-api` is OOMKilled at its `256Mi` limit — _k8s_describe_pod_ `shop/orders-api-7c9f`\n2. *Because:* the order cache grew from `90Mi` to `251Mi`\n3. *Because:* revision 14";
  expect(causeOf(chain)).toBe("Symptom: shop/orders-api is OOMKilled at its 256Mi limit. Because: the order cache grew from 90Mi to 251Mi.");
  expect(causeOf("The volume is 91% full. It grows.")).toBe("The volume is 91% full. It grows.");
  expect(causeOf("")).toBe("");
});

it("causeOf: a step's number is no sentence, on one line or on several, and never ends a summary", () => {
  expect(causeOf("1. *Symptom:* a. 2. *Because:* b.")).toBe("Symptom: a. Because: b.");
  expect(causeOf("1. *Symptom:* the kernel killed it. 2. *Because:* b")).toBe("Symptom: the kernel killed it. Because: b.");
  expect(causeOf("1. *Symptom:* the kernel killed it.\n2. *Because:* the limit is `256Mi`.\n3. *Because:* c.")).toBe("Symptom: the kernel killed it. Because: the limit is 256Mi.");
  expect(causeOf("1. *Symptom:* only one")).toBe("Symptom: only one.");
});

it.each([
  ["1. *Symptom:* the pod exited with code 137. 2. *Because:* the limit is 256Mi.", "Symptom: the pod exited with code 137. Because: the limit is 256Mi."],
  ["exited with code 137. The limit was low.", "exited with code 137. The limit was low."],
  ["The restart count is 5. Then it stopped.", "The restart count is 5. Then it stopped."],
  ["It restarted 2. Then it stopped.", "It restarted 2. Then it stopped."],
  ["the kernel killed it. 2.", "the kernel killed it."],
  ["1. *Symptom:* a — _k8s_describe_pod_ 2. *Because:* b — _loki_query_ `shop`", "Symptom: a. Because: b."],
  ["1. *Symptom:* a — _k8s_describe_pod_ `shop/x` 2. *Because:* b", "Symptom: a. Because: b."],
  ["1. *Symptom:* a\n2. *Because:* b\n3. *Because:* c", "Symptom: a. Because: b."],
  ["The volume is 91% full. It grows.", "The volume is 91% full. It grows."],
  ["The image is at version 1.8.2. Then it fell.", "The image is at version 1.8.2. Then it fell."],
  ["1. a. 2. b. 3. c. 4. d. 5. e. 6. f. 7. g. 8. h. 9. i. 10. j.", "a. b."],
])("causeOf: %s", (text, said) => expect(causeOf(text)).toBe(said));

it("a mark inside code is the code's: the star of a name stays, outside code it goes", () => {
  expect(firstSentence("The pod `kube-apiserver-*` is *down*.")).toBe("The pod kube-apiserver-* is down.");
  expect(firstSentence("Set `my_var_name` to _on_.")).toBe("Set my_var_name to on.");
});

it("takes the headline first, whole, and the alert's words when there is none (or an older agent sent none)", () => {
  const long = "x".repeat(80);
  expect(titleOf({ alertname: "HighErrorRate", namespace: "shop", headline: "Orders fail after the 1.9.0 rollout" })).toBe("Orders fail after the 1.9.0 rollout");
  expect(titleOf({ alertname: "A", namespace: null, headline: long })).toBe(long);
  expect(titleOf({ alertname: "HighErrorRate", namespace: "shop", headline: "<b>Pod</b> & \"co\" <@U1>" })).toBe("<b>Pod</b> & \"co\" <@U1>");
  for (const headline of [null, undefined, "", "   "]) expect(titleOf({ alertname: "HighErrorRate", namespace: "shop", headline })).toBe("High error rate in shop");
});
