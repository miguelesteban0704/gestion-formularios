import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";
import { FIELD_DEFS, createField } from "../src/lib/fieldTypes.js";
import {
  LIKERT_PRESETS,
  defaultLikertColumns,
  likertColumnsOf,
  isLikertComplete,
  blankLikertColumns,
  MAX_LIKERT_COLUMNS,
} from "../src/lib/likertScale.js";
import { validateField } from "../src/lib/validate.js";
import { localizedStoredLabel } from "../src/lib/i18n.js";
import { answerDisplay } from "../src/lib/responseDisplay.js";

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

const field = () => ({
  id: "q-likert",
  type: "likert_matrix",
  label: "Valora el servicio",
  required: true,
  options: [
    { id: "row-a", label: "La atención fue clara" },
    { id: "row-b", label: "El tiempo de espera fue breve" },
  ],
  likertPreset: "agreement",
  likertColumns: defaultLikertColumns("agreement"),
});

test("likert_matrix_apareceEnOpcionesYNoEstaOculto", () => {
  const def = FIELD_DEFS.likert_matrix;
  assert.ok(def, "existe la definición del campo");
  assert.equal(def.group, "choice", "vive en el grupo «Opciones» de la paleta");
  assert.equal(def.hidden, undefined, "no está oculto: se ofrece en el lienzo");
  assert.equal(def.hasOptions, true, "las filas (afirmaciones) reusan el editor de opciones");

  const palette = read("src/components/builder/FieldPalette.jsx");
  assert.match(palette, /likert_matrix:/, "la paleta etiqueta el campo en ambos idiomas");
});

test("createField_likertNaceConFilasYLaEscalaDeAcuerdo", () => {
  const created = createField("likert_matrix");
  assert.equal(created.type, "likert_matrix");
  assert.ok(created.options.length >= 2, "nace con filas para responder");
  assert.ok(created.options.every((o) => o.id), "cada fila tiene id estable (la clave de la respuesta)");

  const columns = likertColumnsOf(created, "es");
  assert.deepEqual(columns.map((c) => c.value), [1, 2, 3, 4, 5]);
  assert.deepEqual(
    columns.map((c) => c.label),
    LIKERT_PRESETS.agreement.es,
  );
  assert.deepEqual(
    likertColumnsOf(created, "en").map((c) => c.label),
    LIKERT_PRESETS.agreement.en,
  );
});

test("likertColumnsOf_resuelveElIdiomaYPriorizaElTextoDelAutor", () => {
  const custom = {
    ...field(),
    likertColumns: [
      { value: 1, label: "Pésimo", label_i18n: { es: "Pésimo", en: "Terrible" } },
      { value: 2, label: "Genial" },
      { value: 2, label: "Duplicada" },
      { value: 0, label: "Ignorada" },
    ],
  };
  assert.deepEqual(likertColumnsOf(custom, "en"), [
    { value: 1, label: "Terrible" },
    { value: 2, label: "Genial" },
  ]);

  // Sin columnas guardadas (formulario viejo o mínimo): el preset de acuerdo.
  assert.deepEqual(
    likertColumnsOf({ likertColumns: [] }, "es").map((c) => c.label),
    LIKERT_PRESETS.agreement.es,
  );
});

test("isLikertComplete_exigeTodasLasFilas", () => {
  const rows = field().options;
  assert.equal(isLikertComplete(rows, {}), false);
  assert.equal(isLikertComplete(rows, { "row-a": 3 }), false);
  assert.equal(isLikertComplete(rows, { "row-a": 3, "row-b": 5 }), true);
  assert.equal(isLikertComplete([], { "row-a": 3 }), false);
});

test("validateField_likertObligatorioPideCadaFilaYRechazaValoresFueraDeLaEscala", () => {
  const t = (key) => key;
  assert.equal(validateField(field(), {}, t, "es"), "likertIncomplete");
  assert.equal(validateField(field(), { "row-a": 3 }, t, "es"), "likertIncomplete");
  assert.equal(
    validateField(field(), { "row-a": 3, "row-b": 5 }, t, "es"),
    null,
    "completo pasa",
  );
  assert.equal(
    validateField(field(), { "row-a": 3, "row-b": 99 }, t, "es"),
    "likertInvalidValue",
    "un valor que no es una columna se rechaza",
  );
  assert.equal(
    validateField(field(), { "row-a": 3, "otra-fila": 5 }, t, "es"),
    "likertInvalidValue",
    "una clave que no es fila es un valor inválido, igual que en el backend",
  );

  const optional = { ...field(), required: false };
  assert.equal(validateField(optional, {}, t, "es"), null, "opcional vacío pasa");
  assert.equal(
    validateField(optional, { "row-a": 2 }, t, "es"),
    null,
    "opcional parcial pasa: quien no conteste una fila, no se le bloquea",
  );
});

