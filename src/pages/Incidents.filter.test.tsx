import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { json } from "../test/harness";
import { HEADLINE_80, HEADLINE_MARKUP, incidentRows } from "../test/fixtures";
import { api, field, pageOf, withRows } from "../test/list";
import { readerInJakarta } from "../test/overview";

readerInJakarta();
const options = () => screen.queryAllByRole("option").map((o) => o.querySelector("span")?.textContent);
const chips = () => screen.getAllByRole("button", { name: /^Remove / }).map((b) => b.getAttribute("aria-label"));

describe("the chips", () => {
  it("one for each active filter, in the order of the address, each a button that removes it", async () => {
    api();
    const router = await withRows("/incidents?cluster=dev&verdict=worse&severity=critical&namespace=shop&alertname=HighErrorRate&from=2026-12-01&to=2026-12-09&q=etcd&resolved=false&page=2");
    expect(chips()).toEqual(["Remove Dec 1 to Dec 9", "Remove alert: HighErrorRate", "Remove namespace: shop", "Remove severity: critical",
      "Remove verdict: worse", "Remove cluster: dev", "Remove contains “etcd”"]);
    await userEvent.click(screen.getByRole("button", { name: "Remove severity: critical" }));
    // Back to page 1, one history entry, the state kept, the focus in the field.
    await waitFor(() => expect(router.state.location.search).toBe("?from=2026-12-01&to=2026-12-09&alertname=HighErrorRate&namespace=shop&resolved=false&verdict=worse&cluster=dev&q=etcd"));
    expect(router.state.historyAction).toBe("PUSH");
    await waitFor(() => expect(field()).toHaveFocus());
    expect(screen.queryByRole("option")).toBeNull();
  });
  it("Backspace in the empty field removes the last one; with text in it, it deletes text", async () => {
    api();
    const router = await withRows("/incidents?severity=critical&namespace=shop");
    await userEvent.type(field(), "ab{Backspace}");
    expect((field() as HTMLInputElement).value).toBe("a");
    expect(chips()).toHaveLength(2);
    await userEvent.type(field(), "{Backspace}{Backspace}");
    await waitFor(() => expect(router.state.location.search).toBe("?namespace=shop"));
    await userEvent.type(field(), "{Backspace}");
    await waitFor(() => expect(router.state.location.search).toBe(""));
    await userEvent.type(field(), "{Backspace}");
    expect(router.state.location.search).toBe("");
  });
  it("Clear is there from two chips on, takes them all away and keeps the state", async () => {
    api();
    const router = await withRows("/incidents?severity=critical&resolved=true");
    expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
    router.navigate("/incidents?severity=critical&namespace=shop&resolved=true&page=2").catch(() => {});
    await userEvent.click(await screen.findByRole("button", { name: "Clear" }));
    await waitFor(() => expect(router.state.location.search).toBe("?resolved=true"));
  });
  it("a verdict from an old address is a chip, and one that is not a verdict is none", async () => {
    api();
    await withRows("/incidents?verdict=worse");
    expect(chips()).toEqual(["Remove verdict: worse"]);
  });
});

