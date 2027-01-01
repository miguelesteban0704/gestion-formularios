import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  closestCenter,
  useDroppable,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, verticalListSortingStrategy } from "@dnd-kit/sortable";
import {
  ArrowLeft,
  Undo2,
  Redo2,
  Eye,
  Share2,
  Globe,
  Sparkles,
  Layers,
  Settings2,
  Check,
  Loader2,
  ClipboardCheck,
  BarChart3,
  FileQuestion,
  Trash2,
  Plus,
} from "lucide-react";
import { formApi } from "../services/index.js";
import { useHistoryState } from "../hooks/useHistoryState.js";
import { createField, FIELD_DEFS } from "../lib/fieldTypes.js";
import { cn } from "../lib/utils.js";
import { useAutoGrow } from "../lib/useAutoGrow.js";
import {
  createBuilderSaveController,
  installBuilderPopstateGuard,
  publishBuilderDraft,
  resolveBuilderExit,
} from "../lib/builderManualSave.js";
import { Logo } from "../components/Logo.jsx";
import { Button } from "../components/ui/Button.jsx";
import { BlackTip } from "../components/ui/BlackTip.jsx";
import { PageLoader, EmptyState } from "../components/ui/Feedback.jsx";
import { ConfirmModal, Modal } from "../components/ui/Modal.tsx";
import { FieldPalette } from "../components/builder/FieldPalette.jsx";
import { SortableField } from "../components/builder/SortableField.jsx";
import { SettingsPanel } from "../components/builder/SettingsPanel.jsx";
import { AIGenerateModal } from "../components/builder/AIGenerateModal.jsx";
import { ShareModal } from "../components/builder/ShareModal.jsx";
import { FormView } from "../components/public/FormView.jsx";
import { LanguageSwitcher } from "../components/ui/LanguageSwitcher.jsx";
import { useLanguage } from "../contexts/LanguageContext.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { canSeeStatsPage, isCreator, isGuest } from "../lib/roles.js";
import { analyticsPath, builderPath, formsPath, homePath, responsesPath, siteBuilderPath } from "../lib/routes.js";
import { resolveFormTitle } from "../lib/formTitle.js";
import { linkedSeoDescriptionPatch, linkedSeoTitlePatch } from "../lib/formSeoSync.js";
import { isCancelableNewBuilderForm } from "../lib/builderCancel.js";
import { createBuilderFormOnce } from "../lib/builderFormCreation.js";

