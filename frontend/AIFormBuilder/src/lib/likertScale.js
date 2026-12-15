/**
 * Escala Likert de una pregunta `likert_matrix`: presets y columnas.
 *
 * Vive en `lib/` (pura, sin CSS ni JSX) porque la consumen tres sitios que no
 * pueden importar el componente: `fieldTypes.js` al crear el campo,
 * `validate.js` al comprobar la respuesta y el backend tiene su copia de los
 * textos por defecto. El componente (`components/ui/LikertMatrix.jsx`) solo
 * pinta las columnas que recibe.
 *
 * Modelo del campo:
 *  - Las FILAS (afirmaciones) son `field.options`, el mismo sitio que las
 *    opciones de un radio: así el editor de opciones del builder, el aviso de
 *    «sin opciones» y la analítica por opción ya funcionan sin tocarlos.
 *  - Las COLUMNAS (la escala) son `field.likertColumns`:
 *    `[{ value, label, label_i18n: { es, en } }]`, con `value` = 1..n.
 *  - La respuesta es el mapa `{ [rowId]: columnValue }` que emite el componente.
 */

export const LIKERT_PRESETS = {
  agreement: {
    es: ["Muy en desacuerdo", "En desacuerdo", "Neutral", "De acuerdo", "Muy de acuerdo"],
    en: ["Strongly disagree", "Disagree", "Neutral", "Agree", "Strongly agree"],
  },
  satisfaction: {
    es: ["Muy insatisfecho", "Insatisfecho", "Neutral", "Satisfecho", "Muy satisfecho"],
    en: ["Very dissatisfied", "Dissatisfied", "Neutral", "Satisfied", "Very satisfied"],
  },
  frequency: {
    es: ["Nunca", "Rara vez", "A veces", "Casi siempre", "Siempre"],
    en: ["Never", "Rarely", "Sometimes", "Almost always", "Always"],
  },
};

export const LIKERT_PRESET_KEYS = Object.keys(LIKERT_PRESETS);

/** Tope de columnas: por encima de 10 la matriz deja de ser una escala. */
export const MAX_LIKERT_COLUMNS = 10;
export const MIN_LIKERT_COLUMNS = 2;

/** Columnas de un preset, con su traducción lista para el editor del builder. */
export function defaultLikertColumns(preset = "agreement") {
  const textos = LIKERT_PRESETS[preset] || LIKERT_PRESETS.agreement;
  return textos.es.map((label, i) => ({
    value: i + 1,
    label,
    label_i18n: { es: label, en: textos.en[i] || label },
  }));
}

/**
 * Columnas en blanco para el modo «Personalizada»: mismos valores 1..n que la
 * escala actual, sin textos. Entrar en personalizada no debe conservar los
 * textos del preset anterior —sería indistinguible de ese preset—: la persona
 * escribe su propia escala desde cero. El conteo se acota a una escala usable.
 */
export function blankLikertColumns(count = 5) {
  const n = Math.min(
    Math.max(Math.floor(Number(count)) || MIN_LIKERT_COLUMNS, MIN_LIKERT_COLUMNS),
    MAX_LIKERT_COLUMNS,
  );
  return Array.from({ length: n }, (_, i) => ({
    value: i + 1,
    label: "",
    label_i18n: { es: "", en: "" },
  }));
}

const has = (v) => v !== undefined && v !== null && v !== "";

function columnLabel(column, language) {
  const i18n = column?.label_i18n;
  if (i18n && typeof i18n === "object") {
    const texto = i18n[language] ?? i18n.es ?? i18n.en;
    if (typeof texto === "string" && texto.trim()) return texto;
  }
  if (typeof column?.label === "string" && column.label.trim()) return column.label;
  return "";
}

/**
 * Columnas que se pintan para un campo, tolerando datos viejos o mínimos:
 * se descartan valores repetidos o no positivos (la clave de la respuesta es
 * el `value`, repetirlo haría dos columnas indistinguibles) y, si al final no
 * queda una escala usable, manda el preset de acuerdo.
 */
export function likertColumnsOf(field, language = "es") {
  const raw = Array.isArray(field?.likertColumns) ? field.likertColumns : [];
  const seen = new Set();
  const columns = [];
  for (const item of raw) {
    // Una columna escrita como texto suelto ("De acuerdo") vale por su posición.
    const column = typeof item === "string" ? { value: columns.length + 1, label: item } : item;
    if (!column || typeof column !== "object") continue;
    const value = Number(column.value);
    if (!Number.isFinite(value) || value < 1 || seen.has(value)) continue;
    seen.add(value);
    columns.push({ value, label: columnLabel(column, language) || String(value) });
    if (columns.length >= MAX_LIKERT_COLUMNS) break;
  }
  if (columns.length < MIN_LIKERT_COLUMNS) {
    return defaultLikertColumns(field?.likertPreset).map((c) => ({
      value: c.value,
      label: columnLabel(c, language) || String(c.value),
    }));
  }
  return columns;
}

/** Útil para `required`: todas las filas respondidas con un valor presente. */
export function isLikertComplete(rows = [], value = {}) {
  if (!Array.isArray(rows) || rows.length === 0) return false;
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return rows.every((r) => has(value[r?.id]));
}

/**
 * ¿El valor responde algo? Un mapa vacío (o con huecos) no es respuesta: en
 * el envío del formulario viaja `{}` cuando la persona no tocó la matriz, y
 * contarlo como «contestada» falsearía la analítica.
 */
export function isLikertEmpty(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return value === undefined || value === null || value === "";
  }
  return !Object.values(value).some(has);
}

/**
 * Comprueba una respuesta contra el campo. Devuelve la clave de error o null:
 *  - `likertInvalidValue`: una fila vale algo que no es una columna, o la
 *    clave no es una fila del campo.
 *  - `likertIncomplete`: `required` y falta alguna fila.
 * Parcial y opcional pasa: una matriz no obligatoria puede dejarse a medias.
 */
export function validateLikertAnswer(field, value, language = "es") {
  const rows = Array.isArray(field?.options) ? field.options : [];
  if (isLikertEmpty(value)) {
    return field?.required && rows.length ? "likertIncomplete" : null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return "likertInvalidValue";
  }
  const allowedValues = new Set(likertColumnsOf(field, language).map((c) => c.value));
  const rowIds = new Set(rows.map((r) => r?.id));
  for (const [rowId, columnValue] of Object.entries(value)) {
    if (!has(columnValue)) continue;
    if (rowIds.size && !rowIds.has(rowId)) return "likertInvalidValue";
    if (!allowedValues.has(Number(columnValue))) return "likertInvalidValue";
  }
  if (field?.required && !isLikertComplete(rows, value)) return "likertIncomplete";
  return null;
}
