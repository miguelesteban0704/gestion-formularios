import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const controller = read("../controllers/localAuth.controller.js");
const routes = read("../routes/localAuth.routes.js");
const usersPage = read("../../frontend/AIFormBuilder/src/pages/admin/Users.jsx");
const entityAdminController = read("../controllers/entityAdmin.controller.js");
const entityUsersPage = read("../../frontend/AIFormBuilder/src/pages/entity-admin/EntityUsers.jsx");

// El modal «Nuevo usuario» (super_admin) no pide contraseña: las credenciales
// llegan en el correo de bienvenida (activación o temporal). El alta no debe
// reventar con `password Required` en zod cuando el payload no la trae.

test("el alta de super_admin acepta venir sin contraseña (la genera el servidor)", () => {
  assert.match(controller, /password:\s*z\.string\(\)\.min\(8\)\.max\(128\)\.optional\(\)/);
  assert.match(controller, /import \{[^}]*generateTempPassword[^}]*\} from "\.\.\/utils\/password\.js"/);
  assert.match(controller, /data\.password \|\| generateTempPassword\(\)/);
});

test("la contraseña inicial (dada o generada) es la que se hashea y la que viaja al correo", () => {
  assert.match(controller, /hashPassword\(initialPassword\)/);
  assert.match(controller, /password:\s*initialPassword/);
});

test("el registro público por URL de acceso SIGUE exigiendo la contraseña que elige la persona", () => {
  assert.match(
    controller,
    /\.extend\(\{\s*password:\s*z\.string\(\)\.min\(8\)\.max\(128\)/,
  );
});

test("el endpoint /register sigue siendo solo de super_admin", () => {
  const route = routes.slice(routes.indexOf('"/register"'), routes.indexOf('"/register-by-access'));
  assert.match(route, /requireRole\("super_admin"\)/);
});

test("el alta del admin de entidad acepta venir sin contraseña (la genera el servidor)", () => {
  assert.match(entityAdminController, /password:\s*z\.string\(\)\.min\(8\)\.max\(128\)\.optional\(\)/);
  assert.match(entityAdminController, /data\.password \|\| generateTempPassword\(\)/);
  assert.match(entityAdminController, /hashPassword\(initialPassword\)/);
  assert.match(entityAdminController, /password:\s*initialPassword/);
  const createPayload = entityUsersPage.slice(
    entityUsersPage.indexOf("entityAdminApi.createUser({"),
    entityUsersPage.indexOf("});", entityUsersPage.indexOf("entityAdminApi.createUser({")),
  );
  assert.ok(createPayload.length > 0);
  assert.doesNotMatch(createPayload, /password/);
});

test("el payload de alta del modal no incluye password (contrato con el punto anterior)", () => {
  const createPayload = usersPage.slice(
    usersPage.indexOf("localAuthApi.register({"),
    usersPage.indexOf("});", usersPage.indexOf("localAuthApi.register({")),
  );
  assert.ok(createPayload.length > 0);
  assert.doesNotMatch(createPayload, /password/);
});
