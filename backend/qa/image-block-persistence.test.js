import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { pool } from "../config/db.js";
import * as formRepo from "../repositories/form.repo.js";
import * as formImageUtils from "../utils/formImages.js";
import * as formImageService from "../services/formImage.service.js";

const actor = {
  _id: "10000000-0000-4000-8000-000000000001",
  role: "form_creator",
  entityId: "10000000-0000-4000-8000-000000000002",
};
const formId = "20000000-0000-4000-8000-000000000001";
const questionId = "q_my3llso9_7898";
const imageDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../public/form-images",
);

function formRow(overrides = {}) {
  return {
    id: formId,
    owner: actor._id,
    title: "Gestión de Formularios",
    description: "",
    theme: "modern",
    status: "draft",
    creation_source: "blank",
    slug: "gestion",
    questions: [
      { id: questionId, type: "image", label: "Bloque de imagen", content: "" },
      { id: "q_title", type: "short_text", label: "Título" },
    ],
    settings: {},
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

async function withDatabase(forms, fn) {
  const state = { forms: structuredClone(forms), auditLogs: [] };
  function execute(text, params = []) {
    if (/SELECT \* FROM forms WHERE id = \$1/i.test(text)) {
      return { rows: state.forms.filter((form) => form.id === params[0]) };
    }
    if (/SELECT name, email FROM users WHERE id = \$1/i.test(text)) {
      return { rows: [{ name: "Creator", email: "creator@example.test" }] };
    }
    if (/UPDATE forms\s+SET/i.test(text)) {
      const row = state.forms.find((form) => form.id === params[0]);
      if (!row) return { rows: [] };
      for (const [column, property] of [["questions", "questions"], ["updated_by", "updated_by"]]) {
        const match = text.match(new RegExp(`(?:SET|,)\\s*${column}\\s*=\\s*\\$(\\d+)`, "i"));
        if (!match) continue;
        const value = params[Number(match[1]) - 1];
        row[property] = column === "questions" ? JSON.parse(value) : value;
      }
      return { rows: [row] };
    }
    if (/INSERT INTO audit_logs/i.test(text)) {
      state.auditLogs.push({ action: params[2], details: JSON.parse(params[7]) });
      return { rows: [{ id: "audit-1" }] };
    }
    return { rows: [] };
  }
  const originalQuery = pool.query;
  const originalConnect = pool.connect;
  pool.query = async (text, params = []) => execute(text, params);
  pool.connect = async () => ({
    query: (text, params = []) => execute(text, params),
    release() {},
  });
  try {
    await fn(state);
  } finally {
    pool.query = originalQuery;
    pool.connect = originalConnect;
  }
}

test("las URL blob: efímeras se descartan al leer y al guardar el formulario", () => {
  const stale = "blob:https://localhost:5173/4e00ae9a-78c7-4194-bb2f-2c5fb015d665";
  const durable = "/form-images/20000000-0000-4000-8000-000000000001/q_my3llso9_7898.png?v=1790000000000";
  const questions = [
    { id: "q1", type: "image", content: stale },
    { id: "q2", type: "image", content: durable },
    { id: "q3", type: "heading", content: "Hola" },
  ];
  const sanitized = formImageUtils.sanitizeQuestionContents(questions);
  assert.equal(sanitized[0].content, "");
  assert.equal(sanitized[1].content, durable);
  assert.equal(sanitized[2].content, "Hola");
  assert.equal(questions[0].content, stale, "no muta el original");

  const mapped = formRepo.mapForm(formRow({ questions }));
  assert.equal(mapped.questions[0].content, "");
  assert.equal(mapped.questions[1].content, durable);
});

test("la subida de un bloque de imagen persiste un archivo duradero y sanea la extensión", async () => {
  const formDir = path.join(imageDir, formId);
  await withDatabase([formRow()], async (state) => {
    const png = Buffer.from("PNG durable", "utf8");
    const updated = await formImageService.setFormImage(formId, actor, {
      buffer: png,
      mimetype: "image/png",
      questionId,
    });
    const content = updated.questions.find((q) => q.id === questionId).content;
    assert.match(content, new RegExp(`^/form-images/${formId}/${questionId}\\.png\\?v=\\d+$`));
    assert.equal((await fs.readFile(path.join(formDir, `${questionId}.png`))).toString(), "PNG durable");
    assert.equal(state.forms[0].questions.find((q) => q.id === questionId).content, content);
    assert.equal(state.auditLogs.at(-1).action, "form.image.update");
    assert.deepEqual(state.auditLogs.at(-1).details.changes, {
      before: {},
      after: { image: content },
    });

    await assert.rejects(
      formImageService.setFormImage(formId, actor, {
        buffer: Buffer.from("no soy imagen"),
        mimetype: "application/pdf",
        questionId,
      }),
      /imagen/i,
    );
    await assert.rejects(
      formImageService.setFormImage(formId, { ...actor, _id: "otro-usuario", entityId: "otra-entidad" }, {
        buffer: png,
        mimetype: "image/png",
        questionId,
      }),
      /permiso|forbidden|write|acceso|access/i,
    );
    await assert.rejects(
      formImageService.setFormImage(formId, actor, {
        buffer: png,
        mimetype: "image/png",
        questionId: "no_existe",
      }),
      /imagen|bloque/i,
    );
  });
  await formImageService.removeFormImages(formId);
});

test("al quitar o reemplazar la imagen se limpian los archivos ya no referenciados", async () => {
  const formDir = path.join(imageDir, formId);
  await fs.mkdir(formDir, { recursive: true });
  await fs.writeFile(path.join(formDir, `${questionId}.png`), "antes");
  await fs.writeFile(path.join(formDir, "viejo.gif"), "huérfano");
  const url1 = `/form-images/${formId}/${questionId}.png?v=1`;
  const url2 = `/form-images/${formId}/${questionId}.gif?v=2`;
  const questions = [{ id: questionId, type: "image", content: url2 }];
  await formImageService.cleanupUnusedFormImages(formId, questions);
  await assert.rejects(fs.access(path.join(formDir, `${questionId}.png`)));
  await assert.rejects(fs.access(path.join(formDir, "viejo.gif")));
  assert.equal(formImageUtils.parseFormImageUrl(url1).formId, formId);
  assert.deepEqual(formImageUtils.referencedFormImageFilenames(questions, formId), new Set([`${questionId}.gif`]));
  await formImageService.removeFormImages(formId);
});

test("duplicar y borrar un formulario copia y retira sus imágenes", async () => {
  const sourceDir = path.join(imageDir, formId);
  const copyId = "20000000-0000-4000-8000-000000000099";
  const copyDir = path.join(imageDir, copyId);
  await fs.mkdir(sourceDir, { recursive: true });
  await fs.writeFile(path.join(sourceDir, `${questionId}.png`), "imagen");
  const questions = [{ id: questionId, type: "image", content: `/form-images/${formId}/${questionId}.png?v=1` }];
  const rewritten = formImageUtils.rewriteFormImageFormId(questions, formId, copyId);
  assert.equal(rewritten[0].content, `/form-images/${copyId}/${questionId}.png?v=1`);
  await formImageService.copyFormImages(formId, copyId);
  assert.equal((await fs.readFile(path.join(copyDir, `${questionId}.png`))).toString(), "imagen");
  await formImageService.removeFormImages(copyId);
  await assert.rejects(fs.access(copyDir));
  await formImageService.removeFormImages(formId);
});
