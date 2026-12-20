import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { localizedStoredLabel } from "../src/lib/i18n.js";

/**
 * Dos regresiones del builder:
 *  1. La etiqueta de la pregunta se edita en un input controlado cuyo `value`
 *     pasa por `localizedStoredLabel`. Si esa función recorta espacios, el
 *     usuario no puede escribir un nombre con espacios (los finales desaparecen
 *     en cuanto React vuelve a pintar). Debe conservar el texto tal cual.
 *  2. La opción «Misma Pregunta» del editor de condiciones se resuelve desde el
 *     LanguageContext (clave `sameQuestion`) y se ofrece también en el campo
 *     «Matriz de opciones», con el texto en minúsculas «Misma pregunta».
 */

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

const ctx = read("src/contexts/LanguageContext.jsx");
const enAt = ctx.search(/^\s*en:\s*\{/m);
const esAt = enAt + ctx.slice(enAt).search(/^\s*es:\s*\{/m);
const sections = { en: ctx.slice(enAt, esAt), es: ctx.slice(esAt) };
const valueOf = (lang, key) => {
  const m = sections[lang].match(new RegExp(`^\\s*${key}:\\s*"([^"]*)"`, "m"));
  return m ? m[1] : null;
};
const tFor = (lang) => (key) => valueOf(lang, key) ?? key;

test("la etiqueta de la pregunta conserva los espacios escritos", () => {
  const en = tFor("en");
  const es = tFor("es");
  const authored = [
    "Mi pregunta con espacios",
    "  pregunta con espacio delante",
    "pregunta con espacio detrás  ",
    "  pregunta con espacios a ambos lados  ",
  ];
  for (const label of authored) {
    assert.equal(localizedStoredLabel(label, "short_text", es), label, `es: ${JSON.stringify(label)}`);
    assert.equal(localizedStoredLabel(label, "short_text", en), label, `en: ${JSON.stringify(label)}`);
  }
});

test("sameQuestion existe en ambos idiomas con el texto esperado", () => {
  assert.equal(valueOf("es", "sameQuestion"), "Misma pregunta");
  assert.equal(valueOf("en", "sameQuestion"), "Same Question");
});

test("el editor de condiciones ofrece Misma Pregunta (desde LanguageContext) en Matriz de opciones", () => {
  const source = read("src/components/builder/FieldSettings.jsx");
  const editor = source.slice(source.indexOf("function ConditionEditor"));

  // La opción se construye con la clave traducida, no con un literal.
  assert.match(
    editor,
    /\{\s*value:\s*"__same_field__",\s*label:\s*t\("sameQuestion"\)/,
    "la etiqueta sale del LanguageContext",
  );

  // No debe quedar la exclusión que ocultaba la opción en la matriz.
  assert.doesNotMatch(
    editor,
    /field\.type\s*===\s*"likert_matrix"[\s\S]{0,160}\?\s*\[\]\s*:/,
    "la matriz de opciones también ofrece la opción",
  );
});
