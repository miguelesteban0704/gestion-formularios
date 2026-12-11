import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/* Contrato del opt-in `includeArchived` en el listado de formularios con
   scope: el panel carga UNA lista (activos y archivados) y filtra en
   cliente por pestaña. Sin el flag, el comportamiento histórico no cambia
   (activos fuera de `filter="archived"`), y con `filter="archived"` manda
   el filtro aunque el flag venga activado. */

const repo = readFileSync(new URL("../repositories/form.repo.js", import.meta.url), "utf8");
const controller = readFileSync(new URL("../controllers/form.controller.js", import.meta.url), "utf8");

test("includeArchivedEsOptInConDefectoSeguro", () => {
  assert.match(repo, /includeArchived = false/, "por defecto se excluyen los archivados");
  assert.match(
    repo,
    /else if \(!includeArchived\) where\.push\("f\.is_archived = false"\);/,
    "con el flag no se añade la restricción de archivados",
  );
});

test("elFiltroArchivedMandaSobreElFlag", () => {
  const archivedBranch = repo.indexOf('if (filter === "archived")');
  const includeBranch = repo.indexOf('else if (!includeArchived)');
  assert.ok(archivedBranch >= 0 && includeBranch > archivedBranch, "archived es la primera rama");
});

test("elControladorTraduceElParametroDeConsulta", () => {
  assert.match(controller, /includeArchived === "true" \|\| includeArchived === "1"/);
  assert.match(controller, /includeArchived: includeArchived === "true"/, "el flag llega al servicio");
});
