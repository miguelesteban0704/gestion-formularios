import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (relative) => readFileSync(new URL(`../${relative}`, import.meta.url), "utf8");

const insights = read("src/pages/Insights.jsx");
const entityStats = read("src/pages/entity-admin/EntityStats.jsx");
const analyticsPage = read("src/pages/Analytics.jsx");
const questionChart = read("src/components/analytics/QuestionChart.jsx");
const prismBars = read("src/components/analytics/PrismBars.jsx");
const fluidTube = read("src/components/analytics/FluidTube.jsx");
const prismTopForms = read("src/components/analytics/PrismTopForms.jsx");

test("statsPagesDeferHeavyChartsAndSkipStaggeredEntrances", () => {
  for (const page of [insights, entityStats]) {
    assert.match(page, /lazy\(\(\) => import\(".*PrismAreaChart\.jsx"\)\)/);
    assert.match(page, /lazy\(\(\) => import\(".*PrismDonut\.jsx"\)\)/);
    assert.match(page, /<Suspense fallback=/);
    assert.doesNotMatch(page, /from "framer-motion"/);
    assert.doesNotMatch(page, /transition=\{\{ delay:/);
    assert.doesNotMatch(page, /animate-page-enter/);
  }
});

test("analyticsPageDoesNotRedownloadEveryResponse", () => {
  assert.doesNotMatch(analyticsPage, /responseApi\.list\(/);
  assert.match(analyticsPage, /analytics\?\.respondents/);
  assert.match(analyticsPage, /analytics\?\.devices/);
  assert.match(analyticsPage, /lazy\(\(\) => import\("\.\.\/components\/analytics\/PrismVolumeChart\.jsx"\)\)/);
  assert.match(analyticsPage, /lazy\(\(\) => import\("\.\.\/components\/analytics\/PrismGauge\.jsx"\)\)/);
  assert.match(analyticsPage, /<Suspense fallback=/);
});

test("questionBreakdownRowsRenderWithoutPerRowDelays", () => {
  for (const source of [questionChart, prismBars, prismTopForms]) {
    assert.doesNotMatch(source, /from "framer-motion"/);
    assert.doesNotMatch(source, /initial=\{\{ opacity: 0/);
    assert.doesNotMatch(source, /delay: .*i \*/);
  }
  // El ancho exacto ahora lo pinta FluidTube (compartido con el embudo):
  // PrismBars le pasa el % y FluidTube lo escribe sin mínimo visual.
  assert.match(prismBars, /<FluidTube pct=\{pct\}/);
  assert.match(fluidTube, /width: `\$\{total\}%`/);
  assert.doesNotMatch(fluidTube, /from "framer-motion"/);
  assert.doesNotMatch(fluidTube, /Math\.max\(pct, 3\)/);
  // «Formularios destacados» usa el mismo tubo del embudo: le pasa su %
  // exacto a FluidTube (que ya escribe el ancho sin mínimo visual) y la
  // píldora es la `.fn-pill` legible, sin la barra plana anterior.
  assert.match(prismTopForms, /<FluidTube pct=\{barPct\}/);
  assert.match(prismTopForms, /className="pb-pill fn-pill"/);
  assert.doesNotMatch(prismTopForms, /pt-fill|pt-track/);
  // La pagina de estadisticas de un formulario monta las tarjetas del
  // desglose solo al acercarse a la pantalla y salta el pintado de lo
  // que esta fuera de ella (carga y scroll sin tirones).
  assert.match(analyticsPage, /function DeferredQuestion/);
  assert.match(analyticsPage, /content-visibility:auto/);
});

test("statsChartsSinCapasPerpetuasNiDesenfoquesPorTarjeta", () => {
  // Lo que relentizaba la pagina de estadisticas: desenfoques de fondo por
  // tarjeta (el fondo ya es opaco: no se veia diferencia) y decenas de
  // animaciones infinitas decorativas repintando durante el scroll. Los
  // comentarios explican por que se quitaron, asi que se comprueba el
  // codigo sin comentarios.
  const code = (relative) =>
    read(relative)
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|[^:])\/\/.*$/gm, "$1");
  const chartCard = code("src/components/analytics/ChartCard.jsx");
  const kpiCard = code("src/components/analytics/KpiCard.jsx");
  const page = code("src/pages/Analytics.jsx");
  for (const source of [chartCard, kpiCard, page]) {
    assert.doesNotMatch(source, /backdrop-blur/, "sin backdrop-blur en tarjetas");
    assert.doesNotMatch(source, /blur-2xl/, "sin filtros blur-2xl por tarjeta");
  }
  for (const css of ["PrismBar.css", "PrismColumnBars.css", "PrismGauge.css"]) {
    const sheet = code(`src/components/analytics/${css}`);
    assert.doesNotMatch(sheet, /infinite/, `${css} sin animaciones perpetuas`);
    assert.doesNotMatch(sheet, /filter: blur\(/, `${css} sin filtros blur por pieza`);
  }
  const prismBarsCss = code("src/components/analytics/PrismBars.css");
  assert.doesNotMatch(prismBarsCss, /filter: blur\(/, "el tubo del embudo sin blur por fila");
});
