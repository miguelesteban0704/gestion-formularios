import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

const read = (relative) => readFileSync(new URL(`../${relative}`, import.meta.url), "utf8");

const questionChart = read("src/components/analytics/QuestionChart.jsx");
const prismBars = read("src/components/analytics/PrismBars.jsx");
const fluidTube = read("src/components/analytics/FluidTube.jsx");
const prismBarsCss = read("src/components/analytics/PrismBars.css");
const prismPalette = read("src/components/analytics/PrismPalette.js");

test("desglose_sinDonut_elDisenoDelEmbudoEsElUnico", () => {
  assert.doesNotMatch(questionChart, /PrismDonut/);
  assert.doesNotMatch(questionChart, /type === "yes_no" \|\|/);
  // Todas las filas numéricas pasan por el tubo del embudo.
  assert.match(prismBars, /className="pb-row fn-row"/);
  assert.match(prismBars, /<FluidTube pct=\{pct\} index=\{i\} \/>/);
  assert.match(prismBars, /pb-pill fn-pill/);
  assert.match(prismBars, /\{Math\.round\(pct\)\}%/);
  assert.match(fluidTube, /fn-tube qb-tube/);
  assert.match(fluidTube, /fn-fluid qb-fluid/);
  assert.match(fluidTube, /fn-front/);
  // Sin coste por fila en JS: nada de Framer en el camino del desglose.
  for (const source of [questionChart, prismBars, fluidTube]) {
    assert.doesNotMatch(source, /from "framer-motion"/);
  }
});

test("fluido_mideElPorcentajeExacto_sinMinimoVisual", () => {
  assert.match(fluidTube, /const clampPct = \(n\) => Math\.min\(100, Math\.max\(0, Number\(n\) \|\| 0\)\)/);
  assert.match(fluidTube, /width: `\$\{total\}%`/);
  assert.match(fluidTube, /"--qb-w": `\$\{total\}%`/);
  // El 3 % visual del embudo NO entra aquí: una píldora «0 %» con barra
  // visible mentiría sobre el dato.
  assert.doesNotMatch(fluidTube, /Math\.max\(pct, 3\)/);
  assert.doesNotMatch(prismBars, /Math\.max\(pct,/);
});

test("clasificacionPorEscala_unaRespuestaConPuntuacionMinimaSePinta", () => {
  // Regresión del reporte: una opción con count=1 y averageScore=1 (la
  // puntuación mínima) se veía VACÍA. La fórmula antigua era
  // (score−min)/(max−min) → (1−1)/7 = 0 %. Ahora el tubo mide score/max,
  // la misma fracción que muestra la píldora «1 / 8».
  assert.match(questionChart, /score \/ max/);
  assert.match(questionChart, /score > 0 \? 4 : 0/);
  assert.doesNotMatch(questionChart, /\(score - min\) \/ span/);
  assert.doesNotMatch(questionChart, /const span =/);
  // 1/8 = 12,5 %: hay fluido pintado, y la píldora conserva el número exacto.
  const pctUnaRespuesta = Math.min(100, Math.max((1 / 8) * 100, 4));
  assert.ok(pctUnaRespuesta > 0, "1/8 debe pintar fluido, no una fila vacía");
  assert.equal(pctUnaRespuesta, 12.5);
  assert.match(questionChart, /\{score\} \/ \{max\}/);
});

test("sinResponder_esLaFilaPizarraDelDesglose", () => {
  assert.match(questionChart, /isSkipped: true/);
  assert.match(questionChart, /muted: d\.isSkipped === true/);
  assert.match(prismBars, /d\.muted \? MUTED_PAL/);
  // La última entrada de la paleta es la pizarra compartida.
  assert.match(prismPalette, /#94a3b8.*#64748b.*#334155/);
  assert.match(prismBars, /PRISM_PALS\[PRISM_PALS\.length - 1\]/);
});

test("pildoraDelDato_legibleEnClaroYOscuro_sinPerderElColor", () => {
  // Antes: número en --fl (#67e8f9, #ffd687…) sobre fondo casi blanco →
  // en tema claro el % casi ni se veía. Ahora el color va en fondo/borde
  // y el número en la tinta fuerte de la misma familia.
  assert.match(prismBarsCss, /\.fn-list\.pb-light \.fn-pill \{[^}]*color: color-mix\(in srgb, var\(--fd\) 72%, black\)/);
  assert.match(prismBarsCss, /\.fn-list\.pb-light \.fn-pill \{[^}]*text-shadow: none/);
  assert.match(prismBarsCss, /\.fn-list\.pb-dark \.fn-pill \{[^}]*color: var\(--fl\)/);
  // La regla vive en `.fn-list` (no en `.qb-list`): comparten la píldora el
  // desglose y el propio embudo, y el defecto de legibilidad era el mismo.
});

test("fluidTube_renderizaElAnchoExacto_porcentajeYSegmentos", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "error",
  });

  try {
    const { FluidTube } = await vite.ssrLoadModule("/src/components/analytics/FluidTube.jsx");

    const unaDeOcho = renderToStaticMarkup(React.createElement(FluidTube, { pct: 12.5, index: 0 }));
    assert.match(unaDeOcho, /fn-fluid qb-fluid/);
    assert.match(unaDeOcho, /width:12\.5%/);

    const vacio = renderToStaticMarkup(React.createElement(FluidTube, { pct: 0, index: 0 }));
    assert.match(vacio, /width:0%/);

    const lleno = renderToStaticMarkup(React.createElement(FluidTube, { pct: 140, index: 0 }));
    assert.match(lleno, /width:100%/);

    const segmentos = renderToStaticMarkup(
      React.createElement(FluidTube, {
        index: 0,
        segments: [
          { pct: 20, pal: { light: "#111111", base: "#222222", deep: "#333333" } },
          { pct: 30, pal: { light: "#444444", base: "#555555", deep: "#666666" } },
        ],
      }),
    );
    assert.match(segmentos, /qb-segments/);
    assert.match(segmentos, /width:20%/);
    assert.match(segmentos, /width:30%/);
    assert.match(segmentos, /width:50%/); // cáustica con el total
  } finally {
    await vite.close();
  }
});

