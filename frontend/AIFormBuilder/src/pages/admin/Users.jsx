import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Activity,
  AtSign,
  Building2,
  ClipboardList,
  KeyRound,
  LayoutGrid,
  Lock,
  Mail,
  Pencil,
  Power,
  PowerOff,
  Send,
  Settings,
  ShieldCheck,
  Trash2,
  UserPlus,
  UserRound,
  UserShield,
  Users as UsersIcon,
} from "lucide-react";
import { adminApi, localAuthApi } from "../../services/index.js";
import { useRoleT } from "../../lib/roleI18n.js";
import { ROLE_I18N_KEY } from "../../lib/roles.js";
import { Pill } from "../../components/admin/AdminTable.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { ChronoSelect } from "../../components/ui/ChronoSelect.jsx";
import { FormModal } from "../../components/ui/Modal.tsx";
import { AppleSpotlight } from "../../components/ui/apple-spotlight";
import { FabSpeedDial } from "../../components/ui/FabSpeedDial";
import { cn } from "../../lib/utils.js";
import {
  AdminPanel,
  SelectField,
  StatTile,
  useConfirm,
  notifySaved,
  notifyDeleted,
  notifyError,
} from "../../components/admin/AdminKit.jsx";
import {
  AdminFieldGroup,
  AdminInput,
  AdminOptionGroup,
} from "../../components/admin/FormFields.jsx";
import { EntitySelectField } from "../../components/admin/EntitySelectField.jsx";
import { AccessUrlField } from "../../components/admin/AccessUrlField.jsx";
import { PasswordToggle } from "../../components/ui/PasswordToggle.jsx";
import { UserModalHero, UserSection } from "../../components/admin/UserModalKit.jsx";
import "../../components/admin/usermodal.css";
import PageHeader from "./PageHeader.jsx";
import {
  applySpotlightQuery,
  IconPill,
  ListSection,
  MetaDot,
  MetaLine,
  RowHeading,
  RowShell,
  Segmented,
  SpotlightTrigger,
  SummaryBar,
  useSpotlightHotkey,
} from "../../components/admin/ListChrome.jsx";
import { useLanguage } from "../../contexts/LanguageContext.jsx";
import { useOfflineGuard } from "../../lib/connectivity.js";

// ─── Zod schemas: una fuente de verdad para validación y tipos ──────────────
// Los campos del backend y del cliente coinciden aquí.
function buildUserSchemas(t) {
  const baseFields = {
    name: z.string().min(2, t("usersValidationNameMin")).max(120, t("usersValidationNameMax")),
    email: z.string().email(t("usersValidationEmailInvalid")).max(254, t("usersValidationEmailMax")),
    username: z.string()
      .regex(/^[a-z0-9_.-]{3,32}$/, t("usersValidationUsernamePattern"))
      .optional()
      .or(z.literal("")),
    password: z.string()
      .min(8, t("usersValidationPasswordMin"))
      .max(128, t("usersValidationPasswordMax"))
      .optional()
      .or(z.literal("")),
  };

  return {
    managedSchema: z.object({
      ...baseFields,
      role: z.enum(["form_creator", "entity_admin"]),
      entityId: z.string().min(1, t("usersValidationEntityRequired")),
      accessUrlId: z.string().optional().or(z.literal("")),
    }),
    superSchema: z.object({
      ...baseFields,
      role: z.string().optional().or(z.literal("")),
      entityId: z.string().optional().or(z.literal("")),
      accessUrlId: z.string().optional().or(z.literal("")),
    }),
  };
}

// Rejilla de las 6 columnas (Nombre | Correo | Rol | Entidad | Estado |
// Acciones). Igual que en Formularios publicados, vive en una sola
// constante: la comparten la cabecera de la lista y cada fila, así si
// cambia un lado, cambian los dos y la alineación no se rompe.
//
// La última columna es `fr` y NO `auto`: la cabecera y las filas son dos
// rejillas independientes, y un track `auto` toma el ancho del contenido de
// cada una (rótulo "Acciones" en la cabecera vs. el botón de acciones en la
// fila), lo que reparte distinto el espacio de los `fr` y desalinea las
// columnas. Con `fr` los tracks dependen solo del contenedor y coinciden.
const USERS_COLS =
  "lg:grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1.15fr)_minmax(0,0.85fr)_minmax(0,0.95fr)_minmax(0,0.65fr)_minmax(0,0.6fr)]";

