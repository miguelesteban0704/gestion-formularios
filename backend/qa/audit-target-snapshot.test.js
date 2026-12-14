import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  accessUrlSnapshot,
  applyTargetSnapshot,
  categorySnapshot,
  entitySnapshot,
  formSnapshot,
  hasHumanTarget,
  userSnapshot,
} from "../utils/auditTarget.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

// ── Snapshots puros: nombre/correo legibles junto al ID ───────────────────

test("userSnapshot conserva nombre y correo del usuario (crear/eliminar)", () => {
  assert.deepEqual(
    userSnapshot({ name: "Ana Pérez", email: "ana@ejemplo.cu", username: "ana", role: "form_creator" }),
    { userName: "Ana Pérez", userEmail: "ana@ejemplo.cu", username: "ana", userRole: "form_creator" },
  );
  // Sin nombre de acceso no se inventa ninguno.
  assert.deepEqual(userSnapshot({ name: "Ana", email: "a@b.cu" }), {
    userName: "Ana",
    userEmail: "a@b.cu",
  });
});

test("snapshot por tipo: entidad, categoría, URL de acceso y formulario", () => {
  assert.deepEqual(entitySnapshot({ name: "Ministerio X", code: "min-x" }), {
    entityName: "Ministerio X",
    entityCode: "min-x",
  });
  assert.deepEqual(categorySnapshot({ name_es: "Salud", code: "salud" }), {
    categoryName: "Salud",
    categoryCode: "salud",
  });
  assert.deepEqual(
    accessUrlSnapshot({ slug: "abc123", entityName: "Ministerio X", role: "form_creator" }),
    { accessUrlSlug: "abc123", entityName: "Ministerio X", role: "form_creator" },
  );
  assert.deepEqual(formSnapshot({ title: "Satisfacción 2026" }), { formTitle: "Satisfacción 2026" });
});

test("applyTargetSnapshot solo rellena huecos: nunca pisa el snapshot capturado al eliminar", () => {
  const captured = { userName: "Usuario Borrado", userEmail: "borrado@ejemplo.cu" };
  const later = { userName: "Otro nombre", userEmail: "otro@ejemplo.cu", entityName: "Entidad Y" };
  assert.deepEqual(applyTargetSnapshot(captured, later), {
    userName: "Usuario Borrado",
    userEmail: "borrado@ejemplo.cu",
    entityName: "Entidad Y",
  });
  assert.deepEqual(applyTargetSnapshot({ entityId: "u-1" }, null), { entityId: "u-1" });
});

test("hasHumanTarget reconoce el nombre legible por tipo de objeto", () => {
  assert.equal(hasHumanTarget("user", { userName: "Ana" }), true);
  assert.equal(hasHumanTarget("user", { userEmail: "a@b.cu" }), true);
  assert.equal(hasHumanTarget("user", { entityId: "u-1", role: "form_creator" }), false);
  assert.equal(hasHumanTarget("entity", { entityName: "Ministerio X" }), true);
  assert.equal(hasHumanTarget("entity", { name: "Ministerio X" }), true);
  assert.equal(hasHumanTarget("form", { formTitle: "Encuesta" }), true);
  assert.equal(hasHumanTarget("category", { categoryName: "Salud" }), true);
  assert.equal(hasHumanTarget("category", { name_es: "Salud" }), true);
  assert.equal(hasHumanTarget("access_url", { accessUrlSlug: "abc" }), true);
  assert.equal(hasHumanTarget("settings", {}), false);
});

// ── Cableado: el snapshot se captura ANTES de borrar y el repo enriquece ──

test("eliminar usuario captura el snapshot antes del DELETE (super y entidad)", () => {
  const admin = read("../controllers/admin.controller.js");
  const remove = admin.slice(admin.indexOf("export const removeUser"), admin.indexOf("// Reenvía"));
  assert.ok(remove.indexOf("userSnapshot(target)") < remove.indexOf("deleteUser(target._id)"), "snapshot antes de borrar");
  assert.match(remove, /\.\.\.snapshot/);

  const entityAdmin = read("../controllers/entityAdmin.controller.js");
  const removeE = entityAdmin.slice(entityAdmin.indexOf("export const removeUser"), admin.indexOf("export const removeUser") === -1 ? undefined : entityAdmin.indexOf("// Reenvía el correo de bienvenida/activación a un creador"));
  assert.ok(removeE.indexOf("userSnapshot(target)") < removeE.indexOf("deleteUser(target._id)"));
});

test("eliminar entidad/categoría/URL captura el nombre antes del DELETE", () => {
  const admin = read("../controllers/admin.controller.js");
  const delEntity = admin.slice(admin.indexOf("export const deleteEntity"), admin.indexOf("// ── Categorías"));
  assert.ok(delEntity.indexOf("findEntityById") < delEntity.indexOf("deleteEntity(req.params.id)"));
  assert.match(delEntity, /entitySnapshot\(before\)/);

  const delCategory = admin.slice(admin.indexOf("export const deleteCategory"), admin.indexOf("// ── URLs de acceso"));
  assert.ok(delCategory.indexOf("SELECT * FROM form_categories") < delCategory.indexOf("DELETE FROM form_categories"));
  assert.match(delCategory, /\.\.\.categorySnapshot\(beforeRows\[0\]\)/);

  const delUrl = admin.slice(admin.indexOf("export const deleteAccessUrl"), admin.indexOf("/**\n * Resolver público"));
  assert.ok(delUrl.indexOf("findAccessUrlById") < delUrl.indexOf("deleteAccessUrl(req.params.id)"));
  assert.match(delUrl, /accessUrlSnapshot\(before\)/);
});

test("crear usuario guarda nombre y correo en el detalle (localAuth y entityAdmin)", () => {
  const local = read("../controllers/localAuth.controller.js");
  assert.match(local, /\.\.\.userSnapshot\(user\)/);
  const entityAdmin = read("../controllers/entityAdmin.controller.js");
  assert.match(entityAdmin, /\.\.\.userSnapshot\(user\)/);
});

test("el repo enriquece escritura y listado con el objeto actual si falta el nombre", () => {
  const repo = read("../repositories/audit.repo.js");
  // Escritura: enriquece antes de insertar y de emitir por SSE.
  assert.match(repo, /enrichDetails/);
  assert.match(repo, /fetchTargetSnapshots/);
  // Listado: batch por tipo para registros antiguos cuyo objeto aún existe.
  assert.match(repo, /enrichLogDetails/);
  assert.match(repo, /ANY\(\$1/);
});
