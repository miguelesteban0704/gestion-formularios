import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { LOGIN_PORTAL_SLUG, getLoginPortalSlug, regenerateLoginPortal } from "../utils/bootstrap.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => fs.readFileSync(path.resolve(here, p), "utf8");
const OLD_SLUG = "formularios-con-ia-loginadmin";

test("el portal fijo del super_admin es /gestion-de-formularios-loginadmin", async () => {
  assert.equal(LOGIN_PORTAL_SLUG, "gestion-de-formularios-loginadmin");
  assert.equal(await getLoginPortalSlug(), LOGIN_PORTAL_SLUG);
  assert.equal(await regenerateLoginPortal(), LOGIN_PORTAL_SLUG);
});

test("frontend y backend comparten exactamente el mismo slug", () => {
  const routes = read("../../frontend/AIFormBuilder/src/lib/routes.js");
  assert.match(routes, /export const SUPER_ADMIN_LOGIN_PATH = "\/gestion-de-formularios-loginadmin";/);
  assert.match(routes, /export const LOGIN_PORTAL_SLUG = SUPER_ADMIN_LOGIN_PATH\.slice\(1\);/);
  assert.doesNotMatch(routes, new RegExp(OLD_SLUG));

  const accessService = read("../services/accessUrl.service.js");
  assert.match(accessService, /import \{ LOGIN_PORTAL_SLUG \} from "\.\.\/utils\/bootstrap\.js";/);
  assert.match(accessService, /if \(slug === LOGIN_PORTAL_SLUG\)/);
  assert.doesNotMatch(accessService, new RegExp(OLD_SLUG));
});

test("el endpoint público devuelve la ruta en la raíz, no /a/<slug>", () => {
  const authRoutes = read("../routes/auth.routes.js");
  assert.match(authRoutes, /res\.json\(\{ slug, url: `\/\$\{slug\}` \}\);/);
  assert.doesNotMatch(authRoutes, /url: `\/a\/\$\{slug\}`/);
});

test("el arranque sincroniza site_settings.local_login_slug al valor fijo", () => {
  const bootstrap = read("../utils/bootstrap.js");
  assert.match(bootstrap, /if \(current === LOGIN_PORTAL_SLUG\) return \{ created: false, slug: current \};/);
  assert.doesNotMatch(bootstrap, new RegExp(OLD_SLUG));
});
