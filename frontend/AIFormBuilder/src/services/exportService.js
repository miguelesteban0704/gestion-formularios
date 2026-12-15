/**
 * Exportacion de estadisticas a Excel, Word y PDF.
 *
 * La idea es que las dos vistas de estadisticas --la general de Insights y la de
 * un formulario-- se.conviertan en un UNICO modelo de documento, y que ese
 * modelo tenga tres renderizadores. Así el contenido del Excel y el del PDF no
 * pueden separarse: si mañana el modelo gana una tabla nueva, los tres formatos
 * la reciben sin tocar ninguno de los tres generadores.
 *
 * El modelo no sabe de colores ni de marcas; eso vive en `lib/exportTheme.js`.
 * Y no sabe de traduccion: recibe un `t` ya resuelto, de modo que el documento
 * sale en el idioma que el usuario tiene puesto en la aplicacion y no en el
 * del navegador.
 */

import {
  argbHex,
  bareHex,
  buildPalette,
  rgbTriplet,
} from "../lib/exportTheme.js";
import { renderChartPng } from "../lib/exportCharts.js";
import { localizedStoredLabel } from "../lib/i18n.js";
import { assetUrl } from "../lib/api.js";
import { downloadBlob, formatDuration } from "../lib/utils.js";

/* ─── Marca por defecto ──────────────────────────────────────────────────────
 * Si la exportacion sale de la vista general, el documento lleva el logotipo de
 * CubaGob. Si sale de un formulario concreto, lleva el logo de ese formulario y
 * solo recurre a CubaGob cuando el formulario no tiene ninguno.
 *
 * Se usa la version NEGRA (`logo_cgd_negro.png`) porque un documento se imprime
 * sobre papel blanco: la version clara de `logo_cgd.png` esta pensada para
 * fondos oscuros y sobre papel se veria casi invisible. */
export const BRAND_LOGO = "/logo_cgd_negro.png";

/* Los documentos comparten una sola tecnica para el logo: convertirlo a PNG.
 * No es arbitrario. jsPDF no sabe leer GIF, `docx` no sabe leer SVG y ExcelJS
 * no acepta SVG en su API de imagenes. Reescalar a PNG por canvas en el
 * navegador hace que un GIF, un SVG o un WebP se puedan incrustar igual en los
 * tres formatos, y de paso recorta el PNG de marca --6122x1740-- a un tamano
 * razonable para el peso del archivo. */
const LOGO_MAX_WIDTH = 1200;

/* Las respuestas abiertas se truncan: un documento de exportacion sirve para
 * leer el patron, no para hacer un volcado de texto libre de cientos de
 * caracteres por persona. */
const MAX_SAMPLES = 8;
const MAX_SAMPLE_LEN = 160;

/* ═══════════════════════════════════════════════════════════════════════════
 * Origen del logo
 * ═══════════════════════════════════════════════════════════════════════════ */

/**
 * Decide que imagen va en la cabecera del documento.
 *
 * Devuelve `null` en `src` cuando no hay nada que incrustar, que es un caso
 * legitimo: un logo remoto que el navegador no puede leer por CORS no debe
 * tumbar la exportacion entera, solo dejarla sin ilustracion y mantener todos
 * los colores de marca.
 */
export function resolveLogoSource({ scope, form } = {}) {
  if (scope === "form") {
    const own = form?.settings?.logo;
    if (own) return { src: assetUrl(own), isBrandLogo: false };
  }
  /* El logo de marca NO pasa por `assetUrl`, y la asimetría con la línea de
     arriba es a propósito: este lo sirve el FRONT, desde `public/`, mientras que
     el del formulario lo sirve el backend en la raíz del servidor. Pasarlo por
     `assetUrl` apuntaría al 8000 y daría un 404 en un documento que, sin logo,
     saldría bien. */
  return { src: BRAND_LOGO, isBrandLogo: true };
}

/* ═══════════════════════════════════════════════════════════════════════════
 * Carga del logo
 * ═══════════════════════════════════════════════════════════════════════════ */

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("logo"));
    img.src = src;
  });
}

/**
 * Descarga el logo y lo devuelve como PNG, con sus bytes y su data URL.
 *
 * Pasa siempre por un canvas y no devuelve el archivo original: es lo que
 * garantiza que el mismo logo funcione en los tres formatos (vease la nota de
 * `LOGO_MAX_WIDTH`) y lo que permite reducir un PNG de marca de 6122 px a algo
 * que no infle el .xlsx.
 *
 * Devuelve `null` ante CORS, 404 o un archivo que no sea una imagen. Es
 * deliberado: `toDataURL` lanza `SecurityError` si el canvas queda contaminado
 * y un logo inaccesible no es motivo para perder un Excel entero.
 */
export async function loadLogoPng(src) {
  if (!src || typeof document === "undefined") return null;
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.size) return null;

    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = await loadImageElement(objectUrl);
      // Un SVG sin `width`/`height` intrinsecos puede reportar 0: se le da un
      // tamano por defecto en vez de fallar.
      const naturalW = img.naturalWidth || img.width || 512;
      const naturalH = img.naturalHeight || img.height || 512;
      const scale = Math.min(1, LOGO_MAX_WIDTH / naturalW);
      const width = Math.max(1, Math.round(naturalW * scale));
      const height = Math.max(1, Math.round(naturalH * scale));

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      canvas.getContext("2d").drawImage(img, 0, 0, width, height);

      const dataUrl = canvas.toDataURL("image/png");
      const binary = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);

      return { dataUrl, bytes, width, height, ratio: width / height };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return null;
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
 * Formateo
 * ═══════════════════════════════════════════════════════════════════════════ */

const numberFmt = new Intl.NumberFormat();

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? numberFmt.format(n) : "0";
}

function pct(part, total) {
  const a = Number(part) || 0;
  const b = Number(total) || 0;
  if (!b) return "0%";
  /* Un decimal, como la pantalla (`toFixed(1)`): redondear al entero hacía
     que 1/3 saliera 33% en el documento y 33.3% en la vista. Se recorta el
     `.0` final para no ensuciar los enteros exactos. */
  const v = Math.round(((a / b) * 100) * 10) / 10;
  return `${Number.isInteger(v) ? v : v.toFixed(1)}%`;
}

function formatStamp(date, language) {
  try {
    return new Intl.DateTimeFormat(language || "es", {
      dateStyle: "long",
      timeStyle: "short",
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 16).replace("T", " ");
  }
}

function displayName(user) {
  const full = [user?.name, user?.lastName].filter(Boolean).join(" ").trim();
  return full || user?.email || "";
}

/** `2026-10-01` -> `1 oct 2026`, sin arrastrar zona horaria. */
function dayLabel(iso, language) {
  const [y, m, d] = String(iso || "").slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return String(iso || "");
  try {
    return new Intl.DateTimeFormat(language || "es", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(y, m - 1, d)));
  } catch {
    return String(iso);
  }
}

function cleanSlug(text) {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

/* El respaldo tambien viene traducido (`t("insights")`): el nombre del archivo
 * es texto que ve la persona que descarga, y no puede salir en espanol fijo
 * con la aplicacion en ingles solo porque el titulo venga vacio. */
function slugify(text, fallbackText) {
  return cleanSlug(text) || cleanSlug(fallbackText);
}

/** `2026-10-01` -> `1 oct`, el rotulo corto del eje X de los charts. */
function dayShortLabel(iso, language) {
  const [y, m, d] = String(iso || "").slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return String(iso || "");
  try {
    return new Intl.DateTimeFormat(language || "es", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(y, m - 1, d)));
  } catch {
    return String(iso || "").slice(5, 10);
  }
}

/**
 * Dibuja las secciones `kind: "chart"` del modelo a PNG, una vez por
 * documento. Cada generador incrusta el mismo PNG; lo que no se pudo dibujar
 * (sin canvas) no entra en el mapa y su seccion se omite, porque la tabla
 * gemela con los mismos datos va justo despues en el modelo.
 */
