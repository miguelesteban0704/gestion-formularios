import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const publicStats = readFileSync(
  new URL("../src/pages/admin/PublicStats.jsx", import.meta.url),
  "utf8",
);
const publicFormCard = readFileSync(
  new URL("../src/components/admin/PublicFormCard.jsx", import.meta.url),
  "utf8",
);
const entitySelect = readFileSync(
  new URL("../src/components/admin/EntitySelect.jsx", import.meta.url),
  "utf8",
);
const categoryBadge = readFileSync(
  new URL("../src/components/ui/CategoryBadge.jsx", import.meta.url),
  "utf8",
);
const insightsPage = readFileSync(
  new URL("../src/pages/Insights.jsx", import.meta.url),
  "utf8",
);
const insightsComponents = [
  "InsightKpis.jsx",
  "PrismHeatmap.jsx",
  "PrismAreaChart.jsx",
  "PrismDonut.jsx",
  "PrismTopForms.jsx",
  "ExportMenu.jsx",
].map((file) => readFileSync(
  new URL(`../src/components/analytics/${file}`, import.meta.url),
  "utf8",
));
const inboxPage = readFileSync(
  new URL("../src/pages/Inbox.jsx", import.meta.url),
  "utf8",
);
const answerItem = readFileSync(
  new URL("../src/components/responses/AnswerItem.jsx", import.meta.url),
  "utf8",
);
const respondentCard = readFileSync(
  new URL("../src/components/responses/RespondentCard.jsx", import.meta.url),
  "utf8",
);
const timeBadge = readFileSync(
  new URL("../src/components/ui/TimeBadge.jsx", import.meta.url),
  "utf8",
);
const usersPage = readFileSync(
  new URL("../src/pages/admin/Users.jsx", import.meta.url),
  "utf8",
);
const accessUrlField = readFileSync(
  new URL("../src/components/admin/AccessUrlField.jsx", import.meta.url),
  "utf8",
);
const auditPage = readFileSync(
  new URL("../src/pages/admin/Audit.jsx", import.meta.url),
  "utf8",
);
const auditFormatter = readFileSync(
  new URL("../src/lib/auditFormat.js", import.meta.url),
  "utf8",
);
const settingsPage = readFileSync(
  new URL("../src/pages/Settings.jsx", import.meta.url),
  "utf8",
);
const userProfileSettings = readFileSync(
  new URL("../src/components/settings/UserProfileSettings.jsx", import.meta.url),
  "utf8",
);
const sessionsPanel = readFileSync(
  new URL("../src/components/settings/SessionsPanel.jsx", import.meta.url),
  "utf8",
);
const accentPicker = readFileSync(
  new URL("../src/components/settings/AccentPicker.jsx", import.meta.url),
  "utf8",
);
const entitiesPage = readFileSync(
  new URL("../src/pages/admin/Entities.jsx", import.meta.url),
  "utf8",
);
const adminKit = readFileSync(
  new URL("../src/components/admin/AdminKit.jsx", import.meta.url),
  "utf8",
);
const languageContext = readFileSync(
  new URL("../src/contexts/LanguageContext.jsx", import.meta.url),
  "utf8",
);
const roleI18n = readFileSync(
  new URL("../src/lib/roleI18n.js", import.meta.url),
  "utf8",
);

function translationKeyCount(source, key) {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return source.match(new RegExp(`\\b${escapedKey}\\s*:`, "g"))?.length ?? 0;
}

function literalLanguagePairs(source) {
  return [...source.matchAll(/isSpanish\s*\?\s*"([^"]+)"\s*:\s*"([^"]+)"/g)]
    .map(([, spanish, english]) => [spanish, english])
    .filter(([spanish, english]) => !(spanish === "es" && english === "en"));
}

