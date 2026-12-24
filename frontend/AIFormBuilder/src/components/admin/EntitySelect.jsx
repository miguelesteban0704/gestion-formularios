import { useMemo } from "react";
import { Landmark, Building2, Banknote, Network, MapPin } from "lucide-react";
import { useRoleT } from "../../lib/roleI18n.js";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { ChronoSelect } from "../ui/ChronoSelect.jsx";

export const CATEGORY_META = {
  organos_estatales: { icon: Landmark, labelKey: "entityCategoryStateBodies" },
  oace: { icon: Building2, labelKey: "entityCategoryOaceMinistries" },
  financieras: { icon: Banknote, labelKey: "entityCategoryFinancial" },
  rectoras: { icon: Network, labelKey: "entityCategoryGoverning" },
  locales: { icon: MapPin, labelKey: "entityCategoryPeoplesPower" },
};

/** Convierte el catálogo de entidades en opciones de `ChronoSelect`. */
export function entityOptionsOf(entities = [], categoryLabel = (code) => code) {
  return entities.map((entity) => {
    const meta = CATEGORY_META[entity.category];
    const groupLabel = meta?.labelKey ? categoryLabel(meta.labelKey) : entity.category || "";
    const CategoryIcon = meta?.icon || Landmark;
    return {
      value: entity._id,
      label: entity.name || "",
      subtitle: groupLabel,
      group: groupLabel,
      groupIcon: <CategoryIcon className="h-3.5 w-3.5" strokeWidth={1.7} aria-hidden="true" />,
      icon: <CategoryIcon className="h-4 w-4 shrink-0" strokeWidth={1.7} aria-hidden="true" />,
      searchText: [entity.name, entity.code, groupLabel].filter(Boolean).join(" "),
    };
  });
}

/**
 * Selector de entidades sobre `ChronoSelect`: búsqueda integrada (nombre,
 * código y categoría), agrupación por categoría con icono y subtítulo de
 * categoría bajo el nombre elegido. Controlado: `value` es el `_id` (o ""),
 * `onChange` recibe la entidad completa (o null).
 *
 * Lo consumen `EntitySelectField` (modales de Usuarios y URLs de acceso) y
 * los filtros de entidad de URLs de acceso y Estadísticas públicas.
 */
export function EntitySelect({ entities = [], value = "", onChange, placeholder, ariaLabel }) {
  const rt = useRoleT();
  const { language } = useLanguage();

  const options = useMemo(
    () => entityOptionsOf(entities, rt),
    [entities, rt]
  );

  const selected = entities.find((e) => e._id === value) || null;
  const SelectedIcon = selected ? CATEGORY_META[selected.category]?.icon || Landmark : MapPin;
  const searchPlaceholder = placeholder || rt("searchEntities");

  return (
    <ChronoSelect
      icon={SelectedIcon}
      options={options}
      value={value || ""}
      onChange={(id) => onChange?.(entities.find((e) => e._id === id) || null)}
      placeholder={searchPlaceholder}
      ariaLabel={ariaLabel || rt("entity")}
      searchable
      dropdownMinWidth={320}
      language={language}
      t={(key) =>
        ({
          placeholder: searchPlaceholder,
          search: rt("searchEntities"),
          noMatches: rt("noResults"),
          noOptions: rt("noResults"),
        })[key] ?? ""
      }
    />
  );
}