export default function Builder() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { t, language } = useLanguage();
  const { user, isAuthenticated } = useAuth();

  /* Quien construye desde el SITIO (invitado o sin sesión) vive en la raíz:
     su URL es `/constructor/<id>` y de ahí vuelve a `/`. `/panel-gestion` es
     el panel de las cuentas reales, así que ningún enlace de un invitado
     puede apuntar allí. */
  const enElSitio = !isAuthenticated || isGuest(user);

  /* Los usuarios de entidad (form_creator) editan y navegan SIEMPRE bajo el
     slug de su entidad: una ruta global del panel la rebotaría el guard. El
     invitado no tiene entidad y se queda en el constructor del SITIO. */
  const entityCode = enElSitio ? undefined : user?.entity?.code;

  /* La visibilidad Público/Privado solo la gestiona el CREADOR de
     formularios: el invitado del sitio no tiene entidad y lo privado exige
     una (`form.service.js`). El resto de constructores (cuentas legacy) que
     ya tenían el campo fijado lo conservan intacto, pero sin control. */
  const canManageVisibility = !enElSitio && isCreator(user);

  /* Respuestas y analíticas están vetadas al creador y al invitado: ofrecer un
     botón que el guard devolvería a home es prometer lo que no hay. */
  const puedeStats = !enElSitio && canSeeStatsPage(user, "responses");

  const { state: form, set: setForm, reset, undo, redo } = useHistoryState(null);
  const [loading, setLoading] = useState(true);
  const [loaderDone, setLoaderDone] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLoaderDone(true), 1500);
    return () => clearTimeout(timer);
  }, []);
  const [tab, setTab] = useState("build"); // build | design
  const [expandedId, setExpandedId] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [saveState, setSaveState] = useState("saved"); // saved | saving | dirty
  const [preview, setPreview] = useState(false);
  const [cancelNewFormOpen, setCancelNewFormOpen] = useState(false);
  const [cancelingNewForm, setCancelingNewForm] = useState(false);
  const [leaveConfirmationOpen, setLeaveConfirmationOpen] = useState(false);
  const [leavingWithSave, setLeavingWithSave] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [activeDrag, setActiveDrag] = useState(null); // drives the DragOverlay
  const pendingNavigationRef = useRef(null);
  const formCreateRequestRef = useRef(null);
  const [saveController] = useState(() => createBuilderSaveController({
    update: (formId, payload) => formApi.update(formId, payload),
    onStateChange: setSaveState,
  }));

  const displayTitle = resolveFormTitle({ title: form?.title }, language, t("untitledForm"));
  const canCancelNewForm = isCancelableNewBuilderForm(
    form,
    location.state?.newlyCreatedFormId,
  );
  const formIdRef = useRef(null);

  /* Los dos textos de la tarjeta se miden a sí mismos para ocupar lo que
     necesitan. Sin tope (`maxRows`): el usuario no ha puesto ningún límite a
     su título, y un campo que se autoajusta pero acaba con scroll-bar sería
     el mismo recorte que estamos quitando, solo que más difícil de ver. */
  const refTitulo = useAutoGrow(displayTitle);
  const refDescripcion = useAutoGrow(form?.description ?? "");

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  // ----- Load or create -----
  useEffect(() => {
    let active = true;

    async function init() {
      setLoading(true);
      try {
        if (id === "new") {
          const fromAI = searchParams.get("ai") === "1";
          const created = await createBuilderFormOnce(
            formCreateRequestRef,
            () => formApi.create({
              title: t("untitledForm"),
              creationSource: fromAI ? "ai" : "blank",
              notify: false,
            }),
          );
          if (!active) return;
          formIdRef.current = created._id;
          reset(created);
          saveController.reset();
          // Replace URL so refresh/back works, preserving ?ai flag.
          const conIA = searchParams.get("ai") ? true : false;
          navigate(
            enElSitio
              ? siteBuilderPath(created._id, { ai: conIA })
              : builderPath(language, created._id, { ai: conIA }, entityCode),
            {
              replace: true,
              state: { ...location.state, newlyCreatedFormId: created._id },
            }
          );
        } else {
          const loaded = await formApi.get(id);
          if (!active) return;
          formIdRef.current = loaded._id;
          reset(loaded);
          saveController.reset();
        }
        // AI feature hidden - retained in code: the `?ai=1` URL flag used to open
        // the AIGenerateModal on load (`setAiOpen(true)`). The modal is still
        // mounted below, but nothing in the UI can open it anymore.
      } catch (err) {
        if (!active) return;
        toast.error(err.message);
        navigate(enElSitio ? "/" : homePath(language, entityCode));
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const markDirty = useCallback(() => saveController.markDirty(), [saveController]);

  const saveForm = useCallback(async () => {
    if (!form || !formIdRef.current) return false;
    try {
      return await saveController.save(formIdRef.current, form);
    } catch (err) {
      toast.error(err.message);
      return false;
    }
  }, [form, saveController]);

  const handleSave = async () => {
    if (await saveForm()) toast.success(t("changesSaved"));
  };

  const requestLeave = useCallback((destination, state) => {
    const options = state === undefined ? undefined : { state };
    if (saveController.hasChanges()) {
      pendingNavigationRef.current = { destination, options };
      setLeaveConfirmationOpen(true);
      return;
    }
    navigate(destination, options);
  }, [navigate, saveController]);

  const closeLeaveConfirmation = () => {
    if (leavingWithSave) return;
    pendingNavigationRef.current = null;
    setLeaveConfirmationOpen(false);
  };

  const handleLeaveChoice = async (choice) => {
    if (leavingWithSave) return;
    const pendingNavigation = pendingNavigationRef.current;
    if (!pendingNavigation) return;
    setLeavingWithSave(choice === "save");
    try {
      const left = await resolveBuilderExit({
        choice,
        save: saveForm,
        navigate: () => navigate(pendingNavigation.destination, pendingNavigation.options),
      });
      if (left) {
        pendingNavigationRef.current = null;
        setLeaveConfirmationOpen(false);
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLeavingWithSave(false);
    }
  };

  useEffect(() => {
    if (!saveController.hasChanges()) return undefined;
    const warnBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [saveController, saveState]);

  useLayoutEffect(() => {
    if (!saveController.hasChanges()) return undefined;
    const currentUrl = `${location.pathname}${location.search}${location.hash}`;
    return installBuilderPopstateGuard({
      windowTarget: window,
      currentUrl,
      onNavigateRequest: requestLeave,
    });
  }, [location.hash, location.pathname, location.search, requestLeave, saveController, saveState]);

  /* El chevron de expandir colapsa el abierto y expande el suyo; se estabiliza
     con `useCallback` (y recibe el `id`) para no crear una función nueva por
     campo en cada render —si no, el `memo` de SortableField no serviría de nada. */
  const toggleField = useCallback(
    (id) => setExpandedId((prev) => (prev === id ? null : id)),
    []
  );

  /* Identidad del array de ids que recibe <SortableContext>. dnd-kit memoriza
     su contexto por IDENTIDAD de este array, y `form.questions.map(...)` en
     línea creaba uno nuevo en cada render de la página: eso despertaba a los
     N campos en cada tecla del título y en cada transición del guardado.
     La clave es la LISTA de ids —no las preguntas—, así que editar una
     etiqueta u opciones (que no cambia el orden ni las claves) tampoco
     re-renderiza el lienzo entero. */
  const idsKey = form?.questions?.map((q) => q.id).join(",") ?? "";
  const sortableIds = useMemo(() => (idsKey ? idsKey.split(",") : []), [idsKey]);

  /* La visibilidad NO va por el guardado del borrador: tiene su propio endpoint (auditado
     como `form.visibility.changed`). Se aplica de forma optimista y se revierte
     si el backend la rechaza (p. ej. pasar a "privado" un formulario
     sin entidad). */
  const changeVisibility = useCallback(
    async (visibility) => {
      const previous = form?.visibility;
      if (!formIdRef.current || visibility === previous) return;
      setForm((prev) => ({ ...prev, visibility }));
      if (!saveController.hasChanges()) setSaveState("saving");
      try {
        const updated = await formApi.setVisibility(formIdRef.current, visibility);
        setForm((prev) => ({ ...prev, visibility: updated?.visibility ?? visibility }));
        setSaveState(saveController.hasChanges() ? "dirty" : "saved");
      } catch (err) {
        setForm((prev) => ({ ...prev, visibility: previous }));
        setSaveState(saveController.hasChanges() ? "dirty" : "saved");
        toast.error(err.message);
      }
    },
    [form?.visibility, saveController, setForm]
  );

  // ----- Field operations -----
  const addField = useCallback(
    (type, index) => {
      const field = createField(type);
      setForm((prev) => {
        const questions = [...prev.questions];
        questions.splice(index ?? questions.length, 0, field);
        return { ...prev, questions };
      });
      setSelectedId(field.id);
      setExpandedId(field.id);
      markDirty();
    },
    [setForm, markDirty]
  );

  /* En móvil la paleta vive en el modal: añadir cierra el diálogo para que se
     vea el campo recién creado en el lienzo. En escritorio el aside sigue
     añadiendo sin abrir nada. */
  const addFieldFromPalette = useCallback(
    (type) => {
      addField(type);
      setPaletteOpen(false);
      setTab("build"); // el campo recién creado se ve al cerrar el diálogo
    },
    [addField]
  );

  const updateField = useCallback(
    (updated) => {
      setForm((prev) => ({
        ...prev,
        questions: prev.questions.map((q) => (q.id === updated.id ? updated : q)),
      }));
      markDirty();
    },
    [setForm, markDirty]
  );

  const duplicateField = useCallback(
    (fieldId) => {
      setForm((prev) => {
        const idx = prev.questions.findIndex((q) => q.id === fieldId);
        if (idx === -1) return prev;
        const copy = { ...createField(prev.questions[idx].type), ...prev.questions[idx], id: createField("short_text").id };
        const questions = [...prev.questions];
        questions.splice(idx + 1, 0, copy);
        return { ...prev, questions };
      });
      markDirty();
    },
    [setForm, markDirty]
  );

  const deleteField = useCallback(
    (fieldId) => {
      setForm((prev) => ({ ...prev, questions: prev.questions.filter((q) => q.id !== fieldId) }));
      markDirty();
    },
    [setForm, markDirty]
  );

  // ----- Drag & drop -----
  const handleDragStart = ({ active }) => {
    if (active.data.current?.fromPalette) {
      setActiveDrag({ fromPalette: true, type: active.data.current.type });
    } else {
      const field = form.questions.find((q) => q.id === active.id);
      setActiveDrag(field ? { field } : null);
    }
  };

  const handleDragEnd = ({ active, over }) => {
    setActiveDrag(null);
    if (!over) return;
    const fromPalette = active.data.current?.fromPalette;

    if (fromPalette) {
      const type = active.data.current.type;
      let overIndex;
      if (over.id === "canvas-top") overIndex = 0;
      else if (over.id === "canvas-bottom" || over.id === "canvas") overIndex = form.questions.length;
      else overIndex = form.questions.findIndex((q) => q.id === over.id);
      addField(type, overIndex === -1 ? form.questions.length : overIndex);
      return;
    }

    // reorder existing field — supports top/bottom edge drops
    if (over.id === "canvas-top") {
      setForm((prev) => {
        const oldIndex = prev.questions.findIndex((q) => q.id === active.id);
        if (oldIndex === -1) return prev;
        return { ...prev, questions: arrayMove(prev.questions, oldIndex, 0) };
      });
      markDirty();
      return;
    }
    if (over.id === "canvas-bottom" || over.id === "canvas") {
      setForm((prev) => {
        const oldIndex = prev.questions.findIndex((q) => q.id === active.id);
        if (oldIndex === -1) return prev;
        return { ...prev, questions: arrayMove(prev.questions, oldIndex, prev.questions.length - 1) };
      });
      markDirty();
      return;
    }

    if (active.id !== over.id) {
      setForm((prev) => {
        const oldIndex = prev.questions.findIndex((q) => q.id === active.id);
        const newIndex = prev.questions.findIndex((q) => q.id === over.id);
        if (oldIndex === -1 || newIndex === -1) return prev;
        return { ...prev, questions: arrayMove(prev.questions, oldIndex, newIndex) };
      });
      markDirty();
    }
  };

  // ----- Keyboard shortcuts -----
  useEffect(() => {
    const onKey = (e) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
        markDirty();
      } else if (mod && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) {
        e.preventDefault();
        redo();
        markDirty();
      } else if (mod && e.key.toLowerCase() === "p") {
        e.preventDefault();
        setPreview(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [undo, redo, markDirty]);

  /* El selector de campos es solo móvil: si la ventana pasa a escritorio con
     el diálogo abierto (girar el equipo o redimensionar), se cierra y queda
     visible la columna lateral de siempre. */
  useEffect(() => {
    if (!paletteOpen) return;
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeIfDesktop = (e) => { if (e.matches) setPaletteOpen(false); };
    if (desktop.matches) {
      setPaletteOpen(false);
      return;
    }
    desktop.addEventListener("change", closeIfDesktop);
    return () => desktop.removeEventListener("change", closeIfDesktop);
  }, [paletteOpen]);

  const togglePublish = async () => {
    setPublishing(true);
    try {
      await publishBuilderDraft({
        hasChanges: saveController.hasChanges,
        save: saveForm,
        publish: async () => {
          const updated = await formApi.publish(formIdRef.current, form.status !== "published");
          setForm((prev) => ({ ...prev, status: updated.status, slug: updated.slug }));
          toast.success(updated.status === "published" ? `${t("formPublished")} 🚀` : t("formUnpublished"));
          if (updated.status === "published") setShareOpen(true);
        },
      });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPublishing(false);
    }
  };

  const confirmCancelNewForm = async () => {
    if (!canCancelNewForm || cancelingNewForm) return;
    setCancelingNewForm(true);
    try {
      await saveController.waitForPending();
      await formApi.remove(form._id);
      setCancelNewFormOpen(false);
      toast.success(t("newFormDeleted"));
      navigate(enElSitio ? "/" : formsPath(language, entityCode), { replace: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCancelingNewForm(false);
    }
  };

  if (loading || !form || !loaderDone) return <PageLoader label={t("loadingBuilder")} />;

  const published = form.status === "published";

  return (
    <div className="animate-page-enter flex h-screen flex-col bg-slate-50 dark:bg-[#070a12]">
      {/* Top bar — premium glass */}
      <header className="flex h-[79px] min-w-0 shrink-0 items-center gap-2 border-b border-slate-200/70 bg-white/80 px-3 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/80 lg:gap-3 lg:px-4 shadow-[0_1px_10px_rgba(16,24,40,0.04)] dark:shadow-[0_1px_12px_rgba(0,0,0,0.25)]">
        <Button variant="ghost" size="icon" onClick={() => requestLeave(enElSitio ? "/" : homePath(language, entityCode))} aria-label={t("back")}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <Logo showText={false} size={30} />

        {/*
          Este título es el de la barra, de una línea y altura fija (h-16): aquí
          un textarea que creciera descuadraría la barra. Se queda como input,
          pero `truncate` fuera —en un <input> no dibuja elipsis, solo se
          desplazaba— y con `title` el texto completo sale al pasar el ratón.
          La edición sin recorte de verdad está en la tarjeta de abajo.
        */}
        <input
          value={displayTitle}
          onChange={(e) => {
            setForm((prev) => ({ ...prev, ...linkedSeoTitlePatch(prev, e.target.value) }));
            markDirty();
          }}
          title={displayTitle}
          aria-label={t("formTitle")}
          className="min-w-0 max-w-xs flex-1 rounded-lg bg-transparent px-2 py-1 text-sm font-semibold text-fg outline-none hover:bg-surface-2 focus:bg-surface-2"
        />

        <SaveIndicator state={saveState} t={t} />

        {/* El aire del scrollport no es decorativo: a la derecha, el glifo crece
            7% y el botón sube 1px al hover (sin hueco, Publicar tocaba el borde
            y aparecía la barra); arriba y abajo, `overflow-x-auto` también
            recorta el eje Y y comía el filete del LanguageSwitcher. */}
        <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-2 overflow-x-auto scrollbar-thin py-2 pr-5 sm:gap-3">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleSave}
            loading={saveState === "saving"}
            disabled={!saveController.hasChanges()}
            aria-label={t("saveChanges")}
            className="shrink-0"
          >
            <Check className="h-4 w-4" />
            <span className="hidden sm:inline">{t("saveChanges")}</span>
          </Button>
          <LanguageSwitcher className="mr-5 hidden sm:flex" />
          <BlackTip label={`${t("undo")} (Ctrl+Z)`}>
            <Button variant="ghost" size="icon" onClick={() => { undo(); markDirty(); }} aria-label={t("undo")}>
              <Undo2 className="h-4.5 w-4.5" />
            </Button>
          </BlackTip>
          <BlackTip label={`${t("redo")} (Ctrl+Shift+Z)`}>
            <Button variant="ghost" size="icon" onClick={() => { redo(); markDirty(); }} aria-label={t("redo")}>
              <Redo2 className="h-4.5 w-4.5" />
            </Button>
          </BlackTip>
          <div className="mx-1 hidden h-6 w-px bg-[var(--border)] sm:block" />
          {/* Respuestas y analíticas son páginas del PANEL: para el invitado
              no hay botón que apunte a `/panel-gestion`; el creador tampoco
              las ve (stats vetadas por rol). */}
          {puedeStats && (
            <>
              <BlackTip label={t("responses")}>
                <Button variant="ghost" size="icon" onClick={() => requestLeave(responsesPath(language, form._id, entityCode))} aria-label={t("responses")}>
                  <ClipboardCheck className="h-4.5 w-4.5" />
                </Button>
              </BlackTip>
              <BlackTip label={t("insights")}>
                <Button variant="ghost" size="icon" onClick={() => requestLeave(analyticsPath(language, form._id, entityCode))} aria-label={t("insights")}>
                  <BarChart3 className="h-4.5 w-4.5" />
                </Button>
              </BlackTip>
            </>
          )}
          <div className="flex shrink-0 items-center gap-2">
            {canCancelNewForm && (
              <Button
                variant="danger"
                size="sm"
                onClick={() => setCancelNewFormOpen(true)}
                aria-label={t("cancelNewForm")}
                title={t("cancelNewForm")}
                className="shrink-0 shadow-[0_8px_22px_-11px_rgba(225,29,72,0.8)] hover:shadow-[0_10px_26px_-9px_rgba(225,29,72,0.9)]"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>{t("cancelNewForm")}</span>
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={() => setPreview(true)} className="shrink-0">
              <Eye className="h-4 w-4" /> <span className="hidden sm:inline">{t("preview")}</span>
            </Button>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setShareOpen(true)} disabled={!published}>
            <Share2 className="h-4 w-4" /> <span className="hidden sm:inline">{t("share")}</span>
          </Button>
          <Button size="sm" variant={published ? "outline" : "primary"} loading={publishing} onClick={togglePublish}>
            <Globe className="h-4 w-4" /> <span className="hidden sm:inline">{published ? t("unpublish") : t("publish")}</span>
          </Button>
        </div>
      </header>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setActiveDrag(null)}
      >
        <div className="flex min-h-0 flex-1 bg-slate-50 dark:bg-[#070a12]">
          {/* Left: palette — premium glass, easy grip */}
          <aside className="hidden w-[320px] shrink-0 flex-col overflow-hidden border-r border-slate-200/70 bg-white shadow-[4px_0_24px_rgba(16,24,40,0.04)] dark:border-slate-800 dark:bg-slate-900 dark:shadow-[4px_0_24px_rgba(0,0,0,0.35)] lg:flex">
            <div className="border-b border-slate-200/70 bg-gradient-to-b from-white to-slate-50/50 px-4 py-3 dark:border-slate-800 dark:from-slate-900 dark:to-slate-900">
              <p className="text-sm font-bold tracking-tight text-slate-900 dark:text-white" style={{ fontFamily: "var(--font-display)" }}>{t("addFields")}</p>
              <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">Arrastra o haz clic para añadir</p>
            </div>
            <div className="flex-1 overflow-y-auto scrollbar-thin p-3">
              <FieldPalette onAdd={(type) => addField(type)} />
            </div>
            <div className="border-t border-slate-200/70 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/30">
              {/* AI feature hidden - retained in code: the AI Generate button used to live here
                  (Sparkles → setAiOpen(true)). The AIGenerateModal is still mounted below, but
                  nothing in the UI can open it anymore. */}
              <p className="mt-2 text-center text-[11px] font-medium text-slate-400 dark:text-slate-500">Tip: arrastra al área punteada → se marca el hueco</p>
            </div>
          </aside>

          {/* Center: canvas — modern drop canvas with perfect light/dark contrast */}
          <main className="min-w-0 flex-1 overflow-y-auto scrollbar-thin bg-slate-50 dark:bg-[#070a12]">
            <div className="mx-auto max-w-[760px] px-4 py-8">
              {/* Mobile: la columna de campos solo existe en escritorio, así que
                  aquí se abre la misma paleta dentro de un modal. */}
              <div className="mb-4 lg:hidden">
                <div className="flex gap-1 rounded-xl border border-slate-200/70 bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <TabButton active={tab === "build"} onClick={() => setTab("build")} icon={Layers}>{t("build")}</TabButton>
                  <TabButton active={tab === "design"} onClick={() => setTab("design")} icon={Settings2}>{t("design")}</TabButton>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setPaletteOpen(true)}
                  className="mt-2 w-full"
                  aria-label={t("addFields")}
                >
                  <Plus className="h-4 w-4" /> <span>{t("addField")}</span>
                </Button>
              </div>

              {(tab === "build" || window.innerWidth >= 1024) && (
                <div className={cn(tab === "design" && "hidden lg:block")}>
                  <div className="mb-5 overflow-hidden border border-slate-200/70 bg-white shadow-[0_2px_10px_rgba(16,24,40,0.04),0_18px_40px_-20px_rgba(16,24,40,0.12)] dark:border-slate-800 dark:bg-slate-900 dark:shadow-[0_8px_32px_rgba(0,0,0,0.35)]" style={{ borderRadius: `${form.settings?.borderRadius ?? 20}px` }}>
                    <div className="h-1 w-full bg-gradient-to-r from-brand-400 via-brand-500 to-brand-600 dark:from-brand-400 dark:to-brand-600" />
                    <div className="p-5">
                      {/*
                        Título y descripción como textarea que crece: antes eran
                        <input>, que es UNA línea con scroll horizontal, así que
                        un texto largo seguía oculto aunque no llevara
                        `truncate`. Enter no mete salto de línea en el título
                        (no es un campo multilínea), pero sí en la descripción.
                      */}
                      <textarea
                        ref={refTitulo}
                        value={displayTitle}
                        rows={1}
                        onChange={(e) => { setForm((p) => ({ ...p, ...linkedSeoTitlePatch(p, e.target.value) })); markDirty(); }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            e.currentTarget.blur();
                          }
                        }}
                        placeholder={t("formTitle")}
                        className="block w-full resize-none overflow-hidden bg-transparent text-2xl font-bold tracking-tight text-slate-900 outline-none placeholder:text-slate-400 dark:text-white dark:placeholder:text-slate-500"
                        style={{ fontFamily: "var(--font-display)" }}
                      />
                      <textarea
                        ref={refDescripcion}
                        value={form.description}
                        rows={1}
                        onChange={(e) => { setForm((p) => ({ ...p, ...linkedSeoDescriptionPatch(p, e.target.value) })); markDirty(); }}
                        placeholder={t("descriptionOptional")}
                        className="mt-1.5 block w-full resize-none overflow-hidden bg-transparent text-sm font-medium text-slate-500 outline-none placeholder:text-slate-400 dark:text-slate-400 dark:placeholder:text-slate-500"
                      />
                    </div>
                  </div>

                  <CanvasDropArea hasFields={form.questions.length > 0} activeDrag={activeDrag}>
                    <SortableContext items={sortableIds} strategy={verticalListSortingStrategy}>
                      <div className="space-y-3">
                        {form.questions.map((q, i) => (
                          <SortableField
                            key={q.id}
                            field={q}
                            allQuestions={form.questions}
                            fieldIndex={i}
                            expanded={expandedId === q.id}
                            selected={selectedId === q.id}
                            accent={form.settings.primaryColor}
                            borderRadius={form.settings?.borderRadius ?? 20}
                            onToggle={toggleField}
                            onSelect={setSelectedId}
                            onChange={updateField}
                            onDuplicate={duplicateField}
                            onDelete={deleteField}
                            formId={form._id}
                          />
                        ))}
                      </div>
                    </SortableContext>

                    {form.questions.length === 0 && (
                      <EmptyState
                        icon={FileQuestion}
                        title={t("emptyForm")}
                        description={t("emptyFormDescription")}
                        action={
                          <div className="flex gap-2">
                            <Button onClick={() => setPaletteOpen(true)} className="lg:hidden">{t("addField")}</Button>
                            <Button onClick={() => addField("short_text")} className="hidden lg:inline-flex">{t("addField")}</Button>
                            {/* AI feature hidden - retained in code: the "Use AI" button used to
                                sit here (Sparkles → setAiOpen(true)). The AIGenerateModal is still
                                mounted below, but nothing in the UI can open it anymore. */}
                          </div>
                        }
                      />
                    )}
                  </CanvasDropArea>
                </div>
              )}

              {tab === "design" && (
                <div className="lg:hidden">
                  <SettingsPanel form={form} onChange={(patch) => { setForm((p) => ({ ...p, ...patch })); markDirty(); }} canManageVisibility={canManageVisibility} onVisibilityChange={changeVisibility} />
                </div>
              )}
            </div>
          </main>

          {/* Right: settings — premium panel */}
          <aside className="hidden w-[360px] shrink-0 flex-col overflow-hidden border-l border-slate-200/70 bg-white shadow-[-4px_0_24px_rgba(16,24,40,0.04)] dark:border-slate-800 dark:bg-slate-900 dark:shadow-[-4px_0_24px_rgba(0,0,0,0.35)] xl:flex">
            <div className="border-b border-slate-200/70 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/30">
              <p className="text-sm font-bold tracking-tight text-slate-900 dark:text-white" style={{ fontFamily: "var(--font-display)" }}>Diseño</p>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Personaliza tu formulario</p>
            </div>
            <div className="flex-1 overflow-y-auto scrollbar-thin p-4">
              <SettingsPanel form={form} onChange={(patch) => { setForm((p) => ({ ...p, ...patch })); markDirty(); }} canManageVisibility={canManageVisibility} onVisibilityChange={changeVisibility} />
            </div>
          </aside>
        </div>

        {/* Mobile-only field picker: la MISMA paleta del aside, dentro del modal
            de cristal del sistema. Se monta bajo DndContext para conservar su
            contexto; en escritorio no hay botón que lo abra. */}
        <Modal
          open={paletteOpen}
          onClose={() => setPaletteOpen(false)}
          size="lg"
          title={t("addFields")}
          description={t("addFieldsHint")}
          orb={
            <span className="cr-orb cr-orb-lg text-white" aria-hidden="true">
              <Plus className="h-7 w-7 drop-shadow-sm" strokeWidth={2.2} />
            </span>
          }
        >
          <div className="-mx-4 sm:-mx-6 -mb-4 max-h-[65vh] overflow-y-auto scrollbar-thin rounded-b-2xl px-4 pb-4 sm:px-6">
            <FieldPalette draggable={false} onAdd={addFieldFromPalette} />
          </div>
        </Modal>

        {/* Floating preview that follows the cursor while dragging */}
        <DragOverlay dropAnimation={{ duration: 180 }}>
          {activeDrag && <DragPreview drag={activeDrag} />}
        </DragOverlay>
      </DndContext>

      {/* Preview */}
      <Modal open={preview} onClose={() => setPreview(false)} size="2xl" title={t("preview")} orb={
        /* Sin `--cr-orb`: mismo motivo que en Compartir y en el generador de
           IA — el orbe se tiñe con `--glass-chroma` y el diálogo sigue al
           acento de la cuenta. */
        <span className="cr-orb cr-orb-lg text-white" aria-hidden="true">
          <Eye className="h-7 w-7 drop-shadow-sm" strokeWidth={2.2} />
        </span>
      }>
        <div className="-mx-4 sm:-mx-5 -mb-5 max-h-[75vh] overflow-y-auto scrollbar-thin rounded-b-2xl">
          <FormView form={form} preview />
        </div>
      </Modal>

      <Modal
        open={leaveConfirmationOpen}
        onClose={closeLeaveConfirmation}
        closeOnOverlay={false}
        closeOnEsc={!leavingWithSave}
        size="sm"
        title={t("builderLeaveTitle")}
        description={t("builderLeaveDescription")}
        footer={
          <>
            <Button variant="ghost" onClick={closeLeaveConfirmation} disabled={leavingWithSave}>
              {t("builderKeepEditing")}
            </Button>
            <Button
              variant="secondary"
              onClick={() => handleLeaveChoice("discard")}
              disabled={leavingWithSave}
            >
              {t("discardChanges")}
            </Button>
            <Button
              onClick={() => handleLeaveChoice("save")}
              loading={leavingWithSave}
            >
              {t("saveChanges")}
            </Button>
          </>
        }
      />

      <ConfirmModal
        open={cancelNewFormOpen}
        loading={cancelingNewForm}
        onClose={() => setCancelNewFormOpen(false)}
        onConfirm={confirmCancelNewForm}
        title={t("cancelNewFormTitle")}
        description={t("cancelNewFormDescription")}
        confirmText={t("deleteNewForm")}
        danger
        icon={Trash2}
      />

      <AIGenerateModal
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        onGenerated={(generated) => {
          setForm((prev) => ({
            ...prev,
            title: generated.title || prev.title,
            description: generated.description || prev.description,
            theme: generated.theme || prev.theme,
            questions: (generated.questions || []).map((q) =>
              q.id ? q : { ...q, id: createField(q.type || "short_text").id },
            ),
          }));
          markDirty();
        }}
      />

      <ShareModal open={shareOpen} onClose={() => setShareOpen(false)} form={form} />
    </div>
  );
}

/** Floating card — premium glass that follows cursor, crystal clear */
function DragPreview({ drag }) {
  const type = drag.fromPalette ? drag.type : drag.field?.type;
  const def = FIELD_DEFS[type];
  if (!def) return null;
  const label = drag.fromPalette ? def.label : drag.field.label;

  return (
    <div className="flex w-[min(280px,90vw)] max-w-[280px] cursor-grabbing items-center gap-3 rounded-[16px] border border-brand-300 bg-white px-4 py-3 shadow-[var(--shadow-brand-drag)] ring-2 ring-brand-500/20 dark:border-brand-700 dark:bg-slate-900 dark:shadow-[0_16px_40px_rgba(0,0,0,0.5)]">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-brand-200 bg-brand-50 text-brand-600 shadow-sm dark:border-brand-800/50 dark:bg-brand-950/40 dark:text-brand-300">
        <def.icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
      </span>
      <span className="flex-1 truncate text-sm font-bold tracking-tight text-slate-900 dark:text-white">{label}</span>
      {drag.fromPalette ? (
        <span className="rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand-700 dark:border-brand-800 dark:bg-brand-900/40 dark:text-brand-300">Nuevo</span>
      ) : (
        <span className="rounded-full bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">Mover</span>
      )}
    </div>
  );
}

/** Zona de soltar de los bordes (inicio / final). Cerrada mide 0 y no recibe
    punteros; al arrastrar se abre con una transición de altura (grid 0fr→1fr)
    y, bajo el cursor, se ilumina como una «ranura» de luz. */
export function DropSlot({ innerRef, side, isOver, isDragging }) {
  const { t } = useLanguage();
  const top = side === "top";
  return (
    <div
      ref={innerRef}
      className={cn("cv-slot", top ? "cv-slot--top" : "cv-slot--bottom")}
      data-open={isDragging ? "true" : "false"}
      data-over={isOver ? "true" : "false"}
    >
      <div className="cv-slot-clip">
        <div className="cv-slot-in">
          <span className="cv-slot-orb" aria-hidden="true">
            {isOver ? (top ? "↑" : "↓") : "+"}
          </span>
          <span className="cv-slot-txt">
            <b>
              {isOver
                ? top ? t("builderDropSlotOverTop") : t("builderDropSlotOverBottom")
                : top ? t("builderDropSlotTop") : t("builderDropSlotBottom")}
            </b>
            {isOver && <small>{top ? t("builderDropSlotFirst") : t("builderDropSlotLast")}</small>}
          </span>
        </div>
      </div>
    </div>
  );
}

/** Lienzo «Blueprint Glow»: panel de cristal con retícula de puntos que se
    enciende al arrastrar, marco orbital, esquinas de encuadre y ranuras de luz
    arriba y abajo. Estilos `cv-*` en index.css. */
function CanvasDropArea({ hasFields, activeDrag, children }) {
  const { setNodeRef, isOver } = useDroppable({ id: "canvas" });
  const { setNodeRef: setTopRef, isOver: isOverTop } = useDroppable({ id: "canvas-top" });
  const { setNodeRef: setBottomRef, isOver: isOverBottom } = useDroppable({ id: "canvas-bottom" });
  const isDragging = !!activeDrag;
  const overCanvas = isOver && !isOverTop && !isOverBottom;

  return (
    <div
      ref={setNodeRef}
      className="cv"
      data-has={hasFields ? "true" : "false"}
      data-drag={isDragging ? "true" : "false"}
      data-over={overCanvas ? "true" : "false"}
    >
      {/* Fondo: retícula, foco de luz y anillos (solo decoración). */}
      <div className="cv-bg" aria-hidden="true">
        <i className="cv-grid" />
        <i className="cv-spot" />
        <i className="cv-pulse cv-pulse--a" />
        <i className="cv-pulse cv-pulse--b" />
      </div>
      <span className="cv-corner cv-corner--tl" aria-hidden="true" />
      <span className="cv-corner cv-corner--tr" aria-hidden="true" />
      <span className="cv-corner cv-corner--bl" aria-hidden="true" />
      <span className="cv-corner cv-corner--br" aria-hidden="true" />

      <div className="cv-inner">
        {hasFields && <DropSlot innerRef={setTopRef} side="top" isOver={isOverTop} isDragging={isDragging} />}
        {children}
        {hasFields && <DropSlot innerRef={setBottomRef} side="bottom" isOver={isOverBottom} isDragging={isDragging} />}
      </div>
    </div>
  );
}

function TabButton({ active, onClick, icon: Icon, children }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition",
        active ? "bg-surface text-fg shadow-soft" : "text-muted"
      )}
    >
      <Icon className="h-4 w-4" /> {children}
    </button>
  );
}

function SaveIndicator({ state, t }) {
  const map = {
    saved: { icon: Check, text: t("saved"), cls: "text-emerald-600" },
    saving: { icon: Loader2, text: t("saving"), cls: "text-muted", spin: true },
    dirty: { icon: Loader2, text: t("unsaved"), cls: "text-amber-600" },
  };
  const { icon: Icon, text, cls, spin } = map[state];
  return (
    <span className={cn("hidden items-center gap-1.5 text-xs font-medium sm:flex", cls)}>
      <Icon className={cn("h-3.5 w-3.5", spin && "animate-spin")} /> {text}
    </span>
  );
}
