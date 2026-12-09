import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/*
 * Contrato: en la tabla de Formularios publicados (`PublicStats`), la cuarta
 * columna —la que enseña el badge de visibilidad de cada formulario— se
 * encabeza «Visibilidad» (antes «Estado») con el ojo de Lucide (`Eye`), el
 * icono moderno de "ver" y en el mismo lenguaje que el resto de encabezados.
 * La etiqueta sale de la clave i18n `visibility` (es/en), no de un texto
 * suelto en la página. Y el encabezado de «Rendimiento» —la columna de las
 * cantidades de respuestas y vistas de cada formulario— lleva el folio con
 * barras (`FileChartColumn`): las barras de cantidades dentro de la hoja
 * del formulario, en vez del gráfico suelto (`ChartColumnIncreasing` /
 * `BarChart3`). Y la última columna —la que solo contiene el botón que abre
 * las estadísticas de cada formulario— se encabeza «Estadísticas» (antes
 * «Acciones») con el icono de estadísticas (`BarChart3`), el mismo del
 * botón de cada fila, y la etiqueta `insights` («Estadísticas» / «Insights»).
 * Y la rejilla reparte el espacio: Usuario acortada y Visibilidad ensanchada,
 * con el total intacto para que el resto de columnas no se mueva. Y la celda
 * de Título muestra la misma información de siempre (#ID, creado+autor,
 * modificado+autor) como una ficha premium: píldora del ID con el acento de
 * la tarjeta y línea de tiempo creado→modificado con avatar de iniciales.
 */

const read = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

const publicStats = read("pages/admin/PublicStats.jsx");
const publicFormCard = read("components/admin/PublicFormCard.jsx");
const adminCss = read("components/admin/admin.css");
const languageContext = read("contexts/LanguageContext.jsx");
const columnsBlock = publicStats.match(/columns=\{\[[\s\S]*?\]\}/)?.[0] ?? "";

test("publishedFormsTableHeadersTheVisibilityColumnAsVisibility", () => {
  assert.ok(columnsBlock, "PublicStats declares table columns");
  assert.match(
    columnsBlock,
    /\{ icon: Eye, label: t\("visibility"\) \}/,
    "the visibility column is headed by the Eye icon and the visibility label",
  );
  assert.doesNotMatch(
    columnsBlock,
    /label: t\("status"\)/,
    "the old «Estado» heading is gone",
  );
  assert.match(
    publicStats,
    /import \{[^}]*\bEye\b[^}]*\} from "lucide-react";/,
    "Eye comes from the same Lucide set as the other column icons",
  );
});

test("publishedFormsPerformanceHeaderUsesAFormSheetWithBarsForTheCounts", () => {
  assert.match(
    columnsBlock,
    /\{ icon: FileChartColumn, label: t\("performance"\) \}/,
    "the performance column is headed by a form sheet with bars (per-form quantities)",
  );
  assert.doesNotMatch(
    columnsBlock,
    /\{ icon: (?:BarChart3|ChartColumnIncreasing), label: t\("performance"\) \}/,
    "the loose-chart headers (BarChart3 / ChartColumnIncreasing) are gone",
  );
  assert.match(
    publicStats,
    /import \{[^}]*\bFileChartColumn\b[^}]*\} from "lucide-react";/,
    "FileChartColumn comes from the same Lucide set as the other column icons",
  );
});

test("publishedFormsStatisticsHeaderUsesTheInsightsIconAndLabel", () => {
  assert.match(
    columnsBlock,
    /\{ icon: BarChart3, label: t\("insights"\) \}/,
    "the last column is headed by the statistics icon and the insights label",
  );
  assert.doesNotMatch(
    columnsBlock,
    /label: t\("actions"\)/,
    "the old «Acciones» heading is gone",
  );
  assert.doesNotMatch(publicStats, /\bActivity\b/, "the Activity icon left with the old heading");
  assert.match(languageContext, /insights: "Estadísticas",/, "Spanish label reads «Estadísticas»");
  assert.match(languageContext, /insights: "Insights",/, "English label");
});

test("publishedFormsGridNarrowsUserAndWidensVisibilityOnly", () => {
  const cols = publicFormCard.match(/grid-cols-\[([^\]]+)\]/)?.[1] ?? "";
  const frs = [...cols.matchAll(/minmax\(0,([\d.]+)fr\)/g)].map((m) => Number(m[1]));
  assert.deepEqual(frs, [1.25, 0.72, 0.9, 0.78, 0.95, 0.65], "only Usuario and Visibilidad fractions moved");
  assert.ok(Math.abs(frs.reduce((a, b) => a + b, 0) - 5.25) < 1e-9, "the 5.25fr total is unchanged");
  assert.ok(frs[1] < frs[2], "Usuario is narrower than Entidad, so its pill sits closer to it");
  assert.ok(frs[3] > 0.6, "Visibilidad is wider than before, leaving more air before Rendimiento");
});

test("publishedFormsTitleCellShowsTheIdentityTimeline", () => {
  assert.match(
    publicFormCard,
    /className="card-pill adm-mono[^"]*"[^>]*>\s*\{shortId\}/,
    "the short id sits in the card-accent pill",
  );
  assert.match(
    publicFormCard,
    /linear-gradient\(180deg, color-mix\(in srgb, var\(--card-accent\)/,
    "created→updated reads as one accent timeline",
  );
  assert.match(
    publicFormCard,
    /<AuthorCredit name=\{form\.ownerName\} \/>/,
    "the creator keeps their credit, now with an initials avatar",
  );
  assert.match(
    publicFormCard,
    /<AuthorCredit name=\{form\.updatedByName\} \/>/,
    "the last editor keeps their credit, now with an initials avatar",
  );
  assert.match(publicFormCard, /<TimeAgo date=\{form\.updatedAt\} \/>/, "the relative update time stays");
  assert.match(publicFormCard, /\{createdDate\}/, "the absolute creation date stays");
  assert.doesNotMatch(publicFormCard, /TimeBadge/, "the loud solid time pill left this cell");
  assert.match(adminCss, /@utility adm-avatar \{/, "the initials avatar is an adm utility");
  assert.match(
    adminCss,
    /@utility adm-avatar \{[\s\S]*?color-mix\(in srgb, var\(--card-accent\)/,
    "the avatar tints from the card accent",
  );
});

test("theVisibilityLabelExistsInBothLanguages", () => {
  assert.match(languageContext, /visibility: "Visibility",/, "English label");
  assert.match(languageContext, /visibility: "Visibilidad",/, "Spanish label");
});
