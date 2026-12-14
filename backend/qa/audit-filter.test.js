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
const auditHook = readFileSync(
  new URL("../../frontend/AIFormBuilder/src/hooks/useRealtimeAudit.js", import.meta.url),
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

test("el evento SSE lleva el actor resuelto (nombre y correo) como el listado", () => {
  // Sin este enriquecimiento, la fila que entra en vivo se pinta «Usuario no
  // identificado / Sistema» hasta la próxima carga (el listado sí trae
  // actor_name/actor_email del JOIN a users).
  assert.match(repo, /SELECT name, email FROM users WHERE id = \$1/);
  assert.match(repo, /actorName,\s+actorEmail,/);
  assert.match(repo, /u\.name AS actor_name, u\.email AS actor_email/);
});

test("Reconectar reabre el SSE y recarga la tabla completa (load), no solo la conexión", () => {
  assert.match(auditPage, /const handleReconnect = useCallback\(async \(\) => \{\s*reconnect\(\);\s*await load\(\);/);
  assert.match(auditPage, /onReconnect=\{handleReconnect\}/);
  assert.ok(!/onReconnect=\{reconnect\}/.test(auditPage), "el botón ya no se limita a reabrir el SSE");
  // Y la página entera no se recarga: la resincronización es solo de datos.
  assert.ok(!/window\.location\.reload|location\.reload\(\)/.test(auditPage));
});

test("reconectar el hook cierra la conexión anterior antes de abrir la nueva", () => {
  const cierre = auditHook.indexOf("esRef.current.close()");
  const apertura = auditHook.indexOf("new EventSource(url)");
  assert.ok(cierre > -1 && apertura > -1 && cierre < apertura, "primero se cierra, luego se abre");
});
