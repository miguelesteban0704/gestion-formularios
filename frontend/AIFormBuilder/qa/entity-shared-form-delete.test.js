import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const formCard = read("../src/components/forms/FormCard.jsx");

// Regla pedida: en la tarjeta, la opción Eliminar solo existe si el usuario
// autenticado es el autor del formulario. Los compañeros de la misma entidad
// ven el resto de acciones (editar, duplicar, archivar…), pero no Eliminar.
// El backend lo refuerza con un 403: ocultar el botón no es la única barrera.
test("la opción Eliminar solo se pinta para el autor del formulario", () => {
  assert.match(
    formCard,
    /const esAutor = !!user\?\._id && !!form\.owner && String\(form\.owner\) === String\(user\._id\);/,
    "la autoría se calcula contra el usuario autenticado",
  );
  assert.match(
    formCard,
    /\{esAutor && \(\s*<MenuItem icon=\{Trash2\}/,
    "el ítem Eliminar (Trash2) queda condicionado a esAutor",
  );
});
