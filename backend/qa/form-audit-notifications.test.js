import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { pool } from "../config/db.js";
import * as formController from "../controllers/form.controller.js";
import * as formService from "../services/form.service.js";
import { addStatsClient, removeStatsClient } from "../services/realtimeStats.js";

const actor = {
  _id: "10000000-0000-4000-8000-000000000001",
  role: "entity_admin",
  entityId: "10000000-0000-4000-8000-000000000002",
};
const formId = "20000000-0000-4000-8000-000000000001";
const logoDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../public/form-logos",
);

function formRow(overrides = {}) {
  return {
    id: formId,
    owner: actor._id,
    title: "Original form",
    description: "",
    theme: "modern",
    status: "draft",
    creation_source: "blank",
    slug: "original-form",
    questions: [{ id: "question-1", type: "short_text", label: "Question" }],
    settings: { logo: "", primaryColor: "#123456" },
    views: 0,
    response_count: 0,
    is_favorite: false,
    is_archived: false,
    published_at: null,
    entity_id: actor.entityId,
    category_id: null,
    visibility: "public",
    ...overrides,
  };
}

function createDatabase({ forms = [], failAction = null } = {}) {
  const state = { forms: structuredClone(forms), auditLogs: [], notifications: [] };
  const queries = [];
  let transactionState = null;
  let nextForm = 0;
  let nextAudit = 0;
  let commitCount = 0;

  function execute(text, params = [], target = state) {
    queries.push({ text, params, transactional: target !== state });
    if (/SELECT \* FROM forms WHERE id = \$1/i.test(text)) {
      return { rows: target.forms.filter((form) => form.id === params[0]) };
    }
    if (/SELECT f\.id, f\.title, e\.name AS entity_name/i.test(text)) {
      const ids = params[0].map(String);
      return {
        rows: target.forms
          .filter((form) => ids.includes(String(form.id)))
          .map((form) => ({ id: form.id, title: form.title, entity_name: "Test entity" })),
      };
    }
    if (/SELECT name, email FROM users WHERE id = \$1/i.test(text)) {
      return { rows: [{ name: "Entity admin", email: "admin@example.test" }] };
    }
    if (/INSERT INTO forms/i.test(text)) {
      nextForm += 1;
      const row = formRow({
        id: `20000000-0000-4000-8000-${String(nextForm).padStart(12, "0")}`,
        owner: params[0],
        title: params[1],
        description: params[2],
        theme: params[3],
        status: params[4],
        slug: params[5],
        questions: JSON.parse(params[6]),
        settings: JSON.parse(params[7]),
        published_at: params[8],
        creation_source: params[9],
        entity_id: params[10],
        category_id: params[11],
        visibility: params[12],
      });
      target.forms.push(row);
      return { rows: [row] };
    }
    if (/UPDATE forms\s+SET settings = jsonb_set/i.test(text)) {
      const row = target.forms.find((form) => form.id === params[0]);
      if (!row) return { rows: [] };
      row.settings = { ...row.settings, logo: JSON.parse(params[1]) };
      return { rows: [row] };
    }
    if (/UPDATE forms\s+SET/i.test(text)) {
      const row = target.forms.find((form) => form.id === params[0]);
      if (!row) return { rows: [] };
      const columns = {
        title: "title",
        description: "description",
        theme: "theme",
        status: "status",
        is_favorite: "is_favorite",
        is_archived: "is_archived",
        entity_id: "entity_id",
        category_id: "category_id",
        visibility: "visibility",
        updated_by: "updated_by",
        questions: "questions",
        settings: "settings",
      };
      for (const [column, property] of Object.entries(columns)) {
        const match = text.match(new RegExp(`(?:SET|,)\\s*${column}\\s*=\\s*\\$(\\d+)`, "i"));
        if (!match) continue;
        const value = params[Number(match[1]) - 1];
        row[property] = ["questions", "settings"].includes(column)
          ? JSON.parse(value)
          : value;
      }
      return { rows: [row] };
    }
    if (/DELETE FROM forms WHERE id = \$1/i.test(text)) {
      target.forms = target.forms.filter((form) => form.id !== params[0]);
      return { rows: [] };
    }
    if (/INSERT INTO audit_logs/i.test(text)) {
      if (params[2] === failAction) throw new Error(`simulated ${failAction} audit failure`);
      nextAudit += 1;
      const row = {
        id: `40000000-0000-4000-8000-${String(nextAudit).padStart(12, "0")}`,
        action: params[2],
        entity_type: params[3],
        entity_id: params[4],
        details: JSON.parse(params[7]),
      };
      target.auditLogs.push(row);
      return { rows: [{ id: row.id }] };
    }
    if (/INSERT INTO notifications/i.test(text)) {
      if (/SELECT u\.id/i.test(text)) {
        for (const userId of ["superadmin-1", "superadmin-2"]) {
          target.notifications.push({ userId, auditLogId: params[0], formId: null });
        }
      } else if (!target.notifications.some((notice) => notice.formId === params[1])) {
        target.notifications.push({
          userId: params[0],
          formId: params[1],
          auditLogId: null,
        });
      }
      return { rows: [] };
    }
    return { rows: [] };
  }

  return {
    state,
    queries,
    get transactionOpen() { return transactionState !== null; },
    get commitCount() { return commitCount; },
    async poolQuery(text, params) {
      return execute(text, params, state);
    },
    async connect() {
      return {
        async query(text, params) {
          if (/^BEGIN$/i.test(text)) {
            queries.push({ text, params, transactional: true });
            transactionState = structuredClone(state);
            return { rows: [] };
          }
          if (/^COMMIT$/i.test(text)) {
            queries.push({ text, params, transactional: true });
            Object.assign(state, transactionState);
            transactionState = null;
            commitCount += 1;
            return { rows: [] };
          }
          if (/^ROLLBACK$/i.test(text)) {
            queries.push({ text, params, transactional: true });
            transactionState = null;
            return { rows: [] };
          }
          return execute(text, params, transactionState || state);
        },
        release() {},
      };
    },
  };
}

