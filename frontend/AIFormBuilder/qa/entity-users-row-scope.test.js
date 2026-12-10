import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/*
 * Contrato: `EntityUserRow` (Usuarios del gestor de entidad) no usa
 * identificadores del componente padre `EntityUsers`.
 *
 * La píldora de Rol traducía con `t(ROLE_I18N_KEY[user.role])`, pero `t`
 * solo existía en el padre: al renderizar la primera fila con rol conocido
 * la página caía con «t is not defined». La fila define ahora su propio
 * `t` (las claves de ROLE_I18N_KEY viven en LanguageContext, no en
 * roleI18n), y el padre ya no declara un `t` sin uso.
 *
 * Mismo defecto latente en la acción «copiar URL» de la fila: llamaba a
 * `copyUrl`, definido en el padre y nunca recibido. La fila recibe ahora
 * `onCopy` (como onEdit/onDelete/onToggleActive/onResend) y el padre se
 * lo pasa en `renderRow`.
 */

const src = readFileSync(
  new URL("../src/pages/entity-admin/EntityUsers.jsx", import.meta.url),
  "utf8",
);
const rowStart = src.indexOf("function EntityUserRow");
assert.ok(rowStart > 0, "EntityUserRow exists in EntityUsers.jsx");
const parent = src.slice(0, rowStart);
const row = src.slice(rowStart);

// `t(` suelto: no precedido de identificador ni de punto (excluye `rt(`).
const BARE_T_CALL = /(?<![\w$.])t\(/;

test("entityUserRowDefinesItsOwnLanguageT", () => {
  assert.match(
    row,
    /const \{ t \} = useLanguage\(\);/,
    "the row gets t from useLanguage, like it already gets rt from useRoleT",
  );
  assert.match(
    row,
    /ROLE_I18N_KEY\[user\.role\] \? t\(ROLE_I18N_KEY\[user\.role\]\)/,
    "the role pill still translates through ROLE_I18N_KEY",
  );
  assert.doesNotMatch(
    parent,
    BARE_T_CALL,
    "the parent no longer calls a t it does not use (and the row never inherited it)",
  );
});

test("entityUserRowCopyActionGoesThroughTheOnCopyProp", () => {
  assert.match(
    row,
    /function EntityUserRow\(\{[^}]*onCopy[^}]*\}\)/,
    "the row receives onCopy among its action props",
  );
  assert.match(
    row,
    /onClick: \(\) => onCopy\(user\.accessUrlSlug\)/,
    "the copy action calls the prop, not the parent's copyUrl",
  );
  assert.doesNotMatch(row, /copyUrl/, "no reference to the parent-only copyUrl remains in the row");
  assert.match(parent, /onCopy=\{copyUrl\}/, "renderRow passes the parent's copyUrl as onCopy");
});
