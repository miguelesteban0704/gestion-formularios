import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const accessLogin = read("../src/pages/AccessLogin.jsx");
const activar = read("../src/pages/Activar.jsx");
const localLogin = read("../src/pages/LocalLogin.jsx");
const usersPage = read("../src/pages/admin/Users.jsx");

// El campo de acceso es «Correo o usuario»: acepta AMBOS identificadores.
// Históricamente una cuenta nueva nacía SIN username (el modal de alta del
// super_admin ocultaba el campo), así que solo funcionaba el correo y escribir
// el usuario devolvía «Credenciales inválidas» para siempre. Ahora toda cuenta
// nace CON usuario (el tecleado al crearla o uno derivado del correo en el
// backend) y la puerta —personal, de una sola cuenta— precarga el identificador
// con su usuario (o su correo si no tuviera): el campo sigue siendo editable
// y vale cualquiera de los dos.
test("la puerta de acceso precarga el identificador con el usuario del usuario asignado (o su correo)", () => {
  assert.match(
    accessLogin,
    /setIdentifier\(\(prev\) => prev \|\| data\.user\.username \|\| data\.user\.email\)/,
    "al resolver la puerta, el identifier se precarga con usuario∘correo si está vacío",
  );
});

test("el modal de alta del super_admin muestra el campo Usuario también al crear (la contraseña sigue solo al editar)", () => {
  assert.match(
    usersPage,
    /<AdminFieldGroup className="grid-cols-1 sm:grid-cols-2">\s*<AdminInput\s+id="adm-user-username"/,
    "el grupo de campos se pinta siempre y el primero es Usuario",
  );
  assert.match(
    usersPage,
    /\{!isCreate && \(\s*<AdminInput\s+id="adm-user-password"/,
    "solo la contraseña queda limitada a la edición",
  );
});

test("tras «Establecer contraseña», el usuario y el correo de la cuenta viajan a la puerta y la precargan", () => {
  assert.match(
    activar,
    /state: data\?\.email \|\| data\?\.username \? \{ email: data\.email, username: data\.username \} : undefined/,
    "Activar pasa email y username devueltos por localReset en el state de la navegación",
  );
  assert.match(accessLogin, /location\.state\?\.username/);
  assert.match(localLogin, /location\.state\?\.username/);
});

test("la puerta precarga también desde el state (llegada directa de la activación), usuario primero", () => {
  assert.match(accessLogin, /useState\(\(\) => \(navIdentifier \|\| ""\)\)/);
  assert.match(localLogin, /useState\(\(\) => \(navIdentifier \|\| ""\)\)/);
});

test("el portal del super_admin precarga su correo configurado al cargarlo", () => {
  assert.match(
    localLogin,
    /setIdentifier\(\(prev\) => prev \|\| \(data\?\.email \|\| ""\)\)/,
  );
});
