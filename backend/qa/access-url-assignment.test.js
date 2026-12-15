import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { hasOtherAssignedUser } from "../utils/accessUrlAssignment.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

// ── Lógica pura: única para cada usuario ────────────────────────────────────

test("sin usuarios asignados la URL está libre; asignada a otro, ocupada", () => {
  assert.equal(hasOtherAssignedUser([]), false);
  assert.equal(hasOtherAssignedUser(undefined), false);
  assert.equal(hasOtherAssignedUser([{ _id: "user-ana" }]), true);
  assert.equal(hasOtherAssignedUser([{ _id: "user-ana" }], "otro-usuario"), true);
});

test("al editar, la asignación propia no bloquea; compartir con otro, sí", () => {
  const ana = { _id: "user-ana" };
  assert.equal(hasOtherAssignedUser([ana], ana._id), false);
  assert.equal(hasOtherAssignedUser([ana, { _id: "user-beto" }], ana._id), true);
});

// ── Cableado: el servicio es el punto único de validación ──────────────────

test("assertAccessUrlFor rechaza una URL ya asignada a otro usuario (409)", () => {
  const service = read("../services/accessUrl.service.js");
  assert.match(service, /excludeUserId/);
  assert.match(service, /findUsersByAccessUrlId/);
  assert.match(service, /hasOtherAssignedUser\(assignedUsers, excludeUserId\)/);
  assert.match(service, /ApiError\.conflict\("Esta URL de acceso ya está asignada a otro usuario"\)/);
});

test("el repo lista TODOS los usuarios vinculados a una URL", () => {
  const repo = read("../repositories/user.repo.js");
  assert.match(repo, /export async function findUsersByAccessUrlId/);
  assert.match(repo, /WHERE access_url_id = \$1/);
});

test("las ediciones pasan excludeUserId con la cuenta destino (conservar la propia)", () => {
  const admin = read("../controllers/admin.controller.js");
  assert.match(admin, /excludeUserId: target\._id/);
  const entityAdmin = read("../controllers/entityAdmin.controller.js");
  assert.match(entityAdmin, /excludeUserId: target\._id/);
});
