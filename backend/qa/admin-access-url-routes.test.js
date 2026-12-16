import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const controller = read("../controllers/admin.controller.js");
const routes = read("../routes/admin.routes.js");
const repo = read("../repositories/accessUrl.repo.js");

function section(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  assert.notEqual(start, -1, `${startMarker} should exist`);
  const end = source.indexOf(endMarker, start + startMarker.length);
  assert.notEqual(end, -1, `${endMarker} should follow ${startMarker}`);
  return source.slice(start, end);
}

test("super-admin creation uses ensureAccessUrl and audits only successful creates", () => {
  const create = section(
    controller,
    "export const createAccessUrl =",
    "export const toggleAccessUrl =",
  );
  const ensureIndex = create.indexOf("ensureAccessUrl({ ...data, createdBy: req.user._id })");
  const auditIndex = create.indexOf('auditNow(req, "access_url.create"');

  assert.ok(ensureIndex >= 0, "creation must use the canonical service");
  assert.ok(auditIndex > ensureIndex, "audit only after ensureAccessUrl succeeds");
  assert.equal(/buildAccessUrl/.test(controller), false);
});

test("access URLs cannot be deleted from the controller, repository or route", () => {
  assert.equal(/export const deleteAccessUrl\s*=/.test(controller), false);
  assert.equal(/export async function deleteAccessUrl\s*\(/.test(repo), false);
  assert.equal(/router\.delete\(["']\/access-urls\/:id["']/.test(routes), false);
});

test("super-admin can still regenerate in place and audit both slugs", () => {
  const start = controller.indexOf("export const regenerateAccessUrl =");
  const end = controller.indexOf("\nexport const ", start + 1);
  assert.notEqual(start, -1, "regenerateAccessUrl should exist");
  assert.notEqual(end, -1, "regenerateAccessUrl should be followed by another export");
  const regenerate = controller.slice(start, end);

  assert.ok(/accessUrlRepo\.updateAccessUrl\(current\._id, \{ slug, context, isActive: true \}\)/.test(regenerate));
  assert.ok(/auditNow\(req, "access_url\.regenerate"/.test(regenerate));
  assert.ok(/\.\.\.accessUrlSnapshot\(current\)/.test(regenerate));
  assert.ok(/newAccessUrlSlug:\s*url\.slug/.test(regenerate));
  assert.ok(/router\.post\(["']\/access-urls\/:id\/regenerate["']/.test(routes));
});
