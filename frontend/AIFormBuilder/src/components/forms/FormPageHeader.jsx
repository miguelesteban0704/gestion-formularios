import { useLayoutEffect, useRef } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Pencil, ClipboardCheck, BarChart3, ExternalLink, Eye } from "lucide-react";
import { cn } from "../../lib/utils.js";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { analyticsPath, builderPath, publicFormPath, responsesPath } from "../../lib/routes.js";
import { homePathForRole, isSuper, isEntityAdmin } from "../../lib/roles.js";
import { useAuth } from "../../hooks/useAuth.js";
import "./formpageheader.css";

/* Fuera del render de FormPageHeader: si `Label` se define dentro del
   componente es un tipo de componente nuevo en cada render y React remonta
   icono + texto + contador de cada pestaña en cada cambio. */
function TabLabel({ icon: Icon, children, count }) {
  return (
    <span className="fh-tab-in">
      <Icon className="h-4 w-4" />
      {children}
      {count != null && <em className="fh-count">{count}</em>}
    </span>
  );
}

/**
 * "Form Dossier": cabecera compartida por las vistas Respuestas y Estadísticas
 * de un formulario. Banda a todo el ancho con aurora suave, ficha del
 * formulario (hoja con estado), título, métricas en chips, acciones y
 * pestañas en píldora. Solo CSS: sin librerías de animación.
 *
 * La píldora activa es UN único nodo persistente hijo de `.fh-tabs`: nunca se
 * desmonta ni nace con opacidad 0. Se posiciona con `transform`/`width` medidos
 * del tab `.is-active` y se desliza por CSS en 240 ms. El color del texto activo
 * cambia en el mismo frame del clic (sin `startViewTransition` ni `flushSync`,
 * que congelaban la pintura ~350 ms y desincronizaban fondo y texto).
 */
