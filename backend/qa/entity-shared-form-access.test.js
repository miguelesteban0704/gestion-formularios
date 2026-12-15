import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { canDeleteForm, canViewForm, canWriteForm } from "../services/form.service.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
const formService = read("../services/form.service.js");
const formRepo = read("../repositories/form.repo.js");

// Regla pedida: los gestores de formularios (form_creator) de la MISMA
// entidad acceden y modifican TODOS los formularios de esa entidad, sean de
// quien sean; eliminar es solo del autor del formulario. Lo propio se conserva
// siempre (aunque el formulario no tenga entidad o sea de otra época).
const creatorA = { _id: "user-a", role: "form_creator", entityId: "entity-1" };
const creatorB = { _id: "user-b", role: "form_creator", entityId: "entity-1" };
const creatorOther = { _id: "user-c", role: "form_creator", entityId: "entity-2" };
const creatorNoEntity = { _id: "user-d", role: "form_creator", entityId: null };
const entityAdmin = { _id: "admin-1", role: "entity_admin", entityId: "entity-1" };
const superAdmin = { _id: "root", role: "super_admin", entityId: null };

const formOfB = { owner: "user-b", entityId: "entity-1", visibility: "public" };
const formOfAOtherEntity = { owner: "user-a", entityId: "entity-2", visibility: "private" };
const formOfCOtherEntity = { owner: "user-c", entityId: "entity-2", visibility: "public" };
const orphanOfB = { owner: "user-b", entityId: null, visibility: "public" };
const orphanOfD = { owner: "user-d", entityId: null, visibility: "public" };

test("mismo entidad: un gestor ve y modifica el formulario de su compañero", () => {
  assert.equal(canViewForm(creatorA, formOfB), true);
  assert.equal(canWriteForm(creatorA, formOfB), true);
});

test("el autor conserva ver, modificar y eliminar lo suyo (aunque sea de otra entidad)", () => {
  assert.equal(canViewForm(creatorA, formOfAOtherEntity), true);
  assert.equal(canWriteForm(creatorA, formOfAOtherEntity), true);
  assert.equal(canDeleteForm(creatorA, formOfAOtherEntity), true);
  assert.equal(canDeleteForm(creatorNoEntity, orphanOfD), true);
});

test("eliminar es SOLO del autor: el compañero de entidad no puede", () => {
  assert.equal(canDeleteForm(creatorA, formOfB), false);
  assert.equal(canDeleteForm(creatorB, formOfB), true);
});

test("otra entidad queda fuera: ni ver, ni modificar, ni eliminar", () => {
  assert.equal(canViewForm(creatorA, formOfCOtherEntity), false);
  assert.equal(canWriteForm(creatorA, formOfCOtherEntity), false);
  assert.equal(canDeleteForm(creatorA, formOfCOtherEntity), false);
});

test("los huérfanos (sin entidad) ajenos no se comparten por la regla de entidad", () => {
  assert.equal(canViewForm(creatorA, orphanOfB), false);
  assert.equal(canWriteForm(creatorA, orphanOfB), false);
  assert.equal(canViewForm(creatorNoEntity, orphanOfB), false);
  assert.equal(canWriteForm(creatorNoEntity, orphanOfD), true);
});

test("entity_admin mantiene ver/modificar en su entidad, pero eliminar sigue siendo del autor", () => {
  assert.equal(canViewForm(entityAdmin, formOfB), true);
  assert.equal(canWriteForm(entityAdmin, formOfB), true);
  assert.equal(canDeleteForm(entityAdmin, formOfB), false);
  assert.equal(canDeleteForm(entityAdmin, { owner: "admin-1", entityId: "entity-1" }), true);
  assert.equal(canDeleteForm(entityAdmin, formOfCOtherEntity), false);
});

test("super_admin: solo lectura, nunca escribe ni elimina", () => {
  assert.equal(canViewForm(superAdmin, formOfB), true);
  assert.equal(canWriteForm(superAdmin, formOfB), false);
  assert.equal(canDeleteForm(superAdmin, formOfB), false);
});

test("deleteForm exige autoría en el servicio (no basta poder escribir)", () => {
  assert.match(formService, /export async function deleteForm[\s\S]*?canDeleteForm\(actor, current\)/);
  assert.match(formService, /Solo el autor del formulario puede eliminarlo/);
  assert.doesNotMatch(
    formService.slice(formService.indexOf("export async function deleteForm")),
    /getWritableForm\(formId, actorOrId\)/,
  );
});

test("el listado del gestor es exactamente su acceso: su entidad o lo propio", () => {
  assert.match(
    formRepo,
    /actor\.role === "form_creator"[\s\S]*?where\.push\(`\(f\.entity_id = \$\$\{entParam\} OR f\.owner = \$\$\{ownerParam\}\)`\)/,
  );
  assert.match(
    formRepo,
    /actor\.role === "form_creator"[\s\S]*?where\.push\(`f\.owner = \$\$\{ownerParam\}`\)/,
  );
});
