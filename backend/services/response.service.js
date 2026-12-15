import { ApiError } from "../utils/ApiError.js";
import { getStatsForm } from "./form.service.js";
import * as formRepo from "../repositories/form.repo.js";
import * as responseRepo from "../repositories/response.repo.js";
import { OPTION_FIELD_TYPES, STATIC_FIELD_TYPES, CATALOG_FIELD_TYPES, catalogTypeFor } from "../utils/constants.js";
import { isQuestionVisible, isConsentDeclined } from "../utils/visibility.js";
import { broadcast } from "../utils/realtime.js";
import { emitStatsUpdated, isPublicStatsForm } from "./realtimeStats.js";
import { validatePhone, countryFromPattern } from "../utils/phoneRules.js";
import { withTransaction } from "../config/db.js";

/** Un tiempo negativo o no numérico sesgaría la media a la baja; se sanea a entero >= 0. */
export function sanitizeCompletionTime(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
}

export async function submitResponse(
  slug,
  { answers = [], completionTime = 0, meta = {}, respondent = null },
) {
  const form = await formRepo.findPublishedBySlug(slug);
  if (!form) throw ApiError.notFound("This form is not accepting responses");

  // Regla de visibilidad: lo público es anónimo y libre; lo privado exige
  // identidad del IDP (respondent verificado por el flujo /f/:slug).
  let respondentSub = null;
  let respondentName = null;
  let respondentEmail = null;
  let respondentUsername = null;
  if ((form.visibility || "public") === "private") {
    if (!respondent?.sub) {
      throw ApiError.unauthorized("Este formulario requiere autenticación con el IDP");
    }
    respondentSub = respondent.sub;
    respondentName = respondent.name || respondent.email || respondent.sub;
    respondentEmail = respondent.email || null;
    respondentUsername = respondent.username || null;
  } else if (respondent?.sub) {
    // Un público respondido tras pasar por el IDP conserva la trazabilidad.
    respondentSub = respondent.sub;
    respondentName = respondent.name || respondent.email || respondent.sub;
    respondentEmail = respondent.email || null;
    respondentUsername = respondent.username || null;
  }

  /* Texto «Otros»: llega junto al valor (`otherText`) o, en envíos de clientes
     antiguos, como una respuesta aparte con la clave `<id>_other`. También se
     admite la forma `{ value: "other", otherText }` que emiten algunos
     componentes de elección. Se adjunta a la respuesta para que la analítica lo
     enseñe como respuesta efectiva; el valor principal no se toca. */
  const answerById = new Map();
  const otherTextById = new Map();
  for (const a of answers) {
    if (!a || typeof a.questionId !== "string") continue;
    let value = a.value;
    if (
      value !== null &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      value.value === "other" &&
      typeof value.otherText === "string" &&
      value.otherText.trim() !== ""
    ) {
      otherTextById.set(a.questionId, value.otherText.trim());
      value = "other";
    } else if (typeof a.otherText === "string" && a.otherText.trim() !== "") {
      otherTextById.set(a.questionId, a.otherText.trim());
    } else if (a.questionId.endsWith("_other")) {
      const baseId = a.questionId.slice(0, -"_other".length);
      if (typeof a.value === "string" && a.value.trim() !== "") {
        otherTextById.set(baseId, a.value.trim());
      }
    }
    answerById.set(a.questionId, value);
  }

  const normalized = [];
  /* Snapshot de visibles al enviar: qué preguntas VIO esta persona. La
     analítica lo usa como denominador por pregunta (visible = contestada o
     saltada; no vista = ni una cosa ni la otra). Sin snapshot, las respuestas
     históricas cuentan contra las preguntas actuales del formulario. */
  const visibleQuestionIds = [];

  /* Puerta de consentimiento: si la persona dijo que No, se guarda SOLO esa
     respuesta y no se exige nada más (ni siquiera lo obligatorio, que no llegó
     a ver). Queda marcada como declinada para poder medir la participación. */
  const gate = form.questions.find((q) => q?.isConsentGate && !STATIC_FIELD_TYPES.includes(q.type));
  const declined = gate ? isConsentDeclined(gate, answerById.get(gate.id)) : false;

  for (const q of form.questions) {
    if (STATIC_FIELD_TYPES.includes(q.type)) continue;

    /* En declinada solo viaja la puerta: lo demás, aunque venga, es de una
       pantalla que la persona no vio. */
    if (declined && q.id !== gate.id) continue;

    /* Lo oculto por condición no existe para quien responde: no es
       obligatorio, no se valida y no se guarda aunque venga en el envío. Es el
       espejo del navegador, que ya lo borra al ocultar; esto cubre el envío
       directo a la API. */
    if (!declined && !isQuestionVisible(q, answerById)) continue;

    visibleQuestionIds.push(q.id);
    const value = answerById.get(q.id);
    const isEmpty =
      value === undefined ||
      value === null ||
      value === "" ||
      (Array.isArray(value) && value.length === 0) ||
      (q.type === "likert_matrix" && likertIsEmpty(value));

    if (q.required && isEmpty) {
      throw ApiError.badRequest(`"${q.label}" is required`);
    }
    if (isEmpty) continue;

    validateAnswer(q, value);
    const otherText = otherTextById.get(q.id);
    normalized.push({
      questionId: q.id,
      label: q.label,
      type: q.type,
      value,
      ...(otherText ? { otherText } : {}),
    });
  }

  const safeCompletionTime = sanitizeCompletionTime(completionTime);
  const mergedMeta = {
    ...(meta || {}),
    visibleQuestionIds,
    ...(declined ? { declined: true } : {}),
  };
  const { response } = await withTransaction((client) =>
    responseRepo.createResponseWithCounter(client, {
      form: form._id,
      answers: normalized,
      completionTime: safeCompletionTime,
      meta: mergedMeta,
      respondentSub,
      respondentName,
      respondentEmail,
      respondentUsername,
    }),
  );
  // Tiempo real: notifica a todos los suscritos a este formulario con exactitud
  try {
    broadcast(String(form._id), "response_created", {
      response: {
        _id: response._id,
        form: response.form,
        answers: response.answers,
        completionTime: response.completionTime,
        meta: response.meta,
        submittedAt: response.submittedAt,
      },
      formId: String(form._id),
      timestamp: new Date().toISOString(),
    });
    // Notificar actualización de stats (general, formulario, entidad)
    const formForStats = await formRepo.findFormById(form._id);
    emitStatsUpdated({
      formId: String(form._id),
      entityId: formForStats?.entityId ? String(formForStats.entityId) : undefined,
      timestamp: new Date().toISOString(),
      isPublic: isPublicStatsForm(form),
    });
  } catch {}
  return response;
}

