import assert from "node:assert/strict";
import test from "node:test";
import { normalizeQuestion, normalizeScale } from "../utils/formNormalize.js";

/* Los rótulos por valor de una escala (`scale.labels`) son aditivos: viajan
   solo cuando el autor (o el modelo) escribió texto para algún valor, y una
   escala sin rótulos conserva exactamente su forma anterior. */
test("normalizeScaleConservaLosRotulosPorValor", () => {
  const escala = normalizeScale({
    min: 1,
    max: 5,
    labels: ["Pésimo a mi manera", "", "Regular", "", "Excelente a mi manera"],
  });
  assert.deepEqual(escala.labels, ["Pésimo a mi manera", "", "Regular", "", "Excelente a mi manera"]);
});

test("normalizeScaleSinTextosNoAnadeLaClave", () => {
  const escala = normalizeScale({ min: 1, max: 5, minLabel: "Bajo", maxLabel: "Alto" });
  assert.deepEqual(escala, { min: 1, max: 5, minLabel: "Bajo", maxLabel: "Alto" });

  const vacia = normalizeScale({ min: 1, max: 5, labels: ["", "  "] });
  assert.equal("labels" in vacia, false);
});

test("normalizeScaleAceptaElObjetoPorValorDeLaIA", () => {
  const escala = normalizeScale({ min: 2, max: 4, labels: { "2": "Bajo", "4": "Alto" } });
  assert.deepEqual(escala.labels, ["Bajo", "", "Alto"]);
});

test("normalizeQuestionPropagaLosRotulosDeLaEscala", () => {
  const question = normalizeQuestion(
    {
      type: "score_rating",
      label: "¿Cómo va todo?",
      scale: { min: 1, max: 5, labels: ["Nada", "", "", "", "Todo"] },
    },
    0,
    "es",
  );
  assert.equal(question.type, "score_rating");
  assert.deepEqual(question.scale.labels, ["Nada", "", "", "", "Todo"]);
});
