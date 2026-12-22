import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (relative) =>
  readFileSync(new URL(`../${relative}`, import.meta.url), "utf8");

const formsBrowser = read("src/components/forms/FormsBrowser.jsx");
const filteredFormsList = read("src/components/forms/FilteredFormsList.jsx");
const filteredCss = read("src/components/forms/FilteredFormsList.css");
const formsGrid = read("src/components/forms/FormsGrid.jsx");
const filterMotion = read("src/components/forms/filterMotion.js");

test("panel and Mis Formularios render through the shared FormsGrid", () => {
  assert.match(formsBrowser, /from "\.\/FormsGrid\.jsx"/);
  assert.match(formsBrowser, /<FormsGrid[\s\S]*?forms=\{visibleForms\}/);
  assert.doesNotMatch(formsBrowser, /popLayout/);
});

test("filter motion is sequenced in two phases so cards never overlap", () => {
  // Fase 1: salen del DOM solo tras fundirse en su sitio las retiradas de
  // verdad (ya no están en la lista). Las que cambian de celda se quedan
  // visibles y reacomodan al instante: no hay salida + entrada (repetición)
  // en las tarjetas que persisten al cambiar de filtro.
  assert.match(formsGrid, /nextIds\.has\(getId\(form\)\)/);
  assert.match(formsGrid, /leavingIds/);
  assert.match(formsGrid, /FILTER_GRID_EXIT_MS/);
  assert.match(formsGrid, /setTimeout/);
  // Nada se desplaza por la rejilla: sin FLIP/`layout` ni salidas «pop»
  // flotando sobre las celdas (eso solapaba las tarjetas al filtrar).
  assert.doesNotMatch(formsGrid, /layout=\{/);
  assert.doesNotMatch(formsGrid, /popLayout/);
  assert.doesNotMatch(filterMotion, /FILTER_LAYOUT_TRANSITION/);
  // Ya no se compara el índice para decidir quién sale: solo quién desaparece.
  assert.doesNotMatch(formsGrid, /nextIndex !== index/);
  // Fundidos cortos con ease-out fuerte; la entrada escalonada.
  // Una sola curva de entrada/salida, breve y con su relevo al terminar
  // el fundido de salida; la cascada conserva una pausa leve al leer.
  assert.match(filterMotion, /FILTER_EXIT_SECONDS = 0\.24/);
  assert.match(filterMotion, /FILTER_GRID_EXIT_MS = 260/);
  assert.match(filterMotion, /FILTER_ENTER_SECONDS = 0\.26/);
  assert.match(filterMotion, /translateY\(8px\) scale\(0\.99\)/);
  assert.match(filterMotion, /FILTER_EASE_OUT = \[0\.23, 1, 0\.32, 1\]/);
  assert.match(formsGrid, /Math\.min\(index \* 0\.03, 0\.12\)/);
});

test("filter motion avoids initial-load animation and respects reduced motion", () => {
  // La carga inicial no anima; el relevo con movimiento reducido es
  // inmediato y el fundido, sin desplazamiento.
  assert.match(formsGrid, /booted/);
  assert.match(formsGrid, /reduceMotion \|\| leaving\.size === 0/);
  assert.match(formsGrid, /duration: reduceMotion \? 0\.12 : FILTER_ENTER_SECONDS/);
  assert.match(formsGrid, /useReducedMotion/);
});

test("filter motion holds the current exit until its handoff completes", () => {
  // `useForms` puede entregar `forms` dos veces seguidas (snapshot del
  // sessionStorage y luego los datos reales del servidor). Una transición
  // de salida activa no debe reiniciarse por una entrega intermedia.
  assert.match(formsGrid, /exitingRef\.current = true/);
  assert.match(formsGrid, /if \(exitingRef\.current\) return undefined/);
  assert.match(formsGrid, /latestRef\.current = forms/);
});

test("home showcase uses the same shared FormsGrid with two-phase filtering", () => {
  assert.match(filteredFormsList, /from "\.\/FormsGrid\.jsx"/);
  assert.match(filteredFormsList, /<FormsGrid/);
  assert.match(filteredFormsList, /forms=\{filteredForms\}/);
  assert.doesNotMatch(filteredFormsList, /popLayout/);
  assert.doesNotMatch(filteredFormsList, /useFilterAnimation/);
  // Sin el sistema anterior de keyframes CSS ni will-change permanente.
  assert.doesNotMatch(filteredCss, /filterFadeIn|filterFadeOut|will-change/);
  assert.match(filteredCss, /\.filtered-forms-list__grid \{/);
});
