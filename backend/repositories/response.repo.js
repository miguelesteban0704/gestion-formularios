import { query } from "../config/db.js";

export function mapResponse(row) {
  if (!row) return null;
  return {
    _id: row.id,
    form: row.form,
    answers: row.answers || [],
    completionTime: row.completion_time,
    meta: row.meta || {},
    submittedAt: row.submitted_at,
    respondentSub: row.respondent_sub || null,
    respondentName: row.respondent_name || null,
    respondentEmail: row.respondent_email || null,
    respondentUsername: row.respondent_username || null,
    isAnonymous: row.is_anonymous ?? true,
  };
}

export async function createResponse({ form, answers, completionTime, meta, respondentSub, respondentName, respondentEmail, respondentUsername }) {
  const { rows } = await query(
    `INSERT INTO responses (form, answers, completion_time, meta, respondent_sub, respondent_name, respondent_email, respondent_username, is_anonymous)
    VALUES ($1, $2::jsonb, $3, $4::jsonb, $5, $6, $7, $8, $9) RETURNING *`,
    [
      form,
      JSON.stringify(answers || []),
      completionTime || 0,
      JSON.stringify(meta || {}),
      respondentSub || null,
      respondentName || null,
      respondentEmail || null,
      respondentUsername || null,
      respondentSub ? false : true,
    ],
  );
  return mapResponse(rows[0]);
}

export async function insertManyResponses(docs) {
  if (!docs.length) return;
  const forms = docs.map((d) => d.form);
  const answers = docs.map((d) => JSON.stringify(d.answers || []));
  const times = docs.map((d) => d.completionTime || 0);
  const metas = docs.map((d) => JSON.stringify(d.meta || {}));
  const submitted = docs.map((d) =>
    d.submittedAt
      ? new Date(d.submittedAt).toISOString()
      : new Date().toISOString(),
  );

  await query(
    `INSERT INTO responses (form, answers, completion_time, meta, submitted_at)
    SELECT * FROM UNNEST(
      $1::uuid[], $2::jsonb[], $3::int[], $4::jsonb[], $5::timestamptz[]
    )`,
    [forms, answers, times, metas, submitted],
  );
}

export async function recentByForms(formIds, limit = 300) {
  if (!formIds.length) return [];
  const { rows } = await query(
    `SELECT * FROM responses WHERE form = ANY($1::uuid[])
    ORDER BY submitted_at DESC LIMIT $2`,
    [formIds, limit],
  );
  return rows.map(mapResponse);
}

export async function listResponsesByForm(formId) {
  const { rows } = await query(
    `SELECT * FROM responses WHERE form = $1 ORDER BY submitted_at DESC`,
    [formId],
  );
  return rows.map(mapResponse);
}

/**
 * Filas mínimas para la analítica de UN formulario: solo lo que el cálculo
 * consume (respuestas, tiempo de envío e identidad IDP). Nada de `meta`
 * (IP/user-agent completos), `form` ni demás columnas: en formularios con
 * muchas respuestas, `SELECT *` multiplicaba el trabajo de red y de parseo
 * JSON sin aportar nada al desglose.
 */
export async function listAnswerRowsByForm(formId) {
  const { rows } = await query(
    `SELECT answers, completion_time, meta, respondent_sub, respondent_name,
            respondent_email, respondent_username, submitted_at
     FROM responses WHERE form = $1 ORDER BY submitted_at DESC`,
    [formId],
  );
  return rows.map((row) => ({
    answers: row.answers || [],
    completionTime: row.completion_time,
    meta: row.meta || {},
    respondentSub: row.respondent_sub || null,
    respondentName: row.respondent_name || null,
    respondentEmail: row.respondent_email || null,
    respondentUsername: row.respondent_username || null,
    submittedAt: row.submitted_at,
  }));
}

/**
 * Encuestados verificados por el IDP de un formulario: UNO por `sub` (el de
 * su envío más reciente), con solo los campos que pinta la tarjeta. Sustituye
 * a descargar la lista completa de respuestas en la página de estadísticas
 * únicamente para montar estas fichas.
 */
