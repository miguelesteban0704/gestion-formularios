import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const controller = read("../controllers/entityAdmin.controller.js");
const routes = read("../routes/entityAdmin.routes.js");
const registrationProbe = read("./entity-admin-registration-probe.js");
const welcomeProbe = read("./welcome-mail-probe.js");

function sourceOfFunction(source, functionStart) {
  const start = source.indexOf(functionStart);
  assert.notEqual(start, -1, `${functionStart} should be defined`);
  const end = source.indexOf("\n});", start);
  assert.notEqual(end, -1, `${functionStart} should close`);
  return source.slice(start, end + 4);
}

test("entity-admin creates the shared canonical creator URL", () => {
  const create = sourceOfFunction(controller, "export const createAccessUrl =");

  assert.match(
    create,
    /ensureAccessUrl\(\{\s*entityId,\s*role:\s*ROLES\.CREATOR,\s*createdBy:\s*req\.user\._id,?\s*\},\s*client\)/,
  );
  assert.doesNotMatch(create, /randomAccessSlug\(\)/);
});

test("entity-admin can regenerate only its entity's creator URL", () => {
  const regenerate = sourceOfFunction(controller, "export const regenerateAccessUrl =");

  assert.match(regenerate, /requireEntity\(req\)/);
  assert.match(regenerate, /current\.entityId !== entityId/);
  assert.match(regenerate, /current\.role !== ROLES\.CREATOR/);
  assert.match(regenerate, /randomAccessSlug\(\)/);
  assert.match(regenerate, /sealAccessContext\(/);
  assert.match(regenerate, /auditNow\(req,\s*"access_url\.regenerate"/);
  assert.match(regenerate, /newAccessUrlSlug:\s*updated\.slug/);
  assert.match(regenerate, /\.\.\.accessUrlSnapshot\(current\)/);
  assert.match(routes, /router\.post\(["']\/access-urls\/:id\/regenerate["'],\s*entityAdmin\.regenerateAccessUrl\)/);
});

test("entity-admin validates only newly selected access URLs", () => {
  const update = sourceOfFunction(controller, "export const updateUser =");

  assert.match(
    update,
    /if \(data\.accessUrlId && data\.accessUrlId !== target\.accessUrlId\) \{\s*await assertAccessUrlFor/,
  );
});

test("the integration probes verify canonical creation, shared use and scoped regeneration", () => {
  assert.match(welcomeProbe, /ensureAccessUrl/);
  assert.match(welcomeProbe, /access_url_exists/);
  assert.match(welcomeProbe, /sharedUser\.accessUrlId,\s*accessUrl\._id/);

  assert.match(registrationProbe, /ensureAccessUrl/);
  assert.match(registrationProbe, /\/entity-admin\/access-urls/);
  assert.match(registrationProbe, /details\?\.code,\s*"access_url_exists"/);
  assert.match(registrationProbe, /regeneratedEntityCreatorUrl\._id,\s*entityCreatorUrl\._id/);
  assert.match(registrationProbe, /outsideScopeRegeneration\.status,\s*404/);
});
