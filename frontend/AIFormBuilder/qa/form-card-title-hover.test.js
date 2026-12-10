import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/*
 * Contrato: al pasar el ratón por encima del título (o nombre) de una
 * tarjeta de formulario (`FormCard`, la de «Tus formularios» y Mis
 * Formularios vía `FormsBrowser`), el texto se pinta del color primordial
 * `#001eff`. En oscuro el tono se aclara con blanco vía `color-mix` —el
 * mismo criterio que la bandeja de entrada (`--ix-primary`)— porque el
 * `#001eff` puro no mantiene contraste sobre la superficie oscura.
 * Quedan fuera, intactas: las filas de administración (`PublicFormCard`),
 * cuyo título no es interactivo, y el resto de la tarjeta.
 */

const read = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

const formCard = read("components/forms/FormCard.jsx");
const publicFormCard = read("components/admin/PublicFormCard.jsx");

test("formCardTitleHoversInThePrimaryColor", () => {
  assert.match(
    formCard,
    /hover:text-\[#001eff\]/,
    "el hover del título pinta el texto de #001eff",
  );
  assert.match(
    formCard,
    /dark:hover:text-\[color-mix\(in_srgb,#001eff_55%,#fff\)\]/,
    "en oscuro el #001eff se aclara para mantener el contraste",
  );
  assert.doesNotMatch(
    formCard,
    /font-bold leading-snug tracking-tight text-ink transition-colors hover:text-brand-/,
    "el título ya no usa el tono de marca al hover",
  );
  assert.match(
    formCard,
    /tracking-tight text-ink transition-colors hover:text-\[#001eff\]/,
    "la transición de color se conserva: el cambio no da un salto",
  );
});

test("hoverStaysOnTheTitleButtonAndNowhereElse", () => {
  const titleButton = formCard.match(/<h3[\s\S]*?<\/h3>/)?.[0] ?? "";
  assert.match(titleButton, /hover:text-\[#001eff\]/, "el color vive en el botón del título");
  assert.match(titleButton, /\{form\.title\}/, "el botón sigue pintando el nombre del formulario");
  assert.doesNotMatch(publicFormCard, /001eff/, "las filas de administración no cambian");
});
