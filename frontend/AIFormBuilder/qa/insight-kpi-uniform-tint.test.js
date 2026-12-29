import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

/**
 * KPI «Respuestas / Visitas / Conversión / Tiempo» de Insights (super_admin)
 * y EntityStats (gestor de entidad):
 * 1. El fondo de cada tarjeta es CRISTAL NEUTRO (--surface translúcido, sin
 *    mezclar el color del rol dentro del relleno).
 * 2. El color del rol va como SOMBRA translúcida debajo de cada tarjeta
 *    (`.kpi-shell::before`, detrás del cristal para que `backdrop-filter`
 *    la difumine y el vidrio la recoja levemente).
 * 3. No existe placa/fondo de grupo detrás de los KPI (`.kpi-grid::before`
 *    eliminado; nada de `--kpi-a/b/c`).
 * 4. Color de la sombra: superadmin → `--color-brand-500` (acento de
 *    configuración); entity_admin → `MANAGED_ACCENT` (#001adb).
 */

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

function ruleBody(css, selectorRegex) {
  const m = css.match(selectorRegex);
  assert.ok(m, `existe la regla ${selectorRegex}`);
  const start = m.index + m[0].length;
  return css.slice(start, css.indexOf("}", start));
}

test("CSS: .kpi tiene fondo de cristal neutro (sin --kpi-tint en el background)", () => {
  const css = read("src/index.css");
  const block = ruleBody(css, /\r?\n\.kpi \{\r?\n/);
  assert.match(block, /--kpi-fill:\s*60%/, "la opacidad del vidrio sigue siendo 60 %");
  assert.match(
    block,
    /background:\s*color-mix\(in srgb,\s*var\(--surface\)\s*var\(--kpi-fill\),\s*transparent\)/,
    "el fondo solo mezcla --surface translúcido",
  );
  assert.doesNotMatch(
    block.match(/background:[^;]+;/)?.[0] || "",
    /--kpi-tint/,
    "el background del card NO contiene el color del rol",
  );
  assert.match(block, /backdrop-filter:\s*blur\(var\(--kpi-blur\)\)\s*saturate\(var\(--kpi-sat\)\)/);
  assert.match(block, /z-index:\s*1/, "el cristal queda por encima de su sombra");
  assert.doesNotMatch(block, /isolation:\s*isolate/, "no se aísla el backdrop del brillo inferior");
  assert.match(block, /animation:\s*kpi-rise[^;]*backwards/, "sin fill residual tras la entrada");
});

test("CSS: sombra coloreada por tarjeta en .kpi-shell::before y SIN placa de grupo .kpi-grid::before", () => {
  const css = read("src/index.css");
  assert.doesNotMatch(css, /\.kpi-grid::before/, "se eliminó el fondo translúcido con radius detrás del grupo");

  const shell = ruleBody(css, /\r?\n\.kpi-shell::before,\r?\n\.kpi-glass-shell::before \{\r?\n/);
  assert.match(shell, /bottom:\s*-\d+px/, "la sombra sobresale por debajo del card");
  assert.match(shell, /z-index:\s*0/, "la sombra se pinta detrás del cristal (z-index 1)");
  assert.match(shell, /background:\s*var\(--kpi-tint,\s*var\(--color-brand-500\)\)/, "la sombra usa el color del rol");
  assert.match(shell, /filter:\s*blur\(\d+px\)/, "sombra difusa suave");
  const op = Number(shell.match(/opacity:\s*([\d.]+)/)?.[1]);
  assert.ok(op > 0 && op < 1, `la sombra es translúcida (opacity ${op})`);

  const grid = ruleBody(css, /\r?\n\.kpi-grid \{\r?\n/);
  assert.doesNotMatch(grid, /background/);
});

test("componente: sin paleta por serie ni variables de manchas de grupo", () => {
  const src = read("src/components/analytics/InsightKpis.jsx").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(src, /CHART|ACCENT_COLOR|k\.accent/);
  assert.doesNotMatch(src, /--kpi-[abc]\b/);
});

test("SSR: 4 wrappers .kpi-shell con cristal neutro y --kpi-tint uniforme según el rol", async () => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "kpi-tint-qa-"));
  const vite = await createServer({
    root,
    configFile: false,
    cacheDir,
    plugins: [react()],
    resolve: {
      alias: {
        "@": path.join(root, "src"),
        sonner: path.join(root, "src/components/ui/Toast.tsx"),
      },
    },
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: "custom",
    logLevel: "silent",
  });

  try {
    const [{ InsightKpiGrid }, { insightKpiTint }, { LanguageContext }, { AuthContext }, { MANAGED_ACCENT }] =
      await Promise.all([
        vite.ssrLoadModule("/src/components/analytics/InsightKpis.jsx"),
        vite.ssrLoadModule("/src/lib/kpiTint.js"),
        vite.ssrLoadModule("/src/contexts/LanguageContext.jsx"),
        vite.ssrLoadModule("/src/contexts/AuthContext.jsx"),
        vite.ssrLoadModule("/src/lib/accent.js"),
      ]);

    assert.equal(insightKpiTint({ role: "super_admin" }), "var(--color-brand-500)");
    assert.equal(insightKpiTint({ role: "entity_admin" }), MANAGED_ACCENT);
    assert.equal(MANAGED_ACCENT, "#001adb");

    const kpis = [
      { label: "Respuestas", value: "10" },
      { label: "Visitas", value: "20" },
      { label: "Conversión", value: "50%" },
      { label: "Tiempo", value: "1m" },
    ].map((k) => ({ ...k, icon: () => React.createElement("svg") }));

    const renderFor = (user) =>
      renderToStaticMarkup(
        React.createElement(
          AuthContext.Provider,
          { value: { user } },
          React.createElement(
            LanguageContext.Provider,
            { value: { t: (key) => key } },
            React.createElement(InsightKpiGrid, { kpis }),
          ),
        ),
      );

    const renderCase = (user, expectedTint) => {
      const html = renderFor(user);
      const shells = html.match(/class="kpi-shell"/g) || [];
      const cards = html.match(/<article class="kpi"/g) || [];
      assert.equal(shells.length, 4, "4 contenedores de sombra (uno por tarjeta)");
      assert.equal(cards.length, 4, "se pintan las 4 tarjetas KPI de cristal");
      assert.ok(html.includes(`--kpi-tint:${expectedTint}`), `la rejilla lleva --kpi-tint:${expectedTint}`);
      assert.doesNotMatch(html, /--kpi-a:|--kpi-b:|--kpi-c:|data-accent=/);
    };

    renderCase({ role: "super_admin" }, "var(--color-brand-500)");
    renderCase({ role: "entity_admin" }, MANAGED_ACCENT);
  } finally {
    await vite.close();
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
});
