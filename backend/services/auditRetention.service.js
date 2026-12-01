import { query } from "../config/db.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";
import { ApiError } from "../utils/ApiError.js";

/**
 * Configuración de retención de bitácora
 * - Frecuencia de auto-eliminación: cada 60 días
 * - Ventana de eliminación: últimos 30 días
 */
const RETENTION_CONFIG = {
  frequencyDays: 60,
  windowDays: 30,
  batchSize: 1000,
  settingKey: "audit_retention_status",
};

/**
 * Obtiene el estado actual de retención desde site_settings
 */
async function getRetentionStatus() {
  const { rows } = await query(
    `SELECT value FROM site_settings WHERE key = $1`,
    [RETENTION_CONFIG.settingKey],
  );
  if (!rows.length) {
    return {
      lastRun: null,
      lastRunCount: 0,
      nextRun: null,
      windowDays: RETENTION_CONFIG.windowDays,
      frequencyDays: RETENTION_CONFIG.frequencyDays,
    };
  }
  const status = rows[0].value || {};
  return {
    lastRun: status.lastRun || null,
    lastRunCount: status.lastRunCount || 0,
    nextRun: status.nextRun || null,
    windowDays: RETENTION_CONFIG.windowDays,
    frequencyDays: RETENTION_CONFIG.frequencyDays,
  };
}

/**
 * Guarda el estado de retención en site_settings
 */
async function saveRetentionStatus(status) {
  await query(
    `INSERT INTO site_settings (key, value, updated_at)
     VALUES ($1, $2::jsonb, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [RETENTION_CONFIG.settingKey, JSON.stringify(status)],
  );
}

/**
 * Calcula la próxima ejecución (60 días desde la última)
 */
function calculateNextRun(lastRun) {
  if (!lastRun) return null;
  const next = new Date(lastRun);
  next.setDate(next.getDate() + RETENTION_CONFIG.frequencyDays);
  return next.toISOString();
}

/**
 * Verifica si es momento de ejecutar la auto-eliminación
 */
function shouldRunAutoPurge(lastRun) {
  if (!lastRun) return true; // Primera vez
  const now = new Date();
  const last = new Date(lastRun);
  const diffDays = (now - last) / (1000 * 60 * 60 * 24);
  return diffDays >= RETENTION_CONFIG.frequencyDays;
}

/**
 * Ejecuta la purga de registros de los últimos 30 días
 * Retorna { deletedCount, windowStart, windowEnd }
 */
export async function runAuditPurge({ manual = false } = {}) {
  const windowEnd = new Date(); // Ahora
  const windowStart = new Date();
  windowStart.setDate(windowStart.getDate() - RETENTION_CONFIG.windowDays);

  let totalDeleted = 0;
  let hasMore = true;

  while (hasMore) {
    const { rowCount } = await query(
      `DELETE FROM audit_logs
       WHERE id IN (
         SELECT id FROM audit_logs
         WHERE created_at >= $1 AND created_at <= $2
         ORDER BY created_at ASC
         LIMIT $3
       )`,
      [windowStart, windowEnd, RETENTION_CONFIG.batchSize],
    );

    totalDeleted += rowCount || 0;
    hasMore = (rowCount || 0) >= RETENTION_CONFIG.batchSize;
  }

  const now = new Date().toISOString();
  const status = await getRetentionStatus();
  status.lastRun = now;
  status.lastRunCount = totalDeleted;
  status.nextRun = calculateNextRun(now);
  await saveRetentionStatus(status);

  return {
    deletedCount: totalDeleted,
    windowStart: windowStart.toISOString(),
    windowEnd: windowEnd.toISOString(),
    frequencyDays: RETENTION_CONFIG.frequencyDays,
    windowDays: RETENTION_CONFIG.windowDays,
    executedAt: now,
    manual,
  };
}

/**
 * Obtiene el conteo total de registros en la bitácora
 */
export async function getAuditLogCount() {
  const { rows } = await query(`SELECT COUNT(*)::int AS count FROM audit_logs`);
  return rows[0].count;
}

/**
 * Handler para endpoint de estado de retención (super_admin)
 */
export const getRetentionStatusHandler = asyncHandler(async (req, res) => {
  const [status, totalCount] = await Promise.all([
    getRetentionStatus(),
    getAuditLogCount(),
  ]);
  sendSuccess(res, { data: { ...status, totalCount } });
});

/**
 * Handler para purga manual (super_admin)
 */
export const runManualPurgeHandler = asyncHandler(async (req, res) => {
  const result = await runAuditPurge({ manual: true });
  sendSuccess(res, { data: result, message: "Purga manual completada" });
});

/**
 * Tarea programada: se ejecuta cada 60 días para purgar los últimos 30 días
 * Esta función se llama desde el arranque del servidor (ver server.js)
 * Se verifica diariamente (cada 24h) para evitar el límite de 32-bit de setInterval.
 */
let purgeIntervalId = null;

export async function startAuditRetentionScheduler() {
  // Verificar al arrancar si hay que ejecutar
  const status = await getRetentionStatus();
  if (shouldRunAutoPurge(status.lastRun)) {
    try {
      await runAuditPurge({ manual: false });
    } catch (err) {
      console.error("[auditRetention] Error en purga automática al arranque:", err);
    }
  }

  // Verificar cada 24 horas (evita overflow de 32-bit: 60 días = 5184000000ms > 2147483647)
  const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000; // 24h
  purgeIntervalId = setInterval(async () => {
    try {
      const currentStatus = await getRetentionStatus();
      if (shouldRunAutoPurge(currentStatus.lastRun)) {
        await runAuditPurge({ manual: false });
      }
    } catch (err) {
      console.error("[auditRetention] Error en verificación programada:", err);
    }
  }, CHECK_INTERVAL_MS);

  console.log(`[auditRetention] Scheduler iniciado - verificación cada 24h, purga cada ${RETENTION_CONFIG.frequencyDays} días (ventana ${RETENTION_CONFIG.windowDays} días)`);
}

export function stopAuditRetentionScheduler() {
  if (purgeIntervalId) {
    clearInterval(purgeIntervalId);
    purgeIntervalId = null;
  }
}