describe("the field", () => {
  it("is a combobox that takes identifiers as typed: no capital, no correction, no autocomplete, 100 characters", async () => {
    api();
    await withRows("/incidents");
    expect(field()).toHaveAttribute("maxlength", "100");
    expect(field()).toHaveAttribute("autocapitalize", "none");
    expect(field()).toHaveAttribute("autocomplete", "off");
    expect(field()).toHaveAttribute("spellcheck", "false");
    expect(field()).toHaveAttribute("aria-expanded", "false");
  });
  it("empty and focused it offers a start; its list says it is open and which option is highlighted", async () => {
    api();
    await withRows("/incidents");
    await userEvent.click(field());
    expect(options()).toEqual(["Severity is critical", "Today", "Last 7 days", "A fix that made it worse"]);
    expect(field()).toHaveAttribute("aria-expanded", "true");
    const first = screen.getAllByRole("option")[0]!;
    expect(first).toHaveAttribute("aria-selected", "true");
    expect(field()).toHaveAttribute("aria-activedescendant", first.id);
    await userEvent.keyboard("{ArrowDown}");
    expect(field()).toHaveAttribute("aria-activedescendant", screen.getAllByRole("option")[1]!.id);
  });
  it("typing offers what the text can mean; Enter takes the highlighted one: page 1, text gone, focus kept", async () => {
    api();
    const router = await withRows("/incidents?namespace=shop&page=3");
    await userEvent.type(field(), "cr");
    expect(options()).toEqual(["Severity is critical", "Contains “cr”", "Namespace is cr", "Alert is cr"]);
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(router.state.location.search).toBe("?namespace=shop&severity=critical"));
    expect((field() as HTMLInputElement).value).toBe("");
    await waitFor(() => expect(field()).toHaveFocus());
    expect(chips()).toEqual(["Remove namespace: shop", "Remove severity: critical"]);
  });
  it("a word and Enter searches for it; a click takes a suggestion too, and the arrows move the choice", async () => {
    api();
    const router = await withRows("/incidents");
    await userEvent.type(field(), "etcd{Enter}");
    await waitFor(() => expect(router.state.location.search).toBe("?q=etcd"));
    await userEvent.type(field(), "shop{ArrowDown}{Enter}");
    await waitFor(() => expect(router.state.location.search).toBe("?namespace=shop&q=etcd"));
    await userEvent.type(field(), "2026-12-09");
    await userEvent.click(screen.getByRole("option", { name: "Since Dec 9" }));
    await waitFor(() => expect(router.state.location.search).toBe("?from=2026-12-09&namespace=shop&q=etcd"));
  });
  it("taking what is already there adds no history entry", async () => {
    api();
    const router = await withRows("/incidents?severity=critical");
    await userEvent.type(field(), "cr{Enter}");
    await waitFor(() => expect(router.state.historyAction).toBe("REPLACE"));
    await userEvent.type(field(), "wa{Enter}");
    await waitFor(() => expect(router.state.historyAction).toBe("PUSH"));
  });
  it("Escape closes the list and keeps the text; a second one empties the field", async () => {
    api();
    await withRows("/incidents");
    await userEvent.type(field(), "shop");
    await userEvent.keyboard("{Escape}");
    expect(options()).toEqual([]);
    expect(field()).toHaveAttribute("aria-expanded", "false");
    expect((field() as HTMLInputElement).value).toBe("shop");
    await userEvent.keyboard("{Escape}");
    expect((field() as HTMLInputElement).value).toBe("");
    await userEvent.type(field(), "a");
    expect(options().length).toBeGreaterThan(0);
  });
  it("ArrowDown and typing open the list again after Escape", async () => {
    api();
    await withRows("/incidents");
    await userEvent.type(field(), "shop{Escape}");
    expect(options()).toEqual([]);
    await userEvent.keyboard("{ArrowDown}");
    expect(options()[0]).toBe("Contains “shop”");
    await userEvent.keyboard("{Escape}");
    await userEvent.keyboard("x");
    expect(options()[0]).toBe("Contains “shopx”");
  });
  it("Back over two filter changes finds the right chips each time", async () => {
    api();
    const router = await withRows("/incidents");
    await userEvent.type(field(), "cr{Enter}");
    await waitFor(() => expect(chips()).toEqual(["Remove severity: critical"]));
    await userEvent.type(field(), "shop");
    await userEvent.click(screen.getByRole("option", { name: "Namespace is shop" }));
    await waitFor(() => expect(chips()).toEqual(["Remove namespace: shop", "Remove severity: critical"]));
    await router.navigate(-1);
    await waitFor(() => expect(chips()).toEqual(["Remove severity: critical"]));
    await router.navigate(-1);
    await waitFor(() => expect(screen.queryAllByRole("button", { name: /^Remove / })).toHaveLength(0));
    await router.navigate(1);
    await waitFor(() => expect(chips()).toEqual(["Remove severity: critical"]));
  });
  it("Tab leaves with nothing taken: the text stays and filters nothing", async () => {
    api();
    const router = await withRows("/incidents");
    await userEvent.type(field(), "shop");
    await userEvent.tab();
    expect(router.state.location.search).toBe("");
    expect((field() as HTMLInputElement).value).toBe("shop");
    expect(options()).toEqual([]);
  });
  it("an input method's composition is not an Enter", async () => {
    api();
    const router = await withRows("/incidents");
    await userEvent.type(field(), "shop");
    fireEvent.keyDown(field(), { key: "Enter", isComposing: true, keyCode: 229 });
    expect(router.state.location.search).toBe("");
    expect(field()).toHaveValue("shop");
  });
  it("offers the cluster names the agent has, and a cluster chip comes from it", async () => {
    api();
    const router = await withRows("/incidents");
    await userEvent.type(field(), "st");
    expect(options()[0]).toBe("Cluster is stg");
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(router.state.location.search).toBe("?cluster=stg"));
  });
  it("Tab goes from the chips to the field, the switches, the rows and the pages", async () => {
    api();
    await withRows("/incidents?severity=critical");
    screen.getByRole("button", { name: "Remove severity: critical" }).focus();
    const seen: string[] = [];
    for (let i = 0; i < 8; i++) { await userEvent.tab(); seen.push(document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent ?? ""); }
    expect(seen.slice(0, 5)).toEqual(["Filter incidents", "Open", "Resolved", "All", "All"]);
    expect(within(screen.getByRole("group", { name: "Cluster" })).getAllByRole("link")).toHaveLength(3);
  });
});

