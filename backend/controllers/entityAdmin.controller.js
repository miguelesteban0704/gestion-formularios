import { z } from "zod";
import { withTransaction } from "../config/db.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";
import { ApiError } from "../utils/ApiError.js";
import { hashPassword, generateTempPassword } from "../utils/password.js";
import { isMailConfigured } from "../services/mail.service.js";
import { sendWelcomeForNewUser, resendWelcomeEmail, tempPasswordExpiry, isCredentialVariant } from "../services/welcome.service.js";
import * as userRepo from "../repositories/user.repo.js";
import * as sessionRepo from "../repositories/session.repo.js";
import * as accessUrlRepo from "../repositories/accessUrl.repo.js";
import * as entityRepo from "../repositories/entity.repo.js";
import * as formRepo from "../repositories/form.repo.js";
import { assertAccessUrlFor, ensureAccessUrl } from "../services/accessUrl.service.js";
import { getFormAnalytics } from "../services/analytics.service.js";
import { randomAccessSlug, sealAccessContext } from "../utils/urlCrypto.js";
import { ROLES, auditNow } from "../middleware/rbac.js";
import { accessUrlSnapshot, userSnapshot } from "../utils/auditTarget.js";
import { auditChangesFor } from "../utils/auditChanges.js";

/**
 * Panel del `entity_admin` (Gestión de Entidad).
 *
 * Regla de oro: TODO se acota a `req.user.entityId`. El `entityId` nunca se
 * toma del body/query; una cuenta jamás puede leer ni tocar recursos de otra
 * entidad, aunque conozca su id (evita IDOR). Nunca se gestiona `super_admin`.
 * El router ya exige `protect + requireRole("entity_admin") + requireEntityMember`.
 */

function requireEntity(req) {
  if (!req.user?.entityId) throw ApiError.forbidden("Tu cuenta no tiene entidad asignada");
  return req.user.entityId;
}

/** Busca un usuario del propio ente; un id ajeno o un super_admin dan 404. */
async function findEntityUser(req, id) {
  const target = await userRepo.findUserById(id);
  const sameEntity = (target?.entityId || null) === (req.user.entityId || null);
  if (!target || target.role === ROLES.SUPER || !sameEntity) {
    throw ApiError.notFound("Usuario no encontrado");
  }
  return target;
}

// ── Usuarios de la entidad ──────────────────────────────────────────────────
export const listUsers = asyncHandler(async (req, res) => {
  const entityId = requireEntity(req);
  const { search = "", role = "", from = "", to = "" } = req.query;
  // El filtro por entidad es forzado por el servidor, no opcional.
  let users = await userRepo.listUsers({ search, role, entityId });
  users = users.filter((u) => u.role !== ROLES.SUPER);
  if (from) users = users.filter((u) => new Date(u.createdAt) >= new Date(from));
  if (to) users = users.filter((u) => new Date(u.createdAt) <= new Date(to));
  sendSuccess(res, { data: { users, count: users.length } });
});

const createUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(160),
  username: z.string().trim().min(3).max(40).regex(/^[a-z0-9._-]+$/).optional().nullable(),
  // Opcional: el modal «Nuevo creador» no pide contraseña, las credenciales
  // llegan en el correo de bienvenida. Si no viene, el servidor genera una
  // temporal (la misma que se hashea y la que viaja al correo en variante B).
  password: z.string().min(8).max(128).optional(),
  accessUrlId: z.string().uuid().optional(),
  // Idioma del correo de bienvenida (ES por defecto).
  language: z.enum(["es", "en"]).optional().default("es"),
});