export async function listRespondentsByForm(formId) {
  const { rows } = await query(
    `SELECT DISTINCT ON (respondent_sub)
            id, respondent_sub, respondent_name, respondent_email,
            respondent_username, submitted_at
     FROM responses
     WHERE form = $1 AND respondent_sub IS NOT NULL
     ORDER BY respondent_sub, submitted_at DESC`,
    [formId],
  );
  return rows
    .map((row) => ({
      _id: row.id,
      respondentSub: row.respondent_sub,
      respondentName: row.respondent_name || null,
      respondentEmail: row.respondent_email || null,
      respondentUsername: row.respondent_username || null,
      submittedAt: row.submitted_at,
    }))
    .sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt))
    .map(({ submittedAt, ...rest }) => rest);
}

export async function findResponseById(id) {
  const { rows } = await query(`SELECT * FROM responses WHERE id = $1`, [id]);
  return mapResponse(rows[0]);
}

export async function deleteResponse(id) {
  await query(`DELETE FROM responses WHERE id = $1`, [id]);
}

/**
 * Inserta la respuesta y suma 1 a `forms.response_count` en la MISMA
 * transacción (`client` viene de `withTransaction`). Si la segunda escritura
 * falla, la primera se revierte: el contador nunca queda por encima de las
 * filas reales.
 */
export async function createResponseWithCounter(client, { form, answers, completionTime, meta, respondentSub, respondentName, respondentEmail, respondentUsername }) {
  const { rows } = await client.query(
    `INSERT INTO responses (form, answers, completion_time, meta, respondent_sub, respondent_name, respondent_email, respondent_username, is_anonymous)
     VALUES ($1, $2::jsonb, $3, $4::jsonb, $5, $6, $7, $8, $9) RETURNING *`,
    [
      form,
      JSON.stringify(answers || []),
      completionTime || 0,
      JSON.stringify(meta || {}),
      respondentSub || null,
      respondentName || null,
      respondentEmail || null,
      respondentUsername || null,
      respondentSub ? false : true,
    ],
  );
  const upd = await client.query(
    `UPDATE forms SET response_count = response_count + 1 WHERE id = $1`,
    [form],
  );
  return { response: mapResponse(rows[0]), counterRowCount: upd.rowCount };
}

/**
 * Borra la respuesta y resta 1 SOLO si la fila existía (`rowCount`): un
 * doble borrado concurrente no puede dejar el contador en negativo ni
 * descuadrado. Misma transacción que la inserción.
 */
export async function deleteResponseWithCounter(client, id) {
  const del = await client.query(`DELETE FROM responses WHERE id = $1 RETURNING form`, [id]);
  const formId = del.rows[0]?.form || null;
  let counterRowCount = 0;
  if (formId) {
    const upd = await client.query(
      `UPDATE forms SET response_count = GREATEST(response_count - 1, 0) WHERE id = $1`,
      [formId],
    );
    counterRowCount = upd.rowCount;
  }
  return { deletedFormId: formId, rowCount: del.rowCount, counterRowCount };
}

export async function timelineByForms(formIds) {
  if (!formIds.length) return [];
  const { rows } = await query(
    `SELECT to_char(submitted_at, 'YYYY-MM-DD') AS date, COUNT(*)::int AS count
    FROM responses WHERE form = ANY($1::uuid[])
    GROUP BY date ORDER BY date`,
    [formIds],
  );
  return rows;
}

/**
 * Serie por formulario: día (YYYY-MM-DD), hora (0-23) y total de
 * respuestas. Alimenta el mini-histograma y el kicker del tooltip de
 * "Formularios destacados" con datos reales. Sin `days` no hay cota
 * temporal (toda la actividad de esos formularios): el mini-histograma se
 * ancla a los últimos días CON respuestas de cada formulario, aunque sean
 * de semanas atrás; con `days` se acota a la ventana reciente indicada.
 */
export async function hourlyByForms(formIds, days = null) {
  if (!formIds.length) return [];
  const bounded = days != null;
  const { rows } = await query(
    `SELECT form,
      to_char(submitted_at, 'YYYY-MM-DD') AS date,
      EXTRACT(HOUR FROM submitted_at)::int AS hour,
      COUNT(*)::int AS count
    FROM responses
    WHERE form = ANY($1::uuid[])${bounded ? " AND submitted_at >= CURRENT_DATE - $2::int" : ""}
    GROUP BY form, date, hour
    ORDER BY date, hour`,
    bounded ? [formIds, days] : [formIds],
  );
  return rows;
}

