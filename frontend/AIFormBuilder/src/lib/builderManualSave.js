const SAVE_FIELDS = ["title", "description", "theme", "questions", "settings"];
const popstateManagers = new WeakMap();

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

export function installBuilderPopstateGuard({
  windowTarget,
  currentUrl,
  onNavigateRequest,
}) {
  let manager = popstateManagers.get(windowTarget);
  if (!manager) {
    initializeBuilderPopstateGuard(windowTarget);
    manager = popstateManagers.get(windowTarget);
  }

  const guard = {
    currentHistoryState: windowTarget.history.state,
    currentUrl,
    onNavigateRequest,
  };
  manager.activeGuard = guard;

  return () => {
    if (manager.activeGuard === guard) manager.activeGuard = null;
  };
}

export function initializeBuilderPopstateGuard(windowTarget) {
  if (popstateManagers.has(windowTarget)) return () => {};

  const manager = { activeGuard: null };
  const handlePopState = (event) => {
    const guard = manager.activeGuard;
    if (!guard) return;
    event.stopImmediatePropagation();
    const { pathname, search, hash } = windowTarget.location;
    const destination = `${pathname}${search}${hash}`;
    windowTarget.history.pushState(guard.currentHistoryState, "", guard.currentUrl);
    guard.onNavigateRequest(destination, event.state?.usr);
  };

  windowTarget.addEventListener("popstate", handlePopState, true);
  popstateManagers.set(windowTarget, manager);
  return () => {
    windowTarget.removeEventListener("popstate", handlePopState, true);
    popstateManagers.delete(windowTarget);
  };
}
