/*
 * Opciones para los campos especiales de elección (province, municipality,
 * gender, education_level). Las opciones llegan ya localizadas según el
 * idioma activo (`es` / `en`) y se consumen desde `PremiumSelect` tanto en
 * el constructor (vista previa) como en el formulario público.
 *
 * Provincia y municipio vienen del catálogo cubano (`cubaLocations.js`);
 * género y nivel de escolaridad, del catálogo inclusivo
 * (`inclusiveOptions.js`).
 *
 * Los campos gender y education_level pueden tener opciones personalizadas
 * (nomenclator) definidas por el usuario en el constructor. Si existen,
 * se usan en lugar de las opciones por defecto.
 */
import {
  CUBA_PROVINCES,
  municipalitiesFor,
  translateProvince,
} from "./cubaLocations.js";
import {
  GENDER_OPTIONS,
  CUBA_EDUCATION_OPTIONS,
  localizedOptions,
} from "./inclusiveOptions.js";

export function getProvinceOptions(language) {
  return CUBA_PROVINCES.map((province) => ({
    value: province,
    label: translateProvince(province, language),
  }));
}

export function getMunicipalityOptions(province, language) {
  const munis = municipalitiesFor(province) || [];
  return munis.map((m) => ({
    value: m,
    label: m,
  }));
}

export function getGenderOptions(language) {
  return localizedOptions(GENDER_OPTIONS, language).map((label) => ({
    value: label,
    label,
  }));
}

export function getEducationOptions(language) {
  return localizedOptions(CUBA_EDUCATION_OPTIONS, language).map((label) => ({
    value: label,
    label,
  }));
}

const NOMENCLATOR_CATALOGS = {
  gender: GENDER_OPTIONS,
  education_level: CUBA_EDUCATION_OPTIONS,
};

/** Opciones por defecto de Género / Escolaridad, materializadas como
 *  `customOptions` editables. `value` es estable entre idiomas (el texto
 *  canónico en español) para que respuestas y condiciones no cambien al
 *  cambiar el idioma de la interfaz; `label`/`label_i18n` dan el texto visible
 *  en cada idioma. */
export function defaultNomenclatorOptions(type, language = "es") {
  const catalog = NOMENCLATOR_CATALOGS[type];
  if (!catalog) return [];
  const lang = language === "es" ? "es" : "en";
  return catalog.map((pair, i) => ({
    id: `${type}_default_${i}`,
    value: pair.es,
    label: pair[lang],
    label_i18n: { es: pair.es, en: pair.en },
  }));
}

/** Opciones que muestra la configuración del campo: las personalizadas del
 *  autor (incluida una lista vacía) o, si aún no existen, las del catálogo
 *  por defecto. */
export function nomenclatorOptionsFor(type, { language = "es", field } = {}) {
  if (Array.isArray(field?.customOptions)) return field.customOptions;
  return defaultNomenclatorOptions(type, language);
}

function customOptionLabel(opt, language) {
  const lang = language === "es" ? "es" : "en";
  const i18n = opt?.label_i18n;
  // Si el autor editó el texto, manda `label_i18n` (incluido un texto vacío
  // escrito a propósito); si solo editó un idioma, se reusa ese texto.
  if (i18n && typeof i18n === "object") {
    const localized = i18n[lang] ?? i18n[lang === "es" ? "en" : "es"];
    if (localized != null) return String(localized);
  }
  const rawLabel =
    opt?.label && typeof opt.label === "object"
      ? (opt.label[lang] ?? opt.label.es ?? opt.label.en ?? "")
      : (opt?.label ?? "");
  if (rawLabel !== "") return String(rawLabel);
  // Respaldo para opciones antiguas guardadas solo con `value`.
  return typeof opt?.value === "object" || opt?.value == null ? "" : String(opt.value);
}

/*
 * Devuelve las opciones de un campo especial según su tipo.
 * Si el campo tiene `customOptions` (nomenclator definido por el usuario),
 * se usan esas opciones en lugar de las por defecto. Un array vacío también
 * manda: borrar todas las opciones no debe resucitar el catálogo.
 * Útil para no repetir el `switch` en cada consumidor.
 */
export function specialOptionsFor(type, { province, language, field } = {}) {
  if (Array.isArray(field?.customOptions)) {
    return field.customOptions
      .filter((opt) => opt && (opt.value || opt.label))
      .map((opt) => ({
        value: typeof opt.value === "object" || opt.value == null ? customOptionLabel(opt, language) : String(opt.value),
        label: customOptionLabel(opt, language),
      }));
  }

  switch (type) {
    case "province":
      return getProvinceOptions(language);
    case "municipality":
      return getMunicipalityOptions(province, language);
    case "gender":
      return getGenderOptions(language);
    case "education_level":
      return getEducationOptions(language);
    default:
      return [];
  }
}
