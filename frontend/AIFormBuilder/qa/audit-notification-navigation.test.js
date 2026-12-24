import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildPanelPath } from "../src/lib/routes.js";
import * as auditFormat from "../src/lib/auditFormat.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const bell = read("../src/components/notifications/NotificationBell.jsx");
const auditPage = read("../src/pages/admin/Audit.jsx");
const services = read("../src/services/index.js");
const roleStrings = read("../src/lib/roleI18n.js");

const copy = {
  auditVerbCreate: "Creó",
  auditVerbEdit: "Editó",
  auditVerbDelete: "Eliminó",
  auditVerbChange: "Cambió",
  auditVerbRegenerate: "Regeneró",
  auditVerbUpdate: "Actualizó",
  auditVerbManage: "Gestionó",
  auditVerbExecute: "Ejecutó",
  auditVerbPublish: "Publicó",
  auditVerbUnpublish: "Despublicó",
  auditVerbDuplicate: "Duplicó",
  auditObjectForm: "formulario",
  auditArticleForm: "el",
  auditDetailArticleForm: "el formulario",
  auditObjectUser: "usuario",
  auditArticleUser: "el",
  auditUnknownRole: "Rol no identificado",
};
const rt = (key) => copy[key] ?? key;

test("linked audit notices format their action and target in the active language", () => {
  assert.equal(typeof auditFormat.formatAuditNotification, "function");
  const formatted = auditFormat.formatAuditNotification({
    auditLogId: "log-1",
    auditLog: {
      _id: "log-1",
      action: "form.publish",
      entityType: "form",
      entityId: "form-1",
      details: { published: true, formTitle: "Encuesta de verano", entityName: "Ministerio de Salud" },
    },
  }, rt);

  assert.deepEqual(formatted, {
    title: "Publicó el formulario «Encuesta de verano»",
    description: "Ministerio de Salud",
  });
});

test("new form audit actions get localized labels, including unpublish and logo changes", () => {
  const formatDetail = auditFormat.formatDetail;
  const log = (action, details = {}) => ({
    action,
    entityType: "form",
    entityId: "form-1",
    details: { formTitle: "Encuesta", ...details },
  });
  assert.equal(formatDetail(log("form.publish", { published: false }), rt).summary, "Despublicó el formulario «Encuesta»");
  assert.equal(formatDetail(log("form.duplicate"), rt).summary, "Duplicó el formulario «Encuesta»");
  assert.equal(formatDetail(log("form.logo.update"), rt).summary, "Actualizó el formulario «Encuesta»");
  assert.equal(formatDetail(log("form.logo.delete"), rt).summary, "Eliminó el formulario «Encuesta»");
  for (const key of ["auditVerbPublish", "auditVerbUnpublish", "auditVerbDuplicate"]) {
    assert.equal((roleStrings.match(new RegExp(`\\b${key}:`, "g")) || []).length, 2);
  }
});

test("clicking an audit notice marks it read before navigating to its exact localized log", () => {
  const start = bell.indexOf("const openNotification = async");
  const end = bell.indexOf("\n  const toggle =", start);
  const handler = bell.slice(start, end);
  const markRead = handler.indexOf("notificationApi.markRead");
  const auditDestination = handler.indexOf('buildPanelPath("auditoria"');

  assert.ok(markRead >= 0 && auditDestination > markRead);
  assert.match(handler, /notification\.auditLogId/);
  assert.match(handler, /encodeURIComponent\(notification\.auditLogId\)/);
  assert.match(handler, /notification\.formId/);
  assert.match(handler, /siteBuilderPath\(notification\.formId\)/);
  assert.match(handler, /builderPath\(language,\s*notification\.formId/);
  assert.equal(
    buildPanelPath("auditoria", "es", {}, "?logId=8e5d01d1"),
    "/panel-gestion/auditoria?logId=8e5d01d1",
  );
  assert.equal(
    buildPanelPath("auditoria", "en", {}, "?logId=8e5d01d1"),
    "/en/panel-management/audit?logId=8e5d01d1",
  );
});

test("audit details load by query ID outside the current list and clear the query on close", () => {
  assert.match(services, /auditLog:\s*\(id\)\s*=>\s*api\.get\(`\/admin\/audit\/\$\{id\}`\)/);
  assert.match(auditPage, /useSearchParams\(\)/);
  assert.match(auditPage, /adminApi\.auditLog\(logId\)/);
  assert.match(auditPage, /setDirectAuditDetail\(\{\s*id:\s*logId,\s*status:\s*"loaded",\s*log\s*\}\)/);
  assert.match(auditPage, /const selectedDetailLog = logId/);
  assert.match(auditPage, /status:\s*"unavailable"/);
  assert.match(auditPage, /next\.delete\("logId"\)/);
  assert.match(auditPage, /<AuditDetailModal log=\{selectedDetailLog\}/);
  assert.match(auditPage, /auditDetailUnavailable/);
});

test("non-audit form notices keep their existing destinations", () => {
  const start = bell.indexOf("const openNotification = async");
  const end = bell.indexOf("\n  const toggle =", start);
  const handler = bell.slice(start, end);

  assert.match(handler, /if \(notification\.formId\)/);
  assert.match(handler, /enElSitio \? siteBuilderPath/);
  assert.match(handler, /builderPath\(language, notification\.formId, \{\}, user\?\.entity\?\.code\)/);
});
