import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  assignedUserLabel,
  firstEnabledIndex,
  getAssignedUsers,
  isAccessUrlAssigned,
  isAccessUrlBlocked,
  lastEnabledIndex,
  stepEnabledIndex,
} from "../src/lib/accessUrlAssignment.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const select = read("../src/components/admin/AccessUrlSelect.jsx");
const field = read("../src/components/admin/AccessUrlField.jsx");
const usersPage = read("../src/pages/admin/Users.jsx");
const roleI18n = read("../src/lib/roleI18n.js");

const ana = { _id: "user-ana", name: "Ana Pérez", email: "ana@ejemplo.cu" };
const freeUrl = { _id: "url-free", slug: "libre1", assignedUsers: [] };
const busyUrl = { _id: "url-busy", slug: "ocupada", assignedUsers: [ana] };
const noUsersField = { _id: "url-legacy", slug: "antigua" };

// ── Lógica pura: asignada por otro usuario = no usable ─────────────────────

test("una URL sin assignedUsers (o vacía) está libre y se puede elegir", () => {
  assert.deepEqual(getAssignedUsers(freeUrl), []);
  assert.deepEqual(getAssignedUsers(noUsersField), []);
  assert.equal(isAccessUrlAssigned(freeUrl), false);
  assert.equal(isAccessUrlBlocked(freeUrl), false);
  assert.equal(isAccessUrlBlocked(noUsersField), false);
  assert.equal(assignedUserLabel(freeUrl), null);
});

test("una URL asignada a otro usuario queda bloqueada al crear (sin usuario actual)", () => {
  assert.equal(isAccessUrlAssigned(busyUrl), true);
  assert.equal(isAccessUrlBlocked(busyUrl), true);
  assert.equal(isAccessUrlBlocked(busyUrl, null), true);
  assert.equal(isAccessUrlBlocked(busyUrl, "otro-usuario"), true);
  assert.equal(assignedUserLabel(busyUrl), "Ana Pérez");
});

test("al editar, la URL asignada a la propia cuenta NO se bloquea; si además es de otro, sí", () => {
  assert.equal(isAccessUrlBlocked(busyUrl, ana._id), false);
  const shared = { ...busyUrl, assignedUsers: [ana, { _id: "user-beto", name: "Beto" }] };
  assert.equal(isAccessUrlBlocked(shared, ana._id), true);
});

test("el rótulo del tooltip prefiere el nombre y cae al correo", () => {
  assert.equal(assignedUserLabel({ assignedUsers: [{ email: "solo@ejemplo.cu" }] }), "solo@ejemplo.cu");
  assert.equal(assignedUserLabel({ assignedUsers: [] }), null);
});

test("la navegación por teclado salta las URL bloqueadas", () => {
  const options = [busyUrl, freeUrl, { _id: "url-2", slug: "libre2", assignedUsers: [] }, busyUrl];
  assert.equal(firstEnabledIndex(options), 1);
  assert.equal(lastEnabledIndex(options), 2);
  assert.equal(stepEnabledIndex(options, 1, 1), 2);
  assert.equal(stepEnabledIndex(options, 2, 1), 2, "sin habilitadas al bajar, se queda");
  assert.equal(stepEnabledIndex(options, 2, -1), 1);
  assert.equal(firstEnabledIndex([busyUrl, busyUrl]), 0, "sin ninguna libre, cae al índice 0");
  assert.equal(stepEnabledIndex([busyUrl, busyUrl], 0, 1), 0);
});

// ── Cableado UI: pastilla de la tabla + BlackTip + cursor not-allowed ──────

test("el desplegable pinta la pastilla moderna: roja «Asignado» y verde «Sin asignar»", () => {
  assert.match(select, /import \{ Pill \} from "\.\/AdminTable\.jsx"/);
  assert.match(select, /tone=\{assigned \? "rose" : "green"\}/);
  assert.match(select, /rt\("accessUrlAssigned"\)/);
  assert.match(select, /rt\("accessUrlUnassigned"\)/);
  assert.match(roleI18n, /accessUrlAssigned:\s*"Assigned"/);
  assert.match(roleI18n, /accessUrlAssigned:\s*"Asignado"/);
  assert.match(roleI18n, /accessUrlUnassigned:\s*"Sin asignar"/);
  assert.match(roleI18n, /accessUrlUnassigned:\s*"Unassigned"/);
});

test("la URL ocupada no se elige: cursor not-allowed, aria-disabled y tooltip BlackTip", () => {
  assert.match(select, /import \{ BlackTip \} from "\.\.\/ui\/BlackTip\.jsx"/);
  assert.match(select, /cursor-not-allowed/);
  assert.match(select, /aria-disabled=\{blocked \|\| undefined\}/);
  assert.match(select, /<BlackTip[^>]*label=\{blockedLabel\}/);
  assert.match(select, /accessUrlAssignedBlocked/);
  // El guard vive en `choose`: ni clic ni Enter pueden seleccionarla.
  assert.match(select, /if \(isAccessUrlBlocked\(opt, currentUserId\)\) return;/);
  assert.match(roleI18n, /ya tiene esta URL asignada/);
  assert.match(roleI18n, /already has this URL assigned/);
});

test("editar conserva la URL propia: el modal pasa el usuario actual al campo", () => {
  assert.match(field, /currentUserId/);
  assert.match(field, /<AccessUrlSelect[^>]*currentUserId=\{currentUserId\}/);
  assert.match(usersPage, /currentUserId=\{modal\?\.\mode === "edit" \? modal\.user\?\._id : null\}/);
});
