import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";
import { getAuditChanges, isAuditModification } from "../src/lib/auditFormat.js";

const read = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");
const auditSource = read("pages/admin/Audit.jsx");

async function loadModules() {
  const vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });
  try {
    const [{ AuditChangesTable }, langMod, { useRoleT }] = await Promise.all([
      vite.ssrLoadModule("/src/pages/admin/Audit.jsx"),
      vite.ssrLoadModule("/src/contexts/LanguageContext.jsx"),
      vite.ssrLoadModule("/src/lib/roleI18n.js"),
    ]);
    return {
      close: () => vite.close(),
      render(log, language = "es", overrideChanges) {
        const { LanguageProvider, useLanguage } = langMod;
        function Probe() {
          const { t, language: current } = useLanguage();
          const rt = useRoleT();
          const isEs = current !== "en";
          const L = (es, en) => (isEs ? es : en);
          const changes =
            overrideChanges !== undefined ? overrideChanges : getAuditChanges(log);
          return React.createElement(AuditChangesTable, {
            changes,
            action: log?.action || "",
            isEs,
            L,
            rt,
            t,
          });
        }
        const prevStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
        Object.defineProperty(globalThis, "localStorage", {
          configurable: true,
          value: { getItem: (key) => (key === "formly_language" ? language : null) },
        });
        try {
          return renderToStaticMarkup(
            React.createElement(LanguageProvider, null, React.createElement(Probe)),
          );
        } finally {
          if (prevStorage) Object.defineProperty(globalThis, "localStorage", prevStorage);
          else delete globalThis.localStorage;
        }
      },
    };
  } catch (error) {
    await vite.close();
    throw error;
  }
}

