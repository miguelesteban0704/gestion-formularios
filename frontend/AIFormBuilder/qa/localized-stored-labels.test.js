import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { localizedStoredLabel } from "../src/lib/i18n.js";

/**
 * Las etiquetas de pregunta viajan guardadas con el idioma de creación
 * (plantillas/IA). En el detalle de respuestas y el desglose deben verse
 * localizadas con LanguageContext: «Edad», «¿Cuál es su género?»,
 * «Provincia» y «Municipio» no son textos fijos.
 *
 * El `t` de la prueba se construye desde el propio LanguageContext.jsx
 * (sección en/es) para verificar que las claves existen en ambos idiomas
 * con los valores esperados.
 */

const ctx = readFileSync(new URL("../src/contexts/LanguageContext.jsx", import.meta.url), "utf8");
const enAt = ctx.search(/^\s*en:\s*\{/m);
const esAt = enAt + ctx.slice(enAt).search(/^\s*es:\s*\{/m);
const sections = {
  en: ctx.slice(enAt, esAt),
  es: ctx.slice(esAt),
};
const valueOf = (lang, key) => {
  const m = sections[lang].match(new RegExp(`^\\s*${key}:\\s*"([^"]*)"`, "m"));
  return m ? m[1] : null;
};
const tFor = (lang) => (key) => valueOf(lang, key) ?? key;

test("known template labels localize through LanguageContext keys", () => {
  const en = tFor("en");
  const es = tFor("es");
  const cases = [
    ["Edad", "number", "labelAge"],
    ["¿Cuál es su género?", "gender", "labelGenderQuestion"],
    ["Provincia", "province", "field_province"],
    ["Municipio", "municipality", "field_municipality"],
  ];
  for (const [stored, type, key] of cases) {
    assert.equal(localizedStoredLabel(stored, type, en), valueOf("en", key), `${key} (en)`);
    assert.equal(localizedStoredLabel(stored, type, es), valueOf("es", key), `${key} (es)`);
    assert.ok(valueOf("en", key), `${key} existe en inglés`);
    assert.ok(valueOf("es", key), `${key} existe en español`);
  }
});

test("english defaults stored by templates also localize", () => {
  assert.equal(localizedStoredLabel("Province", "province", tFor("es")), "Provincia");
  assert.equal(localizedStoredLabel("Age", "number", tFor("es")), "Edad");
  assert.equal(localizedStoredLabel("What is your gender?", "gender", tFor("es")), "¿Cuál es su género?");
});

test("field-type defaults stored in FIELD_DEFS localize by type", () => {
  assert.equal(localizedStoredLabel("Texto corto", "short_text", tFor("en")), valueOf("en", "field_short_text"));
  assert.equal(localizedStoredLabel("Multiple Choice", "radio", tFor("es")), valueOf("es", "field_radio"));
});

test("authored questions keep their exact wording", () => {
  const custom = "¿Cuál es su trabajo ideal?";
  assert.equal(localizedStoredLabel(custom, "short_text", tFor("en")), custom);
  assert.equal(localizedStoredLabel(custom, "short_text", tFor("es")), custom);
  const noLabel = localizedStoredLabel("", "number", tFor("en"));
  assert.equal(noLabel, valueOf("en", "field_number"));
});
