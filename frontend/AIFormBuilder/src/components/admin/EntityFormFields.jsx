import { Building2, Check, Hash, Layers, Tag } from "lucide-react";
import { useController, useWatch } from "react-hook-form";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { useRoleT } from "../../lib/roleI18n.js";
import { AdminInput } from "./FormFields.jsx";
import { CATEGORY_META } from "./EntitySelect.jsx";
import { UserModalHero, UserSection } from "./UserModalKit.jsx";
import "./usermodal.css";

/**
 * Alta y edición de entidades — mismo lenguaje "Identity Forge" que los
 * modales de usuarios. Cabecera viva (nombre, código y categoría) y dos
 * secciones: Identificación y Clasificación. La categoría pasa de un <select>
 * a tarjetas con el icono de `CATEGORY_META`, el mismo de la lista y el buscador.
 * La lógica (esquema, envío) sigue en la página; aquí solo se pinta.
 */
export function EntityFormFields({ control, errors, isCreate, lockedCode }) {
  const { t } = useLanguage();
  const rt = useRoleT();
  const [codeValue, nameValue, shortValue, categoryValue] = useWatch({
    control,
    name: ["code", "name", "shortName", "category"],
  });

  const tx = (key, fallback) => {
    const v = t(key);
    return !v || v === key ? fallback : v;
  };

  const code = isCreate ? String(codeValue || "").trim() : lockedCode || "";
  const meta = CATEGORY_META[categoryValue];
  const categoryLabel = meta?.labelKey ? rt(meta.labelKey) : categoryValue || "";

  const idDone =
    String(nameValue || "").trim().length >= 2 &&
    (!isCreate || code.length >= 2) &&
    !errors.name && !errors.code && !errors.shortName;
  const classDone = !!categoryValue && !errors.category;
  const flags = [idDone, classDone];
  const done = flags.filter(Boolean).length;

  const subtitle = [code, String(shortValue || "").trim()].filter(Boolean).join(" · ");

  return (
    <div className="um-form">
      <UserModalHero
        name={nameValue}
        email={subtitle}
        mono
        icon={Building2}
        roleLabel={categoryLabel}
        done={done}
        total={flags.length}
        label={tx("usersFormProgress", "Progreso")}
      />

      <UserSection
        n={1}
        index={0}
        icon={Building2}
        done={idDone}
        title={tx("entitiesSecIdentity", "Identificación")}
        hint={tx("entitiesSecIdentityHint", "Cómo se nombra y se reconoce la entidad en el sistema.")}
      >
        {isCreate ? (
          <AdminInput
            id="adm-entity-code"
            label={t("entitiesCode")}
            icon={Hash}
            placeholder={t("entitiesCodeExample")}
            autoComplete="off"
            spellCheck={false}
            className="adm-mono"
            control={control}
            name="code"
            error={errors.code?.message}
          />
        ) : (
          <p className="um-lock">
            <Hash className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t("entitiesCode")}:</span>
            <code className="um-mono">{lockedCode || "-"}</code>
          </p>
        )}
        <AdminInput
          id="adm-entity-name"
          label={t("entitiesOfficialName")}
          icon={Building2}
          placeholder={t("entitiesOfficialNamePlaceholder")}
          control={control}
          name="name"
          error={errors.name?.message}
        />
        <AdminInput
          id="adm-entity-shortname"
          label={t("entitiesShortName")}
          icon={Tag}
          placeholder={t("entitiesShortNamePlaceholder")}
          autoComplete="off"
          spellCheck={false}
          hint={t("entitiesShortNameHint")}
          control={control}
          name="shortName"
          error={errors.shortName?.message}
        />
      </UserSection>

      <UserSection
        n={2}
        index={1}
        icon={Layers}
        done={classDone}
        title={t("entitiesCategoryLabel")}
        hint={tx("entitiesSecClassHint", "Define en qué grupo del catálogo aparece.")}
      >
        <CategoryPicker control={control} error={errors.category?.message} rt={rt} />
      </UserSection>
    </div>
  );
}

/** Grupo de radios en tarjetas, ligado a `category` con useController. */
function CategoryPicker({ control, error, rt }) {
  const { field } = useController({ control, name: "category" });
  const entries = Object.entries(CATEGORY_META);

  // Flechas: mueven la selección dentro del grupo, como un radiogroup nativo.
  const onKeyDown = (e) => {
    const i = entries.findIndex(([code]) => code === field.value);
    let next = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (i + 1) % entries.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (i - 1 + entries.length) % entries.length;
    if (next === null) return;
    e.preventDefault();
    field.onChange(entries[next][0]);
    e.currentTarget.querySelectorAll('[role="radio"]')[next]?.focus();
  };

  return (
    <div>
      <div
        className="um-cats"
        role="radiogroup"
        aria-label="Categoría"
        aria-invalid={error ? "true" : undefined}
        data-invalid={error ? "true" : undefined}
        onKeyDown={onKeyDown}
      >
        {entries.map(([code, meta]) => {
          const Icon = meta.icon;
          const on = field.value === code;
          return (
            <button
              key={code}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on || (!field.value && code === entries[0][0]) ? 0 : -1}
              className="um-cat"
              onClick={() => field.onChange(code)}
              onBlur={field.onBlur}
            >
              <span className="um-cat-ico" aria-hidden="true">
                <Icon className="h-4 w-4" strokeWidth={1.9} />
              </span>
              <span className="um-cat-label">{rt(meta.labelKey)}</span>
              <Check className="um-cat-ok" strokeWidth={3.4} aria-hidden="true" />
            </button>
          );
        })}
      </div>
      {error && <p role="alert" className="mt-2 text-xs font-medium" style={{ color: "var(--color-danger)" }}>{error}</p>}
    </div>
  );
}
