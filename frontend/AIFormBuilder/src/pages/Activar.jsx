import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Copy } from "lucide-react";
import { toast } from "sonner";
import { useLanguage } from "../contexts/LanguageContext.jsx";
import { useRoleT } from "../lib/roleI18n.js";
import { ACTIVATION_PATH, SUPER_ADMIN_LOGIN_PATH } from "../lib/routes.js";
import { SuperAdminStage } from "../components/auth/SuperAdminStage.jsx";
import { AuthCard } from "../components/auth/AuthCard.jsx";
import { localAuthApi } from "../services/index.js";
import SetPasswordForm from "../components/auth/SetPasswordForm.jsx";
import { PageLoader } from "../components/ui/Feedback.jsx";
import { StatusModal } from "../components/ui/Modal.tsx";
import { Button } from "../components/ui/Button.jsx";
import { copyText } from "../lib/clipboard.js";

// Roles que el enlace del correo puede traer (`?role=…`). Solo eligen el
// escenario visual: quien valida la cuenta es siempre el token.
const ACTIVATION_ROLES = new Set(["super_admin", "entity_admin", "form_creator"]);

/**
 * Activación de cuenta: `/activar?token=…&role=…`.
 *
 * Esta es la página a la que apunta el botón «Establecer mi contraseña» del correo
 * de alta. La ruta es **estable** a propósito (no lleva el slug de la puerta):
 * el slug es el secreto de `/a/<slug>` y «Regenerar» existe para invalidar un
 * enlace filtrado, así que si el correo lo llevara, rotar una puerta mataría los
 * correos de activación ya enviados. La seguridad la da el token, que es de un
 * solo uso y tiene caducidad.
 *
 * La interfaz sí es la del ROL de la cuenta, como pedía quien lo recibía: el
 * super_admin entra por su escenario propio y distinto (`SuperAdminStage`); el
 * gestor de entidad y el de formularios, por la tarjeta de su puerta
 * (`AuthCard`, con su mundo y su medallón). El correo de alta lleva el rol en
 * `?role=` y con él la interfaz correcta es la del PRIMER pintado, sin espera.
 * Si falta (correos antiguos) se resuelve desde el token con `resetContext`
 * (que no lo consume y trae la entidad para el sello); mientras llega NO se
 * pinta el escenario de ningún rol —solo una espera neutra—, para que nunca
 * se vea el escenario del super_admin ni de otro rol antes del suyo.
 *
 * Al terminar, `localReset` devuelve la puerta **vigente** del usuario y esta
 * página lo lleva allí a iniciar sesión, de modo que un correo antiguo también
 * acaba en la puerta correcta. La ruta se compone sin dominio, así que el mismo
 * enlace vale en cualquier entorno.
 */
