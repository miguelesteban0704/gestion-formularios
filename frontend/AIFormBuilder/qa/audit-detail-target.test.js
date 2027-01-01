import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  formatDetail,
  getAuditChanges,
  getAuditTarget,
  isAuditCreation,
  isAuditModification,
} from "../src/lib/auditFormat.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const auditPage = read("../src/pages/admin/Audit.jsx");
const languageContext = read("../src/contexts/LanguageContext.jsx");

const translations = {
  en: {
    auditVerbCreate: "Created",
    auditVerbDelete: "Deleted",
    auditVerbEdit: "Edited",
    auditVerbExecute: "Executed",
    auditVerbManage: "Managed",
    auditObjectUser: "user",
    auditObjectEntity: "entity",
    auditObjectForm: "form",
    auditObjectCategory: "category",
    auditObjectAccessUrl: "access URL",
    auditArticleUser: "the",
    auditArticleEntity: "the",
    auditArticleForm: "the",
    auditArticleCategory: "the",
    auditArticleAccessUrl: "the",
    auditDetailArticleUser: "the user",
    auditDetailArticleEntity: "the entity",
    auditDetailArticleForm: "the form",
    auditDetailArticleCategory: "the category",
    auditDetailArticleAccessUrl: "the access URL",
    auditUnknownRole: "Unknown role",
    roleSuper: "Superadmin",
    roleEntity: "Entity manager",
    roleCreator: "Form manager",
    auditRolePrefix: (r) => `Role: ${r}`,
  },
  es: {
    auditVerbCreate: "Creó",
    auditVerbDelete: "Eliminó",
    auditVerbEdit: "Editó",
    auditVerbExecute: "Ejecutó",
    auditVerbManage: "Gestionó",
    auditObjectUser: "usuario",
    auditObjectEntity: "entidad",
    auditObjectForm: "formulario",
    auditObjectCategory: "categoría",
    auditObjectAccessUrl: "URL de acceso",
    auditArticleUser: "el",
    auditArticleEntity: "la",
    auditArticleForm: "el",
    auditArticleCategory: "la",
    auditArticleAccessUrl: "la",
    auditDetailArticleUser: "el usuario",
    auditDetailArticleEntity: "la entidad",
    auditDetailArticleForm: "el formulario",
    auditDetailArticleCategory: "la categoría",
    auditDetailArticleAccessUrl: "la URL de acceso",
    auditUnknownRole: "Rol no identificado",
    roleSuper: "Superadmin",
    roleEntity: "Gestor de Entidad",
    roleCreator: "Gestor de Formularios",
    auditRolePrefix: (r) => `Rol: ${r}`,
  },
};
const rt = (lang) => (key, ...args) => {
  const v = translations[lang][key] ?? key;
  return typeof v === "function" ? v(...args) : v;
};

// ── Objetivo legible por tipo (nunca el ID si hay nombre/correo) ───────────

test("usuario creado/eliminado: el resumen nombra a la persona, no su ID", () => {
  const created = {
    action: "user.create",
    entityType: "user",
    entityId: "9b8a7c6d-1111-2222-3333-444455556666",
    details: {
      entityType: "user",
      entityId: "9b8a7c6d-1111-2222-3333-444455556666",
      userName: "Ana Pérez",
      userEmail: "ana@ejemplo.cu",
      userRole: "form_creator",
      role: "form_creator",
      accessUrlId: "url-1",
    },
  };
  assert.equal(formatDetail(created, rt("es")).summary, "Creó el usuario «Ana Pérez»");
  const target = getAuditTarget(created, rt("es"));
  assert.equal(target.name, "Ana Pérez");
  assert.match(target.secondary, /ana@ejemplo\.cu/);
  assert.match(target.secondary, /Gestor de Formularios/);

  const deleted = { ...created, action: "user.delete", details: { ...created.details } };
  assert.equal(formatDetail(deleted, rt("es")).summary, "Eliminó el usuario «Ana Pérez»");
  assert.equal(formatDetail(deleted, rt("en")).summary, "Deleted the user «Ana Pérez»");
});

test("sin snapshot (registro antiguo de un usuario ya borrado) cae al ID corto", () => {
  const old = {
    action: "user.delete",
    entityType: "user",
    entityId: "9b8a7c6d-1111-2222-3333-444455556666",
    details: { entityType: "user", entityId: "9b8a7c6d-1111-2222-3333-444455556666" },
  };
  assert.equal(getAuditTarget(old, rt("es")).name, null);
  assert.match(formatDetail(old, rt("es")).summary, /\(ID: 9b8a7c6d…\)/);
});

