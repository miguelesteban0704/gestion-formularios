import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (relative) => readFileSync(new URL(`../${relative}`, import.meta.url), "utf8");

const prismTopForms = read("src/components/analytics/PrismTopForms.jsx");
const prismTopFormsCss = read("src/components/analytics/PrismTopForms.css");

test("topFormsTooltipShowsMonthBesidesWeekday", () => {
  // El mes sale localizado (Intl con `month: "short"` sobre `parseDateOnly`),
  // nunca de una lista fija de nombres de mes en el código.
  assert.match(prismTopForms, /month: "short"/);
  assert.match(prismTopForms, /day: "numeric"/);
  assert.match(prismTopForms, /Intl\.DateTimeFormat\(language === "es" \? "es" : "en"/);
  assert.doesNotMatch(prismTopForms, /enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre/i);

  // El día pico lleva su fecha con mes junto al día de la semana en el kicker.
  assert.match(prismTopForms, /peakDateLabel: peak \? dayMonthLabel\(peak\.date, language\) : ""/);
  assert.match(prismTopForms, /active\.peakDateLabel/);
  assert.match(prismTopForms, /peakDay/);

  // El eje conserva las siglas de día y suma el rango con mes
  // (primer–último día del histograma; si cruza de mes, nombra los dos).
  assert.match(prismTopForms, /t\(dayKeyOf\(h\.date\)\)\.slice\(0, 2\)/);
  assert.match(prismTopForms, /histRange:/);
  assert.match(prismTopForms, /firstHistLabel.*lastHistLabel|lastHistLabel.*firstHistLabel/);
  assert.match(prismTopForms, /className="pt-mini-range">\{active\.histRange\}/);
  assert.match(prismTopFormsCss, /\.pt-mini-range \{/);

  // Sin fecha válida el formateador devuelve "" y el tooltip no se rompe:
  // el kicker y el rango son condicionales a que haya etiqueta.
  assert.match(prismTopForms, /Number\.isNaN\(d\.getTime\(\)\)\) return ""/);
  assert.match(prismTopForms, /active\.histRange &&/);

  // El `title` de cada barra también nombra el día con su mes.
  assert.match(prismTopForms, /dayMonthLabel\(h\.date, language\) \|\| h\.date/);
});

test("topFormsBarsPaintOnResponseDaysAndKeepTheirSlots", () => {
  // La altura de cada barra sale del conteo real de ese día (no de un
  // relleno): sin respuestas ese día la barra es mínima y gris; con
  // respuestas crece y la del pico va dorada.
  assert.match(prismTopForms, /const hgt = active\.maxHist \? Math\.max\(3, \(c \/ active\.maxHist\) \* 30\) : 3/);
  assert.match(prismTopForms, /pt-mini-bar--peak/);
  assert.match(prismTopForms, /pt-mini-bar--zero/);

  // La serie trae los últimos días CON respuestas (puede traer menos de 7):
  // barras y etiquetas ocupan solo sus huecos de 1/7, centrados, para que
  // 1-2 barras no se estiren a todo el tooltip.
  assert.match(prismTopForms, /miniSlotsStyle/);
  assert.match(prismTopForms, /active\.hist\.length \/ 7/);
  assert.match(prismTopForms, /className="pt-mini-bars" style=\{miniSlotsStyle\}/);
  assert.match(prismTopForms, /className="pt-mini-labs" style=\{miniSlotsStyle\}/);
});
