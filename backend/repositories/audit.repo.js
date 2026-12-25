import { afterCommit, query } from "../config/db.js";
import { buildAuditWhere } from "../utils/auditFilter.js";
import { broadcastAudit } from "../services/realtimeStats.js";
import { applyTargetSnapshot, snapshotFromRow } from "../utils/auditTarget.js";
import { attachReconstructedChanges } from "../utils/auditReconstruct.js";
import { sanitizeAuditDetails } from "../utils/auditDetails.js";
import { shouldNotifyEntityAdminAction } from "../utils/auditNotificationPolicy.js";
import * as notificationRepo from "./notification.repo.js";

/**
 * Nombre legible del objeto afectado (usuario/entidad/formulario/…) para
 * guardarlo junto al UUID en `details`. Sin él, la Bitácora solo puede
 * mostrar «(ID: …)» y la persona no sabe a quién se eliminó.
 *
 * Dos caminos, ambos best-effort (un fallo aquí jamás rompe el registro):
 *  - Escritura (`enrichDetails`): si la fila aún existe, se rellena lo que
 *    falta. En los DELETE el controlador ya trae el snapshot capturado antes
 *    de borrar y `applyTargetSnapshot` nunca lo pisa.
 *  - Listado (`enrichLogDetails`): los registros antiguos sin nombre se
 *    resuelven contra el objeto actual en una consulta por tipo. Lo borrado
 *    de verdad seguirá sin nombre (solo quedaba el ID), pero lo nuevo ya
 *    viaja con snapshot desde el DELETE.
 */
const SNAPSHOT_QUERIES = {
  user: `SELECT u.id, u.name, u.email, u.username, u.role,
                e.name AS entity_name, e.code AS entity_code
         FROM users u LEFT JOIN entities e ON e.id = u.entity_id
         WHERE u.id = ANY($1::uuid[])`,
  entity: `SELECT id, name, code FROM entities WHERE id = ANY($1::uuid[])`,
  form: `SELECT f.id, f.title, e.name AS entity_name
         FROM forms f LEFT JOIN entities e ON e.id = f.entity_id
         WHERE f.id = ANY($1::uuid[])`,
  category: `SELECT id, code, name_es FROM form_categories WHERE id = ANY($1::uuid[])`,
  access_url: `SELECT u.id, u.slug, u.role, e.name AS entity_name, e.code AS entity_code
               FROM access_urls u LEFT JOIN entities e ON e.id = u.entity_id
               WHERE u.id = ANY($1::uuid[])`,
};

async function fetchTargetSnapshots(entityType, entityIds, client) {
  const sql = SNAPSHOT_QUERIES[entityType];
  const ids = [...new Set((entityIds || []).filter(Boolean).map(String))];
  if (!sql || !ids.length) return new Map();
  const { rows } = await query(sql, [ids], client);
  const byId = new Map();
  for (const row of rows) {
    byId.set(String(row.id), snapshotFromRow(entityType, row));
  }
  return byId;
}

async function enrichDetails(entityType, entityId, details, client) {
  const base = details || {};
  if (!entityType || !entityId || !SNAPSHOT_QUERIES[entityType]) return base;
  try {
    const byId = await fetchTargetSnapshots(entityType, [entityId], client);
    return applyTargetSnapshot(base, byId.get(String(entityId)) || null);
  } catch {
    return base;
  }
}

async function enrichLogDetails(logs) {
  const byType = new Map();
  for (const log of logs) {
    if (!log.entityId || !SNAPSHOT_QUERIES[log.entityType]) continue;
    if (!byType.has(log.entityType)) byType.set(log.entityType, []);
    byType.get(log.entityType).push(log.entityId);
  }
  if (!byType.size) return logs;
  const snapshots = new Map();
  for (const [type, ids] of byType) {
    try {
      const found = await fetchTargetSnapshots(type, ids);
      for (const [id, snap] of found) snapshots.set(`${type}:${id}`, snap);
    } catch {}
  }
  if (!snapshots.size) return logs;
  return logs.map((log) => {
    const snap = snapshots.get(`${log.entityType}:${String(log.entityId || "")}`);
    if (!snap) return log;
    return { ...log, details: applyTargetSnapshot(log.details || {}, snap) };
  });
}

