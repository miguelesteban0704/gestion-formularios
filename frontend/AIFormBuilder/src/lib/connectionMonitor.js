const EXTERNAL_PROBE_URLS = [
  "https://www.google.com/generate_204",
  "https://clients3.google.com/generate_204",
];

const PROBE_TIMEOUT_MS = 3000;
const OFFLINE_FAILURE_THRESHOLD = 2;

export async function probeInternet(fetchFn = globalThis.fetch) {
  for (const url of EXTERNAL_PROBE_URLS) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);

    try {
      await fetchFn(url, {
        method: "GET",
        cache: "no-store",
        mode: "no-cors",
        signal: controller.signal,
      });
      return true;
    } catch {
      // A failed request to an external host is evidence of lost connectivity.
    } finally {
      clearTimeout(timeout);
    }
  }

  return false;
}

export function createConnectionMonitor({
  windowTarget,
  documentTarget,
  navigatorTarget,
  probeInternet: probe,
  onOffline,
  onOnline,
  setTimeoutFn = setTimeout,
  clearTimeoutFn = clearTimeout,
  intervalMs = 5000,
}) {
  let started = false;
  let online = null;
  let failureCount = 0;
  let generation = 0;
  let checking = false;
  let checkRequested = false;
  let timer = null;

  const setOnline = (nextOnline) => {
    const previousOnline = online;
    if (previousOnline === nextOnline) return;

    online = nextOnline;
    if (!nextOnline) {
      if (previousOnline !== false) onOffline();
    } else if (previousOnline === false) {
      onOnline();
    }
  };

  const scheduleCheck = () => {
    if (!started || timer !== null) return;
    timer = setTimeoutFn(() => {
      timer = null;
      void checkNow();
    }, intervalMs);
  };

  const checkNow = async () => {
    if (!started) return;
    if (checking) {
      checkRequested = true;
      generation += 1;
      return;
    }

    if (timer !== null) {
      clearTimeoutFn(timer);
      timer = null;
    }

    checking = true;
    do {
      checkRequested = false;
      const currentGeneration = ++generation;

      if (!navigatorTarget.onLine) {
        failureCount = OFFLINE_FAILURE_THRESHOLD;
        setOnline(false);
        continue;
      }

      let reachable = false;
      try {
        reachable = await probe();
      } catch {
        reachable = false;
      }

      if (!started || currentGeneration !== generation) continue;

      if (!navigatorTarget.onLine || !reachable) {
        failureCount += 1;
        if (!navigatorTarget.onLine || failureCount >= OFFLINE_FAILURE_THRESHOLD) {
          failureCount = OFFLINE_FAILURE_THRESHOLD;
          setOnline(false);
        }
      } else {
        failureCount = 0;
        setOnline(true);
      }
    } while (checkRequested && started);

    checking = false;
    scheduleCheck();
  };

  const handleOffline = () => {
    // A newer browser event must win over any probe already in flight.
    generation += 1;
    failureCount = OFFLINE_FAILURE_THRESHOLD;
    setOnline(false);
  };

  const handleOnline = () => {
    void checkNow();
  };

  const handleVisibilityChange = () => {
    if (!documentTarget.hidden) void checkNow();
  };

  return {
    start() {
      if (started) return;
      started = true;
      windowTarget.addEventListener("offline", handleOffline);
      windowTarget.addEventListener("online", handleOnline);
      documentTarget.addEventListener("visibilitychange", handleVisibilityChange);
      void checkNow();
    },
    stop() {
      if (!started) return;
      started = false;
      generation += 1;
      checkRequested = false;
      if (timer !== null) {
        clearTimeoutFn(timer);
        timer = null;
      }
      windowTarget.removeEventListener("offline", handleOffline);
      windowTarget.removeEventListener("online", handleOnline);
      documentTarget.removeEventListener("visibilitychange", handleVisibilityChange);
    },
  };
}
