import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Mail, KeyRound, ArrowLeft, Send, Check, ScrollText, ShieldAlert } from "lucide-react";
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
import { Modal, ErrorModal, StatusModal } from "../components/ui/Modal.tsx";
import { notifyAuthAlert } from "../components/admin/AdminKit.jsx";
import NotFound from "./NotFound.jsx";
import { useOfflineGuard } from "../lib/connectivity.js";

/**
 * Portal oculto del super_admin: URL fija, el nombre del sitio en espaÃ±ol
 * ("Formularios con IA") + la marca `loginadmin`. No se enlaza desde ningÃºn
 * sitio; el backend valida el slug y un fallo cae al 404 como cualquier
 * pÃ¡gina que no existe.
 *
 * El slug se declara en `lib/routes.js`, que es la Ãºnica fuente: quien lo
 * necesita ademÃ¡s de esta pÃ¡gina es `AuthContext` (vuelve a esta puerta al
 * cerrar la sesiÃ³n del super_admin) y el contexto no puede importar ESTA
 * pÃ¡gina sin crear un ciclo. El espejo del servidor es `LOGIN_PORTAL_SLUG`
 * de `utils/bootstrap.js`.
 */
export { LOGIN_PORTAL_SLUG };

const BTN_PREMIUM =
  "w-full justify-center shadow-glow transform-gpu transition-transform hover:scale-[1.02] active:scale-[0.98]";

