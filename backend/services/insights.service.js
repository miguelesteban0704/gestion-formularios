import * as formRepo from "../repositories/form.repo.js";
import * as responseRepo from "../repositories/response.repo.js";
import { asActor } from "./form.service.js";
import { STATIC_FIELD_TYPES } from "../utils/constants.js";

/** Scope de formularios para estadísticas: la entidad entera o lo propio.
 *  Solo metadatos (ver `list*ForStats*` en form.repo): el agregado no usa
 *  preguntas ni settings completos, y traerlos de todos los formularios era
 *  una parte dominante del tiempo de respuesta. */
async function scopedForms(actorOrId, { archived = false } = {}) {
  const actor = asActor(actorOrId);
  if (actor.role === "entity_admin" && actor.entityId) {
    return formRepo.listFormsForStatsByEntity(actor.entityId, { includeArchived: archived });
  }
  /* El super_admin no es dueño de NINGÚN formulario, así que su alcance no
     es "lo propio" sino lo que supervisa: los publicados de categoría
     pública. Los privados quedan fuera con el mismo filtro que ya aplica
     `canSeeStats` a mano, de modo que el agregado nunca enseña cifras de un
     formulario que el backend le negaría al abrirlo. */
  if (actor.role === "super_admin") {
    return formRepo.listPublishedForStats({});
  }
  return formRepo.listAllFormsForStatsByOwner(actor._id);
}

export async function getInsights(actorOrId) {
  // Incluye formularios archivados para que las métricas históricas sean completas.
  const forms = await scopedForms(actorOrId, { archived: true });
  return computeInsights(forms);
}

/**
 * Agregado general para invitados: mismos números y misma forma que el
 * panel, pero solo sobre publicados de categoría pública. Lo privado no
 * entra ni en conteos.
 */
export async function getPublicInsights() {
  const forms = await formRepo.listPublishedForStats({ listedOnly: true });
  return computeInsights(forms);
}

const isoDay = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * Serie diaria del mini-histograma de un formulario destacado, a partir de
 * sus filas horarias `[{ date, hour, count }]`.
 *
 * Se ancla a los últimos 7 días DISTINTOS CON respuestas del formulario
 * (orden cronológico), no a los últimos 7 días naturales: con la ventana
 * natural, un formulario cuyas respuestas son de semanas atrás salía con
 * todas las barras a cero y ningún día pintado sobre sus respuestas
 * reales. Sin ninguna respuesta se devuelven los últimos 7 días naturales
 * a cero, como hasta ahora. Pura (sin BD) para poder fijarla en pruebas.
 */
export function buildTopFormHistory(hourlyRows = [], { today = new Date() } = {}) {
  const byDay = new Map();
  (hourlyRows || []).forEach(({ date, hour, count }) => {
    if (!byDay.has(date)) byDay.set(date, { count: 0, peakHour: null, peakHourCount: 0 });
    const row = byDay.get(date);
    const c = Number(count) || 0;
    row.count += c;
    if (c >= row.peakHourCount) {
      row.peakHourCount = c;
      row.peakHour = hour;
    }
  });
  const activeDays = [...byDay.entries()]
    .filter(([, row]) => row.count > 0)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  if (activeDays.length) {
    return activeDays.slice(-7).map(([date, row]) => ({
      date,
      count: row.count,
      peakHour: row.peakHour,
    }));
  }
  const history = [];
  for (let i = 6; i >= 0; i--) {
    history.push({
      date: isoDay(new Date(today.getTime() - i * 86400000)),
      count: 0,
      peakHour: null,
    });
  }
  return history;
}

/**
 * Agregado con la forma exacta del panel (stats, timeline, heatmap,
 * devices, topForms). Se reutiliza para la entidad del `entity_admin`:
 * los mismos charts del super_admin con datos reales de SUS formularios.
 */
