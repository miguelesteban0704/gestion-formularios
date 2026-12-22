const MIN_LOGOUT_TRANSITION_MS = 2_000;

export function remainingLogoutTransitionMs(startedAt, now = Date.now()) {
  return Math.max(0, MIN_LOGOUT_TRANSITION_MS - (now - startedAt));
}