export const createUser = asyncHandler(async (req, res) => {
  const entityId = requireEntity(req);
  const data = createUserSchema.parse(req.body);
  // Solo creadores de formularios de SU entidad: nunca entity_admin (uno por
  // entidad, ya ocupado por quien crea) ni super_admin.
  const role = ROLES.CREATOR;
  const existing = await userRepo.findUserWithSecret(data.email);
  if (existing) throw ApiError.conflict("Ese correo ya está registrado");
  const initialPassword = data.password || generateTempPassword();
  let created;
  try {
    created = await withTransaction(async (client) => {
      let accessUrl;
      let createdAccessUrl = false;
      if (data.accessUrlId) {
        accessUrl = await assertAccessUrlFor(
          { accessUrlId: data.accessUrlId, entityId, role },
          client,
        );
      } else {
        try {
          accessUrl = await ensureAccessUrl({ entityId, role, createdBy: req.user._id }, client);
          createdAccessUrl = true;
        } catch (error) {
          const canonical = error.details?.existingUrl;
          const canReuse = error.details?.code === "access_url_exists" &&
            canonical?.isActive &&
            canonical.entityId === entityId &&
            canonical.role === role;
          if (!canReuse) throw error;
          accessUrl = canonical;
        }
      }

      if (createdAccessUrl) {
        await auditNow(req, "access_url.create", {
          entityType: "access_url",
          entityId: accessUrl._id,
          ...accessUrlSnapshot(accessUrl),
          scopeEntityId: entityId,
          role,
        }, { client });
      }

      const user = await userRepo.createLocalUser({
        name: data.name,
        email: data.email,
        username: data.username || null,
        passwordHash: await hashPassword(initialPassword),
        role,
        entityId,
        accessUrlId: accessUrl._id,
        // Variante B: la cuenta nace obligada a cambiar la contraseña temporal.
        mustChangePassword: isCredentialVariant(),
        tempPasswordExpiresAt: isCredentialVariant() ? tempPasswordExpiry() : null,
      }, client);
      await auditNow(req, "user.create", {
        entityType: "user",
        entityId: user._id,
        ...userSnapshot(user),
        scopeEntityId: entityId,
        role,
        accessUrlId: accessUrl._id,
        accessUrlSlug: accessUrl.slug,
      }, { client });
      return { user, accessUrl };
    });
  } catch (error) {
    if (error.code === "23505") throw ApiError.conflict("Ese correo o usuario ya está registrado");
    throw error;
  }
  const { user, accessUrl } = created;
  // Correo de bienvenida (variante A: enlace de activación; B: credenciales
  // temporales). Best-effort: un fallo de correo no aborta el alta, pero el
  // resultado se devuelve y se audita para que el panel pueda avisar.
  let mail = { sent: false, reason: "disabled", to: user.email };
  if (isMailConfigured()) {
    const entity = await entityRepo.findEntityById(entityId);
    mail = await sendWelcomeForNewUser({
      user,
      entityName: entity?.name,
      accessSlug: accessUrl.slug,
      role,
      password: initialPassword,
      language: data.language,
    });
    if (mail.preview) {
      console.log(`[entity-admin] correo de bienvenida enviado · preview: ${mail.preview}`);
    }
    if (mail.sent) {
      await auditNow(req, "user.create.email_sent", {
        entityType: "user",
        entityId: user._id,
        ...userSnapshot(user),
        scopeEntityId: entityId,
      });
    } else {
      await auditNow(req, "user.create.email_failed", {
        entityType: "user",
        entityId: user._id,
        ...userSnapshot(user),
        scopeEntityId: entityId,
        reason: mail.reason,
      });
    }
  }
  sendSuccess(res, { statusCode: 201, message: "Usuario creado", data: { user, mail } });
});

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  isActive: z.boolean().optional(),
  accessUrlId: z.string().uuid().nullable().optional(),
  email: z.string().trim().toLowerCase().email().max(160).optional(),
  username: z.string().trim().min(3).max(40).regex(/^[a-z0-9._-]+$/).nullable().optional(),
  password: z.string().min(8).max(128).optional(),
});

export const updateUser = asyncHandler(async (req, res) => {
  const entityId = requireEntity(req);
  const target = await findEntityUser(req, req.params.id);
  const data = updateUserSchema.parse(req.body);
  // Nunca se cambia rol ni entidad desde este panel: la URL de acceso, si
  // cambia, debe seguir siendo de esta entidad y del rol creador.
  if (data.accessUrlId && data.accessUrlId !== target.accessUrlId) {
    await assertAccessUrlFor({ accessUrlId: data.accessUrlId, entityId, role: ROLES.CREATOR });
  }
  // Unicidad de correo/usuario si tocan identidad (mismo probe que el alta).
  if (data.email || data.username) {
    const probe = await userRepo.findUserWithSecret(data.email || data.username);
    if (probe && probe._id !== target._id) {
      throw ApiError.conflict("Ese correo o usuario ya está registrado");
    }
  }
  if (data.password) {
    if (data.password.length < 8) throw ApiError.badRequest("La contraseña debe tener al menos 8 caracteres");
    data.passwordHash = await hashPassword(data.password);
    delete data.password;
  }
  const auditData = { ...data };
  delete auditData.passwordHash;
  const user = await withTransaction(async (client) => {
    const updated = await userRepo.adminUpdateUser(target._id, {
      name: data.name,
      accessUrlId: data.accessUrlId,
      isActive: data.isActive,
      email: data.email,
      username: data.username === undefined ? undefined : data.username,
      ...(data.passwordHash ? { passwordHash: data.passwordHash } : {}),
    }, client);
    const deactivated = data.isActive === false;
    const credentialsChanged = Boolean(data.passwordHash);
    if (deactivated || credentialsChanged) {
      await sessionRepo.deactivateAllByUser(target._id, client);
      await auditNow(req, "session.revoked", {
        entityType: "user",
        entityId: target._id,
        ...userSnapshot(target),
        reason: deactivated ? "entity_admin" : "credentials",
      }, { client });
    }
    const changes = auditChangesFor("user", target, updated);
    await auditNow(req, "user.update", {
      entityType: "user",
      entityId: updated._id,
      scopeEntityId: entityId,
      ...(changes ? { changes } : auditData),
      ...userSnapshot(updated),
    }, { client });
    return updated;
  });
  sendSuccess(res, { message: "Usuario actualizado", data: { user } });
});