export async function buildChartImages(model, palette) {
  const images = new Map();
  for (const section of model.sections) {
    if (section.kind !== "chart") continue;
    const img = await renderChartPng(section, palette);
    if (img) images.set(section.id, img);
  }
  return images;
}

/** Excel no admite `:\ / ? * [ ]` en un nombre de hoja y corta a 31. */
function sheetName(title, fallback) {
  const clean = String(title || "")
    .replace(/[\\/*?:[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 31);
  return clean || fallback;
}

/* ═══════════════════════════════════════════════════════════════════════════
 * Modelo de documento
 *
 * Un modelo es `{ title, subtitle, brand, dashboardTag, summaryTitle, meta,
 * chartsTitle, sections, filename }` y una seccion es
 * `{ id, kind, title, columns, rows }`, donde `kind` distingue una tabla de
 * datos (`table`, con fila de cabecera) de un bloque de metricas (`kv`, sin
 * ella). Las columnas llevan un `weight` relativo --no un ancho-- porque cada
 * generador lo reparte sobre su propia medida util: puntos en el PDF, porcentaje
 * en Word y caracteres en Excel.
 *
 * Hay un tercer `kind`, `chart`: un grafico (`area`, `hbar` o `donut`) que
 * viaja SIEMPRE emparejado con su tabla gemela de los mismos datos, justo
 * antes que ella. Si el grafico se puede dibujar (canvas del navegador) se
 * incrusta como imagen y la tabla queda como anexo de datos; si no, la
 * seccion de chart se omite y el documento conserva la tabla. El par
 * chart+tabla comparte titulo a proposito: quien pinta el titulo del chart
 * suprime el de la tabla siguiente, para no titular dos veces lo mismo.
 *
 * Todo texto visible del documento nace aqui, ya traducido con el `t` de la
 * aplicacion: los generadores no llevan ni un solo literal de idioma. Un
 * literal en un generador sale en espanol (o en ingles) con la app en el otro
 * idioma, y solo se ve al abrir el archivo descargado.
 * ═══════════════════════════════════════════════════════════════════════════ */

/** Metadatos comunes: quien exporta y cuando. */
function metaRows({ user, language, t }) {
  return [
    { label: t("exportedBy"), value: displayName(user) || "—" },
    { label: t("exportedAt"), value: formatStamp(new Date(), language) },
  ];
}

export function buildStatsModel({
  scope,
  form,
  analytics,
  insights,
  user,
  t,
  typeLabel,
  language,
}) {
  const meta = metaRows({ user, language, t });
  /* El nombre de archivo usa el dia en ISO, NO la marca de tiempo. Cortar los
     diez primeros caracteres de "1 de octubre de 2026, 14:32" --que es lo que se
     hacia antes-- producia nombres como "estadisticas-1 de octub", con espacios
     y sin dia. */
  const day = new Date().toISOString().slice(0, 10);

  if (scope === "form") {
    return modelFromForm({ form, analytics, meta, t, typeLabel, language, day });
  }
  return modelFromOverview({ insights, meta, t, language, day });
}

/* Las etiquetas de pregunta llegan guardadas con el idioma con el que se creó
 * el formulario (plantillas e IA): un campo de provincia creado desde la
 * plantilla trae «Province» aunque la app esté en español. La pantalla las
 * resuelve con `localizedStoredLabel` (QuestionChart) y el documento exportado
 * tiene que decir lo mismo que la vista de la que sale, así que el modelo
 * aplica el mismo ayudante: etiqueta conocida de plantilla/diccionario o valor
 * por defecto del tipo → su forma de LanguageContext; pregunta redactada por
 * la persona → tal cual la escribió. */
function questionDisplayLabel(q, t) {
  return localizedStoredLabel(q?.label, q?.type, t) || "—";
}

/* El backend emite las opciones de sí/no como literales canónicos en inglés
 * («Yes»/«No», analytics.service) sin importar el idioma de la petición. En
 * una pregunta `yes_no` esos dos valores son el dato, no texto de la persona:
 * se traducen con las claves de siempre. En cualquier otro tipo una opción
 * que diga «Yes» la escribió el autor del formulario y se respeta. */
function breakdownOptionLabel(q, b, t) {
  const raw = b?.label ?? "—";
  if (q?.type === "yes_no") {
    if (raw === "Yes") return t("yes");
    if (raw === "No") return t("no");
  }
  return raw;
}

/* Los navegadores llegan del backend como etiquetas canónicas en inglés
 * («Chrome», «Other»…) y la pantalla las traduce al idioma activo
 * (Insights/EntityStats). El documento tiene que decir lo mismo que la vista
 * de la que sale, así que se aplica el mismo mapa; un nombre que no esté en
 * el mapa se respeta tal cual. */
function deviceDisplayLabel(label, t) {
  return (
    {
      Chrome: t("browserChrome"),
      Firefox: t("browserFirefox"),
      Safari: t("browserSafari"),
      Edge: t("browserEdge"),
      Other: t("browserOther"),
    }[label] || label
  );
}

/** Vista de un formulario concreto. */
function modelFromForm({ form, analytics, meta, t, typeLabel, language, day }) {
  const stats = analytics?.stats || {};
  const timeline = analytics?.timeline || [];
  const questions = analytics?.questions || [];
  const totalResponses = stats.totalResponses ?? 0;

  const sections = [];

  sections.push({
    id: "summary",
    kind: "kv",
    title: t("exportSummary"),
    columns: [
      { key: "label", label: t("exportMetric"), weight: 3 },
      { key: "value", label: t("exportValue"), weight: 2, align: "right" },
    ],
    rows: [
      { label: t("responses"), value: num(totalResponses) },
      { label: t("totalViews"), value: num(stats.views) },
      { label: t("responseConversionRate"), value: `${stats.conversionRate ?? 0}%` },
      { label: t("completion"), value: `${stats.completionRate ?? 0}%` },
      { label: t("time"), value: formatDuration(stats.avgCompletionTime) },
    ],
  });

  if (timeline.length) {
    sections.push({
      id: "chart-timeline",
      kind: "chart",
      chartType: "area",
      title: t("exportTimeline"),
      data: {
        categories: timeline.map((d) => dayShortLabel(d.date, language)),
        values: timeline.map((d) => Number(d.count) || 0),
      },
    });
    let cumulative = 0;
    sections.push({
      id: "timeline",
      kind: "table",
      title: t("exportTimeline"),
      columns: [
        { key: "date", label: t("exportDate"), weight: 2 },
        { key: "count", label: t("responses"), weight: 1, align: "right" },
        { key: "share", label: t("exportShare"), weight: 1, align: "right" },
        { key: "cumulative", label: t("exportCumulative"), weight: 1, align: "right" },
      ],
      rows: timeline.map((d) => {
        cumulative += Number(d.count) || 0;
        return {
          date: dayLabel(d.date, language),
          count: num(d.count),
          share: pct(d.count, totalResponses),
          cumulative: num(cumulative),
        };
      }),
    });
  }

  /* Dispositivos/navegadores de ESTE formulario (`analytics.devices`): la
     pantalla los pinta en Analytics y el documento los omitía. */
  const formDevices = analytics?.devices || [];
  if (formDevices.length) {
    const deviceTotal = formDevices.reduce((s, d) => s + (Number(d.value) || 0), 0);
    sections.push({
      id: "devices",
      kind: "table",
      title: t("devices"),
      columns: [
        { key: "label", label: t("exportDevice"), weight: 3 },
        { key: "value", label: t("exportSessions"), weight: 1, align: "right" },
        { key: "share", label: t("exportShare"), weight: 1, align: "right" },
      ],
      rows: formDevices.map((d) => ({
        label: deviceDisplayLabel(d.label, t),
        value: num(d.value),
        share: pct(d.value, deviceTotal),
      })),
    });
  }

  /* Encuestados IDP verificados: la pantalla los lista; el documento al
     menos declara cuántos hay (sin volcar identidades en el anexo). */
  const respondents = analytics?.respondents || [];
  if (respondents.length) {
    sections.push({
      id: "respondents",
      kind: "kv",
      title: t("idpRespondents"),
      columns: [
        { key: "label", label: t("exportMetric"), weight: 3 },
        { key: "value", label: t("exportValue"), weight: 2, align: "right" },
      ],
      rows: [{ label: t("idpRespondents"), value: num(respondents.length) }],
    });
  }

  if (questions.length) {
    sections.push({
      id: "questions",
      kind: "table",
      title: t("exportQuestions"),
      columns: [
        { key: "label", label: t("exportQuestion"), weight: 5 },
        { key: "type", label: t("exportType"), weight: 2 },
        { key: "total", label: t("responses"), weight: 1, align: "right" },
        { key: "skipped", label: t("exportSkipped"), weight: 1, align: "right" },
        { key: "coverage", label: t("exportCoverage"), weight: 1, align: "right" },
      ],
      /* `total` = contestadas (misma cifra que encabeza cada tarjeta en
         pantalla); antes el resumen ponía el total de la encuesta y la
         cobertura salía con otro denominador. `skipped` cuadra la cuenta:
         contestadas + sin responder = respuestas que vieron la pregunta. */
      rows: questions.map((q) => ({
        label: questionDisplayLabel(q, t),
        type: typeLabel(q.type),
        total: num(q.total),
        skipped: num(q.skipped ?? Math.max(0, (q.responses ?? totalResponses) - (q.total || 0))),
        coverage: pct(q.total, q.responses ?? totalResponses),
      })),
    });
  }

  /* Una tabla por pregunta con distribucion. Es lo que hace legible el
     documento: "el 40% eligio A" en una columna compacta obliga a saltar del
     resumen a la pregunta; con su propia tabla se lee de un vistazo. */
  for (const q of questions) {
    const label = questionDisplayLabel(q, t);
    if (Array.isArray(q.breakdown) && q.breakdown.length) {
      const isRank = q.breakdown.some((b) => b.averageRank != null);
      const hasAverageScore = q.breakdown.some((b) => b.averageScore != null);
      const hasAverage = q.average != null;
      /* Denominador ÚNICO con la pantalla: contestadas + sin responder (los
         que vieron la pregunta). Con `q.total` (solo contestadas) una opción
         con 4 de 8 contestadas de 10 envíos salía 50% en el documento y 40%
         en pantalla. */
      const denom =
        q.skipped != null ? (Number(q.total) || 0) + (Number(q.skipped) || 0) : q.responses ?? q.total;
      const skippedCount = Number(q.skipped) || 0;
      const optionRows = [
        ...q.breakdown.map((b) => ({
          label: breakdownOptionLabel(q, b, t),
          count: num(b.count),
          share: pct(b.count, denom),
          averageRank: b.averageRank != null ? String(b.averageRank) : "",
          averageScore: b.averageScore != null ? String(b.averageScore) : "",
        })),
        ...(skippedCount > 0
          ? [
              {
                label: t("exportSkipped"),
                count: num(skippedCount),
                share: pct(skippedCount, denom),
                averageRank: "",
                averageScore: "",
              },
            ]
          : []),
      ];
      /* Barras ordenadas de mayor a menor: el patron de respuesta se ve de un
       * vistazo y la tabla gemela conserva el orden original del dato. */
      sections.push({
        id: `chart-q-${q.id}`,
        kind: "chart",
        chartType: "hbar",
        title: label,
        data: {
          items: [...q.breakdown]
            .sort((a, b) => (Number(b.count) || 0) - (Number(a.count) || 0))
            .slice(0, 10)
            .map((b) => ({
              label: breakdownOptionLabel(q, b, t),
              value: Number(b.count) || 0,
              valueText: `${num(b.count)} · ${pct(b.count, denom)}`,
            })),
        },
      });
      sections.push({
        id: `q-${q.id}`,
        kind: "table",
        title: isRank ? `${label} · ${t("exportAverageRank")}` : label,
        columns: [
          { key: "label", label: t("exportOption"), weight: 4 },
          { key: "count", label: t("responses"), weight: 1, align: "right" },
          { key: "share", label: t("exportShare"), weight: 1, align: "right" },
          ...(isRank
            ? [{ key: "averageRank", label: t("exportAverageRank"), weight: 1, align: "right" }]
            : []),
          ...(hasAverageScore
            ? [{ key: "averageScore", label: t("exportAverage"), weight: 1, align: "right" }]
            : []),
          ...(hasAverage
            ? [{ key: "average", label: t("exportAverage"), weight: 1, align: "right" }]
            : []),
        ],
        rows: optionRows.map((r, i) => ({
          ...r,
          ...(hasAverage && i === 0 ? { average: String(q.average) } : hasAverage ? { average: "" } : {}),
        })),
      });
    }

    if (Array.isArray(q.samples) && q.samples.length) {
      sections.push({
        id: `s-${q.id}`,
        kind: "table",
        title: `${label} · ${t("exportSamples")}`,
        columns: [
          { key: "index", label: "#", weight: 1 },
          { key: "text", label: t("exportSample"), weight: 8 },
        ],
        rows: [
          ...q.samples.slice(0, MAX_SAMPLES).map((raw, i) => {
            const text = String(raw);
            const clipped = text.length > MAX_SAMPLE_LEN ? `${text.slice(0, MAX_SAMPLE_LEN)}...` : text;
            return { index: String(i + 1), text: clipped };
          }),
          /* Aviso de truncamiento: sin él, 20 respuestas abiertas parecían 8. */
          ...(q.samples.length > MAX_SAMPLES
            ? [{ index: "…", text: `(${q.samples.length} · ${t("exportSamples")}: ${MAX_SAMPLES})` }]
            : []),
        ],
      });
    }
  }

  const title = t("insights");
  return {
    title,
    subtitle: form?.title || t("noTitle"),
    /* Marca y rotulo del panel: texto que los generadores pintan tal cual en
     * la cabecera de cada documento. Se resuelve aqui, con `t()`, como el
     * resto de etiquetas del modelo: ningun generador lleva literales. */
    brand: t("exportBrand"),
    dashboardTag: t("exportDashboard"),
    summaryTitle: t("exportSummary"),
    meta,
    chartsTitle: t("exportCharts"),
    sections,
    filename: `${slugify(form?.title, t("insights"))}-${day}`,
  };
}

/** Vista general: las metricas agregadas de todos los formularios. */
function modelFromOverview({ insights, meta, t, language, day }) {
  const stats = insights?.stats || {};
  const timeline = insights?.timeline || [];
  const devices = insights?.devices || [];
  const topForms = insights?.topForms || [];
  const totalResponses = stats.totalResponses ?? 0;
  const deviceTotal = devices.reduce((sum, d) => sum + (d.value || 0), 0);

  const sections = [];

  sections.push({
    id: "summary",
    kind: "kv",
    title: t("exportSummary"),
    columns: [
      { key: "label", label: t("exportMetric"), weight: 3 },
      { key: "value", label: t("exportValue"), weight: 2, align: "right" },
    ],
    rows: [
      { label: t("exportTotalForms"), value: num(stats.totalForms) },
      { label: t("published"), value: num(stats.published) },
      { label: t("responses"), value: num(totalResponses) },
      { label: t("totalViews"), value: num(stats.totalViews) },
      { label: t("conversion"), value: `${stats.conversion ?? 0}%` },
      { label: t("time"), value: formatDuration(stats.avgCompletionTime) },
    ],
  });

  if (timeline.length) {
    sections.push({
      id: "chart-timeline",
      kind: "chart",
      chartType: "area",
      title: t("exportTimeline"),
      data: {
        categories: timeline.map((d) => dayShortLabel(d.date, language)),
        values: timeline.map((d) => Number(d.count) || 0),
      },
    });
    sections.push({
      id: "timeline",
      kind: "table",
      title: t("exportTimeline"),
      columns: [
        { key: "date", label: t("exportDate"), weight: 2 },
        { key: "count", label: t("responses"), weight: 1, align: "right" },
        { key: "share", label: t("exportShare"), weight: 1, align: "right" },
      ],
      rows: timeline.map((d) => ({
        date: dayLabel(d.date, language),
        count: num(d.count),
        share: pct(d.count, totalResponses),
      })),
    });
  }

  if (devices.length) {
    sections.push({
      id: "chart-devices",
      kind: "chart",
      chartType: "donut",
      title: t("devices"),
      data: {
        slices: devices.map((d) => ({
          label: deviceDisplayLabel(d.label, t),
          value: Number(d.value) || 0,
        })),
        total: deviceTotal,
        centerLabel: t("exportSessions"),
      },
    });
    sections.push({
      id: "devices",
      kind: "table",
      /* Estas tres reusen las claves que ya usa la pantalla --`devices`,
         `topForms` y `form`-- y no unas `export*` propias. El documento tiene
         que decir lo mismo que la vista de la que sale, y una clave duplicada
         puede quedarse sin traducir sin que se note en pantalla: entonces el
         documento saca el nombre de la clave tal cual, en medio de una tabla. */
      title: t("devices"),
      columns: [
        { key: "label", label: t("exportDevice"), weight: 3 },
        { key: "value", label: t("exportSessions"), weight: 1, align: "right" },
        { key: "share", label: t("exportShare"), weight: 1, align: "right" },
      ],
      rows: devices.map((d) => ({
        label: deviceDisplayLabel(d.label, t),
        value: num(d.value),
        share: pct(d.value, deviceTotal),
      })),
    });
  }

  /* Mapa de calor (día × hora) tal como lo pinta la pantalla: antes el
     documento general lo omitía aunque el payload ya lo traía. */
  const heatmap = insights?.heatmap || [];
  if (heatmap.length) {
    const weekdayName = (day) => {
      try {
        return new Intl.DateTimeFormat(language || "es", { weekday: "long", timeZone: "UTC" }).format(
          new Date(Date.UTC(2024, 0, 7 + Number(day))),
        );
      } catch {
        return String(day);
      }
    };
    sections.push({
      id: "heatmap",
      kind: "table",
      title: t("busiestDays"),
      columns: [
        { key: "day", label: t("exportDate"), weight: 2 },
        { key: "hour", label: t("time"), weight: 1, align: "right" },
        { key: "count", label: t("responses"), weight: 1, align: "right" },
      ],
      rows: [...heatmap]
        .sort((a, b) => a.day - b.day || a.hour - b.hour)
        .map((h) => ({
          day: weekdayName(h.day),
          hour: `${h.hour}:00`,
          count: num(h.count),
        })),
    });
  }

  if (topForms.length) {
    sections.push({
      id: "chart-topForms",
      kind: "chart",
      chartType: "hbar",
      title: t("topForms"),
      /* El nombre del formulario se pinta entero en dos líneas centradas
       * sobre su barra (ver `hbarLayout` en exportCharts): recortarlo con
       * «…» dejaba formularios indistinguibles en el chart. */
      data: {
        wrapLabels: true,
        items: [...topForms]
          .sort((a, b) => (Number(b.responses) || 0) - (Number(a.responses) || 0))
          .map((f) => ({
            label: f.title || "—",
            value: Number(f.responses) || 0,
            valueText: num(f.responses),
          })),
      },
    });
    sections.push({
      id: "topForms",
      kind: "table",
      title: t("topForms"),
      columns: [
        { key: "title", label: t("form"), weight: 5 },
        { key: "status", label: t("exportStatus"), weight: 2 },
        { key: "responses", label: t("responses"), weight: 1, align: "right" },
        { key: "share", label: t("exportShare"), weight: 1, align: "right" },
        { key: "views", label: t("totalViews"), weight: 1, align: "right" },
        { key: "conversion", label: t("conversion"), weight: 1, align: "right" },
      ],
      rows: topForms.map((f) => ({
        title: f.title || "—",
        /* Publicado incluye los estados legados (`visible`/`publico`); un
           borrador archivado no es simplemente «borrador» a secas. */
        status: f.isArchived
          ? t("statusArchived")
          : ["published", "visible", "publico"].includes(f.status)
            ? t("published")
            : t("drafts"),
        responses: num(f.responses),
        share: pct(f.responses, totalResponses),
        views: num(f.views),
        conversion: `${f.conversion ?? 0}%`,
      })),
    });
  }

  return {
    title: t("insights"),
    subtitle: t("performanceAllForms"),
    /* Mismos campos de cabecera que en la vista de formulario: ver alli. */
    brand: t("exportBrand"),
    dashboardTag: t("exportDashboard"),
    summaryTitle: t("exportSummary"),
    meta,
    chartsTitle: t("exportCharts"),
    sections,
    filename: `${slugify(t("insights"))}-${day}`,
  };
}

/* ═══════════════════════════════════════════════════════════════════════════
 * Excel
 * ═══════════════════════════════════════════════════════════════════════════ */

export async function generateXlsx(model, palette, logo) {
  /* Devuelve los bytes en vez de descargar. Que el generador no tenga el efecto
     secundario de Lanzar el navegador es lo que permite auditar el archivo
     produced --abrirlo, buscar el color de marca, contar sus hojas-- en lugar de
     tener que confiar en que "ha salido bien". La descarga ocurre en un unico
     sitio, `exportStats`. */
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = model.meta.find((m) => m.label)?.value || model.brand || model.title;
  wb.created = new Date();

  let imageId = null;
  if (logo) {
    imageId = wb.addImage({ base64: logo.dataUrl.slice(logo.dataUrl.indexOf(",") + 1), extension: "png" });
  }

  /* Los charts se dibujan una vez y se incrustan como imagen (PNG): ExcelJS
   * no tiene API de graficos nativos aprovechable, y asi el Excel lleva el
   * mismo dibujo que Word y PDF. Sin canvas el mapa sale vacio y no se crea
   * ninguna hoja de graficos: las tablas ya llevan esos datos. */
  const chartImages = await buildChartImages(model, palette);

  const cover = wb.addWorksheet(sheetName(model.subtitle, model.summaryTitle || model.title), {
    views: [{ showGridLines: false }],
  });
  cover.views = [{ showGridLines: false }];
  cover.properties.tabColor = { argb: argbHex(palette.primary) };

  const topBand = cover.getRow(1);
  topBand.height = 12;
  for (let c = 1; c <= 12; c += 1) {
    const cell = topBand.getCell(c);
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: argbHex(palette.primary) } };
    cell.border = { top: { style: "thin", color: { argb: argbHex(palette.primaryDark) } } };
  }

  const panel = cover.getRow(2);
  panel.height = 10;
  for (let c = 1; c <= 12; c += 1) {
    const cell = panel.getCell(c);
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: argbHex(palette.primaryLight) } };
  }

  if (imageId) {
    const height = 54;
    cover.addImage(imageId, {
      tl: { col: 0.2, row: 2.6 },
      ext: { width: Math.round(height * logo.ratio), height },
    });
  }

  const titleRow = cover.getRow(imageId ? 5 : 4);
  const titleCell = titleRow.getCell(1);
  titleCell.value = model.title;
  titleCell.font = { bold: true, size: 18, color: { argb: argbHex(palette.primaryDark) } };
  titleCell.alignment = { vertical: "middle" };
  cover.getCell("A" + titleRow.number).value = model.title;

  const subtitleRow = cover.getRow(imageId ? 6 : 5);
  const subtitleCell = subtitleRow.getCell(1);
  subtitleCell.value = model.subtitle;
  subtitleCell.font = { size: 11, color: { argb: argbHex(palette.muted) } };
  cover.getCell("A" + subtitleRow.number).value = model.subtitle;

  const chipRow = cover.getRow(imageId ? 7 : 6);
  const chipCell = chipRow.getCell(1);
  chipCell.value = model.dashboardTag || model.title;
  chipCell.font = { bold: true, size: 9, color: { argb: argbHex(palette.onStrong) } };
  chipCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: argbHex(palette.primary) } };
  chipCell.alignment = { horizontal: "center" };

  const metaStart = imageId ? 9 : 8;
  model.meta.forEach((m, i) => {
    const row = cover.getRow(metaStart + i);
    row.getCell(1).value = m.label;
    row.getCell(1).font = { bold: true, size: 10, color: { argb: argbHex(palette.muted) } };
    row.getCell(2).value = m.value;
    row.getCell(2).font = { size: 10, color: { argb: argbHex(palette.ink) } };
  });

  /* Tres tarjetas KPI por fila: cada una ocupa dos columnas fusionadas
   * (rotulo sobre fondo claro, valor grande debajo), separadas por una
   * columna estrecha de aire. Sustituye a la lista plana de metricas: el
   * resumen se lee como el panel de la pantalla de estadisticas. */
  const CARD_PAIRS = [
    [1, 2],
    [4, 5],
    [7, 8],
  ];
  /* Con el setter, no con el getter: `ws.columns` es null hasta que existe
   * la primera columna, y leerlo con forEach antes de tiempo revienta (y
   * con las celdas ya escritas solo alcanzaba las columnas 1-2). */
  cover.columns = [26, 26, 3, 26, 26, 3, 26, 26].map((width) => ({ width }));

  const summary = model.sections.find((s) => s.kind === "kv");
  let coverEndRow = metaStart + model.meta.length;
  if (summary) {
    const start = coverEndRow + 1;
    const cardBorder = {
      top: { style: "thin", color: { argb: argbHex(palette.rule) } },
      bottom: { style: "thin", color: { argb: argbHex(palette.rule) } },
      left: { style: "thin", color: { argb: argbHex(palette.rule) } },
      right: { style: "thin", color: { argb: argbHex(palette.rule) } },
    };
    summary.rows.forEach((r, i) => {
      const [c1, c2] = CARD_PAIRS[i % CARD_PAIRS.length];
      const labelRow = start + Math.floor(i / CARD_PAIRS.length) * 2;
      const valueRow = labelRow + 1;
      cover.mergeCells(labelRow, c1, labelRow, c2);
      cover.mergeCells(valueRow, c1, valueRow, c2);

      const labelCell = cover.getCell(labelRow, c1);
      labelCell.value = r.label;
      labelCell.font = { bold: true, size: 9, color: { argb: argbHex(palette.muted) } };
      labelCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: argbHex(palette.primaryLight) } };
      labelCell.alignment = { horizontal: "center", vertical: "middle" };

      const valueCell = cover.getCell(valueRow, c1);
      valueCell.value = r.value;
      valueCell.font = { bold: true, size: 16, color: { argb: argbHex(palette.strong) } };
      valueCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: argbHex(palette.paper) } };
      valueCell.alignment = { horizontal: "center", vertical: "middle" };

      for (let c = c1; c <= c2; c += 1) {
        cover.getCell(labelRow, c).border = cardBorder;
        cover.getCell(valueRow, c).border = cardBorder;
        cover.getCell(labelRow, c).fill = labelCell.fill;
        cover.getCell(valueRow, c).fill = valueCell.fill;
      }
      cover.getRow(labelRow).height = 16;
      cover.getRow(valueRow).height = 27;
      coverEndRow = valueRow;
    });
  }

  for (const section of model.sections.filter((s) => s.kind === "table")) {
    const ws = wb.addWorksheet(sheetName(section.title, section.id));
    ws.views = [{ showGridLines: false }];

    const totalWeight = section.columns.reduce((s, c) => s + (c.weight || 1), 0);
    ws.columns = section.columns.map((c) => ({
      width: Math.max(10, Math.round(((c.weight || 1) / totalWeight) * 60)),
    }));

    const header = ws.getRow(1);
    section.columns.forEach((c, i) => {
      const cell = header.getCell(i + 1);
      cell.value = c.label;
      cell.font = { bold: true, size: 11, color: { argb: argbHex(palette.onStrong) } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: argbHex(palette.strong) } };
      cell.alignment = { horizontal: c.align || "left", vertical: "middle" };
    });
    header.height = 22;

    section.rows.forEach((r, ri) => {
      const row = ws.getRow(ri + 2);
      section.columns.forEach((c, ci) => {
        const cell = row.getCell(ci + 1);
        cell.value = r[c.key] ?? "";
        cell.font = { size: 11, color: { argb: argbHex(palette.ink) } };
        cell.alignment = { horizontal: c.align || "left", vertical: "top", wrapText: true };
        cell.border = { bottom: { style: "hair", color: { argb: argbHex(palette.rule) } } };
        if (ri % 2 === 1) {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: argbHex(palette.wash) } };
        }
      });
    });

    ws.getColumn(1).width = Math.min(60, ws.getColumn(1).width + 20);
  }

  /* Charts: el primero del modelo (la evolucion diaria) abre la portada bajo
   * las tarjetas KPI; el resto vive en su propia hoja, cada uno con el titulo
   * de su seccion sobre la imagen, y las hojas de tablas hacen de anexo de
   * datos. Una imagen anclada no ocupa celdas: se reservan las filas que
   * cubre fijando su alto, para que el titulo siguiente no quede tapado. */
  const placeChart = (ws, section, startRow) => {
    const img = chartImages.get(section.id);
    const displayW = 780;
    const displayH = Math.round(displayW / img.ratio);
    const titleRow = ws.getRow(startRow);
    const titleCell = titleRow.getCell(1);
    titleCell.value = section.title;
    titleCell.font = { bold: true, size: 13, color: { argb: argbHex(palette.strong) } };
    titleRow.height = 20;

    const chartImageId = wb.addImage({
      base64: img.dataUrl.slice(img.dataUrl.indexOf(",") + 1),
      extension: "png",
    });
    ws.addImage(chartImageId, {
      tl: { col: 0.1, row: startRow },
      ext: { width: displayW, height: displayH },
    });

    const reserved = Math.ceil(displayH / 20) + 1;
    for (let r = startRow + 1; r <= startRow + reserved; r += 1) ws.getRow(r).height = 20;
    return startRow + reserved + 2;
  };

  const heroSection = model.sections.find((s) => s.kind === "chart" && chartImages.has(s.id));
  if (heroSection) placeChart(cover, heroSection, coverEndRow + 2);

  const restCharts = model.sections.filter(
    (s) => s.kind === "chart" && chartImages.has(s.id) && s !== heroSection
  );
  if (restCharts.length) {
    const ws = wb.addWorksheet(sheetName(model.chartsTitle || model.title, model.chartsTitle || model.title), {
      views: [{ showGridLines: false }],
    });
    ws.views = [{ showGridLines: false }];
    ws.properties.tabColor = { argb: argbHex(palette.accent) };
    /* Setter y no getter: en una hoja recien creada `ws.columns` es null
     * (ExcelJS no crea las columnas hasta la primera celda) y el forEach de
     * siempre lanza "Cannot read properties of null (reading 'forEach')". */
    ws.columns = Array.from({ length: 8 }, (_, i) => ({ width: i === 0 ? 30 : 18 }));
    let row = 1;
    for (const section of restCharts) row = placeChart(ws, section, row);
  }

  const buffer = await wb.xlsx.writeBuffer();
  return { data: buffer, filename: `${model.filename}.xlsx`, mime: MIME.xlsx };
}

