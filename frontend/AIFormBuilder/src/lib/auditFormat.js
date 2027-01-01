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
  "user.create": { verb: "auditVerbCreate", object: "auditObjectUser", article: "auditArticleUser", tone: "green", icon: "UserPlus" },
  "user.update": { verb: "auditVerbEdit", object: "auditObjectUser", article: "auditArticleUser", tone: "amber", icon: "User" },
  "user.delete": { verb: "auditVerbDelete", object: "auditObjectUser", article: "auditArticleUser", tone: "rose", icon: "UserX" },

  // Entidades
  "entity.create": { verb: "auditVerbCreate", object: "auditObjectEntity", article: "auditArticleEntity", tone: "green", icon: "Building2" },
  "entity.update": { verb: "auditVerbEdit", object: "auditObjectEntity", article: "auditArticleEntity", tone: "amber", icon: "Building" },
  "entity.delete": { verb: "auditVerbDelete", object: "auditObjectEntity", article: "auditArticleEntity", tone: "rose", icon: "Building2" },

  // Formularios
  "form.create": { verb: "auditVerbCreate", object: "auditObjectForm", article: "auditArticleForm", tone: "green", icon: "FileText" },
  "form.update": { verb: "auditVerbEdit", object: "auditObjectForm", article: "auditArticleForm", tone: "amber", icon: "FileText" },
  "form.delete": { verb: "auditVerbDelete", object: "auditObjectForm", article: "auditArticleForm", tone: "rose", icon: "FileText" },
  "form.create_from_template": { verb: "auditVerbCreate", object: "auditObjectFormFromTemplate", article: "auditArticleForm", tone: "green", icon: "FileText" },
  "form.visibility.changed": { verb: "auditVerbChange", object: "auditObjectFormVisibility", article: "auditArticleFormVisibility", tone: "brand", icon: "Eye" },
  "form.publish": { verb: "auditVerbPublish", object: "auditObjectForm", article: "auditArticleForm", tone: "brand", icon: "FileText" },
  "form.duplicate": { verb: "auditVerbDuplicate", object: "auditObjectForm", article: "auditArticleForm", tone: "green", icon: "FileText" },
  "form.logo.update": { verb: "auditVerbUpdate", object: "auditObjectForm", article: "auditArticleForm", tone: "amber", icon: "FileText" },
  "form.logo.delete": { verb: "auditVerbDelete", object: "auditObjectForm", article: "auditArticleForm", tone: "rose", icon: "FileText" },

  // Categorías
  "category.create": { verb: "auditVerbCreate", object: "auditObjectCategory", article: "auditArticleCategory", tone: "green", icon: "FolderPlus" },
  "category.update": { verb: "auditVerbEdit", object: "auditObjectCategory", article: "auditArticleCategory", tone: "amber", icon: "Folder" },
  "category.delete": { verb: "auditVerbDelete", object: "auditObjectCategory", article: "auditArticleCategory", tone: "rose", icon: "FolderMinus" },

  // URLs de acceso
  "access_url.create": { verb: "auditVerbCreate", object: "auditObjectAccessUrl", article: "auditArticleAccessUrl", tone: "brand", icon: "Link" },
  "access_url.regenerate": { verb: "auditVerbRegenerate", object: "auditObjectAccessUrl", article: "auditArticleAccessUrl", tone: "brand", icon: "RefreshCw" },
  "access_url.toggle": { verb: "auditVerbChange", object: "auditObjectAccessUrl", article: "auditArticleAccessUrl", tone: "amber", icon: "RefreshCw" },
  "access_url.delete": { verb: "auditVerbDelete", object: "auditObjectAccessUrl", article: "auditArticleAccessUrl", tone: "rose", icon: "Link" },

  // Configuración
  "settings.update": { verb: "auditVerbUpdate", object: "auditObjectSettings", article: "auditArticleSettings", tone: "brand", icon: "Settings" },
};

