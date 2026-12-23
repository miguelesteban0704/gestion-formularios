import path from "node:path";
import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { ApiError } from "../utils/ApiError.js";
import * as formRepo from "../repositories/form.repo.js";
import * as notificationRepo from "../repositories/notification.repo.js";
import { withTransaction } from "../config/db.js";
import { emitPublicStatsUpdated, emitStatsUpdated, isPublicStatsForm } from "./realtimeStats.js";
import { auditNow } from "../middleware/rbac.js";
import { formSnapshot } from "../utils/auditTarget.js";

/**
 * Control de acceso por rol (rediseño RBAC).
 *
 * - super_admin: solo lectura de formularios. Nunca escribe. Su superficie
 *   vive en `admin.controller` (listPublicFormsScoped): el listado y el
 *   agregado aceptan `visibility` (públicos y privados publicados). Para
 *   formularios privados individuales sigue vetado: `canViewForm` y
 *   `canSeeStats` lo mantienen fuera de ver/descargar/estadísticas puntuales.
 * - entity_admin: autoridad total sobre los formularios de SU entidad
 *   (públicos y privados), incluidas estadísticas.
 * - form_creator: ve y modifica TODOS los formularios de SU entidad (los de
 *   cualquier compañero gestor) más los suyos propios, sin estadísticas.
 *   Eliminar es solo del autor (`canDeleteForm`), para cualquier rol.
 * - legacy (role NULL, cuentas previas): conserva su comportamiento
 *   histórico (sus formularios + estadísticas).
 *
 * `actorOrId` acepta el objeto usuario (`req.user`, con role/entityId) o un
 * id plano (llamadas internas históricas → camino legacy).
 */
function asActor(actorOrId) {
  if (!actorOrId) return { _id: null, role: null, entityId: null, isGuest: false };
  if (typeof actorOrId === "string") return { _id: actorOrId, role: null, entityId: null, isGuest: false };
  return {
    _id: actorOrId._id,
    role: actorOrId.role ?? null,
    entityId: actorOrId.entityId ?? null,
    isGuest: actorOrId.isGuest === true,
  };
}

export { asActor };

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

async function getOwnedForm(formId, actorOrId) {
  const actor = asActor(actorOrId);
  const form = await formRepo.findFormById(formId);
  if (!form) throw ApiError.notFound("Form not found");
  if (!canViewForm(actor, form)) {
    throw ApiError.forbidden("You do not have access to this form");
  }
  return form;
}

/** Escritura: misma visibilidad + veto explícito al super_admin. */
async function getWritableForm(formId, actorOrId) {
  const actor = asActor(actorOrId);
  const form = await formRepo.findFormById(formId);
  if (!form) throw ApiError.notFound("Form not found");
  if (!canWriteForm(actor, form)) {
    throw ApiError.forbidden(
      actor.role === "super_admin"
        ? "El super_admin no gestiona formularios"
        : "You do not have access to this form",
    );
  }
  return form;
}

/** Estadísticas: el creador no entra aquí (ni ver ni exportar). */
export async function getStatsForm(formId, actorOrId) {
  const form = await formRepo.findFormById(formId);
  if (!form) throw ApiError.notFound("Form not found");
  if (!canSeeStats(actorOrId, form)) {
    throw ApiError.forbidden("No tienes acceso a las estadísticas");
  }
  return form;
}

export async function listForms(userId, opts = {}) {
  return formRepo.listFormsByOwner(userId, opts);
}

export async function listFormsScoped(actorOrId, opts = {}) {
  return formRepo.listFormsScoped(asActor(actorOrId), opts);
}

export async function listGuestForms(opts = {}) {
  return formRepo.listPublishedForGuests(opts);
}

/* El dueño es OBLIGATORIO y va antes que el filtro. Antes esta función no
   filtraba por dueño y el endpoint que la llama devolvía los formularios
   publicados de TODOS los usuarios de la plataforma. En un despliegue de un
   centro de gobierno eso es una fuga de datos entre cuentas, no un detalle. */
export async function listPublicForms(actorOrId, opts = {}) {
  // Superficie autenticada del panel: publicados del scope (entidad o propios).
  return formRepo.listFormsScoped(asActor(actorOrId), { ...opts, filter: "published" });
}

export async function getFormById(formId, actorOrId) {
  return getOwnedForm(formId, actorOrId);
}

