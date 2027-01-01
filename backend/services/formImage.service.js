import path from "node:path";
import fs from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { ApiError } from "../utils/ApiError.js";
import { asActor, canWriteForm } from "../utils/formAccess.js";
import { formSnapshot } from "../utils/auditTarget.js";
import { auditChangesFor } from "../utils/auditChanges.js";
import { auditNow } from "../middleware/rbac.js";
import * as formRepo from "../repositories/form.repo.js";
import { withTransaction } from "../config/db.js";
import {
  extensionFor,
  formImageUrl,
  MAX_FORM_IMAGE_BYTES,
  referencedFormImageFilenames,
  safeImageSegment,
  sanitizeQuestionContents,
} from "../utils/formImages.js";

export const FORM_IMAGE_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "public",
  "form-images",
);

function formDir(formId) {
  return path.join(FORM_IMAGE_DIR, String(formId));
}

async function removeAfterCommit(filePath) {
  if (!filePath) return;
  try {
    await fs.rm(filePath, { force: true });
  } catch (error) {
    console.error(`[form.image] could not remove ${filePath}`, error);
  }
}

/**
 * Guarda la imagen subida para un bloque `image` en disco y escribe su URL
 * duradera en `questions`, con las mismas reglas de propiedad y auditoría que
 * el logo del formulario (`setFormLogo`). El nombre del archivo lo decide el
 * servidor: `<formId>/<questionId>.<ext>?v=<fecha>`, con `<ext>` derivada del
 * mimetype; el cliente nunca elige ruta ni extensión.
 */
export async function setFormImage(formId, actorOrId, { buffer, mimetype, questionId }, options = {}) {
  const actor = asActor(actorOrId);
  const current = await formRepo.findFormById(formId);
  if (!current) throw ApiError.notFound("Form not found");
  if (!canWriteForm(actor, current)) {
    throw ApiError.forbidden(
      actor.role === "super_admin"
        ? "El super_admin no gestiona formularios"
        : "You do not have access to this form",
    );
  }
  if (!buffer || !buffer.length) {
    throw ApiError.badRequest("No se recibió ninguna imagen.");
  }
  if (buffer.length > MAX_FORM_IMAGE_BYTES) {
    throw ApiError.badRequest("La imagen no puede superar 8 MB.");
  }
  const ext = extensionFor(mimetype);
  if (!ext) {
    throw ApiError.badRequest("El archivo no es una imagen.");
  }

  const safeQuestionId = safeImageSegment(questionId);
  const target = (current.questions || []).find((q) => q?.id === questionId);
  if (!target || target.type !== "image" || !safeQuestionId) {
    throw ApiError.badRequest("El bloque de imagen no existe en este formulario.");
  }

  const dir = formDir(formId);
  await fs.mkdir(dir, { recursive: true });
  const filePath = path.join(dir, `${safeQuestionId}${ext}`);
  const tempPath = `${filePath}.${randomUUID()}.tmp`;
  const backupPath = `${filePath}.${randomUUID()}.bak`;
  let hasBackup = false;
  let installed = false;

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

    const content = formImageUrl(formId, safeQuestionId, ext);
    const questions = sanitizeQuestionContents(
      (current.questions || []).map((q) => (q.id === questionId ? { ...q, content } : q)),
    );
    const updated = await withTransaction(async (client) => {
      const form = await formRepo.updateForm(
        formId,
        { questions, updatedBy: actor._id },
        client,
      );
      const changes = auditChangesFor("form", { image: target.content }, { image: content });
      await auditNow(
        { user: actor, headers: {} },
        "form.image.update",
        {
          entityType: "form",
          entityId: form._id,
          ...formSnapshot(form),
          ...(changes ? { changes } : {}),
        },
        { client, ip: options.ip, userAgent: options.userAgent },
      );
      return form;
    });

    await cleanupUnusedFormImages(formId, updated.questions);
    return updated;
  } catch (error) {
    try {
      if (installed) await fs.rm(filePath, { force: true });
      if (hasBackup) await fs.rename(backupPath, filePath);
      await fs.rm(tempPath, { force: true });
    } catch (cleanupError) {
      throw new AggregateError(
        [error, cleanupError],
        "Form image upload failed and its previous file could not be restored",
      );
    }
    throw error;
  }
}

/** Borra del disco las imágenes del formulario que ya no referencia ninguna pregunta. */
export async function cleanupUnusedFormImages(formId, questions) {
  const dir = formDir(formId);
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return;
    throw error;
  }
  const keep = referencedFormImageFilenames(questions, formId);
  for (const entry of entries) {
    if (!entry.isFile() || keep.has(entry.name)) continue;
    await removeAfterCommit(path.join(dir, entry.name));
  }
}

/** Duplica el carpeta de imágenes al copiar un formulario (los URLs se reescriben aparte). */
export async function copyFormImages(fromFormId, toFormId) {
  try {
    await fs.cp(formDir(fromFormId), formDir(toFormId), { recursive: true, force: true });
  } catch (error) {
    if (error.code === "ENOENT") return;
    throw error;
  }
}

/** Elimina todas las imágenes de un formulario al borrarlo. */
export async function removeFormImages(formId) {
  await fs.rm(formDir(formId), { recursive: true, force: true });
}
