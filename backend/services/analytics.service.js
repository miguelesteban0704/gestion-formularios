import { listAnswerRowsByForm, listRespondentsByForm, timelineByForms, devicesByForms } from "../repositories/response.repo.js";
import { getStatsForm } from "./form.service.js";
import { OPTION_FIELD_TYPES, STATIC_FIELD_TYPES, RATING_TYPES, CATALOG_FIELD_TYPES, catalogTypeFor } from "../utils/constants.js";

export async function getFormAnalytics(formId, actorOrId) {
  const form = await getStatsForm(formId, actorOrId);
  return computeForForm(form);
}

/**
 * Analítica de un formulario PÚBLICO para invitados (sin sesión).
 * La puerta de visibilidad vive aquí: lo privado nunca sale por este camino.
 */
export async function getPublicFormAnalytics(form) {
  if (!form || form.isArchived || (form.visibility || "public") === "private") {
    const { ApiError } = await import("../utils/ApiError.js");
    throw ApiError.notFound("This form is not available");
  }
  return computeForForm(form);
}

async function computeForForm(form) {
  /* La serie diaria sale de la MISMA consulta SQL que alimenta el heatmap y
     los formularios destacados: `to_char(submitted_at, 'YYYY-MM-DD')` en la
     zona de la base. Antes se derivaba de `submittedAt` en JS con
     `toISOString()`, que usa UTC y adelantaba un día los envíos de la tarde;
     así «Días con más actividad» y el «Mejor día» del tooltip podían discrepar.
     Las filas para el desglose son MÍNIMAS (respuestas + tiempo + identidad):
     nada de `meta` ni del resto de columnas, y los encuestados IDP viajan en
     el MISMO payload para que la página no descargue la lista completa de
     respuestas solo para montar sus tarjetas. */
  const [responses, timeline, devices, respondents] = await Promise.all([
    listAnswerRowsByForm(form._id),
    timelineByForms([form._id]),
    devicesByForms([form._id]),
    listRespondentsByForm(form._id),
  ]);

  const totalResponses = responses.length;
  const views = form.views || 0;
  const conversionRate = views
    ? Math.max(0, Math.min(100, Math.round((totalResponses / views) * 100)))
    : 0;

  const answerableCount = form.questions.filter(
    (q) => !STATIC_FIELD_TYPES.includes(q.type),
  ).length;

  const completionRate = computeCompletionRate(responses, answerableCount);

  const avgCompletionTime = totalResponses
    ? Math.round(
        responses.reduce((sum, r) => sum + (r.completionTime || 0), 0) /
          totalResponses,
      )
    : 0;

  return {
    stats: {
      totalResponses,
      views,
      conversionRate,
      completionRate,
      avgCompletionTime,
    },
    timeline,
    devices,
    respondents,
    questions: buildQuestionAnalytics(form, responses),
  };
}

/**
 * Finalización media: respuestas contestadas / preguntas VISTAS por envío.
 * Con snapshot (`meta.visibleQuestionIds`) el denominador es lo que la
 * persona vio (las ocultas por condición no cuentan ni a favor ni en contra);
 * sin snapshot (histórico) se usa el nº de preguntas contestables actuales.
 * Dedupe por pregunta dentro de cada envío: dos entradas para la misma
 * pregunta cuentan una sola vez.
 */
export function computeCompletionRate(responses, answerableCount) {
  if (!responses.length || !answerableCount) return 0;
  let total = 0;
  let counted = 0;
  for (const r of responses) {
    const seen = new Set();
    for (const a of r.answers || []) {
      if (a?.questionId) seen.add(a.questionId);
    }
    const snapshot = Array.isArray(r.meta?.visibleQuestionIds) && r.meta.visibleQuestionIds.length
      ? r.meta.visibleQuestionIds
      : null;
    const denom = snapshot ? snapshot.length : answerableCount;
    if (!denom) continue;
    const answered = snapshot
      ? snapshot.filter((id) => seen.has(id)).length
      : Math.min(seen.size, denom);
    total += answered / denom;
    counted += 1;
  }
  if (!counted) return 0;
  return Math.round((total / counted) * 100);
}

