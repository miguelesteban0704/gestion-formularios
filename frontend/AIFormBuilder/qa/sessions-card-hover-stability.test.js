import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/**
 * El card «Historial de dispositivos» de Configuración > Dispositivos (y de la
 * página Seguridad) parpadeaba al pasar el ratón: con cientos de sesiones la
 * tarjeta mide decenas de miles de píxeles de alto y el tilt 3D con
 * `perspective(900px)` desplazaba su bounding rect al entrar en :hover, lo que
 * hacía que el hover entrara y saliera sin parar.
 *
 * Se desactiva el tilt en ese card (`card-surface--no-tilt`, sin tocar halo,
 * entrada ni elevación) y se añade una guarda general en el gestor para que
 * ninguna tarjeta más alta que la distancia de perspectiva se incline.
 */

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
const css = read("src/index.css");
const sessionsPanel = read("src/components/settings/SessionsPanel.jsx");
const useSettings = read("src/hooks/useSettings.js");
const services = read("src/services/index.js");

test("el card del historial de dispositivos conserva la superficie sin tilt", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });

  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: (key) => (key === "formly_language" ? "es" : null) },
  });

  try {
    const [{ default: SessionsPanel }, { LanguageProvider }] = await Promise.all([
      vite.ssrLoadModule("/src/components/settings/SessionsPanel.jsx"),
      vite.ssrLoadModule("/src/contexts/LanguageContext.jsx"),
    ]);
    const queryClient = new QueryClient();
    const markup = renderToStaticMarkup(
      React.createElement(
        LanguageProvider,
        null,
        React.createElement(
          QueryClientProvider,
          { client: queryClient },
          React.createElement(SessionsPanel),
        ),
      ),
    );
    assert.match(markup, /class="card-surface p-5 card-surface--no-tilt"/);
    assert.match(markup, /Historial de dispositivos/);
    assert.match(markup, /aria-label="Purgar sesiones antiguas"/);
    assert.match(markup, /Conserva los últimos 30 días/);
    assert.match(sessionsPanel, /card-surface--no-tilt/);
    assert.match(sessionsPanel, /ConfirmModal/);
    assert.match(sessionsPanel, /onConfirm=\{\(\) => purge\.mutate\(\)\}/);
    assert.match(sessionsPanel, /purgeOldSessionsTitle/);
    assert.match(useSettings, /settingsApi\.purgeOldSessions/);
    assert.match(useSettings, /options\.onSuccess/);
    assert.match(useSettings, /options\.onError/);
    assert.match(useSettings, /sessionsPurged/);
    assert.match(services, /purgeOldSessions:\s*\(\) => api\.delete\("\/settings\/sessions\/purge"\)/);
  } finally {
    if (previousStorage) Object.defineProperty(globalThis, "localStorage", previousStorage);
    else delete globalThis.localStorage;
    await vite.close();
  }
});

test("quitar el tilt no quita el halo ni la elevación; la entrada con tilt sigue igual", () => {
  assert.match(
    css,
    /:not\(\.card-surface--hero\):not\(\.card-surface--no-tilt\)\[data-spotlight="active"\] \{\s*transform:\s*perspective\(900px\)/,
    "la regla de inclinación excluye explícitamente el marcador",
  );
  assert.match(
    css,
    /\.card-surface:not\(\.dashboard-nav-card\):not\(\.form-card-lite\):not\(\.card-surface--plain\):is\(:hover,\s*\[data-spotlight="active"\]\)::before/,
    "el halo sigue encendiéndose con :hover",
  );
  assert.match(css, /\.card-surface[^{}]*:hover \{\s*translate:\s*0 -4px/, "la elevación sigue igual");
  assert.match(
    css,
    /\.card-surface:not\(\.dashboard-nav-card\):not\(\.form-card-lite\):not\(\.card-surface--plain\):not\(\.card-surface--menu\):not\(\.card-surface--no-tilt\) \{\s*animation:\s*card-spotlight-enter/,
    "la entrada general (con tilt) sigue igual",
  );
});

test("el card sin tilt responde en 150 ms y entra en 250 ms", () => {
  assert.match(
    css,
    /\.card-surface\.card-surface--no-tilt[^{}]*\{\s*transition:\s*translate 0\.15s/,
    "las transiciones del hover son cortas",
  );
  assert.match(
    css,
    /\.card-surface\.card-surface--no-tilt[^{}]*::before\s*{\s*transition:\s*opacity 0\.15s/,
    "el halo funde en 150 ms",
  );
  assert.match(
    css,
    /\.card-surface--no-tilt\s*{\s*animation:\s*card-spotlight-enter 0\.25s/,
    "la entrada es más rápida que la de las tarjetas con tilt",
  );
});

test("el gestor no activa el tilt (ni la perspectiva) en tarjetas más altas que 900 px", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });

  try {
    const [{ spotlightTiltFor, MAX_TILT_HEIGHT }, manager] = await Promise.all([
      vite.ssrLoadModule("/src/components/ui/spotlightTilt.js"),
      vite.ssrLoadModule("/src/components/ui/SpotlightSurfaceManager.jsx"),
    ]);
    assert.equal(MAX_TILT_HEIGHT, 900);
    assert.match(read("src/components/ui/SpotlightSurfaceManager.jsx"), /spotlightTiltFor\(rect, x, y\)/);
    assert.equal(typeof manager.SpotlightSurfaceManager, "function");
    const tall = spotlightTiltFor({ width: 780, height: 24784 }, 390, 12000);
    assert.deepEqual(tall, { tilt: false, rx: 0, ry: 0 });
    const short = spotlightTiltFor({ width: 780, height: 400 }, 390, 100);
    assert.equal(short.tilt, true);
    assert.ok(short.rx > 0 && short.rx <= 3, "inclinación vertical dentro de ±3°");
    assert.ok(Math.abs(short.ry) <= 3, "inclinación horizontal dentro de ±3°");
  } finally {
    await vite.close();
  }
});