/* ═══════════════════════════════════════════════════════════════════════════
 * Word
 * ═══════════════════════════════════════════════════════════════════════════ */

export async function generateDocx(model, palette, logo) {
  const {
    AlignmentType,
    BorderStyle,
    Document,
    ImageRun,
    Packer,
    Paragraph,
    ShadingType,
    Table,
    TableCell,
    TableRow,
    TextRun,
    VerticalAlign,
    WidthType,
  } = await import("docx");

  const chartImages = await buildChartImages(model, palette);

  const noSide = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  const noBorders = {
    top: noSide,
    bottom: noSide,
    left: noSide,
    right: noSide,
    insideHorizontal: noSide,
    insideVertical: noSide,
  };
  const hair = { style: BorderStyle.SINGLE, size: 4, color: bareHex(palette.rule) };
  const tableBorders = {
    top: hair,
    bottom: hair,
    left: hair,
    right: hair,
    insideHorizontal: hair,
    insideVertical: hair,
  };

  /* Cabecera: logo a la izquierda y bloque de titulo a su derecha, en una
     tabla sin bordes. Es la unica forma que docx ofrece de alinear dos bloques
     de alturas distintas en horizontal. */
  const LOGO_H = 52;
  const logoParagraph = logo
    ? new Paragraph({
        children: [
          new ImageRun({
            data: logo.bytes,
            type: "png",
            transformation: { width: Math.round(LOGO_H * logo.ratio), height: LOGO_H },
          }),
        ],
      })
    : new Paragraph({ children: [] });

  const headerRow = new TableRow({
    children: [
      new TableCell({
        borders: noBorders,
        margins: { right: 220 },
        verticalAlign: VerticalAlign.CENTER,
        shading: { type: ShadingType.CLEAR, fill: bareHex(palette.primaryLight), color: "auto" },
        children: [logoParagraph],
      }),
      new TableCell({
        borders: noBorders,
        verticalAlign: VerticalAlign.CENTER,
        shading: { type: ShadingType.CLEAR, fill: bareHex(palette.primaryLight), color: "auto" },
        children: [
          new Paragraph({
            spacing: { after: 20 },
            children: [
              new TextRun({ text: model.brand || model.title, bold: true, size: 18, color: bareHex(palette.primaryDark) }),
            ],
          }),
          new Paragraph({
            spacing: { after: 20 },
            children: [
              new TextRun({ text: model.title, bold: true, size: 30, color: bareHex(palette.ink) }),
            ],
          }),
          new Paragraph({
            children: [
              new TextRun({ text: model.subtitle, size: 18, color: bareHex(palette.muted) }),
            ],
          }),
        ],
      }),
    ],
  });

  const children = [
    new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: noBorders, rows: [headerRow] }),
    new Paragraph({
      spacing: { before: 80, after: 160 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: bareHex(palette.primary), space: 2 } },
      children: [],
    }),
    new Paragraph({
      spacing: { before: 0, after: 80 },
      children: [
        new TextRun({ text: model.dashboardTag || model.title, bold: true, size: 16, color: bareHex(palette.primaryDark) }),
      ],
    }),
  ];

  for (const m of model.meta) {
    children.push(
      new Paragraph({
        spacing: { after: 40 },
        children: [
          new TextRun({ text: `${m.label}: `, bold: true, size: 17, color: bareHex(palette.muted) }),
          new TextRun({ text: m.value, size: 17, color: bareHex(palette.ink) }),
        ],
      })
    );
  }

  /* El título va inseparable de lo que titula (`keepNext` + `keepLines`):
   * sin eso, Word dejaba el título solo al final de una hoja y el chart o
   * la tabla empezaba en la siguiente. `keepNext` en la imagen enlaza a su
   * vez con la tabla gemela, así que título, gráfico y primera fila quedan
   * en la misma hoja. */
  const sectionTitle = (section) =>
    new Paragraph({
      spacing: { before: 320, after: 120 },
      keepNext: true,
      keepLines: true,
      widowControl: true,
      children: [
        new TextRun({ text: section.title, bold: true, size: 24, color: bareHex(palette.strong) }),
      ],
    });

  /* El chart y su tabla gemela comparten titulo (ver el modelo): se pinta una
   * sola vez, sobre el grafico, y la tabla siguiente va sin titular. Sin
   * imagen el chart se omite entero y la tabla conserva el suyo. */
  let skipNextTitle = null;
  for (const section of model.sections) {
    if (section.kind === "chart") {
      const img = chartImages.get(section.id);
      if (!img) continue;
      children.push(sectionTitle(section));
      const imgW = 640;
      children.push(
        new Paragraph({
          spacing: { after: 120 },
          keepNext: true,
          keepLines: true,
          children: [
            new ImageRun({
              data: img.bytes,
              type: "png",
              transformation: { width: imgW, height: Math.round(imgW / img.ratio) },
            }),
          ],
        })
      );
      skipNextTitle = section.title;
      continue;
    }

    if (section.title !== skipNextTitle) children.push(sectionTitle(section));
    skipNextTitle = null;

    if (section.kind === "kv") {
      /* Metricas como tarjetas: valor grande sobre su rotulo, tres por fila.
       * La ultima fila se rellena con celdas vacias para que la rejilla no
       * se descuadre. */
      const cols = Math.min(3, Math.max(1, section.rows.length));
      const cardRows = [];
      for (let i = 0; i < section.rows.length; i += cols) {
        const slice = section.rows.slice(i, i + cols);
        const cells = slice.map(
          (r) =>
            new TableCell({
              shading: { type: ShadingType.CLEAR, fill: bareHex(palette.wash), color: "auto" },
              margins: { top: 120, bottom: 120, left: 160, right: 160 },
              children: [
                new Paragraph({
                  spacing: { after: 60 },
                  children: [
                    new TextRun({ text: String(r.value ?? ""), bold: true, size: 30, color: bareHex(palette.strong) }),
                  ],
                }),
                new Paragraph({
                  children: [new TextRun({ text: String(r.label ?? ""), size: 16, color: bareHex(palette.muted) })],
                }),
              ],
            })
        );
        while (cells.length < cols) {
          cells.push(
            new TableCell({
              shading: { type: ShadingType.CLEAR, fill: bareHex(palette.paper), color: "auto" },
              children: [new Paragraph({ children: [] })],
            })
          );
        }
        cardRows.push(new TableRow({ cantSplit: true, children: cells }));
      }
      children.push(
        new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: tableBorders, rows: cardRows })
      );
      continue;
    }

    const headerCells = [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: section.columns.map((c) =>
          new TableCell({
            shading: { type: ShadingType.CLEAR, fill: bareHex(palette.strong), color: "auto" },
            margins: { top: 60, bottom: 60, left: 90, right: 90 },
            children: [
              new Paragraph({
                alignment: c.align === "right" ? AlignmentType.RIGHT : AlignmentType.LEFT,
                keepLines: true,
                children: [
                  new TextRun({
                    text: c.label,
                    bold: true,
                    size: 18,
                    color: bareHex(palette.onStrong),
                  }),
                ],
              }),
            ],
          })
        ),
      }),
    ];

    const bodyRows = section.rows.map((r, ri) =>
      new TableRow({
        cantSplit: true,
        children: section.columns.map((c) =>
          new TableCell({
            /* Bandas alternas: el mismo `wash` que en el PDF y en Excel, para
               que los tres documentos se lean como la misma familia. */
            shading: { type: ShadingType.CLEAR, fill: bareHex(ri % 2 ? palette.wash : palette.paper), color: "auto" },
            margins: { top: 60, bottom: 60, left: 90, right: 90 },
            children: [
              new Paragraph({
                alignment: c.align === "right" ? AlignmentType.RIGHT : AlignmentType.LEFT,
                keepLines: true,
                children: [
                  new TextRun({
                    text: String(r[c.key] ?? ""),
                    size: 19,
                    color: bareHex(palette.ink),
                    bold: false,
                  }),
                ],
              }),
            ],
          })
        ),
      })
    );

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: tableBorders,
        rows: [...headerCells, ...bodyRows],
      })
    );
  }

  const doc = new Document({
    creator: model.meta[0]?.value || model.brand || model.title,
    title: `${model.title} - ${model.subtitle}`,
    description: model.meta.map((m) => `${m.label}: ${m.value}`).join(" | "),
    sections: [{ properties: {}, children }],
  });

  const blob = await Packer.toBlob(doc);
  return { data: blob, filename: `${model.filename}.docx`, mime: MIME.docx };
}

