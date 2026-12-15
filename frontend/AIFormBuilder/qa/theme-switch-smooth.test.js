import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

/* Cambiar de tema = parar las transiciones, NADA de fundidos.
   Causa raíz medida con clics reales (sonda CDP): al voltear `.dark` en
   <html>, ~150 elementos animaban a la vez background-color/color/borde/
   box-shadow durante 160–340 ms (cada frame repinta todo) — peor hueco de
   frame 217 ms. La primera corrección intentó un fundido con View
   Transitions y en el navegador real se veía la página partida y más
   lenta (capturas antes/después mezcladas): retirado el mismo día.
   Solución definitiva: mientras dura el volteo, `theme-switching` anula
   TODAS las transiciones de elemento y el tema nuevo entra de una vez,
   tras un solo repintado. Sin snapshots, sin mezcla de vistas. */
test("elCambioDeTemaSuprimeLasTransicionesDeElementos", () => {
  const css = read("src/index.css");
  const bloque = css.slice(css.indexOf("html.theme-switching"));
  assert.notEqual(css.indexOf("html.theme-switching"), -1, "debe existir la regla de supresión");
  assert.match(bloque.slice(0, 600), /transition:\s*none\s*!important/, "theme-switching anula las transiciones");
});

test("elCambioDeTemaEsInstantaneoSinViewTransitions", () => {
  const ctx = read("src/contexts/ThemeContext.jsx");
  assert.doesNotMatch(ctx, /startViewTransition/, "nada de capturas antes/después: la página no se parte");
  assert.match(ctx, /classList\.add\("theme-switching"\)/, "activa la supresión antes de voltear");
  assert.match(ctx, /classList\.toggle\("dark", nextDark\)/, "voltea la clase con la supresión puesta");
  assert.match(ctx, /classList\.remove\("theme-switching"\)/, "retira la supresión tras el volteo");
  // toggle y setTheme pasan por el mismo volteo (no solo el botón).
  assert.match(ctx, /changeTheme[\s\S]*?flipTheme\(next\)/, "setTheme usa el mismo volteo");
  assert.match(ctx, /const toggle[\s\S]*?flipTheme\(next\)/, "toggle usa el mismo volteo");
});

test("sinFundidoNiCapturasEnElCss", () => {
  const css = read("src/index.css");
  assert.doesNotMatch(css, /::view-transition/, "sin ::view-transition no hay snapshots que mezclar");
});