export function FormPageHeader({ form, right, activeView, onViewChange }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const published = form?.status === "published";
  /* El super_admin llega aquí de solo lectura: no edita (nunca escribe) ni
     ve las respuestas en bruto (vetadas en `canSeeStatsPage`), así que las
     pestañas Editar/Respuestas solo le prometerían un rebote. La flecha de
     volver, en cambio, sí tiene adónde llevarle: su panel de públicos. */
  const soloLectura = isSuper(user);
  const canEdit = !soloLectura && !isEntityAdmin(user);
  const canSeeResponses = !soloLectura || isEntityAdmin(user);
  // En modo local (Analytics conmutando entre stats/respuestas) la pestaña
  // Respuestas no navega a otra ruta: cambia la vista en la misma página.
  const localResponses = typeof onViewChange === "function";

  const tabsRef = useRef(null);
  const pillRef = useRef(null);
  const pillPlacedRef = useRef(false);

  useLayoutEffect(() => {
    const nav = tabsRef.current;
    const pill = pillRef.current;
    if (!nav || !pill) return undefined;

    /* Una sola lectura por caja ANTES de escribir estilos: cero lecturas tras
       escrituras (sin layout síncrono forzado dentro del ciclo de frames). */
    const readTarget = () => {
      const activeTab = nav.querySelector(".fh-tab.is-active");
      if (!activeTab) return null;
      return {
        x: activeTab.offsetLeft,
        y: activeTab.offsetTop,
        w: activeTab.offsetWidth,
        h: activeTab.offsetHeight,
      };
    };

    const writeTarget = (target) => {
      const width = `${target.w}px`;
      const height = `${target.h}px`;
      const transform = `translate3d(${target.x}px, ${target.y}px, 0)`;
      if (pill.style.width !== width) pill.style.width = width;
      if (pill.style.height !== height) pill.style.height = height;
      if (pill.style.transform !== transform) pill.style.transform = transform;
      if (pill.dataset.ready !== "true") pill.dataset.ready = "true";
    };

    const place = (instant) => {
      const target = readTarget();
      if (!target) {
        if (pill.dataset.ready !== "false") pill.dataset.ready = "false";
        return;
      }
      if (instant) {
        // Solo la primera colocación: la píldora aparece ya en su sitio (sin
        // recorrer desde (0,0)), opaca desde el primer frame pintado.
        const prev = pill.style.transition;
        pill.style.transition = "none";
        writeTarget(target);
        void pill.offsetWidth;
        pill.style.transition = prev;
        pillPlacedRef.current = true;
        return;
      }
      // En los cambios de pestaña NUNCA se toca `transition`: se escribe el
      // nuevo destino y la transición CSS de transform/width desliza sola.
      writeTarget(target);
    };

    place(!pillPlacedRef.current);

    // ResizeObserver solo reacciona a cambios REALES de tamaño de la barra
    // (ventana, fuentes, contador). Ignora la entrega inicial (mismo tamaño)
    // para no cancelar a mitad una transición que acaba de empezar.
    let lastW = Math.round(nav.offsetWidth);
    let lastH = Math.round(nav.offsetHeight);
    let ro = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver((entries) => {
        const box = entries[0]?.contentRect;
        if (!box) return;
        const w = Math.round(box.width);
        const h = Math.round(box.height);
        if (w === lastW && h === lastH) return;
        lastW = w;
        lastH = h;
        place(false);
      });
      ro.observe(nav);
    }
    return () => {
      ro?.disconnect();
    };
  }, [activeView, location.pathname, language, form?.responseCount, canEdit, canSeeResponses, localResponses]);

  const tabClass = ({ isActive }) => cn("fh-tab", isActive && "is-active");
  const localTabClass = (active) => cn("fh-tab", active && "is-active");

  const switchView = (view) => {
    if (view === activeView) return;
    onViewChange(view);
  };

  const statusLabel = published ? t("published") : t("drafts");

  return (
    <div className="fh" data-status={published ? "published" : "draft"}>
      <span className="fh-aurora" aria-hidden="true"><i /><i /></span>

      <div className="fh-inner">
        <div className="fh-top">
          <div className="fh-id">
            <button
              type="button"
              className="fh-back"
              onClick={() => navigate(homePathForRole(user, language))}
              aria-label={t("back") === "back" ? "Volver" : t("back")}
            >
              <ArrowLeft className="h-5 w-5" />
            </button>

            <span className="fh-sheet" aria-hidden="true">
              <i /><i /><i />
              <span className="fh-sheet-dot" />
            </span>

            <div className="fh-text">
              <div className="fh-line">
                <h1 className="fh-title" title={form?.title}>{form?.title}</h1>
                <span className={cn("fh-status", published ? "is-pub" : "is-draft")}>
                  <i aria-hidden="true" />{statusLabel}
                </span>
              </div>
              <div className="fh-meta">
                <span className="fh-chip">
                  <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <b>{form?.responseCount || 0}</b> {t("responses").toLowerCase()}
                </span>
                <span className="fh-chip">
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <b>{form?.views || 0}</b> {t("totalViews").toLowerCase()}
                </span>
              </div>
            </div>
          </div>

          <div className="fh-actions">
            {published && (
              <button type="button" className="fh-view" onClick={() => window.open(publicFormPath(form.slug), "_blank")}>
                <ExternalLink className="h-4 w-4" /> <span className="hidden sm:inline">{t("view")}</span>
              </button>
            )}
            {right}
          </div>
        </div>

        <nav ref={tabsRef} className="fh-tabs" aria-label={form?.title}>
          <span ref={pillRef} className="fh-pill" aria-hidden="true" />
          {canEdit && (
            <NavLink to={builderPath(language, form?._id, {}, user?.entity?.code)} className={tabClass}>
              <TabLabel icon={Pencil}>{t("edit")}</TabLabel>
            </NavLink>
          )}
          {canSeeResponses && (
            localResponses ? (
              <button type="button" onClick={() => switchView("responses")} className={localTabClass(activeView === "responses")} aria-current={activeView === "responses" ? "true" : undefined}>
                <TabLabel icon={ClipboardCheck} count={form?.responseCount || 0}>{t("responses")}</TabLabel>
              </button>
            ) : (
              <NavLink to={responsesPath(language, form?._id, user?.entity?.code)} className={tabClass}>
                <TabLabel icon={ClipboardCheck} count={form?.responseCount || 0}>{t("responses")}</TabLabel>
              </NavLink>
            )
          )}
          {localResponses ? (
            <button type="button" onClick={() => switchView("stats")} className={localTabClass(activeView === "stats")} aria-current={activeView === "stats" ? "true" : undefined}>
              <TabLabel icon={BarChart3}>{t("insights")}</TabLabel>
            </button>
          ) : (
            <NavLink to={analyticsPath(language, form?._id, user?.entity?.code)} className={tabClass}>
              <TabLabel icon={BarChart3}>{t("insights")}</TabLabel>
            </NavLink>
          )}
        </nav>
      </div>
    </div>
  );
}
