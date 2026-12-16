import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const service = read("../services/accessUrl.service.js");

function sourceOfFunction(source, functionStart) {
  const start = source.indexOf(functionStart);
  assert.notEqual(start, -1, `${functionStart} should be defined`);
  const end = source.indexOf("\n}", start);
  assert.notEqual(end, -1, `${functionStart} should close`);
  return source.slice(start, end + 2);
}

test("assertAccessUrlFor validates entity and role without exclusive assignment checks", () => {
  const assertion = sourceOfFunction(service, "export async function assertAccessUrlFor(");

  assert.equal(/findAccessUrlById/.test(assertion), true, "must look up the selected URL");
  assert.equal(/url\.isActive/.test(assertion), true, "must reject inactive URLs");
  assert.equal(/url\.role !== role/.test(assertion), true, "must match the requested role");
  assert.equal(/url\.entityId/.test(assertion), true, "must match the requested entity");
  assert.equal(
    /excludeUserId|assignedUsers|hasOtherAssignedUser|findUsersByAccessUrlId/.test(assertion),
    false,
    "sharing must not depend on how many users already use the URL",
  );
});

test("ensureAccessUrl uses the canonical lookup and conflict-safe insert", () => {
  const ensure = sourceOfFunction(service, "export async function ensureAccessUrl(");

  assert.equal(/findAccessUrlByEntityAndRole/.test(ensure), true, "must check the canonical row first");
  assert.equal(/insertAccessUrlIfAbsent/.test(ensure), true, "must insert through the unique-key upsert");
  assert.equal(/findEntityById/.test(ensure), true, "must validate the entity before creating");
  assert.equal(/randomAccessSlug\(\)/.test(ensure), true, "must create a fresh slug");
  assert.equal(/sealAccessContext\(/.test(ensure), true, "must seal the entity-role context");
  assert.equal(/ApiError\.conflict/.test(service), true, "existing URLs should produce a conflict");
  assert.equal(/code:\s*"access_url_exists"/.test(service), true, "conflict should have a stable code");
  assert.equal(/existingUrl/.test(service), true, "conflict should include the canonical URL");
  assert.equal(/isActive/.test(service), true, "conflict should expose the canonical URL's state");
});

test("account URL edits no longer pass an exclusion identity", () => {
  assert.equal(/excludeUserId\s*:/.test(read("../controllers/admin.controller.js")), false);
  assert.equal(/excludeUserId\s*:/.test(read("../controllers/entityAdmin.controller.js")), false);
});

test("editing a user with an unchanged access URL does not revalidate its active state", () => {
  const admin = read("../controllers/admin.controller.js");
  const update = sourceOfFunction(admin, "export const updateUser =");

  assert.ok(
    /if \(pairChanged \|\| data\.accessUrlId !== target\.accessUrlId\) \{\s*await assertAccessUrlFor/.test(update),
    "only changed URL/entity/role combinations should be validated",
  );
});

test("the door context does not expose a user identity", () => {
  const context = sourceOfFunction(service, "export async function getAccessUrlContext(");

  assert.equal(/findUserByAccessUrlId|user\s*:/.test(context), false);
});

test("the obsolete per-user URL assignment helper is removed", () => {
  assert.equal(existsSync(new URL("../utils/accessUrlAssignment.js", import.meta.url)), false);
});
