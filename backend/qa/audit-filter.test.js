import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildAuditWhere, normalizeAuditGroup } from "../utils/auditFilter.js";

const repo = readFileSync(new URL("../repositories/audit.repo.js", import.meta.url), "utf8");
const controller = readFileSync(new URL("../controllers/admin.controller.js", import.meta.url), "utf8");
const auditPage = readFileSync(
  new URL("../../frontend/AIFormBuilder/src/pages/admin/Audit.jsx", import.meta.url),
  "utf8",
);

test("group filtra por prefijo de acción con starts_with (no igualdad exacta)", () => {
  assert.deepEqual(buildAuditWhere({ group: "user" }), {
    where: ["starts_with(l.action, $1)"],
    params: ["user."],
  });
  assert.deepEqual(buildAuditWhere({ group: "entity" }).params, ["entity."]);
});

test("access_url usa starts_with: el _ no actúa como comodín de LIKE", () => {
  const { where, params } = buildAuditWhere({ group: "access_url" });
  assert.deepEqual(params, ["access_url."]);
  assert.match(where[0], /^starts_with\(l\.action, /);
  assert.ok(!where.join(" ").includes("LIKE"), "el prefijo no debe ir con LIKE");
});

test("sin grupo ni acción no hay filtro (vista «Todo»)", () => {
  assert.deepEqual(buildAuditWhere({}), { where: [], params: [] });
  assert.deepEqual(buildAuditWhere({ group: "", action: "" }), { where: [], params: [] });
});

test("action sin punto sigue siendo igualdad exacta (contrato histórico)", () => {
  assert.deepEqual(buildAuditWhere({ action: "user.create" }), {
    where: ["l.action = $1"],
    params: ["user.create"],
  });
});

test("el prefijo heredado action=user. también casa por starts_with", () => {
  // Lo que enviaba el frontend antes de existir `group`: con `=` no casaba
  // ninguna fila y todos los grupos de la página salían vacíos.
  assert.deepEqual(buildAuditWhere({ action: "user." }), {
    where: ["starts_with(l.action, $1)"],
    params: ["user."],
  });
});

test("actorId, group y action se combinan con placeholders correlativos", () => {
  const { where, params } = buildAuditWhere({
    actorId: "actor-1",
    group: "user",
    action: "user.update",
  });
  assert.deepEqual(where, [
    "l.actor_id = $1",
    "starts_with(l.action, $2)",
    "l.action = $3",
  ]);
  assert.deepEqual(params, ["actor-1", "user.", "user.update"]);
});

test("normalizeAuditGroup recorta, baja a minúsculas y acepta el punto final", () => {
  assert.equal(normalizeAuditGroup(" User "), "user");
  assert.equal(normalizeAuditGroup("entity."), "entity");
  assert.equal(normalizeAuditGroup("access_url"), "access_url");
  assert.equal(normalizeAuditGroup(""), "");
  assert.equal(normalizeAuditGroup("user; DROP TABLE audit_logs"), "");
  assert.equal(normalizeAuditGroup("us er"), "");
});

test("el controlador pasa group al repositorio y rechaza grupos imposibles", () => {
  assert.match(controller, /group: cleanGroup/);
  assert.match(controller, /Grupo no válido/);
  assert.match(repo, /buildAuditWhere\(\{ actorId, action, group \}\)/);
});

test("la página pide por group (no por action con punto) en carga y tras la purga", () => {
  assert.match(auditPage, /adminApi\.audit\(\{ group, limit: 200 \}\)/);
  assert.ok(
    !/action:\s*group \?/.test(auditPage),
    "Audit.jsx ya no debe enviar el grupo disfrazado de acción exacta",
  );
});

test("el evento SSE lleva el _id creado para deduplicar y anclar la fila", () => {
  assert.match(repo, /RETURNING id/);
  assert.match(repo, /_id: rows\[0\]\?\.id/);
});