/* ═══════════════════════════════════════════════════════════════════════════
 * PDF
 * ═══════════════════════════════════════════════════════════════════════════ */

export async function generatePdf(model, palette, logo) {
  const { jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");

  const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait" });
  const chartImages = await buildChartImages(model, palette);
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const M = 44;
  const usable = pageW - M * 2;

  const ink = rgbTriplet(palette.ink);
  const muted = rgbTriplet(palette.muted);
  const primary = rgbTriplet(palette.primary);
  const primaryDark = rgbTriplet(palette.primaryDark);
  const strong = rgbTriplet(palette.strong);
  const onStrong = rgbTriplet(palette.onStrong);
  const rule = rgbTriplet(palette.rule);
  const wash = rgbTriplet(palette.wash);
  const paper = rgbTriplet(palette.paper);

  /* ── Cabecera premium tipo dashboard ejecutivo ── */
  const bannerY = M;
  const bannerH = 82;
  const bannerW = pageW - M * 2;
  doc.setFillColor(...primary);
  doc.roundedRect(M, bannerY, bannerW, bannerH, 16, 16, "F");
  doc.setDrawColor(...primaryDark);
  doc.roundedRect(M, bannerY, bannerW, bannerH, 16, 16, "S");

  const badgeText = model.dashboardTag || model.title;
  doc.setFont("helvetica", "bold").setFontSize(8.2);
  /* La pildora se dimensiona con el texto ya traducido: en ingles el rotulo
   * es mas largo que en espanol y un ancho fijo lo dejaria cortado. */
  const badgeW = Math.max(110, doc.getTextWidth(badgeText) + 28);
  const badgeH = 18;
  doc.setFillColor(...onStrong);
  doc.roundedRect(pageW - M - badgeW - 8, bannerY + 12, badgeW, badgeH, 9, 9, "F");
  doc.setTextColor(...primary);
  doc.text(badgeText, pageW - M - badgeW / 2 - 8, bannerY + 25, { align: "center" });

  const LOGO_H = 28;
  let textX = M + 20;
  if (logo) {
    const logoW = Math.min(LOGO_H * logo.ratio, usable * 0.32);
    doc.addImage(logo.dataUrl, "PNG", M + 16, bannerY + 20, logoW, LOGO_H, undefined, "FAST");
    textX = M + 18 + logoW + 16;
  }

  doc.setTextColor(...onStrong);
  doc.setFont("helvetica", "bold").setFontSize(10.5);
  doc.text(model.brand || model.title, textX, bannerY + 26);

  const textW = pageW - textX - M - 18;
  let cursor = bannerY + 45;
  doc.setFont("helvetica", "bold").setFontSize(18);
  for (const line of doc.splitTextToSize(model.title, textW)) {
    doc.text(line, textX, cursor);
    cursor += 17;
  }
  doc.setFont("helvetica", "normal").setFontSize(10);
  for (const line of doc.splitTextToSize(model.subtitle, textW)) {
    doc.text(line, textX, cursor);
    cursor += 12;
  }

  cursor = bannerY + bannerH + 18;

  doc.setLineWidth(1.2).setDrawColor(...primary);
  doc.line(M, cursor, M + 76, cursor);
  doc.setLineWidth(0.5).setDrawColor(...rule);
  doc.line(M + 76, cursor, pageW - M, cursor);

  cursor += 14;
  doc.setFont("helvetica", "normal").setFontSize(8.5).setTextColor(...muted);
  doc.text(
    model.meta.map((m) => `${m.label}: ${m.value}`).join("    ·    "),
    M,
    cursor
  );
  cursor += 12;

  /* ── Secciones ── */
  /* Título y contenido en la misma hoja, siempre. Antes la decisión de
   * cambio de página solo comprobaba que cupiera el TÍTULO: el título se
   * pintaba al final de una hoja y `autoTable` (o las tarjetas) empezaban en
   * la siguiente. Ahora, antes de pintar el título, se calcula lo que el
   * contenido necesita para ARRANCAR en esa hoja —cabecera de tabla y las
   * dos primeras filas, o el bloque entero de tarjetas— y si no cabe, título
   * y contenido saltan juntos. La estimación es por exceso a propósito
   * (línea de 11,5 pt para una fuente de 8,5): ante la duda, saltar antes
   * que dejar el título huérfano. */
  const PAGE_BOTTOM = pageH - M - 30;
  const TOP_Y = M + 6;
  const columnWidthsFor = (tableSection) => {
    const totalWeight = tableSection.columns.reduce((s, c) => s + (c.weight || 1), 0);
    return tableSection.columns.map((c) => (usable * (c.weight || 1)) / totalWeight);
  };
  const estimateRowHeight = (cells, widths, cellPadding) => {
    let lines = 1;
    cells.forEach((txt, i) => {
      const w = Math.max(10, (widths[i] || usable) - cellPadding * 2 - 2);
      lines = Math.max(lines, doc.splitTextToSize(String(txt ?? ""), w).length);
    });
    return lines * 11.5 + cellPadding * 2;
  };
  const estimateTableStartHeight = (tableSection) => {
    const widths = columnWidthsFor(tableSection);
    doc.setFont("helvetica", "bold").setFontSize(8.5);
    const headH = estimateRowHeight(
      tableSection.columns.map((c) => c.label),
      widths,
      6,
    );
    doc.setFont("helvetica", "normal").setFontSize(8.5);
    const firstRowsH = tableSection.rows
      .slice(0, 2)
      .reduce(
        (sum, r) =>
          sum + estimateRowHeight(tableSection.columns.map((c) => String(r[c.key] ?? "")), widths, 5),
        0,
      );
    return headH + firstRowsH;
  };

  /* El chart y su tabla gemela comparten titulo (ver el modelo): se pinta una
   * sola vez, sobre el grafico, y la tabla siguiente va sin titular. */
  let skipNextTitle = null;
  for (let sectionIndex = 0; sectionIndex < model.sections.length; sectionIndex += 1) {
    const section = model.sections[sectionIndex];
    if (section.kind === "chart") {
      const img = chartImages.get(section.id);
      if (!img) continue;
      let drawW = usable;
      let drawH = usable / img.ratio;
      if (drawH > pageH - M * 2 - 40) {
        drawH = pageH - M * 2 - 40;
        drawW = drawH * img.ratio;
      }
      doc.setFont("helvetica", "bold").setFontSize(11.5);
      const chartTitleLines = doc.splitTextToSize(section.title, usable);
      const chartAloneNeeded = chartTitleLines.length * 14 + 16 + drawH + 20;
      /* La tabla gemela que sigue también arranca en esta hoja: se mira por
       * adelantado cuánto necesita para empezar (su título si lo lleva
       * aparte —el caso de rango— más cabecera y primeras filas). Si ni en
       * una hoja nueva cupieran gráfico y arranque a la vez, no se salta:
       * el gráfico se queda donde cabe y la tabla sigue sola, que es lo que
       * ya pasaba en ese caso imposible. */
      let chartNeeded = chartAloneNeeded;
      const nextSection = model.sections[sectionIndex + 1];
      if (nextSection?.kind === "table") {
        const nextTitleLines =
          nextSection.title && nextSection.title !== section.title
            ? doc.splitTextToSize(nextSection.title, usable).length * 14 + 26
            : 0;
        chartNeeded += nextTitleLines + estimateTableStartHeight(nextSection);
      }
      if (
        cursor + chartNeeded > PAGE_BOTTOM &&
        cursor > TOP_Y &&
        (TOP_Y + chartNeeded <= PAGE_BOTTOM || cursor + chartAloneNeeded > PAGE_BOTTOM)
      ) {
        doc.addPage();
        cursor = TOP_Y;
      }
      doc.setFont("helvetica", "bold").setFontSize(11.5).setTextColor(...strong);
      doc.text(chartTitleLines, M, cursor + 10);
      cursor += chartTitleLines.length * 14 + 16;
      doc.addImage(img.dataUrl, "PNG", M + (usable - drawW) / 2, cursor, drawW, drawH, undefined, "FAST");
      cursor += drawH + 20;
      skipNextTitle = section.title;
      continue;
    }

    const showTitle = section.title !== skipNextTitle;
    skipNextTitle = null;
    doc.setFont("helvetica", "bold").setFontSize(11.5);
    const titleLines = showTitle ? doc.splitTextToSize(section.title, usable) : [];
    const titleBlock = showTitle ? titleLines.length * 14 + 26 : 0;

    /* Lo que el contenido necesita para arrancar en esta misma hoja (ver la
     * nota del bucle): las tarjetas enteras, o cabecera + dos primeras filas
     * de la tabla. Se mide ANTES de pintar el título y el salto, si hace
     * falta, se hace con el título todavía sin pintar. */
    let kvPlan = null;
    let contentNeeded = 8;
    if (section.kind === "kv") {
      const cols = Math.min(3, Math.max(1, section.rows.length));
      const gap = 10;
      const cardW = (usable - (cols - 1) * gap) / cols;
      const cardH = 56;
      const rowCount = Math.ceil(section.rows.length / cols);
      const totalH = rowCount * cardH + Math.max(0, rowCount - 1) * gap;
      kvPlan = { cols, gap, cardW, cardH, totalH };
      contentNeeded = totalH;
    } else if (section.kind === "table") {
      contentNeeded = estimateTableStartHeight(section);
    }
    if (cursor + titleBlock + contentNeeded > PAGE_BOTTOM && cursor > TOP_Y) {
      doc.addPage();
      cursor = TOP_Y;
    }
    if (showTitle) {
      doc.setFont("helvetica", "bold").setFontSize(11.5).setTextColor(...strong);
      doc.text(titleLines, M, cursor + 10);
      cursor += titleBlock;
    }

    if (section.kind === "kv") {
      /* Metricas como tarjetas: valor grande con su rotulo debajo y una
       * guioncito de acento, tres por fila. Es el mismo panel que la
       * portada del Excel y las tarjetas de Word, dibujado con primitivas.
       * Sin salto aquí: el bloque ya se midió arriba, junto al título; un
       * salto tras pintar el título era el título huérfano. */
      const { cols, gap, cardW, cardH, totalH } = kvPlan;
      section.rows.forEach((r, i) => {
        const cx = M + (i % cols) * (cardW + gap);
        const cy = cursor + Math.floor(i / cols) * (cardH + gap);
        doc.setFillColor(...paper);
        doc.setDrawColor(...rule);
        doc.setLineWidth(0.7);
        doc.roundedRect(cx, cy, cardW, cardH, 8, 8, "FD");
        doc.setFillColor(...primary);
        doc.roundedRect(cx + 12, cy + 9, 26, 3.5, 1.7, 1.7, "F");
        doc.setFont("helvetica", "bold").setFontSize(16).setTextColor(...strong);
        doc.text(String(r.value ?? ""), cx + cardW / 2, cy + 34, { align: "center" });
        doc.setFont("helvetica", "normal").setFontSize(8.5).setTextColor(...muted);
        const labelLines = doc.splitTextToSize(String(r.label ?? ""), cardW - 16);
        doc.text(labelLines[0] || "", cx + cardW / 2, cy + 48, { align: "center" });
      });
      cursor += totalH + 20;
      continue;
    }

    const totalWeight = section.columns.reduce((s, c) => s + (c.weight || 1), 0);
    const columnStyles = {};
    section.columns.forEach((c, i) => {
      columnStyles[i] = {
        cellWidth: (usable * (c.weight || 1)) / totalWeight,
        halign: c.align || "left",
      };
    });

    autoTable(doc, {
      head: section.kind === "table" ? [section.columns.map((c) => c.label)] : undefined,
      body: section.rows.map((r) => section.columns.map((c) => String(r[c.key] ?? ""))),
      startY: cursor,
      margin: { left: M, right: M, top: M, bottom: M + 18 },
      columnStyles,
      styles: {
        font: "helvetica",
        fontSize: 8.5,
        cellPadding: 5,
        lineColor: rule,
        lineWidth: 0.5,
        textColor: ink,
        overflow: "linebreak",
        valign: "middle",
      },
      headStyles: {
        fillColor: strong,
        textColor: onStrong,
        fontStyle: "bold",
        lineWidth: 0,
        cellPadding: 6,
      },
      alternateRowStyles: { fillColor: wash },
      /* En el bloque de metricas la primera columna hace de etiqueta: en
         negrita y sin cabecera, para no fingir que hay dos columnas simetricas. */
      ...(section.kind === "kv"
        ? { columnStyles: { ...columnStyles, 0: { ...columnStyles[0], fontStyle: "bold" } } }
        : {}),
      didDrawPage: () => {
        const h = doc.internal.pageSize.getHeight();
        const w = doc.internal.pageSize.getWidth();
        doc.setLineWidth(0.5).setDrawColor(...rule);
        doc.line(M, h - M - 6, w - M, h - M - 6);
        doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(...muted);
        doc.text(model.subtitle, M, h - M + 8);
        doc.text(String(doc.internal.getNumberOfPages()), w - M, h - M + 8, { align: "right" });
      },
    });

    cursor = (doc.lastAutoTable?.finalY ?? cursor) + 20;
  }

  /* `output("arraybuffer")` en vez de `save()`: el PDF se devuelve como bytes y
     quien lo descarga es `exportStats`, igual que en los otros dos formatos. */
  return { data: doc.output("arraybuffer"), filename: `${model.filename}.pdf`, mime: MIME.pdf };
}

/* ═══════════════════════════════════════════════════════════════════════════
 * Punto de entrada unico
 * ═══════════════════════════════════════════════════════════════════════════ */

const GENERATORS = {
  xlsx: generateXlsx,
  docx: generateDocx,
  pdf: generatePdf,
};

const MIME = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pdf: "application/pdf",
};

