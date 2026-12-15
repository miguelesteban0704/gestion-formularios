import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

/* Las cinco tarjetas del bento («Aperture») entraban y salían del hover a
   cámara lenta (reporte del usuario): transform 420 ms, haz 600 ms, anillo
   del dial 820 ms, icono 480 ms… El hover se repite decenas de veces al día,
   así que su presupuesto es corto: ninguna transición del bloque pasa de
   300 ms, con la misma curva `--ease-premium` de siempre (mismo diseño,
   misma entrada y salida simétricas, solo más rápido). */
test("ningunaTransicionDelBentoSuperaLos300ms", () => {
  const css = read("src/index.css");
  const start = css.indexOf("NAVCARD · «APERTURE»");
  assert.notEqual(start, -1, "debe existir el bloque Aperture");
  const end = css.indexOf("Tarjeta de formulario en rejilla", start);
  assert.notEqual(end, -1, "el bloque Aperture termina antes de la versión ligera");
  const bloque = css.slice(start, end);
  // Solo declaraciones `transition:` (las animaciones ambientales nc-orbit /
  // nc-spin / nc-sweep no son del hover y no entran aquí).
  const declaraciones = [...bloque.matchAll(/transition:[^;]+;/g)].map((m) => m[0]);
  assert.ok(declaraciones.length >= 8, `deben leerse las transiciones del bento (hay ${declaraciones.length})`);
  for (const decl of declaraciones) {
    assert.doesNotMatch(decl, /var\(--transition-slow\)/, `sin token lento (340 ms) en el hover: ${decl}`);
    for (const m of decl.matchAll(/(\d+)ms/g)) {
      assert.ok(Number(m[1]) <= 300, `duración de hover >300 ms: ${decl}`);
    }
  }
});

test("la entradaYLaSalidaCompartenLaMismaCurvaPremium", () => {
  const css = read("src/index.css");
  const start = css.indexOf("NAVCARD · «APERTURE»");
  const end = css.indexOf("Tarjeta de formulario en rejilla", start);
  const bloque = css.slice(start, end);
  assert.match(bloque, /transform\s+240ms\s+var\(--ease-premium\)/, "la inclinación de la tarjeta entra en 240 ms");
  assert.match(bloque, /--nc-beam\s+260ms/, "el haz del filo entra en 260 ms");
  assert.match(bloque, /stroke-dashoffset\s+300ms/, "el anillo del dial entra en 300 ms");
  assert.match(
    bloque,
    /\.dashboard-nav-card\s+\.nc-layer-decor\s*\{[^}]*transition-duration:\s*200ms/,
    "la capa decorativa acota su duración a 200 ms (la regla global de cards le imponía 350 ms)",
  );
});