async function withDatabase(database, run) {
  const originalQuery = pool.query;
  const originalConnect = pool.connect;
  pool.query = database.poolQuery;
  pool.connect = database.connect;
  try {
    return await run();
  } finally {
    pool.query = originalQuery;
    pool.connect = originalConnect;
  }
}

async function invoke(handler, { body = {}, params = {}, file } = {}) {
  let statusCode = 200;
  let payload;
  let error;
  const req = {
    user: actor,
    body,
    params,
    file,
    ip: "127.0.0.1",
    headers: { "user-agent": "form-audit-test" },
  };
  const res = {
    status(code) { statusCode = code; return this; },
    json(value) { payload = value; return value; },
  };
  await handler(req, res, (caught) => { error = caught; });
  return { statusCode, payload, error };
}

test("confirmed form mutations produce transactional audits and notify active superadmins", async () => {
  const database = createDatabase({ forms: [formRow()] });
  const events = [];
  const response = {
    write(payload) {
      events.push({
        payload,
        transactionOpen: database.transactionOpen,
        commitCount: database.commitCount,
      });
    },
  };
  addStatsClient(`form:${formId}`, response);
  addStatsClient(`entity:${actor.entityId}`, response);

  try {
    await withDatabase(database, async () => {
      const created = await invoke(formController.createForm, {
        body: { title: "Created", questions: [{ id: "q2", label: "New question" }] },
      });
      assert.equal(created.error, undefined);

      const template = await invoke(formController.createForm, {
        body: {
          title: "From template",
          creationSource: "template",
          questions: [{ id: "q3", label: "Template question" }],
        },
      });
      assert.equal(template.error, undefined);

      const updated = await invoke(formController.updateForm, {
        params: { id: formId },
        body: { title: "Updated form" },
      });
      assert.equal(updated.error, undefined);

      const visibility = await invoke(formController.setFormVisibility, {
        params: { id: formId },
        body: { visibility: "private" },
      });
      assert.equal(visibility.error, undefined);

      const published = await invoke(formController.publishForm, {
        params: { id: formId },
        body: { publish: true },
      });
      assert.equal(published.error, undefined);
      const unpublished = await invoke(formController.publishForm, {
        params: { id: formId },
        body: { publish: false },
      });
      assert.equal(unpublished.error, undefined);

      const duplicated = await invoke(formController.duplicateForm, {
        params: { id: formId },
      });
      assert.equal(duplicated.error, undefined);
      const duplicateId = duplicated.payload.data.form._id;

      const uploadedLogo = await invoke(formController.uploadFormLogo, {
        params: { id: formId },
        file: { buffer: Buffer.from("new logo"), mimetype: "image/png" },
      });
      assert.equal(uploadedLogo.error, undefined);
      assert.deepEqual(
        await fs.readFile(path.join(logoDirectory, `${formId}.png`)),
        Buffer.from("new logo"),
      );

      const deletedLogo = await invoke(formController.deleteFormLogo, {
        params: { id: formId },
      });
      assert.equal(deletedLogo.error, undefined);
      await assert.rejects(
        fs.access(path.join(logoDirectory, `${formId}.png`)),
        { code: "ENOENT" },
      );

      const deleted = await invoke(formController.deleteForm, {
        params: { id: duplicateId },
      });
      assert.equal(deleted.error, undefined);

      assert.deepEqual(
        database.state.auditLogs.map((log) => log.action),
        [
          "form.create",
          "form.create_from_template",
          "form.update",
          "form.visibility.changed",
          "form.publish",
          "form.publish",
          "form.duplicate",
          "form.logo.update",
          "form.logo.delete",
          "form.delete",
        ],
      );
      assert.deepEqual(
        database.state.auditLogs.filter((log) => log.action === "form.publish")
          .map((log) => log.details.published),
        [true, false],
      );
      // Cada mutación de formulario guarda su diff real antes/después en details.changes.
      const logsByAction = (action) =>
        database.state.auditLogs.filter((log) => log.action === action);
      assert.deepEqual(logsByAction("form.update")[0].details.changes, {
        before: { title: "Original form" },
        after: { title: "Updated form" },
      });
      assert.deepEqual(logsByAction("form.visibility.changed")[0].details.changes, {
        before: { visibility: "public" },
        after: { visibility: "private" },
      });
      assert.deepEqual(
        logsByAction("form.publish").map((log) => [
          log.details.changes?.before?.status,
          log.details.changes?.after?.status,
        ]),
        [
          ["draft", "published"],
          ["published", "draft"],
        ],
      );
      assert.match(
        logsByAction("form.logo.update")[0].details.changes?.after?.logo || "",
        /^\/form-logos\//,
      );
      assert.equal(
        database.state.notifications.filter((notice) => notice.auditLogId).length,
        database.state.auditLogs.length * 2,
      );
      assert.ok(
        database.queries
          .filter((query) => /INSERT INTO audit_logs|INSERT INTO notifications/i.test(query.text))
          .every((query) => query.transactional),
      );
      assert.ok(
        events.length > 0 &&
          events.every((event) => !event.transactionOpen && event.commitCount > 0),
      );
    });
  } finally {
    removeStatsClient(`form:${formId}`, response);
    removeStatsClient(`entity:${actor.entityId}`, response);
    await fs.rm(path.join(logoDirectory, `${formId}.png`), { force: true });
  }
});