export async function writeAudit(
  { actorId, actorRole, action, entityType, entityId, ip, userAgent, details, clientTimestamp },
  { client } = {},
) {
  const createdAt = clientTimestamp ? new Date(clientTimestamp) : new Date();
  // Nombre/correo del objeto afectado junto al ID (ver cabecera del módulo):
  // lo que falte y la fila aún exista se resuelve ahora; lo borrado ya trae
  // su snapshot del controlador y no se toca.
  const enrichedDetails = sanitizeAuditDetails(
    await enrichDetails(entityType, entityId, sanitizeAuditDetails(details || {}), client),
  );
  const { rows } = await query(
    `INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, ip, user_agent, details, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9) RETURNING id`,
    [
      actorId || null,
      actorRole || null,
      action,
      entityType || null,
      entityId || null,
      ip || null,
      userAgent || null,
      JSON.stringify(enrichedDetails || {}),
      createdAt,
    ],
    client,
  );

  // Mismo enriquecimiento que el listado (`actor_name`/`actor_email` del JOIN
  // a users): sin él, la fila que entra por SSE se pinta «Usuario no
  // identificado / Sistema» hasta la próxima carga de la página. Best-effort:
  // si la consulta falla, el evento sale sin nombre y la resincronización del
  // cliente (botón Reconectar / recarga) lo resuelve desde el listado.
  let actorName = null;
  let actorEmail = null;
  if (actorId) {
    try {
      const { rows: actors } = await query("SELECT name, email FROM users WHERE id = $1", [actorId], client);
      actorName = actors[0]?.name ?? null;
      actorEmail = actors[0]?.email ?? null;
    } catch {}
  }

  // Emitir evento SSE para auditoría en tiempo real (best-effort). El log
  // lleva el `_id` recién creado (misma clave que devuelve el listado):
  // sin él, el cliente no puede deduplicar el evento ni anclar la fila.
  const log = {
    _id: rows[0]?.id || null,
    actorId,
    actorName,
    actorEmail,
    actorRole,
    action,
    entityType,
    entityId,
    ip,
    userAgent,
    details: enrichedDetails || {},
    createdAt: createdAt.toISOString(),
  };
  if (shouldNotifyEntityAdminAction(actorRole, action)) {
    await notificationRepo.createAuditNotifications({ auditLogId: log._id, client });
  }
  if (client) afterCommit(client, () => broadcastAudit(log));
  else {
    try {
      broadcastAudit(log);
    } catch {}
  }
  return log;
}

/**
 * Historial completo de los elementos presentes en la página, en orden
 * cronológico: permite reconstruir el antes/después de modificaciones
 * antiguas que solo guardaron el estado final. Best-effort: un fallo aquí
 * nunca rompe el listado ni el detalle.
 */
async function loadHistoryForLogs(logs) {
  const ids = [...new Set((logs || []).map((l) => l.entityId).filter(Boolean).map(String))];
  if (!ids.length) return [];
  try {
    const { rows } = await query(
      `SELECT id, entity_type, entity_id, action, details, created_at
       FROM audit_logs
       WHERE entity_id = ANY($1::text[])
       ORDER BY created_at ASC, id ASC`,
      [ids],
    );
    return rows.map((r) => ({
      id: r.id,
      entityType: r.entity_type,
      entityId: r.entity_id,
      action: r.action,
      details: r.details || {},
      createdAt: r.created_at,
    }));
  } catch {
    return [];
  }
}

export async function listAuditLogs({ actorId = "", action = "", group = "", limit = 50, offset = 0 } = {}) {
  // `group` filtra por prefijo (`user.` → todas las `user.*`); `action` por
  // igualdad exacta, salvo el prefijo heredado terminado en `.`
  // (ver utils/auditFilter.js).
  const { where, params } = buildAuditWhere({ actorId, action, group });
  params.push(Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200));
  params.push(Math.max(parseInt(offset, 10) || 0, 0));
  const { rows } = await query(
    `SELECT l.*, u.name AS actor_name, u.email AS actor_email
     FROM audit_logs l LEFT JOIN users u ON u.id = l.actor_id
     ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
     ORDER BY l.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  const logs = rows.map((r) => ({
    _id: r.id,
    actorId: r.actor_id,
    actorName: r.actor_name,
    actorEmail: r.actor_email,
    actorRole: r.actor_role,
    action: r.action,
    entityType: r.entity_type,
    entityId: r.entity_id,
    ip: r.ip,
    userAgent: r.user_agent,
    details: sanitizeAuditDetails(r.details || {}),
    createdAt: r.created_at,
  }));
  // Reconstruir antes/después ANTES del enriquecimiento de snapshots: así el
  // historial se compara con los valores realmente guardados en su momento.
  const withChanges = attachReconstructedChanges(logs, await loadHistoryForLogs(logs));
  // Registros antiguos sin snapshot: si el objeto aún existe, se le pone el
  // nombre al vuelo (crear/editar se corrigen solos; eliminar, ya borrado,
  // conserva el ID hasta que los nuevos DELETE traigan el snapshot).
  return enrichLogDetails(withChanges);
}

export async function getAuditLogById(id) {
  const { rows } = await query(
    `SELECT l.*, u.name AS actor_name, u.email AS actor_email
     FROM audit_logs l LEFT JOIN users u ON u.id = l.actor_id
     WHERE l.id = $1
     LIMIT 1`,
    [id],
  );
  const row = rows[0];
  if (!row) return null;

  const rawLog = {
    _id: row.id,
    actorId: row.actor_id,
    actorName: row.actor_name,
    actorEmail: row.actor_email,
    actorRole: row.actor_role,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    ip: row.ip,
    userAgent: row.user_agent,
    details: sanitizeAuditDetails(row.details || {}),
    createdAt: row.created_at,
  };
  const [withChanges] = attachReconstructedChanges([rawLog], await loadHistoryForLogs([rawLog]));
  const [log] = await enrichLogDetails([withChanges]);
  return log;
}
