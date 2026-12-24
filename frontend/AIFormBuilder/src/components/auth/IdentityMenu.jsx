import { useCallback, useState } from "react";
import { Building2, Link2, Settings, LogOut } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Dropdown, MenuItem } from "../ui/Dropdown.jsx";
import { Avatar } from "../ui/Avatar.jsx";
import { roleVisual } from "../auth/RoleBadge.jsx";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { useRoleT } from "../../lib/roleI18n.js";
import { useAuth } from "../../hooks/useAuth.js";
import { isGuest, isEntityAdmin, isCreator } from "../../lib/roles.js";
import { accessDoorFor } from "../../lib/accessDoor.js";
import { settingsPath } from "../../lib/routes.js";
import "./IdentityMenu.css";

/**
 * Avatar con el anillo del rol. Es la identidad "colapsada" clásica; se
 * conserva exportado por compatibilidad (el menú nuevo usa `IdentityOrb`).
 */
export function RoleAvatar({ user, size = "sm", withStatus = false }) {
  const visual = roleVisual(user?.role, isGuest(user));
  return (
    <span className="identity-avatar">
      <span className="role-avatar" style={{ "--rb-accent": visual.accent }}>
        <Avatar name={user?.name || user?.email} avatarUrl={user?.avatarUrl} size={size} />
      </span>
      {withStatus && <span className="identity-status" aria-hidden="true" />}
    </span>
  );
}

/**
 * Orbe de identidad: avatar dentro del anillo del rol (estilos `idm-*`).
 * `large` es el de la credencial; el normal es el del disparador, que además
 * lleva la insignia del rol acoplada a la esquina.
 */
function IdentityOrb({ user, visual, large = false, dock = false, status = false }) {
  const RoleIcon = visual.Icon;
  return (
    <span className={large ? "idm-orb idm-orb--lg" : "idm-orb"}>
      <span className="idm-orb__ring" aria-hidden="true" />
      <Avatar name={user?.name || user?.email} avatarUrl={user?.avatarUrl} size={large ? "lg" : "md"} />
      {dock && (
        <span className="idm-dock" aria-hidden="true">
          <RoleIcon strokeWidth={2.6} />
        </span>
      )}
      {status && <span className="idm-status" aria-hidden="true" />}
    </span>
  );
}

/**
 * Nombre con el que se identifica la sesión: el **nombre de la cuenta**
 * (`user.name`, p. ej. «Miguel») para todos los roles; cae al correo y, en
 * último término, al nombre de la consola.
 */
function displayNameFor(user, t) {
  return user?.name || user?.email || t("appName");
}

/**
 * Slug de la puerta `/a/<slug>` del rol gestionado, si se recuerda en este
 * navegador. Se muestra como dato SECUNDARIO y discreto: es la forma natural de
 * identificar al entity_admin / form_creator sin exponer su entidad entera.
 */
function doorSlugFor(user) {
  if (!user || (!isEntityAdmin(user) && !isCreator(user))) return null;
  const door = accessDoorFor(user.role);
  return door ? door.split("/").pop() : null;
}

/**
 * Identidad del usuario autenticado — «Credencial viva».
 *
 * El rol mostrado es SIEMPRE el del objeto `user`, que `AuthContext` carga del
 * **realm activo** (`/auth/me`): no se lee un token suelto ni se asume el
 * último rol guardado.
 *
 * Disparador: orbe con el anillo del rol y su insignia acoplada. Menú: una
 * credencial (nombre, correo, rol, entidad y puerta) con un destello
 * holográfico que sigue al cursor, y debajo las acciones. Los estilos son
 * IdentityMenu.css; el color de identidad sale de `--rb-accent`.
 */
