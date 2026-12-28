import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/*
 * Contrato de apilamiento: la masthead «Aurora» (cabecera de Estadísticas
 * general y de las páginas que la reutilizan) no puede tapar el rail flotante
 * del panel al expandirse.
 *
 * `.ph` llevaba z-index 40, la misma capa que el rail (`z-40`). Con valores
 * empate, manda el orden del DOM: el rail se monta antes del contenido, así
 * que la cabecera —que aparece más adelante— se pintaba por encima del rail
 * justo en la franja donde el rail expandido se solaba con ella.
 *
 * La masthead es contenido de página, no un overlay: baja a la capa base
 * (20), por debajo del header sticky (30). El rail se queda en la capa de
 * desplegables (40), por encima de ambos, y los modales (backdrop 50 / modal
 * 60) siguen por encima del rail, como corresponde a un fondo que lo cubre
 * entero. */

const read = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

const css = read("pages/admin/pageheader.css");
const layout = read("layouts/DashboardLayout.jsx");
const tokens = read("index.css");

function cssRule(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  assert.ok(match, `no se encontró la regla ${selector}`);
  return match[1];
}

function cssZIndex(selector) {
  const z = cssRule(selector).match(/z-index:\s*([^;]+)/);
  assert.ok(z, `la regla ${selector} no declara z-index`);
  return Number.parseFloat(z[1]);
}

function tailwindZ(className) {
  const match = className.match(/z-(\d+)/);
  assert.ok(match, `el className no declara z-index: ${className}`);
  return Number(match[1]);
}

const railClass = layout.match(/<aside\s+className="([^"]*)"/)?.[1] ?? "";
assert.ok(railClass, "no se encontró el aside del rail");

const headerZ = cssZIndex(".ph");
const railZ = tailwindZ(railClass);
const modalBackdrop = Number(tokens.match(/--z-modal-backdrop:\s*(\d+)/)?.[1]);
const modal = Number(tokens.match(/--z-modal:\s*(\d+)/)?.[1]);

test("la masthead queda por debajo del rail y del header sticky", () => {
  assert.ok(headerZ < railZ,
    `la cabecera (${headerZ}) debe quedar por debajo del rail (${railZ}); ` +
    "con el mismo z-index el DOM decide y la cabecera tapaba el rail");
  assert.notEqual(headerZ, railZ,
    "un empate en z-index vuelve a dejar que el orden del DOM gane");
  assert.ok(headerZ < 30,
    `la cabecera (${headerZ}) debe quedar por debajo del header sticky (30) ` +
    "para que este siga encima al hacer scroll");
});

test("el rail sigue por debajo de las capas de modal", () => {
  assert.ok(railZ < modalBackdrop,
    `el rail (${railZ}) debe quedar por debajo del backdrop (${modalBackdrop})`);
  assert.ok(railZ < modal,
    `el rail (${railZ}) debe quedar por debajo del modal (${modal})`);
});

test("la cabecera es contenido de flujo y el rail, flotante", () => {
  assert.match(cssRule(".ph"), /position:\s*relative/,
    "la masthead no debe ser fixed/absolute para competir en el overlay");
  assert.match(railClass, /fixed/,
    "el rail es flotante y por eso puede solaparse con la cabecera");
  assert.match(railClass, /left-3/);
});