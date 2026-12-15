import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { normalizeQuestion } from "../utils/formNormalize.js";
import { buildQuestionAnalytics } from "../services/analytics.service.js";
import { mergeInboxAnswers } from "../services/insights.service.js";
import { responsesToCsv } from "../utils/csv.js";

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

const columnas = [
  { value: 1, label: "Muy en desacuerdo", label_i18n: { es: "Muy en desacuerdo", en: "Strongly disagree" } },
  { value: 2, label: "En desacuerdo", label_i18n: { es: "En desacuerdo", en: "Disagree" } },
  { value: 3, label: "Neutral", label_i18n: { es: "Neutral", en: "Neutral" } },
  { value: 4, label: "De acuerdo", label_i18n: { es: "De acuerdo", en: "Agree" } },
  { value: 5, label: "Muy de acuerdo", label_i18n: { es: "Muy de acuerdo", en: "Strongly agree" } },
];

const formulario = {
  questions: [
    {
      id: "likert",
      type: "likert_matrix",
      label: "Valora el servicio",
      required: true,
      likertPreset: "agreement",
      likertColumns: columnas,
      options: [
        { id: "row-a", label: "La atención fue clara" },
        { id: "row-b", label: "El tiempo de espera fue breve" },
      ],
    },
  ],
};

const respuesta = (answers) => ({ answers });

test("normalizeQuestion_conservaElTipoLasFilasYLasColumnas", () => {
  const q = normalizeQuestion(
    {
      type: "likert_matrix",
      label: "Valora el servicio",
      required: true,
      likertPreset: "agreement",
      likertColumns: columnas,
      options: ["La atención fue clara", "El tiempo de espera fue breve"],
    },
    0,
    "es",
  );

  assert.equal(q.type, "likert_matrix");
  assert.deepEqual(
    q.options.map((o) => o.label),
    ["La atención fue clara", "El tiempo de espera fue breve"],
    "las afirmaciones viajan en `options`, como las opciones de siempre",
  );
  assert.ok(q.options.every((o) => o.id), "cada fila conserva un id (la clave de la respuesta)");
  assert.deepEqual(q.likertColumns.map((c) => c.value), [1, 2, 3, 4, 5]);
  assert.equal(q.likertColumns[0].label_i18n.en, "Strongly disagree");
  assert.equal(q.likertPreset, "agreement");
});

test("normalizeQuestion_saneaLasColumnasYSiembraLasDeAcuerdoCuandoFaltan", () => {
  const sanea = normalizeQuestion(
    {
      type: "likert_matrix",
      label: "Valora",
      likertColumns: [
        { value: 1, label: "Bajo" },
        { value: 1, label: "Duplicada" },
        { value: 0, label: "Ignorada" },
        "Directa",
      ],
      options: ["Afirmación uno", "Afirmación dos"],
    },
    0,
    "es",
  );
  assert.deepEqual(sanea.likertColumns.map((c) => c.value), [1, 2]);
  assert.equal(sanea.likertColumns[1].label, "Directa");

  const siembra = normalizeQuestion(
    { type: "likert_matrix", label: "Valora", options: ["Afile", "Bfile"] },
    0,
    "es",
  );
  assert.deepEqual(siembra.likertColumns.map((c) => c.value), [1, 2, 3, 4, 5]);
  assert.equal(siembra.likertColumns[0].label, "Muy en desacuerdo");
  assert.equal(siembra.likertPreset, "agreement");
});

test("laAnaliticaDesglosaCadaFilaPorColumnaConSuMedia", () => {
  const analitica = buildQuestionAnalytics(
    formulario,
    [
      respuesta([
        { questionId: "likert", value: { "row-a": 5, "row-b": 4 } },
      ]),
      respuesta([
        { questionId: "likert", value: { "row-a": 4, "row-b": 4 } },
      ]),
      respuesta([{ questionId: "likert", value: { "row-a": 1 } }]),
      respuesta([]),
    ],
    "en",
  );

  const q = analitica.find((item) => item.id === "likert");
  assert.equal(q.responses, 4);
  assert.equal(q.total, 3, "quien envió la matriz vacía no cuenta como contestada");
  assert.equal(q.skipped, 1);
  assert.deepEqual(
    q.columns.map((c) => c.label),
    ["Strongly disagree", "Disagree", "Neutral", "Agree", "Strongly agree"],
    "las columnas viajan en el idioma pedido",
  );

  const filaA = q.breakdown.find((b) => b.label === "La atención fue clara");
  assert.equal(filaA.count, 3);
  assert.equal(filaA.averageScore, 3.33);
  assert.deepEqual(
    filaA.distribution.map((d) => [d.value, d.count]),
    [[1, 1], [2, 0], [3, 0], [4, 1], [5, 1]],
  );

  const filaB = q.breakdown.find((b) => b.label === "El tiempo de espera fue breve");
  assert.equal(filaB.count, 2);
  assert.equal(filaB.averageScore, 4);
});

