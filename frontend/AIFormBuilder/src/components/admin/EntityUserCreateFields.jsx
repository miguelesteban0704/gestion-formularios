import { AtSign, Copy, Dices, Link2, Mail, UserRound, Check } from "lucide-react";
import { useWatch } from "react-hook-form";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { ROLE_LABEL } from "../../lib/roles.js";
import { accessLoginPath } from "../../lib/routes.js";
import { Button } from "../ui/Button.jsx";
import { AccessUrlField } from "./AccessUrlField.jsx";
import { AdminFieldGroup, AdminInput } from "./FormFields.jsx";
import { UserModalHero, UserSection } from "./UserModalKit.jsx";
import "./usermodal.css";

/**
 * Alta de gestor de entidad — mismo lenguaje "Identity Forge" que el alta de
 * usuarios del super admin: cabecera viva (avatar + progreso) y dos secciones
 * con riel. La entidad es fija (la del administrador), así que va como etiqueta
 * en la cabecera y no como campo. La lógica llega por props, igual que antes.
 */
export function EntityUserCreateFields({
  control,
  errors,
  entityId,
  entityName,
  displaySlug,
  accessUrlOptions = [],
  createUrlPending = false,
  generating,
  busy,
  onGenerateUrl,
  onCopyUrl,
}) {
  const { t } = useLanguage();
  const [nameValue, emailValue] = useWatch({ control, name: ["name", "email"] });

  // Si la clave aún no existe, `t` devuelve la propia clave: cae al texto por defecto.
  const tx = (key, fallback) => {
    const v = t(key);
    return !v || v === key ? fallback : v;
  };

  const profileDone =
    String(nameValue || "").trim().length >= 2 && !errors.name && !errors.email && !errors.username;
  const accessDone = !!displaySlug || createUrlPending;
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
          <div className="sm:col-span-2">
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
          </div>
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
              <p className="um-url-pending">
                {createUrlPending
                  ? t("entityCreatorAccessQueued")
                  : t("entityCreatorAccessPending")}
              </p>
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
        <AccessUrlField
          control={control}
          name="accessUrlId"
          entityId={entityId}
          role="form_creator"
          accessUrls={accessUrlOptions}
          label={t("entityCreatorSelectAccessUrl")}
          required={false}
        />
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
            {t("entityCreatorGenerateAccess")}
          </Button>
        </div>
      </UserSection>
    </div>
  );
}
