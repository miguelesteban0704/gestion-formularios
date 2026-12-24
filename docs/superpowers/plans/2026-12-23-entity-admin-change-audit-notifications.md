# Entity Admin Change Audit Notifications Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persist and audit entity-admin changes only at explicit commit points, notify active superadmins, and open the exact audit detail from the notification bell.

**Architecture:** Reuse `notifications` with a nullable `audit_log_id`, and create eligible notifications from the audit write using the same PostgreSQL transaction as the data mutation. Replace builder autosave with an explicit save flow, defer new access-URL creation until manager creation, and route audit notifications through a protected log-by-ID endpoint to the existing detail modal.

**Tech Stack:** Node.js ESM, Express, PostgreSQL, React 19, React Router, Vite, `node:test`.

**Spec:** [2026-12-23-entity-admin-change-audit-notifications-design.md](../specs/2026-12-23-entity-admin-change-audit-notifications-design.md)

## Global Constraints

- El builder deja de guardar automáticamente. Los cambios del formulario se mantienen en el estado local hasta pulsar **Guardar**.
- El botón existente que inicia la creación de un formulario sigue creando el borrador inicial. Sus ediciones posteriores requieren **Guardar**.
- **Publicar** con cambios pendientes guarda primero el borrador y después publica.
- Los destinatarios son todos los superadmins activos.
- Cada log elegible produce una notificación por destinatario. La pareja `(user_id, audit_log_id)` es idempotente.
- La escritura de un cambio confirmado, su log y las notificaciones dirigidas a superadmins se realiza en una transacción PostgreSQL.
- Las notificaciones nuevas de Auditoría dejan `form_id` en `NULL`.
- Se excluyen inicios de sesión, revocaciones de sesión y eventos automáticos de correo.
- En «Nuevo gestor», la URL nueva se crea/asigna al enviar **Crear**; el enlace se muestra tras el éxito.

## Review Focus

- Ediciones realizadas mientras **Guardar** está en curso no deben quedar marcadas como guardadas si son posteriores al snapshot enviado. Test: `builder-manual-save.test.js` conserva el estado dirty tras una respuesta tardía.
- Salir del builder con cambios pendientes debe guardar o descartar explícitamente, sin una escritura oculta. Test: `builder-manual-save.test.js` cubre ambas opciones.
- Una carrera al crear la URL canónica no debe dejar URL huérfana ni duplicar la URL por entidad/rol. Test: `entity-admin-audit-notifications.test.js` cubre alta fallida y canonical ya existente.
- Reintentos no deben duplicar notificaciones; varios superadmins activos reciben una, los inactivos no, y los eventos excluidos no notifican. Test: `audit-notifications.test.js`.
- Un enlace obsoleto o un log purgado no debe abrir un detalle equivocado ni romper Auditoría. Test: `audit-notification-navigation.test.js` y `admin-audit-detail.test.js`.

---

## File Map

- `backend/config/db.js`, `backend/db/schema.sql`: DDL idempotente para enlazar notificaciones con logs y permitir transacciones.
- `backend/utils/auditNotificationPolicy.js` (nuevo): allowlist pura por rol y acción.
- `backend/repositories/audit.repo.js`, `backend/repositories/notification.repo.js`, `backend/middleware/rbac.js`: log con ID retornado y creación/listado de notificaciones enlazadas.
- `backend/repositories/user.repo.js`, `backend/repositories/accessUrl.repo.js`, `backend/services/accessUrl.service.js`, `backend/controllers/entityAdmin.controller.js`: commits atómicos de cuentas y URLs.
- `backend/repositories/form.repo.js`, `backend/services/form.service.js`, `backend/controllers/form.controller.js`: commits y auditoría de todas las mutaciones de formularios.
- `frontend/AIFormBuilder/src/pages/Builder.jsx`, `src/contexts/LanguageContext.jsx`: guardado manual y textos es/en.
- `frontend/AIFormBuilder/src/components/admin/EntityUserCreateFields.jsx`, `src/pages/entity-admin/EntityUsers.jsx`: URL diferida hasta confirmar el alta.
- `backend/controllers/admin.controller.js`, `backend/routes/admin.routes.js`, `frontend/AIFormBuilder/src/services/index.js`, `src/components/notifications/NotificationBell.jsx`, `src/pages/admin/Audit.jsx`, `src/lib/auditFormat.js`, `src/lib/roleI18n.js`: carga, rotulado localizado y apertura directa del log enlazado.
- `AGENTS.md`, `frontend/AIFormBuilder/AGENTS.md`: registro de implementación y verificación.

