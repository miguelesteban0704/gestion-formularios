import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/*
 * Contrato: el login del gestor de entidad y del gestor de formularios
 * (`AccessLogin` → `AuthCard`, puerta `/a/:slug`) ofrece cambiar el tema
 * claro/oscuro junto al selector de idioma, con el mismo botón que el
 * login del superadmin (`SuperAdminStage`).
 *
 * El par es el de SuperAdminStage: envoltorio
 * `absolute right-5 top-5 z-20 flex items-center gap-2` con `<ThemeToggle />`
 * (por defecto, sin props de tamaño) a la izquierda de `<LanguageSwitcher />`.
 * Antes AuthCard montaba solo el idioma, sin envoltorio.
 */

const read = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

const authCard = read("components/auth/AuthCard.jsx");
const superAdminStage = read("components/auth/SuperAdminStage.jsx");

const topPair = (src) =>
  (
    src.match(
      /<div className="absolute right-5 top-5 z-20 flex items-center gap-2">\s*<ThemeToggle \/>\s*<LanguageSwitcher \/>\s*<\/div>/,
    )?.[0] ?? ""
  ).replace(/\r\n/g, "\n");

test("authCardShowsThemeToggleBesideTheLanguageSwitcher", () => {
  assert.match(
    authCard,
    /import \{ ThemeToggle \} from "\.\.\/ui\/ThemeToggle\.jsx";/,
    "AuthCard imports the same ThemeToggle the superadmin login uses",
  );
  assert.ok(topPair(authCard), "ThemeToggle sits beside LanguageSwitcher in the top-right wrapper");
  assert.doesNotMatch(
    authCard,
    /<LanguageSwitcher className="absolute right-5 top-5 z-20" \/>/,
    "the language switcher no longer stands alone in the corner",
  );
});

test("authCardPairMatchesTheSuperAdminLoginPair", () => {
  assert.ok(topPair(superAdminStage), "SuperAdminStage has the reference theme + language pair");
  assert.equal(
    topPair(authCard),
    topPair(superAdminStage),
    "both logins render the identical top-right pair",
  );
});
