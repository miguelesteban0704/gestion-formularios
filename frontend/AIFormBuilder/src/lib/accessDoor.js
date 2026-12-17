import { accessLoginPath } from "./routes.js";

/**
 * Puerta de acceso (`/a/<slug>`) que usó cada rol gestionado para entrar.
 *
 * El administrador de entidad y los creadores entran con credenciales LOCALES
 * por el enlace `/a/<slug>` —no por el proveedor de identidad—. La URL es
 * compartida por entidad y rol; al cerrar sesión se vuelve a la puerta usada
 * más recientemente para ese rol.
 *
 * Se guarda en `localStorage` (igual que la sesión) para sobrevivir a la
 * recarga que provoca el propio cierre de sesión.
 */
const DOOR_KEY = "formly_access_door";

function readDoors() {
  if (typeof window === "undefined") return {};
  try {
    const raw = JSON.parse(localStorage.getItem(DOOR_KEY) || "{}");
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

/** Recuerda la puerta `/a/<slug>` de un rol (se llama al entrar). */
export function rememberAccessDoor(role, slug) {
  if (!role || !slug || typeof window === "undefined") return;
  try {
    const doors = readDoors();
    doors[role] = slug;
    localStorage.setItem(DOOR_KEY, JSON.stringify(doors));
  } catch {
    /* Modo privado o cuota llena: sin puerta recordada, el cierre de sesión
       cae al flujo por defecto (salida del proveedor de identidad). */
  }
}

/** Ruta `/a/<slug>` de vuelta para un rol, o `null` si no se recuerda ninguna. */
export function accessDoorFor(role) {
  if (!role) return null;
  const slug = readDoors()[role];
  return slug ? accessLoginPath(slug) : null;
}
