import assert from "node:assert/strict";
import test from "node:test";
import { mergeInboxAnswers } from "../services/insights.service.js";

/**
 * La bandeja de entrada debe mostrar TODAS las preguntas del formulario con
 * su respuesta. Lo guardado solo trae lo contestado y visible al enviar (el
 * backend omite las vacías), así que sin esta fusión un formulario largo
 * enseñaba solo las primeras preguntas.
 */

const questions = [
  { id: "q1", label: "Nombre", type: "short_text" },
  { id: "s1", label: "Sección", type: "section" },
  { id: "q2", label: "Correo", type: "email" },
  { id: "q3", label: "Edad", type: "number" },
  { id: "q4", label: "Provincia", type: "dropdown" },
  { id: "q5", label: "Municipio", type: "dropdown" },
  { id: "q6", label: "Género", type: "single" },
  { id: "q7", label: "¿Trabaja?", type: "yes_no" },
  { id: "q8", label: "Importancia", type: "importancia" },
  { id: "q9", label: "Observaciones", type: "long_text" },
  { id: "p1", label: "Texto fijo", type: "paragraph" },
];

test("every question appears, in form order, answered or not", () => {
  const stored = [
    { questionId: "q1", label: "Nombre", type: "short_text", value: "Ana" },
    { questionId: "q2", label: "Correo", type: "email", value: "ana@example.com" },
    { questionId: "q3", label: "Edad", type: "number", value: 31 },
    { questionId: "q4", label: "Provincia", type: "dropdown", value: "La Habana" },
    { questionId: "q5", label: "Municipio", type: "dropdown", value: "Plaza" },
    { questionId: "q6", label: "Género", type: "single", value: "Femenino" },
  ];
  const merged = mergeInboxAnswers(stored, questions);
  assert.equal(merged.length, 9, "9 preguntas respondibles (sin sección ni párrafo)");
  assert.deepEqual(
    merged.map((a) => a.questionId),
    ["q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8", "q9"],
  );
  assert.equal(merged[0].value, "Ana");
  assert.equal(merged[5].value, "Femenino");
  assert.equal(merged[6].value, null, "sin contestar viaja con value null");
  assert.equal(merged[7].value, null);
  assert.equal(merged[8].value, null);
  assert.equal(merged[6].label, "¿Trabaja?");
  assert.equal(merged[6].type, "yes_no");
});

test("static field types never become answers", () => {
  const merged = mergeInboxAnswers([], questions);
  assert.ok(merged.every((a) => !["section", "paragraph"].includes(a.type)));
});

test("stored answers are preserved as-is, otherText included", () => {
  const stored = [
    { questionId: "q6", label: "Género", type: "single", value: "other", otherText: "Libre" },
  ];
  const merged = mergeInboxAnswers(stored, questions);
  const found = merged.find((a) => a.questionId === "q6");
  assert.equal(found, stored[0]);
});

test("answers whose question was deleted are kept at the end", () => {
  const stored = [
    { questionId: "gone", label: "Borrada", type: "short_text", value: "dato" },
  ];
  const merged = mergeInboxAnswers(stored, questions);
  assert.equal(merged.length, 10);
  assert.equal(merged[merged.length - 1].questionId, "gone");
  assert.equal(merged[merged.length - 1].value, "dato");
});

test("tolerates missing or malformed inputs", () => {
  assert.deepEqual(mergeInboxAnswers(undefined, undefined), []);
  assert.equal(mergeInboxAnswers(null, questions).length, 9);
  assert.equal(mergeInboxAnswers([], null).length, 0);
});
