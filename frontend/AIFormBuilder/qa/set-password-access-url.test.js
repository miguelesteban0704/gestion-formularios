import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const activate = read("../src/pages/Activar.jsx");
const languageContext = read("../src/contexts/LanguageContext.jsx");

const enAt = languageContext.search(/^\s*en:\s*\{/m);
const esAt = enAt + languageContext.slice(enAt).search(/^\s*es:\s*\{/m);
const locales = {
  en: languageContext.slice(enAt, esAt),
  es: languageContext.slice(esAt),
};
const valueOf = (locale, key) => {
  const match = locales[locale].match(new RegExp(`^\\s*${key}:\\s*"([^"]*)"`, "m"));
  return match?.[1] ?? null;
};

test("activation shows the current role access URL in a blocking status modal", () => {
  assert.match(activate, /import \{ StatusModal \} from "\.\.\/components\/ui\/Modal\.tsx"/);
  assert.match(activate, /ctx\.door/);
  assert.match(activate, /const accessUrlPath = ctx\s*\?/);
  assert.match(activate, /SUPER_ADMIN_LOGIN_PATH/);
  assert.match(activate, /accessUrlNoticeDismissed/);
  assert.match(activate, /<StatusModal[\s\S]*?open=\{Boolean\(accessUrl\)\s*&&\s*!accessUrlNoticeDismissed\}/);
  assert.match(activate, /actionText=\{t\("accessUrlNoticeContinue"\)\}/);
});

test("the access URL is copied with honest success and failure feedback", () => {
  assert.match(activate, /import \{ copyText \} from "\.\.\/lib\/clipboard\.js"/);
  assert.match(activate, /await copyText\(accessUrl\)/);
  assert.match(activate, /if \(copied\)[\s\S]*?toast\.success\(t\("accessUrlNoticeCopied"\)\)/);
  assert.match(activate, /toast\.error\(t\("accessUrlNoticeCopyFailed"\)\)/);
  assert.match(activate, /t\("accessUrlNoticeUrlLabel"\)[\s\S]*?select-all[\s\S]*?\{accessUrl\}/);
});

test("access URL notice copy is professional and localized in English and Spanish", () => {
  const keys = [
    "accessUrlNoticeTitle",
    "accessUrlNoticeDescription",
    "accessUrlNoticeWarning",
    "accessUrlNoticeUrlLabel",
    "accessUrlNoticeCopy",
    "accessUrlNoticeCopied",
    "accessUrlNoticeCopyFailed",
    "accessUrlNoticeContinue",
  ];

  for (const key of keys) {
    assert.ok(valueOf("en", key), `${key} exists in English`);
    assert.ok(valueOf("es", key), `${key} exists in Spanish`);
  }

  const warningEn = valueOf("en", "accessUrlNoticeWarning");
  const warningEs = valueOf("es", "accessUrlNoticeWarning");
  assert.match(warningEs, /lugar seguro/);
  assert.match(warningEs, /rol \{role\}/);
  assert.match(warningEs, /no la compartas/i);
  assert.match(warningEn, /somewhere secure/i);
  assert.match(warningEn, /\{role\} role/);
  assert.match(warningEn, /do not share/i);
});
