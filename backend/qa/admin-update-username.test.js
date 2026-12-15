import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const admin = read("../controllers/admin.controller.js");

// El esquema de actualización del super_admin no declaraba `username` ni
// `password`: zod los descartaba en silencio y «Actualizar» parecía guardar
// sin cambiar nada. Mismo tratamiento que el panel de entidad
// (entityAdmin.updateUser): unicidad del usuario, hash de la contraseña y
// revocación de sesiones si esta cambia. El hash nunca entra en la auditoría.
test("el esquema de actualización acepta username y password", () => {
  assert.match(admin, /username: z\.string\(\)\.trim\(\)\.min\(3\)\.max\(40\)\.regex\(\/\^\[a-z0-9\._-\]\+\$\/\)\.nullable\(\)\.optional\(\)/);
  assert.match(admin, /password: z\.string\(\)\.min\(8\)\.max\(128\)\.optional\(\)/);
});

test("el usuario editado se valida contra duplicados y la contraseña se guarda hasheada", () => {
  assert.match(admin, /findUserWithSecret\(data\.username\)/);
  assert.match(admin, /passwordHash = await hashPassword\(data\.password\)/);
  assert.match(admin, /\.\.\.\(passwordHash \? \{ passwordHash \} : \{\}\)/);
  assert.match(admin, /delete data\.password/);
});

test("cambiar la contraseña revoca las sesiones de la cuenta", () => {
  assert.match(admin, /const passwordChanged = Boolean\(passwordHash\)/);
  assert.match(admin, /passwordChanged \? "credentials"/);
});
