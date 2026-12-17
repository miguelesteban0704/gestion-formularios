import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const helperPath = new URL("../utils/accessUrlCanonical.js", import.meta.url);
const helper = existsSync(helperPath) ? await import("../utils/accessUrlCanonical.js") : {};
const { chooseCanonicalUrl } = helper;
const candidate = (id, overrides = {}) => ({
  id,
  isActive: false,
  useCount: 0,
  assignedCount: 0,
  createdAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

test("exports chooseCanonicalUrl", () => {
  assert.equal(typeof chooseCanonicalUrl, "function");
});

test("prefers an active URL over an inactive URL with more assignments", {
  skip: typeof chooseCanonicalUrl !== "function",
}, () => {
  const active = candidate("active", { isActive: true, assignedCount: 2 });
  const inactive = candidate("inactive", { assignedCount: 9 });

  assert.equal(chooseCanonicalUrl([inactive, active]), active);
});

test("when all URLs are inactive, prefers the one with more assignments", {
  skip: typeof chooseCanonicalUrl !== "function",
}, () => {
  const lessAssigned = candidate("less", { assignedCount: 1 });
  const moreAssigned = candidate("more", { assignedCount: 3 });

  assert.equal(chooseCanonicalUrl([lessAssigned, moreAssigned]), moreAssigned);
});

test("among active URLs, prefers the one with more assignments", {
  skip: typeof chooseCanonicalUrl !== "function",
}, () => {
  const lessAssigned = candidate("less", { isActive: true, assignedCount: 1 });
  const moreAssigned = candidate("more", { isActive: true, assignedCount: 3 });

  assert.equal(chooseCanonicalUrl([lessAssigned, moreAssigned]), moreAssigned);
});

test("breaks assignment ties by higher use count", {
  skip: typeof chooseCanonicalUrl !== "function",
}, () => {
  const lessUsed = candidate("less", { isActive: true, assignedCount: 2, useCount: 4 });
  const moreUsed = candidate("more", { isActive: true, assignedCount: 2, useCount: 5 });

  assert.equal(chooseCanonicalUrl([lessUsed, moreUsed]), moreUsed);
});

test("breaks assignment and use ties by oldest creation time", {
  skip: typeof chooseCanonicalUrl !== "function",
}, () => {
  const newer = candidate("newer", {
    isActive: true,
    assignedCount: 2,
    useCount: 5,
    createdAt: "2026-01-02T00:00:00.000Z",
  });
  const older = candidate("older", {
    isActive: true,
    assignedCount: 2,
    useCount: 5,
    createdAt: "2026-01-01T00:00:00.000Z",
  });

  assert.equal(chooseCanonicalUrl([newer, older]), older);
});

test("breaks identical timestamps by lower id", {
  skip: typeof chooseCanonicalUrl !== "function",
}, () => {
  const higherId = candidate("b", { isActive: true, assignedCount: 2, useCount: 5 });
  const lowerId = candidate("a", { isActive: true, assignedCount: 2, useCount: 5 });

  assert.equal(chooseCanonicalUrl([higherId, lowerId]), lowerId);
});

test("returns null when there are no candidate URLs", {
  skip: typeof chooseCanonicalUrl !== "function",
}, () => {
  assert.equal(chooseCanonicalUrl([]), null);
});

test("repository exposes entity-role lookup and atomic insert", () => {
  const repo = readFileSync(new URL("../repositories/accessUrl.repo.js", import.meta.url), "utf8");

  assert.match(repo, /export async function findAccessUrlByEntityAndRole/);
  assert.match(repo, /u\.entity_id = \$1 AND u\.role = \$2/);
  assert.match(repo, /export async function insertAccessUrlIfAbsent/);
  assert.match(repo, /ON CONFLICT \(entity_id, role\) DO NOTHING\s+RETURNING \*/);
  assert.doesNotMatch(repo, /lo normal es una sola/i);
});

test("repository does not expose access URL deletion", () => {
  const repo = readFileSync(new URL("../repositories/accessUrl.repo.js", import.meta.url), "utf8");

  assert.equal(/export async function deleteAccessUrl\s*\(/.test(repo), false);
});