export async function getPublicForm(slug) {
  const form = await formRepo.findPublishedBySlug(slug);
  if (!form) throw ApiError.notFound("This form is not available");
  try {
    return await ensureFormI18n(form, { persist: true });
  } catch {
    return form;
  }
}

/**
 * Detalle para invitados (sin sesión). Lo público entrega todo; lo privado
 * solo metadatos + `requiresAuth: true` (las preguntas no salen sin IDP),
 * salvo que llegue un encuestado identificado y válido para ESA misma URL de
 * formulario (`respondent.slug === slug`): entonces se entrega el formulario
 * completo, ya que la firma/vigencia del `rid` la validó `attachRespondent`.
 */
export async function getGuestFormDetail(slug, respondent = null) {
  const form = await getPublicForm(slug);
  if (form.visibility === "private") {
    const verified = Boolean(respondent?.sub) && respondent.slug === slug;
    if (!verified) {
      return {
        _id: form._id,
        title: form.title,
        description: form.description,
        theme: form.theme,
        slug: form.slug,
        visibility: form.visibility,
        entityId: form.entityId,
        entityName: form.entityName || null,
        requiresAuth: true,
        questions: [],
        settings: { ...(form.settings || {}), logo: form.settings?.logo || "" },
        responseCount: form.responseCount,
      };
    }
    return { ...form, requiresAuth: false };
  }
  return { ...form, requiresAuth: false };
}


/**
 * Avisa a las estadísticas que un formulario cambió de alcance (vista nueva,
 * publicar/despublicar, archivar, visibilidad, borrado, duplicado). Sin esto
 * las páginas agregadas solo se enteraban al recargar o al llegar una
 * respuesta: el toggle de visibilidad no movía los KPI hasta el F5.
 * `form` puede ser el mapeado de `form.repo` o el retorno parcial de
 * `incrementViews` (`_id`/`entityId` según el caso).
 */
export function emitFormStatsChanged(form) {
  if (!form) return;
  const formId = form._id ? String(form._id) : undefined;
  try {
    emitStatsUpdated({
      formId,
      entityId: form.entityId ? String(form.entityId) : undefined,
      timestamp: new Date().toISOString(),
      isPublic: isPublicStatsForm(form),
    });
  } catch {}
}

export async function registerView(slug) {
  const form = await formRepo.incrementViews(slug);
  if (form) emitFormStatsChanged(form);
  else if (isPublicStatsForm(form)) {
    emitPublicStatsUpdated(new Date().toISOString());
  }
}

function resolveEntityForCreate(actor, payload) {
  // entity_admin y form_creator crean siempre dentro de su entidad.
  if (actor.role === "entity_admin" || actor.role === "form_creator") {
    return actor.entityId || null;
  }
  return payload.entityId || null;
}

/* Tres estados de visibilidad. Cualquier valor desconocido cae a "public" para
   que un payload manipulado no invente un cuarto estado. */
const RESTRICTED_VISIBILITIES = ["private", "unlisted"];

function normalizeVisibility(value) {
  return value === "private" || value === "unlisted" ? value : "public";
}

function restrictedEntityError(visibility) {
  return visibility === "unlisted"
    ? "Un formulario privado debe pertenecer a una entidad"
    : "Un formulario restringido debe pertenecer a una entidad";
}

function auditFormMutation(client, actor, action, form, details = {}, options = {}) {
  return auditNow(
    { user: actor, headers: {} },
    action,
    {
      entityType: "form",
      entityId: form._id,
      ...formSnapshot(form),
      ...details,
    },
    { client, ip: options.ip, userAgent: options.userAgent },
  );
}

export async function createForm(actorOrId, payload = {}, options = {}) {
  const actor = asActor(actorOrId);

  if (actor.role === "super_admin") {
    throw ApiError.forbidden("El super_admin no gestiona formularios");
  }
  const visibility = normalizeVisibility(payload.visibility);
  const entityId = resolveEntityForCreate(actor, payload);
  // Regla obligatoria: lo privado y lo restringido nacen atados a una
  // entidad registrada (ahí viven los gestores que reparten el enlace).
  if (RESTRICTED_VISIBILITIES.includes(visibility) && !entityId) {
    throw ApiError.badRequest(restrictedEntityError(visibility));
  }
  const { notify = true, ...formPayload } = payload;
  const creationSource = formPayload.creationSource || "blank";
  const form = await withTransaction(async (client) => {
    const created = await formRepo.createForm(actor._id, {
      ...formPayload,
      visibility,
      entityId,
    }, client);
    if (notify) await notificationRepo.createFormCreatedNotification(actor._id, created, client);

    const action = creationSource === "template" ? "form.create_from_template" : "form.create";
    await auditFormMutation(client, actor, action, created, {
      creationSource,
    }, options);
    return created;
  });

  emitFormStatsChanged(form);
  return form;
}

