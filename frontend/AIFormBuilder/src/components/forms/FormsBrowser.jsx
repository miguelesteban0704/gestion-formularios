import { forwardRef, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Search, FolderOpen, X, LayoutGrid, Globe, PencilLine, Star, Archive, Lock } from "lucide-react";
import { useForms } from "../../hooks/useForms.js";
import { useDebounce } from "../../hooks/useDebounce.js";
import { useRealtimeStats } from "../../hooks/useRealtimeStats.js";
import { isPublishedStatus } from "../../lib/statsWindow.js";
import { useAuth } from "../../hooks/useAuth.js";
import { Button } from "../ui/Button.jsx";
import { Skeleton, EmptyState } from "../ui/Feedback.jsx";
import { ConfirmModal } from "../ui/Modal.tsx";
import { FormCard } from "./FormCard.jsx";
import { FilteredFormsList } from "./FilteredFormsList.jsx";
import { FormsGrid } from "./FormsGrid.jsx";
import { cn } from "../../lib/utils.js";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { useRoleT } from "../../lib/roleI18n.js";
import { builderPath } from "../../lib/routes.js";

/**
 * Self-contained forms list: filter tabs, search, responsive card grid and a
 * delete confirmation. `filter`/`onFilterChange` make the filter optionally
 * controlled (used by the dashboard category cards). `onMutate` fires after any
 * create/delete/favorite change so a parent can refresh aggregate counts.
 * Fuente controlada: si el padre pasa `forms` (lista completa dueño de la
 * única carga), este componente no pide nada ni se suscribe a SSE; filtra
 * esa lista en cliente por pestaña y buscador. Sin `forms`, carga con su
 * propio `useForms` como siempre (Mis Formularios, escaparate público).
 * `guestMode`: mismo diseño para el escaparate de invitados (publicados de
 * todos, sin sesión ni gestión; las acciones viven en la tarjeta).
 */
