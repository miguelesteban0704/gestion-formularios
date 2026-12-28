import { NavLink, useNavigate } from "react-router-dom";
import { ArrowLeft, Pencil, ClipboardCheck, BarChart3, ExternalLink, Eye } from "lucide-react";
import { cn } from "../../lib/utils.js";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { analyticsPath, builderPath, publicFormPath, responsesPath } from "../../lib/routes.js";
import { homePathForRole, isSuper, isEntityAdmin } from "../../lib/roles.js";
import { useAuth } from "../../hooks/useAuth.js";
import "./formpageheader.css";

/**
 * "Form Dossier": cabecera compartida por las vistas Respuestas y Estadísticas
 * de un formulario. Banda a todo el ancho con aurora suave, ficha del
 * formulario (hoja con estado), título, métricas en chips, acciones y
 * pestañas en píldora. Solo CSS: sin librerías de animación.
 */
export function FormPageHeader({ form, right, activeView, onViewChange }) {
  const navigate = useNavigate();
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
  // Super admin: solo ve Estadísticas (sin Respuestas/Editar). La pestaña
  // única no debe comportarse como botón al pasar el mouse.
  const onlyStatsTab = !canEdit && !canSeeResponses;

  const tabClass = ({ isActive }) => cn("fh-tab", isActive && "is-active");
  const localTabClass = (active) => cn("fh-tab", active && "is-active");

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

        <nav className="fh-tabs" aria-label={form?.title}>
          {canEdit && (
            <NavLink to={builderPath(language, form?._id, {}, user?.entity?.code)} className={tabClass}>
              <Pencil className="h-4 w-4" /> {t("edit")}
            </NavLink>
          )}
          {canSeeResponses && (
            localResponses ? (
              <button type="button" onClick={() => onViewChange("responses")} className={localTabClass(activeView === "responses")}>
                <ClipboardCheck className="h-4 w-4" /> {t("responses")}
              </button>
            ) : (
              <NavLink to={responsesPath(language, form?._id, user?.entity?.code)} className={tabClass}>
                <ClipboardCheck className="h-4 w-4" /> {t("responses")}
              </NavLink>
            )
          )}
          {onlyStatsTab ? (
            <span className={cn("fh-tab is-active is-static")} aria-current="page">
              <BarChart3 className="h-4 w-4" /> {t("insights")}
            </span>
          ) : localResponses ? (
            <button type="button" onClick={() => onViewChange("stats")} className={localTabClass(activeView === "stats")}>
              <BarChart3 className="h-4 w-4" /> {t("insights")}
            </button>
          ) : (
            <NavLink to={analyticsPath(language, form?._id, user?.entity?.code)} className={tabClass}>
              <BarChart3 className="h-4 w-4" /> {t("insights")}
            </NavLink>
          )}
        </nav>
      </div>
    </div>
  );
}