export default function Activar() {
  const navigate = useNavigate();
  const rt = useRoleT();
  const { language, t } = useLanguage();
  const es = language === "es";
  /* Se lee en el render, como en `LocalLogin`: la URL no cambia bajo los pies
     de esta página, así que no hace falta un efecto para guardarlo en estado. */
  const params = new URLSearchParams(window.location.search);
  const token = params.get("token") || "";
  const roleParam = params.get("role");
  const linkedRole = ACTIVATION_ROLES.has(roleParam) ? roleParam : null;

  /* El rol y la entidad de la cuenta dueña del token se piden una vez, sin
     consumir el token. Con `?role=` la interfaz correcta se pinta al instante
     y este contexto solo enriquece (el sello de la entidad) y confirma el rol;
     sin `?role=` (correos anteriores al parámetro) es lo que lo decide todo. */
  const [ctx, setCtx] = useState(null);
  const [ctxFailed, setCtxFailed] = useState(false);
  const [accessUrlNoticeDismissed, setAccessUrlNoticeDismissed] = useState(false);
  useEffect(() => {
    if (!token) return undefined;
    let mounted = true;
    localAuthApi
      .resetContext(token)
      .then((data) => {
        if (mounted) setCtx(data || null);
      })
      .catch(() => {
        /* Con `?role=` el formulario sigue usable (el token se valida al
           guardar); sin él no hay rol que pintar y se avisa de enlace inválido. */
        if (mounted && !linkedRole) setCtxFailed(true);
      });
    return () => {
      mounted = false;
    };
  }, [token, linkedRole]);

  /* Manda el rol resuelto por el servidor cuando llega; hasta entonces, el
     del enlace. El token sigue siendo quien valida la cuenta al guardar. */
  const ctxRole = ACTIVATION_ROLES.has(ctx?.role) ? ctx.role : null;
  const role = ctxRole || linkedRole;
  const entity = ctx?.entity || null;
  const accessUrlPath = ctx
    ? role === "super_admin"
      ? SUPER_ADMIN_LOGIN_PATH
      : ctx.door
    : null;
  const accessUrl = accessUrlPath?.startsWith("/") && !accessUrlPath.startsWith("//")
    ? `${window.location.origin}${accessUrlPath}`
    : "";
  const accessRoleLabel = role === "super_admin"
    ? rt("roleSuper")
    : role === "entity_admin"
      ? rt("roleEntity")
      : rt("roleCreator");

  const handleCopyAccessUrl = async () => {
    const copied = await copyText(accessUrl);
    if (copied) {
      toast.success(t("accessUrlNoticeCopied"));
    } else {
      toast.error(t("accessUrlNoticeCopyFailed"));
    }
  };

  /* Enlace roto o caducado: pantalla neutra, sin el escenario de ningún rol
     (tampoco el del super_admin, que antes era el que se veía aquí). */
  const invalidLink = (message) => (
    <main className="bg-app flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md text-center">
        <h1 className="text-2xl font-semibold text-fg" style={{ fontFamily: "var(--font-display)" }}>
          {es ? "Enlace no válido" : "Invalid link"}
        </h1>
        <p className="mt-3 text-sm text-muted">{message}</p>
        <Link
          to={SUPER_ADMIN_LOGIN_PATH}
          className="mt-6 inline-block text-sm text-muted transition hover:text-fg"
        >
          {rt("backToSite")}
        </Link>
      </div>
    </main>
  );

  /* Sin token no hay nada que activar. Es un enlace de un solo uso: si llega
     vacío, la página avisa en vez de enseñar un formulario que no puede funcionar. */
  if (!token) {
    return invalidLink(
      es
        ? "Este enlace de activación no tiene código. Pide a tu administrador que te lo reenvíe."
        : "This activation link has no code. Ask your administrator to resend it.",
    );
  }

  /* Con token pero aún sin rol conocido se está resolviendo el contexto de un
     correo antiguo (sin `?role=`): espera NEUTRA, sin el escenario de ningún
     rol. Antes aquí se montaba el del super_admin en modo verificación y al
     llegar el rol se veía el salto a la tarjeta del gestor. Con `?role=` ni
     se llega a este tramo: la interfaz del rol es la del primer pintado. */
  if (!role) {
    if (ctxFailed) {
      return invalidLink(
        es
          ? "Este enlace ya no es válido o ha caducado. Pide a tu administrador que te lo reenvíe."
          : "This link is no longer valid or has expired. Ask your administrator to resend it.",
      );
    }
    return (
      <div className="bg-app flex min-h-screen items-center justify-center">
        <PageLoader label={t("accessVerifying")} />
      </div>
    );
  }

  const form = (
    <SetPasswordForm
      variant={role === "super_admin" ? "sa" : "ac"}
      token={token}
      onSuccess={(data) => {
        const door = data?.door || SUPER_ADMIN_LOGIN_PATH;
        /* El correo de la cuenta viaja en el state: la puerta lo usa para
           precargar el identificador (una cuenta nueva no tiene username;
           escribir su nombre ahí solo consigue «Credenciales inválidas»). */
        navigate(door, { replace: true, state: data?.email || data?.username ? { email: data.email, username: data.username } : undefined });
      }}
      fallbackLabel={(
        <>
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
          {t("accessBackToAccess")}
        </>
      )}
      fallbackAction={() => navigate("/", { replace: true })}
    />
  );

  const accessUrlNotice = (
    <StatusModal
      open={Boolean(accessUrl) && !accessUrlNoticeDismissed}
      title={t("accessUrlNoticeTitle")}
      description={t("accessUrlNoticeDescription")}
      tone="warning"
      actionText={t("accessUrlNoticeContinue")}
      onAction={() => setAccessUrlNoticeDismissed(true)}
      size="md"
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-border bg-app/70 p-3">
          <p className="mb-2 text-xs font-medium text-muted">
            {t("accessUrlNoticeUrlLabel")}
          </p>
          <p
            className="break-all font-mono text-sm leading-relaxed text-fg select-all"
            dir="ltr"
          >
            {accessUrl}
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          className="w-full"
          onClick={handleCopyAccessUrl}
        >
          <Copy className="h-4 w-4" aria-hidden="true" />
          {t("accessUrlNoticeCopy")}
        </Button>
        <p className="text-sm leading-relaxed text-muted">
          {t("accessUrlNoticeWarning", { role: accessRoleLabel })}
        </p>
      </div>
    </StatusModal>
  );

  /* Super_admin: su escenario único, distinto del de los gestores. */
  if (role === "super_admin") {
    return (
      <SuperAdminStage
        eyebrow={t("accessPortalEyebrow")}
        title={t("accessSetPasswordTitle")}
        subtitle={t("accessSetPasswordSubtitle")}
        role={role}
      >
        {form}
        {accessUrlNotice}
      </SuperAdminStage>
    );
  }

  /* Gestor de entidad / de formularios: la tarjeta de su puerta, con el
     mundo y el medallón de su rol (y el sello de su entidad si se resolvió). */
  return (
    <AuthCard
      eyebrow={t("accessPortalEyebrow")}
      title={t("accessSetPasswordTitle")}
      subtitle={t("accessSetPasswordSubtitle")}
      role={role}
      entity={entity}
      footer={
        <Link to="/" className="transition hover:text-fg">{rt("backToSite")}</Link>
      }
    >
      {form}
      {accessUrlNotice}
    </AuthCard>
  );
}

export { ACTIVATION_PATH };