## Task 1: Add transactional audit-notification persistence

**Files:**
- Create: `backend/utils/auditNotificationPolicy.js`
- Modify: `backend/config/db.js`, `backend/db/schema.sql`
- Modify: `backend/repositories/audit.repo.js`, `backend/repositories/notification.repo.js`, `backend/middleware/rbac.js`
- Test: `backend/qa/audit-notification-policy.test.js`, `backend/qa/audit-notifications.test.js`

**Interfaces:**
- Produces: `shouldNotifyEntityAdminAction(actorRole, action) -> boolean`.
- Produces: `query(text, params = [], client = pool) -> { rows }`; existing two-argument callers remain unchanged.
- Produces: `writeAudit(input, { client } = {}) -> Promise<AuditLog>`; returns the inserted log, including `_id`.
- Produces: `notificationRepo.createAuditNotifications({ auditLogId, client })`; inserts one row per active superadmin with `ON CONFLICT (user_id, audit_log_id) DO NOTHING`.
- Produces: `auditNow(req, action, details, { client, ip, userAgent } = {}) -> Promise<AuditLog>`; when given a transaction client it propagates errors so the enclosing transaction can roll back.
- Existing `createFormCreatedNotification(userId, form)` accepts an optional transaction `client`, preserving its current owner notification while the form is created.
- `listNotifications(userId)` adds nullable `auditLogId` and a nested `auditLog` containing `_id`, `action`, `entityType`, `entityId`, `details`, and `createdAt`. Existing notification fields and form-based rows remain intact.

- [ ] **Step 1: Write failing policy and repository tests**

Test `shouldNotifyEntityAdminAction` for `entity_admin` data actions in forms, users, and access URLs; reject other roles, auth/session actions, and email automation actions. Test that audit notifications are linked by log ID, idempotent per recipient, and never include credential fields.

- [ ] **Step 2: Run tests and verify the expected failures**

Run from `backend`: `node --test qa/audit-notification-policy.test.js qa/audit-notifications.test.js`

Expected: FAIL because the policy and linked notification behavior do not exist.

- [ ] **Step 3: Add schema and transactional persistence**

Add nullable `notifications.audit_log_id REFERENCES audit_logs(id) ON DELETE CASCADE` and a unique index on `(user_id, audit_log_id)` in both the idempotent runtime DDL and canonical schema. Keep `form_id` unique and null for audit notifications. Add the client-aware query and audit/notification interfaces above; select recipients with `role = 'super_admin'`, `is_active = true`, and `deleted_at IS NULL`.

- [ ] **Step 4: Run backend tests**

Run: `node --test qa/audit-notification-policy.test.js qa/audit-notifications.test.js`

Expected: PASS, including exclusions, idempotence, and existing notification shape.

- [ ] **Step 5: Commit**

```text
feat: link audit logs to admin notifications
```

## Task 2: Make entity-admin user and access-URL changes atomic

**Files:**
- Modify: `backend/repositories/user.repo.js`, `backend/repositories/accessUrl.repo.js`
- Modify: `backend/services/accessUrl.service.js`, `backend/controllers/entityAdmin.controller.js`
- Test: `backend/qa/entity-admin-audit-notifications.test.js`
- Regression: `backend/qa/entity-admin-access-url-routes.test.js`, `backend/qa/access-url-assignment.test.js`

