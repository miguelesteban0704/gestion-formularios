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
  assert.match(prismTopForms, /width: `\$\{barPct\}%`/);
});
