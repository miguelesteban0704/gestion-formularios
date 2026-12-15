/**
 * «Cada URL de acceso es única para cada usuario»: ¿la URL ya la usa OTRA
 * cuenta? Pura (sin BD) para poder probarla sola; la consulta vive en
 * `user.repo.findUsersByAccessUrlId` y la decisión en
 * `accessUrl.service.assertAccessUrlFor` (punto único de validación).
 *
 * `excludeUserId` es la cuenta que se está editando: su propia asignación no
 * bloquea (puede conservar su URL), pero si además estuviera vinculada a
 * otra cuenta, sí.
 */
export function hasOtherAssignedUser(assignedUsers = [], excludeUserId = null) {
  if (!Array.isArray(assignedUsers)) return false;
  return assignedUsers.some((u) => u && (!excludeUserId || u._id !== excludeUserId));
}