test("validation failures and no-op visibility changes do not notify", async () => {
  const database = createDatabase({ forms: [formRow({ questions: [] })] });
  await withDatabase(database, async () => {
    const visibility = await invoke(formController.setFormVisibility, {
      params: { id: formId },
      body: { visibility: "public" },
    });
    const publishEmpty = await formService.setPublishState(
      formId,
      actor,
      true,
    ).catch((error) => error);
    const restrictedWithoutEntity = await formService.createForm(
      { _id: actor._id, role: null, entityId: null },
      { visibility: "private" },
    ).catch((error) => error);

    assert.equal(visibility.error, undefined);
    assert.equal(publishEmpty.message, "Add at least one question before publishing");
    assert.equal(restrictedWithoutEntity.statusCode, 400);
    assert.equal(database.state.auditLogs.length, 0);
    assert.equal(database.state.notifications.length, 0);
  });
});

test("an audit failure rolls back a form edit and its notifications", async () => {
  const database = createDatabase({
    forms: [formRow()],
    failAction: "form.update",
  });
  const events = [];
  const response = { write: (payload) => events.push(payload) };
  addStatsClient(`form:${formId}`, response);

  try {
    await withDatabase(database, async () => {
      const result = await invoke(formController.updateForm, {
        params: { id: formId },
        body: { title: "Should roll back" },
      });

      assert.match(result.error?.message || "", /simulated form\.update audit failure/);
      assert.equal(database.state.forms[0].title, "Original form");
      assert.equal(database.state.auditLogs.length, 0);
      assert.equal(database.state.notifications.length, 0);
      assert.equal(events.length, 0);
      assert.ok(database.queries.some((query) => /ROLLBACK/i.test(query.text)));
    });
  } finally {
    removeStatsClient(`form:${formId}`, response);
  }
});

test("a failed logo transaction restores the previous file and database reference", async () => {
  const testFormId = randomUUID();
  const logoPath = path.join(logoDirectory, `${testFormId}.png`);
  const previousUrl = `/form-logos/${testFormId}.png?v=1`;
  const database = createDatabase({
    forms: [formRow({
      id: testFormId,
      settings: { logo: previousUrl, primaryColor: "#123456" },
    })],
    failAction: "form.logo.update",
  });
  await fs.mkdir(logoDirectory, { recursive: true });
  await fs.writeFile(logoPath, Buffer.from("previous logo"));

  try {
    await withDatabase(database, async () => {
      const result = await formService.setFormLogo(
        testFormId,
        actor,
        { buffer: Buffer.from("replacement logo"), mimetype: "image/png" },
      ).catch((error) => error);

      assert.match(String(result?.message || ""), /simulated form\.logo\.update audit failure/);
      assert.equal(database.state.forms[0].settings.logo, previousUrl);
      assert.equal((await fs.readFile(logoPath)).toString(), "previous logo");
      assert.equal(database.state.auditLogs.length, 0);
      assert.equal(database.state.notifications.length, 0);
    });
  } finally {
    await fs.rm(logoPath, { force: true });
  }
});