test("elRendererYElEditorConectanLaMatriz", () => {
  const renderer = read("src/components/public/FieldRenderer.jsx");
  assert.match(renderer, /field\.type === "likert_matrix"/);
  assert.match(renderer, /<LikertMatrix/);
  assert.match(renderer, /likertColumnsOf\(field, lang\)/);

  const settings = read("src/components/builder/FieldSettings.jsx");
  assert.match(settings, /LikertColumnsEditor/, "el panel edita las columnas de la escala");
  assert.match(settings, /likertPreset/, "el panel ofrece los presets de la escala");
  // «Personalizada» debe persistirse al elegirla en el select: el control es
  // controlado por `field.likertPreset`, así que una rama que solo retorna
  // hace que el trigger vuelva al preset anterior nada más soltar el clic.
  // Y al entrar en el modo personalizado las columnas nacen EN BLANCO: si
  // conservaran los textos del preset anterior, «Personalizada» se vería
  // idéntica a ese preset (p. ej. a Frecuencia: Nunca…Siempre).
  assert.match(
    settings,
    /preset === "custom"\) \{[\s\S]*?set\(\{\s*likertPreset: "custom",\s*likertColumns: blankLikertColumns\(columns\.length\)/,
    "elegir «Personalizada» guarda el modo custom con las columnas en blanco",
  );
  assert.doesNotMatch(
    settings,
    /if \(preset === "custom"\) return;/,
    "la rama custom no puede limitarse a retornar sin guardar",
  );
  // Re-elegir «Personalizada» estando ya en personalizada no debe borrar lo
  // que la persona ya escribió a mano.
  assert.match(
    settings,
    /field\.likertPreset !== "custom"/,
    "el vaciado solo ocurre al entrar en el modo, no al re-elegirlo",
  );

  const validation = read("src/components/builder/ValidationSettings.jsx");
  assert.match(
    validation,
    /<FieldRenderer[\s\S]*?field=\{field\}/,
    "la prueba en vivo del panel de validación reutiliza FieldRenderer (y con él la matriz publicada)",
  );

  const analyticsChart = read("src/components/analytics/QuestionChart.jsx");
  assert.match(analyticsChart, /likert_matrix/, "las estadísticas saben dibujar la matriz");
});

test("elNombreVisibleEsMatrizDeOpciones", () => {
  // El nombre visible del campo vive en el LanguageContext (ambas claves, ambos
  // idiomas) y la paleta muestra exactamente ese nombre: nada de «Matriz Likert».
  const lang = read("src/contexts/LanguageContext.jsx");
  assert.match(lang, /field_likert_matrix: "Matriz de opciones"/);
  assert.match(lang, /field_likert_matrix: "Options Matrix"/);
  assert.match(lang, /likert_matrix: "Matriz de opciones"/);
  assert.match(lang, /likert_matrix: "Options Matrix"/);
  assert.doesNotMatch(lang, /Matriz Likert|Likert Matrix/, "el diccionario ya no usa el nombre viejo");

  const palette = read("src/components/builder/FieldPalette.jsx");
  assert.match(palette, /likert_matrix: "Matriz de opciones"/);
  assert.match(palette, /likert_matrix: "Options Matrix"/);
  assert.doesNotMatch(palette, /Matriz Likert|Likert Matrix/, "la paleta ya no usa el nombre viejo");

  // La etiqueta por defecto del campo nuevo nace con el nombre nuevo (como
  // `importancia`) y el respaldo del renderer deja de decir «Likert Matrix».
  assert.equal(FIELD_DEFS.likert_matrix.label, "Matriz de opciones");
  const renderer = read("src/components/public/FieldRenderer.jsx");
  assert.match(renderer, /likert_matrix: "Options Matrix"/);
});

test("laEtiquetaPorDefectoAnteriorSeResuelveAlNombreDelDiccionario", () => {
  const dict = { field_likert_matrix: "Matriz de opciones" };
  const t = (k) => dict[k] ?? k;
  // Un campo creado antes del renombre guarda «Likert Matrix» (o «Matriz
  // Likert») como etiqueta: en lienzo, vista previa y respuestas debe verse
  // con el nombre actual del LanguageContext, nunca el texto viejo crudo.
  assert.equal(localizedStoredLabel("Likert Matrix", "likert_matrix", t), "Matriz de opciones");
  assert.equal(localizedStoredLabel("Matriz Likert", "likert_matrix", t), "Matriz de opciones");
  assert.equal(localizedStoredLabel("Matriz de opciones", "likert_matrix", t), "Matriz de opciones");
  // Una etiqueta escrita por la persona no se toca nunca.
  assert.equal(localizedStoredLabel("Valora el servicio", "likert_matrix", t), "Valora el servicio");
});

test("elLienzoYLaVistaPreviaResuelvenLaEtiquetaHeredada", () => {
  const renderer = read("src/components/public/FieldRenderer.jsx");
  assert.match(renderer, /LEGACY_DEFAULT_LABELS/, "el renderer reconoce las etiquetas por defecto anteriores al renombre");
  assert.match(renderer, /likert_matrix: \["Likert Matrix", "Matriz Likert"\]/);

  const sortable = read("src/components/builder/SortableField.jsx");
  assert.match(
    sortable,
    /localizedStoredLabel\(translateText\(field\.label\), field\.type, t\)/,
    "el título de la tarjeta del lienzo resuelve la etiqueta guardada vía LanguageContext",
  );

  const settings = read("src/components/builder/FieldSettings.jsx");
  assert.match(
    settings,
    /const labelValue = rawLabel \? localizedStoredLabel\(rawLabel, field\.type, t\) : rawLabel;/,
    "el panel muestra en el título el nombre actual cuando el texto guardado es el por defecto",
  );
  assert.match(settings, /value=\{labelValue\}/);
});

test("addOption_creaLaOpcionConEtiquetaDeTextoYNoUnObjetoI18n", () => {
  // «Añadir opción» (afirmaciones) guardaba `label: { [activeLang]: "Option N" }`:
  // un objeto en vez del texto de siempre. Al pintarse la fila en el lienzo,
  // React reventaba con «Objects are not valid as a React child (found: object
  // with keys {es})». La forma correcta es la del resto de opciones: `label`
  // como string y el idioma activo en `label_i18n`.
  const settings = read("src/components/builder/FieldSettings.jsx");
  assert.doesNotMatch(
    settings,
    /label: \{ \[activeLang\]:/,
    "ningún alta guarda la etiqueta como objeto {es}",
  );
  assert.match(
    settings,
    /label: text,\s*label_i18n: \{ \[activeLang\]: text \}/,
    "la opción nueva nace con label de texto y su label_i18n",
  );
  assert.match(
    settings,
    /label: otherText,\s*label_i18n: \{ \[activeLang\]: otherText \}/,
    "el alta de «Otros» (gemela) usa la misma forma",
  );
});

test("renderSSR_unaOpcionGuardadaComoObjetoNoRompeLaMatriz", async () => {
  // Defensa ante datos ya guardados con la forma corrupta (`label: {es}`):
  // el campo debe pintarse mostrando el texto, nunca reventar React.
  const vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });

  try {
    const [{ FieldRenderer }, { LanguageProvider }] = await Promise.all([
      vite.ssrLoadModule("/src/components/public/FieldRenderer.jsx"),
      vite.ssrLoadModule("/src/contexts/LanguageContext.jsx"),
    ]);
    const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: { getItem: (key) => (key === "formly_language" ? "es" : null) },
    });
    let html;
    try {
      html = renderToStaticMarkup(
        React.createElement(
          LanguageProvider,
          null,
          React.createElement(FieldRenderer, {
            field: {
              ...field(),
              options: [
                ...field().options,
                { id: "row-c", label: { es: "Option 3" }, value: "" },
              ],
            },
            value: {},
            onChange: () => {},
            language: "es",
            disabled: true,
          }),
        ),
      );
    } finally {
      if (previousStorage) {
        Object.defineProperty(globalThis, "localStorage", previousStorage);
      } else {
        delete globalThis.localStorage;
      }
    }
    assert.ok(html.includes("Option 3"), "la fila guardada como objeto se pinta con su texto");
    assert.ok(html.includes("La atención fue clara"), "el resto de filas se pinta igual");
  } finally {
    await vite.close();
  }
});

