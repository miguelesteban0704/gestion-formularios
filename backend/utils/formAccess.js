/**
 * Predicados puros de acceso a formularios. Viven aparte de form.service.js
 * para que otros servicios (p. ej. la subida de imágenes de un bloque) apliquen
 * EXACTAMENTE las mismas reglas RBAC sin importar form.service.js (evita ciclos).
 */

export function asActor(actorOrId) {
  if (!actorOrId) return { _id: null, role: null, entityId: null, isGuest: false };
  if (typeof actorOrId === "string") return { _id: actorOrId, role: null, entityId: null, isGuest: false };
  return {
    _id: actorOrId._id,
    role: actorOrId.role ?? null,
    entityId: actorOrId.entityId ?? null,
    isGuest: actorOrId.isGuest === true,
  };
}

function sameId(a, b) {
  return String(a || "") === String(b || "");
}

function isOwn(actor, form) {
  return !!actor._id && !!form.owner && sameId(form.owner, actor._id);
}

function sameEntity(actor, form) {
  return !!actor.entityId && !!form.entityId && sameId(form.entityId, actor.entityId);
}

export function canWriteForm(actor, form) {
  if (actor.role === "super_admin") return false;
  if (!actor.role) return sameId(form.owner, actor._id);
  if (actor.role === "entity_admin") return sameEntity(actor, form);
  // El gestor comparte entidad con sus compañeros: escribe en los formularios
  // de su entidad (de cualquier autor) y siempre en los suyos propios.
  if (actor.role === "form_creator") return isOwn(actor, form) || sameEntity(actor, form);
  return false;
}

export function canViewForm(actor, form) {
  if (!actor.role) return form.visibility === "public";
  if (actor.role === "super_admin") return true;
  if (actor.role === "entity_admin") return sameEntity(actor, form);
  if (actor.role === "form_creator") return isOwn(actor, form) || sameEntity(actor, form);
  return false;
}

/**
 * Eliminar es SOLO del autor del formulario, para cualquier rol: ni el
 * compañero de entidad que puede modificarlo ni el administrador de la
 * entidad pueden borrar un formulario ajeno. El super_admin, además, nunca
 * escribe. El autor conserva el derecho sobre lo suyo aunque el formulario
 * no tenga entidad (huérfano creado antes de asignarle una).
 */
export function canDeleteForm(actorOrId, form) {
  const actor = asActor(actorOrId);
  if (actor.role === "super_admin") return false;
  return isOwn(actor, form);
}

export function canSeeStats(actorOrId, form) {
  const actor = asActor(actorOrId);
  // Invitado: estadísticas solo de lo público (propio o ajeno). Lo privado
  // no muestra botón de estadísticas y el backend lo veta aquí también.
  if (actor.isGuest) return form.visibility !== "private";
  if (actor.role === "super_admin") return (form.visibility || "public") !== "private";
  if (!actor.role) return sameId(form.owner, actor._id);
  if (actor.role === "entity_admin") {
    return !!form.entityId && !!actor.entityId && sameId(form.entityId, actor.entityId);
  }
  // form_creator: sin estadísticas (ni ver ni exportar).
  return false;
}