export async function avgCompletionByForms(formIds) {
  if (!formIds.length) return 0;
  const { rows } = await query(
    `SELECT COALESCE(AVG(completion_time), 0)::float AS avg
    FROM responses WHERE form = ANY($1::uuid[])`,
    [formIds],
  );
  return Math.round(rows[0].avg || 0);
}

/**
 * Cuenta el total real de respuestas para un conjunto de formularios.
 * Fuente única de verdad — evita depender del contador desnormalizado
 * response_count de la tabla forms que puede desincronizarse.
 */
/**
 * Conteo real de respuestas por formulario (fuente única de verdad,
 * igual que countByForms pero agrupado por form).
 */
export async function countsByForms(formIds) {
  if (!formIds.length) return [];
  const { rows } = await query(
    `SELECT form, COUNT(*)::int AS count
    FROM responses WHERE form = ANY($1::uuid[])
    GROUP BY form`,
    [formIds],
  );
  return rows;
}

export async function countByForms(formIds) {
  if (!formIds.length) return 0;
  const { rows } = await query(
    `SELECT COUNT(*)::int AS total FROM responses WHERE form = ANY($1::uuid[])`,
    [formIds],
  );
  return rows[0].total || 0;
}

export async function heatmapByForms(formIds) {
  if (!formIds.length) return [];
  const { rows } = await query(
    `SELECT EXTRACT(DOW FROM submitted_at)::int AS day,
      EXTRACT(HOUR FROM submitted_at)::int AS hour,
      COUNT(*)::int AS count
    FROM responses WHERE form = ANY($1::uuid[])
    GROUP BY day, hour`,
    [formIds],
  );
  return rows;
}

export async function devicesByForms(formIds) {
  if (!formIds.length) return [];
  const { rows } = await query(
    `SELECT CASE
      WHEN meta->>'userAgent' ~* 'Edg' THEN 'Edge'
      WHEN meta->>'userAgent' ~* 'Chrome' THEN 'Chrome'
      WHEN meta->>'userAgent' ~* 'Firefox' THEN 'Firefox'
      WHEN meta->>'userAgent' ~* 'Safari' THEN 'Safari'
      ELSE 'Other'
    END AS label,
    COUNT(*)::int AS value
    FROM responses WHERE form = ANY($1::uuid[])
    GROUP BY label`,
    [formIds],
  );
  const order = { Chrome: 0, Safari: 1, Edge: 2, Firefox: 3, Other: 4 };
  return rows.sort((a, b) => (order[a.label] ?? 9) - (order[b.label] ?? 9));
}

/**
 * Agregado completo de Insights en UNA sola pasada por `responses`.
 *
 * Antes eran siete consultas paralelas (total, por formulario, timeline,
 * media de tiempo, heatmap, dispositivos y serie horaria) que escaneaban
 * las mismas filas siete veces —y el total se calculaba dos veces—. Con
 * `GROUP BY GROUPING SETS` la base devuelve todos los cortes en un único
 * escaneo y solo viajan las filas ya agregadas (decenas/cientos, no cada
 * respuesta). La forma devuelta es la misma que producían las siete
 * consultas juntas, para no tocar al consumidor.
 *
 * La serie horaria reciente se aísla con columnas `h_date`/`h_hour` que son
 * NULL fuera de la ventana de 14 días: las filas antiguas colapsan en un
 * único grupo por formulario con `h_date IS NULL` y se descartan aquí.
 */
