import * as React from "react"

const MOBILE_BREAKPOINT = 768

// External-store subscription for the mobile breakpoint. Registering via
// useSyncExternalStore avoids the "setState synchronously in effect" pattern
// that react-hooks 7 flags and gives us hydration-safe reads via the
// server-snapshot callback (returns false on the server; browsers get the
// real matchMedia value).
const QUERY = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`

// jsdom has no matchMedia: there the hook reads the window's width.
const hasMatchMedia = (): boolean => typeof window.matchMedia === "function"

function subscribe(cb: () => void): () => void {
  if (!hasMatchMedia()) return () => {}
  const mql = window.matchMedia(QUERY)
  mql.addEventListener("change", cb)
  return () => mql.removeEventListener("change", cb)
}

// The media query, not innerWidth: on a phone a page wider than the screen
// widens innerWidth, while the query keeps following the screen.
function getSnapshot(): boolean {
  return hasMatchMedia()
    ? window.matchMedia(QUERY).matches
    : window.innerWidth < MOBILE_BREAKPOINT
}

function getServerSnapshot(): boolean {
  return false
}

export function useIsMobile(): boolean {
  return React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
