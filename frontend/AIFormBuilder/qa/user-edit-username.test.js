import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const usersPage = read("../src/pages/admin/Users.jsx");

// El modal de edición muestra Usuario y Contraseña, pero el submit no los
// enviaba: pulsar «Actualizar» guardaba nombre/rol/entidad/URL y descartaba
// el usuario en silencio (la tabla seguía mostrando el anterior). Ambos
// campos deben viajar en las dos ramas de edición (super_admin y gestionado).
test("editar un usuario envía username y password en ambas ramas", () => {
  assert.match(
    usersPage,
    /await adminApi\.updateUser\(modal\.user\._id, \{ name: values\.name, username: values\.username \|\| undefined, password: values\.password \|\| undefined \}\)/,
    "la rama del super_admin incluye usuario y contraseña",
  );
  assert.match(
    usersPage,
    /await adminApi\.updateUser\(modal\.user\._id, \{\s+name: values\.name,\s+username: values\.username \|\| undefined,\s+password: values\.password \|\| undefined,/,
    "la rama de cuentas gestionadas incluye usuario y contraseña",
  );
});