test("blankLikertColumns_naceSinTextosConLosValoresEnOrden", () => {
  assert.deepEqual(blankLikertColumns(3), [
    { value: 1, label: "", label_i18n: { es: "", en: "" } },
    { value: 2, label: "", label_i18n: { es: "", en: "" } },
    { value: 3, label: "", label_i18n: { es: "", en: "" } },
  ]);
  // El conteo se acota a una escala usable: ni cero ni desbordada.
  assert.equal(blankLikertColumns(0).length, 2);
  assert.equal(blankLikertColumns(99).length, MAX_LIKERT_COLUMNS);
  assert.equal(blankLikertColumns(undefined).length, 5);

  // Sin textos, el render cae al número de la columna (degradación existente).
  const field = { likertPreset: "custom", likertColumns: blankLikertColumns(3) };
  assert.deepEqual(
    likertColumnsOf(field, "es").map((c) => c.label),
    ["1", "2", "3"],
  );
});

test("cadaClaveDeIdiomaDeLaMatrizExisteEnEspanolYEnIngles", () => {
  const source = read("src/contexts/LanguageContext.jsx");
  const keys = [
    "field_likert_matrix",
    "likertRows",
    "likertColumns",
    "likertPreset",
    "likertPresetAgreement",
    "likertPresetSatisfaction",
    "likertPresetFrequency",
    "likertIncomplete",
    "likertInvalidValue",
    "likertColumnPlaceholder",
    "addLikertColumn",
  ];
  for (const key of keys) {
    const occurrences = source.split(key).length - 1;
    assert.ok(occurrences >= 2, `${key} debe existir en es y en en (hay ${occurrences})`);
  }
});

