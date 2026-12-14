/**
 * Objetivo legible de un registro de auditoría («¿a quién/qué se afectó?»).
 *
 * El problema que resuelve: `entityId` solo dice un UUID. Para decidir bien
 * en la Bitácora hace falta el NOMBRE en el momento del hecho —sobre todo al
 * eliminar, cuando la fila ya no existe y nadie puede resolverla después—.
 * Por eso el snapshot se captura donde el objeto aún está en la mano (antes
 * del DELETE) y viaja en `details` con claves canónicas por tipo:
 *
 *   user       → userName, userEmail, username, userRole (+ entityName/Code de contexto)
 *   entity     → entityName, entityCode
 *   form       → formTitle
 *   category   → categoryName, categoryCode
 *   access_url → accessUrlSlug, entityName, entityCode, role
 *
 * Todas son aditivas: los registros antiguos conservan su forma y el
 * frontend resuelve el titular por tipo (ver `getAuditTarget` en
 * `auditFormat.js`). Funciones puras, sin BD: el repo las combina con las
 * filas actuales en `repositories/audit.repo.js`.
 */

const isBlank = (v) => v === undefined || v === null || (typeof v === "string" && !v.trim());

function clean(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (!isBlank(v)) out[k] = typeof v === "string" ? v.trim() : v;
  }
  return out;
}

export function userSnapshot(user = {}, extra = {}) {
  return clean({
    userName: user.name || user.userName,
    userEmail: user.email || user.userEmail,
    username: user.username,
    userRole: user.role || user.userRole,
    ...extra,
  });
}

export function entitySnapshot(entity = {}, extra = {}) {
  return clean({
    entityName: entity.name || entity.entityName,
    entityCode: entity.code || entity.entityCode,
    ...extra,
  });
}

export function categorySnapshot(category = {}, extra = {}) {
  return clean({
    categoryName: category.categoryName || category.name_es || category.name || category.nameEs,
    categoryCode: category.code || category.categoryCode,
    ...extra,
  });
}

export function accessUrlSnapshot(url = {}, extra = {}) {
  return clean({
    accessUrlSlug: url.slug || url.accessUrlSlug,
    entityName: url.entityName,
    entityCode: url.entityCode,
    role: url.role,
    ...extra,
  });
}

export function formSnapshot(form = {}, extra = {}) {
  return clean({
    formTitle: form.title || form.formTitle,
    ...extra,
  });
}

/**
 * Snapshot canónico para la fila de un tipo dado (formas del repo de
 * auditoría: columnas con alias `entity_name`/`entity_code`).
 */
export function snapshotFromRow(entityType, row) {
  if (!row) return null;
  switch (entityType) {
    case "user":
      return userSnapshot(
        { name: row.name, email: row.email, username: row.username, role: row.role },
        { entityName: row.entity_name, entityCode: row.entity_code },
      );
    case "entity":
      return entitySnapshot({ name: row.name, code: row.code });
    case "form":
      return formSnapshot({ title: row.title }, { entityName: row.entity_name });
    case "category":
      return categorySnapshot({ name_es: row.name_es, code: row.code });
    case "access_url":
      return accessUrlSnapshot({
        slug: row.slug,
        role: row.role,
        entityName: row.entity_name,
        entityCode: row.entity_code,
      });
    default:
      return null;
  }
}

/** Clave canónica del titular por tipo (null si el tipo no tiene objeto). */
export const TARGET_KEYS = {
  user: ["userName", "userEmail", "name", "email"],
  entity: ["entityName", "name", "title"],
  form: ["formTitle", "title", "name"],
  category: ["categoryName", "name_es", "name", "title"],
  access_url: ["accessUrlSlug", "slug", "name", "title"],
};

export function hasHumanTarget(entityType, details = {}) {
  const keys = TARGET_KEYS[entityType];
  if (keys) return keys.some((k) => !isBlank(details?.[k]));
  // Tipo desconocido/sistema: cualquier clave canónica vale como titular.
  return [...TARGET_KEYS.user, ...TARGET_KEYS.entity, ...TARGET_KEYS.form, ...TARGET_KEYS.category]
    .some((k) => !isBlank(details?.[k]));
}

/**
 * Rellena solo las claves que faltan: un snapshot capturado antes de borrar
 * (o antes de renombrar) nunca lo pisa un valor posterior.
 */
export function applyTargetSnapshot(details = {}, snapshot = null) {
  const out = { ...(details || {}) };
  if (!snapshot) return out;
  for (const [k, v] of Object.entries(snapshot)) {
    if (isBlank(v)) continue;
    if (isBlank(out[k])) out[k] = v;
  }
  return out;
}
