import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as assignment from "../src/lib/accessUrlAssignment.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const select = read("../src/components/admin/AccessUrlSelect.jsx");
const field = read("../src/components/admin/AccessUrlField.jsx");
const usersPage = read("../src/pages/admin/Users.jsx");
const roleI18n = read("../src/lib/roleI18n.js");

function sourceOfBlock(source, startMarker) {
  const start = source.indexOf(startMarker);
  assert.notEqual(start, -1, `${startMarker} should exist`);
  const end = source.indexOf("\n  };", start);
  assert.notEqual(end, -1, `${startMarker} should close`);
  return source.slice(start, end);
}

const sharedUrl = {
  _id: "url-shared",
  slug: "compartida",
  assignedUsers: [
    { _id: "user-ana", name: "Ana Pérez" },
    { _id: "user-beto", name: "Beto" },
    { _id: "user-caro", name: "Caro" },
  ],
};

test("the helper reports the number of users sharing an access URL", () => {
  assert.equal(assignment.sharedCount(sharedUrl), 3);
  assert.equal(assignment.isAccessUrlAssigned(sharedUrl), true);
  assert.equal(assignment.sharedCount({ assignedUsers: [] }), 0);
  assert.equal(assignment.sharedCount({}), 0);
});

test("shared access URLs are never blocked or skipped", () => {
  for (const obsolete of [
    "isAccessUrlBlocked",
    "assignedUserLabel",
    "firstEnabledIndex",
    "lastEnabledIndex",
    "stepEnabledIndex",
  ]) {
    assert.equal(obsolete in assignment, false, `${obsolete} should be removed`);
  }

  const optionsStart = select.indexOf("{options.map((opt, i) => {");
  const optionsEnd = select.indexOf("\n            })}", optionsStart);
  assert.notEqual(optionsStart, -1, "option list should exist");
  assert.notEqual(optionsEnd, -1, "option list should close");
  const optionList = select.slice(optionsStart, optionsEnd);
  assert.doesNotMatch(optionList, /cursor-not-allowed|aria-disabled|isAccessUrlBlocked|blockedLabel|const blocked\b/);
  assert.doesNotMatch(select, /assignedUserLabel|stepEnabledIndex|accessUrlAssignedBlocked/);
  assert.match(select, /<BlackTip[^>]*label=\{sharedLabel\}/);
  assert.doesNotMatch(sourceOfBlock(select, "const choose ="), /return;/);
});

test("AccessUrlField keeps an existing inactive URL but offers only active alternatives", () => {
  assert.doesNotMatch(field, /currentUserId/);
  assert.doesNotMatch(field, /currentUserId=/);
  assert.doesNotMatch(usersPage, /currentUserId=\{modal\?\.mode/);
  assert.match(field, /const active = available\.filter\(\(u\) => u\.isActive !== false\)/);
  assert.match(field, /const selected = available\.find\(\(u\) => u\._id === field\.value\)/);
  assert.match(field, /const options = \[\.\.\.active\]/);
  assert.match(field, /if \(selected && !active\.some\(\(u\) => u\._id === selected\._id\)\) options\.push\(selected\)/);
});

test("shared URL labels and conflict/regeneration messages exist in both languages", () => {
  assert.equal((roleI18n.match(/accessUrlShared:\s*\(count\)/g) || []).length, 2);
  assert.match(roleI18n, /accessUrlShared:\s*\(count\)\s*=>\s*count === 1 \? "Used by 1 account"/);
  assert.match(roleI18n, /accessUrlShared:\s*\(count\)\s*=>\s*count === 1 \? "La usa 1 cuenta"/);
  assert.equal((roleI18n.match(/accessUrlExists:/g) || []).length, 2);
  assert.equal((roleI18n.match(/accessUrlRegenerateWarn:/g) || []).length, 2);
  assert.doesNotMatch(roleI18n, /accessUrlAssignedBlocked/);
});
