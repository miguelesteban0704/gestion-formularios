import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/*
 * Contrato: el placeholder/texto de los campos del login del super_admin
 * (`SaField`: correo o usuario y contraseña) no queda pegado a la cápsula
 * del icono de la izquierda.
 *
 * La cápsula `.sa-field-icon` se ancla en `left: 0.4rem` y su ancho efectivo
 * es 2.5rem (la segunda definición en index.css pisa el 2.15rem inicial),
 * así que su borde derecho llega a 2.9rem (46.4px). Con el antiguo `pl-12`
 * (3rem) el texto empezaba a ~1.6px de la cápsula; el relleno con icono es
 * ahora 3.75rem, con ~14px de aire. Sin icono se conserva `pl-3.5`.
 */

const read = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

const stageJsx = read("components/auth/SuperAdminStage.jsx");
const saField = stageJsx.slice(stageJsx.indexOf("export function SaField"));
const css = read("index.css");

test("saFieldIconLeavesBreathingRoomBeforeThePlaceholder", () => {
  assert.ok(saField, "SaField exists in SuperAdminStage.jsx");
  assert.match(
    saField,
    /hasIcon \? "pl-\[3\.75rem\]" : "pl-3\.5"/,
    "with icon the input starts at 3.75rem; without icon it keeps pl-3.5",
  );
  assert.doesNotMatch(saField, /hasIcon \? "pl-12"/, "the old pl-12 left the placeholder glued to the icon capsule");
});

test("saFieldIconCapsuleGeometryLeavesAGap", () => {
  // Última definición de .sa-field-icon CON ancho en la hoja viva: es la que manda.
  const blocks = [...css.matchAll(/\.sa-field-icon\s*\{([^}]*)\}/g)].map((m) => m[1]);
  const withWidth = blocks.filter((b) => /width:\s*[\d.]+rem/.test(b));
  assert.ok(withWidth.length >= 2, "the effective capsule styles are defined in index.css");
  const left = Number(/left:\s*([\d.]+)rem/.exec(blocks[0])?.[1] ?? NaN);
  const width = Number(/width:\s*([\d.]+)rem/.exec(withWidth[withWidth.length - 1])?.[1] ?? NaN);
  assert.ok(Number.isFinite(left) && Number.isFinite(width), "capsule left and width are in rem");
  const capsuleRightRem = left + width; // 0.4 + 2.5 = 2.9rem
  const gapPx = (3.75 - capsuleRightRem) * 16;
  assert.ok(gapPx >= 10, `gap between capsule and text is ${gapPx.toFixed(1)}px (expected >= 10px)`);
});
