import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (relative) =>
  readFileSync(new URL(`../${relative}`, import.meta.url), "utf8");

test("a late response from the previous filter cannot replace the selected category", async () => {
  const module = await import("../src/lib/formsRequestGuard.js").catch(() => null);
  assert.ok(module?.createFormsRequestGuard, "forms request guard is available");

  const guard = module.createFormsRequestGuard();
  let visibleForms = [];
  const publishedRequest = guard.begin();
  const draftsRequest = guard.begin();

  guard.runIfCurrent(draftsRequest, () => {
    visibleForms = [{ _id: "draft-1" }];
  });
  guard.runIfCurrent(publishedRequest, () => {
    visibleForms = [{ _id: "published-1" }];
  });

  assert.deepEqual(visibleForms, [{ _id: "draft-1" }]);
});

test("the form list applies response state only for the current request", () => {
  const useForms = read("src/hooks/useForms.js");
  assert.match(useForms, /createFormsRequestGuard/);
  assert.match(useForms, /runIfCurrent/);
});

test("filter cards have one animation owner and a responsive, reversible transition", async () => {
  const css = read("src/index.css");
  assert.doesNotMatch(css, /\.fb-grid>\s*\*\s*\{\s*animation:/);

  const motion = await import("../src/components/forms/filterMotion.js");
  assert.ok(motion.FILTER_EXIT_SECONDS <= 0.3);
  assert.ok(motion.FILTER_ENTER_SECONDS <= 0.3);
  assert.equal(motion.FILTER_EXIT_TO, motion.FILTER_ENTER_FROM);
});
