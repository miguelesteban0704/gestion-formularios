import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/*
 * Contrato: Provincia y Municipio se conectan con el NUEVO ChronoSelect
 * (requires) SOLO en la vista previa y la publicación del formulario
 * (FormView → FieldRenderer con el campo interactivo):
 *   - Provincia: ChronoSelect con `id={form-province-<field.id>}` (destino
 *     de la guía), el resto de props como antes.
 *   - Municipio: ChronoSelect con
 *     `requires={{ id: form-province-<primera Provincia>, met:
 *     Boolean(provinceAnswer), noun: "Municipios"/"Municipalities",
 *     selected: <etiqueta de la provincia elegida> }}`, tooltip
 *     `selectProvinceFirst` mientras espera y opciones solo con provincia
 *     respondida. Sin provincia respondida está bloqueado pero tocable:
 *     la guía (`guide()` de ChronoSelect) abre la Provincia.
 *
 * Alcance: el canvas del builder monta el campo `disabled` e inerte
 * (SortableField), así que allí NO se activa la conexión (sin `id` de
 * guía ni `requires`; el Municipio conserva su aspecto deshabilitado de
 * siempre, con el <p> de ayuda). Sin campo Provincia en el formulario,
 * tampoco hay requires: el Municipio queda deshabilitado.
 *
 * La limpieza del Municipio al cambiar de provincia la sigue haciendo
 * FormView.setAnswer (equivalente al setMunicipality("") del snippet).
 * La comprobación en vivo del panel de validación (ValidationSettings) monta
 * el propio FieldRenderer publicado, así que hereda ChronoSelect, `requires` y
 * la limpieza al cambiar de provincia sin mantener un render paralelo.
 */
const read = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

const fieldRenderer = read("components/public/FieldRenderer.jsx");
const formView = read("components/public/FormView.jsx");
const validationSettings = read("components/builder/ValidationSettings.jsx");
const sortableField = read("components/builder/SortableField.jsx");
const builder = read("pages/Builder.jsx");

const branch = (from, to) => {
  const a = fieldRenderer.indexOf(from);
  const b = to ? fieldRenderer.indexOf(to, a + from.length) : fieldRenderer.length;
  return fieldRenderer.slice(a, b);
};
const provinceBranch = branch('if (field.type === "province")', 'if (field.type === "municipality")');
const municipalityBranch = branch('if (field.type === "municipality")', 'if (field.type === "gender")');

test("provinceSelectCarriesGuideIdOnlyWhenInteractive", () => {
  assert.match(provinceBranch, /<ChronoSelect/, "Provincia se pinta con ChronoSelect");
  assert.match(
    provinceBranch,
    /id=\{!isDisabled \? `form-province-\$\{field\.id\}` : undefined\}/,
    "id determinista de guía solo fuera del canvas (campo interactivo)",
  );
  assert.match(provinceBranch, /icon=\{null\}/, "sin icono, como antes");
  assert.match(provinceBranch, /disabled=\{isDisabled\}/, "solo se deshabilita si el campo está deshabilitado");
  assert.doesNotMatch(provinceBranch, /<PremiumSelect|requires=/, "sin PremiumSelect en la rama de Provincia");
});

test("municipalityConnectsToProvinceViaChronoSelectRequires", () => {
  assert.match(municipalityBranch, /<ChronoSelect/, "Municipio se pinta con ChronoSelect");
  assert.match(
    municipalityBranch,
    /const provinceQuestion = \(questions \|\| \[\]\)\.find\(\(q\) => getSpecialFieldType\(q\) === "province"\);/,
    "la Provincia destino es la primera del mismo formulario",
  );
  assert.match(
    municipalityBranch,
    /const provinceLink = !isDisabled && provinceQuestion \? \{/,
    "la conexión solo se activa con el campo interactivo (vista previa/publicación, no canvas)",
  );
  assert.match(municipalityBranch, /id: `form-province-\$\{provinceQuestion\.id\}`/, "requires apunta al id de la Provincia");
  assert.match(municipalityBranch, /met: Boolean\(provinceAnswer\)/, "met depende de la provincia respondida");
  assert.match(municipalityBranch, /noun: lang === "es" \? "Municipios" : "Municipalities"/, "noun localizado");
  assert.match(
    municipalityBranch,
    /selected: provinceOptions\.find\(\(p\) => p\.value === provinceAnswer\)\?\.label/,
    "selected lleva la etiqueta de la provincia elegida (chip del nuevo diseño)",
  );
  assert.match(
    municipalityBranch,
    /tooltip=\{waitingForProvince \? t\("selectProvinceFirst"\) : undefined\}/,
    "mensaje de bloqueo localizado mientras espera",
  );
  assert.match(municipalityBranch, /requires=\{provinceLink\}/, "el requires construido es el que recibe el select");
  assert.match(
    municipalityBranch,
    /disabled=\{isDisabled \|\| \(!provinceLink && waitingForProvince\)\}/,
    "sin conexión posible (canvas o sin Provincia) queda deshabilitado; con conexión, tocable para la guía",
  );
  assert.match(
    municipalityBranch,
    /specialOptionsFor\("municipality", \{ province: provinceAnswer, language: lang \}\)/,
    "las opciones siguen saliendo de la provincia respondida",
  );
  assert.doesNotMatch(municipalityBranch, /<PremiumSelect/, "sin PremiumSelect en la rama de Municipio");
});

test("municipalityHelpTextOnlyWithoutLink", () => {
  assert.match(
    municipalityBranch,
    /waitingForProvince && !error && !provinceLink && \(/,
    "el <p> de ayuda solo aparece cuando no hay conexión (sin duplicar el mensaje del diseño nuevo)",
  );
});

test("changingProvinceStillClearsMunicipalityInFormView", () => {
  assert.match(
    formView,
    /changedType === "province" && getSpecialFieldType\(question\) === "municipality"\) \{\s*next\[question\.id\] = "";/,
    "FormView limpia el municipio al cambiar la provincia (setMunicipality(\"\") del snippet)",
  );
});

test("builderCanvasUntouchedAndLiveCheckReusesFieldRenderer", () => {
  assert.match(sortableField, /className="pointer-events-none text-fg dark:text-slate-100"/, "la fila del canvas conserva su envoltura inerte");
  assert.doesNotMatch(sortableField, /canvasPreview|previewAnswers|onPreviewAnswer/, "sin vista previa interactiva en el canvas");
  assert.doesNotMatch(builder, /previewAnswers|setPreviewAnswer/, "Builder sin estado de vista previa");
  assert.match(
    validationSettings,
    /<FieldRenderer[\s\S]*?field=\{field\}[\s\S]*?questions=\{questions\}/,
    "la comprobación en vivo monta el FieldRenderer publicado (con requires y opciones reales)",
  );
  assert.doesNotMatch(validationSettings, /provinceRaw|provinceSelectId|waitingForProvince|PremiumSelect/, "sin render paralelo de selects en la comprobación en vivo");
});
