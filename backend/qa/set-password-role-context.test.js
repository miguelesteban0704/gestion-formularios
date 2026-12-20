import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { activationUrlFor } from "../services/welcome.service.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

// El correo de alta lleva el rol de la cuenta en el enlace de activación,
// para que «Establecer contraseña» se pinte con LA interfaz de ese rol:
// super_admin con la suya; gestor de entidad y de formularios con la de su
// puerta /a/<slug>. El token sigue siendo lo que valida la cuenta.

test("el enlace de activación lleva el rol cuando se le pasa", () => {
  assert.equal(
    activationUrlFor("https://ejemplo.cu", "tok123", "form_creator"),
    "https://ejemplo.cu/activar?token=tok123&role=form_creator",
  );
  assert.equal(
    activationUrlFor("https://ejemplo.cu", "tok123", "entity_admin"),
    "https://ejemplo.cu/activar?token=tok123&role=entity_admin",
  );
  assert.equal(
    activationUrlFor("https://ejemplo.cu", "tok123", "super_admin"),
    "https://ejemplo.cu/activar?token=tok123&role=super_admin",
  );
});

test("sin rol (correos antiguos) y con un rol inventado, el enlace conserva su forma anterior", () => {
  assert.equal(
    activationUrlFor("https://ejemplo.cu", "tok123"),
    "https://ejemplo.cu/activar?token=tok123",
  );
  assert.equal(
    activationUrlFor("https://ejemplo.cu", "tok123", "root"),
    "https://ejemplo.cu/activar?token=tok123",
  );
});

test("el correo de bienvenida pasa el rol de la cuenta al construir el enlace", () => {
  const welcome = read("../services/welcome.service.js");
  assert.match(welcome, /activationUrlFor\(publicBase, token, role\)/);
});

test("existe un contexto público por token: rol + entidad de la cuenta (sin consumir el token)", () => {
  const controller = read("../controllers/localAuth.controller.js");
  assert.match(controller, /export const localResetContext/);
  assert.match(controller, /findValidPasswordReset\(token\)/);
  assert.match(controller, /findUserEntityContext\(row\.user_id\)/);
  assert.match(controller, /role:\s*ctx\.role/);
  assert.match(controller, /door:\s*ctx\.accessUrlSlug\s*\?\s*`\/a\/\$\{ctx\.accessUrlSlug\}`\s*:\s*null/);
  const resetContextBody = controller.slice(
    controller.indexOf("export const localResetContext"),
    controller.indexOf("export const localReset ="),
  );
  assert.doesNotMatch(resetContextBody, /markPasswordResetUsed/);

  const routes = read("../routes/localAuth.routes.js");
  assert.match(routes, /router\.post\("\/reset-context", localResetContext\)/);

  const appJs = read("../app.js");
  assert.match(appJs, /localAuthLimiter|strictAuthLimiter/);
  assert.match(appJs, /auth\/local\/reset-context/);
});

test("el contexto de identidad del usuario incluye su rol", () => {
  const repo = read("../repositories/user.repo.js");
  assert.match(repo, /u\.role AS role/);
  assert.match(repo, /role:\s*row\.role/);
});
