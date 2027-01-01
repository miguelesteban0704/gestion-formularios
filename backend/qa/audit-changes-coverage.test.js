import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { auditChangesFor } from "../utils/auditChanges.js";
import { reconstructAuditChanges } from "../utils/auditReconstruct.js";

const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");

test("auditChangesFor('form') compara campos legibles y resume preguntas en questionsCount", () => {
  const before = {
    title: "Encuesta inicial",
    description: "Texto previo",
    status: "draft",
    visibility: "public",
    isFavorite: false,
    isArchived: false,
    entityId: "ent-1",
    questions: [{ id: "q1" }, { id: "q2" }],
    settings: { logo: "", primaryColor: "#111111" },
    theme: { color: "#111111" },
    password: "no-debe-salir",
  };
  const after = {
    title: "Encuesta final",
    description: "Texto previo",
    status: "published",
    visibility: "private",
    isFavorite: true,
    isArchived: true,
    entityId: "ent-2",
    questions: [{ id: "q1" }],
    settings: { logo: "/form-logos/f1.png?v=2", primaryColor: "#222222" },
    theme: { color: "#222222" },
    password: "otro",
  };
  const changes = auditChangesFor("form", before, after);
  assert.deepEqual(changes, {
    before: {
      title: "Encuesta inicial",
      status: "draft",
      visibility: "public",
      isFavorite: false,
      isArchived: false,
      entityId: "ent-1",
      questionsCount: 2,
    },
    after: {
      title: "Encuesta final",
      status: "published",
      visibility: "private",
      isFavorite: true,
      isArchived: true,
      entityId: "ent-2",
      questionsCount: 1,
      logo: "/form-logos/f1.png?v=2",
    },
  });
  const serialized = JSON.stringify(changes);
  assert.ok(!serialized.includes("primaryColor"), "no vuelca settings/theme");
  assert.ok(!serialized.includes("no-debe-salir"), "no filtra secretos");
});

test("auditChangesFor('form') acepta filas SQL en snake_case y devuelve null sin cambios", () => {
  const row = {
    title: "Igual",
    status: "draft",
    visibility: "public",
    is_favorite: true,
    is_archived: false,
    entity_id: "ent-1",
    questions: [],
    settings: { logo: "" },
  };
  assert.equal(auditChangesFor("form", row, { ...row }), null);
  assert.deepEqual(
    auditChangesFor("form", row, { ...row, is_favorite: false }),
    { before: { isFavorite: true }, after: { isFavorite: false } },
  );
});

test("reconstrucción histórica: un user.update que solo guardó role NO inventa borrados de name/email/username", () => {
  const history = [
    {
      id: "l-1",
      action: "user.update",
      entityType: "user",
      entityId: "u-1",
      details: { entityType: "user", entityId: "u-1", userName: "Ana", userEmail: "ana@ejemplo.cu", username: "ana", userRole: "form_creator" },
    },
    {
      id: "l-2",
      action: "user.update",
      entityType: "user",
      entityId: "u-1",
      details: { entityType: "user", entityId: "u-1", role: "entity_admin" },
    },
  ];
  const changes = reconstructAuditChanges(history[1], history);
  assert.deepEqual(changes, {
    before: { role: "form_creator" },
    after: { role: "entity_admin" },
  });
  assert.ok(!("name" in changes.before) && !("name" in changes.after));
  assert.ok(!("email" in changes.before) && !("username" in changes.before));

  // Si el rol tampoco cambió respecto al último conocido, no hay diff que inventar.
  const unchanged = {
    id: "l-3",
    action: "user.update",
    entityType: "user",
    entityId: "u-1",
    details: { entityType: "user", entityId: "u-1", role: "entity_admin" },
  };
  assert.equal(reconstructAuditChanges(unchanged, [...history, unchanged]), null);
});

