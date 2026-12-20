import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (relative) =>
  readFileSync(new URL(`../${relative}`, import.meta.url), "utf8");

const templates = read("src/pages/Templates.jsx");
const indexCss = read("src/index.css");

test("Templates filtra con el mismo FormsGrid que los formularios", () => {
  assert.match(templates, /from "\.\.\/components\/forms\/FormsGrid\.jsx"/);
  assert.match(templates, /<FormsGrid[\s\S]*?forms=\{gridItems\}/);
  assert.match(templates, /getId=\{\(template\) => template\.id\}/);
  // La animación es la del sistema compartido: sin keyframes propios ni
  // AnimatePresence/popLayout que puedan solapar tarjetas al cambiar de
  // categoría.
  assert.doesNotMatch(templates, /<AnimatePresence/);
  assert.doesNotMatch(templates, /popLayout/);
  assert.doesNotMatch(templates, /useFilterAnimation/);
});

test("La encuesta destacada entra y sale con la misma animación compartida", () => {
  assert.match(
    templates,
    /<FormsGrid[\s\S]*?forms=\{featured \? \[featured\] : \[\]\}[\s\S]*?className="tp-feature-slot"/
  );
  assert.match(templates, /<FeaturedTemplate[\s\S]*?busy=\{creatingId === template\.id\}/);
  assert.doesNotMatch(templates, /\{featured && \(\s*<FeaturedTemplate/);
});

test("Las tarjetas de Plantillas no compiten con la animación compartida", () => {
  const tpCardCss = indexCss.slice(indexCss.indexOf(".tp-card {"), indexCss.indexOf(".tp-card:hover"));
  assert.doesNotMatch(tpCardCss, /animation\s*:/);
  assert.doesNotMatch(indexCss, /@keyframes tp-in/);
  assert.match(tpCardCss, /transition:\s*transform/);
});

test("El acento de las tarjetas de Plantillas sigue siendo la marca", () => {
  assert.match(templates, /const BRAND = "var\(--color-brand-500\)"/);
  assert.match(templates, /"--tp-accent": ACCENTS\[template\.id\] \|\| BRAND/);
  assert.match(indexCss, /\.tp-page \{ --tp-accent: var\(--color-brand-500\); \}/);
});
