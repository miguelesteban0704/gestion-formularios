import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/*
 * Contrato: las tarjetas estadísticas con `card-surface` (`StatCard` del
 * Dashboard y `StatTile` del panel) llevan TODAS el color primordial del
 * sitio — `--color-brand-600` vía `--card-accent`, que tiñe mesh, filo, aura,
 * destello y el fondo del icono. Sin variantes por tarjeta: ningún uso vivo
 * pasa `accent=`/`tone=` y ningún primitivo conserva su mapa de tonos con
 * hex escritos a fuego. `KpiCard` y `NavCard` no son `card-surface` y quedan
 * fuera de este contrato, a propósito.
 */

const read = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

const cardJsx = read("components/ui/Card.jsx");
const adminKit = read("components/admin/AdminKit.jsx");

const statCard = cardJsx.match(/export function StatCard[\s\S]*?\n\}/)?.[0] ?? "";
const statTile = adminKit.match(/export function StatTile[\s\S]*?\n\}/)?.[0] ?? "";

const STAT_CARD_PAGES = ["pages/Dashboard.jsx"];
const STAT_TILE_PAGES = [
  "pages/admin/PublicStats.jsx",
  "pages/admin/Users.jsx",
  "pages/admin/Entities.jsx",
  "pages/admin/AccessUrls.jsx",
  "pages/admin/Audit.jsx",
  "pages/entity-admin/EntityForms.jsx",
  "pages/entity-admin/EntityUsers.jsx",
];

test("statCardPrimitiveUsesOnlyTheSiteBrandColor", () => {
  assert.ok(statCard, "StatCard exists in Card.jsx");
  assert.doesNotMatch(
    statCard.match(/function StatCard\(\{[^}]*\}/)?.[0] ?? "",
    /\baccent\b/,
    "StatCard accepts no accent variant",
  );
  assert.doesNotMatch(statCard, /const accents/, "the per-card accent map is gone");
  assert.doesNotMatch(
    statCard,
    /#(?:059669|d97706|db2777|2563eb|7c3aed)|emerald-|amber-|pink-|sky-|violet-/,
    "no per-card hex or palette classes remain in StatCard",
  );
  assert.match(
    statCard,
    /"--card-accent": "var\(--color-brand-600\)"/,
    "StatCard tints card-surface with the site brand color",
  );
  assert.match(statCard, /bg-brand-50 text-brand-700/, "the icon chip keeps the brand background");
});

test("statTilePrimitiveUsesOnlyTheSiteBrandColor", () => {
  assert.ok(statTile, "StatTile exists in AdminKit");
  assert.doesNotMatch(statTile, /\btone\b/, "StatTile accepts no tone variant");
  assert.doesNotMatch(statTile, /const tones/, "the per-card tone map is gone");
  assert.doesNotMatch(
    statTile,
    /#(?:059669|d97706|2563eb)/,
    "no per-tone hex colors remain in StatTile",
  );
  assert.match(
    statTile,
    /const tint = "var\(--color-brand-600\)"/,
    "StatTile tints every card with the site brand color",
  );
});

test("noLiveStatCardCallSiteOverridesTheAccent", () => {
  for (const rel of STAT_CARD_PAGES) {
    const src = read(rel);
    const cards = [...src.matchAll(/<StatCard[\s\S]*?\/>/g)].map((m) => m[0]);
    assert.ok(cards.length > 0, `${rel} renders StatCards`);
    for (const card of cards) {
      assert.doesNotMatch(card, /\baccent=/, `${rel}: a StatCard overrides the brand accent`);
    }
  }
});

test("noLiveStatTileCallSiteOverridesTheTone", () => {
  for (const rel of STAT_TILE_PAGES) {
    const src = read(rel);
    const tiles = [...src.matchAll(/<StatTile[\s\S]*?\/>/g)].map((m) => m[0]);
    assert.ok(tiles.length > 0, `${rel} renders StatTiles`);
    for (const tile of tiles) {
      assert.doesNotMatch(tile, /\btone=/, `${rel}: a StatTile overrides the brand tone`);
    }
  }
});
