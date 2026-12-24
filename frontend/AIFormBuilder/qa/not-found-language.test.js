import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const notFound = readFileSync(
  new URL("../src/pages/NotFound.jsx", import.meta.url),
  "utf8",
);

test("the not-found page resolves completion and footer copy through LanguageContext", () => {
  assert.match(notFound, /const pistaListo = t\("notFoundHintDone"\);/);
  assert.match(notFound, /const pie = t\("notFoundFooter"\);/);
});