/* Una matriz vacía viaja como `{}` (o con huecos): no es respuesta, igual
   que un texto "" — y sin esto contaría como contestada en la analítica. */
function likertIsEmpty(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return value === undefined || value === null || value === "";
  }
  return !Object.values(value).some((v) => v !== undefined && v !== null && v !== "");
}

function likertComplete(q, value) {
  const rows = q.options || [];
  return (
    rows.length > 0 &&
    rows.every((o) => {
      const v = value?.[o?.id];
      return v !== undefined && v !== null && v !== "";
    })
  );
}

function validateAnswer(q, value) {
  const v = q.validation || {};

  /* Matriz Likert: el valor es un mapa `{ [rowId]: columnValue }`, no una
     etiqueta. Esta rama va ANTES del bloque genérico de opciones: con el tipo
     en `OPTION_FIELD_TYPES`, ese bloque cosería el mapa a "[object Object]"
     y rechazaría toda respuesta. Obligatorio = una respuesta por fila;
     cada valor debe ser una columna de la escala del campo. */
  if (q.type === "likert_matrix") {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw ApiError.badRequest(`"${q.label}" must answer every row`);
    }
    const allowedValues = new Set(
      Array.isArray(q.likertColumns) && q.likertColumns.length
        ? q.likertColumns.map((c) => Number(c.value))
        : Array.from({ length: 5 }, (_, i) => i + 1),
    );
    const rowIds = new Set((q.options || []).map((o) => o?.id).filter(Boolean));
    for (const [rowId, columnValue] of Object.entries(value)) {
      if (columnValue === undefined || columnValue === null || columnValue === "") continue;
      if (rowIds.size && !rowIds.has(rowId)) {
        throw ApiError.badRequest(`"${rowId}" is not a valid row for "${q.label}"`);
      }
      if (!allowedValues.has(Number(columnValue))) {
        throw ApiError.badRequest(`"${columnValue}" is not a valid choice for "${q.label}"`);
      }
    }
    if (q.required && rowIds.size && !likertComplete(q, value)) {
      throw ApiError.badRequest(`"${q.label}" requires an answer for every row`);
    }
    return;
  }
  const asString = Array.isArray(value) ? value.join(",") : String(value);

  if (q.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(asString)) {
    throw ApiError.badRequest(
      v.message || `"${q.label}" must be a valid email`,
    );
  }
  if (q.type === "url" && !/^https?:\/\/.+/.test(asString)) {
    throw ApiError.badRequest(v.message || `"${q.label}" must be a valid URL`);
  }
  /* Teléfono: la validación por país del autor/respondiente manda; el `pattern`
     guardado sirve además para deducir el país en formularios guardados antes de
     la clave `validation.phone` (así un form viejo no se afloja). */
  if (q.type === "phone" && v.pattern) {
    const phone = v.phone || {};
    const implied = !phone.mode ? countryFromPattern(v.pattern) : null;
    const result = validatePhone(asString, {
      fixedCountry: phone.country || implied?.code || null,
      mode: phone.mode || (implied ? "fixed" : "any"),
    });
    if (!result.ok) {
      throw ApiError.badRequest(v.message || `"${q.label}" is not a valid phone number`);
    }
  }
  if (v.minLength != null && asString.length < v.minLength) {
    throw ApiError.badRequest(v.message || `"${q.label}" is too short`);
  }
  if (v.maxLength != null && asString.length > v.maxLength) {
    throw ApiError.badRequest(v.message || `"${q.label}" is too long`);
  }
  if (q.type === "number") {
    const num = Number(value);
    if (Number.isNaN(num))
      throw ApiError.badRequest(`"${q.label}" must be a number`);
    if (v.min != null && num < v.min)
      throw ApiError.badRequest(v.message || `"${q.label}" is too small`);
    if (v.max != null && num > v.max)
      throw ApiError.badRequest(v.message || `"${q.label}" is too large`);
  }
  if (v.pattern && q.type !== "phone") {
    try {
      if (!new RegExp(v.pattern).test(asString)) {
        throw ApiError.badRequest(v.message || `"${q.label}" is invalid`);
      }
    } catch (err) {
      if (err instanceof ApiError) throw err;
    }
  }
  /* Un ranking es un array de etiquetas ordenadas de mejor a peor: la posición
     en el array ES el puesto. El bloque genérico de abajo ya valida que cada
     etiqueta sea una opción real, pero se traga los repetidos — y un ranking con
     "A, A, B" no dice nada. Se comprueba aquí, antes de llegar allí. */
  if (q.type === "rank" && Array.isArray(value)) {
    const yaPuestas = new Set();
    for (const etiqueta of value) {
      if (yaPuestas.has(etiqueta)) {
        throw ApiError.badRequest(
          `"${q.label}" has "${etiqueta}" in two different positions`,
        );
      }
      yaPuestas.add(etiqueta);
    }
  }
  if (OPTION_FIELD_TYPES.includes(q.type) && q.options.length && !isCatalogQuestion(q) && q.type !== "importancia") {
    const allowed = new Set(q.options.map((o) => o.label));
    const selected = Array.isArray(value) ? value : [value];
    for (const sel of selected) {
      if (!allowed.has(sel)) {
        throw ApiError.badRequest(
          `"${sel}" is not a valid choice for "${q.label}"`,
        );
      }
    }
  }
}

