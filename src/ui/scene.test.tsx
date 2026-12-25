import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { Perch, Scene, Way, type Unit } from "./scene";

const wrap = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe("Scene", () => {
  it("is a night with a head: above, the title, the lede, then what stands in it and the foot", () => {
    const { container } = render(<Scene title="Three incidents are open." above={<span>KubernetesOom</span>} lede="A lede." foot={<span>Today</span>}><i data-testid="in" /></Scene>);
    const s = container.firstElementChild!;
    expect(s.tagName).toBe("SECTION");
    expect(s).toHaveClass("nj-scene", "nj-night");
    expect(s).not.toHaveClass("nj-scene--flat");
    expect(s.querySelector(".nj-scene__head")).not.toHaveClass("nj-scene__head--act");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Three incidents are open.");
    expect(s.querySelector(".nj-scene__above")).toHaveTextContent("KubernetesOom");
    expect(s.querySelector(".nj-scene__lede")).toHaveTextContent("A lede.");
    expect(s.querySelector(".nj-scene__foot")).toHaveTextContent("Today");
    expect(s.children[1]).toBe(screen.getByTestId("in"));
  });
  it("is flat without anything in it, and puts the actions beside the title", () => {
    const { container } = render(<Scene title="Four people can sign in" lede="x" actions={<a href="#a">Add</a>} />);
    expect(container.firstElementChild).toHaveClass("nj-scene--flat");
    const head = container.querySelector(".nj-scene__head")!;
    expect(head).toHaveClass("nj-scene__head--act");
    expect(head.querySelector(".nj-top h1")).not.toBeNull();
    expect(head.querySelector(".nj-actions")).toContainElement(screen.getByRole("link", { name: "Add" }));
    expect(container.querySelector(".nj-scene__foot, .nj-scene__above")).toBeNull();
  });
  it("passes a role on, for the failed read", () => {
    render(<Scene title="x" role="alert" />);
    expect(screen.getByRole("alert")).toHaveClass("nj-scene");
  });
});

const unit = (key: string, to: string | undefined, blocks: Unit["blocks"] = ["critical", "warning"]): Unit =>
  ({ key, blocks, tip: <b>{key} tip</b>, label: `${key}, ${blocks.length} incidents`, to });

describe("Scene, a long name in the title", () => {
  const NAME = "Postmortem draft — KubernetesNodeUnreachable in cluster (incident #46)";
  it("may break between a lower-case letter and a capital in a word over 16 characters, and says the same words", () => {
    render(<Scene title={NAME} />);
    const h = screen.getByRole("heading", { level: 1 });
    expect(h.textContent).toBe(NAME);
    expect(screen.getByRole("heading", { level: 1, name: NAME })).toBe(h);
    expect([...h.querySelectorAll("wbr")]).toHaveLength(2); // Kubernetes|Node|Unreachable
  });
  it("leaves a short word and a title that is not a string alone", () => {
    render(<Scene title="Hosts that need a look: NodeDown" />);
    expect(document.querySelector("wbr")).toBeNull();
    render(<Scene title={<span>KubernetesNodeUnreachable</span>} />);
    expect(document.querySelector("wbr")).toBeNull();
  });
});

