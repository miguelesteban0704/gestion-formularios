/**
 * Diferencia antes/después de una modificación administrativa, para guardarla
 * en `details.changes` de la bitácora.
 *
 * Solo entran campos de lectura humana y comparables (sin contraseñas, hashes,
 * contextos cifrados ni metadatos). Las claves coinciden con las que el modal
 * de detalle ya rotula (`DETAIL_FIELD_LABELS`), y `sanitizeAuditDetails` sigue
 * siendo la última defensa antes de persistir.
 *
 * Función pura, sin BD: el controlador captura `before` antes de escribir y
 * compara con la fila devuelta por el UPDATE.
 */

export const AUDIT_CHANGE_KEYS = {
  user: ["name", "email", "username", "role", "entityId", "accessUrlId", "isActive"],
  entity: ["code", "name", "shortName", "category", "isActive"],
  category: ["code", "name_es", "name_en", "isActive"],
  access_url: ["slug", "role", "entityId", "isActive"],
  form: [
    "title",
    "description",
    "status",
    "visibility",
    "isFavorite",
    "isArchived",
    "entityId",
    "questionsCount",
    "logo",
    "image",
  ],
};

const isBlank = (v) =>
  v === undefined || v === null || (typeof v === "string" && !v.trim());

function normalized(v) {
  if (isBlank(v)) return "";
  return typeof v === "object" ? JSON.stringify(v) : String(v);
}

function pick(entityType, row, key) {
  if (!row || typeof row !== "object") return undefined;
  // `form_categories` llega en snake_case desde SQL; el payload de edición usa camelCase.
  if (entityType === "category" && key === "isActive") {
    return row.isActive ?? row.is_active;
  }
  if (entityType === "form") {
    // Escalares legibles: nunca volcamos arrays de preguntas ni el JSON de settings.
    if (key === "questionsCount") {
      return Array.isArray(row.questions) ? row.questions.length : row.questionsCount;
    }
    if (key === "isFavorite") return row.isFavorite ?? row.is_favorite;
    if (key === "isArchived") return row.isArchived ?? row.is_archived;
    if (key === "entityId") return row.entityId ?? row.entity_id;
    if (key === "logo") return row.settings?.logo;
  }
  return row[key];
}

/**
 * Devuelve `{ before, after }` con ÚNICAMENTE los campos que cambiaron, o
 * `null` si no hay diferencias. Un campo borrado aparece en `before` y ausente
 * en `after` (el modal lo pinta como «—»).
 */
export function buildAuditChanges(before, after, keys = []) {
  const b = {};
  const a = {};
  for (const key of keys) {
    const bv = before?.[key];
    const av = after?.[key];
    if (normalized(bv) === normalized(av)) continue;
    if (!isBlank(bv)) b[key] = bv;
    if (!isBlank(av)) a[key] = av;
  }
  return Object.keys(b).length || Object.keys(a).length ? { before: b, after: a } : null;
}

export function auditChangesFor(entityType, before, after) {
  const keys = AUDIT_CHANGE_KEYS[entityType];
  if (!keys) return null;
  return buildAuditChanges(
    Object.fromEntries(keys.map((k) => [k, pick(entityType, before, k)])),
    Object.fromEntries(keys.map((k) => [k, pick(entityType, after, k)])),
    keys,
  );
}