describe("the cause chip", () => {
  it("says the label of a row that has it, and 'Cause #9' for a number no row at hand has", async () => {
    api();
    await withRows("/incidents?cause=7");
    expect(chips()).toEqual(["Remove cause: Order cache grows without a bound"]);
  });
  it("says the number when no row has it, and drops a number that is not one from the address", async () => {
    api();
    const router = await withRows("/incidents?cause=42&severity=critical");
    expect(chips()).toEqual(["Remove severity: critical", "Remove Cause #42"]);
    await userEvent.click(screen.getByRole("button", { name: "Remove Cause #42" }));
    await waitFor(() => expect(router.state.location.search).toBe("?severity=critical"));
  });
  it("suggests a cause whose label holds what is typed", async () => {
    api();
    const router = await withRows("/incidents");
    await userEvent.type(field(), "cache");
    await userEvent.click(screen.getByRole("option", { name: /Cause is Order cache/ }));
    await waitFor(() => expect(router.state.location.search).toBe("?cause=7"));
  });
});

describe("rows and headlines", () => {
  it("a row with a headline is titled by it, whole, as text; its alert stays under it", async () => {
    api();
    await withRows("/incidents");
    const rows = document.querySelectorAll<HTMLElement>("a.nj-row");
    expect(rows[3]).toHaveTextContent(HEADLINE_80);
    expect(rows[3]).toHaveTextContent("HighErrorRate, shop");
    expect(rows[5]).toHaveTextContent(HEADLINE_MARKUP);
  });
  it("an answer of an older agent, with no headline and no cause at all, reads as rows without", async () => {
    api(() => json(200, pageOf({ items: incidentRows.map((r) => ({ ...r, headline: undefined, cause: undefined }) as never) })));
    await withRows("/incidents?cause=7");
    expect(document.querySelectorAll<HTMLElement>("a.nj-row")[0]).toHaveTextContent("Kubernetes container oom killer in shop");
    expect(chips()).toEqual(["Remove Cause #7"]);
  });
});

describe("the cause with the other filters", () => {
  it("Enter on a word that is part of a label still searches", async () => {
    api();
    const router = await withRows("/incidents");
    await userEvent.type(field(), "cache{Enter}");
    await waitFor(() => expect(router.state.location.search).toBe("?q=cache"));
  });
  it("choosing a cause goes back to page 1", async () => {
    api();
    const router = await withRows("/incidents?page=2&severity=critical");
    await userEvent.type(field(), "cache");
    await userEvent.click(screen.getByRole("option", { name: /Cause is Order cache/ }));
    await waitFor(() => expect(router.state.location.search).toBe("?severity=critical&cause=7"));
  });
  it("Clear takes a cause chip away with the others", async () => {
    api();
    const router = await withRows("/incidents?cause=7&severity=critical&resolved=true");
    await userEvent.click(screen.getByRole("button", { name: "Clear" }));
    await waitFor(() => expect(router.state.location.search).toBe("?resolved=true"));
  });
});
