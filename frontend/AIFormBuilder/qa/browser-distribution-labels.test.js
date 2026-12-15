import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { browserDisplayLabel, translateDevices } from "../src/lib/statsWindow.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");

const ES = {
  browserChrome: "Chrome",
  browserFirefox: "Firefox",
  browserSafari: "Safari",
  browserEdge: "Edge",
  browserOpera: "Opera",
  browserVivaldi: "Vivaldi",
  browserSamsungInternet: "Samsung Internet",
  browserUCBrowser: "UC Browser",
  browserYandexBrowser: "Yandex Browser",
  browserDuckDuckGo: "DuckDuckGo",
  browserOther: "Otro",
};
const EN = { ...ES, browserOther: "Other" };
const tEs = (k) => ES[k] || k;
const tEn = (k) => EN[k] || k;

test("«Other» del backend se resuelve al LanguageContext (Otro/Other)", () => {
  assert.equal(browserDisplayLabel("Other", tEs), "Otro");
  assert.equal(browserDisplayLabel("Other", tEn), "Other");
  assert.equal(browserDisplayLabel("Chrome", tEs), "Chrome");
  assert.equal(browserDisplayLabel("Firefox", tEs), "Firefox");
  assert.equal(browserDisplayLabel("Safari", tEs), "Safari");
  assert.equal(browserDisplayLabel("Edge", tEs), "Edge");
  assert.equal(browserDisplayLabel("Opera", tEs), "Opera");
  // Un nombre que no esté en el mapa se respeta tal cual; sin `t` no se rompe.
  assert.equal(browserDisplayLabel("NavegadorRaro", tEs), "NavegadorRaro");
  assert.equal(browserDisplayLabel("Other", null), "Other");
  assert.equal(browserDisplayLabel(undefined, tEs), undefined);
});

test("translateDevices traduce el desglose completo sin perder valores ni orden", () => {
  const devices = [
    { label: "Chrome", value: 5 },
    { label: "Safari", value: 2 },
    { label: "Other", value: 3 },
  ];
  assert.deepEqual(translateDevices(devices, tEs), [
    { label: "Chrome", value: 5 },
    { label: "Safari", value: 2 },
    { label: "Otro", value: 3 },
  ]);
  assert.deepEqual(translateDevices(devices, tEn)[2], { label: "Other", value: 3 });
  assert.deepEqual(translateDevices([], tEs), []);
  assert.deepEqual(translateDevices(null, tEs), []);
  assert.deepEqual(translateDevices(undefined, tEs), []);
});

test("el diccionario lleva browserOther en ambos idiomas", () => {
  const ctx = read("../src/contexts/LanguageContext.jsx");
  assert.match(ctx, /browserOther: "Otro"/);
  assert.match(ctx, /browserOther: "Other"/);
  assert.match(ctx, /browserChrome: "Chrome"/);
});

test("la página de estadísticas del formulario traduce sus dispositivos antes del donut", () => {
  const src = read("../src/pages/Analytics.jsx");
  assert.match(src, /translateDevices\(analytics\?\.devices/);
  assert.match(src, /<PrismDonut data=\{devices\}/);
  // Nunca la etiqueta cruda del backend directa al chart.
  assert.doesNotMatch(src, /<PrismDonut data=\{analytics/);
});

test("Insights, EntityStats y la exportación comparten el mismo helper (sin copias del mapa)", () => {
  for (const f of [
    "../src/pages/Insights.jsx",
    "../src/pages/entity-admin/EntityStats.jsx",
    "../src/services/exportService.js",
  ]) {
    const src = read(f);
    assert.match(src, /browserDisplayLabel|translateDevices/, f);
    assert.doesNotMatch(src, /Other:\s*t\("browserOther"\)/, f);
  }
});
