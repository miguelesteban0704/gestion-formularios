/* Presentación de una respuesta guardada (bandeja de entrada y detalle).
 *
 * El texto que escribió la persona al elegir una opción «Otros» viaja como
 * `otherText` junto a la respuesta (propiedad hermana) o, en la clasificación
 * por escala (`importancia`), anidado dentro de cada fila del mapa de
 * puntuaciones: `{ [opciónId]: score | { value, otherText } }`.
 *
 * Las etiquetas de la opción «Otros» no son siempre «Otros»: según cómo la
 * escriba el autor o cómo la genere la IA puede ser «Otra», «Otras», «Otro»
 * u «Other». Todas se sustituyen por el texto real; el valor almacenado no
 * se modifica.
 */

import { yesNoDisplay } from "./i18n.js";

const OTHER_LABELS = new Set(["otro", "otra", "otros", "otras", "other", "others"]);

function isOtherLabel(value) {
  return typeof value === "string" && OTHER_LABELS.has(value.trim().toLowerCase());
}

/* Texto localizado de un mapa `{ es, en }` (o de una etiqueta guardada con esa
   forma): manda el idioma pedido y solo valen textos no vacíos; un hueco en
   el idioma no debe tapar el respaldo en el otro. */
function i18nText(map, language) {
  if (!map || typeof map !== "object") return "";
  for (const lang of [language, "es", "en"]) {
    const texto = map[lang];
    if (typeof texto === "string" && texto.trim()) return texto;
  }
  return "";
}

function plainText(value) {
  return typeof value === "string" && value.trim() ? value : "";
}

/* Nombre visible de una fila (afirmación Likert u opción de la clasificación
   por escala): su texto en el idioma activo. El mapa guardado usa la clave
   `id` (`opt_…`): sin definición de la pregunta no hay texto recuperable y se
   devuelve el id como último recurso, pero con la pregunta a mano —el detalle
   de respuestas y la bandeja enriquecida— jamás debe verse el id. */
function rowText(question, id, language) {
  const option =
    (question?.options || []).find((o) => o?.id === id) ||
    (question?.conditionalOption?.id === id ? question.conditionalOption : null);
  if (!option) return id;
  return (
    i18nText(option.label_i18n, language) ||
    plainText(option.label) ||
    i18nText(option.label, language) ||
    plainText(option.value) ||
    id
  );
}

/* Texto de la columna de la escala Likert para un valor dado, en el idioma. */
function columnText(question, value, language) {
  const column = (question?.likertColumns || []).find(
    (c) => Number(c?.value) === Number(value),
  );
  if (!column) return String(value);
  return (
    i18nText(column.label_i18n, language) ||
    plainText(column.label) ||
    i18nText(column.label, language) ||
    String(value)
  );
}

/* Claves de un mapa de respuesta en el orden del formulario (las filas tal
   como las escribió el autor) y después las huérfanas en su orden guardado:
   el mapa llega en el orden del clic, y leerlo así mezclaba las afirmaciones. */
function orderedKeys(question, value) {
  const present = Object.keys(value).filter(
    (id) => value[id] !== undefined && value[id] !== null && value[id] !== "",
  );
  const ordered = (question?.options || [])
    .map((o) => o?.id)
    .filter((id) => id && present.includes(id));
  if (question?.conditionalOption?.id && present.includes(question.conditionalOption.id)) {
    ordered.push(question.conditionalOption.id);
  }
  return [...ordered, ...present.filter((id) => !ordered.includes(id))];
}

export function answerDisplay(answer, t, question = null, language = null) {
  if (!answer) return "";
  const value = answer.value;
  const otherText =
    typeof answer.otherText === "string" && answer.otherText.trim() !== ""
      ? answer.otherText.trim()
      : "";

  // Clasificación por escala: el text de «Otros» va anidado en una fila.
  if (answer.type === "importancia" && value !== null && typeof value === "object" && !Array.isArray(value)) {
    for (const key of Object.keys(value)) {
      const row = value[key];
      if (row !== null && typeof row === "object" && typeof row.otherText === "string" && row.otherText.trim()) {
        return row.otherText.trim();
      }
    }
    const parts = [];
    for (const key of orderedKeys(question, value)) {
      const row = value[key];
      const score = row !== null && typeof row === "object" ? row.value ?? row.priority : row;
      if (Number.isInteger(score)) parts.push(`${rowText(question, key, language)}: ${score}`);
    }
    return parts.join(", ");
  }

  /* Matriz Likert: un valor por fila. Con la pregunta a mano se lee
     «afirmación: texto de la columna» en el orden del formulario; sin ella
     (extractos sin definición), id y valor como único recurso posible. */
  if (answer.type === "likert_matrix" && value !== null && typeof value === "object" && !Array.isArray(value)) {
    const parts = orderedKeys(question, value).map(
      (id) => `${rowText(question, id, language)}: ${columnText(question, value[id], language)}`,
    );
    return parts.join(question ? "\n" : ", ");
  }

  if (otherText) {
    if (Array.isArray(value)) {
      let replaced = false;
      const parts = value.map((v) => {
        if (isOtherLabel(v)) {
          replaced = true;
          return otherText;
        }
        return String(v);
      });
      // Si la etiqueta guardada no era ninguna de las variantes conocidas de
      // «Otros», se añade el texto al final para no ocultar la respuesta real.
      if (!replaced) parts.push(otherText);
      return parts.join(", ");
    }
    return otherText;
  }

  if (value === undefined || value === null || value === "") return "";
  if (Array.isArray(value)) return value.join(", ");
  /* Sí/No localizado con las claves `yes`/`no` de LanguageContext: en una
     pregunta `yes_no` se traducen `yes`/`no`, `Yes`/`No` y `Sí`/`No`; en el
     resto de tipos solo se localiza el booleano, para no tocar un texto libre
     que por casualidad diga «yes» o «no». */
  if (answer.type === "yes_no" || question?.type === "yes_no" || typeof value === "boolean") {
    return yesNoDisplay(value, t);
  }
  return String(value);
}