**Interfaces:**
- Repository mutations that participate in a transaction accept a trailing `client` argument and pass it to `query`.
- `ensureAccessUrl({ entityId, role, createdBy }, client)` creates the canonical URL using that transaction. On an `access_url_exists` race, `createUser` may reuse the returned existing URL only if it is active and matches the entity and role.
- `createUser` accepts either an existing `accessUrlId` or no ID (create/resolve the canonical URL on submit), and returns `{ user, accessUrl, mail }`.
- User/URL mutations pass the same transaction client to their repository writes and `auditNow`.

- [ ] **Step 1: Write failing commit-boundary tests**

Test that a submitted user creation with no selected URL creates/resolves the URL and user together; a failed user insert rolls back a newly created URL; selecting an existing URL does not create a second URL or `access_url.create` log; successful user update/delete and URL regeneration produce linked notifications; mail and session audit events do not.

- [ ] **Step 2: Run tests and verify the expected failures**

Run from `backend`: `node --test qa/entity-admin-audit-notifications.test.js qa/entity-admin-access-url-routes.test.js qa/access-url-assignment.test.js`

Expected: FAIL on missing transaction propagation and premature URL creation behavior.

- [ ] **Step 3: Implement transaction-aware user/URL commits**

Pass the optional client through the listed repositories and URL service. Wrap create/update/delete user and create/regenerate URL data changes plus eligible audit writes in `withTransaction`. For user creation, create or resolve the URL inside the same transaction, then create the user and write `user.create`; if the URL was newly created, also write `access_url.create`. On a canonical-URL race, reuse only an active URL matching the entity and role. Keep welcome-mail delivery after commit and keep its existing audit event excluded from notification policy.

- [ ] **Step 4: Run backend regressions**

Run: `node --test qa/entity-admin-audit-notifications.test.js qa/entity-admin-access-url-routes.test.js qa/access-url-assignment.test.js`

Expected: PASS; existing role/entity URL validation and shared-canonical behavior remain intact.

- [ ] **Step 5: Commit**

```text
feat: commit entity user and access url changes atomically
```

## Task 3: Audit every confirmed form mutation

**Files:**
- Modify: `backend/repositories/form.repo.js`, `backend/services/form.service.js`, `backend/controllers/form.controller.js`
- Test: `backend/qa/form-audit-notifications.test.js`

**Interfaces:**
- Form repository mutations accept a trailing transaction `client`.
- `form.service` mutation methods use `withTransaction` for data changes and call `auditNow(..., { client })` before commit.
- Use explicit actions: existing `form.create`, `form.create_from_template`, `form.update`, and `form.visibility.changed`; add `form.publish` (with `published` state in details), `form.duplicate`, `form.delete`, `form.logo.update`, and `form.logo.delete`.
- Emit realtime/stat events only after the transaction commits.

- [ ] **Step 1: Write failing mutation coverage**

Test create/template, update, visibility, publish/unpublish, duplicate, delete, and logo mutations for one audit/notification per successful action; test that validation errors and no-op visibility changes do not notify. Test that a failed transaction leaves neither the data change nor its log/notification.

- [ ] **Step 2: Run tests and verify the expected failures**

Run from `backend`: `node --test qa/form-audit-notifications.test.js`

Expected: FAIL for missing mutation audit events and transaction boundaries.

- [ ] **Step 3: Add transaction-aware audit coverage**

Pass the transaction client to form repository methods and write the audit event before commit. Preserve the pre-delete form snapshot. For logo file operations, remove a newly written file if the database transaction fails; delete the old file only after successful commit.

- [ ] **Step 4: Run form regressions**

Run: `node --test qa/form-audit-notifications.test.js qa/form-visibility-counts.test.js qa/entity-shared-form-access.test.js`

Expected: PASS; permissions, visibility constraints, and stats emissions remain unchanged.

