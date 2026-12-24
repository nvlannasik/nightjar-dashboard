import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { digests } from "../test/fixtures";
import { DigestBody, digestPlain, parseDigest } from "./digest";

const TEXT = [
  "*🩺 Daily health — 2026-11-24*",
  "2 of 6 hosts need a look · nothing firing",
  "",
  "*🖥️ Hosts* _(lowest available in 24 h)_",
  "• ⚠️ `node-a` — low 1200Mi of 4000Mi · disk 77%, full in ~9.5 d",
  "    ↳ root disk full in ~9.5 days at -150Mi/day",
  "• `node-b` — low 480Mi, last heard <!date^1795000000^{date_short_pretty} {time}|2026-11-20 10:00 UTC>",
  "<script>alert(1)</script>",
].join("\n");

const body = (text: string) => render(<DigestBody digest={parseDigest(text)} />).container;

describe("parseDigest", () => {
  it("takes the title line and the summary apart from the sections", () => {
    const d = parseDigest(TEXT);
    expect(d.title).toBe("🩺 Daily health — 2026-11-24");
    expect(d.summary).toBe("2 of 6 hosts need a look · nothing firing");
    expect(d.sections.map((s) => [s.title, s.note])).toEqual([["🖥️ Hosts", "lowest available in 24 h"]]);
    expect(body(TEXT)).not.toHaveTextContent("Daily health");
  });
  it("reads a bullet as an item, a ⚠️ item as a warning (the mark stays), a ↳ line as its sub, date tokens as their fallback", () => {
    const [hosts] = parseDigest(TEXT).sections;
    expect(hosts!.blocks[0]).toEqual({
      kind: "list",
      items: [
        { text: "⚠️ `node-a` — low 1200Mi of 4000Mi · disk 77%, full in ~9.5 d", warning: true, subs: ["root disk full in ~9.5 days at -150Mi/day"] },
        { text: "`node-b` — low 480Mi, last heard 2026-11-20 10:00 UTC", warning: false, subs: [] },
      ],
    });
    expect(hosts!.blocks[1]).toEqual({ kind: "text", text: "<script>alert(1)</script>" });
  });
  it("keeps text before the first heading as a section with no title", () => {
    const d = parseDigest("*🩺 Daily health*\nfine\nplain words\n• a bullet\n*Hosts*\n• x");
    expect(d.sections.map((s) => s.title)).toEqual(["", "Hosts"]);
    expect(d.sections[0]!.blocks.map((b) => b.kind)).toEqual(["text", "list"]);
  });
  it("is not given a title when no plain line follows the first bold one", () => {
    const d = parseDigest("*Hosts*\n• x");
    expect([d.title, d.summary, d.sections.map((s) => s.title)]).toEqual([null, null, ["Hosts"]]);
  });
  it("degrades on nothing and on a sub with no row", () => {
    expect(parseDigest("")).toEqual({ title: null, summary: null, sections: [] });
    expect(parseDigest("*A*\n↳ orphan").sections[0]!.blocks[0]).toEqual({ kind: "list", items: [{ text: "", warning: false, subs: ["orphan"] }] });
  });
});

describe("<DigestBody>", () => {
  it("renders sections of the page, a row with a Warning word, hanging subs and the text of its marks", () => {
    const c = body(TEXT);
    const sec = c.querySelector("section.nj-sec")!;
    expect(sec.querySelector("h2")).toHaveTextContent("Hosts");
    expect(sec.querySelector("header > span")).toHaveTextContent("lowest available in 24 h");
    const [warn, plain] = [...sec.querySelectorAll(".nj-lines > .nj-line")];
    expect(warn!.querySelector(".nj-bad")).toHaveTextContent("Warning");
    expect(warn!.querySelector(".nj-line__grow > span")).toHaveTextContent("⚠️ node-a — low 1200Mi of 4000Mi · disk 77%, full in ~9.5 d");
    expect(warn!.querySelector("code")).toHaveAttribute("translate", "no");
    expect(warn!.querySelector(".nj-muted")).toHaveTextContent("↳ root disk full in ~9.5 days at -150Mi/day");
    expect(plain!.querySelector(".nj-bad")).toBeNull();
    expect(plain).toHaveTextContent("node-b — low 480Mi, last heard 2026-11-20 10:00 UTC");
  });
  it("names a section by its words: the emoji it starts with is the digest's decoration", () => {
    const c = body("*🩺 Daily health*\nfine\n\n*🖥️ Hosts*\n• x\n\n*❔ Not read*\n• y");
    expect([...c.querySelectorAll("h2")].map((h) => h.textContent)).toEqual(["Hosts", "Not read"]);
  });
  it("renders the fixture days: a warning on the day that needs a look, none on the others", () => {
    const [bad, ok] = digests.items.map((d) => body(d.text));
    expect(bad!.querySelectorAll(".nj-bad")).toHaveLength(1);
    expect(ok!.querySelector(".nj-bad")).toBeNull();
    expect(bad!.querySelectorAll("section.nj-sec")).toHaveLength(4);
    expect(bad!.querySelector("header > span")).toHaveTextContent("lowest available in 24 h · biggest mover · root disk");
  });
  it("keeps emphasis out of code spans and honours bold and italic outside them", () => {
    const c = body("*S*\n• `a *b* c` and *bold* with _it_ · end");
    expect(c.querySelector("code")!.innerHTML).toBe("a *b* c");
    expect(c.querySelector("strong")).toHaveTextContent("bold");
    expect(c.querySelector("em")).toHaveTextContent("it");
  });
});

describe("digestPlain", () => {
  it("takes the markers off a line and keeps every word", () => {
    expect(digestPlain("2 hosts healthy, *1 needs a look* · `etcd.service` up _a lot_ · snake_case_name")).toBe("2 hosts healthy, 1 needs a look · etcd.service up a lot · snake_case_name");
  });
});

describe("<DigestBody> never builds markup from the text", () => {
  it.each([`<img src=x onerror="alert(1)">`, "</section>", "&lt;b&gt;", "[x](javascript:alert(1))"])("%s, in every position", (h) => {
    const t = `*${h}*\n${h}\n\n*Sec ${h}* _(${h})_\n• ${h} \`${h}\`\n↳ ${h}\n${h}`;
    const d = parseDigest(t);
    const c = render(<DigestBody digest={d} />).container;
    expect(c.querySelector("img, script, b, a, [onerror]")).toBeNull();
    expect(c.querySelectorAll("section.nj-sec")).toHaveLength(1);
    expect(c.textContent!.split(h).length - 1).toBeGreaterThanOrEqual(5);
  });
});