export const removeUser = asyncHandler(async (req, res) => {
  const entityId = requireEntity(req);
  const target = await findEntityUser(req, req.params.id);
  if (target._id === req.user._id) throw ApiError.forbidden("No puedes eliminarte a ti mismo");
  // Snapshot ANTES de borrar: después del DELETE ya no hay fila que resolver
  // y el registro solo podría mostrar el UUID del usuario eliminado.
  const snapshot = userSnapshot(target);
  await withTransaction(async (client) => {
    await userRepo.deleteUser(target._id, client);
    await auditNow(req, "user.delete", {
      entityType: "user",
      entityId: target._id,
      ...snapshot,
      scopeEntityId: entityId,
    }, { client });
  });
  sendSuccess(res, { message: "Usuario eliminado" });
});

// Reenvía el correo de bienvenida/activación a un creador de SU entidad.
// Variante A: token nuevo; variante B: contraseña temporal nueva. Best-effort.
export const resendWelcome = asyncHandler(async (req, res) => {
  const entityId = requireEntity(req);
  const target = await findEntityUser(req, req.params.id);
  const { language } = z
    .object({ language: z.enum(["es", "en"]).optional().default("es") })
    .parse(req.body || {});
  let mail = { sent: false, reason: "disabled", to: target.email };
  if (isMailConfigured()) {
    mail = await resendWelcomeEmail({ user: target, language });
    if (mail.preview) console.log(`[entity-admin] correo reenviado · preview: ${mail.preview}`);
    await auditNow(req, mail.sent ? "user.welcome.resend" : "user.welcome.resend_failed", {
      entityType: "user",
      entityId: target._id,
      ...userSnapshot(target),
      scopeEntityId: entityId,
      reason: mail.reason,
    });
  }
  sendSuccess(res, {
    message: mail.sent ? "Correo reenviado" : "No se pudo enviar el correo",
    data: { mail },
  });
});

// ── Formularios de la entidad ───────────────────────────────────────────────
export const listForms = asyncHandler(async (req, res) => {
  const entityId = requireEntity(req);
  const {
    search = "",
    status = "",
    ownerId = "",
    visibility = "",
    from = "",
    to = "",
    includeArchived = "true",
  } = req.query;
  const forms = await formRepo.listFormsByEntity(entityId, {
    includeArchived: includeArchived !== "false",
    search,
    status,
    ownerId,
    visibility,
    from,
    to,
  });
  sendSuccess(res, { data: { forms, count: forms.length } });
});

export const formStats = asyncHandler(async (req, res) => {
  requireEntity(req);
  // getFormAnalytics veta lo que no es de la entidad del actor.
  const analytics = await getFormAnalytics(req.params.id, req.user);
  sendSuccess(res, { data: { analytics } });
});

// ── URLs canónicas de acceso para los creadores de la entidad ──────────────
export const listAccessUrls = asyncHandler(async (req, res) => {
  const entityId = requireEntity(req);
  // Devuelve también inactivas para conservar la selección existente al editar;
  // AccessUrlField solo permite elegir alternativas activas.
  const urls = await accessUrlRepo.listAccessUrls({ entityId, role: ROLES.CREATOR });
  sendSuccess(res, { data: { urls, count: urls.length } });
});

// ── URL canónica de acceso para los creadores de SU entidad ────────────────
export const createAccessUrl = asyncHandler(async (req, res) => {
  const entityId = requireEntity(req);
  const url = await withTransaction(async (client) => {
    const created = await ensureAccessUrl({
      entityId,
      role: ROLES.CREATOR,
      createdBy: req.user._id,
    }, client);
    await auditNow(req, "access_url.create", {
      entityType: "access_url",
      entityId: created._id,
      ...accessUrlSnapshot(created),
      scopeEntityId: entityId,
      role: ROLES.CREATOR,
    }, { client });
    return created;
  });
  sendSuccess(res, { statusCode: 201, message: "URL de acceso generada", data: { url } });
});

export const regenerateAccessUrl = asyncHandler(async (req, res) => {
  const entityId = requireEntity(req);
  const url = await withTransaction(async (client) => {
    const current = await accessUrlRepo.findAccessUrlById(req.params.id, client);
    if (!current || current.entityId !== entityId || current.role !== ROLES.CREATOR) {
      throw ApiError.notFound("URL de acceso no encontrada");
    }

    const slug = randomAccessSlug();
    const context = sealAccessContext({
      entityId,
      entityCode: current.entityCode,
      role: ROLES.CREATOR,
      slug,
    });
    const updated = await accessUrlRepo.updateAccessUrl(current._id, {
      slug,
      context,
      isActive: true,
    }, client);
    if (!updated) throw ApiError.notFound("URL de acceso no encontrada");

    const changes = auditChangesFor("access_url", current, updated);
    await auditNow(req, "access_url.regenerate", {
      entityType: "access_url",
      entityId: updated._id,
      ...accessUrlSnapshot(current),
      scopeEntityId: entityId,
      newAccessUrlSlug: updated.slug,
      ...(changes ? { changes } : {}),
    }, { client });
    return updated;
  });
  sendSuccess(res, { message: "URL regenerada", data: { url } });
});