/* ── Texto «Otros» ────────────────────────────────────────────────────────
   Una respuesta puede guardar el texto libre de la persona de dos formas:
   · `otherText` junto a `value` (el campo condicional `_other` del frontal);
   · anidado en el valor de la opción marcada `isOther` (clasificación por
     escala: `{ [opcionId]: { value, otherText } }`).
   El desglose debe enseñar ese texto como respuesta efectiva, agrupando los
   textos idénticos y manteniendo separados los distintos. Si no hay texto
   recuperable, se conserva la etiqueta genérica («Otros»). */

const ETIQUETAS_OTROS = new Set([
  "other",
  "others",
  "otro",
  "otra",
  "otros",
  "otras",
]);

function normalizarEtiqueta(valor) {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function esOpcionOtros(opcion) {
  if (!opcion || typeof opcion !== "object") return false;
  if (opcion.isOther === true) return true;
  const crudo =
    opcion.value !== undefined && opcion.value !== null && opcion.value !== ""
      ? opcion.value
      : opcion.label;
  return ETIQUETAS_OTROS.has(normalizarEtiqueta(crudo));
}

/* Mismo criterio que `optionAnswerValue` del frontal: `value` si existe,
   si no `label`, si no `id`. */
function valorDeOpcion(opcion, indice = 0) {
  if (opcion?.value !== undefined && opcion?.value !== null && opcion?.value !== "") {
    return String(opcion.value);
  }
  if (opcion?.label !== undefined && opcion?.label !== null && opcion?.label !== "") {
    return String(opcion.label);
  }
  return String(opcion?.id ?? indice);
}

function textoOtrosDe(respuesta) {
  return typeof respuesta?.otherText === "string" && respuesta.otherText.trim() !== ""
    ? respuesta.otherText.trim()
    : null;
}

/* Valores que disparan el texto «Otros»: la opción marcada `isOther` y la
   condición de mismo campo configurada por el autor. `__other__` es el
   marcador interno de la clasificación por escala (se resuelve anidado). */
function valoresDisparadores(q) {
  const valores = new Set();
  const cond = q?.visibleIf?.sameFieldCondition;
  if (cond && cond !== "__other__") valores.add(String(cond));
  for (const opcion of q?.options || []) {
    if (esOpcionOtros(opcion)) valores.add(valorDeOpcion(opcion));
  }
  return valores;
}

function valoresEfectivos(q, respuesta) {
  const crudo = respuesta?.value;
  if (crudo === undefined || crudo === null || crudo === "") return [];
  const seleccion = Array.isArray(crudo) ? crudo : [crudo];
  const texto = textoOtrosDe(respuesta);
  const disparadores = valoresDisparadores(q);

  return seleccion.map((sel) => {
    if (sel !== null && typeof sel === "object") {
      const anidado = textoOtrosDe(sel);
      if (anidado) return anidado;
      if (sel.value === "other" && texto) return texto;
      return sel;
    }
    if (texto && disparadores.has(String(sel))) return texto;
    return sel;
  });
}

/* Exportada para las sondas de `qa/`: es pura (recibe formulario y respuestas),
   así que se puede comprobar el desglose sin tocar la base de datos. */
export function buildQuestionAnalytics(form, responses, language = "es") {
  /* El denominador de TODA la analítica es el número de respuestas enviadas:
     la misma cifra que muestra el KPI de la encuesta. Cada pregunta declara
     además cuántas de esas respuestas la contestaron (`total`) y cuántas la
     dejaron en blanco (`skipped`), para que el desglose sea transparente y
     todas las tarjetas partan del mismo total. */
  const totalResponses = responses.length;
  const formI18n = form.questions_i18n ?? null;
  /* Una sola pasada sobre todas las respuestas para indexarlas por pregunta.
     Antes, cada pregunta recorría TODAS las respuestas buscando su respuesta
     con `.find()` (y varias ramas volvían a recorrerlas), así que el coste
     crecía como preguntas × respuestas × respuestas-por-envío. Ahora cada
     rama consume directamente la lista ya indexada de su pregunta. */
  const answersByQuestion = new Map();
  /* Dedupe por (envío, pregunta): dos entradas para la misma pregunta en un
     mismo envío cuentan UNA sola vez (la primera). Y cada pregunta sabe a
     qué envíos era invisible según el snapshot (ni contestada ni saltada). */
  const visibleCountByQuestion = new Map();
  let noSnapshotCount = 0;
  for (const r of responses) {
    const snapshot = Array.isArray(r.meta?.visibleQuestionIds) && r.meta.visibleQuestionIds.length
      ? new Set(r.meta.visibleQuestionIds)
      : null;
    if (!snapshot) noSnapshotCount += 1;
    const seen = new Set();
    for (const a of r.answers || []) {
      if (!a || a.questionId === undefined || a.questionId === null) continue;
      if (seen.has(a.questionId)) continue;
      seen.add(a.questionId);
      const bucket = answersByQuestion.get(a.questionId);
      if (bucket) bucket.push(a);
      else answersByQuestion.set(a.questionId, [a]);
    }
    for (const qid of snapshot || []) {
      visibleCountByQuestion.set(qid, (visibleCountByQuestion.get(qid) || 0) + 1);
    }
  }
  return form.questions
    .filter((q) => !STATIC_FIELD_TYPES.includes(q.type))
    .map((q) => {
      // Resolver label traducida si existe questions_i18n
      let label = q.label;
      if (formI18n && formI18n[q.id]?.label?.[language]) {
        label = formI18n[q.id].label[language];
      } else if (formI18n && formI18n[q.id]?.label?.es) {
        label = formI18n[q.id].label.es;
      }
      const contestadas = answersByQuestion.get(q.id) || [];
      const values = contestadas
        .map((a) => a.value)
        .filter((v) => v !== undefined && v !== null && v !== "");

      /* Texto visible de una opción/fila en el idioma pedido, del dato más
         específico al más general: traducción del formulario (`questions_i18n`
         por id) → `label_i18n` de la propia opción → `label` como texto → el
         respaldo heredado con forma de objeto (`{ es: … }`, que nunca debe
         llegar a la pantalla como objeto) → `value` → id. Solo cuentan textos
         no vacíos: un hueco en el idioma no tapa el respaldo en el otro. */
      const textoLocalizado = (mapa) => {
        if (!mapa || typeof mapa !== "object") return "";
        for (const lang of [language, "es", "en"]) {
          const texto = mapa[lang];
          if (typeof texto === "string" && texto.trim()) return texto;
        }
        return "";
      };
      const textoOpcion = (opcion) => {
        if (!opcion || typeof opcion !== "object") return "";
        const porId = textoLocalizado(formI18n?.[q.id]?.options?.[opcion.id]?.label);
        if (porId) return porId;
        const propio = textoLocalizado(opcion.label_i18n);
        if (propio) return propio;
        if (typeof opcion.label === "string" && opcion.label.trim()) return opcion.label;
        const comoObjeto = textoLocalizado(opcion.label);
        if (comoObjeto) return comoObjeto;
        if (typeof opcion.value === "string" && opcion.value.trim()) return opcion.value;
        return "";
      };

      const answered = values.length;
      /* Saltadas = envíos que VIERON la pregunta y no la contestaron. Sin
         snapshot en ningún envío, visibleCount queda en 0 y se cae al total
         de la encuesta (comportamiento histórico para respuestas viejas). */
      const sawIt = visibleCountByQuestion.get(q.id) || 0;
      const eligible = sawIt + noSnapshotCount;
      const base = {
        id: q.id,
        label: q.label,
        type: q.type,
        total: answered,
        responses: totalResponses,
        skipped: Math.max(0, eligible - answered),
        visible: eligible,
      };

      if (isCatalogQuestion(q)) {
        const tally = new Map();
        for (const contesta of contestadas) {
          for (const sel of valoresEfectivos(q, contesta)) {
            tally.set(String(sel), (tally.get(String(sel)) || 0) + 1);
          }
        }
        // Resolver etiquetas traducidas para catálogo
        return {
          ...base,
          breakdown: [...tally.entries()].map(([label, count]) => {
            let finalLabel = label;
            if (formI18n && formI18n[q.id]?.options?.[label]?.label?.[language]) {
              finalLabel = formI18n[q.id].options[label].label[language];
            } else if (formI18n && formI18n[q.id]?.options?.[label]?.label?.es) {
              finalLabel = formI18n[q.id].options[label].label.es;
            }
            return { label: finalLabel, count };
          }),
        };
      }

      /* Un ranking se cuenta al revés que una elección. En `checkbox` da igual
         cuántas veces marques "A"; en un orden, que lo coloquen 4 de cada 5
         veces es un dato distinto de que lo pusieran 1º una vez y 5º cuatro. La
         cifra que resume un ranking es la posición media: 1.0 es siempre lo
         primero, 5.0 siempre lo último. Se cuenta además cuántas respuestas lo
         mencionaron, porque en un orden parcial no todos colocan lo mismo. */
      if (q.type === "rank") {
        const puestos = new Map(); // etiqueta -> { suma, veces }
        for (const v of values) {
          if (!Array.isArray(v)) continue;
          v.forEach((etiqueta, i) => {
            const previo = puestos.get(etiqueta) || { suma: 0, veces: 0 };
            previo.suma += i + 1;
            previo.veces += 1;
            puestos.set(etiqueta, previo);
          });
        }
        return {
          ...base,
          breakdown: [...puestos.entries()]
            .map(([label, { suma, veces }]) => ({
              label,
              count: veces,
              averageRank: Number((suma / veces).toFixed(2)),
            }))
            .sort((a, b) => a.averageRank - b.averageRank),
        };
      }

      /* Clasificación por escala: el valor es un mapa `{ opcionId: puntos }`
         donde la opción «Otros» guarda además el texto libre. El desglose se
         hace por opción, sustituyendo el texto «Otros» por lo que escribió la
         persona (y agrupando textos idénticos). */
      if (q.type === "importancia") {
        const opciones = [...(q.options || [])];
        if (
          q.conditionalOption?.id &&
          !opciones.some((o) => o.id === q.conditionalOption.id)
        ) {
          opciones.push({
            id: q.conditionalOption.id,
            label: q.conditionalOption.label || "",
          });
        }
        const porEtiqueta = new Map(); // etiqueta -> { count, suma, puntuadas }
        for (const contesta of contestadas) {
          const valor = contesta.value;
          if (valor === null || typeof valor !== "object" || Array.isArray(valor)) continue;

          for (const [id, entrada] of Object.entries(valor)) {
            if (entrada === undefined || entrada === null || entrada === "") continue;
            const opcion = opciones.find((o) => o.id === id);
            let etiqueta = textoOpcion(opcion) || id;
            const textoAnidado =
              entrada !== null && typeof entrada === "object" && typeof entrada.otherText === "string"
                ? entrada.otherText.trim()
                : "";
            if (opcion && esOpcionOtros(opcion) && textoAnidado !== "") {
              etiqueta = textoAnidado;
            }

            const previo = porEtiqueta.get(etiqueta) || { count: 0, suma: 0, puntuadas: 0 };
            previo.count += 1;
            const puntos =
              entrada !== null && typeof entrada === "object"
                ? Number(entrada.value ?? entrada.priority)
                : Number(entrada);
            if (Number.isFinite(puntos)) {
              previo.suma += puntos;
              previo.puntuadas += 1;
            }
            porEtiqueta.set(etiqueta, previo);
          }
        }
        return {
          ...base,
          // La escala (mín/máx y extremos) viaja al frontend para que el
          // desglose pueda mostrar el número de la escala que eligió cada
          // persona junto a cada opción, con su contexto (p. ej. «2.8 / 8»).
          scale: q.scale
            ? {
                min: Number(q.scale.min) || 1,
                max: Number(q.scale.max) || 5,
                minLabel: q.scale.minLabel || "",
                maxLabel: q.scale.maxLabel || "",
              }
            : null,
          breakdown: [...porEtiqueta.entries()].map(
            ([label, { count, suma, puntuadas }]) => ({
              label,
              count,
              ...(puntuadas ? { averageScore: Number((suma / puntuadas).toFixed(2)) } : {}),
            }),
          ),
        };
      }

      /* Matriz Likert: el valor es un mapa `{ [rowId]: columnValue }`. El
         desglose va por fila (afirmación): cuántas personas la valoraron, su
         media sobre la escala y el reparto por columna. Las columnas viajan
         ya en el idioma pedido para que pantalla y documento coincidan. */
      if (q.type === "likert_matrix") {
        /* Texto de columna en el idioma: `label_i18n` no vacío → `label` de
           texto (o su forma objeto heredada) → el número. Una columna en
           blanco («Personalizada» sin escribir) se lee por su valor, como en
           el formulario público, nunca como etiqueta vacía. */
        const textoColumna = (c) => {
          const localizado = textoLocalizado(c?.label_i18n);
          if (localizado) return localizado;
          if (typeof c?.label === "string" && c.label.trim()) return c.label;
          const comoObjeto = textoLocalizado(c?.label);
          if (comoObjeto) return comoObjeto;
          return String(c?.value);
        };
        let columns = (Array.isArray(q.likertColumns) ? q.likertColumns : [])
          .map((c) => ({ value: Number(c?.value), label: textoColumna(c) }))
          .filter((c) => Number.isFinite(c.value));
        if (!columns.length) {
          const vistos = new Set();
          for (const contesta of contestadas) {
            const valor = contesta.value;
            if (!valor || typeof valor !== "object" || Array.isArray(valor)) continue;
            for (const v of Object.values(valor)) {
              const n = Number(v);
              if (Number.isFinite(n)) vistos.add(n);
            }
          }
          columns = [...vistos].sort((a, b) => a - b).map((value) => ({ value, label: String(value) }));
        }
        const valoresColumna = new Set(columns.map((c) => c.value));

        let sumaTotal = 0;
        let puntuadasTotal = 0;
        const breakdown = (q.options || []).map((opcion) => {
          /* La afirmación se nombra por su texto localizado (ver `textoOpcion`):
             el id interno solo queda si la fila no trae ningún texto, y una
             etiqueta guardada como objeto `{ es: … }` se resuelve a su texto
             en vez de viajar como objeto a la pantalla. */
          const label = textoOpcion(opcion) || opcion?.id || "";
          const tally = new Map(columns.map((c) => [c.value, 0]));
          let count = 0;
          let suma = 0;
          for (const contesta of contestadas) {
            const valor = contesta.value;
            if (!valor || typeof valor !== "object" || Array.isArray(valor)) continue;
            const entrada = valor[opcion?.id];
            if (entrada === undefined || entrada === null || entrada === "") continue;
            const n = Number(entrada);
            if (!Number.isFinite(n) || (columns.length && !valoresColumna.has(n))) continue;
            tally.set(n, (tally.get(n) || 0) + 1);
            count += 1;
            suma += n;
          }
          sumaTotal += suma;
          puntuadasTotal += count;
          return {
            label,
            count,
            ...(count ? { averageScore: Number((suma / count).toFixed(2)) } : {}),
            distribution: columns.map((c) => ({ value: c.value, label: c.label, count: tally.get(c.value) || 0 })),
          };
        });

        return {
          ...base,
          columns,
          ...(puntuadasTotal ? { average: Number((sumaTotal / puntuadasTotal).toFixed(2)) } : {}),
          breakdown,
        };
      }

      if (OPTION_FIELD_TYPES.includes(q.type)) {
        const tally = new Map((q.options || []).map((o) => [o.label, 0]));
        for (const contesta of contestadas) {
          for (const sel of valoresEfectivos(q, contesta)) {
            tally.set(sel, (tally.get(sel) || 0) + 1);
          }
        }
        // Resolver etiquetas traducidas para opciones
        return {
          ...base,
          breakdown: [...tally.entries()].map(([label, count]) => {
            let finalLabel = label;
            if (formI18n && formI18n[q.id]?.options?.[label]?.label?.[language]) {
              finalLabel = formI18n[q.id].options[label].label[language];
            } else if (formI18n && formI18n[q.id]?.options?.[label]?.label?.es) {
              finalLabel = formI18n[q.id].options[label].label.es;
            }
            return { label: finalLabel, count };
          }),
        };
      }

      if (RATING_TYPES.includes(q.type) || q.type === "number") {
        const nums = values.map(Number).filter((n) => !Number.isNaN(n));
        const average = nums.length
          ? Number((nums.reduce((s, n) => s + n, 0) / nums.length).toFixed(2))
          : 0;

        const distribution = new Map();
        for (const n of nums)
          distribution.set(n, (distribution.get(n) || 0) + 1);
        return {
          ...base,
          average,
          breakdown: [...distribution.entries()]
            .sort(([a], [b]) => a - b)
            .map(([label, count]) => ({ label: String(label), count })),
        };
      }

      if (q.type === "yes_no") {
        const yes = values.filter((v) => {
          if (v === true || v === 1 || v === "1") return true;
          const n = String(v)
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .trim();
          return n === "yes" || n === "si" || n === "true" || n === "y" || n === "s";
        }).length;
        return {
          ...base,
          breakdown: [
            { label: "Yes", count: yes },
            { label: "No", count: values.length - yes },
          ],
        };
      }

      return { ...base, samples: values.map(String).reverse() };
    });
}

function isCatalogQuestion(q) {
  if (CATALOG_FIELD_TYPES.includes(q.type)) return true;
  if (!["dropdown", "radio"].includes(q.type)) return false;
  return Boolean(catalogTypeFor(q.label));
}