const TRIGGER_ID = "adm-users-spotlight-trigger";

/** Gestión de usuarios: alta, edición de rol/entidad y baja protegida. */
export default function Users() {
  const rt = useRoleT();
  const { t, language } = useLanguage();
  const { confirm } = useConfirm();
  const { guard } = useOfflineGuard();
  const [users, setUsers] = useState([]);
  const [entities, setEntities] = useState([]);
  const [accessUrls, setAccessUrls] = useState([]);
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [modal, setModal] = useState(null); // {mode:'create'} | {mode:'edit', user}
  const [busy, setBusy] = useState(false);
  const [density, setDensity] = useState("a");
  const [sortBy, setSortBy] = useState("recent");
  const [query, setQuery] = useState("");
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // react-hook-form: un solo estado para todos los campos del modal.
  // Al editar el super_admin se cambia al `superSchema` (sin rol/entidad/URL).
  const editingSuper = modal?.mode === "edit" && modal.user?.role === "super_admin";
  const schemas = useMemo(() => buildUserSchemas(t), [t]);
  const schema = useMemo(
    () => (editingSuper ? schemas.superSchema : schemas.managedSchema),
    [editingSuper, schemas],
  );
  const notifyUsersError = (error) =>
    notifyError(error, { title: rt("userOperationFailed"), badge: rt("errorBadge") });
  const { control, handleSubmit, reset, watch, setValue, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { name: "", email: "", username: "", password: "", role: "form_creator", entityId: "", accessUrlId: "" },
    mode: "onChange",
  });

  // Entidad y rol elegidos en el modal deciden qué URL de acceso se ofrece.
  const roleValue = watch("role");
  const entityValue = watch("entityId");
  const accessUrlValue = watch("accessUrlId");
  const nameValue = watch("name");
  const emailValue = watch("email");

  const load = () =>
    adminApi.users({ role }).then((d) => setUsers(d.users)).catch(notifyUsersError);

  useEffect(() => {
    adminApi.entities({}).then((d) => setEntities(d.entities)).catch(() => {});
    adminApi.accessUrls({}).then((d) => setAccessUrls(d.urls)).catch(() => {});
  }, []);

  // Si la URL elegida deja de corresponder a la entidad/rol actuales, se
  // limpia para no enviar una correlación incoherente.
  useEffect(() => {
    if (!accessUrlValue) return;
    const stillMatches = accessUrls.some(
      (u) => u._id === accessUrlValue && u.role === roleValue && (u.entityId || null) === (entityValue || ""),
    );
    if (!stillMatches) setValue("accessUrlId", "", { shouldValidate: true });
  }, [accessUrlValue, roleValue, entityValue, accessUrls, setValue]);

  // El texto ya no va al servidor: buscar es un salto con ⌘K / Ctrl K
  // sobre lo que está cargado, y el servidor solo decide el rol.
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  useSpotlightHotkey(spotlightOpen, setSpotlightOpen);

  const counts = useMemo(() => {
    const by = { super_admin: 0, entity_admin: 0, form_creator: 0, none: 0 };
    for (const u of users) {
      if (!u.role) by.none += 1;
      else if (by[u.role] !== undefined) by[u.role] += 1;
    }
    return by;
  }, [users]);

  // El estado de la cuenta es un filtro local sobre lo ya cargado (mismo
  // criterio que la columna Estado de la tabla): el servidor solo decide el
  // rol, así que aquí no se vuelve a pedir la lista.
  const statusFiltered = useMemo(() => {
    if (!status) return users;
    return users.filter((u) => (u.isActive !== false ? "active" : "inactive") === status);
  }, [users, status]);

  // El orden por defecto es el del servidor (más recientes primero); el
  // resto son órdenes locales sobre el conjunto ya filtrado por rol y estado.
  const sortedUsers = useMemo(() => {
    const list = [...statusFiltered];
    if (sortBy === "name") list.sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "es"));
    else if (sortBy === "email") list.sort((a, b) => String(a.email || "").localeCompare(String(b.email || ""), "es"));
    return list;
  }, [statusFiltered, sortBy]);

  const openCreate = () => {
    reset({ name: "", email: "", username: "", password: "", role: "form_creator", entityId: "", accessUrlId: "" });
    setModal({ mode: "create" });
  };
  const openEdit = (user) => {
    reset({
      name: user.name || "",
      email: user.email || "",
      username: user.username || "",
      password: "",
      role: user.role || "form_creator",
      entityId: user.entityId || "",
      accessUrlId: user.accessUrlId || "",
    });
    setModal({ mode: "edit", user });
  };

  const submit = async (values) => {
    // Sin URL de acceso para la entidad y el rol elegidos no hay alta: la
    // selección es obligatoria al crear (el backend también la exige).
    if (modal.mode === "create" && !values.accessUrlId) {
      notifyUsersError(new Error(rt("chooseEntityAndRole")));
      return;
    }
    setBusy(true);
    try {
      if (modal.mode === "create") {
        // Verificar conectividad antes de crear usuario (envía correo de bienvenida)
        try {
          await guard("register");
        } catch (err) {
          if (err.offline) {
            notifyUsersError(err);
            return;
          }
          throw err;
        }
        const { mail } = await localAuthApi.register({
          name: values.name,
          email: values.email,
          username: values.username || undefined,
          role: values.role,
          entityId: values.entityId,
          accessUrlId: values.accessUrlId,
        });
        // Sin modal de resultado: el toast de confirmación dice en palabras
        // normales si las credenciales salieron por correo o quedan pendientes.
        notifySaved(rt("userCreatedTitle"), {
          badge: rt("savedBadge"),
          description: mail?.sent
            ? rt("credentialsSentBody", mail?.to || values.email)
            : rt("credentialsNotSentBody", mail?.to || values.email),
        });
        setModal(null);
        load();
        return;
      } else if (editingSuper) {
        // El super_admin no lleva rol, entidad ni URL (enviar `role` haría que
        // el backend lo leyera como una degradación), pero Usuario y
        // Contraseña sí viajan: omitirlos guardaba en silencio sin cambiarlos.
        await adminApi.updateUser(modal.user._id, { name: values.name, username: values.username || undefined, password: values.password || undefined });
        notifySaved(rt("userUpdatedTitle"), { badge: rt("savedBadge") });
      } else {
        await adminApi.updateUser(modal.user._id, {
          name: values.name,
          username: values.username || undefined,
          password: values.password || undefined,
          role: values.role,
          entityId: values.entityId || null,
          accessUrlId: values.accessUrlId || null,
        });
        notifySaved(rt("userUpdatedTitle"), { badge: rt("savedBadge") });
      }
      setModal(null);
      load();
    } catch (err) {
      notifyUsersError(err);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (user) => {
    const ok = await confirm({
      title: rt("usersDeleteTitle", user.name),
      description: rt("usersDeleteDescription"),
      confirmText: rt("usersDeleteConfirm"),
      onConfirm: async () => {
        await adminApi.deleteUser(user._id);
        notifyDeleted(rt("roleAccount"), {
          title: rt("userDeletedTitle"),
          badge: rt("deletedBadge"),
        });
        load();
      },
    });
    if (!ok) return;
  };

  // Activa o desactiva la cuenta. Al desactivarla el backend revoca sus
  // sesiones (no puede volver a entrar hasta reactivarla). El único
  // super_admin está protegido: el backend responde 403.
  const toggleActive = async (user) => {
    const nextActive = user.isActive === false;
    try {
      await adminApi.updateUser(user._id, { isActive: nextActive });
      notifySaved(nextActive ? rt("userActivated") : rt("userDeactivated"), {
        badge: rt("savedBadge"),
      });
      load();
    } catch (err) {
      notifyUsersError(err);
    }
  };

  // Reenvía el correo de bienvenida/activación. La contraseña original no se
  // puede reenviar (está hasheada): el backend firma un token nuevo (variante
  // A) o genera una contraseña temporal nueva (variante B). El envío es
  // best-effort, así que se distinguen éxito y no-entrega.
  const resend = async (user) => {
    try {
      // Verificar conectividad antes de reenviar correo
      try {
        await guard("resend");
      } catch (err) {
        if (err.offline) {
          notifyUsersError(err);
          return;
        }
        throw err;
      }
      const { mail } = await adminApi.resendWelcome(user._id, { language });
      if (mail?.sent) notifySaved(rt("resendSent", user.email), { badge: rt("savedBadge") });
      else notifyUsersError(new Error(rt("resendFailed", user.email)));
    } catch (err) {
      notifyUsersError(err);
    }
  };

  const entityName = (id) => entities.find((e) => e._id === id)?.name || "-";
  const isCreate = modal?.mode === "create";
  // La URL de acceso es obligatoria al crear y cuando cambian rol o entidad
  // (el vínculo anterior deja de corresponder). Editando solo el nombre, se
  // conserva el vínculo existente aunque su URL esté inactiva.
  const original = modal?.mode === "edit" ? modal.user : null;
  const accessUrlRequired =
    isCreate ||
    !original ||
    roleValue !== (original.role || "") ||
    (entityValue || "") !== (original.entityId || "");

  // Textos de las secciones del modal. Si la clave aún no existe en el
  // diccionario, `t` devuelve la propia clave: se cae al texto por defecto.
  const tx = (key, fallback) => {
    const v = t(key);
    return !v || v === key ? fallback : v;
  };
  // Avance del alta, para el medidor de la cabecera y los checks del riel.
  const sec1Done =
    String(nameValue || "").trim().length >= 2 &&
    /^\S+@\S+\.\S+$/.test(String(emailValue || "").trim()) &&
    !errors.name && !errors.email && !errors.username && !errors.password;
  const sec2Done = !editingSuper && !!roleValue && !errors.role;
  const sec3Done = !editingSuper && !!entityValue && !!accessUrlValue && !errors.entityId && !errors.accessUrlId;
  const sectionFlags = editingSuper ? [sec1Done] : [sec1Done, sec2Done, sec3Done];
  const doneCount = sectionFlags.filter(Boolean).length;

  const closeSpotlight = () => {
    setSpotlightOpen(false);
    requestAnimationFrame(() => document.getElementById(TRIGGER_ID)?.focus());
  };

  // Resultados del overlay: nombre, correo, rol y entidad, en el mismo
  // orden que la lista. Al elegir uno se cierra y se hace scroll hasta
  // su fila (ancla `usr-<id>` en UserRow).
  const spotlightResults = sortedUsers.map((u) => ({
    icon: u.role === "super_admin" ? <ShieldCheck /> : u.role === "entity_admin" ? <UserShield /> : <ClipboardList />,
    label: u.name || "-",
    description:
      [u.email, localizedRole(u.role, t, rt), u.entityName || entityName(u.entityId)]
        .filter((v) => v && v !== "-")
        .join(" · ") || "-",
    link: `#usr-${u._id}`,
    keywords: [
      u._id,
      u.email,
      u.username,
      u.role,
      localizedRole(u.role, t, rt),
      u.entityName,
      entityName(u.entityId),
      u.accessUrlSlug,
      u.isActive === false ? t("usersStatusDeactivated") : t("usersStatusActivated"),
    ].filter(Boolean),
  }));

  // La consulta del overlay filtra la tabla en vivo con su misma regla:
  // al escribir solo quedan las coincidencias, y al elegir una se cierra
  // el overlay con el filtro fijado (el chip lo muestra y lo quita).
  const activeQuery = query.trim();
  const filteredUsers = applySpotlightQuery(sortedUsers, spotlightResults, query, (u) => `#usr-${u._id}`);

  // Acciones rápidas del overlay: fijan el filtro de rol y cierran.
  const spotlightShortcuts = [
    { label: rt("visibilityAll"), icon: <LayoutGrid />, onClick: () => { setRole(""); closeSpotlight(); } },
    { label: rt("roleSuper"), icon: <ShieldCheck />, onClick: () => { setRole("super_admin"); closeSpotlight(); } },
    { label: rt("roleEntity"), icon: <UserShield />, onClick: () => { setRole("entity_admin"); closeSpotlight(); } },
    { label: rt("roleCreator"), icon: <ClipboardList />, onClick: () => { setRole("form_creator"); closeSpotlight(); } },
  ];

  const ROLE_OPTIONS = [
    { value: "", label: rt("allRoles"), icon: <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" /> },
    { value: "super_admin", label: t("roleSuper"), icon: <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> },
    { value: "entity_admin", label: t("roleEntity"), icon: <UserShield className="h-3.5 w-3.5" aria-hidden="true" /> },
    { value: "form_creator", label: t("roleCreator"), icon: <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" /> },
  ];
  const selectedRoleLabel = ROLE_OPTIONS.find((option) => option.value === role)?.label || rt("allRoles");
  const roleFilterAccessibleName = `${rt("role")}: ${selectedRoleLabel}`;

  const STATUS_OPTIONS = [
    { id: "", label: rt("allStatuses"), icon: <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" /> },
    { id: "active", label: rt("active"), icon: <Activity className="h-3.5 w-3.5" aria-hidden="true" /> },
    { id: "inactive", label: rt("inactive"), icon: <PowerOff className="h-3.5 w-3.5" aria-hidden="true" /> },
  ];

  // Rótulos de los filtros fijados (resumen + chip), de las mismas opciones
  // que pinta el Segmented para que no haya dos fuentes de verdad.
  const statusLabelOf = (s) => STATUS_OPTIONS.find((o) => o.id === s)?.label || "";
  const filterLabels = [
    ...(role ? [(ROLE_I18N_KEY[role] ? t(ROLE_I18N_KEY[role]) : role)] : []),
    ...(status ? [statusLabelOf(status)] : []),
  ];

  const SORTS = [
    { id: "recent", label: t("usersSortRecent") },
    { id: "name", label: t("usersSortName") },
    { id: "email", label: t("usersSortEmail") },
  ];

  return (
    <div className="animate-page-enter relative mx-auto max-w-7xl px-4 py-8 lg:px-8">
        <PageHeader
          id="users-page-title"
          variant="people"
          eyebrow={rt("users")}
          title={t("usersTitle")}
          description={t("usersDesc")}
          icon={UsersIcon}
        >
          <Button size="md" onClick={openCreate}>
            <UserPlus className="h-4 w-4" strokeWidth={1.7} /> {rt("newUser")}
          </Button>
        </PageHeader>

        <section className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4" aria-label={t("usersSummaryLabel")}>
          <StatTile icon={UsersIcon} label={t("usersCard")} value={users.length} />
          <StatTile icon={ShieldCheck} label={t("roleSuper")} value={counts.super_admin} />
          <StatTile icon={UserShield} label={t("roleEntity")} value={counts.entity_admin} />
          <StatTile icon={ClipboardList} label={t("roleCreator")} value={counts.form_creator} />
        </section>

        {/* z-30: eleva el stacking context del panel para que sus
            controles pinten por encima de la sección de la lista (que va
            después en el DOM). */}
        <div className="relative z-30 mt-6">
          <AdminPanel className="p-5 sm:p-6">
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(12rem,0.8fr)_minmax(0,1.1fr)] lg:items-end">
              <div className="min-w-0">
                <SpotlightTrigger
                  id={TRIGGER_ID}
                  label={t("usersSearchLabel")}
                  placeholder={activeQuery || t("usersSearchPlaceholder")}
                  ariaLabel={t("usersSearchAccounts")}
                  onClick={() => setSpotlightOpen(true)}
                />
              </div>
              <div className="min-w-0">
                <p className="adm-label">{rt("role")}</p>
                <ChronoSelect
                  label=""
                  icon={null}
                  options={ROLE_OPTIONS}
                  value={role}
                  onChange={setRole}
                  ariaLabel={roleFilterAccessibleName}
                  dropdownMinWidth={240}
                />
              </div>
              <div className="min-w-0">
                <p className="adm-label">{rt("status")}</p>
                <Segmented
                  ariaLabel={t("usersFilterStatus")}
                  value={status}
                  onChange={setStatus}
                  options={STATUS_OPTIONS}
                />
              </div>
            </div>
          </AdminPanel>
        </div>

        <SummaryBar icon={UsersIcon} tickKey={`${filteredUsers.length}-${role}-${status}-${activeQuery}`}>
          {activeQuery
            ? t("usersSearchResults", { count: filteredUsers.length, query: activeQuery })
            : filterLabels.length
              ? t("usersFilteredCount", { count: filteredUsers.length, filters: filterLabels.join(" · ") })
              : t("usersCountSummary", { count: users.length })}
        </SummaryBar>

        <ListSection
          title={t("usersListTitle")}
          countText={String(filteredUsers.length)}
          sorts={SORTS}
          sortBy={sortBy}
          onSort={setSortBy}
          density={density}
          onDensity={setDensity}
          chips={[
            ...(activeQuery ? [{ key: "search", label: t("usersSearchChip", { query: activeQuery }), onClear: () => setQuery("") }] : []),
            ...(role ? [{ key: "role", label: ROLE_I18N_KEY[role] ? t(ROLE_I18N_KEY[role]) : role, onClear: () => setRole("") }] : []),
            ...(status ? [{ key: "status", label: statusLabelOf(status), onClear: () => setStatus("") }] : []),
          ]}
          columns={[
            { icon: UserRound, label: t("usersName") },
            { icon: Mail, label: t("usersEmail") },
            { icon: KeyRound, label: rt("role") },
            { icon: Building2, label: rt("entity") },
            { icon: Activity, label: rt("status") },
            { icon: Settings, label: t("usersActions") },
          ]}
          colsClass={USERS_COLS}
          rows={filteredUsers}
          renderRow={(u, i, d) => (
            <UserRow
              key={u._id || i}
              user={u}
              index={i}
              density={d}
              entityName={entityName}
              onEdit={openEdit}
              onDelete={remove}
              onToggleActive={toggleActive}
              onResend={resend}
            />
          )}
          empty={{
            icon: UsersIcon,
            title: rt("noResults"),
            hint: activeQuery ? t("usersTryAnotherTerm") : t("usersTryAnotherRole"),
          }}
        />

      {/* Overlay AppleSpotlight: buscador tipo Spotlight (⌘K / Ctrl K) con
          resultados locales sobre las cuentas y acciones rápidas de rol.
          Lo escrito filtra la tabla en vivo; al elegir un resultado se
          cierra con el filtro fijado y se hace scroll a su fila. */}
      <AppleSpotlight
        isOpen={spotlightOpen}
        handleClose={closeSpotlight}
        shortcuts={spotlightShortcuts}
        results={spotlightResults}
        value={query}
        onQueryChange={setQuery}
        placeholder={t("usersSpotlightPlaceholder")}
        ariaLabel={t("usersSearchAccounts")}
        emptyText={t("usersSpotlightEmpty")}
        emptySubText={t("usersSpotlightEmptySub")}
        onSelect={(item) => {
          closeSpotlight();
          document
            .getElementById((item.link || "").replace(/^#/, ""))
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
        }}
      />

<FormModal
        open={!!modal}
        onClose={() => (busy ? undefined : setModal(null))}
        title={isCreate ? rt("newUser") : t("usersEditUser")}
        description={
          isCreate
            ? t("usersCreateDesc")
            : editingSuper
              ? t("usersEditSuperDesc")
              : t("usersEditDesc")
        }
        size="md"
        closeOnOverlay={!busy}
        closeOnEsc={!busy}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setModal(null)} disabled={busy}>
              {t("usersCancel")}
            </Button>
            <Button type="submit" form="admin-user-form" loading={busy} disabled={busy || (isCreate && !accessUrlValue)}>
              {isCreate ? t("usersCreateAccount") : t("usersSaveChanges")}
            </Button>
          </>
        }
      >
        <form id="admin-user-form" onSubmit={handleSubmit(submit)} className="um-form" noValidate>
          <UserModalHero
            name={nameValue}
            email={emailValue}
            roleLabel={editingSuper ? localizedRole("super_admin", t, rt) : localizedRole(roleValue, t, rt)}
            superAdmin={editingSuper}
            done={doneCount}
            total={sectionFlags.length}
            label={tx("usersFormProgress", "Progreso")}
          />

          <UserSection
            n={1}
            index={0}
            icon={UserRound}
            done={sec1Done}
            title={tx("usersSecIdentity", "Identidad")}
            hint={tx("usersSecIdentityHint", "Quién es y cómo entrará a la plataforma.")}
          >
            <AdminInput
              id="adm-user-name"
              label={t("usersName")}
              icon={UserRound}
              placeholder={t("usersNamePlaceholder")}
              autoComplete="name"
              control={control}
              name="name"
              error={errors.name?.message}
            />

            <AdminInput
              id="adm-user-email"
              label={t("usersEmail")}
              icon={Mail}
              type="email"
              placeholder={t("usersEmailPlaceholder")}
              autoComplete="email"
              disabled={!isCreate}
              control={control}
              name="email"
              error={errors.email?.message}
            />

            {/* El Usuario se muestra también al CREAR: el acceso acepta correo
                o usuario, así que la cuenta debe nacer con uno (si se deja vacío,
                el backend deriva uno del correo). La contraseña, en cambio, solo
                se pide al editar (al crear llega por el correo de bienvenida). */}
            <AdminFieldGroup className="grid-cols-1 sm:grid-cols-2">
              <AdminInput
                id="adm-user-username"
                label={t("usersUsername")}
                hint={t("usersUsernameHint")}
                icon={AtSign}
                placeholder={t("usersUsernamePlaceholder")}
                autoComplete="username"
                control={control}
                name="username"
                error={errors.username?.message}
              />
              {!isCreate && (
                <AdminInput
                  id="adm-user-password"
                  label={t("usersPassword")}
                  icon={Lock}
                  type={showPassword ? "text" : "password"}
                  placeholder={t("usersPasswordPlaceholder")}
                  hint={t("usersPasswordHint")}
                  autoComplete="off"
                  control={control}
                  name="password"
                  error={errors.password?.message}
                  trail={<PasswordToggle visible={showPassword} onToggle={() => setShowPassword((v) => !v)} />}
                />
              )}
            </AdminFieldGroup>
            {!isCreate && (
              <p className="-mt-2 text-xs text-muted">{t("usersBcryptHint")}</p>
            )}
          </UserSection>

          {!editingSuper && (
            <>
              <UserSection
                n={2}
                index={1}
                icon={KeyRound}
                done={sec2Done}
                title={tx("usersSecRole", "Rol")}
                hint={tx("usersSecRoleHint", "Define qué puede hacer dentro de su entidad.")}
              >
                <AdminOptionGroup
                  label={rt("role")}
                  control={control}
                  name="role"
                  required
                  error={errors.role?.message}
                  options={[
                    { value: "form_creator", label: t("roleCreator"), icon: ClipboardList, description: rt("roleCreatorDescription") },
                    { value: "entity_admin", label: t("roleEntity"), icon: UserShield, description: rt("roleEntityDescription") },
                  ]}
                />
              </UserSection>

              <UserSection
                n={3}
                index={2}
                icon={Building2}
                done={sec3Done}
                title={tx("usersSecAccess", "Entidad y acceso")}
                hint={tx("usersSecAccessHint", "A qué entidad pertenece y por qué URL ingresará.")}
              >
                <EntitySelectField
                  control={control}
                  name="entityId"
                  entities={entities}
                  label={rt("entity")}
                  error={errors.entityId?.message}
                />
                <AccessUrlField
                  control={control}
                  name="accessUrlId"
                  entityId={entityValue}
                  role={roleValue}
                  accessUrls={accessUrls}
                  label={rt("accessUrl")}
                  error={errors.accessUrlId?.message}
                  required={accessUrlRequired}
                />
              </UserSection>
            </>
          )}
        </form>
      </FormModal>
    </div>
  );
}

/**
 * Fila-cuenta en las dos densidades del design sheet: avatar + nombre y
 * su meta (ID corto y @usuario o correo) como cabecera, y el resto de
 * columnas alineadas con la cabecera de la lista. El correo y la entidad
 * caen a "-" cuando no existen.
 */
function UserRow({ user, index, density, entityName, onEdit, onDelete, onToggleActive, onResend }) {
  const rt = useRoleT();
  const { t } = useLanguage();
  const shortId = `#${String(user._id || "").slice(0, 6).toUpperCase()}`;
  const active = user.isActive !== false;
  const entity = user.entityName || entityName(user.entityId);

  return (
    <RowShell id={`usr-${user._id || index}`} index={index} density={density}>
      <div className={cn("flex flex-wrap items-center gap-x-5 gap-y-3", USERS_COLS)}>
        <div className="min-w-0 basis-full lg:basis-auto">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[11px] font-bold"
              style={{
                backgroundColor: user.avatarColor ? `${user.avatarColor}22` : "var(--surface-2)",
                color: user.avatarColor || "var(--fg-muted)",
                border: "1px solid var(--border)",
              }}
              aria-hidden="true"
            >
              {String(user.name || "?").trim().charAt(0).toUpperCase()}
            </span>
            <RowHeading>{user.name || "-"}</RowHeading>
          </div>
          <MetaLine>
            <span className="adm-mono" aria-hidden="true">{shortId}</span>
            <MetaDot />
            <span>{user.username ? `@${user.username}` : user.email || "-"}</span>
            {user.accessUrlSlug && (
              <>
                <MetaDot />
                <span className="adm-mono">/a/{user.accessUrlSlug}</span>
              </>
            )}
          </MetaLine>
        </div>

        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-ink">{user.email || "-"}</p>
        </div>

        <div className="min-w-0">
          <Pill tone={user.role === "super_admin" ? "gold" : "brand"} dot>
            {localizedRole(user.role, t, rt)}
          </Pill>
        </div>

        <div className="min-w-0">
          <IconPill icon={Building2} title={rt("entity")}>{entity}</IconPill>
        </div>

        <div className="min-w-0">
          <Pill tone={active ? "green" : "amber"} dot>
            {active ? t("usersStatusActivated") : t("usersStatusDeactivated")}
          </Pill>
        </div>

        <div className="flex basis-full items-center justify-end gap-1 lg:basis-auto lg:justify-start">
          <FabSpeedDial
            label={t("usersActionsOf", { name: user.name || rt("roleAccount") })}
            actions={[
              {
                id: "edit",
                label: t("usersEditLabel", { name: user.name || rt("roleAccount") }),
                icon: <Pencil className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />,
                onClick: () => onEdit(user),
              },
              ...(user.role && user.role !== "super_admin"
                ? [
                    {
                      id: "resend",
                      label: rt("resendEmail"),
                      icon: <Send className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />,
                      onClick: () => onResend(user),
                    },
                  ]
                : []),
              {
                id: "toggle-active",
                label: active ? t("usersDeactivate") : t("usersActivate"),
                icon: active ? (
                  <PowerOff className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
                ) : (
                  <Power className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
                ),
                onClick: () => onToggleActive(user),
              },
              {
                id: "delete",
                label: t("usersDeleteLabel", { name: user.name || rt("roleAccount") }),
                icon: <Trash2 className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />,
                danger: true,
                onClick: () => onDelete(user),
              },
            ]}
          />
        </div>
      </div>
    </RowShell>
  );
}

function localizedRole(value, t, rt) {
  const key = ROLE_I18N_KEY[value];
  return key ? t(key) : value || rt("legacyRole");
}
