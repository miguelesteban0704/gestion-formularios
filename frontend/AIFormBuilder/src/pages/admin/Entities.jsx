import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Activity, Building2, Hash, Layers, LayoutGrid, Pencil, Plus, PowerOff, Settings, Tag, Trash2 } from "lucide-react";
import { adminApi } from "../../services/index.js";
import { useRoleT } from "../../lib/roleI18n.js";
import { Pill } from "../../components/admin/AdminTable.jsx";
import { CATEGORY_META } from "../../components/admin/EntitySelect.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { FormModal } from "../../components/ui/Modal.tsx";
import { AppleSpotlight } from "../../components/ui/apple-spotlight";
import { FabSpeedDial } from "../../components/ui/FabSpeedDial";
import { ChronoSelect } from "../../components/ui/ChronoSelect.jsx";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { cn } from "../../lib/utils.js";
import {
  AdminFieldGroup,
  AdminInput,
  AdminSelect,
} from "../../components/admin/FormFields.jsx";
import {
  AdminHeader,
  AdminPanel,
  StatTile,
  useConfirm,
  notifySaved,
  notifyDeleted,
  notifyError,
} from "../../components/admin/AdminKit.jsx";
import {
  Segmented,
  applySpotlightQuery,
  ListSection,
  MetaDot,
  MetaLine,
  RowHeading,
  RowShell,
  SpotlightTrigger,
  SummaryBar,
  useSpotlightHotkey,
} from "../../components/admin/ListChrome.jsx";

// ─── Zod schema ──────────────────────────────────────────────────────────────
function buildEntitySchema(t) {
  return z.object({
    code: z.string()
      .min(2, t("entitiesValidationCodeMin"))
      .max(32, t("entitiesValidationCodeMax"))
      .regex(/^[a-z0-9-]+$/, t("entitiesValidationCodePattern")),
    name: z.string()
      .min(2, t("entitiesValidationNameMin"))
      .max(160, t("entitiesValidationNameMax")),
    shortName: z.string().max(32, t("entitiesValidationShortNameMax")),
    category: z.string().min(1, t("entitiesValidationCategoryRequired")),
  });
}

// Rejilla de las 4 columnas (Nombre | Categoría | Estado | Acciones): la
// comparten la cabecera de la lista y cada fila, así si cambia un lado,
// cambian los dos y la alineación no se rompe. La última columna es `fr`
// (no `auto`) porque cabecera y filas son rejillas independientes: un track
// `auto` tomaría el ancho del contenido de cada una y desalinearía las
// columnas (ver Users.jsx).
const ENTITIES_COLS =
  "lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,0.65fr)_minmax(0,0.6fr)]";

const TRIGGER_ID = "adm-entities-spotlight-trigger";

