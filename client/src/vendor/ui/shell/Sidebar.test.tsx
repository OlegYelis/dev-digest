import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Sidebar } from "./Sidebar";

describe("Sidebar WORKSPACE nav", () => {
  it("lists Pull Requests then Project Context, with Project Context active", () => {
    render(<Sidebar ctx={{ repoId: "r1", activeKey: "context" }} />);
    const section = screen.getByText("WORKSPACE").parentElement as HTMLElement;
    const links = within(section).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Pull Requests", "Project Context"]);
    expect(links[1]!).toHaveAttribute("href", "/repos/r1/context");
    // active item renders the accent bar and semibold weight; the other does not
    expect((links[1]!.firstElementChild as HTMLElement).style.fontWeight).toBe("600");
    expect((links[0]!.firstElementChild as HTMLElement).style.fontWeight).toBe("500");
  });
});
