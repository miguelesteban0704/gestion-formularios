import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const publicStats = readFileSync(
  new URL("../src/pages/admin/PublicStats.jsx", import.meta.url),
  "utf8",
);
const adminKit = readFileSync(
  new URL("../src/components/admin/AdminKit.jsx", import.meta.url),
  "utf8",
);

test("publishedFormsCardMatchesTheFormsShownByTheSelectedFilter", () => {
  const publishedFormsTile = publicStats.match(
    /<StatTile\s+icon=\{FolderOpen\}[\s\S]*?\/>/,
  )?.[0];

  assert.ok(publishedFormsTile, "published forms summary tile exists");
  assert.match(
    publishedFormsTile,
    /value=\{formatNumber\(safeTotals\.forms\)\}/,
    "the published count must use the same filtered total as the table",
  );
  assert.doesNotMatch(
    publishedFormsTile,
    /safeTotals\.publicForms/,
    "the tile must not exclude published forms with restricted visibility",
  );
});

test("publicStatsKpiCardsUseOneBrandColor", () => {
  const tiles = [...publicStats.matchAll(/<StatTile[\s\S]*?\/>/g)].map((match) => match[0]);

  assert.equal(tiles.length, 6, "the public stats overview has six KPI cards");
  for (const tile of tiles) {
    assert.doesNotMatch(tile, /\btone=/, "no KPI card overrides the shared brand tone");
  }
  // El color único ya no se fija en cada llamada (`tone="accent"`), sino en el
  // primitivo: `StatTile` no acepta tono y tiñe siempre con la marca.
  const statTile = adminKit.match(/export function StatTile[\s\S]*?\n\}/)?.[0] ?? "";
  assert.ok(statTile, "StatTile exists in AdminKit");
  assert.doesNotMatch(statTile, /\btone\b/, "StatTile has no tone variants");
  assert.match(statTile, /--card-accent": tint/, "StatTile sets --card-accent from its single tint");
  assert.match(statTile, /const tint = "var\(--color-brand-600\)"/, "StatTile tints every card with the site brand color");
  assert.doesNotMatch(statTile, /#(?:059669|d97706|2563eb)/, "no per-tone hex colors remain in StatTile");
});
