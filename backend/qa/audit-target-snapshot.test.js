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
import { auditChangesFor, buildAuditChanges } from "../utils/auditChanges.js";
import { sanitizeAuditDetails } from "../utils/auditDetails.js";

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
  assert.ok(removeE.indexOf("userSnapshot(target)") < removeE.search(/deleteUser\(target\._id/));
});

test("eliminar entidad/categoría captura el nombre antes del DELETE", () => {
  const admin = read("../controllers/admin.controller.js");
  const delEntity = admin.slice(admin.indexOf("export const deleteEntity"), admin.indexOf("// ── Categorías"));
  assert.ok(delEntity.indexOf("findEntityById") < delEntity.indexOf("deleteEntity(req.params.id)"));
  assert.match(delEntity, /entitySnapshot\(before\)/);

  const delCategory = admin.slice(admin.indexOf("export const deleteCategory"), admin.indexOf("// ── URLs de acceso"));
  assert.ok(delCategory.indexOf("SELECT * FROM form_categories") < delCategory.indexOf("DELETE FROM form_categories"));
  assert.match(delCategory, /\.\.\.categorySnapshot\(beforeRows\[0\]\)/);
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

// ── Antes/después de una modificación ────────────────────────────────────────

test("buildAuditChanges guarda solo los campos que cambiaron, con before y after", () => {
  assert.deepEqual(
    buildAuditChanges(
      { name: "Ana Pérez", role: "form_creator", isActive: true },
      { name: "Ana Gómez", role: "form_creator", isActive: false },
      ["name", "role", "isActive"],
    ),
    { before: { name: "Ana Pérez", isActive: true }, after: { name: "Ana Gómez", isActive: false } },
  );
  assert.equal(
    buildAuditChanges({ name: "Ana" }, { name: "Ana" }, ["name"]),
    null,
    "sin cambios no se emite un diff vacío",
  );
  // Un campo vaciado aparece en before y ausente en after.
  assert.deepEqual(
    buildAuditChanges({ username: "mike" }, { username: null }, ["username"]),
    { before: { username: "mike" }, after: {} },
  );
});

test("auditChangesFor sanea por tipo y nunca incluye secretos ni metadatos", () => {
  const changes = auditChangesFor("user",
    { name: "Ana", email: "ana@ejemplo.cu", role: "form_creator", password_hash: "x", updatedAt: "a" },
    { name: "Ana", email: "nueva@ejemplo.cu", role: "entity_admin", password_hash: "y", updatedAt: "b" },
  );
  assert.deepEqual(changes, {
    before: { email: "ana@ejemplo.cu", role: "form_creator" },
    after: { email: "nueva@ejemplo.cu", role: "entity_admin" },
  });
  assert.deepEqual(
    auditChangesFor("category", { name_es: "Salud", is_active: true }, { name_es: "Salud", is_active: false }),
    { before: { isActive: true }, after: { isActive: false } },
    "categoría (snake_case SQL) resuelve isActive",
  );
  assert.deepEqual(
    auditChangesFor("access_url", { slug: "viejo-abc", isActive: true }, { slug: "nuevo-xyz", isActive: true }),
    { before: { slug: "viejo-abc" }, after: { slug: "nuevo-xyz" } },
  );
  assert.equal(auditChangesFor("settings", { a: 1 }, { a: 2 }), null);
});

test("sanitizeAuditDetails conserva el antes/después pero limpia claves sensibles dentro", () => {
  const clean = sanitizeAuditDetails({
    changes: {
      before: { email: "ana@ejemplo.cu", password: "no-debe-salir" },
      after: { email: "nueva@ejemplo.cu", passwordHash: "tampoco" },
    },
  });
  assert.deepEqual(clean, {
    changes: {
      before: { email: "ana@ejemplo.cu" },
      after: { email: "nueva@ejemplo.cu" },
    },
  });
});

test("las ediciones administrativas capturan el estado previo y auditan changes", () => {
  const admin = read("../controllers/admin.controller.js");
  const entityAdmin = read("../controllers/entityAdmin.controller.js");
  const section = (src, start, end) => {
    const from = src.indexOf(start);
    const to = end ? src.indexOf(end, from + start.length) : src.length;
    return src.slice(from, to);
  };

  const updateUser = section(admin, "export const updateUser", "export const removeUser");
  assert.match(updateUser, /auditChangesFor\("user", target, user\)/);
  assert.match(updateUser, /changes \? \{ changes \} : data/);

  const updateEntity = section(admin, "export const updateEntity", "export const deleteEntity");
  assert.ok(updateEntity.indexOf("findEntityById") < updateEntity.indexOf("updateEntity(req.params.id, data)"));
  assert.match(updateEntity, /auditChangesFor\("entity", before, entity\)/);

  const updateCategory = section(admin, "export const updateCategory", "export const deleteCategory");
  assert.ok(updateCategory.indexOf("SELECT \* FROM form_categories") < updateCategory.indexOf("UPDATE form_categories"));
  assert.match(updateCategory, /auditChangesFor\("category", beforeRows\[0\], rows\[0\]\)/);

  const toggle = section(admin, "export const toggleAccessUrl", "export const regenerateAccessUrl");
  assert.ok(toggle.indexOf("findAccessUrlById") < toggle.indexOf("updateAccessUrl"));
  assert.match(toggle, /auditChangesFor\("access_url", before, url\)/);

  const regenerate = section(admin, "export const regenerateAccessUrl", "export const resolveAccessUrl");
  assert.match(regenerate, /auditChangesFor\("access_url", current, url\)/);

  const entityUpdateUser = section(entityAdmin, "export const updateUser", "export const removeUser");
  assert.match(entityUpdateUser, /auditChangesFor\("user", target, updated\)/);
  const entityRegenerate = section(entityAdmin, "export const regenerateAccessUrl");
  assert.match(entityRegenerate, /auditChangesFor\("access_url", current, updated\)/);
});
