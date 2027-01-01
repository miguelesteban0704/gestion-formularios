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
import { auditChangesFor } from "../utils/auditChanges.js";
import { asActor, canDeleteForm, canSeeStats, canViewForm, canWriteForm } from "../utils/formAccess.js";
import {
  extensionFor,
  rewriteFormImageFormId,
  sanitizeQuestionContents,
} from "../utils/formImages.js";
import {
  cleanupUnusedFormImages,
  copyFormImages,
  removeFormImages,
} from "./formImage.service.js";

/* Reglas RBAC compartidas con la subida de imágenes de bloque; se reexportan
   para no romper los imports históricos de este servicio. */
export { asActor, canDeleteForm, canSeeStats, canViewForm, canWriteForm, extensionFor };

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
  if ("questions" in patch) patch.questions = sanitizeQuestionContents(patch.questions);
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
    const changes = auditChangesFor("form", current, updated);
    await auditFormMutation(
      client,
      actor,
      "form.update",
      updated,
      changes ? { changes } : {},
      options,
    );
    if (["ai", "blank"].includes(current.creationSource)) {
      await notificationRepo.createFormCreatedNotification(current.owner, updated, client);
    }
    return updated;
  });
  if ("questions" in patch) await cleanupUnusedFormImages(formId, form.questions);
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
    const changes = auditChangesFor("form", current, updated);
    await auditFormMutation(client, actor, "form.visibility.changed", updated, {
      from: current.visibility,
      to: visibility,
      ...(changes ? { changes } : {}),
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
const LOGO_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "public",
  "form-logos",
);

/* La resolución de extensión (`extensionFor`) vive en `utils/formImages.js`,
   compartida con la subida de imágenes de bloque; se reexporta arriba para los
   consumidores históricos de este servicio. */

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
      const changes = auditChangesFor("form", current, form);
      await auditFormMutation(
        client,
        actor,
        "form.logo.update",
        form,
        changes ? { changes } : {},
        options,
      );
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
    const changes = auditChangesFor("form", form, cleared);
    await auditFormMutation(client, actor, "form.logo.delete", cleared, {
      ...(changes ? { changes } : {}),
    }, options);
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
    // `updatedForm` (no sombrear `form`): `form` es el estado previo del modal.
    const updatedForm = await formRepo.updateForm(formId, {
      status: shouldPublish ? "published" : "draft",
      publishedAt: shouldPublish ? new Date() : null,
      updatedBy: actor._id,
      ...(shouldPublish ? { questionsI18n, questions } : {}),
    }, client);
    const changes = auditChangesFor("form", form, updatedForm);
    await auditFormMutation(client, actor, "form.publish", updatedForm, {
      published: Boolean(shouldPublish),
      status: updatedForm.status,
      ...(changes ? { changes } : {}),
    }, options);
    return updatedForm;
  });
  emitFormStatsChanged(updated);
  return updated;
}

export async function duplicateForm(formId, actorOrId, options = {}) {
  const actor = asActor(actorOrId);
  const form = await getWritableForm(formId, actor);
  const copy = await withTransaction(async (client) => {
    let duplicated = await formRepo.createForm(actor._id, {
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
    const questions = rewriteFormImageFormId(duplicated.questions, form._id, duplicated._id);
    if (questions !== duplicated.questions) {
      duplicated = await formRepo.updateForm(duplicated._id, { questions }, client);
    }
    await auditFormMutation(client, actor, "form.duplicate", duplicated, {
      sourceFormId: form._id,
    }, options);
    return duplicated;
  });
  // Los archivos se copian fuera de la transacción: si falla el INSERT nada se
  // toca, y si falla la copia el formulario duplicado se queda sin imágenes
  // rotas porque sus URLs ya apuntan al nuevo id.
  await copyFormImages(form._id, copy._id);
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
  await removeFormImages(formId);
  emitFormStatsChanged(current);
}

export { getOwnedForm };