/**
 * Asignación cuenta ↔ URL de acceso («cada URL es única para cada usuario»).
 *
 * El listado de URLs ya trae `assignedUsers` (join agregado del backend): una
 * URL con algún usuario vinculado está «Asignada» y en el alta de un usuario
 * nuevo NO se puede elegir —quien la tiene es otra persona—. La única
 * excepción es la edición de esa misma cuenta: su URL propia se conserva
 * (si además apareciera vinculada a otra cuenta, vuelve a bloquearse).
 *
 * Funciones puras: las usa `AccessUrlSelect` para pintar la pastilla, el
 * cursor `not-allowed`, el tooltip y para saltar las ocupadas con el teclado.
 */

export function getAssignedUsers(option) {
  return Array.isArray(option?.assignedUsers) ? option.assignedUsers.filter(Boolean) : [];
}

export function isAccessUrlAssigned(option) {
  return getAssignedUsers(option).length > 0;
}

/** ¿Hay algún usuario distinto de `currentUserId` usando esta URL? */
export function isAccessUrlBlocked(option, currentUserId = null) {
  return getAssignedUsers(option).some((u) => !currentUserId || u?._id !== currentUserId);
}

/** Primera cuenta vinculada, legible para el tooltip («Ana Pérez» o su correo). */
export function assignedUserLabel(option) {
  const user = getAssignedUsers(option).find((u) => u?.name || u?.email);
  return user?.name || user?.email || null;
}

export function firstEnabledIndex(options = [], currentUserId = null) {
  const i = options.findIndex((o) => !isAccessUrlBlocked(o, currentUserId));
  return i >= 0 ? i : 0;
}

export function lastEnabledIndex(options = [], currentUserId = null) {
  for (let i = options.length - 1; i >= 0; i -= 1) {
    if (!isAccessUrlBlocked(options[i], currentUserId)) return i;
  }
  return Math.max(options.length - 1, 0);
}

/** Siguiente índice habilitado en una dirección; si no hay, se queda donde está. */
export function stepEnabledIndex(options = [], from = 0, direction = 1, currentUserId = null) {
  let i = from + direction;
  while (i >= 0 && i < options.length) {
    if (!isAccessUrlBlocked(options[i], currentUserId)) return i;
    i += direction;
  }
  return from;
}
