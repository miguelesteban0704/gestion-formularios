import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

/**
 * El selector con placeholder «Buscar entidades» (EntitySelect / su
 * adaptador EntitySelectField) pasa del diseño `adm-field-premium` al
 * componente ChronoSelect, manteniendo búsqueda por nombre/código/categoría,
 * agrupación por categoría, subtítulo y el contrato `onChange(entidad)`.
 */

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
const entitySelect = read("src/components/admin/EntitySelect.jsx");
const entitySelectField = read("src/components/admin/EntitySelectField.jsx");
const chronoSelect = read("src/components/ui/ChronoSelect.jsx");
const usersPage = read("src/pages/admin/Users.jsx");
const accessUrlsPage = read("src/pages/admin/AccessUrls.jsx");
const publicStatsPage = read("src/pages/admin/PublicStats.jsx");

test("EntitySelect y su adaptador usan ChronoSelect sin el diseño PremiumSelect", () => {
  assert.match(entitySelect, /from "\.\.\/ui\/ChronoSelect\.jsx"/);
  assert.match(entitySelect, /<ChronoSelect/);
  assert.match(entitySelect, /searchable/);
  assert.doesNotMatch(entitySelect, /adm-field-premium|card-surface--menu|CardSurface/);
  assert.match(entitySelectField, /from "\.\/EntitySelect\.jsx"/);
  assert.match(entitySelectField, /onChange\(entity\?\._id \|\| ""\)/);
});

test("todos los selectores de entidad pasan por EntitySelect / EntitySelectField", () => {
  assert.match(usersPage, /<EntitySelectField/);
  assert.match(accessUrlsPage, /<EntitySelectField/);
  assert.match(accessUrlsPage, /<EntitySelect/);
  assert.match(publicStatsPage, /<EntitySelect/);
  assert.match(chronoSelect, /opt\.searchText/);
  assert.match(chronoSelect, /opt\.group/);
  assert.match(chronoSelect, /opt\.subtitle/);
  assert.match(chronoSelect, /role="option"/);
  assert.match(chronoSelect, /aria-activedescendant/);
  assert.match(chronoSelect, /onListKeyDown/);
  assert.match(entitySelect, /export const CATEGORY_META/);
});

test("SSR real: el disparador usa ChronoSelect y el placeholder localizado", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });

  try {
    const [{ EntitySelect, entityOptionsOf }, { LanguageProvider }] = await Promise.all([
      vite.ssrLoadModule("/src/components/admin/EntitySelect.jsx"),
      vite.ssrLoadModule("/src/contexts/LanguageContext.jsx"),
    ]);

    const entities = [
      { _id: "e1", name: "Ministerio de Salud Pública", code: "MINSAP", category: "oace" },
      { _id: "e2", name: "Banco Central", code: "BC", category: "financieras" },
    ];
    const options = entityOptionsOf(entities, (key) => ({
      entityCategoryOaceMinistries: "Organismos de la Administración Central del Estado",
      entityCategoryFinancial: "Entidades financieras",
    })[key] || key);
    assert.equal(options.length, 2);
    assert.equal(options[0].value, "e1");
    assert.equal(options[0].group, "Organismos de la Administración Central del Estado");
    assert.equal(options[0].subtitle, options[0].group);
    assert.match(options[0].searchText, /MINSAP/);

    const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: { getItem: (key) => (key === "formly_language" ? "es" : null) },
    });
    try {
      const html = renderToStaticMarkup(
        React.createElement(
          LanguageProvider,
          null,
          React.createElement(EntitySelect, { entities, value: "", onChange: () => {}, ariaLabel: "Entidad" })
        )
      );
      assert.match(html, /chrono-select-trigger/);
      assert.match(html, /aria-haspopup="listbox"/);
      assert.match(html, /Buscar entidades…/);
      assert.doesNotMatch(html, /adm-field-premium/);
    } finally {
      if (previousStorage) {
        Object.defineProperty(globalThis, "localStorage", previousStorage);
      } else {
        delete globalThis.localStorage;
      }
    }
  } finally {
    await vite.close();
  }
});