- [ ] **Step 5: Commit**

```text
feat: audit confirmed form mutations
```

## Task 4: Replace builder autosave with explicit Save

**Files:**
- Modify: `frontend/AIFormBuilder/src/pages/Builder.jsx`, `frontend/AIFormBuilder/src/contexts/LanguageContext.jsx`
- Test: `frontend/AIFormBuilder/qa/builder-manual-save.test.js`
- Regression: `frontend/AIFormBuilder/qa/builder-form-creation.test.js`, `frontend/AIFormBuilder/qa/builder-cancel-new-form.test.js`

**Interfaces:**
- The Save handler submits one snapshot containing the existing form fields (`title`, `description`, `theme`, `questions`, `settings`) through `formApi.update`.
- The editor retains local edits after a failed request and stays dirty if the current draft changed after the submitted snapshot.
- Publishing with pending edits awaits Save before calling `formApi.publish`.

- [ ] **Step 1: Write failing builder behavior tests**

Test that editing does not call `formApi.update` until **Guardar**; successful Save clears dirty state only for the submitted snapshot; failed Save preserves the draft and dirty state; leaving prompts Save/Discard; Publish saves pending changes before publishing; and create-from-dashboard still creates the initial blank draft.

- [ ] **Step 2: Run tests and verify the expected failures**

Run from `frontend/AIFormBuilder`: `node --test qa/builder-manual-save.test.js qa/builder-form-creation.test.js qa/builder-cancel-new-form.test.js`

Expected: FAIL because the editor currently autosaves.

- [ ] **Step 3: Implement manual save**

Remove the debounced update effect and add the localized header Save action. Keep dirty/saving/saved state tied to explicit requests, prevent an older in-flight save from marking newer edits clean, add the Save/Discard exit confirmation, and sequence Publish after a successful save when dirty.

- [ ] **Step 4: Run frontend regressions**

Run: `node --test qa/builder-manual-save.test.js qa/builder-form-creation.test.js qa/builder-cancel-new-form.test.js qa/builder-header-button-clearance.test.js`

Expected: PASS; existing create, cancel, and header behavior remains intact.

- [ ] **Step 5: Commit**

```text
feat: require explicit saves in form builder
```

## Task 5: Defer new access-URL creation in the manager modal

**Files:**
- Modify: `frontend/AIFormBuilder/src/components/admin/EntityUserCreateFields.jsx`
- Modify: `frontend/AIFormBuilder/src/pages/entity-admin/EntityUsers.jsx`, `frontend/AIFormBuilder/src/contexts/LanguageContext.jsx`
- Test: `frontend/AIFormBuilder/qa/entity-user-create-url-deferred.test.js`
- Regression: `frontend/AIFormBuilder/qa/entity-user-create-modal.test.js`

**Interfaces:**
- The Generate action changes local pending state only; it makes no `entityAdminApi.createAccessUrl` request.
- The Create submit sends the existing selected `accessUrlId`, or omits it to let the backend create/resolve the canonical URL in the transaction.
- After success, the refreshed user row exposes the committed access link; a failed create leaves no generated URL behind.

- [ ] **Step 1: Write failing modal-flow tests**

Test that opening the modal and pressing Generate makes no API request, existing canonical URL selection remains available, Create submits the staged intent, and the generated link is shown only after successful account creation.

- [ ] **Step 2: Run tests and verify the expected failures**

Run from `frontend/AIFormBuilder`: `node --test qa/entity-user-create-url-deferred.test.js qa/entity-user-create-modal.test.js`

Expected: FAIL because Generate currently calls the mutating URL endpoint.

- [ ] **Step 3: Implement deferred URL selection**

Replace the immediate URL API call with local intent state and localized explanatory copy. Keep URL regeneration for an existing URL as its own confirmed action. On successful user creation, use the returned/refreshed URL data; on failure, preserve the form and create no URL.