test("published forms landing page localizes fixed labels and preserves record values", () => {
  const pageSources = [publicStats, publicFormCard];

  assert.deepEqual(
    pageSources.flatMap(literalLanguagePairs),
    [],
    "fixed Spanish/English copy must come from the language dictionaries",
  );

  for (const [source, hook, dictionary, label] of [
    [publicStats, "t", languageContext, "LanguageContext"],
    [publicStats, "rt", roleI18n, "roleI18n"],
    [publicFormCard, "t", languageContext, "LanguageContext"],
    [publicFormCard, "rt", roleI18n, "roleI18n"],
  ]) {
    const keys = [...source.matchAll(new RegExp(`\\b${hook}\\("([^"]+)"`, "g"))]
      .map(([, key]) => key);

    for (const key of keys) {
      assert.ok(
        translationKeyCount(dictionary, key) >= 2,
        `${label} must define ${key} in both supported languages`,
      );
    }
  }

  assert.match(publicFormCard, /\{form\.title\}/);
  assert.match(publicFormCard, /\{entityName\}/);
  assert.match(publicFormCard, /\{ownerName\}/);

  assert.match(
    publicStats,
    /notifyError\(e,\s*\{\s*title:\s*rt\("publicFormsLoadErrorTitle"\),\s*badge:\s*rt\("publicFormsErrorBadge"\)/,
  );
  assert.match(adminKit, /export function notifyError\(error,\s*options\s*=\s*\{\}\)/);
  assert.match(adminKit, /title:\s*options\.title/);
  assert.match(adminKit, /badge:\s*options\.badge/);

  assert.match(categoryBadge, /aria-label=\{\`\$\{rt\("category"\)\}: \$\{label\}\`\}/);
  assert.ok(
    translationKeyCount(roleI18n, "category") >= 2,
    "roleI18n must define category in both supported languages",
  );

  const categoryKeys = [...entitySelect.matchAll(/labelKey:\s*"([^"]+)"/g)]
    .map(([, key]) => key);
  assert.ok(categoryKeys.length > 0, "fixed entity categories must use translation keys");
  for (const key of categoryKeys) {
    assert.ok(
      translationKeyCount(roleI18n, key) >= 2,
      `roleI18n must define ${key} in both supported languages`,
    );
  }
  assert.doesNotMatch(entitySelect, /meta\[[^\]]*language/);
  assert.doesNotMatch(entitiesPage, /CATEGORY_META\[entity\.category\]\?\.\[language\]/);
});

test("global insights localizes chart controls and fixed chart labels", () => {
  const pageSources = [insightsPage, ...insightsComponents];

  for (const source of pageSources) {
    const keys = [...source.matchAll(/\bt\("([^"]+)"/g)].map(([, key]) => key);
    for (const key of keys) {
      assert.ok(
        translationKeyCount(languageContext, key) >= 2,
        `LanguageContext must define ${key} in both supported languages`,
      );
    }
  }

  assert.match(insightsPage, /data=\{topForms\}/);
  assert.match(insightsPage, /label = `\$\{t\("week"\)\} \$\{wk \+ 1\}`/);
  assert.doesNotMatch(insightsPage, /label = `Wk \$\{wk \+ 1\}`/);
  assert.match(insightsComponents[4], /title=\{f\.title\}/);
  assert.match(insightsComponents[4], /\{f\.title\}/);

  for (const key of [
    "day",
    "week",
    "month",
    "sun",
    "mon",
    "tue",
    "wed",
    "thu",
    "fri",
    "sat",
    "export_xlsx",
    "export_docx",
    "export_pdf",
  ]) {
    assert.ok(
      translationKeyCount(languageContext, key) >= 2,
      `LanguageContext must define ${key} in both supported languages`,
    );
  }
});

test("inbox and response details localize fixed text while retaining submitted data", () => {
  for (const [source, label] of [
    [inboxPage, "Inbox"],
    [answerItem, "AnswerItem"],
    [respondentCard, "RespondentCard"],
  ]) {
    const keys = [...source.matchAll(/\bt\("([^"]+)"/g)].map(([, key]) => key);
    for (const key of keys) {
      assert.ok(
        translationKeyCount(languageContext, key) >= 2,
        `LanguageContext must define ${label} key ${key} in both supported languages`,
      );
    }
  }

  assert.match(inboxPage, /placeholder=\{t\("searchResponses"\)\}/);
  assert.match(inboxPage, /title=\{searchInput \? t\("noMatchingResponses"\) : t\("inboxEmpty"\)\}/);
  assert.match(inboxPage, /description=\{searchInput \? t\("searchFormsHint"\) : t\("responsesWillAppear"\)\}/);
  assert.match(inboxPage, /<span className="ix-form" title=\{formTitle\}>/);
  assert.match(inboxPage, /<span className="truncate">\{formTitle\}<\/span>/);
  assert.match(inboxPage, /\{f\.title \|\| t\("untitledForm"\)\}/);
  assert.match(inboxPage, /respondentName/);
  assert.match(inboxPage, /respondentEmail/);
  assert.doesNotMatch(inboxPage, /:\s*"Browser"/);
  assert.match(inboxPage, /t\("unknownBrowser"\)/);

  assert.match(answerItem, /localizedStoredLabel\(question\.label, question\.type, t\)/);
  assert.match(answerItem, /answerDisplay\(answer, t, question, language\)/);
  assert.match(answerItem, /aria-label=\{t\("copyAnswer"\)\}/);
  assert.match(answerItem, /title=\{t\("copyAnswer"\)\}/);
  assert.doesNotMatch(answerItem, /No se pudo copiar/);
  assert.match(
    answerItem,
    /toast\[ok \? "success" : "error"\]\(ok \? t\("copied"\) : t\("copyFailed"\)\)/,
  );
  assert.match(respondentCard, /response\.respondentName/);
  assert.match(respondentCard, /response\.respondentEmail/);
  assert.match(respondentCard, /response\.respondentUsername/);
  assert.match(timeBadge, /<TimeAgo date=\{date\} \/>/);

  for (const key of [
    "fieldTypeText",
    "fieldTypeEmail",
    "fieldTypeMultiple",
    "fieldTypeSingle",
    "fieldTypeDropdown",
    "fieldTypeDate",
    "fieldTypeTime",
    "fieldTypePhone",
    "fieldTypeScale",
    "fieldTypeYesNo",
    "fieldTypeNumber",
    "unknownBrowser",
  ]) {
    assert.ok(
      translationKeyCount(languageContext, key) >= 2,
      `LanguageContext must define ${key} in both supported languages`,
    );
  }
});

test("user management localizes fixed labels, roles, and status badges", () => {
  for (const [source, label] of [
    [usersPage, "Users"],
    [accessUrlField, "AccessUrlField"],
  ]) {
    const languageKeys = [...source.matchAll(/\bt\("([^"]+)"/g)].map(([, key]) => key);
    for (const key of languageKeys) {
      assert.ok(
        translationKeyCount(languageContext, key) >= 2,
        `LanguageContext must define ${label} key ${key} in both supported languages`,
      );
    }

    const roleKeys = [...source.matchAll(/\brt\("([^"]+)"/g)].map(([, key]) => key);
    for (const key of roleKeys) {
      assert.ok(
        translationKeyCount(roleI18n, key) >= 2,
        `roleI18n must define ${label} key ${key} in both supported languages`,
      );
    }
  }

  assert.doesNotMatch(usersPage, /aria-label="Resumen de cuentas"/);
  assert.doesNotMatch(usersPage, /label="Buscar"/);
  assert.doesNotMatch(usersPage, /ariaLabel="Buscar cuentas"/);
  assert.doesNotMatch(usersPage, /placeholder="Buscar cuentas…"/);
  assert.doesNotMatch(usersPage, /"Usuario actualizado"|"Usuario activado"|"Usuario desactivado"/);
  assert.doesNotMatch(usersPage, /"Eliminar a \$\{user\.name\}"/);
  assert.doesNotMatch(usersPage, /"Legacy"/);
  assert.match(usersPage, /user\.name/);
  assert.match(usersPage, /user\.email/);
  assert.match(usersPage, /user\.username/);
  assert.match(usersPage, /ROLE_I18N_KEY/);
  assert.match(usersPage, /usersStatusActivated/);
  assert.match(usersPage, /usersStatusDeactivated/);
  assert.match(accessUrlField, /rt\("chooseEntityAndRole"\)/);
  assert.doesNotMatch(accessUrlField, /Elige la entidad y el rol|Créala en/);
  assert.match(adminKit, /notifySaved\(message,\s*options\s*=\s*\{\}\)/);
  assert.match(adminKit, /notifyDeleted\(what,\s*options\s*=\s*\{\}\)/);

  for (const key of ["roleSuper", "roleEntity", "roleCreator", "usersStatusActivated", "usersStatusDeactivated"]) {
    assert.ok(
      translationKeyCount(languageContext, key) >= 2,
      `LanguageContext must define ${key} in both supported languages`,
    );
  }
});

test("entity management localizes fixed labels and catalog categories", () => {
  for (const [source, label] of [
    [entitiesPage, "Entities"],
    [entitySelect, "EntitySelect"],
  ]) {
    const languageKeys = [...source.matchAll(/\bt\("([^"]+)"/g)].map(([, key]) => key);
    for (const key of languageKeys) {
      assert.ok(
        translationKeyCount(languageContext, key) >= 2,
        `LanguageContext must define ${label} key ${key} in both supported languages`,
      );
    }

    const roleKeys = [...source.matchAll(/\brt\("([^"]+)"/g)].map(([, key]) => key);
    for (const key of roleKeys) {
      assert.ok(
        translationKeyCount(roleI18n, key) >= 2,
        `roleI18n must define ${label} key ${key} in both supported languages`,
      );
    }
  }

  assert.doesNotMatch(entitiesPage, /"Inactiva"|"Activa"|"inactiva"|"activa"/);
  assert.doesNotMatch(entitiesPage, /aria-label="Resumen del catálogo"/);
  assert.doesNotMatch(entitiesPage, /label="Buscar"/);
  assert.doesNotMatch(entitiesPage, /ariaLabel="Buscar entidades"/);
  assert.doesNotMatch(entitiesPage, /listboxLabel="Filtrar por categoría"/);
  assert.doesNotMatch(entitiesPage, /label:\s*"Nombre"/);
  assert.doesNotMatch(entitiesPage, /"Entidad actualizada"|"Eliminar entidad"/);
  assert.doesNotMatch(entitiesPage, /meta\[language\]/);
  assert.match(entitiesPage, /entity\.name/);
  assert.match(entitiesPage, /entity\.code/);
  assert.match(entitiesPage, /rt\(meta\.labelKey\)/);
  assert.match(entitySelect, /labelKey:\s*"entityCategory/);
  assert.match(entitySelect, /entity\.name/);

  for (const key of [
    "entitiesStatusAll",
    "entitiesStatusActive",
    "entitiesStatusInactive",
    "entityStatusActive",
    "entityStatusInactive",
  ]) {
    assert.ok(
      translationKeyCount(languageContext, key) >= 2,
      `LanguageContext must define ${key} in both supported languages`,
    );
  }
});

test("audit page localizes labels and accessible detail-modal text", () => {
  const keys = [...auditPage.matchAll(/\brt\("(audit[^"]+)"/g)].map(([, key]) => key);
  keys.push(...[...auditPage.matchAll(/`(auditTone[A-Za-z]+)`/g)].map(([, key]) => key));
  keys.push(...[...auditFormatter.matchAll(/"(audit[A-Za-z]+)"/g)].map(([, key]) => key));
  for (const key of keys) {
    assert.ok(
      translationKeyCount(roleI18n, key) >= 2,
      `roleI18n must define audit key ${key} in both supported languages`,
    );
  }
  for (const [, key] of auditPage.matchAll(/\bt\("(audit[^"]+)"/g)) {
    assert.ok(
      translationKeyCount(languageContext, key) >= 2,
      `LanguageContext must define audit key ${key} in both supported languages`,
    );
  }

  assert.doesNotMatch(auditPage, /aria-label="Detalle de la entrada de bitácora"/);
  assert.doesNotMatch(auditPage, /title="Reconectar tiempo real"/);
  assert.doesNotMatch(auditPage, /"Bitácora del sistema"|"Resumen de la bitácora"|"Registros"|"Accesos locales"/);
  assert.doesNotMatch(auditPage, /"Buscar por acción, actor o IP|"Buscar en la bitácora"|"Sin coincidencias"/);
  assert.doesNotMatch(auditPage, /"Dirección IP"|"Resumen de la acción"|"Datos técnicos \(JSON\)"|"Copiar JSON"/);
  assert.doesNotMatch(auditPage, /label: `Búsqueda:/);
  assert.doesNotMatch(auditPage, /formatAction\(l\.action\)/);
  assert.doesNotMatch(auditPage, /formatActor\(l\)/);
  assert.doesNotMatch(auditPage, /formatIP\(l\.ip\)/);
  assert.match(auditPage, /log\.action/);
  assert.match(auditPage, /actor\.primary/);
  assert.match(auditPage, /formatDetail\(l, rt\)/);
});

test("settings localizes section names, control labels, and accessible text", () => {
  for (const [componentName, source] of [
    ["Settings", settingsPage],
    ["UserProfileSettings", userProfileSettings],
    ["SessionsPanel", sessionsPanel],
    ["AccentPicker", accentPicker],
  ]) {
    const keys = [...source.matchAll(/\bt\("([^"]+)"/g)].map(([, key]) => key);
    for (const key of keys) {
      assert.ok(
        translationKeyCount(languageContext, key) >= 2,
        `LanguageContext must define ${componentName} key ${key} in both languages`,
      );
    }
  }

  assert.equal(settingsPage.includes('aria-label="Secciones de ajustes"'), false);
  assert.equal((settingsPage.match(/aria-label=\{t\("settingsSections"\)\}/g) || []).length, 2);
  assert.match(settingsPage, /label: t\("tabProfile"\)/);
  assert.match(settingsPage, /label: t\("tabAppearance"\)/);
  assert.match(settingsPage, /label: t\("tabDevices"\)/);

  assert.equal(/(?:title|aria-label)=\{a\.name\}/.test(accentPicker), false);
  assert.match(accentPicker, /useLanguage/);
  for (const key of [
    "accentPresetElectricCyan",
    "accentPresetNeonViolet",
    "accentPresetFuchsia",
    "accentPresetLime",
    "accentPresetEmerald",
    "accentPresetCoral",
    "accentPresetSlate",
    "accentPresetElectricBlue",
    "accentPresetMagenta",
  ]) {
    assert.ok(
      translationKeyCount(languageContext, key) >= 2,
      `LanguageContext must define ${key} in both languages`,
    );
  }

  assert.match(userProfileSettings, /data\?\.name/);
  assert.match(sessionsPanel, /s\.browser/);
  assert.match(sessionsPanel, /s\.os/);
  assert.match(sessionsPanel, /s\.device/);
  assert.match(sessionsPanel, /s\.ip/);
});