export const EXPORT_FORMATS = [
  { id: "xlsx", label: "Excel", ext: ".xlsx" },
  { id: "docx", label: "Word", ext: ".docx" },
  { id: "pdf", label: "PDF", ext: ".pdf" },
];

/**
 * Genera y descarga un documento.
 *
 * `format` es `xlsx`, `docx` o `pdf`. La paleta y el logo se resuelven aqui, y
 * no en el componente, para que las tres rutas compartan exactamente el mismo
 * criterio de marca. La descarga vive aqui y en ningun otro sitio.
 */
export async function exportStats({ format, ...modelInput }) {
  const generate = GENERATORS[format];
  /* El mensaje acaba en el toast de error de la pantalla: tambien es texto de
   * la aplicacion y va con la misma `t` que el resto de la exportacion. */
  if (!generate) {
    const { t } = modelInput;
    throw new Error(
      typeof t === "function" ? t("exportUnsupportedFormat", { format }) : `exportUnsupportedFormat: ${format}`
    );
  }

  const palette = buildPalette(modelInput.accent);
  const logo = await loadLogoPng(resolveLogoSource(modelInput).src);
  const model = buildStatsModel(modelInput);

  const { data, filename, mime } = await generate(model, palette, logo);
  downloadBlob(data, filename, mime);
  return filename;
}