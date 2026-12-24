import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

const createFlowUrl = new URL("../src/lib/entityUserCreate.js", import.meta.url);
const createFlow = existsSync(fileURLToPath(createFlowUrl))
  ? await import(createFlowUrl.href)
  : null;

const usersPage = readFileSync(
  new URL("../src/pages/entity-admin/EntityUsers.jsx", import.meta.url),
  "utf8",
);
const createFields = readFileSync(
  new URL("../src/components/admin/EntityUserCreateFields.jsx", import.meta.url),
  "utf8",
);
const translations = readFileSync(
  new URL("../src/contexts/LanguageContext.jsx", import.meta.url),
  "utf8",
);

test("Generate stages a URL for account creation without calling the URL API", () => {
  const start = usersPage.indexOf("const generateUrl =");
  const branch = usersPage.indexOf('if (modal?.mode === "create")', start);
  const end = usersPage.indexOf("setGenerating(true)", branch);

  assert.ok(start >= 0 && branch > start && end > branch);
  const createBranch = usersPage.slice(branch, end);
  assert.match(createBranch, /setCreateUrlPending\(true\)/);
  assert.doesNotMatch(createBranch, /createAccessUrl|regenerateAccessUrl/);
});

test("Create payload keeps a selected canonical URL and omits an empty URL id", () => {
  const createEntityUserPayload = createFlow?.createEntityUserPayload;
  assert.equal(typeof createEntityUserPayload, "function");

  assert.deepEqual(
    createEntityUserPayload({
      name: "Ana García",
      email: "ana@example.org",
      username: "",
      accessUrlId: "",
    }),
    { name: "Ana García", email: "ana@example.org", username: undefined },
  );
  assert.deepEqual(
    createEntityUserPayload({
      name: "Ana García",
      email: "ana@example.org",
      username: "ana",
      accessUrlId: "canonical-url-id",
    }),
    {
      name: "Ana García",
      email: "ana@example.org",
      username: "ana",
      accessUrlId: "canonical-url-id",
    },
  );
});

test("create modal exposes existing access URLs and confirms deferred URL creation in both languages", () => {
  assert.match(createFields, /<AccessUrlField/);
  assert.match(createFields, /accessUrlOptions/);
  assert.match(createFields, /createUrlPending/);
  for (const key of [
    "entityCreatorAccessPending",
    "entityCreatorAccessQueued",
    "entityCreatorGenerateAccess",
  ]) {
    assert.equal(
      (translations.match(new RegExp(`\\b${key}:`, "g")) || []).length,
      2,
      `${key} needs English and Spanish copy`,
    );
  }
});

test("Create success refreshes committed user rows; failure keeps the modal open", () => {
  const createStart = usersPage.indexOf("const { mail } = await entityAdminApi.createUser");
  const closeIndex = usersPage.indexOf("setModal(null)", createStart);
  const refreshIndex = usersPage.indexOf("load()", closeIndex);
  const catchIndex = usersPage.indexOf("} catch (err) {", refreshIndex);

  assert.ok(createStart >= 0 && closeIndex > createStart && refreshIndex > closeIndex);
  assert.ok(catchIndex > refreshIndex);
  assert.match(usersPage.slice(createStart, catchIndex), /createEntityUserPayload\(values\)/);
  assert.doesNotMatch(usersPage.slice(createStart, catchIndex), /setGenerated/);
});
