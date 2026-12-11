import { forwardRef, useCallback, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Plus, Search, FolderOpen } from "lucide-react";
import { useForms } from "../../hooks/useForms.js";
import { useDebounce } from "../../hooks/useDebounce.js";
import { useRealtimeStats } from "../../hooks/useRealtimeStats.js";
import { useAuth } from "../../hooks/useAuth.js";
import { Button } from "../ui/Button.jsx";
import { Input } from "../ui/Input.jsx";
import { Skeleton, EmptyState } from "../ui/Feedback.jsx";
import { ConfirmModal } from "../ui/Modal.tsx";
import { FormCard } from "./FormCard.jsx";
import { FilteredFormsList } from "./FilteredFormsList.jsx";
import { cn } from "../../lib/utils.js";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { useRoleT } from "../../lib/roleI18n.js";
import { builderPath } from "../../lib/routes.js";

const FILTER_EASE_OUT = [0.23, 1, 0.32, 1];

function getFilterMotion(reduceMotion, delay = 0) {
  const duration = reduceMotion ? 0.12 : 0.15;
  const enterTransform = reduceMotion ? "translateY(0px)" : "translateY(4px)";
  const exitTransform = reduceMotion ? "translateY(0px)" : "translateY(-4px)";

  return {
    initial: { opacity: 0, transform: enterTransform },
    animate: {
      opacity: 1,
      transform: "translateY(0px)",
      transition: {
        duration,
        ease: FILTER_EASE_OUT,
        delay: reduceMotion ? 0 : delay,
      },
    },
    exit: {
      opacity: 0,
      transform: exitTransform,
      transition: { duration, ease: FILTER_EASE_OUT },
    },
  };
}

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
  const reduceMotion = useReducedMotion();
  const { t, language } = useLanguage();
  const rt = useRoleT();
  const { isAuthenticated, user } = useAuth();
  // Sin sesión no hay gestión de formularios: todo vacío y sin acciones
  const canManage = isAuthenticated && !publicOnly && !guestMode;
  const filters = guestMode
    ? [
        { id: "all", label: t("all") },
        { id: "public", label: rt("visibilityPublic") },
        { id: "private", label: rt("visibilityPrivate") },
      ]
    : [
        { id: "all", label: t("all") },
        { id: "published", label: t("published") },
        { id: "draft", label: t("drafts") },
        { id: "favorites", label: t("favorites") },
        { id: "archived", label: t("archived") },
      ];
  const [internalFilter, setInternalFilter] = useState("all");
  const filter = filterProp ?? internalFilter;
  const setFilter = onFilterChange ?? setInternalFilter;
  // Un filtro heredado del panel (p. ej. "draft") no existe en el escaparate.
  const safeFilter = guestMode && !["all", "public", "private"].includes(filter) ? "all" : filter;

  const [searchInput, setSearchInput] = useState("");
  const search = useDebounce(searchInput, 300);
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
    let list = publishedOnly ? forms.filter((f) => f.status === "published") : forms;
    if (isControlled && !guestMode) {
      const query = search.trim().toLowerCase();
      list = list.filter((f) => {
        if (query && !(f.title || "").toLowerCase().includes(query)) return false;
        switch (safeFilter) {
          case "published":
            return !f.isArchived && f.status === "published";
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

  // SSE: refresca la lista (y sus conteos de respuestas/vistas) sin recargar,
  // solo en la vista autenticada de gestión. En el escaparate público (guestMode)
  // no hay token y ya sondea `useForms`; el hook no conecta sin token igualmente.
  // Con fuente controlada el padre es el único suscriptor y refresca la lista
  // compartida: aquí ni se abre la conexión (`enabled: false`).
  const lastStatsUpdate = useRef(0);
  useRealtimeStats({
    general: true,
    enabled: !isControlled,
    onStatsUpdated: (eventData) => {
      if (isControlled || guestMode || eventData?._fallbackPoll) return;
      const now = Date.now();
      if (now - lastStatsUpdate.current < 900) return;
      lastStatsUpdate.current = now;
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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {title !== "" && <h2 className="text-lg font-semibold text-fg">{title || t("yourForms")}</h2>}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          {(canManage || guestMode) && !hideFilters && <div className="flex flex-wrap items-center gap-1.5">
            {filters.map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                aria-pressed={safeFilter === f.id}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-sm font-medium transition-[color,background-color,box-shadow] duration-300 ease-out",
                  safeFilter === f.id ? "bg-brand-600 text-on-brand-600 shadow-soft" : "text-muted hover:bg-surface-2 hover:text-fg"
                )}
              >
                {f.label}
              </button>
            ))}
          </div>}
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder={t("searchForms")} className="h-9 pl-9" />
          </div>
        </div>
      </div>

      <div className="relative mt-5">
        {/* Recarga suave: línea de progreso en vez de parpadeo de skeletons. */}
        {guestMode && loading && forms.length > 0 && (
          <div className="absolute -top-2 left-0 right-0 h-0.5 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
            <div className="h-full w-1/3 animate-[guestbar_1.1s_ease-in-out_infinite] rounded-full bg-brand-gradient" />
          </div>
        )}
        {loading && visibleForms.length === 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-56 rounded-2xl" />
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
          <AnimatePresence initial={false} mode="popLayout">
            {visibleForms.length === 0 ? (
              <motion.div key="forms-empty" {...getFilterMotion(reduceMotion)}>
                {emptyState}
              </motion.div>
            ) : (
              <motion.div
                key="forms-grid"
                className="relative grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
                {...getFilterMotion(reduceMotion)}
              >
                <AnimatePresence initial={false} mode="popLayout">
                  {visibleForms.map((form, index) => (
                    <motion.div
                      key={form._id}
                      {...getFilterMotion(reduceMotion, Math.min(index * 0.02, 0.06))}
                    >
                      <FormCard
                        form={form}
                        index={index}
                        publicOnly={publicOnly}
                        guestMode={guestMode}
                        onDuplicate={handleDuplicate}
                        onDelete={setToDelete}
                        onPatch={handlePatch}
                      />
                    </motion.div>
                  ))}
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>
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
