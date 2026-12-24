import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const entityUsers = read("../src/pages/entity-admin/EntityUsers.jsx");
const accessUrls = read("../src/pages/admin/AccessUrls.jsx");
const users = read("../src/pages/admin/Users.jsx");
const services = read("../src/services/index.js");
const serviceTypes = read("../src/services/index.d.ts");
const adminController = read("../../../backend/controllers/admin.controller.js");
const entityController = read("../../../backend/controllers/entityAdmin.controller.js");

function sourceOfBlock(source, marker, endMarker = "\n  };") {
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, `${marker} should exist`);
  const end = source.indexOf(endMarker, start);
  assert.notEqual(end, -1, `${marker} block should close`);
  return source.slice(start, end);
}

test("entity-admin resolves canonical URL conflicts without assigning an inactive URL", () => {
  const generate = sourceOfBlock(entityUsers, "const generateUrl =");

  assert.match(generate, /err\?\.details\?\.code === "access_url_exists"/);
  assert.match(generate, /existingUrl\.isActive/);
  assert.match(generate, /setValue\("accessUrlId", existingUrl\._id/);
  assert.match(generate, /existingUrl\.isActive[\s\S]*?rt\("accessUrlExists",\s*false\)/);
  assert.match(generate, /rt\("accessUrlExists",\s*true\)/);
  assert.match(generate, /entityAdminApi\.regenerateAccessUrl/);
  assert.match(generate, /rt\("accessUrlRegenerateWarn"\)/);
});

test("entity-admin can keep an inactive URL selected while editing", () => {
  const edit = sourceOfBlock(entityUsers, "const openEdit =");

  assert.match(edit, /accessUrlId:\s*target\.accessUrlId\s*\|\|\s*""/);
  assert.match(entityUsers, /accessUrlId:\s*values\.accessUrlId\s*\|\|\s*null/);
  assert.match(entityController, /if \(data\.accessUrlId && data\.accessUrlId !== target\.accessUrlId\)/);
  const list = sourceOfBlock(entityController, "export const listAccessUrls =", "// ── URL canónica");
  assert.doesNotMatch(list, /active:\s*true/);
});

test("super-admin can keep an inactive URL selected while editing", () => {
  const edit = sourceOfBlock(users, "const openEdit =");

  assert.match(edit, /accessUrlId:\s*user\.accessUrlId\s*\|\|\s*""/);
  assert.match(users, /accessUrlId:\s*values\.accessUrlId/);
  assert.match(adminController, /if \(pairChanged \|\| data\.accessUrlId !== target\.accessUrlId\)/);
  assert.doesNotMatch(users, /currentUserId=\{/);
});

test("super-admin URL management removes deletion and handles duplicate creates", () => {
  const create = sourceOfBlock(accessUrls, "const create =");

  assert.match(create, /err\?\.details\?\.code === "access_url_exists"/);
  assert.match(create, /existingUrl/);
  assert.match(create, /setEntityId/);
  assert.match(create, /setRole/);
  assert.match(create, /rt\("accessUrlExists"/);
  assert.doesNotMatch(accessUrls, /deleteAccessUrl|Eliminar URL/);
  assert.match(accessUrls, /sharedLabel=\{\(count\) => rt\("accessUrlShared", count\)\}/);
});

test("super-admin access URL rows receive their localized action label from the page", () => {
  const rowStart = accessUrls.indexOf("function AccessUrlRow(");
  assert.notEqual(rowStart, -1);
  const row = accessUrls.slice(rowStart);

  assert.match(
    accessUrls,
    /<AccessUrlRow[\s\S]*?actionsLabel=\{t\("urlsActionsOf",\s*\{\s*name:\s*u\.entityName\s*\|\|\s*t\("urlsThisUrl"\)\s*\}\)\}/,
  );
  assert.match(row, /actionsLabel,/);
  assert.match(row, /<FabSpeedDial label=\{actionsLabel\} actions=\{actions\}/);
  assert.doesNotMatch(row, /\bt\(/);
});

test("API exposes entity URL regeneration but no access URL deletion", () => {
  const adminApi = sourceOfBlock(services, "export const adminApi =", "\n//-------Gestión de Entidad");
  const entityApi = sourceOfBlock(services, "export const entityAdminApi =", "\n//-------URLs de acceso");
  const adminTypes = sourceOfBlock(serviceTypes, "export interface AdminApi {", "\n}\n\nexport interface EntityAdminApi");
  const entityTypes = sourceOfBlock(serviceTypes, "export interface EntityAdminApi {", "\n}\n\nexport interface AccessApi");

  assert.doesNotMatch(adminApi, /deleteAccessUrl/);
  assert.doesNotMatch(adminTypes, /deleteAccessUrl/);
  assert.match(entityApi, /regenerateAccessUrl:\s*\(id\)\s*=>\s*api\.post\(`\/entity-admin\/access-urls\/\$\{id\}\/regenerate`\)/);
  assert.match(entityTypes, /regenerateAccessUrl\(id: string\): Promise<ApiValue>/);
});

test("super-admin create and edit requests retain their selected access URL", () => {
  assert.match(users, /accessUrlId:\s*values\.accessUrlId/);
  assert.match(users, /accessUrlId:\s*user\.accessUrlId\s*\|\|\s*""/);
});
