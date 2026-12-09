import { accents } from "@/shared/styles/tokens";

/**
 * Color de la tarjeta de un formulario, derivado de su estado y su origen.
 *
 * Es el color de la tarjeta del bento del panel que representa cada caso:
 *  - borrador (`draft`) → `accents.teal`, el del `NavCard` «Borradores»;
 *  - publicado desde una plantilla (`creationSource === "template"`) →
 *    `accents.gold`, el del `NavCard` «Plantillas»;
 *  - publicado sin plantilla (creado desde cero: `blank`, `ai` o sin origen
 *    registrado) → `accents.blue`, el del `NavCard` «Publicados».
 *
 * El origen no se toca al publicar ni al editar (`creationSource` se fija al
 * crear), así que el color sale solo al pintar y lo cumplen igual los
 * formularios ya creados y los que se creen a partir de ahora. Un estado
 * desconocido devuelve `fallback` (la paleta por posición de la superficie,
 * o `undefined` para que `RowShell` ponga la suya).
 */
export function formCardAccent(form, fallback) {
  if (form?.status === "draft") return accents.teal;
  if (form?.status === "published") {
    return form?.creationSource === "template" ? accents.gold : accents.blue;
  }
  return fallback;
}