export async function insightsAggregateByForms(formIds, hourlyDays = 14) {
  const empty = {
    totalResponses: 0,
    avgCompletionTime: 0,
    counts: [],
    timeline: [],
    heatmap: [],
    devices: [],
    hourly: [],
  };
  if (!formIds.length) return empty;

  const { rows } = await query(
    `WITH base AS MATERIALIZED (
       SELECT form,
         to_char(submitted_at, 'YYYY-MM-DD') AS date,
         EXTRACT(DOW FROM submitted_at)::int AS dow,
         EXTRACT(HOUR FROM submitted_at)::int AS hour,
         CASE WHEN submitted_at >= CURRENT_DATE - $2::int
              THEN to_char(submitted_at, 'YYYY-MM-DD') END AS h_date,
         CASE WHEN submitted_at >= CURRENT_DATE - $2::int
              THEN EXTRACT(HOUR FROM submitted_at)::int END AS h_hour,
         completion_time,
         CASE
           WHEN meta->>'userAgent' ~* 'Edg' THEN 'Edge'
           WHEN meta->>'userAgent' ~* 'Chrome' THEN 'Chrome'
           WHEN meta->>'userAgent' ~* 'Firefox' THEN 'Firefox'
           WHEN meta->>'userAgent' ~* 'Safari' THEN 'Safari'
           ELSE 'Other'
         END AS browser
       FROM responses WHERE form = ANY($1::uuid[])
     )
     SELECT
       GROUPING(form) AS g_form,
       GROUPING(date) AS g_date,
       GROUPING(dow) AS g_dow,
       GROUPING(hour) AS g_hour,
       GROUPING(browser) AS g_browser,
       GROUPING(h_date) AS g_h_date,
       GROUPING(h_hour) AS g_h_hour,
       form, date, dow, hour, browser, h_date, h_hour,
       COUNT(*)::int AS count,
       COALESCE(SUM(completion_time), 0)::bigint AS completion_sum
     FROM base
     GROUP BY GROUPING SETS (
       (),
       (form),
       (date),
       (dow, hour),
       (browser),
       (form, h_date, h_hour)
     )`,
    [formIds, hourlyDays],
  );

  const out = { ...empty, counts: [], timeline: [], heatmap: [], devices: [], hourly: [] };
  // Cada conjunto de GROUPING SETS se reconoce por su patrón COMPLETO de bits
  // de `GROUPING()`: mirando solo algunos, el heatmap (por ejemplo) también
  // cumple el patrón del total y lo sobrescribiría fila a fila.
  for (const r of rows) {
    const grouped = (name) => r[`g_${name}`] === 1;
    if (grouped("form") && grouped("date") && grouped("dow") && grouped("hour") && grouped("browser") && grouped("h_date") && grouped("h_hour")) {
      // Grupo () — totales.
      out.totalResponses = r.count;
      out.avgCompletionTime = r.count ? Math.round(Number(r.completion_sum) / r.count) : 0;
    } else if (!grouped("form") && grouped("date") && grouped("dow") && grouped("hour") && grouped("browser") && grouped("h_date") && grouped("h_hour")) {
      // Grupo (form) — conteo por formulario.
      out.counts.push({ form: r.form, count: r.count });
    } else if (grouped("form") && !grouped("date") && grouped("dow") && grouped("hour") && grouped("browser") && grouped("h_date") && grouped("h_hour")) {
      // Grupo (date) — timeline diario.
      out.timeline.push({ date: r.date, count: r.count });
    } else if (grouped("form") && grouped("date") && !grouped("dow") && !grouped("hour") && grouped("browser") && grouped("h_date") && grouped("h_hour")) {
      // Grupo (dow, hour) — heatmap.
      out.heatmap.push({ day: r.dow, hour: r.hour, count: r.count });
    } else if (grouped("form") && grouped("date") && grouped("dow") && grouped("hour") && !grouped("browser") && grouped("h_date") && grouped("h_hour")) {
      // Grupo (browser) — dispositivos.
      out.devices.push({ label: r.browser, value: r.count });
    } else if (!grouped("form") && grouped("date") && grouped("dow") && grouped("hour") && grouped("browser") && !grouped("h_date") && !grouped("h_hour")) {
      // Grupo (form, h_date, h_hour) — serie horaria reciente.
      if (r.h_date !== null) {
        out.hourly.push({ form: r.form, date: r.h_date, hour: r.h_hour, count: r.count });
      }
    }
  }

  out.timeline.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  // Mismo orden que emitían las consultas antiguas: el heatmap salía ordenado
  // por (day, hour) y la serie horaria por (date, hour) —este último orden
  // desempata la «hora pico» de cada formulario en `computeInsights`.
  out.heatmap.sort((a, b) => a.day - b.day || a.hour - b.hour);
  out.hourly.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.hour - b.hour));
  const order = { Chrome: 0, Safari: 1, Edge: 2, Firefox: 3, Other: 4 };
  out.devices.sort((a, b) => (order[a.label] ?? 9) - (order[b.label] ?? 9));
  return out;
}