import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

/* La configuración de cada campo ya no lleva la sección «Idioma de edición»
   (el selector es/en junto a las opciones): editar los textos de un campo
   sigue el idioma de la interfaz de la app. El modelo i18n por campo
   (`label_i18n`, `options[].label_i18n`…) se conserva intacto —solo cambia
   qué idioma se está editando—, así que los formularios multilingües no
   pierden su traducción ya guardada. */

test("fieldSettings_sinSeccionDeIdiomaDeEdicion", () => {
  const source = read("src/components/builder/FieldSettings.jsx");

  assert.doesNotMatch(
    source,
    /editingLanguage/,
    "sin el rótulo «Idioma de edición» en el panel del campo",
  );
  assert.doesNotMatch(
    source,
    /setActiveLang/,
    "sin estado de idioma por campo: nadie lee ni cambia un idioma de edición",
  );
  // La edición sigue al idioma de la interfaz (antes: estado propio del campo).
  assert.match(
    source,
    /const activeLang = language;/,
    "los textos se editan en el idioma de la interfaz de la app",
  );
});

test("fieldSettings_elModeloI18nPorCampoSigueIntacto", () => {
  const source = read("src/components/builder/FieldSettings.jsx");

  // Las lecturas/escrituras por idioma no desaparecen: siguen usando
  // `activeLang`, ahora derivado del idioma de la interfaz.
  assert.match(source, /getI18nValue\(field\.label_i18n, activeLang/);
  assert.match(source, /setI18nValue\(o\.label_i18n, activeLang/);
  assert.match(source, /getI18nValue\(column\.label_i18n, activeLang/);
});

test("lasClavesEditingLanguageYaNoExistenEnNingunIdioma", () => {
  const source = read("src/contexts/LanguageContext.jsx");
  assert.equal(source.split("editingLanguage:").length - 1, 0, "sin clave editingLanguage (en/es)");
  assert.equal(
    source.split("editingLanguageHint:").length - 1,
    0,
    "sin clave editingLanguageHint (en/es), huérfana desde el primer uso",
  );
});
