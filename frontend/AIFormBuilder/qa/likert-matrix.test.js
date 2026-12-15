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
  assert.match(validation, /likert_matrix/, "la prueba en vivo del panel de validación conoce el tipo");

  const analyticsChart = read("src/components/analytics/QuestionChart.jsx");
  assert.match(analyticsChart, /likert_matrix/, "las estadísticas saben dibujar la matriz");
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