const FALLBACKS = {
  user: { verb: "auditVerbManage", object: "auditObjectUser", article: "auditArticleUser", tone: "amber", icon: "Users" },
  entity: { verb: "auditVerbManage", object: "auditObjectEntity", article: "auditArticleEntity", tone: "amber", icon: "Building2" },
  form: { verb: "auditVerbManage", object: "auditObjectForm", article: "auditArticleForm", tone: "amber", icon: "FileText" },
  access_url: { verb: "auditVerbManage", object: "auditObjectAccessUrl", article: "auditArticleAccessUrl", tone: "brand", icon: "Link" },
  settings: { verb: "auditVerbUpdate", object: "auditObjectSettings", article: "auditArticleSettings", tone: "brand", icon: "Settings" },
  category: { verb: "auditVerbManage", object: "auditObjectCategory", article: "auditArticleCategory", tone: "amber", icon: "Folder" },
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
export function formatAction(action, rt, details = {}) {
  const a = String(action || "");
  const exact = USER_ACTIONS[a];
  if (exact) {
    const formatted = {
      ...exact,
      verb: rt(a === "form.publish" && details.published === false ? "auditVerbUnpublish" : exact.verb),
      object: rt(exact.object),
      article: rt(exact.article),
      code: a,
    };
    const label = `${formatted.verb} ${formatted.article} ${formatted.object}`.trim();
    return { ...formatted, label };
  }
  const prefix = a.split(".")[0];
  const fallback = FALLBACKS[prefix];
  if (fallback) {
    const formatted = {
      ...fallback,
      verb: rt(fallback.verb),
      object: rt(fallback.object),
      article: rt(fallback.article),
      code: a,
    };
    const label = `${formatted.verb} ${formatted.article} ${formatted.object}`.trim();
    return { ...formatted, label };
  }
  // Acción desconocida: se muestra el código como último recurso.
  return { verb: rt("auditVerbExecute"), object: a, article: "", tone: "muted", icon: "ScrollText", code: a, label: a };
}

// ─────────────────────────────────────────────────────────────────────────────────────
// 2. Roles: código técnico → etiqueta humana
// ─────────────────────────────────────────────────────────────────────────────────────
const ROLE_MAP = {
  super_admin: "roleSuper",
  entity_admin: "roleEntity",
  form_creator: "roleCreator",
  guest: "roleGuest",
};

export function formatRole(role, rt) {
  if (!role) return rt("auditUnknownRole");
  const key = ROLE_MAP[String(role).toLowerCase()];
  return key ? rt(key) : String(role);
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
export function formatActor(log = {}, rt) {
  const name = log.actorName || log.actorEmail;
  const primary = name || rt("auditUnknownActor");
  const actor = { primary };
  if (log.actorRole) actor.secondary = rt("auditRolePrefix", formatRole(log.actorRole, rt));
  const entityName = log.details?.entityName || null;
  const shortId = truncateId(log.entityId || "");
  const entity = entityName || (shortId && shortId !== "—" ? shortId : null);
  if (entity) actor.entity = entity;
  return actor;
}

// ─────────────────────────────────────────────────────────────────────────────────────
// 4. IP: solo la IP
// ─────────────────────────────────────────────────────────────────────────────────────
export function formatIP(ip, rt) {
  if (!ip) return rt("auditIpNotRegistered");
  const normalized = String(ip).trim();
  // Normalizar localhost a 127.0.0.1 para consistencia
  if (normalized === "localhost") return "127.0.0.1";
  return normalized;
}

// ─────────────────────────────────────────────────────────────────────────────────────
// 5. Detalle: oración humana sobre qué se hizo y a qué cosa
// ─────────────────────────────────────────────────────────────────────────────────────
const ENTITY_TYPE_ARTICLES = {
  user: "auditDetailArticleUser",
  entity: "auditDetailArticleEntity",
  form: "auditDetailArticleForm",
  access_url: "auditDetailArticleAccessUrl",
  settings: "auditDetailArticleSettings",
  category: "auditDetailArticleCategory",
};

function truncateId(id) {
  if (!id) return "—";
  return id.length > 8 ? id.slice(0, 8) + "…" : id;
}

const cleanText = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);

/**
 * Objetivo legible del registro: a quién/qué se afectó, resuelto POR TIPO.
 *
 * Antes se buscaba `formTitle || entityName || userName || …` sin mirar el
 * tipo: en un `user.create` con entidad de contexto ganaba la entidad y el
 * usuario quedaba reducido a su UUID («(ID: 9b8a7c6d…)»). Ahora el titular
 * depende de `entityType` (con el prefijo de la acción como respaldo) y el
 * resto de datos útiles viaja como `secondary` para el modal:
 *   - user:       nombre (o correo si no hay nombre) · correo · rol · entidad
 *   - entity:     nombre · código
 *   - form:       título · entidad
 *   - category:   nombre visible · código
 *   - access_url: slug · entidad · rol
 * Devuelve { name, secondary, type } con `name: null` cuando el registro
 * antiguo no guardó snapshot y el objeto ya no existe (el resumen cae al
 * ID corto, pero el modal lo rotula como tal).
 */
export function getAuditTarget(log = {}, rt) {
  const details = log?.details || {};
  const action = String(log?.action || "");
  const type = String(log?.entityType || action.split(".")[0] || "");
  const parts = [];
  const push = (...vals) => {
    for (const v of vals) {
      const t = cleanText(v);
      if (t && !parts.includes(t)) parts.push(t);
    }
  };

  let name = null;
  if (type === "user") {
    name = cleanText(details.userName) || cleanText(details.name) || cleanText(details.userEmail) || cleanText(details.email);
    push(name === cleanText(details.userEmail) ? null : details.userEmail);
    if (details.userRole || details.role) push(formatRole(details.userRole || details.role, rt));
    push(details.entityName);
  } else if (type === "entity") {
    name = cleanText(details.entityName) || cleanText(details.name) || cleanText(details.title);
    push(details.entityCode || details.code);
  } else if (type === "form") {
    name = cleanText(details.formTitle) || cleanText(details.title) || cleanText(details.name);
    push(details.entityName);
  } else if (type === "category") {
    name = cleanText(details.categoryName) || cleanText(details.name_es) || cleanText(details.name) || cleanText(details.title);
    push(details.categoryCode || details.code);
  } else if (type === "access_url") {
    name = cleanText(details.accessUrlSlug) || cleanText(details.slug) || cleanText(details.name) || cleanText(details.title);
    push(details.entityName);
    if (details.role) push(formatRole(details.role, rt));
  } else {
    // Tipo desconocido o sistema: orden histórico de claves canónicas.
    name =
      cleanText(details.formTitle) ||
      cleanText(details.userName) ||
      cleanText(details.entityName) ||
      cleanText(details.categoryName) ||
      cleanText(details.name) ||
      cleanText(details.title) ||
      cleanText(details.userEmail);
    push(cleanText(details.userEmail) === name ? null : details.userEmail);
    push(details.entityName === name ? null : details.entityName);
  }

  return { name, secondary: parts.length ? parts.join(" · ") : null, type: type || null };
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
export function formatDetail(log, rt) {
  const details = log?.details || {};
  const action = String(log?.action || "");
  const formatted = formatAction(action, rt, details);
  const family = String(log?.entityType || action.split(".")[0] || "");
  const articleKey = ENTITY_TYPE_ARTICLES[family];
  const article = articleKey ? rt(articleKey) : formatted.article;
  const targetName = getAuditTarget(log, rt).name;
  const shortId = truncateId(log?.entityId || "");

  const targetPhrase = targetName ? ` «${targetName}»` : shortId && shortId !== "—" ? ` (ID: ${shortId})` : "";
  const knownAction = Object.prototype.hasOwnProperty.call(USER_ACTIONS, action) ||
    Object.prototype.hasOwnProperty.call(FALLBACKS, action.split(".")[0]);

  let summary = "";
  if (!knownAction) {
    summary = formatted.label;
  } else if (articleKey) {
    summary = `${formatted.verb} ${article}${targetPhrase}`;
  } else if (formatted.object) {
    summary = `${formatted.verb} ${formatted.object}`;
  } else {
    summary = formatted.verb;
  }

  const raw = Object.keys(details).length ? JSON.stringify(details, null, 2) : null;
  return { summary, raw };
}

// ─────────────────────────────────────────────────────────────────────────────────────
// 6. Tipo de cambio y antes/después del modal de detalle
// ─────────────────────────────────────────────────────────────────────────────────────
const AUDIT_CREATION_RE = /^(user|entity|category|form|access_url)\.create(?:_from_template)?$/;
const AUDIT_MODIFICATION_RE = /\.(update|toggle|regenerate|publish|visibility\.changed|logo\.delete)$/;

/** Acción que creó un elemento nuevo (el alta en administración). */
export function isAuditCreation(action) {
  return AUDIT_CREATION_RE.test(String(action || ""));
}

/** Acción que modificó un elemento existente. */
export function isAuditModification(action) {
  return AUDIT_MODIFICATION_RE.test(String(action || ""));
}

const changeNorm = (v) =>
  v === null || v === undefined || v === "" ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);

/**
 * Extrae las filas antes/después guardadas por el backend en `details.changes`.
 * Devuelve `{ before, after, rows }` (solo campos con diferencia) o `null` en
 * registros sin diff (antiguos o acciones que no lo registran).
 */
export function getAuditChanges(log = {}) {
  const changes = log?.details?.changes;
  if (!changes || typeof changes !== "object") return null;
  const before = changes.before && typeof changes.before === "object" ? changes.before : {};
  const after = changes.after && typeof changes.after === "object" ? changes.after : {};
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  const rows = keys
    .filter((key) => changeNorm(before[key]) !== changeNorm(after[key]))
    .map((key) => ({ key, before: before[key], after: after[key] }));
  return rows.length ? { before, after, rows } : null;
}

export function formatAuditNotification(notification, rt) {
  const log = notification?.auditLog;
  if (
    !notification?.auditLogId ||
    !log?._id ||
    String(log._id) !== String(notification.auditLogId)
  ) {
    return null;
  }
  const target = getAuditTarget(log, rt);
  return {
    title: formatDetail(log, rt).summary,
    description: target.secondary || "",
  };
}
