/* ══════════════════════════════════════════════════════════════════════════════════════════════════
   Formateador centralizado de la Bitácora de Auditoría (Super Admin)
   ────────────────────────────────────────────────────────────────────────────────────────────
   Convierte los datos técnicos del backend en etiquetas humanas, legibles y fáciles de escanear.
   Cada función es pura y fácil de ampliar para futuras acciones `modulo.submodulo.evento`.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════ */

// ─────────────────────────────────────────────────────────────────────────────────────
// 1. Acciones de usuario (código técnico → etiqueta humana)
// ─────────────────────────────────────────────────────────────────────────────────────
// Solo se muestran acciones que el usuario ejecuta deliberadamente.
// Las acciones de sistema (`auth.*`, `session.*`, `user.welcome.*`, `settings.portal.*`) se tratan por separado (ver isSystemAction).
const USER_ACTIONS = {
  // Usuarios / cuentas
  "user.create": { verb: "Creó", object: "usuario", article: "el", tone: "green", icon: "UserPlus" },
  "user.update": { verb: "Editó", object: "usuario", article: "el", tone: "amber", icon: "User" },
  "user.delete": { verb: "Eliminó", object: "usuario", article: "el", tone: "rose", icon: "UserX" },

  // Entidades
  "entity.create": { verb: "Creó", object: "entidad", article: "la", tone: "green", icon: "Building2" },
  "entity.update": { verb: "Editó", object: "entidad", article: "la", tone: "amber", icon: "Building" },
  "entity.delete": { verb: "Eliminó", object: "entidad", article: "la", tone: "rose", icon: "Building2" },

  // Formularios
  "form.create": { verb: "Creó", object: "formulario", article: "el", tone: "green", icon: "FileText" },
  "form.update": { verb: "Editó", object: "formulario", article: "el", tone: "amber", icon: "FileText" },
  "form.delete": { verb: "Eliminó", object: "formulario", article: "el", tone: "rose", icon: "FileText" },
  "form.create_from_template": { verb: "Creó", object: "formulario desde plantilla", article: "el", tone: "green", icon: "FileText" },
  "form.visibility.changed": { verb: "Cambió", object: "visibilidad del formulario", article: "la", tone: "brand", icon: "Eye" },

  // Categorías
  "category.create": { verb: "Creó", object: "categoría", article: "la", tone: "green", icon: "FolderPlus" },
  "category.update": { verb: "Editó", object: "categoría", article: "la", tone: "amber", icon: "Folder" },
  "category.delete": { verb: "Eliminó", object: "categoría", article: "la", tone: "rose", icon: "FolderMinus" },

  // URLs de acceso
  "access_url.create": { verb: "Creó", object: "URL de acceso", article: "la", tone: "brand", icon: "Link" },
  "access_url.regenerate": { verb: "Regeneró", object: "URL de acceso", article: "la", tone: "brand", icon: "RefreshCw" },
  "access_url.toggle": { verb: "Cambió", object: "URL de acceso", article: "la", tone: "amber", icon: "RefreshCw" },
  "access_url.delete": { verb: "Eliminó", object: "URL de acceso", article: "la", tone: "rose", icon: "Link" },

  // Configuración
  "settings.update": { verb: "Actualizó", object: "configuración", article: "la", tone: "brand", icon: "Settings" },
};

const FALLBACKS = {
  user: { verb: "Gestionó", object: "usuario", article: "el", tone: "amber", icon: "Users" },
  entity: { verb: "Gestionó", object: "entidad", article: "la", tone: "amber", icon: "Building2" },
  form: { verb: "Gestionó", object: "formulario", article: "el", tone: "amber", icon: "FileText" },
  access_url: { verb: "Gestionó", object: "URL de acceso", article: "la", tone: "brand", icon: "Link" },
  settings: { verb: "Actualizó", object: "configuración", article: "la", tone: "brand", icon: "Settings" },
  category: { verb: "Gestionó", object: "categoría", article: "la", tone: "amber", icon: "Folder" },
};

/**
 * Devuelve true si la acción es de sistema (auth.*, session.*, user.welcome.*, settings.portal.*)
 * y no debe ser protagonista de la vista principal de usuario.
 * Solo se muestran acciones que el usuario ejecuta deliberadamente:
 * user.*, entity.*, form.*, access_url.*, settings.update
 */
export function isSystemAction(action) {
  const a = String(action || "");
  return (
    a.startsWith("auth.") ||
    a.startsWith("session.") ||
    a.startsWith("user.welcome.") ||
    a.startsWith("settings.portal.")
  );
}

/**
 * Transforma un código de acción en una etiqueta humana para acciones de usuario.
 * Devuelve { label, verb, object, article, tone, icon, code }.
 */
