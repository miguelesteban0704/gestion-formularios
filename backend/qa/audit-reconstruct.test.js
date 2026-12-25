import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { attachReconstructedChanges, reconstructAuditChanges } from "../utils/auditReconstruct.js";

const base = {
  action: "user.update",
  entityType: "user",
  entityId: "u-1",
  details: {
    entityType: "user",
    entityId: "u-1",
    userName: "Ana Gómez",
    userEmail: "ana@ejemplo.cu",
    username: "ana",
    userRole: "form_creator",
    accessUrlId: "url-1",
    scopeEntityId: "e-1",
  },
};

const previous = {
  id: "l-1",
  action: "user.update",
  entityType: "user",
  entityId: "u-1",
  details: {
    ...base.details,
    userName: "Ana Pérez",
    username: "ana.perez",
    userRole: "entity_admin",
  },
};

test("reconstruye antes/después de un user.update antiguo desde el historial", () => {
  const changes = reconstructAuditChanges(
    { ...base, id: "l-2", createdAt: "2026-12-24T18:00:00.000Z" },
    [
      { ...previous, createdAt: "2026-12-24T17:00:00.000Z" },
      { ...base, id: "l-2", createdAt: "2026-12-24T18:00:00.000Z" },
    ],
  );
  assert.deepEqual(changes, {
    before: { name: "Ana Pérez", username: "ana.perez", role: "entity_admin" },
    after: { name: "Ana Gómez", username: "ana", role: "form_creator" },
  });
  // `details.entityId` es el ID del usuario en logs antiguos: jamás se toma
  // como si fuera la entidad (que va en scopeEntityId).
  assert.ok(!("entityId" in changes.before) && !("entityId" in changes.after));
});

test("respeta los valores más recientes del historial y no inventa diferencias", () => {
  const history = [
    { ...previous, id: "l-0", createdAt: "2026-12-24T16:00:00.000Z", details: { ...previous.details, userName: "Ana Vieja" } },
    { ...previous, createdAt: "2026-12-24T17:00:00.000Z" },
    { ...base, id: "l-2", createdAt: "2026-12-24T18:00:00.000Z" },
  ];
  const changes = reconstructAuditChanges(history[2], history);
  assert.equal(changes.before.name, "Ana Pérez"); // la última conocida, no la más antigua
  assert.equal(reconstructAuditChanges({ ...base, id: "l-3" }, [
    ...history,
    { ...base, id: "l-3", createdAt: "2026-12-24T19:00:00.000Z" },
  ]), null);
});

test("un changes ya guardado por el controlador siempre manda", () => {
  const captured = { before: { name: "X" }, after: { name: "Y" } };
  assert.equal(
    reconstructAuditChanges(
      { ...base, details: { ...base.details, changes: captured } },
      [previous],
    ),
    captured,
  );
});

test("regeneración antigua y cambio de visibilidad reconstruyen el par sin historial", () => {
  const url = reconstructAuditChanges({
    action: "access_url.regenerate",
    entityType: "access_url",
    entityId: "url-1",
    details: { accessUrlSlug: "viejo-login", newAccessUrlSlug: "nuevo-login", role: "form_creator" },
  });
  assert.deepEqual(url, { before: { slug: "viejo-login" }, after: { slug: "nuevo-login" } });

  const vis = reconstructAuditChanges({
    action: "form.visibility.changed",
    entityType: "form",
    entityId: "f-1",
    details: { from: "private", to: "public" },
  });
  assert.deepEqual(vis, { before: { visibility: "private" }, after: { visibility: "public" } });
});

test("attachReconstructedChanges solo toca logs del mismo elemento y de modificación", () => {
  const target = { ...base, id: "l-2", createdAt: "2026-12-24T18:00:00.000Z" };
  const other = {
    id: "l-3",
    action: "user.update",
    entityType: "user",
    entityId: "u-2",
    details: { userName: "Otra" },
  };
  const [first, second] = attachReconstructedChanges([target, other], [
    { ...previous, createdAt: "2026-12-24T17:00:00.000Z" },
    { ...target, createdAt: "2026-12-24T18:00:00.000Z" },
    other,
  ]);
  assert.deepEqual(first.details.changes.before, {
    name: "Ana Pérez",
    username: "ana.perez",
    role: "entity_admin",
  });
  assert.equal(second.details.changes, undefined);
});

test("el repositorio consulta entity_id como text (audit_logs.entity_id no es uuid)", () => {
  const repo = readFileSync(new URL("../repositories/audit.repo.js", import.meta.url), "utf8");
  assert.match(repo, /entity_id = ANY\(\$1::text\[\]\)/);
});