test("todas las acciones de modificación de form/user/entity/access_url entran por la rama de tabla", () => {
  for (const action of [
    "form.update",
    "form.publish",
    "form.visibility.changed",
    "form.logo.update",
    "user.update",
    "entity.update",
    "access_url.toggle",
    "access_url.regenerate",
  ]) {
    assert.equal(isAuditModification(action), true, action);
  }
  assert.match(auditSource, /const modified = isAuditModification\(safeLog\.action\)/);
  assert.match(auditSource, /\{modified \? \(\s*<section[\s\S]*?<AuditChangesTable/);
  // Las creaciones y demás acciones no modificativas no montan AuditChangesTable.
  const nonModifiedBranch = auditSource.slice(auditSource.indexOf("{modified ? ("), auditSource.indexOf("{/* JSON técnico */}"));
  assert.equal((nonModifiedBranch.match(/<AuditChangesTable/g) || []).length, 1);
  assert.match(nonModifiedBranch, /<dl className="adt-kv">/);
});

test("AuditChangesTable renderiza una <table> real y accesible con estados y visibilidad localizados (form)", async (t) => {
  const env = await loadModules();
  t.after(() => env.close());
  const log = {
    action: "form.update",
    details: {
      changes: {
        before: { title: "Encuesta A", status: "draft", visibility: "public", isFavorite: false, questionsCount: 2 },
        after: { title: "Encuesta B", status: "published", visibility: "private", isFavorite: true, questionsCount: 5 },
      },
    },
  };

  const es = env.render(log, "es");
  assert.match(es, /<div class="adt-diff"><table class="adt-diff-table"><thead><tr>/);
  assert.ok(es.includes('<th scope="col">Campo</th>'));
  assert.ok(es.includes('<th scope="col">Antes</th>'));
  assert.ok(es.includes('<th scope="col">Después</th>'));
  assert.ok(es.includes('<th scope="row">Título</th>'));
  assert.ok(es.includes('<th scope="row">Estado</th>'));
  assert.ok(es.includes('<th scope="row">Visibilidad</th>'));
  assert.ok(es.includes('<th scope="row">Número de preguntas</th>'));
  assert.ok(es.includes(">Borrador</span>") || es.includes("Borrador"));
  assert.ok(es.includes("Publicado"));
  assert.ok(es.includes("Público") && es.includes("Restringido (con acceso)"));
  assert.ok(!es.includes(">public<") && !es.includes(">private<") && !es.includes(">draft<"));
  assert.ok(es.includes('class="adt-bool" data-v="false"') && es.includes('class="adt-bool" data-v="true"'));
  assert.ok(es.includes("adt-diff-before") && es.includes("adt-diff-after"));
  assert.equal((es.match(/<tr>/g) || []).length, 6, "1 fila de cabecera + 5 campos cambiados");
  assert.ok(!es.includes("<dl"));

  const en = env.render(log, "en");
  for (const label of ["Field", "Before", "After", "Title", "Status", "Visibility", "Questions count", "Draft", "Published", "Public", "Restricted (sign-in)", "Yes"]) {
    assert.ok(en.includes(label), `EN contiene «${label}»`);
  }
  assert.ok(!en.includes("Borrador") && !en.includes("Público"));

  // Cambio de visibilidad: ya no salen etiquetas «Visibilidad anterior» ni from/to crudos.
  const vis = env.render({
    action: "form.visibility.changed",
    details: { from: "public", to: "unlisted", changes: { before: { visibility: "public" }, after: { visibility: "unlisted" } } },
  }, "es");
  assert.ok(vis.includes('<th scope="row">Visibilidad</th>'));
  assert.ok(vis.includes("Privado (solo enlace)"));
  assert.ok(!vis.includes("Visibilidad anterior"));
});

test("AuditChangesTable traduce roles, booleanos, categorías y UUID en user / entity / access_url (ES y EN)", async (t) => {
  const env = await loadModules();
  t.after(() => env.close());
  const entityUuid = "11111111-1111-4111-8111-111111111111";

  const userLog = {
    action: "user.update",
    details: {
      changes: {
        before: { name: "Ana Pérez", role: "form_creator", isActive: true, entityId: entityUuid },
        after: { name: "Ana Gómez", role: "entity_admin", isActive: false },
      },
    },
  };
  const userEs = env.render(userLog, "es");
  assert.ok(userEs.includes('<th scope="row">Nombre</th>') && userEs.includes('<th scope="row">Rol</th>'));
  assert.ok(userEs.includes("Gestor de formularios") && userEs.includes("Gestor de Entidad"));
  assert.ok(userEs.includes(`title="${entityUuid}">${entityUuid.slice(0, 8)}…</span>`));
  assert.ok(userEs.includes(">Sí<") && userEs.includes(">No<"));
  assert.ok(userEs.includes('<td class="adt-diff-after"><span class="adt-nil">—</span></td>'), "campo ausente en after se pinta como —");
  const userEn = env.render(userLog, "en");
  assert.ok(userEn.includes("Form manager") && userEn.includes("Entity manager"));
  assert.ok(userEn.includes(">Yes<") && userEn.includes(">No<"));

  const entityLog = {
    action: "entity.update",
    details: {
      changes: {
        before: { name: "Ministerio A", code: "MIN_A", category: "organos_estatales" },
        after: { name: "Ministerio B", code: "MIN_B", category: "oace" },
      },
    },
  };
  const entityEs = env.render(entityLog, "es");
  assert.ok(entityEs.includes('<th scope="row">Código</th>') && entityEs.includes('<th scope="row">Categoría</th>'));
  assert.ok(entityEs.includes("Órganos Estatales") && entityEs.includes("OACE · Ministerios"));
  assert.ok(!entityEs.includes("organos_estatales"));
  const entityEn = env.render(entityLog, "en");
  assert.ok(entityEn.includes("State Bodies") && entityEn.includes("OACE · Ministries"));

  const urlLog = {
    action: "access_url.regenerate",
    details: { changes: { before: { slug: "enlace-viejo" }, after: { slug: "enlace-nuevo" } } },
  };
  const urlEs = env.render(urlLog, "es");
  assert.ok(urlEs.includes('<th scope="row">Enlace de acceso</th>'));
  assert.ok(urlEs.includes("enlace-viejo") && urlEs.includes("enlace-nuevo"));
  const urlEn = env.render(urlLog, "en");
  assert.ok(urlEn.includes('<th scope="row">Access link</th>'));

  const toggleEs = env.render({
    action: "access_url.toggle",
    details: { changes: { before: { isActive: true }, after: { isActive: false } } },
  }, "es");
  assert.ok(toggleEs.includes('<th scope="row">Activa</th>') && toggleEs.includes(">Sí<") && toggleEs.includes(">No<"));
});

test("AuditChangesTable nunca pinta [object Object] y sin diffs muestra estado vacío localizado (no <table> vacía)", async (t) => {
  const env = await loadModules();
  t.after(() => env.close());

  const objHtml = env.render({ action: "form.update", details: {} }, "es", {
    rows: [{ key: "tags", before: [1, 2], after: { lista: [1, 2] } }],
  });
  assert.ok(!objHtml.includes("[object Object]"));
  assert.ok(objHtml.includes("[1,2]") && objHtml.includes("lista"));

  const emptyEs = env.render({ action: "form.publish", details: {} }, "es");
  assert.equal(emptyEs, '<p class="adt-diff-empty">No se registraron diferencias de antes y después para esta modificación.</p>');
  const emptyEn = env.render({ action: "user.update", details: {} }, "en");
  assert.equal(emptyEn, '<p class="adt-diff-empty">No before/after differences were recorded for this modification.</p>');
  const equalChanges = env.render({ action: "entity.update", details: {} }, "es", {
    before: { name: "A" },
    after: { name: "A" },
    rows: [],
  });
  assert.ok(!equalChanges.includes("<table"), "rows vacío no pinta tabla sin cuerpo");
  assert.ok(equalChanges.includes("adt-diff-empty"));
});

test("form.logo.delete y form.image.update son modificaciones; borrados y duplicados no", () => {
  for (const action of ["form.logo.delete", "form.image.update", "form.logo.update"]) {
    assert.equal(isAuditModification(action), true, action);
  }
  for (const action of ["form.delete", "user.delete", "entity.delete", "access_url.delete", "form.duplicate", "form.create"]) {
    assert.equal(isAuditModification(action), false, action);
  }
});

test("logo e imagen muestran la versión cuando cambia ?v= y «—» cuando se quita el logo", async (t) => {
  const env = await loadModules();
  t.after(() => env.close());

  const replaced = env.render({
    action: "form.logo.update",
    details: {
      changes: {
        before: { logo: "/form-logos/f-1.png?v=100" },
        after: { logo: "/form-logos/f-1.png?v=200" },
      },
    },
  }, "es");
  assert.ok(replaced.includes("<th scope=\"row\">Logotipo</th>"));
  assert.ok(replaced.includes("/form-logos/f-1.png · v100"), "antes muestra la versión previa");
  assert.ok(replaced.includes("/form-logos/f-1.png · v200"), "después muestra la versión nueva");
  assert.ok(replaced.includes('title="/form-logos/f-1.png?v=100"'), "la URL completa queda en title");

  const imageEn = env.render({
    action: "form.image.update",
    details: {
      changes: {
        before: { image: "/form-images/f-1/q1.png?v=10" },
        after: { image: "/form-images/f-1/q1.png?v=20" },
      },
    },
  }, "en");
  assert.ok(imageEn.includes('<th scope="row">Block image</th>'));
  assert.ok(imageEn.includes("/form-images/f-1/q1.png · v10") && imageEn.includes("/form-images/f-1/q1.png · v20"));

  const removedLog = {
    action: "form.logo.delete",
    details: { changes: { before: { logo: "/form-logos/f-1.png?v=100" }, after: {} } },
  };
  const removedChanges = getAuditChanges(removedLog);
  assert.equal(removedChanges.rows.length, 1, "after.logo ausente sigue siendo una fila de cambio real");
  const removed = env.render(removedLog, "es");
  assert.ok(removed.startsWith('<div class="adt-diff"><table class="adt-diff-table">'));
  assert.ok(removed.includes('<td class="adt-diff-after"><span class="adt-nil">—</span></td>'), "logo quitado se ve como —");
});
