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
 * Las tarjetas de Insights y EntityStats (KPI, «Respuestas por hora del día»,
 * «Volumen de respuestas», «Distribución por navegador» y «Formularios
 * destacados», incluido el estado vacío) son cristal NEUTRO con el color del
 * rol como sombra translúcida debajo:
 *   superadmin → acento guardado en configuración (`--color-brand-500`);
 *   entity_admin → azul primordial (`#001adb`).
 * Analytics (por formulario), Funnel y QuestionChart conservan sus tarjetas
 * opacas por defecto.
 */

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

test("Insights y EntityStats montan sus 4 ChartCard con glass y tinte por rol; Analytics sin glass", () => {
  for (const rel of ["src/pages/Insights.jsx", "src/pages/entity-admin/EntityStats.jsx"]) {
    const src = read(rel);
    assert.equal((src.match(/<ChartCard glass/g) || []).length, 4, `${rel}: 4 ChartCard glass`);
    assert.equal((src.match(/<ChartCard(?!\s+glass)/g) || []).length, 0, `${rel}: ninguna ChartCard opaca`);
    assert.doesNotMatch(src, /<Card[\s>]/, `${rel}: sin tarjeta opaca genérica en el estado vacío`);
    assert.match(src, /kpi-glass-shell/, `${rel}: estado vacío también en cristal con sombra`);
    assert.match(src, /style=\{\{ "--kpi-tint": insightKpiTint\(user\) \}\}/);
  }
  const analytics = read("src/pages/Analytics.jsx");
  // Tras la petición del usuario, las estadísticas por formulario también
  // usan el mismo cristal + sombra coloreada que Insights/EntityStats.
  assert.ok((analytics.match(/<ChartCard glass/g) || []).length >= 4, "Analytics: sus ChartCard también son glass");
});

test("CSS: .kpi-glass-card usa la misma receta de cristal neutro que .kpi y sombra en su shell", () => {
  const css = read("src/index.css");
  const start = css.search(/\r?\n\.kpi-glass-card \{\r?\n/);
  assert.ok(start > 0, "existe .kpi-glass-card");
  const block = css.slice(start, css.indexOf("}", start));
  assert.match(block, /--kpi-fill:\s*60%/);
  assert.match(block, /--kpi-blur:\s*28px/);
  assert.match(block, /backdrop-filter:\s*blur\(var\(--kpi-blur\)\)\s*saturate\(var\(--kpi-sat\)\)/);
  assert.match(
    block,
    /background:\s*color-mix\(in srgb,\s*var\(--surface\)\s*var\(--kpi-fill\),\s*transparent\)/,
  );
  assert.doesNotMatch(block.match(/background:[^;]+;/)?.[0] || "", /--kpi-tint/);
  assert.match(block, /z-index:\s*1/);
  assert.doesNotMatch(css, /\.kpi-glass-card::after/, "sin halo de tinte dentro del fondo de la tarjeta");
});

test("SSR: ChartCard glass separa envoltura (margen/clase) del cristal y comparte icono con InsightKpis", async () => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "chart-glass-qa-"));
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
    const [{ ChartCard }, { InsightKpiGrid }, { LanguageContext }, { AuthContext }] = await Promise.all([
      vite.ssrLoadModule("/src/components/analytics/ChartCard.jsx"),
      vite.ssrLoadModule("/src/components/analytics/InsightKpis.jsx"),
      vite.ssrLoadModule("/src/contexts/LanguageContext.jsx"),
      vite.ssrLoadModule("/src/contexts/AuthContext.jsx"),
    ]);

    const Icon = () => React.createElement("svg");
    const html = renderToStaticMarkup(
      React.createElement(
        AuthContext.Provider,
        { value: { user: { role: "entity_admin" } } },
        React.createElement(
          LanguageContext.Provider,
          { value: { t: (key) => key } },
          React.createElement(
            "div",
            { style: { "--kpi-tint": "#001adb" } },
            React.createElement(InsightKpiGrid, {
              kpis: [{ label: "Respuestas", value: 1, icon: Icon }],
            }),
            React.createElement(
              ChartCard,
              { glass: true, title: "Volumen de respuestas", subtitle: "sub", icon: Icon, className: "mt-5" },
              React.createElement("div", { id: "chart-body" }, "chart"),
            ),
          ),
        ),
      ),
    );

    assert.match(html, /--kpi-tint:#001adb/);
    assert.match(html, /<div class="kpi-glass-shell mt-5"><section class="kpi-glass-card group flex flex-1 flex-col p-6">/);
    const kpiIconCount = (html.match(/class="kpi-icon/g) || []).length;
    assert.equal(kpiIconCount, 2, "un icono KPI y un icono de ChartCard glass comparten .kpi-icon");
    assert.match(html, /kpi-glass-title/);
    assert.match(html, /id="chart-body"/);
    assert.doesNotMatch(html, /bg-white/);

    const plain = renderToStaticMarkup(
      React.createElement(ChartCard, { title: "Otro", icon: Icon }, "body"),
    );
    assert.doesNotMatch(plain, /kpi-glass-shell|kpi-glass-card/);
    assert.match(plain, /bg-white/);
  } finally {
    await vite.close();
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
});