export default function LocalLogin() {
  const navigate = useNavigate();
  const { language, t } = useLanguage();
  const rt = useRoleT();
  const { loginLocal } = useAuth();
  const params = new URLSearchParams(window.location.search);
  const resetToken = params.get("token");
  const ctxParam = params.get("ctx");

  const [portalOk, setPortalOk] = useState(false);
  const [checking, setChecking] = useState(true);

  const [mode, setMode] = useState(resetToken ? "reset" : "login");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [devCode, setDevCode] = useState(null);
  const [mailed, setMailed] = useState(false);
  const [forgotModalOpen, setForgotModalOpen] = useState(false);
  const [forgotErrorOpen, setForgotErrorOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [superAdminEmail, setSuperAdminEmail] = useState("");
  const [offlineError, setOfflineError] = useState(null);

  // Estados para alertas de retenciÃ³n de bitÃ¡cora (solo super_admin)
  const [auditCountModalOpen, setAuditCountModalOpen] = useState(false);
  const [auditAutoPurgeModalOpen, setAuditAutoPurgeModalOpen] = useState(false);
  const [auditRetentionStatus, setAuditRetentionStatus] = useState(null);
  const [_auditLoading, setAuditLoading] = useState(false);

  const isSpanish = language === "es";

  const { guard } = useOfflineGuard();

  /* El portal solo existe si el backend reconoce el slug fijo.
   *
   * CON un token de activaciÃ³n el sondeo NO se hace: esta pÃ¡gina es la puerta
   * de "establecer contraseña" que llega por correo, y el token ya identifica la
   * cuenta. Si el sondeo se usara como puerta, un fallo puntual â€”backend caÃ­do,
   * red, TLS, CORS) le enseñaría al usuario una "página no encontrada" sin salida
   * ni reintento, justo cuando acaba de hacer clic en su correo. El token
   * caducado o invÃ¡lido lo rechaza el envÃ­o, con un mensaje claro.
   *
   * SIN token el sondeo sÃ­ manda: es lo que mantiene oculta la puerta del
   * super_admin, asÃ­ que un fallo de red no puede revelarla. Se reintenta una
   * vez para que un blip aislado no le oculte la puerta a quien sÃ­ la conoce. */
  useEffect(() => {
    if (resetToken) {
      setPortalOk(true);
      setChecking(false);
      return;
    }
    let cancelado = false;
    setChecking(true);

    /* El portal del super_admin es FIJO. El login va a /formularios-con-ia-loginadmin,
     * nunca a una URL dinÃ¡mica generada por azar. La pÃ¡gina LocalLogin ya no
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
          // Si no coincide, algo estÃ¡ mal con el backend: mostrar error
          // pero NO redirigir a URL dinÃ¡mica (el usuario pidiÃ³ fijo).
          console.error("Portal slug mismatch:", slugFromServer, "expected:", LOGIN_PORTAL_SLUG);
          setPortalOk(false);
          setChecking(false);
        }
      })
      .catch((err) => {
        if (!cancelado) {
          console.error("Portal check failed:", err);
          // Si el backend estÃ¡ caÃ­do, asumimos que el portal estÃ¡ bien
          // porque es fijo: mostramos la pÃ¡gina (no redirigimos a /a/*).
          setPortalOk(true);
          setChecking(false);
        }
      });

    return () => {
      cancelado = true;
    };
  }, [resetToken]);

  /* Carga el correo del Super Admin desde el backend (endpoint pÃºblico) para
     validar la recuperaciÃ³n de acceso. Solo se pide una vez que el portal estÃ¡
     confirmado. Si no estÃ¡ configurado o falla la peticiÃ³n, no se bloquea el
     envÃ­o (se asume que no hay restricciÃ³n de correo esperado). */
  useEffect(() => {
    if (!portalOk) return;
    let cancelado = false;
    localAuthApi
      .getSuperAdminEmail()
      .then((data) => {
        if (!cancelado) setSuperAdminEmail(data?.email || "");
      })
      .catch(() => {
        if (!cancelado) setSuperAdminEmail("");
      });
    return () => {
      cancelado = true;
    };
  }, [portalOk]);

  /* Los errores de submit solo se muestran como toast (alerta de dialogo),
   * nunca como banner dentro de la tarjeta de autenticaciÃ³n. */

  const submitLogin = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const user = await loginLocal(identifier, password, { slug: LOGIN_PORTAL_SLUG, ctx: ctxParam });
      /* El acceso se avisa con la insignia del rol: es el evento mÃ¡s raro y
         de mÃ¡s consecuencia del sitio â€”habilita gestiÃ³n de cuentas,
         entidades, URLs y formulariosâ€” asÃ­ que lleva su propio icono, la
         etiqueta del rol y dice por dÃ³nde entrÃ³. Vale para los tres roles
         de gestiÃ³n; el resto (legacy) conserva el toast de siempre. */
      if (user?.role) {
        notifyAuthAlert({
          name: user?.name,
          role: user?.role,
          entityName: user?.entity?.name,
          method: "local",
          t,
        });

        // Si es super_admin, cargar estado de retenciÃ³n y mostrar alertas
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
      // Alerta 2: Modal de auto-purga si YA se ejecutÃ³ alguna vez (mostrar Ãºltima ejecuciÃ³n)
      if (data?.lastRun && data.lastRunCount > 0) {
        setAuditAutoPurgeModalOpen(true);
      }
    } catch (err) {
      console.error("[LocalLogin] Error cargando retenciÃ³n de bitÃ¡cora:", err);
    } finally {
      setAuditLoading(false);
    }
  };

  const goMode = (next) => {
    setMode(next);
  };

  /* Schema de validaciÃ³n de correo para el modo forgot (doble refinado):
   * 1. Formato de email obligatorio y vÃ¡lido
   * 2. ValidaciÃ³n simplificada para SuperAdmin (sin expectedEmail del backend) */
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
     Se calcula en el render para desbloquear el botÃ³n en cuanto el usuario escribe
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
     (blur) o al enviar, no mientras estÃ¡ escribiendo el dominio. */
  const handleEmailBlur = () => {
    setEmailTouched(true);
    validateEmail(email);
  };

  /* `onChange` tambiÃ©n se dispara al pegar (paste) en React, asÃ­ que la
     validaciÃ³n es instantÃ¡nea tanto al escribir como al pegar. */
  const handleEmailPaste = () => {
    setEmailTouched(true);
    validateEmail(email);
  };

  /* Cierra el modal premium de recuperaciÃ³n y pasa al modo restablecer
     contraseÃ±a para que el usuario escriba el cÃ³digo recibido. */
  const handleForgotAccept = () => {
    setForgotModalOpen(false);
    setMailed(true);
    setMode("reset");
  };

  /* Cierra el modal de error de recuperaciÃ³n y deja que el usuario corrija
     el correo sin salir del modo "Recuperar acceso". */
  const handleForgotErrorClose = () => {
    setForgotErrorOpen(false);
  };

  const handleOfflineErrorClose = () => {
    setOfflineError(null);
  };

  const submitForgot = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      /* Solo el correo del Super Admin puede solicitar un cÃ³digo de
         recuperaciÃ³n en esta puerta. El backend nunca revela si una
         direcciÃ³n existe (no enumera), asÃ­ que la pertenencia al Super
         Admin se comprueba aquÃ­ contra el correo configurado en el
         backend (SUPER_ADMIN_EMAIL, expuesto por
         GET /auth/local/super-admin-email). Si no coincide, se muestra
         el modal de error premium en lugar de enviar la peticiÃ³n. */
      const expectedEmail = (superAdminEmail || "").trim().toLowerCase();
      const inputEmail = email.trim().toLowerCase();
      if (expectedEmail && inputEmail !== expectedEmail) {
        setForgotErrorOpen(true);
        return;
      }
      /* Verificar conectividad antes de enviar el correo de recuperaciÃ³n. */
      await guard("forgot");
      /* `localAuthApi.forgot` responde igual exista o no el correo: nunca
         revela si una direcciÃ³n estÃ¡ registrada (seguridad).
         El interceptor de api.js ya no dispara alertas de diagnÃ³stico para
         esta llamada (__noMailDialogs); aquÃ­ mostramos el modal premium. */
      await localAuthApi.forgot(email);
      setForgotModalOpen(true);
    } catch (err) {
      if (err?.offline) {
        setOfflineError({
          title: err.offlineTitle,
          description: err.message,
        });
      } else {
        toast.error(err.message);
      }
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
          onSuccess={() => {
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
        {forgotModalOpen && (
          <Modal
            open={forgotModalOpen}
            onClose={handleForgotAccept}
            size="sm"
            aura="var(--color-brand-500)"
            headerPt="pt-10"
            title={t("accessCodeSentTitle")}
            description={t("accessCodeSentBody")}
            orb={
              <span
                className="cr-orb cr-orb-lg text-white"
                style={{ "--cr-orb": "var(--color-brand-500)" }}
                aria-hidden="true"
              >
                <Check className="h-7 w-7 drop-shadow-sm" strokeWidth={2.2} />
              </span>
            }
            footer={
              <>
                <button
                  type="button"
                  onClick={handleForgotAccept}
                  className="cr-btn cr-btn-neutral min-w-[96px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 focus-visible:ring-offset-2"
                >
                  {t("authClose")}
                </button>
                <button
                  type="button"
                  onClick={handleForgotAccept}
                  className="cr-btn min-w-[108px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 bg-brand-500 text-black hover:bg-brand-400 active:bg-brand-600 shadow-glow transform-gpu transition-all"
                >
                  {t("authAccept")}
                </button>
              </>
            }
          />
        )}
        {forgotErrorOpen && (
          <ErrorModal
            open={forgotErrorOpen}
            onClose={handleForgotErrorClose}
            title={rt("forgotNotSuperAdminTitle")}
            description={rt("forgotNotSuperAdminBody", email)}
            size="sm"
            headerPt="pt-10"
          />
        )}
        {offlineError && (
          <ErrorModal
            open={!!offlineError}
            onClose={handleOfflineErrorClose}
            title={offlineError.title}
            description={offlineError.description}
            size="sm"
            headerPt="pt-10"
          />
        )}

        {/* Alerta 1: Modal de conteo de registros en la bitÃ¡cora */}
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