test("categoría y URL de acceso se resuelven por su nombre/slug, no por el ID", () => {
  const cat = {
    action: "category.delete",
    entityType: "category",
    entityId: "cat-1",
    details: { categoryName: "Salud", categoryCode: "salud" },
  };
  assert.equal(getAuditTarget(cat, rt("es")).name, "Salud");
  assert.match(getAuditTarget(cat, rt("es")).secondary, /salud/);
  assert.equal(formatDetail(cat, rt("es")).summary, "Eliminó la categoría «Salud»");

  const url = {
    action: "access_url.create",
    entityType: "access_url",
    entityId: "url-9",
    details: { accessUrlSlug: "portal-x7k2", entityName: "Ministerio X", role: "form_creator" },
  };
  assert.equal(getAuditTarget(url, rt("es")).name, "portal-x7k2");
  assert.match(getAuditTarget(url, rt("es")).secondary, /Ministerio X/);
});

test("el correo solo es el titular cuando no hay nombre de la persona", () => {
  const log = {
    action: "user.create",
    entityType: "user",
    entityId: "u-2",
    details: { userEmail: "solo@ejemplo.cu" },
  };
  assert.equal(getAuditTarget(log, rt("es")).name, "solo@ejemplo.cu");
  assert.equal(formatDetail(log, rt("es")).summary, "Creó el usuario «solo@ejemplo.cu»");
});

// ── La tabla: el botón Detalle existe en TODOS los registros ───────────────

