import React from "react";
import { useDraggable } from "@dnd-kit/core";
import { GripVertical, Plus, Type, ListChecks, Sparkles, LayoutTemplate, Shapes } from "lucide-react";
import { FIELD_DEFS, FIELD_GROUPS } from "../../lib/fieldTypes.js";
import { cn } from "../../lib/utils.js";
import { useLanguage } from "../../contexts/LanguageContext.jsx";

// Diccionario exhaustivo para las categorías / grupos
const GROUP_TITLES_DICTIONARY = {
  es: {
    basic: "Texto e Entradas",
    text: "Texto e Entradas",
    choice: "Opciones",
    options: "Opciones",
    location: "Opciones",
    advanced: "Avanzados",
    layout: "Diseño"
  },
  en: {
    basic: "Text & Inputs",
    text: "Text & Inputs",
    choice: "Options",
    options: "Options",
    location: "Options",
    advanced: "Advanced",
    layout: "Layout"
  }
};

// Diccionario exhaustivo para todos los campos de la paleta
const FIELD_LABELS_DICTIONARY = {
  es: {
    // Texto e Entradas
    short_text: "Texto corto",
    text: "Texto corto",
    long_text: "Texto largo",
    textarea: "Texto largo",
    email: "Correo electrónico",
    phone: "Teléfono",
    number: "Número",
    url: "URL",
    password: "Contraseña",
    address: "Dirección",

    // Opciones
    province: "Provincia",
    municipality: "Municipio",
    gender: "Género",
    education: "Nivel de escolaridad",
    education_level: "Nivel de escolaridad",
    select: "Lista desplegable",
    dropdown: "Lista desplegable",
    radio: "Opción múltiple",
    multiple_choice: "Opción múltiple",
    checkbox: "Casillas",
    casillas: "Casillas",
    yes_no: "Sí / No",
    importancia: "Clasificación por Escala",
    likert_matrix: "Matriz de opciones",

    date: "Selector de fecha",
    rating: "Valoración",
    quality_rating: "Valoración Calidad",
    score_rating: "Valoración Número",
    file: "Subir archivo",

    // Diseño
    section: "Separador de sección",
    heading: "Encabezado",
    paragraph: "Párrafo",
    message: "Mensaje",
    image: "Bloque de imagen (subir desde PC)"
  },
  en: {
    // Text & Inputs
    short_text: "Short text",
    text: "Short text",
    long_text: "Long text",
    textarea: "Long text",
    email: "Email",
    phone: "Phone",
    number: "Number",
    url: "URL",
    password: "Password",
    address: "Address",

    // Options
    province: "Province",
    municipality: "Municipality",
    gender: "Gender",
    education: "Education level",
    education_level: "Education level",
    select: "Dropdown list",
    dropdown: "Dropdown list",
    radio: "Multiple choice",
    multiple_choice: "Multiple choice",
    checkbox: "Checkboxes",
    casillas: "Checkboxes",
    yes_no: "Yes / No",
    importancia: "Classification by scale",
    likert_matrix: "Options Matrix",

    // Advanced
    date: "Date picker",
    rating: "Rating",
    quality_rating: "Quality rating",
    score_rating: "Number rating",
    file: "File upload",

    // Layout
    section: "Section divider",
    heading: "Heading",
    paragraph: "Paragraph",
    message: "Message",
    image: "Image block (upload from PC)"
  }
};

/* Acento y glifo por grupo: cada categoría tiene su propio color de identidad. */
const GROUP_STYLE = {
  basic: { icon: Type, accent: "var(--color-brand-500)" },
  text: { icon: Type, accent: "var(--color-brand-500)" },
  choice: { icon: ListChecks, accent: "var(--color-success, #10b981)" },
  options: { icon: ListChecks, accent: "var(--color-success, #10b981)" },
  location: { icon: ListChecks, accent: "var(--color-success, #10b981)" },
  advanced: { icon: Sparkles, accent: "var(--color-warning, #f59e0b)" },
  layout: { icon: LayoutTemplate, accent: "var(--color-info, #3b82f6)" },
};
const DEFAULT_GROUP_STYLE = { icon: Shapes, accent: "var(--color-brand-500)" };

