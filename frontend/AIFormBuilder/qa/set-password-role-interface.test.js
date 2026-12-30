import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { resolveDocumentTitle } from "../src/lib/pageTitle.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const activar = read("../src/pages/Activar.jsx");
const setPasswordForm = read("../src/components/auth/SetPasswordForm.jsx");
const accessLogin = read("../src/pages/AccessLogin.jsx");
const localLogin = read("../src/pages/LocalLogin.jsx");
const pageTitle = read("../src/lib/pageTitle.js");

const t = (k) => k;

// ── Título de pestaña: «Establecer contraseña», nunca «Página no encontrada» ──

test("la pestaña de /activar es «Establecer contraseña»", () => {
  assert.equal(
    resolveDocumentTitle({ pathname: "/activar", t }),
    "CubaGob - accessSetPasswordTitle",
  );
});

test("con ?token= la pestaña también es «Establecer contraseña» en la puerta /a/<slug> y en el portal del super_admin", () => {
  assert.equal(
    resolveDocumentTitle({ pathname: "/a/puerta123", search: "?token=abc123", t }),
    "CubaGob - accessSetPasswordTitle",
  );
  assert.equal(
    resolveDocumentTitle({ pathname: "/gestion-de-formularios-loginadmin", search: "?token=abc123", t }),
    "CubaGob - accessSetPasswordTitle",
  );
  // Sin token, los títulos de siempre.
  assert.equal(
    resolveDocumentTitle({ pathname: "/a/puerta123", t }),
    "CubaGob - accessLogin",
  );
  assert.equal(
    resolveDocumentTitle({ pathname: "/gestion-de-formularios-loginadmin", t }),
    "CubaGob - authenticate",
  );
});

// ── Interfaz por rol en la página de activación ─────────────────────────────

test("Activar pinta la interfaz del rol: SuperAdminStage solo para super_admin, AuthCard para los gestores", () => {
  assert.match(activar, /role === "super_admin"/);
  assert.match(activar, /<SuperAdminStage/);
  assert.match(activar, /<AuthCard[\s\S]*?role=\{role\}/);
  assert.match(activar, /entity=\{entity\}/);
});

test("Activar identifica el rol desde el enlace (?role=) y, si falta, resolviéndolo desde el token", () => {
  assert.match(activar, /params\.get\("role"\)/);
  assert.match(activar, /resetContext\(token\)/);
});

test("sin rol conocido no se pinta NINGÚN escenario (ni el del super_admin): espera neutra y luego la interfaz del rol", () => {
  // El tramo «sin rol» (resolviendo el contexto de un correo antiguo sin
  // ?role=) no puede usar SuperAdminStage: era el destello del super_admin
  // antes de saltar a la tarjeta del gestor.
  const sinRol = activar.slice(activar.indexOf("if (!role) {"), activar.indexOf("const form ="));
  assert.doesNotMatch(sinRol, /SuperAdminStage/);
  assert.doesNotMatch(sinRol, /AuthCard/);
  assert.match(sinRol, /<PageLoader/);
  // El escenario del super_admin aparece una sola vez en la página: su rama.
  assert.equal((activar.match(/<SuperAdminStage/g) || []).length, 1);
  assert.ok(activar.indexOf("<SuperAdminStage") > activar.indexOf("const form ="));
});

test("SetPasswordForm tiene variante de campos por escenario (SaField super / AuthField gestor)", () => {
  assert.match(setPasswordForm, /variant\s*=\s*"sa"/);
  assert.match(setPasswordForm, /import \{ AuthField \} from "\.\/AuthCard\.jsx"/);
  assert.match(setPasswordForm, /variant === "ac" \? AuthField : SaField/);
});

test("la recuperación desde la puerta /a/<slug> usa campos AuthField (su propia interfaz)", () => {
  assert.match(accessLogin, /<SetPasswordForm[\s\S]*?variant="ac"/);
});

test("el portal del super_admin conserva su escenario y sus campos SaField", () => {
  assert.match(localLogin, /<SuperAdminStage[\s\S]*?title=\{resetToken \? t\("accessSetPasswordTitle"\)/);
  assert.doesNotMatch(localLogin, /variant="ac"/);
});

test("App pasa la query al título (para distinguir establecer contraseña de entrar)", () => {
  const app = read("../src/App.jsx");
  assert.match(app, /const \{ pathname, search \} = useLocation\(\)/);
  assert.match(app, /applyDocumentTitle\(\{[\s\S]*?pathname,\s*search,/);
  assert.match(pageTitle, /search = ""/);
});