/** CRUD de entidades: el catálogo sembrado más las altas manuales. */
export default function Entities() {
  const rt = useRoleT();
  const { t } = useLanguage();
  const { confirm } = useConfirm();
  const schema = useMemo(() => buildEntitySchema(t), [t]);
  const [entities, setEntities] = useState([]);
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [density, setDensity] = useState("a");
  const [sortBy, setSortBy] = useState("server");
  const [query, setQuery] = useState("");
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const notifyEntityError = (error) =>
    notifyError(error, { title: rt("entityOperationFailed"), badge: rt("errorBadge") });

  // Activar/desactivar una entidad
  const toggleStatus = async (entity) => {
    setBusy(true);
    try {
      const nextActive = entity.isActive === false;
      await adminApi.updateEntity(entity._id, { isActive: nextActive });
      notifySaved(nextActive ? t("entitiesActivate") : t("entitiesDeactivate"), {
        badge: rt("savedBadge"),
      });
      load();
    } catch (err) {
      notifyEntityError(err);
    } finally {
      setBusy(false);
    }
  };

  // react-hook-form: un único estado para el modal de alta/edición.
  const { control, handleSubmit, reset, formState: { errors } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { code: "", name: "", shortName: "", category: "organos_estatales" },
    mode: "onChange",
  });

  const load = () =>
    adminApi.entities({ category }).then((d) => setEntities(d.entities)).catch(notifyEntityError);

  // El texto ya no va al servidor: buscar es un salto con ⌘K / Ctrl K
  // sobre lo que está cargado, y el server solo decide la categoría.
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category]);

  useSpotlightHotkey(spotlightOpen, setSpotlightOpen);

  const byCategory = useMemo(() => {
    const map = new Map();
    for (const e of entities) map.set(e.category, (map.get(e.category) || 0) + 1);
    return map;
  }, [entities]);

  const inactive = useMemo(() => entities.filter((e) => e.isActive === false).length, [entities]);
  const active = useMemo(() => entities.filter((e) => e.isActive !== false).length, [entities]);

  // El orden por defecto es el del servidor (categoría y nombre); el
  // resto son órdenes locales sobre el conjunto ya filtrado.
  const sortedEntities = useMemo(() => {
    const list = [...entities];
    if (sortBy === "name") list.sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "es"));
    else if (sortBy === "code") list.sort((a, b) => String(a.code || "").localeCompare(String(b.code || ""), "es"));
    else if (sortBy === "recent") list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return list;
  }, [entities, sortBy]);

  const submit = async (values) => {
    setBusy(true);
    try {
      if (modal.mode === "create") await adminApi.createEntity(values);
      else await adminApi.updateEntity(modal.entity._id, {
        name: values.name,
        shortName: values.shortName,
        category: values.category,
      });
      notifySaved(modal.mode === "create" ? rt("newEntity") : rt("entityUpdatedTitle"), {
        badge: rt("savedBadge"),
      });
      setModal(null);
      load();
    } catch (err) {
      notifyEntityError(err);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (entity) => {
    const ok = await confirm({
      title: rt("entityDeleteTitle", entity.name),
      description: rt("entityDeleteDescription"),
      confirmText: rt("entityDeleteConfirm"),
      detail: [
        rt("entityDeleteAccessUrlsDetail"),
        rt("entityDeleteFormsDetail"),
      ],
      onConfirm: async () => {
        await adminApi.deleteEntity(entity._id);
        notifyDeleted(rt("entity"), {
          title: rt("entityDeletedTitle"),
          badge: rt("deletedBadge"),
        });
        load();
      },
    });
    if (!ok) return;
  };

  const isCreate = modal?.mode === "create";
  // Cada categoría con su icono (el de `CATEGORY_META`: Landmark para los
  // Órganos Estatales, edificio, billete, red y pin de mapa), el mismo que
  // ya usan la columna Categoría y los resultados del buscador.
  const categoryOptions = Object.entries(CATEGORY_META).map(([code, meta]) => {
    const CatIcon = meta.icon;
    return {
      value: code,
      label: rt(meta.labelKey),
      icon: <CatIcon className="h-3.5 w-3.5" aria-hidden="true" />,
    };
  });
  const categoryLabel = (code) => {
    const labelKey = CATEGORY_META[code]?.labelKey;
    return labelKey ? rt(labelKey) : code;
  };

  const STATUS_OPTIONS = [
    { id: "", label: t("entitiesStatusAll"), icon: <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" /> },
    { id: "active", label: t("entitiesStatusActive"), icon: <Activity className="h-3.5 w-3.5" aria-hidden="true" /> },
    { id: "inactive", label: t("entitiesStatusInactive"), icon: <PowerOff className="h-3.5 w-3.5" aria-hidden="true" /> },
  ];
  const statusLabelOf = (s) => STATUS_OPTIONS.find((o) => o.id === s)?.label || "";

  const openCreate = () => {
    reset({ code: "", name: "", shortName: "", category: "organos_estatales" });
    setModal({ mode: "create" });
  };

  const closeSpotlight = () => {
    setSpotlightOpen(false);
    requestAnimationFrame(() => document.getElementById(TRIGGER_ID)?.focus());
  };

  // Resultados del overlay: nombre, código y categoría, en el mismo
  // orden que la lista. Al elegir uno se cierra y se hace scroll hasta
  // su fila (ancla `ent-<id>` en EntityRow).
  const spotlightResults = sortedEntities.map((x) => {
    const CatIcon = CATEGORY_META[x.category]?.icon || Building2;
    return {
      icon: <CatIcon />,
      label: x.name || "-",
      description: [
        x.code,
        categoryLabel(x.category),
        x.isActive === false ? t("entityStatusInactive") : t("entityStatusActive"),
      ]
        .filter(Boolean)
        .join(" · ") || "-",
      link: `#ent-${x._id}`,
      keywords: [
        x._id,
        x.code,
        x.name,
        x.shortName,
        x.category,
        categoryLabel(x.category),
        x.isActive === false
          ? t("entityStatusInactive").toLowerCase()
          : t("entityStatusActive").toLowerCase(),
      ].filter(Boolean),
    };
  });

  // La consulta del overlay filtra la tabla en vivo con su misma regla:
  // al escribir solo quedan las coincidencias, y al elegir una se cierra
  // el overlay con el filtro fijado (el chip lo muestra y lo quita).
  const activeQuery = query.trim();
  const statusFiltered = status ? sortedEntities.filter((e) => (e.isActive === false ? "inactive" : "active") === status) : sortedEntities;
  const filteredEntities = applySpotlightQuery(statusFiltered, spotlightResults, query, (x) => `#ent-${x._id}`);

  // Acciones rápidas del overlay: fijan el filtro de categoría y cierran.
  const spotlightShortcuts = [
    { label: t("entitiesCategoryAll"), icon: <Layers />, onClick: () => { setCategory(""); closeSpotlight(); } },
    ...Object.entries(CATEGORY_META).map(([code, meta]) => ({
      label: rt(meta.labelKey),
      icon: <meta.icon />,
      onClick: () => { setCategory(code); closeSpotlight(); },
    })),
  ];

  const SORTS = [
    { id: "server", label: t("entitiesSortServer") },
    { id: "name", label: t("entitiesSortName") },
    { id: "code", label: t("entitiesSortCode") },
    { id: "recent", label: t("entitiesSortRecent") },
  ];

  return (
    <div className="animate-page-enter relative mx-auto max-w-7xl px-4 py-8 lg:px-8">
        <AdminHeader
          eyebrow={rt("entities")}
          title={t("entitiesTitle")}
          description={t("entitiesDesc")}
        >
          <Button size="md" onClick={openCreate}>
            <Building2 className="h-4 w-4" strokeWidth={1.7} />
            <Plus className="h-4 w-4" strokeWidth={1.7} /> {rt("newEntity")}
          </Button>
        </AdminHeader>

        <section className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4" aria-label={t("entitiesSummaryLabel")}>
          <StatTile icon={Building2} label={t("entitiesCard")} value={entities.length} tone="accent" />
          <StatTile icon={Building2} label={t("entitiesActive")} value={active} tone="success" />
          <StatTile icon={Layers} label={t("entitiesCategories")} value={byCategory.size} tone="info" />
          <StatTile icon={Building2} label={t("entitiesInactive")} value={inactive} tone={inactive ? "warning" : "success"} />
        </section>

        <div className="relative z-30 mt-6">
          <AdminPanel className="p-5 sm:p-6">
            <div className="flex flex-wrap items-end gap-4 w-full">
              <div className="flex-1 min-w-[200px]">
                <SpotlightTrigger
                  id={TRIGGER_ID}
                  label={t("entitiesSearchLabel")}
                  placeholder={activeQuery || t("entitiesSearchPlaceholder")}
                  ariaLabel={t("entitiesSearchEntities")}
                  onClick={() => setSpotlightOpen(true)}
                />
              </div>
              <div className="w-[16rem] shrink-0">
                <p className="adm-label">{t("entitiesCategoryLabel")}</p>
                <ChronoSelect
                  label=""
                  icon={null}
                  options={[
                    { value: "", label: t("entitiesCategoryAll"), icon: <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" /> },
                    ...categoryOptions,
                  ]}
                  value={category}
                  onChange={setCategory}
                  ariaLabel={t("entitiesFilterByCategory")}
                  dropdownMinWidth={240}
                />
              </div>
              <div className="w-[18rem] shrink-0">
                <p className="adm-label">{t("entitiesStatusLabel")}</p>
                <Segmented
                  ariaLabel={t("entitiesFilterByStatus")}
                  value={status}
                  onChange={setStatus}
                  options={STATUS_OPTIONS}
                />
              </div>
            </div>
          </AdminPanel>
        </div>

        <SummaryBar icon={Building2} tickKey={`${filteredEntities.length}-${category}-${status}-${activeQuery}`}>
          {activeQuery
            ? t("entitiesSearchResults", { count: filteredEntities.length, query: activeQuery })
            : category || status
              ? t("entitiesFilteredCount", {
                  count: entities.length,
                  filters: [
                    category ? categoryLabel(category) : "",
                    status ? statusLabelOf(status) : "",
                  ].filter(Boolean).join(" · "),
                })
              : `${entities.length} ${t("entitiesInCatalog")}`}
        </SummaryBar>

        <ListSection
          title={t("entitiesListTitle")}
          countText={String(filteredEntities.length)}
          sorts={SORTS}
          sortBy={sortBy}
          onSort={setSortBy}
          density={density}
          onDensity={setDensity}
          chips={[
            ...(activeQuery ? [{ key: "search", label: t("entitiesSearchChip", { query: activeQuery }), onClear: () => setQuery("") }] : []),
            ...(category ? [{ key: "category", label: categoryLabel(category), onClear: () => setCategory("") }] : []),
            ...(status ? [{ key: "status", label: statusLabelOf(status), onClear: () => setStatus("") }] : []),
          ]}
          columns={[
            { icon: Building2, label: t("entitiesColumnName") },
            { icon: Layers, label: t("entitiesCategoryLabel") },
            { icon: Activity, label: t("entitiesStatusLabel") },
            { icon: Settings, label: t("entitiesActionsLabel") },
          ]}
          colsClass={ENTITIES_COLS}
          rows={filteredEntities}
          renderRow={(x, i, d) => (
            <EntityRow
              key={x._id || i}
              entity={x}
              index={i}
              density={d}
              rt={rt}
              onEdit={(e) => {
                reset({ code: e.code, name: e.name, shortName: e.shortName || "", category: e.category });
                setModal({ mode: "edit", entity: e });
              }}
              onToggleStatus={toggleStatus}
              onDelete={remove}
            />
          )}
          empty={{
            icon: Building2,
            title: rt("noResults"),
            hint: activeQuery ? t("entitiesTryAnotherTerm") : t("entitiesTryAnotherCategory"),
          }}
        />

      {/* Overlay AppleSpotlight: buscador tipo Spotlight (⌘K / Ctrl K) con
          resultados locales sobre el catálogo y las categorías como
          acciones rápidas. Lo escrito filtra la tabla en vivo; al elegir
          uno se cierra con el filtro fijado y se hace scroll. */}
      <AppleSpotlight
        isOpen={spotlightOpen}
        handleClose={closeSpotlight}
        shortcuts={spotlightShortcuts}
        results={spotlightResults}
        value={query}
        onQueryChange={setQuery}
        placeholder={t("entitiesSpotlightPlaceholder")}
        ariaLabel={t("entitiesSearchEntities")}
        emptyText={t("entitiesSpotlightEmptyText")}
        emptySubText={t("entitiesSpotlightEmptySub")}
        onSelect={(item) => {
          closeSpotlight();
          document
            .getElementById((item.link || "").replace(/^#/, ""))
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
        }}
      />

<FormModal
        open={!!modal}
        onClose={() => (busy ? undefined : setModal(null))}
        title={isCreate ? rt("newEntity") : t("entitiesEditEntity")}
        description={isCreate ? t("entitiesEditCodeDesc") : undefined}
        size="md"
        closeOnOverlay={!busy}
        closeOnEsc={!busy}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setModal(null)} disabled={busy}>{t("entitiesCancel")}</Button>
            <Button type="submit" form="admin-entity-form" loading={busy}>{t("entitiesSave")}</Button>
          </>
        }
      >
        <form id="admin-entity-form" onSubmit={handleSubmit(submit)} className="space-y-4 pt-1" noValidate>
          {isCreate && (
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
          <AdminSelect
            id="adm-entity-category"
            label={t("entitiesCategoryLabel")}
            icon={Layers}
            control={control}
            name="category"
            error={errors.category?.message}
            options={categoryOptions.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          />
        </form>
      </FormModal>
    </div>
  );
}

/**
 * Fila-entidad en las dos densidades del design sheet: nombre oficial y
 * su meta (código y fecha de alta) como cabecera, y categoría, estado y
 * acciones alineados con la cabecera de la lista. Todo lo que no exista
 * cae a "-".
 */
function EntityRow({ entity, index, density, rt, onEdit, onToggleStatus, onDelete }) {
  const { t } = useLanguage();
  const created = (() => {
    const raw = entity.createdAt;
    if (!raw) return null;
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString();
  })();

  return (
    <RowShell id={`ent-${entity._id || index}`} index={index} density={density}>
      <div className={cn("flex flex-wrap items-center gap-x-5 gap-y-3", ENTITIES_COLS)}>
        <div className="min-w-0 basis-full lg:basis-auto">
          <RowHeading>{entity.name || "-"}</RowHeading>
          <MetaLine>
            {entity.shortName && (
              <span className="adm-mono font-semibold text-ink">{entity.shortName}</span>
            )}
            {entity.shortName && <MetaDot />}
            <span className="adm-mono" aria-hidden="true">{entity.code || "-"}</span>
            {created && (
              <>
                <MetaDot />
                <span>{t("entitiesEntityHigh")} {created}</span>
              </>
            )}
          </MetaLine>
        </div>

        <div className="min-w-0">
          <Pill tone="gold">
            {CATEGORY_META[entity.category]?.labelKey
              ? rt(CATEGORY_META[entity.category].labelKey)
              : entity.category || "-"}
          </Pill>
        </div>

        <div className="min-w-0">
          <Pill tone={entity.isActive === false ? "amber" : "green"} dot>
            {entity.isActive === false ? t("entityStatusInactive") : t("entityStatusActive")}
          </Pill>
        </div>

        <div className="flex basis-full items-center justify-end gap-1 lg:basis-auto lg:justify-start">
          <FabSpeedDial
            label={t("entitiesActionsOf", { name: entity.name || rt("entity") })}
            actions={[
              {
                id: "edit",
                label: t("entitiesEditLabel", { name: entity.name || rt("entity") }),
                icon: <Pencil className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />,
                onClick: () => onEdit(entity),
              },
              {
                id: "toggle-active",
                label: entity.isActive === false ? t("entitiesActivate") : t("entitiesDeactivate"),
                icon: <PowerOff className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />,
                onClick: () => onToggleStatus(entity),
              },
              {
                id: "delete",
                label: t("entitiesDeleteLabel", { name: entity.name || rt("entity") }),
                icon: <Trash2 className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />,
                danger: true,
                onClick: () => onDelete(entity),
              },
            ]}
          />
        </div>
      </div>
    </RowShell>
  );
}
