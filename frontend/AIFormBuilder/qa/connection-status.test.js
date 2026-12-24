import assert from "node:assert/strict";
import test from "node:test";

const loadMonitor = () => import("../src/lib/connectionMonitor.js");

function createEventTarget() {
  const listeners = new Map();

  return {
    addEventListener(name, listener) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name).add(listener);
    },
    removeEventListener(name, listener) {
      listeners.get(name)?.delete(listener);
    },
    dispatch(name) {
      for (const listener of listeners.get(name) ?? []) listener();
    },
  };
}

function createTimers() {
  const pending = new Map();
  let nextId = 0;

  return {
    setTimeout(callback) {
      const id = ++nextId;
      pending.set(id, callback);
      return id;
    },
    clearTimeout(id) {
      pending.delete(id);
    },
  };
}

function deferred() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test("an available local API is not mistaken for an internet connection", async () => {
  const module = await loadMonitor();
  assert.equal(typeof module.probeInternet, "function");

  const requestedUrls = [];
  const online = await module.probeInternet(async (url) => {
    requestedUrls.push(url);
    if (url === "/api/health") return { ok: true };
    throw new TypeError("network unavailable");
  });

  assert.equal(online, false);
  assert.ok(requestedUrls.length > 0);
  assert.ok(requestedUrls.every((url) => url.startsWith("https://")));
});

test("disconnecting during a probe reports offline immediately and ignores stale success", async () => {
  const module = await loadMonitor();
  assert.equal(typeof module.createConnectionMonitor, "function");

  const windowTarget = createEventTarget();
  const documentTarget = createEventTarget();
  const navigatorTarget = { onLine: true };
  const timers = createTimers();
  const firstProbe = deferred();
  const transitions = [];
  let probeCount = 0;

  const monitor = module.createConnectionMonitor({
    windowTarget,
    documentTarget,
    navigatorTarget,
    probeInternet: () => {
      probeCount += 1;
      return probeCount === 1 ? firstProbe.promise : Promise.resolve(true);
    },
    onOffline: () => transitions.push("offline"),
    onOnline: () => transitions.push("online"),
    setTimeoutFn: timers.setTimeout,
    clearTimeoutFn: timers.clearTimeout,
  });

  monitor.start();
  await Promise.resolve();

  navigatorTarget.onLine = false;
  windowTarget.dispatch("offline");
  assert.deepEqual(transitions, ["offline"]);

  firstProbe.resolve(true);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(transitions, ["offline"]);

  navigatorTarget.onLine = true;
  windowTarget.dispatch("online");
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(transitions, ["offline", "online"]);

  monitor.stop();
});