test("filasDeDosLineas_tienenElRadioDeCapsulaDeLasDemas", () => {
  // Las filas de Clasificación por escala y Matriz usan `fn-row qb-row2`
  // sin la clase `pb-row`: nacían rectangulares (radio 0), apenas visible
  // en reposo pero claro en hover con la inclinación 3D y el resplandor.
  // `.qb-row2` lleva ahora el mismo radio que `.pb-row` (14px).
  assert.match(prismBarsCss, /\.qb-row2 \{[^}]*border-radius: 14px/);
  assert.match(prismBarsCss, /\.pb-row \{[^}]*border-radius: 14px/);
});

test("matriz_tooltipsComoClasificacionPorEscala", () => {
  // La píldora (media/máximo) y el conteo de la Matriz llevan el mismo
  // Tooltip moderno que Clasificación por escala, con el significado de
  // cada dato de la fila (claves likertInfo* para la afirmación).
  assert.match(questionChart, /t\("likertInfoAvg"\)/);
  assert.match(questionChart, /t\("likertInfoCount"\)/);
  assert.match(questionChart, /pb-pill fn-pill cursor-help/);
  assert.match(questionChart, /pb-count cursor-help/);
  // El rango del tooltip sale de las columnas de la matriz (primera y última).
  assert.match(questionChart, /const minValue = columns\.length \? Number\(columns\[0\]\.value\)/);
});

test("estrellaDelEncabezado_siempreVisible_conTooltipYElDatoCorrecto", () => {
  // Antes la estrella solo aparecía si el backend mandaba `average`
  // (ratings/número/Matriz). Ahora aparece en todas las preguntas: media
  // en las numéricas (ponderada en Clasificación por escala, cuyo payload
  // no trae media global) y total de respuestas en el resto, siempre con
  // el tooltip que explica el número.
  assert.doesNotMatch(questionChart, /question\.average != null \? \(?\s*<div className="flex items-center gap-1\.5/);
  assert.match(questionChart, /const starValue = starAverage != null \? starAverage : surveyTotal/);
  assert.match(questionChart, /t\("starAvgInfo"\)/);
  assert.match(questionChart, /t\("starTotalInfo"\)/);
  assert.match(questionChart, /weightedAverage/);
  const lang = read("src/contexts/LanguageContext.jsx");
  assert.match(lang, /likertInfoAvg: "puntuación media de esta afirmación"/);
  assert.match(lang, /likertInfoAvg: "average score of this statement"/);
  assert.match(lang, /likertInfoCount: "personas valoraron esta afirmación"/);
  assert.match(lang, /likertInfoCount: "respondents rated this statement"/);
  assert.match(lang, /starAvgInfo: "puntuación media de todas las respuestas a esta pregunta"/);
  assert.match(lang, /starAvgInfo: "average score of all the answers to this question"/);
  assert.match(lang, /starTotalInfo: "personas que respondieron esta pregunta"/);
  assert.match(lang, /starTotalInfo: "people who answered this question"/);
});
