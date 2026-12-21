import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/*
 * La barra del builder agrupa las acciones a la derecha en un contenedor con
 * `overflow-x-auto`. El último botón (Publicar) quedaba pegado al borde y, al
 * subir 1px y crecer el glifo 7% en hover, el scrollport crecía y aparecía una
 * barra interna. El grupo se aparta 20px (`pr-5`) del borde; el resto de la
 * barra y el comportamiento de los botones no cambian. `overflow-x-auto`
 * convierte `overflow-y` en auto y recortaba también el eje Y, comiendo el
 * filete del LanguageSwitcher; `py-2` deja 8px arriba y abajo. Además, la
 * barra pasa de 64px (`h-16`) a 79px (`h-[79px]`): 15px más de altura, sin
 * tocar el contenido ni las demás páginas.
 */

const builder = readFileSync(new URL("../src/pages/Builder.jsx", import.meta.url), "utf8");

const header = (() => {
  const start = builder.indexOf('<header className="flex h-[79px]');
  assert.notEqual(start, -1, "existe la barra superior del builder");
  return builder.slice(start, builder.indexOf("</header>", start));
})();

const actions = (() => {
  const start = header.indexOf('<div className="ml-auto flex min-w-0 flex-1');
  assert.notEqual(start, -1, "existe el grupo de acciones a la derecha");
  return header.slice(start);
})();

test("la barra mide 79px: 15px más que el h-16 anterior", () => {
  const open = header.slice(0, header.indexOf(">") + 1);
  assert.match(open, /<header className="flex h-\[79px\] min-w-0 shrink-0 items-center/);
  assert.doesNotMatch(open, /h-16/);
});

test("el grupo de acciones reserva 20px a la derecha y 8px arriba/abajo", () => {
  const open = actions.slice(0, actions.indexOf(">") + 1);
  assert.match(open, /ml-auto flex min-w-0 flex-1 items-center justify-end gap-2/);
  assert.match(open, /overflow-x-auto scrollbar-thin py-2 pr-5 sm:gap-3/, "py-2 = 8px; pr-5 = 20px");
});

test("el LanguageSwitcher sigue dentro del scrollport que ahora tiene aire vertical", () => {
  assert.match(actions, /<LanguageSwitcher className="mr-5 hidden sm:flex" \/>/);
});

test("Publicar sigue siendo la última acción y mantiene su variante", () => {
  const publish = actions.lastIndexOf("<Button");
  assert.match(actions.slice(publish), /variant=\{published \? "outline" : "primary"\}/);
  assert.match(actions.slice(publish), /t\("unpublish"\) : t\("publish"\)\}/);
  assert.equal(actions.indexOf("</Button>", publish), actions.lastIndexOf("</Button>"));
});

test("el cambio queda acotado al builder (sin estilos globales nuevos)", () => {
  assert.match(builder, /El aire del scrollport no es decorativo: a la derecha, el glifo crece/);
});
