/**
 * Reconstrucción de «antes/después» para registros de modificación que no
 * guardaron `details.changes` (los anteriores al despliegue o los generados por
 * acciones que solo registran el estado final).
 *
 * El historial de `audit_logs` conserva los valores de cada elemento en el
 * momento de cada acción; comparando la última versión conocida anterior con
 * la del registro seleccionado se obtiene el diff real sin inventar datos.
 * Los registros nuevos que ya traen `changes` del controlador siempre mandan.
 */

import { AUDIT_CHANGE_KEYS, buildAuditChanges } from "./auditChanges.js";

const MODIFICATION_RE = /\.(update|toggle|regenerate|publish|visibility\.changed)$/;

const isBlank = (v) =>
  v === undefined || v === null || (typeof v === "string" && !v.trim());

/**
 * Aliases de las claves históricas de `details` hacia las claves canónicas de
 * `AUDIT_CHANGE_KEYS`. En `user`, `form` y `access_url`, `entityId` se omite a
 * propósito: en los logs antiguos `details.entityId` es el ID del propio
 * elemento auditado (el ID de la entidad de alcance, cuando existe, viaja en
 * `scopeEntityId`), no el de la entidad.
 */
const DETAIL_ALIASES = {
  user: {
    name: ["userName", "name"],
    email: ["userEmail", "email"],
    username: ["username"],
    role: ["userRole", "role"],
    accessUrlId: ["accessUrlId"],
    isActive: ["isActive", "is_active"],
  },
  entity: {
    code: ["entityCode", "code"],
    name: ["entityName", "name"],
    shortName: ["shortName"],
    category: ["category"],
    isActive: ["isActive", "is_active"],
  },
  category: {
    code: ["categoryCode", "code"],
    name_es: ["name_es", "nameEs", "categoryName", "name"],
    name_en: ["name_en", "nameEn"],
    isActive: ["isActive", "is_active"],
  },
  access_url: {
    slug: ["accessUrlSlug", "slug"],
    role: ["role"],
    entityId: ["scopeEntityId"],
    isActive: ["isActive", "is_active"],
  },
  form: {
    // `formTitle` se guardó en su momento con el título de aquel registro;
    // la reconstrucción corre ANTES de `enrichLogDetails` (valores actuales).
    title: ["title", "formTitle"],
    status: ["status"],
    visibility: ["visibility"],
  },
};

function stateFromDetails(entityType, details = {}) {
  const aliases = DETAIL_ALIASES[entityType];
  if (!aliases) return {};
  const out = {};
  for (const [key, candidates] of Object.entries(aliases)) {
    for (const candidate of candidates) {
      if (!isBlank(details?.[candidate])) {
        out[key] = details[candidate];
        break;
      }
    }
  }
  return out;
}

/**
 * Devuelve `{ before, after }` con los campos que cambiaron, o `null` si no
 * se puede reconstruir ninguna diferencia. `historyAsc` son los registros del
 * MISMO elemento ordenados de más antiguo a más reciente.
 */
export function reconstructAuditChanges(log, historyAsc = []) {
  const action = String(log?.action || "");
  const details = log?.details || {};
  if (details.changes && typeof details.changes === "object") return details.changes;
  if (!MODIFICATION_RE.test(action)) return null;

  // Casos cuyo propio detalle ya trae el par anterior/nuevo.
  if (action === "form.visibility.changed") {
    if (!isBlank(details.from) && !isBlank(details.to) && details.from !== details.to) {
      return { before: { visibility: details.from }, after: { visibility: details.to } };
    }
    return null;
  }
  if (action === "access_url.regenerate" && !isBlank(details.newAccessUrlSlug)) {
    const before = {};
    const after = {};
    if (!isBlank(details.accessUrlSlug)) before.slug = details.accessUrlSlug;
    after.slug = details.newAccessUrlSlug;
    return Object.keys(before).length ? { before, after } : null;
  }

  const keys = AUDIT_CHANGE_KEYS[log?.entityType];
  if (!keys) return null;

  const id = String(log?.id ?? log?._id ?? "");
  const idx = historyAsc.findIndex((h) => String(h.id ?? h._id ?? "") === id);
  const prior = idx >= 0 ? historyAsc.slice(0, idx) : [];
  if (!prior.length) return null;

  // Del más antiguo al más reciente: el último valor conocido gana por clave.
  const beforeState = {};
  for (const entry of prior) {
    Object.assign(beforeState, stateFromDetails(log.entityType, entry?.details));
  }
  const afterState = stateFromDetails(log.entityType, details);
  // Solo claves que ESTE registro guardó realmente en sus detalles y cuyo valor
  // previo conocemos. Si un `user.update` antiguo solo guardó `role`, no sabemos
  // si name/email cambiaron: pintarlos con «—» inventaría un borrado falso.
  const relevant = keys.filter((k) => !isBlank(beforeState[k]) && k in afterState);
  return buildAuditChanges(beforeState, afterState, relevant);
}

/** Adjunta `details.changes` a los logs de modificación que aún no lo traen. */
export function attachReconstructedChanges(logs, historyRows = []) {
  const groups = new Map();
  for (const h of historyRows || []) {
    if (!h.entityId) continue;
    const key = `${h.entityType}:${String(h.entityId)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(h);
  }
  return (logs || []).map((log) => {
    if (!log?.entityId || log?.details?.changes) return log;
    const key = `${log.entityType}:${String(log.entityId)}`;
    const changes = reconstructAuditChanges(log, groups.get(key) || []);
    return changes ? { ...log, details: { ...(log.details || {}), changes } } : log;
  });
}