export async function updateForm(formId, actorOrId, updates, options = {}) {
  const current = await getWritableForm(formId, actorOrId);

  const allowed = [
    "title",
    "description",
    "theme",
    "questions",
    "questionsI18n",
    "settings",
    "isFavorite",
    "isArchived",
    "entityId",
    "categoryId",
    "visibility",
  ];
  const patch = {};
  for (const key of allowed) {
    if (key in updates) patch[key] = updates[key];
  }
  patch.updatedBy = asActor(actorOrId)._id;
  if ("visibility" in patch) patch.visibility = normalizeVisibility(patch.visibility);
  if (
    RESTRICTED_VISIBILITIES.includes(patch.visibility) &&
    !(patch.entityId || current.entityId)
  ) {
    throw ApiError.badRequest(restrictedEntityError(patch.visibility));
  }
  const actor = asActor(actorOrId);
  const form = await withTransaction(async (client) => {
    const updated = await formRepo.updateForm(formId, patch, client);
    await auditFormMutation(client, actor, "form.update", updated, {}, options);
    if (["ai", "blank"].includes(current.creationSource)) {
      await notificationRepo.createFormCreatedNotification(current.owner, updated, client);
    }
    return updated;
  });
  if ("isArchived" in patch || "visibility" in patch || "isFavorite" in patch) {
    emitFormStatsChanged(form);
  }
  return form;
}

/**
 * Cambia SOLO la visibilidad, con las mismas reglas que `updateForm` pero en un
 * endpoint dedicado y auditable (`PATCH /forms/:id/visibility`). Devuelve el
 * estado anterior y el nuevo para que el controlador registre el cambio; sin
 * cambio real no escribe y `from === to`.
 */
export async function setVisibility(formId, actorOrId, value, options = {}) {
  const current = await getWritableForm(formId, actorOrId);
  const visibility = normalizeVisibility(value);
  if (RESTRICTED_VISIBILITIES.includes(visibility) && !current.entityId) {
    throw ApiError.badRequest(restrictedEntityError(visibility));
  }
  if (visibility === current.visibility) {
    return { form: current, from: current.visibility, to: visibility };
  }
  const actor = asActor(actorOrId);
  const form = await withTransaction(async (client) => {
    const updated = await formRepo.updateForm(formId, {
      visibility,
      updatedBy: actor._id,
    }, client);
    await auditFormMutation(client, actor, "form.visibility.changed", updated, {
      from: current.visibility,
      to: visibility,
    }, options);
    return updated;
  });
  emitFormStatsChanged(form);
  return { form, from: current.visibility, to: visibility };
}

/**
 * Guarda el logo subido de un formulario.
 *
 * Reutiliza `getOwnedForm`, o sea que un usuario no puede tocar el logo de un
 * formulario ajeno ni aunque conozca el id. El buffer y el nombre original los
 * pasa el controlador (multer ya los dejó en `req.file`).
 *
 * El archivo va a `public/form-logos/<id de formulario>.<ext>`: un archivo por
 * formulario, con nombre derivado del id y no del nombre que envía el cliente,
 * para que nadie pueda escribir fuera de ese directorio ni elegir extensión
 * arbitraria. Al volver a subir uno nuevo se sobreescribe, que es lo que se
 * espera de un logo.
 */
/* Una extensión derivada de un MIME desconocido tiene que quedar SIEMPRE en un
   solo segmento de nombre: sin barras, sin `..`, sin nada que una ruta pueda
   interpretar. Un Content-Type como `image/../../x` produciría `image....x` con
   una limpieza normal; aquí se queda en un identificador corto y sin puntos. */
function safeExtension(derived) {
  const cleaned = String(derived || "").replace(/[^a-z0-9]/gi, "");
  if (!cleaned) return EXT_POR_DEFECTO[0];
  return `.${cleaned.slice(0, 10).toLowerCase()}`;
}

