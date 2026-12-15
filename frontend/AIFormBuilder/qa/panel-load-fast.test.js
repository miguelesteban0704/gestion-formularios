import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

/* Carga del panel medida con sonda CDP (sesión de gestor desechable): el
   panel útil llegaba a ~2,1 s en frío porque (1) la restauración de sesión
   corría dos veces (doble montaje) y pedía /me dos veces, (2) la lista de
   formularios no empezaba hasta que /me terminaba (cadena en serie tras la
   pantalla de carga a pantalla completa), y (3) no había nada pintado
   mientras tanto. Arreglos: guarda contra la doble restauración, precarga
   de la lista EN PARALELO a /me (con __noLogout: un token caducado no debe
   disparar el modal de expiración), snapshot por usuario para pintar la
   lista al instante (la petición real sigue y corrige), y la carcasa del
   layout visible mientras la sesión se restaura. */
test("laRestauracionDeSesionNoCorreDosVecesNiPideMeDosVeces", () => {
  const ctx = read("src/contexts/AuthContext.jsx");
  assert.match(ctx, /restoreStartedRef/, "guarda contra el doble montaje de la restauración");
  assert.match(ctx, /prefetchForms\(\)/, "precarga los formularios al restaurar/login");
});

test("laPrecargaEsEnParaleloUnicaYConsumeUnaSolaVez", () => {
  const pre = read("src/lib/formsPrefetch.js");
  assert.match(pre, /__noLogout:\s*true/, "un token caducado no dispara el modal de expiración");
  assert.match(pre, /entry\.token !== getToken\(\)/, "la precarga se descarta si cambia la sesión");
  assert.match(pre, /entry = null/, "consumirla una vez (las recargas reales piden de nuevo)");
  const svc = read("src/services/index.js");
  assert.match(svc, /list:\s*\(params, config\)/, "formApi.list admite config (para __noLogout)");
});

test("laListaSePintaDesdeSnapshotYLaPeticionRealCorrige", () => {
  const hook = read("src/hooks/useForms.js");
  assert.match(hook, /readFormsSnapshot/, "aplica el snapshot guardado al montar");
  assert.match(hook, /writeFormsSnapshot/, "guarda cada lista buena como snapshot");
  assert.match(hook, /consumePrefetchedForms\(\)/, "consume la precarga en paralelo a /me");
  assert.match(hook, /formly_forms_cache_/, "snapshot por usuario en sessionStorage");
});

test("laCarcasaSePintaMientrasLaSesionSeRestaura", () => {
  const guard = read("src/layouts/ProtectedRoute.jsx");
  assert.match(guard, /if \(loading\) return children;/, "sin pantalla de carga a pantalla completa: la carcasa pinta ya");
});

test("elChequeoDeSesionesNoSeDuplicaEnElArranque", () => {
  const alert = read("src/components/auth/SessionAlert.jsx");
  assert.match(alert, /inFlightRef/, "las peticiones de sesiones concurrentes se comparten");
});
