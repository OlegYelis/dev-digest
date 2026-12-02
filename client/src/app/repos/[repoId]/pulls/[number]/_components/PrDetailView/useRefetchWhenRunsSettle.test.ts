import { describe, it, expect, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { useRefetchWhenRunsSettle } from "./useRefetchWhenRunsSettle";

describe("useRefetchWhenRunsSettle", () => {
  it("fires once on true→false; not on other transitions or a new callback identity", () => {
    const refetch = vi.fn();
    const { rerender } = renderHook(({ running, cb }) => useRefetchWhenRunsSettle(running, cb), {
      initialProps: { running: false, cb: refetch },
    });
    rerender({ running: false, cb: refetch });
    expect(refetch).not.toHaveBeenCalled();
    rerender({ running: true, cb: refetch });
    rerender({ running: true, cb: refetch });
    expect(refetch).not.toHaveBeenCalled();

    rerender({ running: false, cb: refetch });
    expect(refetch).toHaveBeenCalledTimes(1);

    rerender({ running: false, cb: vi.fn() });
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
