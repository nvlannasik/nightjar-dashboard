import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { Linkified, incidentSummary, inlineMrkdwn } from "./mrkdwn";

const dom = (n: ReactNode) => render(<div>{n}</div>).container.firstElementChild as HTMLElement;

describe("inlineMrkdwn", () => {
  it("leaves snake_case alone and italicises the template's own _tool_name_", () => {
    expect(dom(inlineMrkdwn("ran k8s_list_pods on prod")).innerHTML).toBe("ran k8s_list_pods on prod");
    expect(dom(inlineMrkdwn("via _k8s_list_pods_ here")).innerHTML).toBe("via <em>k8s_list_pods</em> here");
    expect(dom(inlineMrkdwn("via _k8s_list_pods_.")).innerHTML).toBe("via <em>k8s_list_pods</em>.");
  });
  it("reads a single asterisk as bold, as Slack means it", () => {
    expect(dom(inlineMrkdwn("*Immediate:* raise the limit")).innerHTML).toBe("<strong>Immediate:</strong> raise the limit");
  });
  it("keeps markup inside a code span as characters", () => {
    const el = dom(inlineMrkdwn("run `kubectl get po -o jsonpath={.spec.containers[*].name}`"));
    expect(el.querySelector("code")).toHaveAttribute("translate", "no");
    expect(el.querySelector("code")).toHaveTextContent("kubectl get po -o jsonpath={.spec.containers[*].name}");
    expect(el.querySelector("strong, em")).toBeNull();
  });
  it("shows what a code span holds as text", () => {
    const el = dom(inlineMrkdwn("`<script>alert(1)</script>`"));
    expect(el.querySelector("script")).toBeNull();
    expect(el.querySelector("code")).toHaveTextContent("<script>alert(1)</script>");
  });
  it("keeps every character of hostile text and builds no element from it", () => {
    const el = dom(inlineMrkdwn('<img src=x onerror="alert(1)"> &lt;b&gt; [x](javascript:alert(1))'));
    expect(el.querySelector("img, a")).toBeNull();
    expect(el).toHaveTextContent('<img src=x onerror="alert(1)"> &lt;b&gt; [x](javascript:alert(1))');
  });
  it("lets an italic span cross a bold one, as the TS chain did", () => {
    expect(dom(inlineMrkdwn("_a *b* c_")).innerHTML).toBe("<em>a <strong>b</strong> c</em>");
  });
  it("renders the marker characters the weaver uses as text, not as markup", () => {
    expect(dom(inlineMrkdwn("a\u0000b\u0001c")).textContent).toBe("a�b�c");
  });
});

describe("incidentSummary", () => {
  it("takes a causal chain's first step, label and citation dropped", () => {
    const chain =
      "1. *Symptom:* CrashLoopBackOff on container `web` in `demo/cart-7d9f8c6b5-abcde` — evidenced by 4 restarts " +
      "and Terminated: Error (exit 2) in the pod description — _Kubernetes_ `demo/cart-7d9f8c6b5-abcde` / `web` container\n" +
      "2. *Because:* The startup failed due to a missing CACHE_URL setting — _Kubernetes logs_ for container `web`\n" +
      "⛔ *Not visible from here:* The actual cache address";
    const el = dom(incidentSummary(chain));
    expect(el.textContent).toBe(
      "CrashLoopBackOff on container web in demo/cart-7d9f8c6b5-abcde — evidenced by 4 restarts and Terminated: Error (exit 2) in the pod description",
    );
    expect(el.querySelectorAll("code")).toHaveLength(2);
  });
  it("reads the unbolded form and a chain flattened onto one line the same way", () => {
    const el = dom(incidentSummary(
      "1. Symptom: CrashLoop due to OOMKilled in pod `demo/worker-5c7d9b8f4-xyz12` (container `main`) — _k8s_describe_pod_ " +
      "2. Because: The container memory limit is 64Mi — _prometheus_query_",
    ));
    expect(el.textContent).toMatch(/^CrashLoop due to OOMKilled in pod demo\//);
    expect(el.textContent).not.toMatch(/Because|Symptom|k8s_describe_pod|prometheus_query/);
  });
  it("keeps prose whole, and as text", () => {
    expect(dom(incidentSummary("timing.")).innerHTML).toBe("timing.");
    const el = dom(incidentSummary("the <script> tag is text"));
    expect(el.querySelector("script")).toBeNull();
    expect(el).toHaveTextContent("the <script> tag is text");
  });
});

describe("Linkified", () => {
  it("links an http(s) URL, safely, and keeps the text around it", () => {
    const el = dom(<Linkified text="PR opened: https://git.example/shop/deploy/pull/18 — merge it" />);
    const a = el.querySelector("a")!;
    expect(a).toHaveAttribute("href", "https://git.example/shop/deploy/pull/18");
    expect(a).toHaveAttribute("rel", "noreferrer noopener");
    expect(a).toHaveAttribute("target", "_blank");
    expect(el.textContent).toBe("PR opened: https://git.example/shop/deploy/pull/18 — merge it");
  });
  it("links nothing but http and https", () => {
    const el = dom(<Linkified text={'javascript:alert(1) ftp://x.example/a data:text/html,<b> <a href="https://x.test">'} />);
    expect(el.querySelectorAll("a")).toHaveLength(1);
    expect(el.querySelector("a")).toHaveAttribute("href", "https://x.test");
    expect(el.querySelector("b")).toBeNull();
  });
});

describe("hostile lines at 200 KB", () => {
  const N = 200_000;
  it.each([["a run of asterisks", "*".repeat(N)], [" _a repeated", " _a".repeat(N / 3)], ["a run of spaces", "1. a" + " ".repeat(N) + "— _b"]])(
    "%s, through inlineMrkdwn and incidentSummary, under 200 ms", (_n, line) => {
      const t = performance.now();
      render(<div>{inlineMrkdwn(line)}{incidentSummary(line)}</div>);
      expect(performance.now() - t).toBeLessThan(200);
    });
});
