import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { responsesDeltaNatural, isPublishedStatus } from "../src/lib/statsWindow.js";
import { createRefreshScheduler } from "../src/lib/refreshScheduler.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");

test("delta compares natural 7-day windows anchored at latest activity", () => {
  const tl = [
    { date: "2026-12-01", count: 10 },
    { date: "2026-12-08", count: 5 },
    { date: "2026-12-14", count: 5 },
  ];
  // window ending 12-14: 12-08..12-14 =10 ; previous 12-01..12-07 =10 => 0%
  assert.equal(responsesDeltaNatural(tl), 0);
  const tl2 = [
    { date: "2026-12-01", count: 10 },
    { date: "2026-12-13", count: 20 },
  ];
  // recent 12-07..12-13 =20, prev 11-30..12-06 =10 => +100%
  assert.equal(responsesDeltaNatural(tl2), 100);
  assert.equal(responsesDeltaNatural([]), 0);
});

test("legacy published statuses count as published everywhere", () => {
  assert.equal(isPublishedStatus("published"), true);
  assert.equal(isPublishedStatus("visible"), true);
  assert.equal(isPublishedStatus("publico"), true);
  assert.equal(isPublishedStatus("draft"), false);
});

test("scheduler runs immediately then trailing (no lost last burst event)", async () => {
  let calls = 0;
  const s = createRefreshScheduler(() => { calls += 1; }, 50);
  s.trigger();
  s.trigger();
  s.trigger();
  assert.equal(calls, 1);
  await new Promise((r) => setTimeout(r, 70));
  assert.equal(calls, 2); // trailing fired for the burst
  s.dispose();
});

test("no stats consumer discards the SSE fallback poll", () => {
  for (const f of [
    "../src/pages/Insights.jsx",
    "../src/pages/Analytics.jsx",
    "../src/pages/Dashboard.jsx",
    "../src/pages/admin/PublicStats.jsx",
    "../src/pages/entity-admin/EntityStats.jsx",
    "../src/pages/entity-admin/EntityForms.jsx",
    "../src/components/forms/FormsBrowser.jsx",
  ]) {
    assert.doesNotMatch(read(f), /_fallbackPoll\) return|_fallbackPoll\)\s*return/, f);
  }
});

test("realtime hook resyncs on (re)connect and rereads token per connect", () => {
  const hook = read("../src/hooks/useRealtimeStats.js");
  assert.match(hook, /_resync/);
  assert.match(hook, /getToken\(\)/);
  // token must be read inside connect(), not only once at effect top
  assert.match(hook, /const connect = \(\) => \{[\s\S]*?getToken\(\)/);
});

test("Analytics completion tooltip excludes message static fields like backend", () => {
  const src = read("../src/pages/Analytics.jsx");
  assert.match(src, /"message"/);
});

test("EntityForms archived filter uses isArchived, not status", () => {
  const src = read("../src/pages/entity-admin/EntityForms.jsx");
  assert.match(src, /status === "archived"[\s\S]{0,120}isArchived|isArchived[\s\S]{0,120}archived/);
});

test("Inbox subscribes to realtime stats", () => {
  const src = read("../src/pages/Inbox.jsx");
  assert.match(src, /useRealtimeStats/);
});

test("yes_no labels are localized on screen (QuestionChart)", () => {
  const src = read("../src/components/analytics/QuestionChart.jsx");
  assert.match(src, /yes_no/);
  assert.match(src, /t\("yes"\)/);
  assert.match(src, /t\("no"\)/);
});
