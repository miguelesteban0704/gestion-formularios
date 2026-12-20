import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";
import { MemoryRouter } from "react-router-dom";

/*
 * Contrato: la columna Título de la tabla de formularios de la entidad
 * (`EntityForms`, dashboard del gestor de entidad) usa el MISMO diseño que
 * la de «Formularios publicados» del super_admin (`PublicFormCard`):
 * título, ID corto en la píldora del acento (`card-pill`) y línea de tiempo
 * creado→modificado con avatar de iniciales por autor. Para que no se
 * desincronicen, la celda vive UNA sola vez como `FormTitleCell` en
 * `PublicFormCard.jsx` (el mismo sitio del que `EntityForms` ya importaba
 * `MetricTile`) y ambas tablas la montan. La única diferencia admitida es
 * el `slug`, que la tabla de la entidad enseñaba junto al ID y se conserva
 * al lado de la píldora solo cuando se pasa la prop.
 */

const read = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

const entityForms = read("pages/entity-admin/EntityForms.jsx");
const publicFormCard = read("components/admin/PublicFormCard.jsx");
const roleI18n = read("lib/roleI18n.js");

test("entityFormsTitleCellReusesThePublishedFormsDesign", () => {
  assert.match(
    entityForms,
    /import \{ MetricTile, FormTitleCell \} from "\.\.\/\.\.\/components\/admin\/PublicFormCard\.jsx";/,
    "EntityForms imports the shared title cell from PublicFormCard, next to MetricTile",
  );
  assert.match(
    entityForms,
    /<FormTitleCell form=\{form\} slug=\{form\.slug\} \/>/,
    "each entity row mounts the shared cell and keeps its slug beside the ID pill",
  );
  assert.match(
    publicFormCard,
    /<FormTitleCell form=\{form\} \/>/,
    "the published-forms row mounts the same cell without slug (its design is untouched)",
  );
});

test("theOldPlainTitleCellLeftEntityForms", () => {
  assert.doesNotMatch(entityForms, /TimeBadge/, "the loud solid time pill left the entity title cell, as in published forms");
  assert.doesNotMatch(entityForms, /RowHeading|MetaLine|MetaDot/, "the loose meta lines were replaced by the identity timeline");
  assert.doesNotMatch(entityForms, /"Creado"|"Modificado"|"Created"|"Updated"/, "the timeline labels come from the role dictionary, not hardcoded copies");
});

test("theSharedTitleCellIsDefinedOnceWithThePublishedFormsDesign", () => {
  assert.equal((publicFormCard.match(/export function FormTitleCell/g) || []).length, 1, "FormTitleCell is defined exactly once");
  assert.equal((publicFormCard.match(/card-pill adm-mono/g) || []).length, 1, "the ID pill lives only in the shared cell");
  assert.match(publicFormCard, /className="card-pill adm-mono[^"]*"[^>]*>\s*\{shortId\}/, "the short id sits in the card-accent pill");
  assert.match(
    publicFormCard,
    /linear-gradient\(180deg, color-mix\(in srgb, var\(--card-accent\)/,
    "created→updated reads as one accent timeline",
  );
  assert.match(publicFormCard, /<AuthorCredit name=\{form\.ownerName\} \/>/, "the creator keeps their credit, with an initials avatar");
  assert.match(publicFormCard, /<AuthorCredit name=\{form\.updatedByName\} \/>/, "the last editor keeps their credit, with an initials avatar");
  assert.match(publicFormCard, /<TimeAgo date=\{form\.updatedAt\} \/>/, "the relative update time stays");
  assert.match(publicFormCard, /\{createdDate\}/, "the absolute creation date stays");
  assert.match(publicFormCard, /rt\("created"\)/, "the created label comes from the role dictionary");
  assert.match(publicFormCard, /rt\("updated"\)/, "the updated label comes from the role dictionary");
  assert.doesNotMatch(publicFormCard, /TimeBadge/, "the loud solid time pill never enters this cell");
});

test("theSlugStaysBesideThePillOnlyWhenPassed", () => {
  assert.match(
    publicFormCard,
    /\{slug && \(\s*<span className="adm-mono min-w-0 truncate text-ink-muted" title=\{slug\}>\s*\{slug\}/,
    "the slug renders truncated beside the pill, with its full text as tooltip",
  );
});

function renderCell(LanguageProvider, Component, props, { router = false } = {}) {
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: (key) => (key === "formly_language" ? "es" : null) },
  });
  try {
    const inner = React.createElement(Component, props);
    return renderToStaticMarkup(
      React.createElement(
        LanguageProvider,
        null,
        router ? React.createElement(MemoryRouter, null, inner) : inner,
      ),
    );
  } finally {
    if (previousStorage) {
      Object.defineProperty(globalThis, "localStorage", previousStorage);
    } else {
      delete globalThis.localStorage;
    }
  }
}

test("theSharedCellRendersWithoutReferenceErrors", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });

  try {
    const [{ FormTitleCell, PublicFormCard }, { LanguageProvider }] = await Promise.all([
      vite.ssrLoadModule("/src/components/admin/PublicFormCard.jsx"),
      vite.ssrLoadModule("/src/contexts/LanguageContext.jsx"),
    ]);
    const form = {
      _id: "abc123def456",
      title: "Encuesta de prueba",
      slug: "encuesta-de-prueba",
      createdAt: "2026-12-01T10:00:00.000Z",
      updatedAt: "2026-12-10T10:00:00.000Z",
      ownerName: "Ana Pérez",
      updatedByName: "Luis Gómez",
    };

    const withSlug = renderCell(LanguageProvider, FormTitleCell, { form, slug: form.slug });
    assert.ok(withSlug.includes("Encuesta de prueba"), "the title renders");
    assert.ok(withSlug.includes("#ABC123"), "the short id pill renders from the cell's own shortId");
    assert.ok(withSlug.includes("encuesta-de-prueba"), "the entity slug renders beside the pill");
    assert.ok(withSlug.includes("Creado") && withSlug.includes("Modificado"), "the timeline labels render in Spanish");
    assert.ok(withSlug.includes("AP") && withSlug.includes("LG"), "both authors render as initials badges; the full name lives in the BlackTip tooltip on hover");

    const withoutSlug = renderCell(LanguageProvider, FormTitleCell, { form });
    assert.ok(withoutSlug.includes("#ABC123"), "published forms render the pill too");
    assert.ok(!withoutSlug.includes("encuesta-de-prueba"), "without the slug prop (published forms) no slug is shown");

    // La superficie del reporte: la tarjeta completa de «Formularios
    // publicados» montando la celda (sin prop slug) no debe reventar.
    const published = renderCell(
      LanguageProvider,
      PublicFormCard,
      { form: { ...form, visibility: "public", entityName: "Entidad X" }, responses: "3", views: "10" },
      { router: true },
    );
    assert.ok(published.includes("Encuesta de prueba"), "the published-forms card renders its title");
    assert.ok(published.includes("#ABC123"), "the published-forms card renders the ID pill (no shortId ReferenceError)");
  } finally {
    await vite.close();
  }
});

test("theTimelineLabelsExistInBothLanguages", () => {
  assert.match(roleI18n, /created: "Creado",/, "Spanish created label");
  assert.match(roleI18n, /created: "Created",/, "English created label");
  assert.match(roleI18n, /updated: "Modificado",/, "Spanish updated label");
  assert.match(roleI18n, /updated: "Updated",/, "English updated label");
});
