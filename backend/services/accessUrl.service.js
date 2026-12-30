import { ApiError } from "../utils/ApiError.js";
import { openAccessContext, randomAccessSlug, sealAccessContext } from "../utils/urlCrypto.js";
import * as accessUrlRepo from "../repositories/accessUrl.repo.js";
import * as entityRepo from "../repositories/entity.repo.js";
import * as userRepo from "../repositories/user.repo.js";
import { ROLES } from "../middleware/rbac.js";
import { LOGIN_PORTAL_SLUG } from "../utils/bootstrap.js";

export { registerUse } from "../repositories/accessUrl.repo.js";

export async function resolveActiveAccessUrl(slug, suppliedContext) {
  const row = await accessUrlRepo.findAccessUrlBySlug(slug);
  if (!row || !row.isActive) {
    // Portal fijo del super_admin: siempre /gestion-de-formularios-loginadmin
    if (slug === LOGIN_PORTAL_SLUG) {
      return {
        id: "portal-super-admin",
        slug: slug,
        role: "super_admin",
        entityId: null,
        entityCode: null,
        isActive: true,
      };
    }
    throw ApiError.notFound("URL de acceso no válida");
  }

  const context = openAccessContext(suppliedContext || row.context);
  if (
    !context ||
    context.s !== row.slug ||
    context.r !== row.role ||
    (context.eid || null) !== (row.entityId || null) ||
    (context.e || null) !== (row.entityCode || null)
  ) {
    throw ApiError.unauthorized("Contexto de acceso inválido");
  }

  return row;
}

export async function assertAccessUrlFor({ accessUrlId, entityId, role }, client) {
  const url = accessUrlId ? await accessUrlRepo.findAccessUrlById(accessUrlId, client) : null;
  if (!url || !url.isActive) throw ApiError.badRequest("La URL de acceso no existe o está inactiva");
  if (url.role !== role) throw ApiError.badRequest("La URL de acceso no corresponde al rol seleccionado");
  if ((url.entityId || null) !== (entityId || null)) {
    throw ApiError.badRequest("La URL de acceso no corresponde a la entidad seleccionada");
  }
  return url;
}

function existingAccessUrlConflict(existingUrl) {
  return ApiError.conflict("Ya existe una URL de acceso para esta entidad y rol", {
    code: "access_url_exists",
    existingUrl,
    isActive: existingUrl.isActive,
  });
}

export async function ensureAccessUrl({ entityId, role, createdBy }, client) {
  const existing = await accessUrlRepo.findAccessUrlByEntityAndRole(entityId, role, client);
  if (existing) throw existingAccessUrlConflict(existing);

  const entity = await entityRepo.findEntityById(entityId, client);
  if (!entity || !entity.isActive) throw ApiError.badRequest("Entidad no válida");

  const slug = randomAccessSlug();
  const context = sealAccessContext({ entityId: entity._id, entityCode: entity.code, role, slug });
  const url = await accessUrlRepo.insertAccessUrlIfAbsent({
    entityId: entity._id,
    role,
    slug,
    context,
    createdBy,
  }, client);
  if (url) return url;

  const canonical = await accessUrlRepo.findAccessUrlByEntityAndRole(entityId, role, client);
  if (!canonical) throw ApiError.internal("No se pudo recuperar la URL de acceso canónica");
  throw existingAccessUrlConflict(canonical);
}

export async function getAccessUrlContext(slug, suppliedContext) {
  const row = await resolveActiveAccessUrl(slug, suppliedContext);
  const entity = row.entityId ? await entityRepo.findEntityById(row.entityId) : null;
  const registrationAvailable = row.role === ROLES.ENTITY &&
    !!entity?.isActive &&
    !(await userRepo.findEntityAdminByEntity(row.entityId));

  return {
    accessUrl: row,
    data: {
      entity: entity
        ? { _id: entity._id, name: entity.name, code: entity.code }
        : null,
      role: row.role,
      slug: row.slug,
      registrationAvailable,
    },
  };
}
