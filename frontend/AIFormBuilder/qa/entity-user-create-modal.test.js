import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

test("the create form presents entity context, profile fields, and a clear access-link action", async () => {
  const vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "silent",
  });

  try {
    const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    let activeLanguage = "es";
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: { getItem: (key) => (key === "formly_language" ? activeLanguage : null) },
    });
    try {
      const [{ EntityUserCreateFields }, { LanguageProvider }, { useForm }] = await Promise.all([
        vite.ssrLoadModule("/src/components/admin/EntityUserCreateFields.jsx"),
        vite.ssrLoadModule("/src/contexts/LanguageContext.jsx"),
        import("react-hook-form"),
      ]);

      assert.equal(typeof EntityUserCreateFields, "function");

      const renderFields = ({
        displaySlug = "",
        accessUrlOptions = [],
        createUrlPending = false,
        accessUrlId = "",
      } = {}) => {
        function FormHarness() {
          const { control } = useForm({
            defaultValues: { name: "", email: "", username: "", accessUrlId },
          });
          return React.createElement(
            LanguageProvider,
            null,
            React.createElement(EntityUserCreateFields, {
              control,
              errors: {},
              entityId: "entity-1",
              entityName: "Instituto de Investigación",
              displaySlug,
              accessUrlOptions,
              createUrlPending,
              generating: false,
              busy: false,
              onGenerateUrl: () => {},
              onCopyUrl: () => {},
            }),
          );
        }

        return renderToStaticMarkup(React.createElement(FormHarness));
      };

      const emptyUrl = renderFields();
      assert.match(emptyUrl, /Instituto de Investigación/);
      assert.match(emptyUrl, /Datos del gestor/);
      assert.match(emptyUrl, /Acceso al panel/);
      assert.match(emptyUrl, /Generar al crear la cuenta/);
      assert.match(emptyUrl, /entity-user-name/);
      assert.match(emptyUrl, /entity-user-email/);
      assert.match(emptyUrl, /Usar un enlace compartido existente/);
      assert.doesNotMatch(emptyUrl, /\/a\/acceso-equipo/);

      const stagedUrl = renderFields({ createUrlPending: true });
      assert.match(stagedUrl, /El enlace compartido se creará junto con la cuenta/);
      assert.doesNotMatch(stagedUrl, /\/a\/[a-z0-9-]+/);

      const generatedUrl = renderFields({ displaySlug: "acceso-equipo" });
      assert.match(generatedUrl, /\/a\/acceso-equipo/);
      assert.match(generatedUrl, /aria-label="Copiar enlace de acceso"/);

      const existingUrl = renderFields({
        accessUrlId: "canonical-url",
        accessUrlOptions: [{
          _id: "canonical-url",
          slug: "acceso-compartido",
          entityId: "entity-1",
          entityName: "Instituto de Investigación",
          role: "form_creator",
          isActive: true,
          assignedUsers: [],
        }],
      });
      assert.match(existingUrl, /\/a\/acceso-compartido/);

      activeLanguage = "en";
      const english = renderFields();
      assert.match(english, /Manager details/);
      assert.match(english, /Dashboard access/);
      assert.match(english, /Use an existing shared link/);
      assert.match(english, /Generate on account creation/);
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
