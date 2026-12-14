import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";
import { createField, scaleOf, scaleStepLabel } from "../src/lib/fieldTypes.js";

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

/* El texto que describe cada estrella o número dejó de ser fijo: el autor lo
   escribe por valor en la configuración del campo (`scale.labels`) y manda
   sobre la palabra por defecto del idioma. Vacío = comportamiento anterior. */
test("scaleOfNormalizaLosRotulosPorValor", () => {
  const escala = scaleOf({
    scale: { min: 1, max: 5, labels: ["A mi manera", "", "Regular"] },
  });
  assert.deepEqual(escala.labels, ["A mi manera", "", "Regular", "", ""]);

  // Un campo recién creado nace con un hueco por valor (palabra por defecto).
  assert.deepEqual(scaleOf(createField("score_rating")).labels, ["", "", "", "", ""]);

  // La IA a veces manda el objeto por valor: se lee igual.
  const porValor = scaleOf({ scale: { min: 2, max: 4, labels: { "2": "Bajo", "4": "Alto" } } });
  assert.deepEqual(porValor.labels, ["Bajo", "", "Alto"]);
});

test("scaleStepLabelPriorizaElTextoPropioYLosAnclas", () => {
  const escala = {
    min: 1,
    max: 5,
    minLabel: "Muy en desacuerdo",
    maxLabel: "Muy de acuerdo",
    labels: ["", "En desacuerdo a mi manera"],
  };
  // Sin rótulo propio, el extremo manda su ancla.
  assert.equal(scaleStepLabel(escala, 1), "Muy en desacuerdo");
  // El rótulo propio manda sobre todo lo demás.
  assert.equal(scaleStepLabel(escala, 2), "En desacuerdo a mi manera");
  // Valor intermedio sin texto: vacío (el renderer pone la palabra por defecto).
  assert.equal(scaleStepLabel(escala, 3), "");
  assert.equal(scaleStepLabel(escala, 5), "Muy de acuerdo");
  assert.equal(scaleStepLabel(escala, 9), "");
});

test("elEditorYElRendererConectanLosRotulosPorValor", () => {
  const settings = read("src/components/builder/FieldSettings.jsx");
  assert.match(settings, /scaleStepLabels/);
  assert.match(settings, /RATING_TYPES\.includes\(field\.type\)/);

  const renderer = read("src/components/public/FieldRenderer.jsx");
  assert.match(renderer, /labels=\{fieldScale\.labels\}/);
  assert.match(renderer, /min=\{fieldScale\.min\}/);
  assert.match(renderer, /max=\{fieldScale\.max\}/);

  const rating = read("src/components/ui/Rating.jsx");
  assert.match(rating, /scaleStepLabel\(/);
});

function renderInLanguage(LanguageProvider, Component, props, language) {
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: (key) => (key === "formly_language" ? language : null) },
  });
  try {
    return renderToStaticMarkup(
      React.createElement(LanguageProvider, null, React.createElement(Component, props)),
    );
  } finally {
    if (previousStorage) {
      Object.defineProperty(globalThis, "localStorage", previousStorage);
    } else {
      delete globalThis.localStorage;
    }
  }
}

test("laLetraPequenaDeCadaValorSePintaEnLaLecturaYElAria", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });

  try {
    const [{ ScoreRating, StarRating }, { LanguageProvider }] = await Promise.all([
      vite.ssrLoadModule("/src/components/ui/Rating.jsx"),
      vite.ssrLoadModule("/src/contexts/LanguageContext.jsx"),
    ]);

    // Número: el 2 vale «Muy lento» para este formulario, no «Malo».
    const numeros = renderInLanguage(
      LanguageProvider,
      ScoreRating,
      {
        value: 2,
        onChange: () => {},
        labels: ["", "Muy lento", "", "", "Rapídisimo"],
      },
      "es",
    );
    assert.ok(numeros.includes('aria-label="2 de 5: Muy lento"'), "el aria del número usa el texto propio");
    assert.ok(numeros.includes("Muy lento"), "la lectura en vivo muestra el texto propio");
    assert.ok(numeros.includes('aria-label="1 de 5: Pésimo"'), "sin texto propio manda la palabra por defecto");

    // Estrellas: el ancla del extremo alto se lee en el 5 cuando no hay rótulo.
    const estrellas = renderInLanguage(
      LanguageProvider,
      StarRating,
      {
        value: 5,
        onChange: () => {},
        maxLabel: "Lo mejor que hay",
      },
      "es",
    );
    assert.ok(estrellas.includes('aria-label="5 de 5: Lo mejor que hay"'), "el ancla del máximo alimenta el descriptor");
    assert.ok(estrellas.includes("Lo mejor que hay"), "la lectura de estrellas muestra el ancla");
  } finally {
    await vite.close();
  }
});
