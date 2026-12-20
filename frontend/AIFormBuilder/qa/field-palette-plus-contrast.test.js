import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/*
 * Contrato: el "+" del círculo a la derecha de cada campo del menú
 * «Añadir campos» del builder se lee con claridad al pasar el ratón o
 * recibir el foco. El trazo es blanco puro y el círculo usa una mezcla
 * profundizada del acento del grupo, con un filete interior que lo
 * separa del fondo. En reposo el círculo sigue mostrando el grip.
 */

const read = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

const palette = read("components/builder/FieldPalette.jsx");
const css = read("index.css");

const hoverRule = (() => {
  const start = css.indexOf(".fp-item:hover .fp-act,");
  assert.notEqual(start, -1, "existe la regla hover/foco del círculo de acción");
  return css.slice(start, css.indexOf("}", start) + 1).replace(/\r\n/g, "\n");
})();

test("fieldPalettePlusIsBolderWhite", () => {
  assert.match(
    palette,
    /<Plus className="fp-plus h-3\.5 w-3\.5" strokeWidth=\{3\} \/>/,
    "the add icon uses a heavier stroke so the white plus reads clearly",
  );
  assert.match(
    css,
    /\.fp-plus \{\s*opacity: 0;\s*transform: rotate\(-90deg\) scale\(\.5\);\s*\}/,
    "the plus stays hidden in rest state (the grip is shown instead)",
  );
});

test("fieldPaletteCircleDeepensAccentAndKeepsWhitePlus", () => {
  assert.match(hoverRule, /opacity: 1;/, "the action circle becomes fully opaque on hover");
  assert.match(hoverRule, /color: #fff;/, "the icon stays pure white");
  assert.match(
    hoverRule,
    /background: color-mix\(in srgb, var\(--fp-accent\) 78%, #101828\);/,
    "the circle deepens its group accent so white has enough contrast",
  );
  assert.match(
    hoverRule,
    /inset 0 0 0 1px rgb\(255 255 255 \/ \.14\),/,
    "a subtle inner rim separates the circle from the background",
  );
  assert.match(hoverRule, /transform: scale\(1\.05\);/, "the hover lift is preserved");
});