- [ ] **Step 4: Run modal regressions**

Run: `node --test qa/entity-user-create-url-deferred.test.js qa/entity-user-create-modal.test.js qa/access-url-assignment.test.js`

Expected: PASS in Spanish and English; existing selection and copy behavior remain valid.

- [ ] **Step 5: Commit**

```text
feat: defer manager access url until create
```

## Task 6: Open the exact audit log from the notification bell

**Files:**
- Modify: `backend/repositories/audit.repo.js`, `backend/controllers/admin.controller.js`, `backend/routes/admin.routes.js`
- Modify: `frontend/AIFormBuilder/src/services/index.js`
- Modify: `frontend/AIFormBuilder/src/components/notifications/NotificationBell.jsx`, `frontend/AIFormBuilder/src/pages/admin/Audit.jsx`, `frontend/AIFormBuilder/src/lib/auditFormat.js`, `frontend/AIFormBuilder/src/lib/roleI18n.js`
- Modify: `AGENTS.md`, `frontend/AIFormBuilder/AGENTS.md`
- Test: `backend/qa/admin-audit-detail.test.js`, `frontend/AIFormBuilder/qa/audit-notification-navigation.test.js`
- Regression: `frontend/AIFormBuilder/qa/audit-detail-target.test.js`, `backend/qa/audit-filter.test.js`

**Interfaces:**
- Backend: `auditRepo.getAuditLogById(id) -> Promise<AuditLog | null>`, exposed as `GET /admin/audit/:id` after the more specific retention routes.
- Frontend: `adminApi.auditLog(id) -> Promise<AuditLog>` calls the protected endpoint.
- Notification rows with `auditLogId` use the embedded audit action/target to render localized text; clicking marks read and navigates to the localized Auditoría path with `?logId=<id>`.

- [ ] **Step 1: Write failing direct-detail and navigation tests**

Test role-protected fetch by ID, 404 for missing/purged logs, notification list mapping of `auditLogId`, exact-ID navigation, localized action/target in Spanish and English, opening the existing detail modal from `logId` even when the row is outside the current list, and clearing `logId` when the modal closes. Verify existing form/security notification destinations are unchanged.

- [ ] **Step 2: Run tests and verify the expected failures**

Run from `backend`: `node --test qa/admin-audit-detail.test.js qa/audit-filter.test.js`

Run from `frontend/AIFormBuilder`: `node --test qa/audit-notification-navigation.test.js qa/audit-detail-target.test.js`

Expected: FAIL because neither the detail endpoint nor audit-linked navigation exists.

- [ ] **Step 3: Implement the direct-detail flow**

Add the protected repository/controller/route lookup and API wrapper. Add localized action labels for any new form audit actions to `auditFormat.js`/`roleI18n.js`. Update the bell to format linked audit events with the existing localized audit helpers and navigate by log ID. Update Auditoría to fetch that ID independently of its list filters, open the existing modal, clear the query on close, and show a localized unavailable state if the log no longer exists.

- [ ] **Step 4: Run backend and frontend regressions**

Run backend: `node --test qa/admin-audit-detail.test.js qa/audit-filter.test.js`

Run frontend: `node --test qa/audit-notification-navigation.test.js qa/audit-detail-target.test.js qa/notification-bell-opaque.test.js`

Expected: PASS; existing notification types and detail presentation remain unchanged.

- [ ] **Step 5: Run project validation**

Run from `frontend/AIFormBuilder`: `npm run typecheck`, `npm run lint`, and `npm run build`.

Expected: typecheck and lint exit 0; build succeeds (existing baseline warnings may remain).

- [ ] **Step 6: Update the project change logs**

Add a concise implementation and verification entry to root `AGENTS.md` and `frontend/AIFormBuilder/AGENTS.md`; identify any baseline failures by name and record the applicable restart/rollout requirement.

- [ ] **Step 7: Commit**

```text
feat: open audit details from admin notifications
```
