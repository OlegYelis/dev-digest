import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Sidebar } from "./Sidebar";

describe("Sidebar WORKSPACE nav", () => {
  it("lists Pull Requests, Onboarding Tour, then Project Context, with Project Context active", () => {
    render(<Sidebar ctx={{ repoId: "r1", activeKey: "context" }} />);
    const section = screen.getByText("WORKSPACE").parentElement as HTMLElement;
    const links = within(section).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Pull Requests", "Onboarding Tour", "Project Context"]);
    expect(links[1]!).toHaveAttribute("href", "/repos/r1/onboarding");
    expect(links[2]!).toHaveAttribute("href", "/repos/r1/context");
    // active item renders the accent bar and semibold weight; the other does not
    expect((links[2]!.firstElementChild as HTMLElement).style.fontWeight).toBe("600");
    expect((links[0]!.firstElementChild as HTMLElement).style.fontWeight).toBe("500");
    expect((links[1]!.firstElementChild as HTMLElement).style.fontWeight).toBe("500");
  });
});

describe("Sidebar SKILLS LAB nav", () => {
  it("lists Eval Dashboard last, linking to /eval and active for key eval", () => {
    render(<Sidebar ctx={{ repoId: "r1", activeKey: "eval" }} />);
    const section = screen.getByText("SKILLS LAB").parentElement as HTMLElement;
    const links = within(section).getAllByRole("link");
    const last = links[links.length - 1]!;
    expect(last.textContent).toBe("Eval Dashboard");
    expect(last).toHaveAttribute("href", "/eval");
    // active item is semibold
    expect((last.firstElementChild as HTMLElement).style.fontWeight).toBe("600");
  });
});
