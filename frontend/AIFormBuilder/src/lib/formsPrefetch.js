import { formApi } from "../services/index.js";
import { getToken } from "./api.js";

/* Precarga de la lista del panel EN PARALELO a la restauración de sesión.
 *
 * Antes la cadena era en serie: /me (restaurar sesión) → montar el panel →
 * recién ahí pedir los formularios. Medido con sonda CDP: ~2,1 s hasta ver
 * los datos en frío. Ahora, en cuanto hay token (restauración en frío o
 * login recién hecho), la lista completa se pide a la vez que /me y el
 * panel la consume al montar en vez de pedirla otra vez.
 *
 * Es solo-puente: se consume UNA vez (las recargas reales —SSE, mutaciones—
 * vuelven a pedir), se descarta si el token cambia (otra cuenta en el mismo
 * navegador) y lleva `__noLogout`: un token caducado que se está probando
 * no debe disparar el modal de sesión expirada ni borrar otra ranura. Si
 * falla, la promesa resuelve null y quien consume pide la lista normal. */
let entry = null;

export function prefetchForms() {
  const token = getToken();
  if (!token) return null;
  if (entry && entry.token === token) return entry.promise;
  const promise = formApi
    .list({ includeArchived: "true" }, { __noLogout: true })
    .catch(() => null);
  entry = { token, promise };
  return promise;
}

export function consumePrefetchedForms() {
  if (!entry) return null;
  if (entry.token !== getToken()) {
    entry = null;
    return null;
  }
  const { promise } = entry;
  entry = null;
  return promise;
}

export function clearPrefetchedForms() {
  entry = null;
}