const LOGO_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "public",
  "form-logos",
);

/* Extensiones de reserva para los `image/*` que no están en el mapa.
   Se guardan siempre bajo el nombre `<id de formulario>.<ext>`, así que el
   cliente nunca decide dónde se escribe: como mucho elige una de estas
   cuatro, y todas son inertes. */
const EXT_POR_DEFECTO = [".img", ".bin", ".dat", ".raw"];

/* Extensión -> la que realmente se escribe en disco.

   El mapa va al revés de lo intuitivo a propósito. La extensión la saca el
   SERVIDOR a partir del `mimetype` declarado, no del nombre que envía el
   cliente: un nombre manipulado (`logo.svg.html`) no decide nada, y el
   `Content-Type` que sale servido sale de la extensión, así que mandan los dos.

   `.jpeg` y `.jfif` se guardan como `.jpg` porque son el mismo formato y
   tener dos archivos por formulario solo duplicaría el borrado. */
const EXT_POR_MIME = new Map(
  Object.entries({
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/pjpeg": ".jpg",
    "image/png": ".png",
    "image/x-png": ".png",
    "image/apng": ".png",
    "image/gif": ".gif",
    "image/webp": ".webp",
    "image/svg+xml": ".svg",
    "image/avif": ".avif",
    "image/bmp": ".bmp",
    "image/x-ms-bmp": ".bmp",
    "image/tiff": ".tiff",
    "image/heic": ".heic",
    "image/heif": ".heif",
    "image/x-icon": ".ico",
    "image/vnd.microsoft.icon": ".ico",
  }),
);

/**
 * Decide la extensión del archivo a partir de lo que declara el navegador.
 *
 * Se acepta CUALQUIER `image/*` (gif animado, avif, bmp, heic, svg…), como se
 * pidió. La primera puerta es el prefijo `image/`: un PDF o un .exe se
 * rechazan. Y la segunda es el mapa: si el navegador declara una imagen con un
 * `Content-Type` que no reconocemos —cosa normal con formatos raros—, NO se
 * rechaza la subida, se le da una extensión neutra. El `<img>` la seguirá
 * mostrando igual porque decide por los bytes, no por el nombre.
 */
export function extensionFor(mimetype) {
  const type = String(mimetype || "").split(";")[0].trim().toLowerCase();
  if (!type.startsWith("image/")) return null;
  if (EXT_POR_MIME.has(type)) return EXT_POR_MIME.get(type);
  // `image/` a secas o un sub-tipo rarísimo: extensión neutra, no rechazo.
  return safeExtension(type.slice("image/".length));
}

function localLogoPath(formId, logoUrl) {
  if (!logoUrl?.startsWith("/form-logos/")) return null;
  const extension = path.extname(path.basename(logoUrl.split("?")[0]));
  return extension ? path.join(LOGO_DIR, `${formId}${extension}`) : null;
}

async function removeLogoFileAfterCommit(filePath) {
  if (!filePath) return;
  try {
    await fs.rm(filePath, { force: true });
  } catch (error) {
    console.error(`[form.logo] could not remove committed logo file ${filePath}`, error);
  }
}