test("la fila siempre pinta el botón Detalle (aunque details venga vacío)", () => {
  const row = auditPage.slice(auditPage.indexOf("function AuditRow"));
  assert.ok(!/\{raw && \(/.test(row), "AuditRow ya no condiciona el botón a que haya details");
  assert.match(row, /onClick=\{\(\) => onOpenDetail\(log\)\}/);
  assert.match(row, /auditDetail/);
});

test("el modal muestra nombre + contexto + ID siempre copiable del objeto", () => {
  assert.match(auditPage, /getAuditTarget\(safeLog, rt\)/);
  // La fila del ID ya no se oculta cuando hay nombre.
  assert.ok(!/entityId && !targetName/.test(auditPage));
  assert.match(auditPage, /safeLog\.entityId/);
  // Sin campos extra, el detalle lo dice en vez de dejar un hueco.
  assert.match(auditPage, /Sin campos adicionales/);
  // Etiquetas humanas para los campos técnicos (incl. entityId, que puede cambiar en el diff).
  assert.match(auditPage, /DETAIL_FIELD_LABELS/);
  assert.match(auditPage, /detailFieldLabel/);
  assert.match(auditPage, /entityId: L\("Entidad \(ID\)", "Entity \(ID\)"\)/);
});

// ── Títulos localizados y antes/después de una modificación ─────────────────

test("los tres títulos de la sección de detalles viven en LanguageContext (ES/EN)", () => {
  for (const [key, es, en] of [
    ["auditDetailFieldsTitle", "Campos del detalle", "Detail fields"],
    ["auditDetailModifiedTitle", "Detalles del elemento modificado", "Modified element details"],
    ["auditDetailCreatedTitle", "Detalles del elemento nuevo", "New element details"],
    ["auditDetailChangedField", "Campo", "Field"],
    ["auditDetailBefore", "Antes", "Before"],
    ["auditDetailAfter", "Después", "After"],
    [
      "auditDetailNoChanges",
      "No se registraron diferencias de antes y después para esta modificación.",
      "No before/after differences were recorded for this modification.",
    ],
  ]) {
    assert.ok(languageContext.includes(`${key}: "${es}"`), `${key} debe existir en español`);
    assert.ok(languageContext.includes(`${key}: "${en}"`), `${key} debe existir en inglés`);
  }
  assert.doesNotMatch(auditPage, /L\("Campos del detalle", "Detail fields"\)/);
  assert.match(auditPage, /"auditDetailModifiedTitle"/);
  assert.match(auditPage, /"auditDetailCreatedTitle"/);
  assert.match(auditPage, /"auditDetailFieldsTitle"/);
  assert.match(auditPage, /const detailTitle = t\(/);
});

test("isAuditCreation / isAuditModification distinguen altas de cambios", () => {
  for (const action of ["user.create", "entity.create", "category.create", "form.create_from_template", "access_url.create"]) {
    assert.equal(isAuditCreation(action), true, action);
    assert.equal(isAuditModification(action), false, action);
  }
  for (const action of [
    "user.update", "entity.update", "category.update", "access_url.toggle",
    "access_url.regenerate", "form.visibility.changed", "form.publish",
  ]) {
    assert.equal(isAuditModification(action), true, action);
    assert.equal(isAuditCreation(action), false, action);
  }
  assert.equal(isAuditCreation("user.delete"), false);
  assert.equal(isAuditModification("user.delete"), false);
});

test("getAuditChanges devuelve solo los campos cambiados y tolera registros antiguos", () => {
  assert.equal(getAuditChanges({ details: { userName: "Ana" } }), null);
  assert.equal(getAuditChanges({ details: { changes: { before: { name: "Ana" }, after: { name: "Ana" } } } }), null);
  const diff = getAuditChanges({
    details: {
      changes: {
        before: { name: "Ana Pérez", role: "form_creator", isActive: true },
        after: { name: "Ana Gómez", role: "form_creator", isActive: false },
      },
    },
  });
  assert.deepEqual(diff.rows, [
    { key: "name", before: "Ana Pérez", after: "Ana Gómez" },
    { key: "isActive", before: true, after: false },
  ]);
  // El resumen y el JSON técnico siguen funcionando con `changes` presente.
  const detail = formatDetail({
    action: "user.update",
    entityType: "user",
    entityId: "u1",
    details: { userName: "Ana Gómez", ...{ changes: diff } },
  }, (key) => ({ auditActionUserUpdate: [key] })[key] || key);
  assert.match(detail.summary, /Ana Gómez/);
  assert.match(detail.raw, /"changes"/);
});

test("el modal monta la tabla real <table> en TODA modificación y <dl> solo fuera de ellas", () => {
  assert.match(auditPage, /modified \? \(/);
  assert.ok(!auditPage.includes("hasBeforeAfter"), "la tabla ya no depende de que el registro traiga changes");
  assert.match(auditPage, /<AuditChangesTable/);
  assert.match(auditPage, /export function AuditChangesTable/);
  assert.match(auditPage, /<table className="adt-diff-table">/);
  assert.match(auditPage, /<thead>/);
  assert.match(auditPage, /<tbody>/);
  assert.match(auditPage, /scope="col"/);
  assert.match(auditPage, /scope="row"/);
  assert.match(auditPage, /adt-diff-before/);
  assert.match(auditPage, /adt-diff-after/);
  assert.match(auditPage, /t\("auditDetailChangedField"\)/);
  assert.match(auditPage, /t\("auditDetailBefore"\)/);
  assert.match(auditPage, /t\("auditDetailAfter"\)/);
  assert.match(auditPage, /t\("auditDetailNoChanges"\)/);
  assert.match(auditPage, /f\.path === "changes" \|\| f\.path\.startsWith\("changes\."\)/);
  // Los valores del diff pasan por el mismo formateador humano (roles, booleanos, UUID…).
  assert.match(auditPage, /detailFieldLabel\(row\.key, L, action\)/);
  assert.match(auditPage, /<FieldValue value=\{row\.before\}/);
  assert.match(auditPage, /<FieldValue value=\{row\.after\}/);
  assert.match(auditPage, /visibility: L\("Visibilidad", "Visibility"\)/);
  // La tabla no usa <dl> ni oculta la cabecera en móvil.
  const tableComponent = auditPage.slice(
    auditPage.indexOf("export function AuditChangesTable"),
    auditPage.indexOf("function CopyBtn"),
  );
  assert.ok(!tableComponent.includes("<dl"), "AuditChangesTable no renderiza una lista <dl>");
  assert.ok(!auditPage.includes("adt-diff-head{display:none}"), "el thead no se oculta en móvil");
  assert.ok(!auditPage.includes("adt-diff-tag"), "ya no hay etiquetas sueltas por tarjeta móvil");
  // Creaciones y acciones no modificativas conservan su lista clave/valor.
  assert.ok(auditPage.includes('<dl className="adt-kv">'), "el <dl> sigue disponible para !modified");
});
