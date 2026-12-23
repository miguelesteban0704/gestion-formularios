import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

const saveModuleUrl = new URL("../src/lib/builderManualSave.js", import.meta.url);
const saveModule = existsSync(fileURLToPath(saveModuleUrl))
  ? await import(saveModuleUrl.href)
  : null;

function getSaveModule() {
  assert.ok(saveModule, "builder manual-save behavior is implemented");
  return saveModule;
}

test("draft edits stay local until Save submits the builder snapshot", async () => {
  const { createBuilderSaveController } = getSaveModule();
  const calls = [];
  const states = [];
  const controller = createBuilderSaveController({
    update: async (...args) => calls.push(args),
    onStateChange: (state) => states.push(state),
  });
  const form = {
    title: "Hiring survey",
    description: "For candidates",
    theme: { accent: "blue" },
    questions: [{ id: "question-1", type: "short_text" }],
    settings: { allowAnonymous: true },
    visibility: "public",
  };

  controller.reset();
  assert.equal(controller.hasChanges(), false);
  assert.equal(await controller.save("form-1", form), true);
  assert.deepEqual(calls, []);

  controller.markDirty();
  assert.deepEqual(calls, []);
  assert.equal(controller.hasChanges(), true);

  assert.equal(await controller.save("form-1", form), true);
  assert.deepEqual(calls, [[
    "form-1",
    {
      title: "Hiring survey",
      description: "For candidates",
      theme: { accent: "blue" },
      questions: [{ id: "question-1", type: "short_text" }],
      settings: { allowAnonymous: true },
    },
  ]]);
  assert.equal(controller.hasChanges(), false);
  assert.equal(states[states.length - 1], "saved");
});

test("an in-flight Save leaves edits made after its snapshot dirty", async () => {
  const { createBuilderSaveController } = getSaveModule();
  let resolveUpdate;
  const calls = [];
  const states = [];
  const controller = createBuilderSaveController({
    update: (...args) => {
      calls.push(args);
      if (calls.length === 1) {
        return new Promise((resolve) => { resolveUpdate = resolve; });
      }
      return Promise.resolve();
    },
    onStateChange: (state) => states.push(state),
  });
  const firstDraft = { title: "First title", questions: [], settings: {} };

  controller.reset();
  controller.markDirty();
  const firstSave = controller.save("form-1", firstDraft);
  await Promise.resolve();
  controller.markDirty();
  resolveUpdate();

  assert.equal(await firstSave, false);
  assert.equal(controller.hasChanges(), true);
  assert.equal(states[states.length - 1], "dirty");
  assert.equal(calls[0][1].title, "First title");

  assert.equal(
    await controller.save("form-1", { ...firstDraft, title: "Latest title" }),
    true,
  );
  assert.equal(calls[1][1].title, "Latest title");
  assert.equal(controller.hasChanges(), false);
});

test("a failed Save preserves the local draft and keeps it dirty", async () => {
  const { createBuilderSaveController } = getSaveModule();
  const error = new Error("network unavailable");
  const form = {
    title: "Unsaved title",
    description: "",
    theme: {},
    questions: [{ id: "question-1", label: "Local label" }],
    settings: {},
  };
  const before = structuredClone(form);
  const states = [];
  const controller = createBuilderSaveController({
    update: async () => { throw error; },
    onStateChange: (state) => states.push(state),
  });

  controller.reset();
  controller.markDirty();
  await assert.rejects(controller.save("form-1", form), error);

  assert.deepEqual(form, before);
  assert.equal(controller.hasChanges(), true);
  assert.equal(states[states.length - 1], "dirty");
});

test("leaving saves first or discards without an implicit save", async () => {
  const { resolveBuilderExit } = getSaveModule();
  const savedEvents = [];
  assert.equal(
    await resolveBuilderExit({
      choice: "save",
      save: async () => { savedEvents.push("save"); return true; },
      navigate: () => savedEvents.push("navigate"),
    }),
    true,
  );
  assert.deepEqual(savedEvents, ["save", "navigate"]);

  const failedEvents = [];
  assert.equal(
    await resolveBuilderExit({
      choice: "save",
      save: async () => false,
      navigate: () => failedEvents.push("navigate"),
    }),
    false,
  );
  assert.deepEqual(failedEvents, []);

  const discardedEvents = [];
  assert.equal(
    await resolveBuilderExit({
      choice: "discard",
      save: async () => discardedEvents.push("save"),
      navigate: () => discardedEvents.push("navigate"),
    }),
    true,
  );
  assert.deepEqual(discardedEvents, ["navigate"]);
});

test("publishing waits for pending edits to save and skips publish on save failure", async () => {
  const { publishBuilderDraft } = getSaveModule();
  const events = [];
  let resolveSave;
  const publishing = publishBuilderDraft({
    hasChanges: () => true,
    save: () => {
      events.push("save");
      return new Promise((resolve) => { resolveSave = resolve; });
    },
    publish: async () => events.push("publish"),
  });
  await Promise.resolve();
  assert.deepEqual(events, ["save"]);
  resolveSave(true);
  assert.equal(await publishing, true);
  assert.deepEqual(events, ["save", "publish"]);

  const failedEvents = [];
  assert.equal(
    await publishBuilderDraft({
      hasChanges: () => true,
      save: async () => false,
      publish: async () => failedEvents.push("publish"),
    }),
    false,
  );
  assert.deepEqual(failedEvents, []);
});
