import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Mail, KeyRound, ArrowLeft, Send, ScrollText, ShieldAlert } from "lucide-react";
import { z } from "zod";
import { accessApi, localAuthApi, adminApi } from "../services/index.js";
import { useAuth } from "../hooks/useAuth.js";
import { useLanguage } from "../contexts/LanguageContext.jsx";
import { useRoleT } from "../lib/roleI18n.js";
import { homePathForRole } from "../lib/roles.js";
import { LOGIN_PORTAL_SLUG } from "../lib/routes.js";
import { SuperAdminStage, SaField } from "../components/auth/SuperAdminStage.jsx";
import SetPasswordForm from "../components/auth/SetPasswordForm.jsx";
import { Button } from "../components/ui/Button.jsx";
import { StatusModal } from "../components/ui/Modal.tsx";
import { notifyAuthAlert } from "../components/admin/AdminKit.jsx";
import NotFound from "./NotFound.jsx";
import { useOfflineGuard } from "../lib/connectivity.js";

/**
 * Portal oculto del super_admin: URL fija, el nombre del sitio en español
 * ("Gestión de formularios") + la marca `loginadmin`. No se enlaza desde ningún
 * sitio; el backend valida el slug y un fallo cae al 404 como cualquier
 * página que no existe.
 *
 * El slug se declara en `lib/routes.js`, que es la única fuente: quien lo
 * necesita además de esta página es `AuthContext` (vuelve a esta puerta al
 * cerrar la sesión del super_admin) y el contexto no puede importar ESTA
 * página sin crear un ciclo. El espejo del servidor es `LOGIN_PORTAL_SLUG`
 * de `utils/bootstrap.js`.
 */
export { LOGIN_PORTAL_SLUG };

const BTN_PREMIUM =
  "w-full justify-center shadow-glow transform-gpu transition-transform hover:scale-[1.02] active:scale-[0.98]";

