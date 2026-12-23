const SAVE_FIELDS = ["title", "description", "theme", "questions", "settings"];

export function createBuilderSaveController({ update, onStateChange }) {
  let draftRevision = 0;
  let savedRevision = 0;
  let pendingSave = null;
  let generation = 0;

  const hasChanges = () => draftRevision !== savedRevision;

  const save = async (formId, form) => {
    if (pendingSave) {
      await pendingSave;
      if (!hasChanges()) return true;
      return save(formId, form);
    }
    if (!hasChanges()) return true;

    const submittedRevision = draftRevision;
    const submittedGeneration = generation;
    const payload = Object.fromEntries(
      SAVE_FIELDS.map((field) => [field, structuredClone(form[field])]),
    );
    onStateChange("saving");
    const request = Promise.resolve().then(() => update(formId, payload));
    pendingSave = request;

    try {
      await request;
      if (submittedGeneration !== generation) return false;
      savedRevision = submittedRevision;
      const current = submittedRevision === draftRevision;
      onStateChange(current ? "saved" : "dirty");
      return current;
    } catch (error) {
      if (submittedGeneration === generation) onStateChange("dirty");
      throw error;
    } finally {
      if (pendingSave === request) pendingSave = null;
    }
  };

  return {
    reset() {
      generation += 1;
      draftRevision = 0;
      savedRevision = 0;
      pendingSave = null;
      onStateChange("saved");
    },
    markDirty() {
      draftRevision += 1;
      onStateChange("dirty");
    },
    hasChanges,
    save,
    waitForPending() {
      return pendingSave ?? Promise.resolve();
    },
  };
}

export async function resolveBuilderExit({ choice, save, navigate }) {
  if (choice === "save" && !(await save())) return false;
  if (choice !== "save" && choice !== "discard") return false;
  navigate();
  return true;
}

export async function publishBuilderDraft({ hasChanges, save, publish }) {
  if (hasChanges() && !(await save())) return false;
  await publish();
  return true;
}
