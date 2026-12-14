import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { FIELD_DEFS } from "../src/lib/fieldTypes.js";

const palette = readFileSync(
  new URL("../src/components/builder/FieldPalette.jsx", import.meta.url),
  "utf8",
);

/* El campo de hora ya no se ofrece en el lienzo del builder: la paleta filtra
   los tipos con `hidden` (mismo mecanismo con el que se retiró `rating`), así
   que no se puede arrastrar ni añadir uno nuevo. La definición se conserva
   para que los formularios que ya tienen un campo de hora lo sigan pintando
   y guardando igual en el formulario público. */
test("timeEstaOcultoEnLaPaletaDelBuilder", () => {
  assert.equal(FIELD_DEFS.time?.hidden, true);
  assert.match(palette, /!FIELD_DEFS\[type\]\.hidden/);
  assert.doesNotMatch(palette, /time:\s*"(Selector de hora|Time picker)"/);
});

test("timeSigueDefinidoParaFormulariosExistentes", () => {
  assert.ok(FIELD_DEFS.time, "la definición de time se conserva (solo oculta)");
  assert.equal(FIELD_DEFS.time.group, "advanced");
  assert.equal(FIELD_DEFS.time.hasOptions, false);
});

test("dateSigueVisibleEnLaPaleta", () => {
  assert.notEqual(FIELD_DEFS.date?.hidden, true);
});
