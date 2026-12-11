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
  // Fase 1: salen del DOM solo tras fundirse en su sitio las retiradas
  // y las que cambian de celda (por índice), sin mover a nadie.
  assert.match(formsGrid, /nextIndex === undefined \|\| nextIndex !== index/);
  assert.match(formsGrid, /leavingIds/);
  assert.match(formsGrid, /FILTER_GRID_EXIT_MS/);
  assert.match(formsGrid, /setTimeout/);
  // Nada se desplaza por la rejilla: sin FLIP/`layout` ni salidas «pop»
  // flotando sobre las celdas (eso solapaba las tarjetas al filtrar).
  assert.doesNotMatch(formsGrid, /layout=\{/);
  assert.doesNotMatch(formsGrid, /popLayout/);
  assert.doesNotMatch(filterMotion, /FILTER_LAYOUT_TRANSITION/);
  // Fundidos cortos con ease-out fuerte; la entrada escalonada.
  // Tiempos calmados: fundidos largos, curva suave simétrica (sin
  // salto inicial) y desplazamiento corto.
  assert.match(filterMotion, /FILTER_EXIT_SECONDS = 0\.5/);
  assert.match(filterMotion, /FILTER_GRID_EXIT_MS = 530/);
  assert.match(filterMotion, /FILTER_ENTER_SECONDS = 0\.6/);
  assert.match(filterMotion, /translateY\(8px\) scale\(0\.99\)/);
  assert.match(filterMotion, /translateY\(-4px\) scale\(0\.99\)/);
  assert.match(filterMotion, /FILTER_EASE_CALM = \[0\.65, 0, 0\.35, 1\]/);
  assert.doesNotMatch(filterMotion, /FILTER_EASE_OUT/);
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
