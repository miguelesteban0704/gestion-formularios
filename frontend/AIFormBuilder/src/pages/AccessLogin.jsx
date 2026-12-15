import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Mail, KeyRound, UserRound, UserPlus, AlertCircle, UserCheck, ArrowLeft, ScrollText, ShieldAlert } from "lucide-react";
import { accessApi, localAuthApi, adminApi } from "../services/index.js";
import { useAuth } from "../hooks/useAuth.js";
import { useLanguage } from "../contexts/LanguageContext.jsx";
import { useRoleT } from "../lib/roleI18n.js";
import { homePathForRole } from "../lib/roles.js";
import { rememberAccessDoor } from "../lib/accessDoor.js";
import { AuthCard, AuthField } from "../components/auth/AuthCard.jsx";
import { Button } from "../components/ui/Button.jsx";
import { notifyAuthAlert } from "../components/admin/AdminKit.jsx";
import RecoveryModal from "../components/auth/RecoveryModal.jsx";
import SetPasswordForm from "../components/auth/SetPasswordForm.jsx";
import { accessLoginPath } from "../lib/routes.js";
import { StatusModal } from "../components/ui/Modal.tsx";

/** Loader de respaldo por si falla PageLoader. */
function FallbackLoader({ t }) {
  return (
    <div
      className="flex flex-col items-center justify-center gap-3 py-24"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="h-10 w-10 animate-spin rounded-full border-3 border-brand-500 border-t-transparent" />
      <p className="text-sm text-muted">{t("accessLoading")}</p>
    </div>
  );
}

function notifyAuthSceneSubmit(submitting) {
  window.dispatchEvent(new Event(submitting ? "auth:submit-start" : "auth:submit-end"));
}

/**
 * Puerta de administraciÃ³n por entidad y rol: `/a/:slug?ctx=...`.
 * Resuelve el contexto (entidad + rol precargados) y pide credenciales
 * locales. El slug aleatorio + el sello cifrado ya se validaron en el backend.
 */