export function formatAction(action) {
  const a = String(action || "");
  const exact = USER_ACTIONS[a];
  if (exact) {
    const label = `${exact.verb} ${exact.article} ${exact.object}`.trim();
    return { ...exact, code: a, label };
  }
  const prefix = a.split(".")[0];
  const fallback = FALLBACKS[prefix];
  if (fallback) {
    const label = `${fallback.verb} ${fallback.article} ${fallback.object}`.trim();
    return { ...fallback, code: a, label };
  }
  // Acción desconocida: se muestra el código como último recurso.
  return { verb: "Ejecutó", object: a, article: "", tone: "muted", icon: "ScrollText", code: a, label: a };
}

// ─────────────────────────────────────────────────────────────────────────────────────
// 2. Roles: código técnico → etiqueta humana
// ─────────────────────────────────────────────────────────────────────────────────────
const ROLE_MAP = {
  super_admin: "Super Administrador",
  entity_admin: "Gestor de Entidad",
  form_creator: "Gestor de Formularios",
  guest: "Invitado",
};

export function formatRole(role) {
  if (!role) return "Rol no identificado";
  return ROLE_MAP[String(role).toLowerCase()] || String(role);
}

// ─────────────────────────────────────────────────────────────────────────────────────
// 3. Actor: nombre + rol (+ entidad cuando se conoce)
// ─────────────────────────────────────────────────────────────────────────────────────
/**
 * Devuelve { primary, secondary?, entity? } para mostrar en la columna Actor.
 * primary: nombre del actor (o email, o fallback claro).
 * secondary: rol formateado ("Rol: Super Administrador").
 * entity: entidad afectada cuando la acción la tiene (nombre o ID corto).
 */
export function formatActor(log) {
  const name = log.actorName || log.actorEmail;
  const roleLabel = log.actorRole ? formatRole(log.actorRole) : "";
  const primary = name || "Usuario no identificado / Sistema";
  const actor = { primary };
  if (roleLabel) actor.secondary = `Rol: ${roleLabel}`;
  const entityName = log.details?.entityName || null;
  const shortId = truncateId(log.entityId || "");
  const entity = entityName || (shortId && shortId !== "—" ? shortId : null);
  if (entity) actor.entity = entity;
  return actor;
}

// ─────────────────────────────────────────────────────────────────────────────────────
// 4. IP: solo la IP
// ─────────────────────────────────────────────────────────────────────────────────────
export function formatIP(ip) {
  if (!ip) return "IP no registrada";
  const normalized = String(ip).trim();
  // Normalizar localhost a 127.0.0.1 para consistencia
  if (normalized === "localhost") return "127.0.0.1";
  return normalized;
}

// ─────────────────────────────────────────────────────────────────────────────────────
// 5. Detalle: oración humana sobre qué se hizo y a qué cosa
// ─────────────────────────────────────────────────────────────────────────────────────
const ENTITY_TYPE_ARTICLES = {
  user: "el usuario",
  entity: "la entidad",
  form: "el formulario",
  access_url: "la URL de acceso",
  settings: "la configuración",
  category: "la categoría",
};

function truncateId(id) {
  if (!id) return "—";
  return id.length > 8 ? id.slice(0, 8) + "…" : id;
}

/**
 * Transforma un log de auditoría en una oración humana para la columna Detalle.
 * Ejemplos:
 *   - "Eliminó el formulario «Satisfacción 2026» (ID: a1b2c3d4…)"
 *   - "Creó el usuario «maria@ejemplo.cu»"
 *   - "Editó la entidad «Ministerio de Justicia»"
 *
 * Devuelve { summary, raw } donde raw es el JSON completo para inspección bajo demanda.
 */
export function formatDetail(log) {
  const details = log?.details || {};
  const action = String(log?.action || "");
  const formatted = formatAction(action);
  const family = String(log?.entityType || action.split(".")[0] || "");
  const article =
    ENTITY_TYPE_ARTICLES[family] || formatted.article || `el ${formatted.object || "elemento"}`;
  const targetName =
    details?.formTitle ||
    details?.entityName ||
    details?.userName ||
    details?.name ||
    details?.title ||
    null;
  const shortId = truncateId(log?.entityId || "");

  const targetPhrase = targetName ? ` «${targetName}»` : shortId && shortId !== "—" ? ` (ID: ${shortId})` : "";

  let summary = "";
  if (ENTITY_TYPE_ARTICLES[family]) {
    summary = `${formatted.verb} ${article}${targetPhrase}`;
  } else if (formatted.object) {
    summary = `${formatted.verb} ${formatted.object}`;
  } else {
    summary = formatted.verb;
  }

  const raw = Object.keys(details).length ? JSON.stringify(details, null, 2) : null;
  return { summary, raw };
}
