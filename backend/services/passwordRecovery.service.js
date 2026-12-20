import { ApiError } from "../utils/ApiError.js";
import { ROLES } from "../middleware/rbac.js";

function normalizedEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function sameId(left, right) {
  return left != null && right != null && String(left) === String(right);
}

function eligibleForSuperAdmin(user, configuredEmail) {
  if (!user?.passwordHash || user.isActive === false) return false;
  const expectedEmail = normalizedEmail(configuredEmail);
  const emailMatches = !expectedEmail || normalizedEmail(user.email) === expectedEmail;
  if (user.role === ROLES.SUPER) return emailMatches;
  return !user.role && !!expectedEmail && normalizedEmail(user.email) === expectedEmail;
}

export function createPasswordRecoveryService({
  resolveActiveAccessUrl,
  findAccessRecoveryUser,
  findSuperAdminRecoveryUser,
  enqueuePasswordResetMail,
  generateRecoveryCode,
  auditRecoveryRequest,
  superAdminEmail = null,
  ttlMinutes = 60,
  recoveryAvailable = true,
}) {
  async function requestPasswordRecovery({ email, slug, ctx, req }) {
    if (!recoveryAvailable) {
      throw ApiError.serviceUnavailable(
        "Password recovery is temporarily unavailable",
        { code: "recovery_queue_unavailable" },
      );
    }

    const normalized = normalizedEmail(email);
    if (ctx && !slug) throw ApiError.badRequest("Invalid access door");

    let user = null;
    if (slug) {
      const accessUrl = await resolveActiveAccessUrl(slug, ctx);
      if (
        ![ROLES.ENTITY, ROLES.CREATOR].includes(accessUrl?.role) ||
        !accessUrl?.entityId ||
        !accessUrl?._id
      ) {
        throw ApiError.badRequest("Invalid access door");
      }

      user = await findAccessRecoveryUser({
        email: normalized,
        accessUrlId: accessUrl._id,
        role: accessUrl.role,
        entityId: accessUrl.entityId,
      });

      if (
        !user?.passwordHash ||
        user.isActive === false ||
        user.role !== accessUrl.role ||
        !sameId(user.entityId, accessUrl.entityId) ||
        !sameId(user.accessUrlId, accessUrl._id)
      ) {
        return { queued: false };
      }
    } else {
      user = await findSuperAdminRecoveryUser({ email: normalized });
      if (!eligibleForSuperAdmin(user, superAdminEmail)) return { queued: false };
    }

    const code = generateRecoveryCode();
    const language = req?.headers?.["accept-language"]?.toLowerCase().startsWith("en")
      ? "en"
      : "es";

    try {
      await enqueuePasswordResetMail({
        userId: user._id,
        code,
        to: user.email,
        ttlMinutes,
        language,
      });
    } catch {
      throw ApiError.serviceUnavailable(
        "Password recovery is temporarily unavailable",
        { code: "recovery_queue_unavailable" },
      );
    }

    try {
      await auditRecoveryRequest({ req, user });
    } catch {
      // Recovery remains available if best-effort audit storage is unavailable.
    }

    return { queued: true, code, userId: user._id };
  }

  return { requestPasswordRecovery };
}
