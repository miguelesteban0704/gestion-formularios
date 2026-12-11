import assert from "node:assert/strict";
import test from "node:test";
import { buildTopFormHistory } from "../services/insights.service.js";

/* El mini-histograma del tooltip de «Formularios destacados» debe pintar la
   barra en el día en que SE DIERON las respuestas del formulario. Con la
   ventana de los últimos 7 días naturales, un formulario con respuestas de
   semanas atrás salía todo a cero (hoy 2026-12-11; respuestas reales del
   2026-11-13 al 2026-11-30, con pico de 6 el día 16). Por eso la serie se
   ancla a los últimos 7 días DISTINTOS CON respuestas de ese formulario. */

const HOY = new Date(2026, 11, 11); // 2026-12-11

const fila = (date, count, hour = 10) => ({ date, hour, count });

test("anclaEnLosDiasRealesConRespuestasAunqueSeanDeSemanasAtras", () => {
  const historia = buildTopFormHistory([
    fila("2026-11-13", 4),
    fila("2026-11-15", 1),
    fila("2026-11-16", 6),
    fila("2026-11-18", 1),
    fila("2026-11-22", 2),
    fila("2026-11-24", 1),
    fila("2026-11-30", 2),
  ], { today: HOY });

  assert.equal(historia.length, 7);
  assert.equal(historia[0].date, "2026-11-13");
  assert.equal(historia[historia.length - 1].date, "2026-11-30");
  // Todas las barras tienen respuestas: ninguna en cero.
  assert.ok(historia.every((h) => h.count > 0));
  // El día pico real (16 nov, 6) está presente y es el máximo.
  const pico = historia.reduce((a, b) => (b.count > a.count ? b : a));
  assert.equal(pico.date, "2026-11-16");
  assert.equal(pico.count, 6);
});

test("sumaLasHorasDelDiaYConservaSuHoraPico", () => {
  const historia = buildTopFormHistory([
    fila("2026-11-16", 2, 9),
    fila("2026-11-16", 4, 15),
    fila("2026-11-17", 1, 9),
  ], { today: HOY });

  assert.deepEqual(historia, [
    { date: "2026-11-16", count: 6, peakHour: 15 },
    { date: "2026-11-17", count: 1, peakHour: 9 },
  ]);
});

test("conMasDeSieteDiasConRespuestasSeQuedaConLosSieteMasRecientes", () => {
  const filas = Array.from({ length: 10 }, (_, i) =>
    fila(`2026-11-${String(i + 1).padStart(2, "0")}`, i + 1));
  const historia = buildTopFormHistory(filas, { today: HOY });

  assert.equal(historia.length, 7);
  assert.equal(historia[0].date, "2026-11-04");
  assert.equal(historia[historia.length - 1].date, "2026-11-10");
});

test("respuestaDeHoyQuedaEnLaSerie", () => {
  const historia = buildTopFormHistory([
    fila("2026-12-09", 1),
    fila("2026-12-11", 3, 12),
  ], { today: HOY });

  assert.equal(historia[historia.length - 1].date, "2026-12-11");
  assert.equal(historia[historia.length - 1].count, 3);
});

test("sinRespuestasDevuelveLosUltimosSieteDiasNaturalesACero", () => {
  const historia = buildTopFormHistory([], { today: HOY });

  assert.equal(historia.length, 7);
  assert.ok(historia.every((h) => h.count === 0 && h.peakHour === null));
  assert.equal(historia[0].date, "2026-12-05");
  assert.equal(historia[historia.length - 1].date, "2026-12-11");
});