export async function listResponses(formId, actorOrId, { search = "" } = {}) {
  await getStatsForm(formId, actorOrId);
  const responses = await responseRepo.listResponsesByForm(formId);

  if (!search.trim()) return responses;

  const needle = search.trim().toLowerCase();
  return responses.filter((r) =>
    r.answers.some((a) => {
      const val = Array.isArray(a.value)
        ? a.value.join(" ")
        : String(a.value ?? "");
      return val.toLowerCase().includes(needle);
    }),
  );
}

export async function deleteResponse(responseId, actorOrId) {
  const response = await responseRepo.findResponseById(responseId);
  if (!response) throw ApiError.notFound("Response not found");

  await getStatsForm(response.form, actorOrId);
  const formForStats = await formRepo.findFormById(response.form);
  const { rowCount } = await withTransaction((client) =>
    responseRepo.deleteResponseWithCounter(client, responseId),
  );
  if (!rowCount) return;
  try {
    broadcast(String(response.form), "response_deleted", { responseId, formId: String(response.form) });
    emitStatsUpdated({
      formId: String(response.form),
      entityId: formForStats?.entityId ? String(formForStats.entityId) : undefined,
      timestamp: new Date().toISOString(),
      isPublic: isPublicStatsForm(formForStats),
    });
  } catch {}
}

export async function exportResponses(formId, actorOrId) {
  const form = await getStatsForm(formId, actorOrId);
  const responses = await responseRepo.listResponsesByForm(formId);
  return { form, responses };
}

/* Un campo de catálogo lleva su lista puesta por la aplicación, no por el autor:
   validar la respuesta contra `options` rechazaría cualquier valor real. El
   criterio (tipo o etiqueta) vive en `catalogTypeFor`/`CATALOG_FIELD_TYPES` para
   que analítica, validación y generador no tengan cada uno el suyo. */
function isCatalogQuestion(q) {
  if (CATALOG_FIELD_TYPES.includes(q.type)) return true;
  if (!["dropdown", "radio"].includes(q.type)) return false;
  return Boolean(catalogTypeFor(q.label));
}