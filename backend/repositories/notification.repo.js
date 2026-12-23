import { pool, query } from "../config/db.js";
import { sanitizeAuditDetails } from "../utils/auditDetails.js";

export async function createFormCreatedNotification(userId, form, client = pool) {
  const source = form.creationSource || "blank";
  const sourceLabel = {
    ai: "Generador de IA",
    template: "plantilla",
    blank: "Nuevo formulario",
  }[source] || "Nuevo formulario";

  await query(
    `INSERT INTO notifications (user_id, form_id, type, source, title, description)
     VALUES ($1, $2, 'form_created', $3, $4, $5)
     ON CONFLICT (form_id) DO NOTHING`,
    [
      userId,
      form._id,
      source,
      `Formulario creado: ${form.title || "Sin título"}`,
      `${form.description || "Sin descripción"} · Vía: ${sourceLabel}`,
    ],
    client,
  );
}

export async function createAuditNotifications({ auditLogId, client = pool }) {
  await query(
    `INSERT INTO notifications (user_id, form_id, audit_log_id, type, source, title, description)
     SELECT u.id, NULL, $1, 'audit_change', 'audit', 'Cambios confirmados', ''
     FROM users u
     WHERE u.role = 'super_admin' AND u.is_active = true AND u.deleted_at IS NULL
     ON CONFLICT (user_id, audit_log_id) DO NOTHING`,
    [auditLogId],
    client,
  );
}

export async function listNotifications(userId, limit = 30) {
  const { rows } = await query(
    `SELECT n.id, n.form_id, n.audit_log_id, n.type, n.source, n.title, n.description, n.is_read, n.created_at,
            l.id AS audit_log_join_id, l.action AS audit_action, l.entity_type AS audit_entity_type,
            l.entity_id AS audit_entity_id, l.details AS audit_details, l.created_at AS audit_created_at
     FROM notifications n
     LEFT JOIN audit_logs l ON l.id = n.audit_log_id
     WHERE n.user_id = $1
     ORDER BY n.created_at DESC
     LIMIT $2`,
    [userId, limit],
  );
  return rows.map((row) => ({
    id: row.id,
    formId: row.form_id,
    auditLogId: row.audit_log_id,
    type: row.type,
    source: row.source,
    title: row.title,
    description: row.description,
    isRead: row.is_read,
    createdAt: row.created_at,
    auditLog: row.audit_log_join_id
      ? {
          _id: row.audit_log_join_id,
          action: row.audit_action,
          entityType: row.audit_entity_type,
          entityId: row.audit_entity_id,
          details: sanitizeAuditDetails(row.audit_details || {}),
          createdAt: row.audit_created_at,
        }
      : null,
  }));
}

export async function countUnreadNotifications(userId) {
  const { rows } = await query(
    `SELECT COUNT(*)::int AS count FROM notifications WHERE user_id = $1 AND is_read = false`,
    [userId],
  );
  return rows[0].count;
}

export async function markNotificationRead(userId, notificationId) {
  await query(
    `UPDATE notifications SET is_read = true WHERE id = $1 AND user_id = $2`,
    [notificationId, userId],
  );
}

export async function markAllNotificationsRead(userId) {
  await query(
    `UPDATE notifications SET is_read = true WHERE user_id = $1 AND is_read = false`,
    [userId],
  );
}
