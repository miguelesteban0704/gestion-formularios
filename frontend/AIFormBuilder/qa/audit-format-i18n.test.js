import assert from "node:assert/strict";
import test from "node:test";
import {
  formatAction,
  formatActor,
  formatDetail,
  formatIP,
  formatRole,
} from "../src/lib/auditFormat.js";

const translations = {
  en: {
    auditVerbCreate: "Created",
    auditVerbDelete: "Deleted",
    auditVerbExecute: "Executed",
    auditVerbManage: "Managed",
    auditObjectUser: "user",
    auditObjectForm: "form",
    auditArticleUser: "the",
    auditArticleForm: "the",
    auditDetailArticleForm: "the form",
    auditUnknownRole: "Unknown role",
    auditUnknownActor: "Unknown user / System",
    auditIpNotRegistered: "IP not registered",
    auditRolePrefix: (role) => `Role: ${role}`,
    roleSuper: "Superadmin",
    roleCreator: "Form manager",
  },
  es: {
    auditVerbCreate: "Creó",
    auditVerbDelete: "Eliminó",
    auditVerbExecute: "Ejecutó",
    auditVerbManage: "Gestionó",
    auditObjectUser: "usuario",
    auditObjectForm: "formulario",
    auditArticleUser: "el",
    auditArticleForm: "el",
    auditDetailArticleForm: "el formulario",
    auditUnknownRole: "Rol no identificado",
    auditUnknownActor: "Usuario no identificado / Sistema",
    auditIpNotRegistered: "IP no registrada",
    auditRolePrefix: (role) => `Rol: ${role}`,
    roleSuper: "Superadmin",
    roleCreator: "Gestor de Formularios",
  },
};

function translator(language) {
  const dictionary = translations[language];
  return (key, ...args) => {
    const value = dictionary[key] ?? key;
    return typeof value === "function" ? value(...args) : value;
  };
}

test("known audit actions and roles use the requested locale", () => {
  assert.equal(formatAction("user.create", translator("en")).label, "Created the user");
  assert.equal(formatAction("user.create", translator("es")).label, "Creó el usuario");
  assert.equal(formatRole("super_admin", translator("en")), "Superadmin");
  assert.equal(formatRole("super_admin", translator("es")), "Superadmin");
});

test("unknown audit action and role codes remain unchanged", () => {
  const rt = translator("en");
  const action = formatAction("custom.future_event", rt);
  assert.equal(action.label, "custom.future_event");
  assert.equal(formatDetail({
    action: "custom.future_event",
    entityType: "form",
    details: { formTitle: "Saved title" },
  }, rt).summary, "custom.future_event");
  assert.equal(formatRole("custom_role", rt), "custom_role");
  assert.equal(formatRole("", rt), "Unknown role");
});

test("audit summaries localize fixed words and preserve saved names", () => {
  const log = {
    action: "form.delete",
    entityType: "form",
    details: { formTitle: "My saved survey" },
  };
  assert.equal(
    formatDetail(log, translator("en")).summary,
    "Deleted the form «My saved survey»",
  );
  assert.equal(
    formatDetail(log, translator("es")).summary,
    "Eliminó el formulario «My saved survey»",
  );
  assert.equal(formatDetail(log, translator("en")).raw, JSON.stringify(log.details, null, 2));
});

test("actor and IP fallbacks localize without changing provided values", () => {
  const rt = translator("en");
  assert.deepEqual(formatActor({ actorName: "Ada", actorRole: "form_creator" }, rt), {
    primary: "Ada",
    secondary: "Role: Form manager",
  });
  assert.equal(formatActor({}, rt).primary, "Unknown user / System");
  assert.equal(formatIP("", rt), "IP not registered");
  assert.equal(formatIP("localhost", rt), "127.0.0.1");
});