export function IdentityMenu({ user }) {
  const navigate = useNavigate();
  const { t, language } = useLanguage();
  const rt = useRoleT();
  const { logout } = useAuth();
  const L = (es, en) => (language === "en" ? en : es);

  const guest = isGuest(user);
  const visual = roleVisual(user?.role, guest);
  const RoleIcon = visual.Icon;
  // La etiqueta corta solo existe para el gestor de formularios (es la más larga).
  const roleLabel = rt(user?.role === "form_creator" ? "roleCreatorShort" : visual.labelKey);
  const slug = doorSlugFor(user);
  const name = displayNameFor(user, t);

  // Estado controlado del menú: el disparador refleja apertura (anillo y fondo)
  // sin que el `Dropdown` tenga que exponer su estado interno.
  const [open, setOpen] = useState(false);
  // Guarda de cierre de sesión: `logout` es asíncrono (audita y navega); evita
  // reentradas si el botón se pulsa dos veces mientras el proceso corre.
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = useCallback(async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  }, [loggingOut, logout]);

  // Inclinación suave de la credencial y foco de luz que siguen al cursor
  // (variables CSS directas en el nodo: sin re-render).
  const tilt = useCallback((e) => {
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    el.style.setProperty("--mx", `${px * 100}%`);
    el.style.setProperty("--my", `${py * 100}%`);
    el.style.setProperty("--rx", `${(px - 0.5) * 8}deg`);
    el.style.setProperty("--ry", `${(0.5 - py) * 6}deg`);
  }, []);
  const untilt = useCallback((e) => {
    const el = e.currentTarget;
    ["--rx", "--ry"].forEach((p) => el.style.setProperty(p, "0deg"));
    el.style.setProperty("--mx", "50%");
    el.style.setProperty("--my", "0%");
  }, []);

  return (
    <Dropdown
      align="right"
      ariaLabel={rt("identity")}
      className="idm-panel"
      open={open}
      onOpenChange={setOpen}
      trigger={
        <button
          type="button"
          className="idm-trigger"
          data-open={open}
          style={{ "--rb-accent": visual.accent }}
          aria-label={`${name}, ${roleLabel}`}
        >
          <IdentityOrb user={user} visual={visual} dock />
        </button>
      }
    >
      <div className="idm-sheet" style={{ "--rb-accent": visual.accent }}>
        {/* Credencial: nombre, correo, rol, entidad y puerta de acceso */}
        <div className="idm-card" onPointerMove={tilt} onPointerLeave={untilt}>
          <div className="idm-card__top">
            <span className="idm-role">
              <span className="idm-role__gem" aria-hidden="true">
                <RoleIcon strokeWidth={2.4} />
              </span>
              {roleLabel}
            </span>
            <span className="idm-live">
              <i aria-hidden="true" />
              {L("Sesión activa", "Active session")}
            </span>
          </div>

          <div className="idm-card__id">
            <IdentityOrb user={user} visual={visual} large status />
            <div className="idm-card__text">
              <p className="idm-name">{name}</p>
              {user?.email && <p className="idm-mail">{user.email}</p>}
            </div>
          </div>

          {(user?.entity?.name || slug) && (
            <dl className="idm-fields">
              {user?.entity?.name && (
                <div className="idm-field">
                  <span className="idm-field__icon" aria-hidden="true">
                    <Building2 />
                  </span>
                  <div>
                    <dt>{L("Entidad", "Entity")}</dt>
                    <dd>{user.entity.name}</dd>
                  </div>
                </div>
              )}
              {slug && (
                <div className="idm-field">
                  <span className="idm-field__icon" aria-hidden="true">
                    <Link2 />
                  </span>
                  <div>
                    <dt>{L("Acceso", "Access")}</dt>
                    <dd className="idm-mono">/a/{slug}</dd>
                  </div>
                </div>
              )}
            </dl>
          )}
        </div>

        <div className="idm-actions">
          {/* «Ajustes» solo para quien conserva la página de configuración:
              el gestor de entidad y el gestor de formularios ya no la tienen. */}
          {!isEntityAdmin(user) && !isCreator(user) && (
            <MenuItem
              icon={Settings}
              description={t("settingsDesc")}
              onClick={() => navigate(settingsPath(language, user?.entity?.code))}
              className="idm-item idm-item--go"
            >
              {t("settings")}
            </MenuItem>
          )}
          <MenuItem
            icon={LogOut}
            danger
            disabled={loggingOut}
            onClick={handleLogout}
            className="idm-item idm-item--out"
          >
            {t("logOut")}
          </MenuItem>
        </div>
      </div>
    </Dropdown>
  );
}
