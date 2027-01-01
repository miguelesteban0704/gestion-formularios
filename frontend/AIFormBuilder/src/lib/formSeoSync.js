/**
 * El título y la descripción del formulario y sus equivalentes SEO son el mismo
 * texto: editar cualquiera de los dos lados actualiza el otro en el MISMO parche,
 * sin esperar a guardar. Así la barra superior, el lienzo, la vista previa y el
 * `<title>` del formulario publicado (`settings.seoTitle || title`) no divergen.
 */

export function linkedSeoTitlePatch(form, value) {
  return {
    title: value,
    settings: { ...(form?.settings ?? {}), seoTitle: value },
  };
}

export function linkedSeoDescriptionPatch(form, value) {
  return {
    description: value,
    settings: { ...(form?.settings ?? {}), seoDescription: value },
  };
}

// Los formularios creados antes de este enlace pueden traer los campos SEO
// vacíos: mostrar el título/descripción real evita que el panel parezca
// desconectado hasta que se escriba por primera vez.
export function linkedSeoTitleValue(form) {
  return form?.settings?.seoTitle || form?.title || "";
}

export function linkedSeoDescriptionValue(form) {
  return form?.settings?.seoDescription || form?.description || "";
}
