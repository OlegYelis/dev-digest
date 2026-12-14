import React from "react";
import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import blast from "../../../../../../../../../../messages/en/blast.json";
import { BlastGraph } from "./BlastGraph";

afterEach(cleanup);

const D = [
  {
    symbol: "a",
    callers: [
      { name: "c1", file: "x.ts", line: 1, endpoints: ["GET /x", "GET /y"] },
      { name: "c2", file: "y.ts", line: 2, endpoints: ["GET /z"] },
    ],
    endpoints_affected: [],
    crons_affected: [],
  },
];

function setup() {
  const r = render(
    <NextIntlClientProvider locale="en" messages={{ blast }}>
      <BlastGraph downstream={D} />
    </NextIntlClientProvider>,
  );
  return (id: string) => r.container.querySelector(`[data-node="${id}"]`)!;
}

describe("BlastGraph highlight", () => {
  it("hover on endpoint activates its caller and symbol, dims the rest", () => {
    const node = setup();
    fireEvent.mouseEnter(node("e:GET /x"));
    expect(node("c:x.ts|c1")).toHaveAttribute("data-active", "true");
    expect(node("s:a")).toHaveAttribute("data-active", "true");
    expect(node("e:GET /y")).toHaveAttribute("data-dim", "true");
    expect(node("c:y.ts|c2")).toHaveAttribute("data-dim", "true");
    fireEvent.mouseLeave(node("e:GET /x"));
    expect(node("e:GET /y")).not.toHaveAttribute("data-dim");
  });
  it("focus works like hover", () => {
    const node = setup();
    fireEvent.focus(node("c:y.ts|c2"));
    expect(node("e:GET /z")).toHaveAttribute("data-active", "true");
    expect(node("e:GET /x")).toHaveAttribute("data-dim", "true");
    fireEvent.blur(node("c:y.ts|c2"));
    expect(node("e:GET /x")).not.toHaveAttribute("data-dim");
  });
});
