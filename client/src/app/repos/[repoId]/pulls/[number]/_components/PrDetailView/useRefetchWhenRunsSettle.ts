import React from "react";

/** Calls `refetch` once when `running` goes true → false (a review run settled). */
export function useRefetchWhenRunsSettle(running: boolean, refetch: () => void) {
  const was = React.useRef(running);
  const cb = React.useRef(refetch);
  cb.current = refetch;
  React.useEffect(() => {
    const settled = was.current && !running;
    was.current = running; // reset before the callback so a re-render can't re-fire it
    if (settled) cb.current();
  }, [running]);
}