describe("Perch", () => {
  const units = [unit("Dec 7", "/i?d=7"), unit("Dec 8", undefined, []), unit("Dec 9", "/i?d=9", ["critical", "warning", "lower", "plain"]), unit("Dec 10", "/i?d=10")];
  const perch = (props: Partial<React.ComponentProps<typeof Perch>> = {}) => wrap(<Perch units={units} label="Incidents per day" {...props} />);
  it("low is wide and has no bird: a picture about one thing, not about today", () => {
    const { container } = perch({ low: true });
    expect(container.querySelector(".nj-perch")).toHaveClass("nj-perch--wide");
    expect(container.querySelector(".nj-perch__bird")).toBeNull();
    expect(container.querySelector(".nj-branch")).not.toBeNull();
    expect(perch().container.querySelector(".nj-perch__bird")).not.toBeNull();
  });

  it("is a group with a name, its units with their blocks, the bird, and the branch", () => {
    const { container } = perch();
    const p = container.querySelector(".nj-perch")!;
    expect(screen.getByRole("group", { name: "Incidents per day" })).toHaveClass("nj-units");
    expect(p.querySelectorAll(".nj-units > *")).toHaveLength(4);
    expect([...p.querySelectorAll(".nj-units > *")[2]!.querySelectorAll("i")].map((i) => i.dataset.sev ?? "plain")).toEqual(["critical", "warning", "lower", "plain"]);
    expect(p.querySelector("svg.nj-perch__bird")).not.toBeNull();
    expect(p.nextElementSibling).toHaveClass("nj-branch");
    expect(p.nextElementSibling).toHaveAttribute("aria-hidden", "true");
  });
  it("prints one control with a name for each unit with an address, and none for the others", () => {
    perch();
    expect(screen.getAllByRole("link").map((a) => a.getAttribute("aria-label"))).toEqual(["Dec 7, 2 incidents", "Dec 9, 4 incidents", "Dec 10, 2 incidents"]);
    expect(screen.getByRole("link", { name: "Dec 9, 4 incidents" })).toHaveAttribute("href", "/i?d=9");
  });
  it("is one tab stop: the newest, and the arrow keys, Home and End move between the controls", async () => {
    const user = userEvent.setup();
    perch();
    const links = screen.getAllByRole("link");
    expect(links.map((l) => l.tabIndex)).toEqual([-1, -1, 0]);
    await user.tab();
    expect(links[2]).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(links[1]).toHaveFocus();
    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(links[0]).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(links[1]).toHaveFocus();
    await user.keyboard("{End}");
    expect(links[2]).toHaveFocus();
    await user.keyboard("{Home}");
    expect(links[0]).toHaveFocus();
    // leaving and coming back lands where it was left
    await user.tab();
    await user.tab({ shift: true });
    expect(links[0]).toHaveFocus();
  });
  it("shows the tip of a unit on focus", async () => {
    perch();
    screen.getAllByRole("link")[1]!.focus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Dec 9 tip");
  });
  it("with no unit to open there is no tab stop, and the picture is one named image", () => {
    const { container } = wrap(<Perch units={[unit("Dec 8", undefined, [])]} label="Incidents per day" />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(container.querySelector("[tabindex]")).toBeNull();
    expect(screen.getByRole("img", { name: "Incidents per day" })).toHaveClass("nj-units");
  });
  it("prints at most 32 blocks of a unit, and from 21 on marks the column dense", () => {
    const col = (n: number) => wrap(<Perch units={[unit("Dec 9", "/x", Array.from({ length: n }, () => "critical" as const))]} label="x" />).container;
    expect(col(70).querySelectorAll(".nj-units i")).toHaveLength(32);
    expect(col(20).querySelector(".nj-units > a")).not.toHaveAttribute("data-dense");
    expect(col(21).querySelector(".nj-units > a")).toHaveAttribute("data-dense");
    expect(col(21).querySelectorAll(".nj-units i")).toHaveLength(21);
  });
  it("leaves the arrow keys to the browser when Alt, Ctrl or Meta is held", async () => {
    const user = userEvent.setup();
    perch();
    const links = screen.getAllByRole("link");
    links[2]!.focus();
    for (const k of ["Alt", "Control", "Meta"]) {
      await user.keyboard(`{${k}>}{ArrowLeft}{/${k}}`);
      expect(links[2]).toHaveFocus();
    }
  });
  it("sleeps alone when there is nothing", () => {
    const { container } = wrap(<Perch units={[]} label="x" bird="asleep" />);
    expect(container.querySelector(".nj-perch")).toHaveClass("nj-perch--lone");
    expect(container.querySelector(".nj-units")).toBeNull();
    expect(container.querySelectorAll(".nj-perch__bird path")).toHaveLength(2);
    expect(container.querySelector(".nj-perch__bird circle")).toBeNull();
  });
});

describe("Way", () => {
  const steps = [
    { step: "done", title: "Fired", note: "07:55" },
    { step: "done", title: "Cause found" },
    { step: "failed", title: "Fix 1 did not hold" },
    { step: "needs", title: "Fix 2 waits for you", note: "since 08:56" },
    { step: "todo", title: "Checked" },
  ] as const;
  it("is an ordered list with the step of each, and says it in words", () => {
    const { container } = render(<Way steps={[...steps]} />);
    const ol = container.querySelector("ol")!;
    expect(ol).toHaveClass("nj-way");
    const li = ol.querySelectorAll("li");
    expect([...li].map((l) => l.dataset.step)).toEqual(["done", "done", "failed", "needs", "todo"]);
    expect(li[0]).toHaveTextContent("Fired, done07:55");
    expect(li[2]).toHaveTextContent("needs a look");
    expect(li[3]).toHaveTextContent("waits for you");
    expect(li[4]).toHaveTextContent("still to come");
    expect(li[3]!.querySelector("svg circle")).not.toBeNull();
  });
  it("marks the first step that is not done as the current one", () => {
    const { container } = render(<Way steps={[...steps]} />);
    expect([...container.querySelectorAll("li")].map((l) => l.getAttribute("aria-current"))).toEqual([null, null, "step", null, null]);
  });
  it.each([["working", "under way"], ["held", "held"], ["none", "not done"]] as const)("%s reads %s", (step, words) => {
    const { container } = render(<Way steps={[{ step: "done", title: "a" }, { step, title: "b" }]} />);
    expect(container.querySelectorAll("li")[1]).toHaveTextContent(`b, ${words}`);
  });
  it("has no current step when all are done", () => {
    const { container } = render(<Way steps={[{ step: "done", title: "a" }]} />);
    expect(container.querySelector("[aria-current]")).toBeNull();
  });
});
