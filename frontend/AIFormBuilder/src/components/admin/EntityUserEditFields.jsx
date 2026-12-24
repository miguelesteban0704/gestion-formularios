import { AtSign, Check, Copy, Dices, Link2, Lock, Mail, UserRound } from "lucide-react";
import { useWatch } from "react-hook-form";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { ROLE_LABEL } from "../../lib/roles.js";
import { accessLoginPath } from "../../lib/routes.js";
import { Button } from "../ui/Button.jsx";
import { PasswordToggle } from "../ui/PasswordToggle.jsx";
import { AdminFieldGroup, AdminInput } from "./FormFields.jsx";
import { UserModalHero, UserSection } from "./UserModalKit.jsx";
import "./usermodal.css";

/**
 * Edición de gestor de entidad — mismo lenguaje "Identity Forge" que el alta
 * (EntityUserCreateFields). Cabecera viva con el avatar y dos secciones con
 * riel: Perfil (nombre, correo, usuario, contraseña) y Acceso (URL actual y
 * regeneración). La lógica llega por props, igual que antes en línea.
 */
export function EntityUserEditFields({
  control,
  errors,
  entityName,
  displaySlug,
  generating,
  busy,
  onGenerateUrl,
  onCopyUrl,
  showPassword,
  onTogglePassword,
}) {
  const { t } = useLanguage();
  const [nameValue, emailValue] = useWatch({ control, name: ["name", "email"] });

  const tx = (key, fallback) => {
    const v = t(key);
    return !v || v === key ? fallback : v;
  };

  const profileDone =
    String(nameValue || "").trim().length >= 2 &&
    !errors.name && !errors.email && !errors.username && !errors.password;
  const accessDone = !!displaySlug;
  const flags = [profileDone, accessDone];
  const done = flags.filter(Boolean).length;

  return (
    <div className="um-form">
      <UserModalHero
        name={nameValue}
        email={emailValue}
        roleLabel={ROLE_LABEL.form_creator}
        entity={entityName && entityName !== "-" ? entityName : undefined}
        done={done}
        total={flags.length}
        label={tx("usersFormProgress", "Progreso")}
      />

      <UserSection
        n={1}
        index={0}
        icon={UserRound}
        done={profileDone}
        title={t("entityCreatorProfileTitle")}
        hint={t("entityCreatorProfileHint")}
      >
        <AdminFieldGroup className="grid-cols-1 sm:grid-cols-2">
          <AdminInput
            id="entity-user-name"
            label={t("entityCreatorName")}
            icon={UserRound}
            placeholder={t("entityCreatorNamePlaceholder")}
            autoComplete="name"
            control={control}
            name="name"
            error={errors.name?.message}
          />
          <AdminInput
            id="entity-user-email"
            label={t("entityCreatorEmail")}
            icon={Mail}
            type="email"
            placeholder={t("entityCreatorEmailPlaceholder")}
            autoComplete="email"
            control={control}
            name="email"
            error={errors.email?.message}
          />
          <AdminInput
            id="entity-user-username"
            label={t("entityCreatorUsername")}
            hint={t("entityCreatorOptional")}
            icon={AtSign}
            placeholder={t("entityCreatorUsernamePlaceholder")}
            autoComplete="username"
            control={control}
            name="username"
            error={errors.username?.message}
          />
          <AdminInput
            id="entity-user-password"
            label="Contraseña"
            icon={Lock}
            type={showPassword ? "text" : "password"}
            placeholder="Déjala en blanco para no cambiarla"
            hint="Solo si quieres cambiarla"
            autoComplete="off"
            control={control}
            name="password"
            error={errors.password?.message}
            trail={<PasswordToggle visible={showPassword} onToggle={onTogglePassword} />}
          />
        </AdminFieldGroup>
      </UserSection>

      <UserSection
        n={2}
        index={1}
        icon={Link2}
        done={accessDone}
        title={t("entityCreatorAccessTitle")}
        hint={t("entityCreatorAccessHint")}
      >
        {/* La regeneración rota el enlace compartido por todos los creadores de la entidad. */}
        <div className="um-url" data-ready={displaySlug ? "true" : undefined}>
          <span className="um-url-ico" aria-hidden="true">
            {displaySlug ? <Check className="h-4 w-4" strokeWidth={2.6} /> : <Link2 className="h-4 w-4" strokeWidth={1.9} />}
          </span>
          <div className="um-url-body">
            {displaySlug ? (
              <>
                <p className="um-url-eyebrow">{t("entityCreatorAccessReady")}</p>
                <code aria-live="polite" aria-atomic="true" className="um-url-code">
                  {accessLoginPath(displaySlug)}
                </code>
              </>
            ) : (
              <p className="um-url-pending">Sin URL de acceso asignada.</p>
            )}
          </div>
          {displaySlug && (
            <button
              type="button"
              onClick={() => onCopyUrl(displaySlug)}
              aria-label={t("entityCreatorCopyAccessLink")}
              title={t("entityCreatorCopyAccessLink")}
              className="um-url-copy"
              disabled={busy}
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={generating}
            disabled={generating || busy}
            onClick={onGenerateUrl}
            className="shrink-0"
          >
            <Dices className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
            Regenerar
          </Button>
        </div>
      </UserSection>
    </div>
  );
}