export async function computeInsights(forms) {
  const formIds = forms.map((f) => f._id);

  const totalViews = forms.reduce((s, f) => s + (f.views || 0), 0);
  // Todos los cortes (total, por formulario, timeline, media, heatmap y
  // dispositivos) salen de UNA consulta `GROUPING SETS`
  // sobre `responses` —antes eran siete escaneos de la misma tabla, con el
  // conteo total calculado dos veces—. El conteo real por formulario sale
  // de esa misma pasada y sustituye al contador desnormalizado.
  const aggregate = await responseRepo.insightsAggregateByForms(formIds, 14);
  const { timeline, avgCompletionTime, heatmap, devices } = aggregate;
  const perFormCountRows = aggregate.counts;

  // Conteo real por formulario: sustituye al contador desnormalizado.
  const perFormCounts = new Map(
    perFormCountRows.map((r) => [r.form, r.count]),
  );

  const totalResponses = aggregate.totalResponses;
  const published = forms.filter(
    (f) => ["published", "visible", "publico"].includes(f.status) && !f.isArchived,
  ).length;
  const conversion = totalViews
    ? Math.max(0, Math.min(100, Math.round((totalResponses / totalViews) * 100)))
    : 0;

  // Selección de destacados primero: su serie diaria (con hora pico) se
  // pide SOLO para esos formularios y sin cota temporal, porque el
  // mini-histograma se ancla a los últimos días CON respuestas de cada uno
  // (`buildTopFormHistory`) — la serie horaria de 14 días del agregado
  // dejaba en cero a los formularios con respuestas de semanas atrás.
  const selected = [...forms]
    .map((f) => ({
      ...f,
      realCount: perFormCounts.has(f._id)
        ? perFormCounts.get(f._id)
        : 0,
    }))
    .sort((a, b) => b.realCount - a.realCount)
    .slice(0, 6);

  const activityHourly = await responseRepo.hourlyByForms(selected.map((f) => f._id));
  const hourlyByForm = new Map();
  activityHourly.forEach((w) => {
    if (!hourlyByForm.has(w.form)) hourlyByForm.set(w.form, []);
    hourlyByForm.get(w.form).push({ date: w.date, hour: w.hour, count: w.count });
  });

  const topForms = selected
    .map((f) => ({
      id: f._id,
      /* El slug viaja SIEMPRE: en el escaparate de invitados la fila abre
         `/estadisticas/<slug>` (página pública, sin sesión); en el panel,
         `/panel-gestion/formularios/<id>/estadisticas`. */
      slug: f.slug || null,
      title: f.title,
      theme: f.theme,
      status: f.status,
      responses: f.realCount,
      views: f.views || 0,
      conversion: f.views
        ? Math.max(0, Math.min(100, Math.round((f.realCount / f.views) * 100)))
        : 0,
      color: f.settings?.primaryColor || "#0c8b7c",
      history: buildTopFormHistory(hourlyByForm.get(f._id) || []),
    }));

  return {
    stats: {
      totalForms: forms.length,
      published,
      totalResponses,
      totalViews,
      conversion,
      avgCompletionTime,
    },
    timeline,
    heatmap,
    devices,
    topForms,
  };
}

/**
 * La bandeja muestra TODAS las preguntas del formulario con su respuesta.
 *
 * Lo guardado en cada respuesta solo contiene lo contestado y visible al
 * enviar (`submitResponse` omite las vacías y las ocultas por condición),
 * así que pintar `answers` tal cual dejaba fuera las preguntas sin
 * contestar —en un formulario largo se veían solo las primeras—. Aquí se
 * cruzan las preguntas actuales del formulario (sin tipos estáticos) con
 * lo guardado, en el orden del formulario: lo no contestado viaja con
 * `value: null` y el detalle lo pinta como «sin respuesta». Las respuestas
 * guardadas cuya pregunta ya no existe en el formulario se conservan al
 * final, para no perder ningún dato.
 */
