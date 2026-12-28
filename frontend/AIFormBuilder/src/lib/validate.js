import { isStatic } from "./fieldTypes.js";
import { validateClassificationScaleAnswer } from "./classificationScale.js";
import { validateLikertAnswer } from "./likertScale.js";
import { validatePhone, digitsLabel, countryFromPattern } from "./phoneRules.js";
import { localizedStoredLabel } from "./i18n.js";

function pickI18n(value, lng, fallback) {
  if (value == null) return fallback;
  if (typeof value === "string") return value || fallback;
  if (typeof value === "object") return value[lng] ?? value.es ?? value.en ?? fallback;
  return fallback;
}

export function getFieldLabel(field, t, language = "en") {
  return pickI18n(field?.label_i18n, language, localizedStoredLabel(field?.label, field?.type, t));
}

export function getCustomValidationMessage(field, language = "en") {
  const v = field?.validation || {};
  return pickI18n(v.message_i18n, language, v.message);
}

export function formatValidationMessage(key, t = (k) => k, values = {}) {
  return Object.entries(values).reduce(
    (text, [name, replacement]) => text.replace(`{${name}}`, replacement),
    String(t(key)),
  );
}

/** Validate a single answer; returns an error string or null. */
export function validateField(field, value, t = (key) => key, language = "en") {
  const v = field.validation || {};
  const isEmpty =
    value === undefined ||
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0);

  const format = (key, values = {}) => Object.entries(values).reduce((text, [name, replacement]) => text.replace(`{${name}}`, replacement), t(key));

  // Traducir la etiqueta al idioma activo para que el mensaje de error salga en el idioma correcto
  const label = getFieldLabel(field, t, language);
  const customMessage = getCustomValidationMessage(field, language);

  if (field.type === "importancia") {
    if (field.required && isEmpty) return customMessage || format("requiredError", { label });
    if (isEmpty) return null;
    const scaleError = validateClassificationScaleAnswer(field, value, t);
    return scaleError ? (customMessage || scaleError) : null;
  }

  /* Matriz Likert: la respuesta es un mapa por fila, así que el «vacío» del
     chequeo genérico no sirve (un `{}` no es array ni cadena). Manda su
     propio validador: obligatorio = todas las filas; opcional = puede ir a
     medias, pero con valores que sean columnas de verdad. */
  if (field.type === "likert_matrix") {
    const errorKey = validateLikertAnswer(field, value, language);
    if (!errorKey) return null;
    return customMessage || format(errorKey, { label });
  }

  if (field.required && isEmpty) return customMessage || format("requiredError", { label });
  if (isEmpty) return null;

  const str = Array.isArray(value) ? value.join(",") : String(value);

  if (field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str))
    return customMessage || t("validEmailError");
  if (field.type === "url" && !/^https?:\/\/.+/.test(str))
    return customMessage || t("validUrlError");

  /* Teléfono: se valida por país (el que el respondiente escriba con `+código`
     manda; si no, el que fijó el autor). `validatePhone` es la misma tabla que
     usa el backend, así que front y back coinciden.

     Los formularios guardados ANTES de la clave `validation.phone` solo tienen
     `pattern`; para no aflojarlos, si no hay `phone` explícito se deduce el país
     del propio patrón (un patrón de país fijo se comporta como `fixed`). */
  if (field.type === "phone" && v.pattern) {
    const phone = v.phone || {};
    const implied = !phone.mode ? countryFromPattern(v.pattern) : null;
    const result = validatePhone(str, {
      fixedCountry: phone.country || implied?.code || null,
      mode: phone.mode || (implied ? "fixed" : "any"),
    });
    if (!result.ok) {
      if (customMessage) return customMessage;
      return format("phoneInvalidError", { digits: digitsLabel(result.expected) });
    }
  }

  if (v.minLength != null && str.length < v.minLength)
    return customMessage || format("minLengthError", { value: v.minLength });
  if (v.maxLength != null && str.length > v.maxLength)
    return customMessage || format("maxLengthError", { value: v.maxLength });

  if (field.type === "number") {
    const num = Number(value);
    if (Number.isNaN(num)) return customMessage || t("numberError");
    if (v.min != null && num < v.min) return customMessage || format("minValueError", { value: v.min });
    if (v.max != null && num > v.max) return customMessage || format("maxValueError", { value: v.max });
  }

  if (v.pattern && field.type !== "phone") {
    try {
      if (!new RegExp(v.pattern).test(str)) return customMessage || t("invalidFormatError");
    } catch {
      /* ignore malformed regex */
    }
  }
  return null;
}

/** Validate the whole form; returns a map of fieldId → error. */
export function validateForm(questions, answers, t, language = "en") {
  const errors = {};
  for (const q of questions) {
    if (isStatic(q.type)) continue;
    const err = validateField(q, answers[q.id], t, language);
    if (err) errors[q.id] = err;
  }
  return errors;
}