test("answerDisplay_laMatrizSeLeePorAfirmacionYColumnaEnElOrdenDelFormulario", () => {
  const t = (k) => k;
  // La persona respondió en orden inverso al del formulario (primero la
  // segunda fila): la lectura sigue el orden de las afirmaciones, no el del
  // clic, y cada valor se nombra con el texto de su columna en el idioma.
  const answer = { type: "likert_matrix", value: { "row-b": 5, "row-a": 2 } };
  assert.equal(
    answerDisplay(answer, t, field(), "en"),
    "La atención fue clara: Disagree\nEl tiempo de espera fue breve: Strongly agree",
  );
  assert.equal(
    answerDisplay(answer, t, field(), "es"),
    "La atención fue clara: En desacuerdo\nEl tiempo de espera fue breve: Muy de acuerdo",
  );
});

test("answerDisplay_sinPreguntaCompletaNoInventaTextoYLaBandejaSeAutoResuelve", () => {
  const t = (k) => k;
  const question = {
    ...field(),
    options: [
      { id: "r1", label: "Afirmación uno", label_i18n: { es: "Afirmación uno", en: "Statement one" } },
    ],
    likertColumns: [
      { value: 3, label: "Neutral", label_i18n: { es: "Neutral", en: "Neutral three" } },
    ],
  };
  // Forma enriquecida de la bandeja: la propia respuesta trae options y
  // likertColumns, así que se pasa a sí misma como pregunta y se resuelve.
  const enriched = { type: "likert_matrix", value: { r1: 3 }, ...question };
  assert.equal(answerDisplay(enriched, t, enriched, "en"), "Statement one: Neutral three");
  assert.equal(answerDisplay(enriched, t, enriched, "es"), "Afirmación uno: Neutral");
  // Sin definición (formulario borrado): queda el id y el número, que es lo
  // único recuperable; nunca debe pasar cuando el formulario existe.
  assert.equal(answerDisplay({ type: "likert_matrix", value: { r1: 3 } }, t, null, "es"), "r1: 3");
});

test("answerDisplay_importanciaTambienResuelveLaAfirmacionPorSuTexto", () => {
  const t = (k) => k;
  const question = {
    type: "importancia",
    options: [{ id: "o1", label: "Uno", label_i18n: { es: "Uno", en: "One" } }],
  };
  const answer = { type: "importancia", value: { o1: 4 } };
  assert.equal(answerDisplay(answer, t, question, "en"), "One: 4");
  assert.equal(answerDisplay(answer, t, question, "es"), "Uno: 4");
});

test("renderSSR_laMatrizPintaFilasColumnasYLaEleccionMarcada", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });

  try {
    const { LikertMatrix } = await vite.ssrLoadModule("/src/components/ui/LikertMatrix.jsx");
    const html = renderToStaticMarkup(
      React.createElement(LikertMatrix, {
        label: "Valora el servicio",
        rows: field().options,
        columns: likertColumnsOf(field(), "es"),
        value: { "row-a": 5 },
        onChange: () => {},
        required: true,
        language: "es",
      }),
    );
    assert.ok(html.includes("La atención fue clara"), "pinta la primera fila");
    assert.ok(html.includes("El tiempo de espera fue breve"), "pinta la segunda fila");
    assert.ok(html.includes("Muy en desacuerdo"), "pinta la cabecera de la escala");
    assert.ok(html.includes("Muy de acuerdo"), "pinta el extremo alto de la escala");
    assert.ok(html.includes('checked=""'), "la respuesta guardada se ve marcada");
  } finally {
    await vite.close();
  }
});
