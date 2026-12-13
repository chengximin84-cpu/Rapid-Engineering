/**
 * Whether the desktop app's window shows a server other than this computer's own, such as one added in the Server menu.
 * The preload decides it from the page's own origin against this app's server, the same rule that decides which bridge a
 * page gets, so it holds before anything loads. False in a browser, on this computer's page and in older desktop builds.
 */
export function desktopShowsOtherServer(): boolean {
  return typeof window !== "undefined" && window.ogb?.app?.ownPage === false;
}

/** That server's address; null when the desktop app shows its own local server. */
export function useOtherServerName(enabled = true): string | null {
  const other = enabled && desktopShowsOtherServer();
  return other ? window.location.host : null;
}