test("laBandejaRecibeLasAfirmacionesYLasColumnasParaNombrarLaRespuesta", () => {
  // Lo guardado es `{ [rowId]: valor }`: sin las opciones y columnas del
  // formulario actual la bandeja solo puede pintar «opt_…: 3». La fusión
  // adjunta la definición (también a la respuesta vacía) para resolverla.
  const stored = [
    { questionId: "likert", label: "Valora el servicio", type: "likert_matrix", value: { "row-a": 3, "row-b": 5 } },
  ];
  const merged = mergeInboxAnswers(stored, formulario.questions);
  assert.deepEqual(merged[0].options.map((o) => o.id), ["row-a", "row-b"]);
  assert.deepEqual(merged[0].likertColumns.map((c) => c.value), [1, 2, 3, 4, 5]);

  const vacia = mergeInboxAnswers([], formulario.questions);
  assert.equal(vacia[0].value, null);
  assert.deepEqual(vacia[0].options.map((o) => o.id), ["row-a", "row-b"]);
  assert.deepEqual(vacia[0].likertColumns.map((c) => c.value), [1, 2, 3, 4, 5]);
});

test("laAnaliticaResuelveLaAfirmacionDesdeLabel_i18nYDesdeLaFormaObjeto", () => {
  const form = {
    questions: [
      {
        ...formulario.questions[0],
        options: [
          { id: "row-a", label: "La atención fue clara", label_i18n: { es: "La atención fue clara", en: "Care was clear" } },
          { id: "row-b", label: { es: "El tiempo de espera fue breve" } },
        ],
      },
    ],
  };
  const q = buildQuestionAnalytics(
    form,
    [respuesta([{ questionId: "likert", value: { "row-a": 4, "row-b": 2 } }])],
    "en",
  ).find((item) => item.id === "likert");
  assert.deepEqual(
    q.breakdown.map((b) => b.label),
    ["Care was clear", "El tiempo de espera fue breve"],
    "la fila se nombra por su texto (label_i18n del idioma o el respaldo {es}), nunca por su id ni como objeto",
  );
  assert.ok(q.breakdown.every((b) => typeof b.label === "string" && b.label.trim()), "toda etiqueta del desglose es texto");
});

test("elCsvEscribeLaMatrizComoAfirmacionColumnaYNoComoObjeto", () => {
  const csv = responsesToCsv(formulario, [
    {
      submittedAt: "2026-12-15T10:00:00.000Z",
      completionTime: 42,
      answers: [{ questionId: "likert", value: { "row-b": 4, "row-a": 5 } }],
    },
  ]);
  assert.ok(csv.includes("La atención fue clara: Muy de acuerdo"), "primera afirmación con su columna");
  assert.ok(csv.includes("El tiempo de espera fue breve: De acuerdo"), "segunda afirmación con su columna");
  assert.doesNotMatch(csv, /\[object Object\]/, "el mapa no se coce a «[object Object]»");
});

test("responseService_validaLaMatrizAntesQueElBloqueGenericoDeOpciones", () => {
  const source = read("services/response.service.js");
  assert.match(source, /likert_matrix/, "el servicio conoce el tipo");
  // La rama Likert debe ir antes del bloque OPTION_FIELD_TYPES: con el tipo en
  // esa lista, el bloque genérico cosería el mapa a "[object Object]" y
  // rechazaría toda respuesta válida.
  const likertAt = source.indexOf('"likert_matrix"');
  const genericAt = source.indexOf("OPTION_FIELD_TYPES.includes(q.type)");
  assert.ok(likertAt > 0, "hay rama likert");
  assert.ok(likertAt < genericAt, "la rama likert manda sobre el bloque genérico");
});
