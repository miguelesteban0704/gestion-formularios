export function createFormsRequestGuard() {
  let currentRequest = 0;

  return {
    begin() {
      currentRequest += 1;
      return currentRequest;
    },
    runIfCurrent(requestId, update) {
      if (requestId !== currentRequest) return false;
      update();
      return true;
    },
  };
}
