import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

/* El menú de notificaciones es OPACO: detrás del panel no se ve nada de la
   página. Nada de fondo semitransparente (rgba con alfa < 1) ni de
   backdrop-filter en `.nb-panel` / `.nb-group`, en NINGUNA de las dos copias
   de estilos (la hoja propia del componente y el bloque `nb-*` de
   `index.css`, que conviven). */
const SHEETS = [
  "src/components/notifications/NotificationBell.css",
  "src/index.css",
];

for (const rel of SHEETS) {
  test(`elPanelDeNotificacionesEsOpacoEn_${rel}`, () => {
    const css = read(rel);

    // Los tokens del fondo del panel resuelven a un color sólido (la
    // superficie del sistema), nunca a un rgba translúcido.
    const glassDefs = [...css.matchAll(/--nb-glass(?:-solid)?:\s*([^;]+);/g)].map((m) => m[1].trim());
    assert.equal(glassDefs.length, 4, `${rel}: claro + oscuro, glass y glass-solid`);
    for (const def of glassDefs) {
      assert.doesNotMatch(def, /rgba\(/, `${rel}: «${def}» no debe ser translúcido`);
      assert.match(def, /--color-surface/, `${rel}: «${def}» sale de --color-surface (sólido)`);
    }

    // El panel se pinta con ese fondo sólido y sin desenfoque del fondo:
    // el backdrop-filter era el efecto cristal que dejaba ver la página.
    const panel = css.slice(css.indexOf(".nb-panel {"), css.indexOf(".nb-aurora"));
    assert.match(panel, /background:\s*var\(--nb-glass\)/, `${rel}: el panel usa el fondo sólido`);
    assert.doesNotMatch(panel, /backdrop-filter/, `${rel}: sin backdrop-filter, nada de detrás se transparenta`);

    // La cabecera pegajosa de cada grupo (Hoy/Ayer…) tampoco deja pasar la
    // lista al hacer scroll: fondo sólido, no degradado a transparente.
    const group = css.slice(css.indexOf(".nb-group {"), css.indexOf(".nb-item {"));
    assert.match(group, /background:\s*var\(--nb-glass-solid\)/, `${rel}: el grupo usa el fondo sólido`);
    assert.doesNotMatch(group, /transparent/, `${rel}: el grupo ya no se degrada a transparente`);
  });
}
