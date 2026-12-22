import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (relative) =>
  readFileSync(new URL(`../${relative}`, import.meta.url), "utf8");

const authContext = read("src/contexts/AuthContext.jsx");
const protectedRoute = read("src/layouts/ProtectedRoute.jsx");

test("logout keeps the handoff visible for two seconds before navigation", async () => {
  assert.match(authContext, /logoutStartedAt = Date\.now\(\)/);
  assert.equal(
    (authContext.match(/remainingLogoutTransitionMs\(logoutStartedAt\)/g) || []).length,
    2,
    "both account switching and final logout honor the minimum duration"
  );

  const { remainingLogoutTransitionMs } = await import("../src/lib/logoutTransition.js");
  assert.equal(remainingLogoutTransitionMs(1_000, 1_000), 2_000);
  assert.equal(remainingLogoutTransitionMs(1_000, 1_750), 1_250);
  assert.equal(remainingLogoutTransitionMs(1_000, 3_000), 0);
});

test("logout suppresses the duplicate loader while login keeps it", () => {
  assert.match(protectedRoute, /transition\.type === "logout" \? null : <PageLoader \/>/);
});