export const FormsBrowser = forwardRef(function FormsBrowser(
  { title, filter: filterProp, onFilterChange, onMutate, publicOnly = false, guestMode = false, hideFilters = false, publishedOnly = false, forms: formsProp, loading: loadingProp, remove: removeProp, duplicate: duplicateProp, patch: patchProp },
  ref
) {
  const navigate = useNavigate();
  const { t, language } = useLanguage();
  const rt = useRoleT();
  const { isAuthenticated, user } = useAuth();
  // Sin sesión no hay gestión de formularios: todo vacío y sin acciones
  const canManage = isAuthenticated && !publicOnly && !guestMode;
  const filters = guestMode
    ? [
        { id: "all", label: t("all"), icon: LayoutGrid },
        { id: "public", label: rt("visibilityPublic"), icon: Globe },
        { id: "private", label: rt("visibilityPrivate"), icon: Lock },
      ]
    : [
        { id: "all", label: t("all"), icon: LayoutGrid },
        { id: "published", label: t("published"), icon: Globe },
        { id: "draft", label: t("drafts"), icon: PencilLine },
        { id: "favorites", label: t("favorites"), icon: Star },
        { id: "archived", label: t("archived"), icon: Archive },
      ];
  const [internalFilter, setInternalFilter] = useState("all");
  const filter = filterProp ?? internalFilter;
  const setFilter = onFilterChange ?? setInternalFilter;
  // Un filtro heredado del panel (p. ej. "draft") no existe en el escaparate.
  const safeFilter = guestMode && !["all", "public", "private"].includes(filter) ? "all" : filter;

  const [searchInput, setSearchInput] = useState("");
  const search = useDebounce(searchInput, 300);
  const searchRef = useRef(null);
  const segRef = useRef(null);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  /* Fuente controlada (panel): el padre ya cargó la lista completa una sola
     vez; aquí `useForms` queda apagado (`enabled: false`) y los datos vienen
     por props. Sin controlar, el hook pide la lista filtrada al servidor. */
  const isControlled = formsProp !== undefined;
  const internal = useForms({ search, filter: safeFilter, publicOnly, guestMode, enabled: !isControlled });
  const forms = isControlled ? formsProp : internal.forms;
  const loading = isControlled ? (loadingProp ?? false) : internal.loading;
  const remove = isControlled ? removeProp : internal.remove;
  const duplicate = isControlled ? duplicateProp : internal.duplicate;
  const patch = isControlled ? patchProp : internal.patch;
  const reload = internal.reload;
  // Portada pública: solo encuestas publicadas, sin pestañas de filtro.
  // En fuente controlada la pestaña y el buscador se aplican en cliente con
  // la misma semántica que el servidor (título por subcadena sin distinción
  // de mayúsculas; archivados solo en su pestaña).
  const visibleForms = useMemo(() => {
    let list = publishedOnly ? forms.filter((f) => isPublishedStatus(f.status)) : forms;
    if (isControlled && !guestMode) {
      const query = search.trim().toLowerCase();
      list = list.filter((f) => {
        if (query && !(f.title || "").toLowerCase().includes(query)) return false;
        switch (safeFilter) {
          case "published":
            return !f.isArchived && isPublishedStatus(f.status);
          case "draft":
            return !f.isArchived && f.status === "draft";
          case "favorites":
            return !f.isArchived && f.isFavorite;
          case "archived":
            return Boolean(f.isArchived);
          default:
            return !f.isArchived;
        }
      });
    }
    return list;
  }, [forms, publishedOnly, isControlled, guestMode, search, safeFilter]);

  /* Contadores de las pestañas. Solo se pueden calcular con la lista completa:
     con la pestaña «Todos» y sin búsqueda. Se recuerdan al cambiar de pestaña
     (con otra pestaña la lista llega ya filtrada y no sirve para contar). */
  const [counts, setCounts] = useState(null);
  useEffect(() => {
    if (guestMode || loading || safeFilter !== "all" || search.trim()) return;
    const live = forms.filter((f) => !f.isArchived);
    setCounts({
      all: live.length,
      published: live.filter((f) => isPublishedStatus(f.status)).length,
      draft: live.filter((f) => f.status === "draft").length,
      favorites: live.filter((f) => f.isFavorite).length,
    });
  }, [forms, loading, safeFilter, search, guestMode]);

  /* Indicador deslizante de la pestaña activa: se mide el botón y se pasa a CSS
     como --x / --w (la animación la hace CSS con un transform). */
  useLayoutEffect(() => {
    const seg = segRef.current;
    if (!seg) return undefined;
    const measure = () => {
      const a = seg.querySelector('[aria-pressed="true"]');
      seg.style.setProperty("--w", a ? `${a.offsetWidth}px` : "0px");
      seg.style.setProperty("--x", a ? `${a.offsetLeft}px` : "0px");
    };
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(seg);
    return () => ro.disconnect();
  }, [safeFilter, guestMode, language, counts]);

  // SSE: refresca la lista (y sus conteos de respuestas/vistas) sin recargar,
  // solo en la vista autenticada de gestión. En el escaparate público (guestMode)
  // no hay token y ya sondea `useForms`; el hook no conecta sin token igualmente.
  // Con fuente controlada el padre es el único suscriptor y refresca la lista
  // compartida: aquí ni se abre la conexión (`enabled: false`).
  useRealtimeStats({
    general: true,
    enabled: !isControlled,
    onStatsUpdated: () => {
      if (isControlled || guestMode) return;
      reload();
    },
  });

  /* Callbacks estables: `FormCard` es `memo` y con referencias nuevas en
     cada render el memo no ahorraría nada (p. ej. al teclear en el buscador,
     cuyo estado vive aquí y re-renderiza la rejilla en cada tecla). */
  const handleDelete = useCallback(
    async (id) => {
      await remove(id);
      onMutate?.();
    },
    [remove, onMutate],
  );
  const handleDuplicate = useCallback(
    async (id) => {
      await duplicate(id);
      onMutate?.();
    },
    [duplicate, onMutate],
  );
  const handlePatch = useCallback(
    (id, data) => {
      patch(id, data);
      onMutate?.();
    },
    [patch, onMutate],
  );

  const emptyState = (
    <EmptyState
      icon={searchInput ? Search : FolderOpen}
      title={searchInput ? t("noFormsMatch") : t("noFormsYet")}
      description={
        searchInput ? t("searchFormsHint") : guestMode ? rt("emptyPublicForms") : t("createFirstForm")
      }
      action={
        !searchInput && canManage && (
          <div className="flex gap-2">
            <Button onClick={() => navigate(builderPath(language, "new", {}, user?.entity?.code))}>
              <Plus className="h-4 w-4" /> {t("blankForm")}
            </Button>
            {/* AI feature hidden - retained in code: the "Use AI" button used to
                live here (Sparkles → builderPath(..., { ai: true })). The
                AIGenerateModal is still mounted in Builder, but nothing in the UI can
                open it anymore. */}
          </div>
        )
      }
    />
  );

  return (
    <div ref={ref} className="scroll-mt-6">
      {title !== "" && <h2 className="mb-3 text-lg font-semibold text-fg">{title || t("yourForms")}</h2>}
      <div className="fb-bar">
        {(canManage || guestMode) && !hideFilters ? (
          <div className="fb-seg" ref={segRef} role="group" aria-label={t("yourForms")}>
            <span className="fb-ind" aria-hidden="true" />
            {filters.map((f) => {
              const Icon = f.icon;
              const n = counts?.[f.id];
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  aria-pressed={safeFilter === f.id}
                  className="fb-chip"
                >
                  <Icon className="fb-chip-ico" aria-hidden="true" />
                  <span>{f.label}</span>
                  {n !== undefined && <span className="fb-chip-n">{n}</span>}
                </button>
              );
            })}
          </div>
        ) : (
          <span />
        )}

        <div className="fb-search">
          <span className="fb-search-ring" aria-hidden="true" />
          <Search className="fb-search-ico" aria-hidden="true" />
          <input
            ref={searchRef}
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && searchInput) {
                e.stopPropagation();
                setSearchInput("");
              }
            }}
            placeholder={t("searchForms")}
            aria-label={t("searchForms")}
            autoComplete="off"
            spellCheck={false}
            className="fb-search-input"
          />
          {searchInput && !loading && (
            <span className="fb-hit" aria-live="polite">
              {visibleForms.length}
            </span>
          )}
          {searchInput && (
            <button
              type="button"
              className="fb-search-clear"
              aria-label={language === "es" ? "Borrar búsqueda" : "Clear search"}
              onClick={() => {
                setSearchInput("");
                searchRef.current?.focus();
              }}
            >
              <X className="h-3.5 w-3.5" strokeWidth={2.4} />
            </button>
          )}
        </div>
      </div>

      <div className="relative mt-6">
        {/* Recarga suave: línea de progreso en vez de parpadeo de skeletons. */}
        {guestMode && loading && forms.length > 0 && (
          <div className="absolute -top-2 left-0 right-0 h-0.5 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
            <div className="h-full w-1/3 animate-[guestbar_1.1s_ease-in-out_infinite] rounded-full bg-brand-gradient" />
          </div>
        )}
        {loading && visibleForms.length === 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="fb-skel h-56" />
            ))}
          </div>
        ) : guestMode ? (
          visibleForms.length === 0 ? emptyState : (
            <FilteredFormsList
              forms={visibleForms}
              activeTab={safeFilter}
              searchValue={searchInput}
              onDuplicate={handleDuplicate}
              onDelete={setToDelete}
              onPatch={handlePatch}
            />
          )
        ) : (
          <FormsGrid
            forms={visibleForms}
            className="fb-grid relative grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
            empty={emptyState}
          >
            {(form, index) => (
              <FormCard
                form={form}
                index={index}
                publicOnly={publicOnly}
                guestMode={guestMode}
                onDuplicate={handleDuplicate}
                onDelete={setToDelete}
                onPatch={handlePatch}
              />
            )}
          </FormsGrid>
        )}
      </div>

      {!guestMode && (
      <ConfirmModal
        open={!!toDelete}
        loading={deleting}
        onClose={() => !deleting && setToDelete(null)}
        onConfirm={async () => {
          // El botón entra en estado de carga: ni doble clic ni doble request.
          setDeleting(true);
          try {
            await handleDelete(toDelete._id);
          } finally {
            setDeleting(false);
            setToDelete(null);
          }
        }}
        title={t("deleteFormQuestion")}
        description={`"${toDelete?.title}" ${t("deleteFormDescription")}`}
        confirmText={t("deleteForm")}
        danger
      />
      )}
    </div>
  );
});