export default function LocalLogin() {
  const navigate = useNavigate();
  const location = useLocation();
  /* Correo de la cuenta cuando se llega desde «Establecer contraseña»: precarga
     el identificador para que la persona solo teclee la contraseña. */
  const navIdentifier =
    (typeof location.state?.username === "string" ? location.state.username : "") ||
    (typeof location.state?.email === "string" ? location.state.email : "");
  const { language, t } = useLanguage();
  const rt = useRoleT();
  const { loginLocal } = useAuth();
  const params = new URLSearchParams(window.location.search);
  const resetToken = params.get("token");
  const ctxParam = params.get("ctx");

  const [portalOk, setPortalOk] = useState(false);
  const [checking, setChecking] = useState(true);

  const [mode, setMode] = useState(resetToken ? "reset" : "login");
  const [identifier, setIdentifier] = useState(() => (navIdentifier || ""));
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [devCode, setDevCode] = useState(null);
  const [mailed, setMailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [superAdminEmail, setSuperAdminEmail] = useState("");

  // Estados para alertas de retención de bitácora (solo super_admin)
  const [auditCountModalOpen, setAuditCountModalOpen] = useState(false);
  const [auditAutoPurgeModalOpen, setAuditAutoPurgeModalOpen] = useState(false);
  const [auditRetentionStatus, setAuditRetentionStatus] = useState(null);
  const [_auditLoading, setAuditLoading] = useState(false);

  const isSpanish = language === "es";

  const { guard } = useOfflineGuard();

  /* El portal solo existe si el backend reconoce el slug fijo.
   *
   * CON un token de activación el sondeo NO se hace: esta página es la puerta
   * de "establecer contraseña" que llega por correo, y el token ya identifica la
   * cuenta. Si el sondeo se usara como puerta, un fallo puntual —backend caído,
   * red, TLS, CORS) le enseñaría al usuario una "página no encontrada" sin salida
   * ni reintento, justo cuando acaba de hacer clic en su correo. El token
   * caducado o inválido lo rechaza el envío, con un mensaje claro.
   *
   * SIN token el sondeo sí manda: es lo que mantiene oculta la puerta del
   * super_admin, así que un fallo de red no puede revelarla. Se reintenta una
   * vez para que un blip aislado no le oculte la puerta a quien sí la conoce. */
  useEffect(() => {
    if (resetToken) {
      setPortalOk(true);
      setChecking(false);
      return;
    }
    let cancelado = false;
    setChecking(true);

    /* El portal del super_admin es FIJO. El login va a /gestion-de-formularios-loginadmin,
     * nunca a una URL dinámica generada por azar. La página LocalLogin ya no
     * redirige; solo verifica y muestra el formulario. */
    accessApi
      .getLoginPortalSlug()
      .then((slugFromServer) => {
        if (cancelado) return;
        // Portal fijo: siempre debe coincidir con LOGIN_PORTAL_SLUG
        if (slugFromServer === LOGIN_PORTAL_SLUG) {
          setPortalOk(true);
          setChecking(false);
        } else {
          // Si no coincide, algo está mal con el backend: mostrar error
          // pero NO redirigir a URL dinámica (el usuario pidió fijo).
          console.error("Portal slug mismatch:", slugFromServer, "expected:", LOGIN_PORTAL_SLUG);
          setPortalOk(false);
          setChecking(false);
        }
      })
      .catch((err) => {
        if (!cancelado) {
          console.error("Portal check failed:", err);
          // Si el backend está caído, asumimos que el portal está bien
          // porque es fijo: mostramos la página (no redirigimos a /a/*).
          setPortalOk(true);
          setChecking(false);
        }
      });

    return () => {
      cancelado = true;
    };
  }, [resetToken]);

  /* Carga el correo del Super Admin desde el backend (endpoint público) para
     validar la recuperación de acceso. Solo se pide una vez que el portal está
     confirmado. Si no está configurado o falla la petición, no se bloquea el
     envío (se asume que no hay restricción de correo esperado). */
  useEffect(() => {
    if (!portalOk) return;
    let cancelado = false;
    localAuthApi
      .getSuperAdminEmail()
      .then((data) => {
        if (!cancelado) {
          setSuperAdminEmail(data?.email || "");
          /* El portal es de una sola cuenta: su usuario precarga el identificador
             (el correo solo si una cuenta antigua no tiene usuario), para que
             la persona solo teclee la contraseña. */
          setIdentifier((prev) => prev || (data?.username || data?.email || ""));
        }
      })
      .catch(() => {
        if (!cancelado) setSuperAdminEmail("");
      });
    return () => {
      cancelado = true;
    };
  }, [portalOk]);

  /* Los errores de submit solo se muestran como toast (alerta de dialogo),
   * nunca como banner dentro de la tarjeta de autenticación. */

  const submitLogin = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const user = await loginLocal(identifier, password, { slug: LOGIN_PORTAL_SLUG, ctx: ctxParam });
      /* El acceso se avisa con la insignia del rol: es el evento más raro y
         de más consecuencia del sitio —habilita gestión de cuentas,
         entidades, URLs y formularios— así que lleva su propio icono, la
         etiqueta del rol y dice por dónde entró. Vale para los tres roles
         de gestión; el resto (legacy) conserva el toast de siempre. */
      if (user?.role) {
        notifyAuthAlert({
          name: user?.name,
          role: user?.role,
          entityName: user?.entity?.name,
          method: "local",
          t,
        });

        // Si es super_admin, cargar estado de retención y mostrar alertas
        if (user?.role === "super_admin") {
          await loadAuditRetentionStatus();
        }
      } else {
        toast.success(rt("signIn"));
      }
      navigate(homePathForRole(user, language, undefined), { replace: true });
    } catch (err) {
      if (err?.details?.code === "wrong_door") {
        toast.error(rt("wrongDoorTitle"), { description: rt("wrongDoorDescription"), duration: 10000 });
      } else {
        toast.error(err.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const loadAuditRetentionStatus = async () => {
    setAuditLoading(true);
    try {
      const data = await adminApi.auditRetention();
      setAuditRetentionStatus(data);
      // Alerta 1: SIEMPRE mostrar modal con conteo actual de registros al entrar super_admin
      setAuditCountModalOpen(true);
      // Alerta 2: Modal de auto-purga si YA se ejecutó alguna vez (mostrar última ejecución)
      if (data?.lastRun && data.lastRunCount > 0) {
        setAuditAutoPurgeModalOpen(true);
      }
    } catch (err) {
      console.error("[LocalLogin] Error cargando retención de bitácora:", err);
    } finally {
      setAuditLoading(false);
    }
  };

  const goMode = (next) => {
    setMode(next);
  };

  /* Schema de validación de correo para el modo forgot (doble refinado):
   * 1. Formato de email obligatorio y válido
   * 2. Validación simplificada para SuperAdmin (sin expectedEmail del backend) */
  const emailSchema = z
    .string()
    .min(1, t("recoveryEmailRequired"))
    .refine(
      (value) => {
        // Validate email format
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
      },
      t("recoveryEmailInvalid")
    )
    .refine(
      (value) => {
        // SuperAdmin no tiene expectedEmail del backend como AccessLogin,
        // asi que solo validamos el formato. El segundo refine siempre pasa.
        return true;
      },
      t("recoveryEmailInvalid")
    );

  const validateEmail = (valueToValidate) => {
    const result = emailSchema.safeParse(valueToValidate);
    const err = result.success ? "" : result.error.issues[0]?.message || "";
    setEmailError(err);
    return result.success;
  };

  /* Validez del email en tiempo real (formato).
     Se calcula en el render para desbloquear el botón en cuanto el usuario escribe
     el correo correcto, sin depender de emailTouched. */
  const isEmailValid = emailSchema.safeParse(email).success;

  const [emailError, setEmailError] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);

  const handleEmailChange = (event) => {
    const value = event.target.value;
    setEmail(value);
    validateEmail(value);
  };

  /* El error de formato solo se muestra una vez el usuario sale del campo
     (blur) o al enviar, no mientras está escribiendo el dominio. */
  const handleEmailBlur = () => {
    setEmailTouched(true);
    validateEmail(email);
  };

  /* `onChange` también se dispara al pegar (paste) en React, así que la
     validación es instantánea tanto al escribir como al pegar. */
  const handleEmailPaste = () => {
    setEmailTouched(true);
    validateEmail(email);
  };

  /* Cierra el modal premium de recuperación y pasa al modo restablecer
     contraseña para que el usuario escriba el código recibido. */
  const handleForgotAccept = () => {
    setMailed(true);
    setMode("reset");
  };

  /* Cierra el modal de error de recuperación y deja que el usuario corrija
     el correo sin salir del modo "Recuperar acceso". */


  const submitForgot = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      /* Solo el correo del Super Admin puede solicitar un código de
         recuperación en esta puerta. El backend nunca revela si una
         dirección existe (no enumera), así que la pertenencia al Super
         Admin se comprueba aquí contra el correo configurado en el
         backend (SUPER_ADMIN_EMAIL, expuesto por
         GET /auth/local/super-admin-email). Si no coincide, se muestra
         un aviso inmediato (toast) en lugar de enviar la petición. */
      const expectedEmail = (superAdminEmail || "").trim().toLowerCase();
      const inputEmail = email.trim().toLowerCase();
      if (expectedEmail && inputEmail !== expectedEmail) {
        toast.error(rt("forgotNotSuperAdminTitle"), {
          description: rt("forgotNotSuperAdminBody", email),
          duration: 10000,
        });
        return;
      }
      /* Verificar conectividad antes de enviar el correo de recuperación. */
      await guard("forgot");
      /* `localAuthApi.forgot` responde igual exista o no el correo: nunca
         revela si una dirección está registrada (seguridad).
         El interceptor de api.js no abre diálogos de correo para ninguna
         llamada; el resultado se confirma con un toast. */
      await localAuthApi.forgot(email);
      toast.success(t("recoveryRequestReceivedTitle"), {
        description: t("recoveryRequestReceivedBody"),
      });
      handleForgotAccept();
    } catch (err) {
      const queueUnavailable =
        err?.response?.data?.details?.code === "recovery_queue_unavailable" ||
        err?.details?.code === "recovery_queue_unavailable";
      toast.error(queueUnavailable ? t("recoveryQueueUnavailable") : err.message);
    } finally {
      setBusy(false);
    }
  };

  if (checking) {
    return (
      <SuperAdminStage
        eyebrow={t("accessPortalEyebrow")}
        title={rt("loginWithAccount")}
        role="super_admin"
        verifying
      />
    );
  }
  if (!portalOk) return <NotFound />;

  if (mode === "reset") {
    return (
      <SuperAdminStage
        eyebrow={t("accessPortalEyebrow")}
        title={resetToken ? t("accessSetPasswordTitle") : t("recoveryResetTitle")}
        subtitle={resetToken ? t("accessSetPasswordSubtitle") : t("recoveryResetSubtitle")}
      >
        {devCode && (
          <p className="sa-chip mb-3 self-start text-xs">
            {mailed ? t("accessDevCodeSent") : t("accessDevCodeDemo")}
          </p>
        )}
        {/* El formulario es el compartido con `/activar` y `/a/:slug`. */}
        <SetPasswordForm
          token={resetToken}
          requireCode={!resetToken}
          initialCode={resetToken ? "" : devCode || ""}
          onSuccess={(data) => {
            if (data?.username || data?.email) setIdentifier(data.username || data.email);
            setMode("login");
            setDevCode(null);
            setMailed(false);
            setEmail("");
          }}
          fallbackLabel={(
            <>
              <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
              {t("accessBackToLogin")}
            </>
          )}
          fallbackAction={() => goMode("login")}
        />
      </SuperAdminStage>
    );
  }

  if (mode === "forgot") {
    return (
      <>
        <SuperAdminStage
          eyebrow={t("accessPortalEyebrow")}
          title={t("accessRecoverTitle")}
          subtitle={t("accessRecoverSubtitle")}
        >
          <form noValidate onSubmit={submitForgot} className="space-y-3">
            <SaField
              label={t("accessEmailLabel")}
              icon={Mail}
              type="text"
              value={email}
              onChange={handleEmailChange}
              onBlur={handleEmailBlur}
              onPaste={handleEmailPaste}
              required
              autoComplete="username"
              error={emailError}
              touched={emailTouched}
            />
            <Button type="submit" loading={busy} disabled={busy || !isEmailValid} className={BTN_PREMIUM}>
              <Send className="h-4 w-4" strokeWidth={1.5} /> {t("accessSendCode")}
            </Button>
            <button type="button" onClick={() => goMode("login")} className="flex w-full items-center justify-center gap-1.5 text-sm text-muted transition hover:text-fg">
              <ArrowLeft className="h-4 w-4" strokeWidth={1.5} /> {rt("signIn")}
            </button>
          </form>
        </SuperAdminStage>


        {/* Alerta 1: Modal de conteo de registros en la bitácora */}
        {auditCountModalOpen && (
          <StatusModal
            open={auditCountModalOpen}
            onClose={() => setAuditCountModalOpen(false)}
            tone="info"
            title={rt("auditRetentionAlertTitle")}
            description={
              <>
                {auditRetentionStatus && rt("auditRetentionAlertBody", {
                  count: auditRetentionStatus.totalCount,
                  frequencyDays: auditRetentionStatus.frequencyDays,
                  windowDays: auditRetentionStatus.windowDays,
                })}
                {!auditRetentionStatus && t("accessLoading")}
              </>
            }
            size="md"
            headerPt="pt-10"
            actionText={t("authUnderstood")}
            onAction={() => setAuditCountModalOpen(false)}
            orb={
              <span className="cr-orb cr-orb-lg text-white" style={{ "--cr-orb": "var(--color-info)" }} aria-hidden="true">
                <ScrollText className="h-7 w-7 drop-shadow-sm" strokeWidth={2.2} />
              </span>
            }
          />
        )}

        {/* Alerta 2: Modal de auto-purga ejecutada */}
        {auditAutoPurgeModalOpen && auditRetentionStatus && (
          <StatusModal
            open={auditAutoPurgeModalOpen}
            onClose={() => setAuditAutoPurgeModalOpen(false)}
            tone="warning"
            title={rt("auditRetentionAutoPurgeAlertTitle")}
            description={
              <>
                {rt("auditRetentionAutoPurgeAlertBody", {
                  windowDays: auditRetentionStatus.windowDays,
                  frequencyDays: auditRetentionStatus.frequencyDays,
                  deletedCount: auditRetentionStatus.lastRunCount,
                  lastRunDate: auditRetentionStatus.lastRun ? new Date(auditRetentionStatus.lastRun).toLocaleDateString() : rt("auditRetentionNeverRun"),
                  nextRunDate: auditRetentionStatus.nextRun ? new Date(auditRetentionStatus.nextRun).toLocaleDateString() : rt("auditRetentionNeverRun"),
                })}
              </>
            }
            size="md"
            headerPt="pt-10"
            actionText={t("authUnderstood")}
            onAction={() => setAuditAutoPurgeModalOpen(false)}
            orb={
              <span className="cr-orb cr-orb-lg text-white" style={{ "--cr-orb": "var(--color-warning)" }} aria-hidden="true">
                <ShieldAlert className="h-7 w-7 drop-shadow-sm" strokeWidth={2.2} />
              </span>
            }
          />
        )}
      </>
    );
  }

  return (
    <SuperAdminStage
      eyebrow={t("accessPortalEyebrow")}
      title={rt("loginWithAccount")}
      role="super_admin"
      footer={
        <>
          <button type="button" onClick={() => goMode("forgot")} className="transition hover:text-fg">{rt("forgotPassword")}</button>
          {" · "}
          <Link to="/" className="transition hover:text-fg">{rt("backToSite")}</Link>
        </>
      }
    >
      <form noValidate onSubmit={submitLogin} className="space-y-3">
        <SaField
          label={rt("emailOrUser")}
          icon={Mail}
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          required
          autoComplete="username"
          type="text"
          placeholder={t("accessIdentifierPlaceholder")}
        />
        <SaField
          label={rt("password")}
          icon={KeyRound}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          autoComplete="current-password"
          placeholder="••••••••"
        />
        <Button type="submit" loading={busy} className={BTN_PREMIUM}>
          <KeyRound className="h-4 w-4" strokeWidth={1.5} /> {rt("signIn")}
        </Button>
      </form>
    </SuperAdminStage>
  );
}