export async function setFormLogo(formId, actorOrId, { buffer, mimetype }, options = {}) {
  const current = await getWritableForm(formId, actorOrId);

  if (!buffer || !buffer.length) {
    throw ApiError.badRequest("No se recibio ningun archivo.");
  }
  if (buffer.length > 4 * 1024 * 1024) {
    throw ApiError.badRequest("El archivo no puede superar 4 MB.");
  }

  const ext = extensionFor(mimetype);
  if (!ext) {
    throw ApiError.badRequest("El archivo no es una imagen.");
  }

  await fs.mkdir(LOGO_DIR, { recursive: true });
  const filePath = path.join(LOGO_DIR, `${formId}${ext}`);
  const tempPath = `${filePath}.${randomUUID()}.tmp`;
  const backupPath = `${filePath}.${randomUUID()}.bak`;
  let hasBackup = false;
  let installed = false;
  let updated;

  try {
    await fs.writeFile(tempPath, buffer);
    try {
      await fs.rename(filePath, backupPath);
      hasBackup = true;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    await fs.rename(tempPath, filePath);
    installed = true;

    const version = Date.now();
    const actor = asActor(actorOrId);
    updated = await withTransaction(async (client) => {
      const form = await formRepo.updateFormLogo(
        formId,
        `/form-logos/${formId}${ext}?v=${version}`,
        actor._id,
        client,
      );
      await auditFormMutation(client, actor, "form.logo.update", form, {}, options);
      return form;
    });
  } catch (error) {
    try {
      if (installed) await fs.rm(filePath, { force: true });
      if (hasBackup) await fs.rename(backupPath, filePath);
      await fs.rm(tempPath, { force: true });
    } catch (cleanupError) {
      throw new AggregateError(
        [error, cleanupError],
        "Form logo update failed and its file could not be restored",
      );
    }
    throw error;
  }

  if (hasBackup) await removeLogoFileAfterCommit(backupPath);
  const oldFilePath = localLogoPath(formId, current.settings?.logo);
  if (oldFilePath && oldFilePath !== filePath) await removeLogoFileAfterCommit(oldFilePath);
  return updated;
}

/** Quita el logo del formulario y borra el archivo del disco. */
export async function clearFormLogo(formId, actorOrId, options = {}) {
  const form = await getWritableForm(formId, actorOrId);

  const previous = form.settings?.logo || "";
  if (!previous) return form;

  const actor = asActor(actorOrId);
  const updated = await withTransaction(async (client) => {
    const cleared = await formRepo.updateFormLogo(formId, "", actor._id, client);
    await auditFormMutation(client, actor, "form.logo.delete", cleared, {}, options);
    return cleared;
  });
  await removeLogoFileAfterCommit(localLogoPath(formId, previous));
  return updated;
}

export async function setPublishState(formId, actorOrId, shouldPublish, options = {}) {
  const form = await getWritableForm(formId, actorOrId);

  if (shouldPublish && form.questions.length === 0) {
    throw ApiError.badRequest("Add at least one question before publishing");
  }

  let questionsI18n = form.questionsI18n ?? null;
  let questions = form.questions;
  if (shouldPublish) {
    try {
      const enriched = await ensureFormI18n(form, { persist: false });
      questionsI18n = enriched.questions_i18n ?? questionsI18n;
      questions = enriched.questions ?? questions;
    } catch {
      // fallback: publish without blocking on translation failure
    }
  }

  const actor = asActor(actorOrId);
  const updated = await withTransaction(async (client) => {
    const form = await formRepo.updateForm(formId, {
      status: shouldPublish ? "published" : "draft",
      publishedAt: shouldPublish ? new Date() : null,
      updatedBy: actor._id,
      ...(shouldPublish ? { questionsI18n, questions } : {}),
    }, client);
    await auditFormMutation(client, actor, "form.publish", form, {
      published: Boolean(shouldPublish),
      status: form.status,
    }, options);
    return form;
  });
  emitFormStatsChanged(updated);
  return updated;
}

export async function duplicateForm(formId, actorOrId, options = {}) {
  const actor = asActor(actorOrId);
  const form = await getWritableForm(formId, actor);
  const copy = await withTransaction(async (client) => {
    const duplicated = await formRepo.createForm(actor._id, {
      title: `${form.title} (Copy)`,
      description: form.description,
      theme: form.theme,
      questions: form.questions,
      settings: form.settings,
      status: "draft",
      entityId: form.entityId,
      categoryId: form.categoryId,
      visibility: form.visibility,
    }, client);
    await auditFormMutation(client, actor, "form.duplicate", duplicated, {
      sourceFormId: form._id,
    }, options);
    return duplicated;
  });
  emitFormStatsChanged(copy);
  return copy;
}

export async function deleteForm(formId, actorOrId, options = {}) {
  const actor = asActor(actorOrId);
  const current = await formRepo.findFormById(formId);
  if (!current) throw ApiError.notFound("Form not found");
  if (actor.role === "super_admin") {
    throw ApiError.forbidden("El super_admin no gestiona formularios");
  }
  // Poder modificar (compañero de entidad, administrador de la entidad) NO
  // es poder eliminar: solo el autor borra su formulario.
  if (!canDeleteForm(actor, current)) {
    throw ApiError.forbidden("Solo el autor del formulario puede eliminarlo");
  }
  await withTransaction(async (client) => {
    await formRepo.deleteForm(formId, client);
    await auditFormMutation(client, actor, "form.delete", current, {}, options);
  });
  emitFormStatsChanged(current);
}

export { getOwnedForm };