test("reconstrucción histórica: access_url nunca toma details.entityId como ID de la entidad", () => {
  const urlId = "11111111-1111-4111-8111-111111111111";
  const history = [
    {
      id: "a-1",
      action: "access_url.create",
      entityType: "access_url",
      entityId: urlId,
      details: { entityType: "access_url", entityId: urlId, role: "entity_admin", isActive: true },
    },
    {
      id: "a-2",
      action: "access_url.toggle",
      entityType: "access_url",
      entityId: urlId,
      details: { entityType: "access_url", entityId: urlId, role: "entity_admin", isActive: false },
    },
  ];
  const changes = reconstructAuditChanges(history[1], history);
  assert.deepEqual(changes, {
    before: { isActive: true },
    after: { isActive: false },
  });
});

test("reconstrucción histórica: form.update antiguo recupera title real desde formTitle guardado", () => {
  const history = [
    {
      id: "f-1",
      action: "form.create",
      entityType: "form",
      entityId: "form-1",
      details: { entityType: "form", entityId: "form-1", formTitle: "Título A" },
    },
    {
      id: "f-2",
      action: "form.update",
      entityType: "form",
      entityId: "form-1",
      details: { entityType: "form", entityId: "form-1", formTitle: "Título B" },
    },
  ];
  assert.deepEqual(reconstructAuditChanges(history[1], history), {
    before: { title: "Título A" },
    after: { title: "Título B" },
  });
});

