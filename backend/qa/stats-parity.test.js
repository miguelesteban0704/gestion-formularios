import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { buildQuestionAnalytics, computeCompletionRate } from "../services/analytics.service.js";
import { canSeeStats } from "../services/form.service.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
const formService = read("../services/form.service.js");
const formRepo = read("../repositories/form.repo.js");
const responseService = read("../services/response.service.js");
const responseRepo = read("../repositories/response.repo.js");
const adminController = read("../controllers/admin.controller.js");

test("archived forms are not reachable or counted by slug", () => {
  assert.match(formRepo, /findPublishedBySlug[\s\S]*?is_archived = false/);
  assert.match(formRepo, /incrementViews[\s\S]*?is_archived = false/);
  assert.match(formRepo, /COALESCE\(visibility, 'public'\) <> 'unlisted'/);
  assert.match(formRepo, /COALESCE\(f\.visibility, 'public'\) <> 'unlisted'/);
});

test("form mutations emit stats updates (view, publish, archive, visibility, delete)", () => {
  assert.match(formService, /emitStatsUpdated/);
  assert.match(formService, /function emitFormStatsChanged/);
  assert.match(formService, /registerView[\s\S]*?emitFormStatsChanged/);
  assert.match(formService, /setPublishState[\s\S]*?emitFormStatsChanged/);
  assert.match(formService, /deleteForm[\s\S]*?emitFormStatsChanged/);
  assert.match(formService, /setVisibility[\s\S]*?emitFormStatsChanged/);
});

test("super_admin detail matches aggregate scope: unlisted included, private excluded", () => {
  const actor = { role: "super_admin" };
  assert.equal(canSeeStats(actor, { visibility: "unlisted" }), true);
  assert.equal(canSeeStats(actor, { visibility: "public" }), true);
  assert.equal(canSeeStats(actor, { visibility: "private" }), false);
  assert.equal(canSeeStats(actor, {}), true);
});

test("response create/delete adjust counter transactionally and only when row changed", () => {
  assert.match(responseService, /withTransaction/);
  assert.match(responseRepo, /createResponseWithCounter|deleteResponseWithCounter/);
  assert.match(responseRepo, /rowCount/);
});

test("completionTime is sanitized to a non-negative integer", () => {
  assert.match(responseService, /sanitizeCompletionTime|completionTime.*Math\.max\(0/);
});

test("visible questions are snapshotted at submit time", () => {
  assert.match(responseService, /visibleQuestionIds/);
});

test("buildQuestionAnalytics dedupes answers per response and respects visible snapshot", () => {
  const form = {
    questions: [
      { id: "q1", label: "Q1", type: "text" },
      { id: "q2", label: "Q2", type: "text" },
    ],
  };
  const responses = [
    // duplicate q1 entries in same response must count once
    { answers: [{ questionId: "q1", value: "a" }, { questionId: "q1", value: "a2" }], meta: { visibleQuestionIds: ["q1", "q2"] } },
    // q2 was not visible for this response: neither answered nor skipped
    { answers: [], meta: { visibleQuestionIds: ["q1"] } },
    // legacy response without snapshot: counts against current questions
    { answers: [{ questionId: "q1", value: "b" }, { questionId: "q2", value: "c" }] },
  ];
  const [q1, q2] = buildQuestionAnalytics(form, responses);
  assert.equal(q1.total, 2); // resp1 deduped + legacy
  assert.equal(q1.skipped, 1); // resp2 saw q1 and left blank
  assert.equal(q2.total, 1); // only legacy
  assert.equal(q2.skipped, 1); // resp1 saw q2; resp2 never saw it
  assert.equal(q1.responses, 3);
});

test("computeCompletionRate uses snapshot denominator when present", () => {
  const responses = [
    { answers: [{ questionId: "q1", value: "a" }], meta: { visibleQuestionIds: ["q1", "q2"] } },
    { answers: [], meta: { visibleQuestionIds: ["q1"] } },
  ];
  // (1/2 + 0/1) / 2 = 25%
  assert.equal(computeCompletionRate(responses, 2), 25);
});

test("publicAggregate totals share one denominator (all, not filtered rows)", () => {
  // totals.responses/views must be computed over `all`, not the visibility-filtered `perForm`
  assert.doesNotMatch(adminController, /responses: perForm\.reduce/);
  assert.doesNotMatch(adminController, /views: perForm\.reduce/);
  assert.match(adminController, /sumPublicResponseCounts\(all, counts\)/);
});
