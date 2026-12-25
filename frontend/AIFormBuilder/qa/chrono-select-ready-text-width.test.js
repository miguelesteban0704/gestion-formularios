import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

/*
 * Al elegir la Provincia, el Municipio desbloqueado anuncia
 * «Municipios disponibles: N» en el trigger junto a la pastilla con el
 * nombre de la provincia. Si ambas compiten por la misma fila, el número
 * del final se recorta con puntos suspensivos. La frase del aviso tiene
 * prioridad: conserva su ancho y la pastilla decorativa se encoge.
 */
const read = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");
const jsx = read("components/ui/ChronoSelect.jsx");
const css = read("components/ui/ChronoSelect.css");

test("readyTextOnlyControlsTheUnlockedClassWhenShown", () => {
  assert.match(
    jsx,
    /const showReadyText = justUnlocked && options\.length > 0 && !value && !selectedOpt;/,
    "el estado del aviso depende del desbloqueo y de que no haya valor seleccionado",
  );
  assert.match(jsx, /showReadyText && "cs-unlocked"/, "el trigger marca el estado del aviso");
  assert.match(jsx, /showReadyText \? readyText : placeholderText/, "el aviso se usa solo en ese estado");
});

test("triggerTextAreaGetsWidthPriorityOverTheProvinceChip", () => {
  assert.match(jsx, /className="cs-main flex items-center gap-3 overflow-hidden"/, "área del texto del trigger");
  assert.match(jsx, /className="cs-trailing flex shrink-0 items-center gap-2"/, "grupo de la pastilla y la flecha");
  assert.match(
    jsx,
    /\{selectedOpt\?\.label \|\| value \|\| \(showReadyText \? readyText : placeholderText\)\}/,
    "el placeholder del canvas y el aviso al desbloquear comparten el área de texto",
  );
  assert.match(
    css,
    /\.chrono-select-trigger \.cs-main \{ flex: 1 1 auto; min-width: min\(16rem, calc\(100% - 3rem\)\); \}/,
    "el área del texto mide al menos 16 rem para la frase completa y el número final en es/en",
  );
  assert.match(
    css,
    /\.chrono-select-trigger \.cs-trailing \{ flex: 0 1 auto; min-width: 0; \}/,
    "el grupo derecho puede encogerse sin desbordar",
  );
  assert.match(
    css,
    /\.chrono-select-trigger \.cs-chip \{ flex-shrink: 1; min-width: 0; \}/,
    "la pastilla de la provincia cede espacio antes que el texto",
  );
});

test("SSR: municipality select keeps its structure and does not show readyText while locked", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });

  try {
    const { ChronoSelect } = await vite.ssrLoadModule("/src/components/ui/ChronoSelect.jsx");
    const html = renderToStaticMarkup(
      React.createElement(ChronoSelect, {
        options: [{ value: "m1", label: "Consolacion del Sur" }],
        language: "es",
        placeholder: "Selecciona un municipio",
        requires: { id: "form-province-prov1", met: false, noun: "Municipios", selected: "Pinar del Río" },
      })
    );

    assert.match(html, /cs-route/, "bloqueado mientras no hay provincia");
    assert.match(html, /Completa primero el campo anterior/);
    assert.doesNotMatch(html, /Municipios disponibles/, "el aviso solo aparece al desbloquear");
    assert.doesNotMatch(html, /cs-unlocked/);
  } finally {
    await vite.close();
  }
});

test("SSR: canvas placeholder keeps its full text in the widened trigger text area", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });

  try {
    const { ChronoSelect } = await vite.ssrLoadModule("/src/components/ui/ChronoSelect.jsx");
    const html = renderToStaticMarkup(
      React.createElement(ChronoSelect, {
        options: [],
        disabled: true,
        language: "es",
        placeholder: "Selecciona primero una provincia",
      })
    );

    assert.match(html, /cs-main flex items-center gap-3 overflow-hidden/, "área de texto del placeholder");
    assert.match(html, /Selecciona primero una provincia/, "la frase completa se pinta sin recortarse en el canvas");
    assert.doesNotMatch(html, /cs-locked/, "en el canvas no entra en el estado bloqueado interactivo");
  } finally {
    await vite.close();
  }
});
