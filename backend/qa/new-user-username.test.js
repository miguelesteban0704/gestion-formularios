import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { deriveUsernameBase, uniqueUsernameCandidate } from "../utils/username.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const userRepo = read("../repositories/user.repo.js");
const accessUrlService = read("../services/accessUrl.service.js");

// El campo de acceso es «Correo o usuario»: el login ya aceptaba ambos
// (`findUserWithSecret` busca por email O por username), pero una cuenta
// creada sin username nacía con `username = NULL` y su «usuario» no existía.
// Toda cuenta local nace ahora CON usuario: el que se teclee al crearla o,
// si se deja vacío, uno derivado de su correo (único).

test("el usuario derivado sale del correo, saneado al patrón permitido", () => {
  assert.equal(deriveUsernameBase("miguel.gomez28903@gmail.com"), "miguel.gomez28903");
  assert.equal(deriveUsernameBase("Juan.Pérez+tag@Example.COM"), "juan.p.rez.tag");
  assert.equal(deriveUsernameBase("!!!@example.com"), "usuario");
  assert.equal(deriveUsernameBase("ab@example.com"), "ab1");
  assert.equal(deriveUsernameBase(`${"a".repeat(50)}@example.com`).length, 32);
});

test("si el derivado está ocupado, se le añade un sufijo hasta encontrar uno libre", async () => {
  const taken = new Set(["ana", "ana1"]);
  const candidate = await uniqueUsernameCandidate("ana", async (u) => taken.has(u));
  assert.equal(candidate, "ana2");
});

test("createLocalUser asigna usuario derivado cuando no viene uno explícito", () => {
  assert.match(userRepo, /deriveUsernameBase\(email\)/);
  assert.match(userRepo, /uniqueUsernameCandidate\(/);
  assert.match(userRepo, /findUserByUsername/);
});

test("el login acepta correo O usuario (la búsqueda cubre ambos)", () => {
  assert.match(
    userRepo,
    /LOWER\(email\) = LOWER\(\$1\) OR LOWER\(username\) = LOWER\(\$1\)/,
  );
});

test("el contexto de la puerta compartida no expone la identidad de una cuenta", () => {
  const context = accessUrlService.slice(accessUrlService.indexOf("export async function getAccessUrlContext("));
  assert.equal(/findUserByAccessUrlId|user\s*:/.test(context), false);
});