test("form.service.js captura changes en updateForm, setVisibility, setPublishState y setFormLogo", () => {
  const service = read("../services/form.service.js");
  assert.match(service, /import \{ auditChangesFor \} from "\.\.\/utils\/auditChanges\.js";/);

  const slice = (start, end) => service.slice(service.indexOf(start), service.indexOf(end, service.indexOf(start) + 1));
  const updateForm = slice("export async function updateForm(", "export async function setVisibility(");
  assert.match(updateForm, /auditChangesFor\("form", current, updated\)/);
  assert.match(updateForm, /"form\.update",\s*updated,\s*changes \? \{ changes \} : \{\}/);

  const setVisibility = slice("export async function setVisibility(", "export async function setFormLogo(");
  assert.match(setVisibility, /auditChangesFor\("form", current, updated\)/);
  assert.match(setVisibility, /from: current\.visibility/);
  assert.match(setVisibility, /\.\.\.\(changes \? \{ changes \} : \{\}\)/);

  const setPublishState = slice("export async function setPublishState(", "export async function duplicateForm(");
  assert.match(setPublishState, /auditChangesFor\("form", form, updatedForm\)/);
  assert.match(setPublishState, /published: Boolean\(shouldPublish\)/);
  assert.match(setPublishState, /status: updatedForm\.status/);
  assert.ok(!/withTransaction\(async \(client\) => \{\s*const form =/.test(setPublishState), "no sombrea `form` previo");
});

test("reconstrucción: form.publish antiguos encadenados no invierten status (usa `published`, no `status` previo)", () => {
  const history = [
    {
      id: "p-0",
      action: "form.update",
      entityType: "form",
      entityId: "form-pub",
      createdAt: "2026-11-01T09:00:00.000Z",
      details: { entityType: "form", entityId: "form-pub", formTitle: "Encuesta", status: "draft" },
    },
    {
      // En 405d358 `status` era el estado PREVIO (`form.status`), no el nuevo.
      id: "p-1",
      action: "form.publish",
      entityType: "form",
      entityId: "form-pub",
      createdAt: "2026-11-01T10:00:00.000Z",
      details: { entityType: "form", entityId: "form-pub", formTitle: "Encuesta", published: true, status: "draft" },
    },
    {
      id: "p-2",
      action: "form.publish",
      entityType: "form",
      entityId: "form-pub",
      createdAt: "2026-11-01T11:00:00.000Z",
      details: { entityType: "form", entityId: "form-pub", formTitle: "Encuesta", published: false, status: "published" },
    },
  ];

  assert.deepEqual(reconstructAuditChanges(history[1], history), {
    before: { status: "draft" },
    after: { status: "published" },
  });
  assert.deepEqual(reconstructAuditChanges(history[2], history), {
    before: { status: "published" },
    after: { status: "draft" },
  });
});

test("reconstrucción: el historial previo también lee changes.after (access_url.toggle nuevo sin isActive top-level)", () => {
  const urlId = "url-mixta";
  const history = [
    {
      id: "u-1",
      action: "access_url.toggle",
      entityType: "access_url",
      entityId: urlId,
      createdAt: "2026-12-30T10:00:00.000Z",
      details: {
        entityType: "access_url",
        entityId: urlId,
        changes: { before: { isActive: true }, after: { isActive: false } },
      },
    },
    {
      id: "u-2",
      action: "access_url.toggle",
      entityType: "access_url",
      entityId: urlId,
      createdAt: "2026-12-30T11:00:00.000Z",
      details: { entityType: "access_url", entityId: urlId, isActive: true },
    },
  ];
  assert.deepEqual(reconstructAuditChanges(history[1], history), {
    before: { isActive: false },
    after: { isActive: true },
  });
});

test("reconstrucción: un valor dejado vacío en un changes previo se conoce como vacío, no como valor viejo ni borrado falso", () => {
  const history = [
    {
      id: "d-1",
      action: "form.update",
      entityType: "form",
      entityId: "form-desc",
      createdAt: "2026-12-30T10:00:00.000Z",
      details: {
        entityType: "form",
        entityId: "form-desc",
        formTitle: "Encuesta",
        changes: { before: { description: "Descripción vieja" }, after: {} },
      },
    },
    {
      id: "d-2",
      action: "form.update",
      entityType: "form",
      entityId: "form-desc",
      createdAt: "2026-12-30T11:00:00.000Z",
      details: { entityType: "form", entityId: "form-desc", formTitle: "Encuesta", description: "Texto nuevo" },
    },
  ];
  const changes = reconstructAuditChanges(history[1], history);
  assert.deepEqual(changes, { before: {}, after: { description: "Texto nuevo" } });
  assert.equal("description" in changes.before, false);

  // Un registro previo sin `changes` ni `description` no inventa su valor previo.
  const sinPrevio = [
    { id: "x-1", action: "form.create", entityType: "form", entityId: "form-x", details: { formTitle: "Encuesta" } },
    history[1],
  ];
  assert.equal(reconstructAuditChanges(history[1], sinPrevio), null);
});

test("form.logo.delete guarda el logo quitado en changes y no inventa diffs en registros antiguos", () => {
  const beforeForm = { title: "Encuesta", settings: { logo: "/form-logos/form-1.png?v=100" } };
  const afterForm = { title: "Encuesta", settings: { logo: "" } };
  assert.deepEqual(auditChangesFor("form", beforeForm, afterForm), {
    before: { logo: "/form-logos/form-1.png?v=100" },
    after: {},
  });

  // Sustituir un logo .png por otro .png produce URLs distintas por `?v=`.
  assert.deepEqual(
    auditChangesFor(
      "form",
      beforeForm,
      { title: "Encuesta", settings: { logo: "/form-logos/form-1.png?v=200" } },
    ),
    {
      before: { logo: "/form-logos/form-1.png?v=100" },
      after: { logo: "/form-logos/form-1.png?v=200" },
    },
  );

  const service = read("../services/form.service.js");
  const start = service.indexOf("export async function clearFormLogo(");
  const clearSlice = service.slice(start, service.indexOf("export async function setPublishState(", start));
  assert.match(clearSlice, /auditChangesFor\("form", form, cleared\)/);
  assert.match(clearSlice, /"form\.logo\.delete", cleared, \{\s*\.\.\.\(changes \? \{ changes \} : \{\}\)/);

  // Antiguos `form.logo.delete` no guardaban el logo: mensaje honesto, sin diff inventado.
  const oldHistory = [
    { id: "lg-0", action: "form.logo.update", entityType: "form", entityId: "form-1", details: { formTitle: "Encuesta" } },
    { id: "lg-1", action: "form.logo.delete", entityType: "form", entityId: "form-1", details: { formTitle: "Encuesta" } },
  ];
  assert.equal(reconstructAuditChanges(oldHistory[1], oldHistory), null);
});
