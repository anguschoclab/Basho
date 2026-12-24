import * as React from "react";

const MOBILE_BREAKPOINT = 768;

/** Tracks whether the viewport is narrower than the mobile breakpoint. */
export function useIsMobile() {
  // Viewport width is an external store — useSyncExternalStore is the
  // sanctioned subscription pattern (no effect-time setState, correct value
  // on the very first render instead of a post-mount flip).
  return React.useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    () => window.innerWidth < MOBILE_BREAKPOINT,
    () => false
  );
}