/* La misma fila para los dos sitios donde se ofrecen campos: la columna
   lateral (registra un draggable) y el modal móvil (botones normales, sin ids
   `palette:*` duplicados y sin que el drag táctil se coma el scroll del diálogo). */
function fieldLabel(type, language, t) {
  const def = FIELD_DEFS[type];
  const langKey = language === "es" ? "es" : "en";
  const dictionaryLabel = FIELD_LABELS_DICTIONARY[langKey]?.[type];
  if (dictionaryLabel) return dictionaryLabel;
  const translationKey = `field_${type}`;
  const translated = t(translationKey);
  if (translated && translated !== translationKey) return translated;
  return def?.label || type;
}

function PaletteButton({ type, label, onAdd, index, dragProps, isDragging }) {
  const def = FIELD_DEFS[type];
  return (
    <button
      type="button"
      onClick={() => onAdd(type)}
      {...dragProps}
      className={cn("fp-item", isDragging && "is-dragging")}
      style={{ "--fp-i": index }}
    >
      <span className="fp-ico" aria-hidden="true">
        <def.icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
      </span>
      <span className="fp-label">{label}</span>
      <span className="fp-act" aria-hidden="true">
        <Plus className="fp-plus h-3.5 w-3.5" strokeWidth={3} />
        <GripVertical className="fp-grip h-3.5 w-3.5" />
      </span>
    </button>
  );
}

function PaletteItem({ type, onAdd, language, t, index }) {
  const def = FIELD_DEFS[type];
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `palette:${type}`,
    data: { fromPalette: true, type },
  });

  if (!def) return null;

  return (
    <PaletteButton
      type={type}
      label={fieldLabel(type, language, t)}
      onAdd={onAdd}
      index={index}
      isDragging={isDragging}
      dragProps={{ ref: setNodeRef, ...listeners, ...attributes }}
    />
  );
}

function StaticPaletteItem({ type, onAdd, language, t, index }) {
  if (!FIELD_DEFS[type]) return null;
  return (
    <PaletteButton
      type={type}
      label={fieldLabel(type, language, t)}
      onAdd={onAdd}
      index={index}
    />
  );
}

export function FieldPalette({ onAdd, draggable = true }) {
  const { t, language } = useLanguage();
  const isEs = language === "es";
  const Item = draggable ? PaletteItem : StaticPaletteItem;

  const getGroupTitle = (group) => {
    const langKey = isEs ? "es" : "en";
    const dictionaryTitle = GROUP_TITLES_DICTIONARY[langKey]?.[group.id];
    if (dictionaryTitle) return dictionaryTitle;
    const translationKey = `fieldGroup_${group.id}`;
    const translated = t(translationKey);
    if (translated && translated !== translationKey) return translated;
    return group.label;
  };

  return (
    <div className="fp-root">
      {FIELD_GROUPS.map((group) => {
        // Los tipos `hidden` (legado) siguen pintándose en formularios viejos,
        // pero no se ofrecen para campos nuevos.
        const types = Object.keys(FIELD_DEFS).filter(
          (type) => FIELD_DEFS[type].group === group.id && !FIELD_DEFS[type].hidden
        );
        if (!types.length) return null;
        const gs = GROUP_STYLE[group.id] || DEFAULT_GROUP_STYLE;
        const GIcon = gs.icon;
        return (
          <section key={group.id} className="fp-group" style={{ "--fp-accent": gs.accent }}>
            <header className="fp-head">
              <span className="fp-head-ico" aria-hidden="true">
                <GIcon className="h-3.5 w-3.5" strokeWidth={2.2} />
              </span>
              <h3 className="fp-head-title">{getGroupTitle(group)}</h3>
              <span className="fp-head-line" aria-hidden="true" />
              <span className="fp-head-count">{types.length}</span>
            </header>
            <div className="fp-list">
              {types.map((type, i) => (
                <Item key={type} type={type} onAdd={onAdd} language={language} t={t} index={i} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export default FieldPalette;