export default function AccessLogin() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  /* Correo de la cuenta cuando se llega desde «Establecer contraseña»
     (`localReset` lo devuelve y la página de activación lo pasa en el state):
     precarga el identificador para que la persona solo teclee la contraseña. */
  const navIdentifier =
    (typeof location.state?.username === "string" ? location.state.username : "") ||
    (typeof location.state?.email === "string" ? location.state.email : "");
  const { language, t } = useLanguage();
  const rt = useRoleT();
  const { loginLocal, restoreWithToken } = useAuth();
  const [ctx, setCtx] = useState(null);
  const [status, setStatus] = useState("loading");
  const resetToken = new URLSearchParams(window.location.search).get("token");
  const ctxParam = new URLSearchParams(window.location.search).get("ctx");
  const [mode, setMode] = useState(resetToken ? "reset" : "login");
  const [identifier, setIdentifier] = useState(() => (navIdentifier || ""));
  const [password, setPassword] = useState("");
  const [registration, setRegistration] = useState({ name: "", email: "", username: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const registrationAvailable = ctx?.registrationAvailable;
  // Estado para el email esperado del usuario asociado a esta URL de acceso
  const [expectedRecoveryEmail, setExpectedRecoveryEmail] = useState("");

  // Estados para alertas de retenciÃ³n de bitÃ¡cora (solo super_admin)
  const [auditCountModalOpen, setAuditCountModalOpen] = useState(false);
  const [auditAutoPurgeModalOpen, setAuditAutoPurgeModalOpen] = useState(false);
  const [auditRetentionStatus, setAuditRetentionStatus] = useState(null);
  const [_auditLoading, setAuditLoading] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    let mounted = true;
    const timeoutId = setTimeout(() => {
      if (mounted) {
        console.warn("[AccessLogin] Timeout resolviendo la puerta de acceso", { slug });
        setStatus(resetToken ? "ready" : "invalid");
      }
    }, 15000);

    accessApi.resolve(slug, params.get("ctx"))
      .then((data) => {
        if (!mounted) return;
        clearTimeout(timeoutId);
        if (!data) {
          setStatus(resetToken ? "ready" : "invalid");
          return;
        }
        setCtx(data);
        // Guardar el email real del usuario asociado a esta puerta de acceso
        // para validar que el correo escrito en el RecoveryModal sea exactamente ese
        if (data?.user?.email) {
          setExpectedRecoveryEmail(data.user.email);
          /* Esta puerta es personal (URL asignada a una sola cuenta): su
             usuario (o, si no tuviera, su correo) precarga el campo. El acceso
             acepta correo O usuario —el campo es editable y vale cualquiera
             de los dos—; precargar evita teclear el identificador equivocado
             («Credenciales inválidas» para siempre). */
          setIdentifier((prev) => prev || data.user.username || data.user.email);
        }
        if (!resetToken) {
          setMode(data.registrationAvailable && data.role === "entity_admin" ? "register" : "login");
        }
        setStatus("ready");
      })
      .catch((err) => {
        if (!mounted) return;
        clearTimeout(timeoutId);
        console.error("[AccessLogin] Error resolviendo puerta de acceso", { slug, err });
        setStatus(resetToken ? "ready" : "invalid");
      });

    return () => {
      mounted = false;
      clearTimeout(timeoutId);
    };
  }, [slug, resetToken]);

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
      console.error("[AccessLogin] Error cargando retenciÃ³n de bitÃ¡cora:", err);
    } finally {
      setAuditLoading(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    notifyAuthSceneSubmit(true);
    try {
      const user = await loginLocal(identifier, password, { slug, ctx: ctxParam });
      rememberAccessDoor(user?.role, slug);
      notifyAuthAlert({
        name: user?.name,
        role: user?.role,
        entityName: user?.entity?.name || ctx?.entity?.name,
        method: "local",
        t,
      });

      // Si es super_admin, cargar estado de retenciÃ³n y mostrar alertas
      if (user?.role === "super_admin") {
        await loadAuditRetentionStatus();
      }

      const entitySlug = ctx?.entity?.code;
      navigate(homePathForRole(user, language, entitySlug), { replace: true });
    } catch (err) {
      if (err?.details?.code === "wrong_door") {
        toast.error(rt("wrongDoorTitle"), { description: rt("wrongDoorDescription"), duration: 10000 });
      } else {
        toast.error(err.message);
      }
    } finally {
      setBusy(false);
      notifyAuthSceneSubmit(false);
    }
  };

  const submitRegistration = async (event) => {
    event.preventDefault();
    setBusy(true);
    notifyAuthSceneSubmit(true);
    try {
      const account = await localAuthApi.registerByAccess(slug, {
        name: registration.name,
        email: registration.email,
        username: registration.username || undefined,
        password: registration.password,
      });
      const user = await restoreWithToken(account.token);
      rememberAccessDoor((user || account.user)?.role, slug);
      toast.success(t("accessAccountCreated"));
      const entitySlug = ctx?.entity?.code;
      navigate(homePathForRole(user || account.user, language, entitySlug), { replace: true });
    } catch (err) {
      toast.error(err.message);
      setRegistration((current) => ({ ...current, password: "" }));
    } finally {
      setBusy(false);
      notifyAuthSceneSubmit(false);
    }
  };

  const submitSetPassword = async (event) => {
    event.preventDefault();
    setBusy(true);
    notifyAuthSceneSubmit(true);
    try {
      await localAuthApi.reset(resetToken, password);
      toast.success(t("accessPasswordUpdated"));
      setPassword("");
      setMode("login");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
      notifyAuthSceneSubmit(false);
    }
  };

  const handleTabKeyDown = (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const nextMode = event.key === "Home" || event.key === "ArrowLeft" ? "login" : "register";
    setMode(nextMode);
    document.getElementById(nextMode === "login" ? "entity-login-tab" : "entity-register-tab")?.focus();
  };

  if (status === "loading") return <FallbackLoader t={t} />;
  if (status === "invalid") {
    return (
      <AuthCard
        eyebrow={t("accessPortalEyebrow")}
        title={t("accessInvalidUrlTitle")}
        subtitle={t("accessInvalidUrlSubtitle")}
        footer={<Link to="/" className="transition hover:text-fg">{rt("backToSite")}</Link>}
      >
        <div />
      </AuthCard>
    );
  }
  if (status !== "ready") {
    return (
      <AuthCard
        eyebrow={t("accessPortalEyebrow")}
        title={t("accessUnexpectedErrorTitle")}
        subtitle={t("accessUnexpectedErrorBody")}
        footer={<Link to="/" className="transition hover:text-fg">{rt("backToSite")}</Link>}
      >
        <div className="flex items-center gap-2 text-sm text-warning" role="alert">
          <AlertCircle className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
          {t("accessStatusLabel")}: {status}
        </div>
      </AuthCard>
    );
  }

  /* Restablecimiento por token: el enlace del correo de recuperaciÃ³n trae
     el token, asÃ­ que esta pantalla pide la contraseÃ±a nueva y su repeticiÃ³n.
     Al guardar, localReset devuelve la puerta vigente del usuario y lo lleva
     allÃ­ a iniciar sesiÃ³n. */
  if (mode === "reset" && resetToken) {
    return (
      <AuthCard
        eyebrow={t("accessPortalEyebrow")}
        title={t("accessSetPasswordTitle")}
        subtitle={t("accessSetPasswordSubtitle")}
        entity={ctx?.entity}
        role={ctx?.role}
        footer={
          <div className="flex items-center justify-between">
            <Link to="/" className="transition hover:text-fg">{rt("backToSite")}</Link>
            <button
              type="button"
              onClick={() => setMode("login")}
              className="text-sm text-muted transition hover:text-fg"
            >
              {t("accessBackToLogin")}
            </button>
          </div>
        }
      >
        <SetPasswordForm
          variant="ac"
          token={resetToken}
          onSuccess={(data) => {
            const door = data?.door || accessLoginPath(slug || "");
            navigate(door, { replace: true, state: data?.email || data?.username ? { email: data.email, username: data.username } : undefined });
          }}
          fallbackLabel={(
            <>
              <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
              {t("accessBackToAccess")}
            </>
          )}
          fallbackAction={() => {
            setMode("login");
          }}
        />
      </AuthCard>
    );
  }

  return (
    <>
    <AuthCard
      eyebrow={language === "es" ? "Acceso" : "Access"}
      title={mode === "register" ? t("accessCreateAccount") : rt("loginWithAccount")}
      subtitle={mode === "register" ? t("accessRegisterSubtitle") : undefined}
      entity={ctx?.entity}
      role={ctx?.role}
      footer={<Link to="/" className="transition hover:text-fg">{rt("backToSite")}</Link>}
    >
      {!registrationAvailable && mode === "login" && ctx?.role === "super_admin" && (
        <div className="mb-4 flex items-center gap-2 px-1">
          <div className="flex items-center gap-2 rounded-xl bg-brand-500/10 px-3 py-2 border border-brand-500/20">
            <span className="flex items-center justify-center w-8 h-8 rounded-lg bg-brand-500/20">
              <UserCheck className="h-4.5 w-4.5 text-brand-500" strokeWidth={1.8} aria-hidden="true" />
            </span>
            <div className="flex flex-col">
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand-500">
                {t("roleLabel")}
              </span>
              <span className="text-sm font-semibold text-fg tracking-tight">
                {t("roleSuper")}
              </span>
            </div>
          </div>
        </div>
      )}
      {registrationAvailable && mode !== "reset" && (
        <div role="tablist" aria-label={t("accessEntityAccessAria")} className="mb-5 grid grid-cols-2 rounded-xl border border-[var(--border)] bg-surface-2/70 p-1">
          <button
            type="button"
            role="tab"
            id="entity-login-tab"
            aria-selected={mode === "login"}
            aria-controls="entity-access-panel"
            tabIndex={mode === "login" ? 0 : -1}
            onClick={() => setMode("login")}
            onKeyDown={handleTabKeyDown}
            className={`min-h-10 rounded-lg px-3 text-sm font-semibold transition-[background-color,color,box-shadow] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${mode === "login" ? "bg-surface text-fg shadow-soft" : "text-muted hover:text-fg"}`}
          >
            {t("accessSignInTab")}
          </button>
          <button
            type="button"
            role="tab"
            id="entity-register-tab"
            aria-selected={mode === "register"}
            aria-controls="entity-access-panel"
            tabIndex={mode === "register" ? 0 : -1}
            onClick={() => setMode("register")}
            onKeyDown={handleTabKeyDown}
            className={`min-h-10 rounded-lg px-3 text-sm font-semibold transition-[background-color,color,box-shadow] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${mode === "register" ? "bg-surface text-fg shadow-soft" : "text-muted hover:text-fg"}`}
          >
            {t("accessRegisterTab")}
          </button>
        </div>
      )}
      <div
        id="entity-access-panel"
        role={registrationAvailable ? "tabpanel" : undefined}
        aria-labelledby={registrationAvailable ? (mode === "register" ? "entity-register-tab" : "entity-login-tab") : undefined}
      >
        {mode === "register" && registrationAvailable ? (
          <form noValidate onSubmit={submitRegistration} className="space-y-3">
            <AuthField
              label={t("accessFullName")}
              icon={UserRound}
              name="name"
              value={registration.name}
              onChange={(event) => setRegistration({ ...registration, name: event.target.value })}
              required
              minLength={2}
              maxLength={120}
              autoComplete="name"
              placeholder={t("accessFullNamePlaceholder")}
            />
            <AuthField
              label={t("accessEmailLabel")}
              icon={Mail}
              type="email"
              name="email"
              value={registration.email}
              onChange={(event) => setRegistration({ ...registration, email: event.target.value })}
              required
              maxLength={160}
              autoComplete="email"
              placeholder={t("accessExampleEmail")}
            />
            <AuthField
              label={t("accessUsernameOptional")}
              icon={UserPlus}
              name="username"
              value={registration.username}
              onChange={(event) => setRegistration({ ...registration, username: event.target.value.toLowerCase() })}
              minLength={3}
              maxLength={40}
              pattern="[a-z0-9._\\-]+"
              autoComplete="username"
              placeholder={t("accessUsernamePlaceholder")}
            />
            <AuthField
              label={rt("password")}
              icon={KeyRound}
              type="password"
              name="password"
              value={registration.password}
              onChange={(event) => setRegistration({ ...registration, password: event.target.value })}
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              placeholder="••••••••"
            />
            <Button type="submit" loading={busy} className="w-full justify-center">
              <UserPlus className="h-4 w-4" strokeWidth={1.5} />
              {t("accessCreateAccount")}
            </Button>
          </form>
        ) : (
          <form noValidate onSubmit={submit} className="space-y-3">
            <AuthField label={rt("emailOrUser")} icon={Mail} name="username" data-auth-email="true" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required autoComplete="username" type="text" placeholder={t("accessIdentifierPlaceholder")} />
            <AuthField label={rt("password")} icon={KeyRound} name="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" placeholder="••••••••" />
            <Button type="submit" loading={busy} className="w-full justify-center">
              <KeyRound className="h-4 w-4" strokeWidth={1.5} /> {rt("signIn")}
            </Button>
            <p className="mt-3 text-center">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setRecoveryOpen(true);
                }}
                className="auth-forgot-button text-sm text-muted transition hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2"
              >
                {rt("forgotPassword")}
              </button>
            </p>
          </form>
        )}
      </div>
    </AuthCard>

    <RecoveryModal
      open={recoveryOpen}
      onClose={() => setRecoveryOpen(false)}
      onBack={() => setRecoveryOpen(false)}
      expectedEmail={expectedRecoveryEmail}
    />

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
