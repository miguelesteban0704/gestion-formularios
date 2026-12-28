import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/*
 * Regresión: al abrir un grupo de respuestas en la Bandeja de entrada y hacer
 * scroll hacia abajo y hacia arriba, las tarjetas del panel lateral se cortaban
 * y el scroll se interrumpía. Medido en Chrome (entity_admin y super_admin):
 * 63 animaciones al abrir —13 `ix-ans-in` escalonados hasta 0,54 s con
 * `opacity: 0` y `translateY(10px)`, 13 `ix-node-in`, 13 `ix-ring-draw`
 * cónicos animados vía `@property --ix-sweep`, 12 `ix-beam-draw` y 12 `ix-flow`
 * infinitos— más `backdrop-filter: blur(12px)` en `.drawer-shell` y un pie
 * translúcido: hasta 9 tarjetas semi-transparentes/desplazadas durante el
 * scroll y huecos de frame de 90 ms.
 *
 * El detalle entra ahora con el propio panel (`animate-slide-in-right`) y el
 * riel y las tarjetas se pintan completos desde el primer frame; el panel,
 * cabecera y pie son opacos y no hay bucles infinitos ni desenfoque que
 * repintar en cada frame. Aplica al drawer compartido por ambos dashboards.
 */

const src = readFileSync(new URL("../src/pages/Inbox.jsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/pages/inbox.css", import.meta.url), "utf8");

test("answerTimelineHasNoStaggeredOrInfiniteAnimations", () => {
  for (const name of ["ix-ans-in", "ix-node-in", "ix-ring-draw", "ix-beam-draw", "ix-flow"]) {
    assert.doesNotMatch(css, new RegExp(`@keyframes\\s+${name}\\b`), `sin keyframes ${name}`);
    assert.doesNotMatch(css, new RegExp(`animation:\\s*${name}\\b`), `sin animación ${name}`);
  }
  assert.doesNotMatch(css, /@property\s+--ix-sweep/, "sin @property cónico animado por frame");
  assert.doesNotMatch(css, /\.ix-ans[^{]*\{[^}]*animation-delay:/, "sin retardo escalonado por respuesta");
  assert.doesNotMatch(css, /\.ix-ans\s*\{[^}]*animation:/, "las tarjetas de respuesta no se animan al entrar");
  assert.doesNotMatch(css, /\.ix-ans-beam::after/, "sin chispa infinita recorriendo el haz");
});

test("timelineKeepsItsCompleteStaticChromeAndHoverFeedback", () => {
  assert.match(css, /\.ix-answers \{/, "la lista conserva su contenedor");
  assert.match(css, /\.ix-ans-ring \{[^}]*conic-gradient\(/, "el medallón conserva su anillo de degradado completo");
  assert.match(css, /\.ix-ans-beam::before \{[^}]*linear-gradient\(/, "el haz conserva su relleno en degradado");
  assert.match(css, /\.ix-ans-rail \{/, "el riel flexible sigue estirándose hueco a hueco");
  assert.match(css, /\.ix-ans:hover \.ix-ans-n/, "el hover del medallón conserva su realce");
  assert.match(css, /\.ix-ans:hover \.ix-ans-card/, "el hover de la tarjeta conserva su realce");
  assert.match(src, /style=\{\{ "--i": i \}\}/, "cada respuesta conserva su índice (usado por la numeración)");
});

test("drawerChromeIsOpaqueSoScrolledCardsAreNotCutOrRepainted", () => {
  assert.match(
    src,
    /ix-drawer drawer-shell absolute right-0 top-0/,
    "el drawer del detalle lleva la variante opaca ix-drawer",
  );
  assert.match(src, /animate-slide-in-right/, "la entrada del panel sigue siendo suave");
  assert.match(src, /min-h-0 flex-1 overflow-y-auto overscroll-contain/, "el scroll del detalle acota y aísla el overscroll");
  assert.doesNotMatch(src, /backdrop-blur-md/, "sin desenfoque en cabecera ni pie del detalle");
  assert.match(css, /\.drawer-shell\.ix-drawer \{[^}]*backdrop-filter: none;/, "el panel no aplica backdrop-filter");
  assert.match(css, /\.drawer-shell\.ix-drawer \{[^}]*var\(--surface\)/, "el panel pinta sobre base opaca del tema");
  assert.match(
    src,
    /className="border-t border-slate-900\/5 bg-\[var\(--surface\)\] px-5 py-4 dark:border-white\/5"/,
    "el pie del drawer es opaco: las tarjetas no se ven cortadas detrás de él",
  );
});