export function mergeInboxAnswers(stored = [], questions = []) {
  const list = Array.isArray(stored) ? stored : [];
  const byId = new Map(list.map((a) => [a?.questionId, a]));
  const asked = (Array.isArray(questions) ? questions : []).filter(
    (q) => q && q.id && !STATIC_FIELD_TYPES.includes(q.type),
  );
  /* La Matriz de opciones y la Clasificación por escala guardan su respuesta
     como un mapa `{ [idDeFila]: valor }`: hacen falta las filas (`options`) y,
     en la matriz, las columnas (`likertColumns`) del formulario ACTUAL para
     nombrar cada valor («afirmación: texto de la columna»). Sin adjuntarlas,
     la bandeja solo puede mostrar la clave interna («opt_…: 3»). Los demás
     tipos viajan tal cual están guardados, sin tocar la referencia. */
  const withDefinition = (answer, q) => {
    if (q.type === "likert_matrix") {
      return {
        ...answer,
        options: Array.isArray(q.options) ? q.options : [],
        likertColumns: Array.isArray(q.likertColumns) ? q.likertColumns : [],
      };
    }
    if (q.type === "importancia") {
      return {
        ...answer,
        options: Array.isArray(q.options) ? q.options : [],
        ...(q.conditionalOption ? { conditionalOption: q.conditionalOption } : {}),
      };
    }
    return answer;
  };
  const merged = asked.map(
    (q) =>
      withDefinition(
        byId.get(q.id) || { questionId: q.id, label: q.label, type: q.type, value: null },
        q,
      ),
  );
  const askedIds = new Set(asked.map((q) => q.id));
  const orphans = list.filter((a) => a && !askedIds.has(a.questionId));
  return [...merged, ...orphans];
}

export async function getInbox(actorOrId, { search = "", formId = "" } = {}) {
  const actor = asActor(actorOrId);
  let forms;
  if (actor.role === "entity_admin" && actor.entityId) {
    forms = await formRepo.listFormsByEntity(actor.entityId, { includeArchived: true });
  } else if (actor.role === "super_admin") {
    /* El super_admin no es dueño de nada: su bandeja general abarca los
       publicados de categoría PÚBLICA de TODAS las entidades (nunca los
       privados de una entidad, que son del dueño del formulario). */
    const published = await formRepo.listPublishedForGuests({});
    forms = published.filter((f) => (f.visibility || "public") !== "private");
  } else {
    const [active, archived] = await Promise.all([
      formRepo.listFormsByOwner(actor._id, { filter: "all" }),
      formRepo.listFormsByOwner(actor._id, { filter: "archived" }),
    ]);
    forms = [...active, ...archived];
  }
  if (formId) {
    forms = forms.filter((f) => String(f._id) === String(formId));
  }
  const formMap = new Map(forms.map((f) => [f._id, f]));

  let responses = await responseRepo.recentByForms(
    forms.map((f) => f._id),
    300,
  );

  if (search.trim()) {
    const needle = search.trim().toLowerCase();
    responses = responses.filter((r) => {
      const identity = [r.respondentName, r.respondentEmail, r.respondentUsername]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (identity.includes(needle)) return true;

      // Buscar en todas las respuestas de cada pregunta, incluyendo:
      // - el valor crudo (texto, email, teléfono, etc.)
      // - el texto de «Otros» (otherText)
      // - los textos «Otros» anidados en la clasificación por escala
      return r.answers.some((a) => {
        const texts = [];

        // Valor crudo
        if (Array.isArray(a.value)) {
          texts.push(...a.value.map(String));
        } else if (a.value !== null && a.value !== undefined) {
          if (
            (a.type === "importancia" || a.type === "likert_matrix") &&
            typeof a.value === "object" &&
            !Array.isArray(a.value)
          ) {
            // Mapas por fila: buscar en los valores (scores/columnas) y en los
            // textos «Otros» anidados; String(objeto) sería «[object Object]».
            for (const row of Object.values(a.value)) {
              if (row !== null && typeof row === "object") {
                if (row.otherText) texts.push(String(row.otherText));
                const score = row.value ?? row.priority;
                if (score !== null && score !== undefined) texts.push(String(score));
              }
            }
          } else {
            texts.push(String(a.value));
          }
        }

        // Texto de «Otros» (propiedad hermana)
        if (a.otherText) texts.push(String(a.otherText));

        return texts.some((t) => t.toLowerCase().includes(needle));
      });
    });
  }

  return responses.map((r) => {
    const form = formMap.get(r.form);
    return {
      ...r,
      /* Cada respuesta viaja con todas las preguntas de su formulario (ver
         mergeInboxAnswers): el detalle de la bandeja las muestra todas. */
      answers: mergeInboxAnswers(r.answers, form?.questions),
      formId: r.form,
      /* Sin título de reserva en el backend: el texto visible lo pone el
         cliente con su clave `untitledForm` (LanguageContext). */
      formTitle: form?.title || "",
      formColor: form?.settings?.primaryColor || "#0c8b7c",
    };
  });
}
