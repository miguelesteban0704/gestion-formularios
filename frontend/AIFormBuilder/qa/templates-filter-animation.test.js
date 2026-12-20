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

test("Las tarjetas y la destacada no compiten con la animación compartida", () => {
  const tpCardCss = indexCss.slice(indexCss.indexOf(".tp-card {"), indexCss.indexOf(".tp-card-spot"));
  const tpFeatureCss = indexCss.slice(indexCss.indexOf(".tp-feature {"), indexCss.indexOf(".dark .tp-feature"));
  assert.doesNotMatch(tpCardCss, /animation\s*:/);
  assert.doesNotMatch(tpFeatureCss, /animation\s*:/);
  assert.doesNotMatch(indexCss, /@keyframes tp-rise/);
  assert.match(tpCardCss, /transition:\s*transform/);
});

test("El color y el radio de Plantillas viven en tokens de la página", () => {
  const tpPageCss = indexCss.slice(indexCss.indexOf(".tp-page {"), indexCss.indexOf(".dark .tp-page"));
  assert.match(tpPageCss, /--tp-blue:\s*#001adb/);
  assert.match(tpPageCss, /--tp-radius:\s*26px/);
  assert.match(tpPageCss, /--tp-radius-stage:\s*calc\(var\(--tp-radius\) - 6px\)/);
  assert.match(tpPageCss, /--tp-radius-inner:\s*calc\(var\(--tp-radius\) - 12px\)/);
  assert.match(templates, /const FEATURED_ID = "premium_survey"/);
});

test("Las cifras de Plantillas tienen superficie y texto legible", () => {
  const tpStatCss = indexCss.slice(indexCss.indexOf(".tp-stat {"), indexCss.indexOf(".tp-stat dd"));
  const tpStatDtCss = indexCss.slice(indexCss.indexOf(".tp-stat dt {"), indexCss.indexOf(".tp-fragments"));
  assert.match(tpStatCss, /background:\s*rgb\(255 255 255 \/ 0\.1\)/);
  assert.match(tpStatCss, /border:\s*1px solid rgb\(255 255 255 \/ 0\.24\)/);
  assert.match(tpStatCss, /color:\s*#ffffff/);
  assert.match(tpStatDtCss, /color:\s*rgb\(255 255 255 \/ 0\.82\)/);
});
