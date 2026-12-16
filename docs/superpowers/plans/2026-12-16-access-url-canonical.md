# URLs de acceso canónicas por entidad y rol — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sustituir la URL de acceso por usuario por una URL canónica por entidad y rol, compartida por muchos `form_creator`, conservando los modales actuales y validando duplicados.

**Architecture:** La exclusividad se mueve de `users.access_url_id` al par `access_urls(entity_id, role)`. La BD consolida duplicados y añade una restricción única; el servicio expone `ensureAccessUrl` y devuelve `409 access_url_exists`; el frontend deja de bloquear URLs compartidas y muestra el mensaje de validación. La puerta compartida no precarga identidad: cada persona teclea su usuario o correo.

**Tech Stack:** Node.js ESM, Express, PostgreSQL/`pg`, zod, React, Vite, Node built-in `node:test`, ESLint/Oxlint, TypeScript check.

**Spec:** [../specs/2026-12-16-access-url-canonical-design.md](../specs/2026-12-16-access-url-canonical-design.md)

## Global Constraints

- `access_urls` tiene como máximo una fila por `(entity_id, role)`; `entity_id` sigue nullable y PostgreSQL permite varios `NULL`.
- `users.access_url_id` sigue siendo FK nullable **no única**: muchas cuentas `form_creator` apuntan a la misma canónica.
- El vínculo por usuario se conserva para correo de bienvenida, reenvío, reset y auditoría.
- Un `entity_admin` por entidad se mantiene con `users_entity_admin_entity_unique_idx`.
- Crear URL para un par existente no inserta: responde `409` con `details.code === "access_url_exists"`, `details.existingUrl` y `details.isActive`.
- Si la canónica existente está inactiva (`details.isActive === false`), el mensaje lo indica y la reactivación la hace el super_admin; no se añade toggle de entity_admin.
- `Regenerar` rota `slug`/`context` en la misma fila; `Desactivar` conserva vínculos; no hay acción ni endpoint `DELETE`.
- Modales de usuario: se conservan selector y botones Generar/Regenerar; el selector ya no bloquea URLs por estar asignadas.
- Puerta `/a/:slug`: sin prefill desde la URL; la recuperación usa el identificador tecleado; `wrong_door` sigue rechazando rol/entidad distintos.
- Todas las claves nuevas existen en es y en; se retira la clave de bloqueo obsoleta.
- Sin dependencias nuevas. Pruebas focalizadas en secuencial (`--test-concurrency=1`) para evitar agotar memoria en los arneses SSR.
- Puertas: `qa:brand` 0 conflictos (1 congelamiento preexistente) y `qa:routes` 124/2 (baseline).
- Requiere reiniciar backend; el frontend basta recargar.

## Review Focus

- **Duplicados reales por entidad/rol durante la migración:** se conserva la activa con más usuarios, se reasignan las cuentas y queda una sola fila; pin en Task 2 (`access-url-canonical-db.test.js`).
- **Canónica existente pero inactiva:** el `409` incluye `isActive: false` y el modal lo comunica sin crear otra fila; pin en Task 3 (`access-url-assignment.test.js`) y Task 7 (`access-url-shared.test.js`).
- **Segundo `form_creator` seleccionando la misma URL:** no hay 409 de «asignada a otro usuario», no hay `aria-disabled` ni `cursor-not-allowed`; pin en Task 3, Task 6 y Task 7.
- **Puerta compartida sin fuga de identidad:** `data.user` desaparece, no se precarga identificador/correo y `wrong_door` sigue activo; pin en Task 3 y Task 8.
- **Regeneración desde el modal de entidad:** rota en sitio, afecta a todas las cuentas de esa entidad y deja constancia del slug anterior y nuevo; pin en Task 5 y Task 7.

---

## File Map

- `backend/utils/accessUrlCanonical.js` — selección pura de la URL canónica entre duplicadas.
- `backend/repositories/accessUrl.repo.js` — búsqueda por entidad+rol y listado de candidatos duplicados; retira `deleteAccessUrl`.
- `backend/db/migrations/accessUrlCanonical.js` — consolidación idempotente y creación del índice único.
- `backend/config/db.js` — invoca la migración nueva dentro de `migrate()`.
- `backend/db/schema.sql` — refleja `UNIQUE (entity_id, role)`.
- `backend/services/accessUrl.service.js` — `assertAccessUrlFor` sin exclusividad, `ensureAccessUrl`, contexto sin usuario.
- `backend/utils/accessUrlAssignment.js` — se elimina.
- `backend/controllers/admin.controller.js` — crear con `ensureAccessUrl`, regenerar en sitio, retirar borrado.
- `backend/routes/admin.routes.js` — retirar `DELETE`.
- `backend/controllers/entityAdmin.controller.js` — crear con `ensureAccessUrl` y nuevo `regenerate`.
- `backend/routes/entityAdmin.routes.js` — nueva ruta `POST /access-urls/:id/regenerate`.
- `frontend/AIFormBuilder/src/lib/accessUrlAssignment.js` — asignación informativa, sin bloqueo.
- `frontend/AIFormBuilder/src/components/admin/AccessUrlSelect.jsx` — selección permitida y tooltip de compartidas.
- `frontend/AIFormBuilder/src/components/admin/AccessUrlField.jsx` — sin `currentUserId` como bloqueo.
- `frontend/AIFormBuilder/src/lib/roleI18n.js` — claves compartidas/duplicado/regeneración en es/en.
- `frontend/AIFormBuilder/src/pages/admin/Users.jsx` — selector conservado, sin cambios de creación de URL.
- `frontend/AIFormBuilder/src/pages/entity-admin/EntityUsers.jsx` — Generar/Regenerar con `409` y confirmación.
- `frontend/AIFormBuilder/src/pages/admin/AccessUrls.jsx` — crear con validación, sin Eliminar, tabla «Compartida por N».
- `frontend/AIFormBuilder/src/pages/AccessLogin.jsx` — sin prefill ni `expectedRecoveryEmail`.
- `frontend/AIFormBuilder/src/lib/accessDoor.js` — comentario de puerta por rol, no personal.
- `frontend/AIFormBuilder/src/services/index.js` / `index.d.ts` — regeneración de entidad, sin borrado de URL.
- `backend/qa/*` y `frontend/AIFormBuilder/qa/*` — regresions reescritas y nuevas.
- `AGENTS.md` y `frontend/AIFormBuilder/AGENTS.md` — registro del cambio.

---

### Task 1: Helpers de canonicidad y acceso a repositorio

**Files:**
- Create: `backend/utils/accessUrlCanonical.js`
- Modify: `backend/repositories/accessUrl.repo.js`
- Test: `backend/qa/access-url-canonical.test.js`

**Interfaces:**
- Consumes: `query` de `backend/config/db.js` y `mapUrl` ya presente en el repo.
- Produces:
  - `chooseCanonicalUrl(candidates: Array<{ id: string, isActive: boolean, useCount: number, assignedCount: number, createdAt: string | Date }>): candidate | null`.
  - Regla: filtrar activas si las hay; ordenar por `assignedCount` desc, `useCount` desc, `createdAt` asc, `id` asc; devolver el primero.
  - `findAccessUrlByEntityAndRole({ entityId, role }): Promise<Url | null>`.
  - `listDuplicateAccessUrlCandidates(): Promise<Array<{ id, entity_id, role, is_active, use_count, created_at, assigned_count }>>`, solo `entity_id IS NOT NULL`, con `assigned_count` calculado desde `users.access_url_id`.

- [ ] **Step 1: Write the failing pure tests**

En `backend/qa/access-url-canonical.test.js`, importar `chooseCanonicalUrl` y afirmar:
- con activa con 2 usuarios y otra inactiva con 9, gana la activa con 2;
- entre dos activas, gana la de mayor `assignedCount`;
- en empate de asignados, gana la de mayor `useCount`;
- en empate de asignados y usos, gana la de `createdAt` menor;
- `[]` devuelve `null`.

- [ ] **Step 2: Run the tests and verify it fails**

Run: `cd backend && node --test qa/access-url-canonical.test.js`
Expected: FAIL porque `backend/utils/accessUrlCanonical.js` no existe.

- [ ] **Step 3: Implement the pure helper and repo reads**

Crear `chooseCanonicalUrl` con la regla anterior. En `accessUrl.repo.js` añadir `findAccessUrlByEntityAndRole` usando `SELECT ... WHERE u.entity_id = $1 AND u.role = $2` y `listDuplicateAccessUrlCandidates` con un `json_agg` no necesario: columnas escalares y subconsulta `COUNT(*)::int AS assigned_count`. No tocar `createAccessUrl` ni `updateAccessUrl`.

- [ ] **Step 4: Add repo source-contract assertions**

En el mismo test, leer el repo como texto y afirmar que contiene `findAccessUrlByEntityAndRole`, `listDuplicateAccessUrlCandidates`, `assigned_count` y `u.entity_id = $1 AND u.role = $2`. Afirmar que **no** contiene `export async function deleteAccessUrl`.

- [ ] **Step 5: Run the tests and verify they pass**

Run: `cd backend && node --test qa/access-url-canonical.test.js`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add backend/utils/accessUrlCanonical.js backend/repositories/accessUrl.repo.js backend/qa/access-url-canonical.test.js
git commit -m "feat(back): add canonical URL helpers"
```

---

### Task 2: Migración de consolidación y restricción única

**Files:**
- Create: `backend/db/migrations/accessUrlCanonical.js`
- Create: `backend/qa/access-url-canonical-db.test.js`
- Modify: `backend/config/db.js`
- Modify: `backend/db/schema.sql`
- Modify: `backend/package.json`

**Interfaces:**
- Consumes: `listDuplicateAccessUrlCandidates()` y `chooseCanonicalUrl()` de Task 1; `query` de `backend/config/db.js`.
- Produces:
  - `applyAccessUrlCanonicalMigration(): Promise<void>`.
  - La migración agrupa candidatos por `entity_id` + `role`, elige la canónica, ejecuta `UPDATE users SET access_url_id = $canon WHERE access_url_id = ANY($fromIds)`, elimina las filas redundantes y crea `UNIQUE (entity_id, role)` de forma idempotente.
  - Se invoca una sola vez desde `migrate()` después de crear `access_urls` y `users.access_url_id`.

- [ ] **Step 1: Write the failing DB integration test**

`backend/qa/access-url-canonical-db.test.js` debe:
- exigir `ACCESS_URL_TEST_DATABASE_URL`, verificar que el nombre termina en `_test` y que no es igual a `DATABASE_URL`;
- fijar `process.env.DATABASE_URL` a esa URL antes de importar dinámicamente `config/db.js`;
- crear dos entidades desechables, para una de ellas dos URLs `form_creator` (una activa con 2 usuarios, otra más usada pero con 1 usuario) y dos usuarios apuntando a la activa;
- ejecutar `applyAccessUrlCanonicalMigration()` y afirmar: queda **una** URL para ese par, es la activa con 2 usuarios, ambos usuarios apuntan a ella, la otra fila desaparece, y una segunda ejecución no cambia nada;
- afirmar que inserts de un segundo par `form_creator` para la misma entidad fallan con `23505`;
- limpiar solo esos fixtures.

- [ ] **Step 2: Run the test and verify it fails**

Run: `cd backend && ACCESS_URL_TEST_DATABASE_URL=... node --test qa/access-url-canonical-db.test.js`
Expected: FAIL porque el módulo de migración no existe. Sin la variable, el test debe fallar con mensaje explícito.

- [ ] **Step 3: Implement the migration module**

Crear `applyAccessUrlCanonicalMigration()` usando el helper y el repo de Task 1. Usar una sola transacción para `UPDATE`, `DELETE` y `CREATE UNIQUE INDEX IF NOT EXISTS access_urls_entity_role_unique_idx ON access_urls (entity_id, role)`. Registrar el índice también en `backend/db/schema.sql`. Llamar a la migración desde `migrate()` justo después de la creación de `users.access_url_id`.

- [ ] **Step 4: Add the test script**

Añadir en `backend/package.json`: `"test:access-url-canonical-db": "node --test qa/access-url-canonical-db.test.js"`. No añadir dependencias.

- [ ] **Step 5: Run the test and verify it passes**

Run: `cd backend && npm run test:access-url-canonical-db`
Expected: PASS con el fixture limpio y la segunda ejecución idempotente.

- [ ] **Step 6: Commit**

```bash
git add backend/db/migrations/accessUrlCanonical.js backend/qa/access-url-canonical-db.test.js backend/config/db.js backend/db/schema.sql backend/package.json
git commit -m "feat(back): consolidate canonical access URLs"
```

---

### Task 3: Servicio: compartir, `ensureAccessUrl` y contexto sin usuario

**Files:**
- Modify: `backend/services/accessUrl.service.js`
- Delete: `backend/utils/accessUrlAssignment.js`
- Rewrite: `backend/qa/access-url-assignment.test.js`

**Interfaces:**
- Consumes: `findAccessUrlByEntityAndRole()` de Task 1; `createAccessUrl`, `findAccessUrlById` del repo; `ApiError`; `randomAccessSlug`, `sealAccessContext`; `entityRepo.findEntityById`.
- Produces:
  - `assertAccessUrlFor({ accessUrlId, entityId, role, excludeUserId = null })`: misma firma, sin comprobación de `assignedUsers`; mantiene existence/active/role/entity.
  - `ensureAccessUrl({ entityId, role, createdBy }): Promise<{ url, created: boolean }>`. Si existe, lanza `ApiError.conflict("Ya existe una URL de acceso vinculada a esta entidad y rol", { code: "access_url_exists", existingUrl: url, isActive: url.isActive })`; si no, valida entidad activa, crea slug/contexto y devuelve `{ url, created: true }`.
  - `getAccessUrlContext(slug, suppliedContext)`: el objeto `data` ya no contiene la clave `user`.

- [ ] **Step 1: Rewrite the failing backend contract tests**

`backend/qa/access-url-assignment.test.js` debe afirmar ahora:
- `assertAccessUrlFor` no importa ni llama a `hasOtherAssignedUser`/`findUsersByAccessUrlId`;
- una URL con 3 `assignedUsers` pasa la validación cuando coinciden entidad, rol y `isActive`;
- `ensureAccessUrl` con par existente lanza `ApiError` 409 con `details.code === "access_url_exists"`, `details.existingUrl._id` y `details.isActive === false` cuando corresponda;
- `ensureAccessUrl` con par inexistente devuelve `{ url, created: true }` y usa `sealAccessContext`;
- `getAccessUrlContext` no contiene `findUserByAccessUrlId` ni `user:` en el objeto devuelto;
- `backend/utils/accessUrlAssignment.js` ya no existe.

- [ ] **Step 2: Run the tests and verify they fail**

Run: `cd backend && node --test qa/access-url-assignment.test.js`
Expected: FAIL por el helper antiguo y por `ensureAccessUrl` ausente.

- [ ] **Step 3: Implement the service changes**

Sustituir el bloque de exclusividad en `assertAccessUrlFor` por el retorno directo de `url`. Añadir `ensureAccessUrl` con el payload de error exacto. Quitar el bloque `findUserByAccessUrlId` de `getAccessUrlContext`. Eliminar `backend/utils/accessUrlAssignment.js`.

- [ ] **Step 4: Run the tests and verify they pass**

Run: `cd backend && node --test qa/access-url-assignment.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/services/accessUrl.service.js backend/utils/accessUrlAssignment.js backend/qa/access-url-assignment.test.js
git commit -m "feat(back): allow shared canonical access URLs"
```

---

### Task 4: Endpoints del super_admin: crear, regenerar, retirar borrado

**Files:**
- Modify: `backend/controllers/admin.controller.js`
- Modify: `backend/routes/admin.routes.js`
- Test: `backend/qa/admin-access-url-routes.test.js`

**Interfaces:**
- Consumes: `ensureAccessUrl()` de Task 3; `accessUrlRepo.updateAccessUrl`, `findAccessUrlById`, `accessUrlSnapshot`, `auditNow`, `randomAccessSlug`, `sealAccessContext`.
- Produces:
  - `POST /api/admin/access-urls` responde `201 {url}` solo si `created === true`; si no, propaga el 409 de Task 3.
  - `PATCH /api/admin/access-urls/:id` (toggle) sin cambios.
  - `POST /api/admin/access-urls/:id/regenerate` rota en sitio y audita `access_url.regenerate` con slug anterior y `newAccessUrlSlug`.
  - `DELETE /api/admin/access-urls/:id` no existe.

- [ ] **Step 1: Write the failing route-source tests**

`backend/qa/admin-access-url-routes.test.js` debe afirmar leyendo fuentes que:
- `createAccessUrl` llama a `ensureAccessUrl({ ...data, createdBy: req.user._id })`;
- `auditNow(..., "access_url.create", ...)` solo aparece dentro de la rama donde `created` es `true`;
- no existe `export const deleteAccessUrl`;
- `admin.routes.js` no contiene `access-urls/:id"` con método `delete`;
- `regenerateAccessUrl` sigue pasando `newAccessUrlSlug: url.slug` y `...accessUrlSnapshot(current)`.

- [ ] **Step 2: Run the tests and verify they fail**

Run: `cd backend && node --test qa/admin-access-url-routes.test.js`
Expected: FAIL porque el controlador aún usa `buildAccessUrl` y conserva `deleteAccessUrl`.

- [ ] **Step 3: Implement the controller and route changes**

Sustituir `buildAccessUrl` por `ensureAccessUrl` en `createAccessUrl`, condicionar la auditoría a `created`, eliminar `deleteAccessUrl` y su ruta. No tocar `toggle` ni `regenerate` salvo la firma interna necesaria.

- [ ] **Step 4: Run the tests and verify they pass**

Run: `cd backend && node --test qa/admin-access-url-routes.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/controllers/admin.controller.js backend/routes/admin.routes.js backend/qa/admin-access-url-routes.test.js
git commit -m "feat(back): canonical admin access URL endpoints"
```

---

### Task 5: Endpoints del entity_admin: crear canónica y regenerar con scope

**Files:**
- Modify: `backend/controllers/entityAdmin.controller.js`
- Modify: `backend/routes/entityAdmin.routes.js`
- Test: `backend/qa/entity-admin-access-url-routes.test.js`

**Interfaces:**
- Consumes: `ensureAccessUrl()` de Task 3; `requireEntity(req)`; `accessUrlRepo.findAccessUrlById/updateAccessUrl`; `accessUrlSnapshot`, `auditNow`, `randomAccessSlug`, `sealAccessContext`, `ROLES.CREATOR`.
- Produces:
  - `POST /api/entity-admin/access-urls` usa `ensureAccessUrl({ entityId: requireEntity(req), role: ROLES.CREATOR, createdBy: req.user._id })`; propaga el 409 con `existingUrl`.
  - `POST /api/entity-admin/access-urls/:id/regenerate`: carga la URL, exige `url.entityId === entityId` y `url.role === ROLES.CREATOR`, rota `slug`/`context`, reactiva y audita con `scopeEntityId`.
  - El endpoint inexistente debe dar 404/403 por el scope, nunca rotar otra entidad.

- [ ] **Step 1: Write the failing route-source tests**

`backend/qa/entity-admin-access-url-routes.test.js` debe afirmar:
- `createAccessUrl` contiene `ensureAccessUrl` y ya no contiene `randomAccessSlug()` directo;
- la ruta `post("/access-urls/:id/regenerate", entityAdmin.regenerateAccessUrl)` existe;
- `regenerateAccessUrl` contiene `ROLES.CREATOR`, `requireEntity(req)`, comprobación de `current.entityId !== entityId` y `auditNow(..., "access_url.regenerate", ...)` con `newAccessUrlSlug`.

- [ ] **Step 2: Run the tests and verify they fail**

Run: `cd backend && node --test qa/entity-admin-access-url-routes.test.js`
Expected: FAIL porque no existe `regenerateAccessUrl` ni su ruta.

- [ ] **Step 3: Implement both handlers and the route**

Reemplazar el cuerpo de `createAccessUrl` por `ensureAccessUrl`; añadir `regenerateAccessUrl` con scope forzado y auditoría; registrar la ruta. Mantener `listAccessUrls` igual.

- [ ] **Step 4: Run the tests and verify they pass**

Run: `cd backend && node --test qa/entity-admin-access-url-routes.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/controllers/entityAdmin.controller.js backend/routes/entityAdmin.routes.js backend/qa/entity-admin-access-url-routes.test.js
git commit -m "feat(back): canonical creator URL and scoped regeneration"
```

---

### Task 6: Frontend selector e i18n: compartir sin bloqueo

**Files:**
- Modify: `frontend/AIFormBuilder/src/lib/accessUrlAssignment.js`
- Modify: `frontend/AIFormBuilder/src/components/admin/AccessUrlSelect.jsx`
- Modify: `frontend/AIFormBuilder/src/components/admin/AccessUrlField.jsx`
- Modify: `frontend/AIFormBuilder/src/lib/roleI18n.js`
- Rewrite: `frontend/AIFormBuilder/qa/access-url-assignment.test.js`

**Interfaces:**
- Consumes: `assignedUsers` de `AccessUrlSelect`/`listAccessUrls`.
- Produces:
  - `getAssignedUsers(option)` e `isAccessUrlAssigned(option)` se conservan.
  - Nuevo `sharedCount(option): number`.
  - Se retiran `isAccessUrlBlocked`, `assignedUserLabel`, `firstEnabledIndex`, `lastEnabledIndex`, `stepEnabledIndex` de este módulo; el selector navega todas las opciones en orden.
  - Claves `accessUrlShared(count)`, `accessUrlExists`, `accessUrlRegenerateWarn` en es/en; se retira `accessUrlAssignedBlocked`.

- [ ] **Step 1: Rewrite the failing frontend tests**

El test reescrito debe afirmar:
- una URL con 3 `assignedUsers` devuelve `sharedCount === 3` y `isAccessUrlAssigned === true`;
- el módulo ya no exporta `isAccessUrlBlocked` ni las funciones de salto;
- `AccessUrlSelect.jsx` no contiene `cursor-not-allowed`, `aria-disabled`, `accessUrlAssignedBlocked` ni un `return` de bloqueo dentro de `choose`;
- `AccessUrlField.jsx` no declara ni pasa `currentUserId`;
- `roleI18n.js` contiene `accessUrlShared`, `accessUrlExists` y `accessUrlRegenerateWarn` en ambos bloques de idioma y ya no contiene `accessUrlAssignedBlocked`.

- [ ] **Step 2: Run the tests and verify they fail**

Run: `cd frontend/AIFormBuilder && node --test qa/access-url-assignment.test.js`
Expected: FAIL por los exports y cableos antiguos.

- [ ] **Step 3: Implement helper, selector, field e i18n**

Simplificar `accessUrlAssignment.js`; quitar del selector el cálculo `blocked`, el guard en `choose`, el salto de teclado y el `BlackTip` de bloqueo, sustituyéndolo por `rt("accessUrlShared", { count })`. Quitar `currentUserId` de `AccessUrlField` y de sus llamadores en este task solo donde pase por el field. Añadir las tres claves nuevas en es/en.

- [ ] **Step 4: Run the tests and verify they pass**

Run: `cd frontend/AIFormBuilder && node --test qa/access-url-assignment.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/AIFormBuilder/src/lib/accessUrlAssignment.js frontend/AIFormBuilder/src/components/admin/AccessUrlSelect.jsx frontend/AIFormBuilder/src/components/admin/AccessUrlField.jsx frontend/AIFormBuilder/src/lib/roleI18n.js frontend/AIFormBuilder/qa/access-url-assignment.test.js
git commit -m "feat(front): allow selecting shared access URLs"
```

---

### Task 7: Modales y página de URLs: duplicado, regeneración y tabla compartida

**Files:**
- Modify: `frontend/AIFormBuilder/src/pages/admin/Users.jsx`
- Modify: `frontend/AIFormBuilder/src/pages/entity-admin/EntityUsers.jsx`
- Modify: `frontend/AIFormBuilder/src/pages/admin/AccessUrls.jsx`
- Modify: `frontend/AIFormBuilder/src/services/index.js`
- Modify: `frontend/AIFormBuilder/src/services/index.d.ts`
- Test: `frontend/AIFormBuilder/qa/access-url-shared.test.js`

**Interfaces:**
- Consumes: `accessUrlExists` y `accessUrlRegenerateWarn` de Task 6; `entityAdminApi.createAccessUrl()` y el nuevo `regenerateAccessUrl(id)`; `adminApi.regenerateAccessUrl(id)`.
- Produces:
  - `entityAdminApi.regenerateAccessUrl(id): Promise<Url>` apuntando a `POST /entity-admin/access-urls/:id/regenerate`.
  - `adminApi.deleteAccessUrl` eliminado del cliente.
  - Los tres manejadores de `409 access_url_exists` extraen `err.details.existingUrl` y, si `isActive === false`, muestran el mensaje de inactividad.

- [ ] **Step 1: Write the failing UI-contract tests**

`qa/access-url-shared.test.js` debe afirmar leyendo fuentes que:
- `EntityUsers.jsx` contiene `err.details?.code === "access_url_exists"`, usa `details.existingUrl._id` y `details.isActive` y llama a `entityAdminApi.regenerateAccessUrl` en la rama de edición;
- `AccessUrls.jsx` ya no contiene `deleteAccessUrl` ni `Eliminar` como acción de URL y maneja el mismo código de error en `create`;
- `adminApi` ya no expone `deleteAccessUrl`, pero `entityAdminApi` expone `regenerateAccessUrl`;
- `Users.jsx` sigue enviando `accessUrlId` en alta y edición y ya no pasa `currentUserId` al field (si quedara).

- [ ] **Step 2: Run the tests and verify they fail**

Run: `cd frontend/AIFormBuilder && node --test qa/access-url-shared.test.js`
Expected: FAIL por los cableos y el servicio ausentes.

- [ ] **Step 3: Implement modals, page and services**

Ajustar `EntityUsers.jsx`: en `generateUrl`, atrapar el 409, mostrar `rt("accessUrlExists")` (o el mensaje de inactiva) y fijar `accessUrlId` con la URL existente; en `Regenerar`, usar el nuevo endpoint tras confirmación con `rt("accessUrlRegenerateWarn")`. Ajustar `AccessUrls.jsx`: quitar Delete, mostrar el mensaje de duplicado en Crear y cambiar la columna de usuario por `rt("accessUrlShared", { count })`. Quitar `deleteAccessUrl` de `services/index.js`/`.d.ts` y añadir `entityAdminApi.regenerateAccessUrl`.

- [ ] **Step 4: Run the tests and verify they pass**

Run: `cd frontend/AIFormBuilder && node --test qa/access-url-shared.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/AIFormBuilder/src/pages/admin/Users.jsx frontend/AIFormBuilder/src/pages/entity-admin/EntityUsers.jsx frontend/AIFormBuilder/src/pages/admin/AccessUrls.jsx frontend/AIFormBuilder/src/services/index.js frontend/AIFormBuilder/src/services/index.d.ts frontend/AIFormBuilder/qa/access-url-shared.test.js
git commit -m "feat(front): handle canonical URL duplicate and regeneration"
```

---

### Task 8: Puerta compartida sin prefill

**Files:**
- Modify: `frontend/AIFormBuilder/src/pages/AccessLogin.jsx`
- Modify: `frontend/AIFormBuilder/src/lib/accessDoor.js`
- Rewrite: `frontend/AIFormBuilder/qa/new-user-login-identifier.test.js`

**Interfaces:**
- Consumes: `accessApi.resolve(slug, ctx)` sin `data.user`; `RecoveryModal` ya no recibe `expectedRecoveryEmail`.
- Produces: el estado `identifier` arranca vacío y `expectedRecoveryEmail` deja de existir en `AccessLogin`.

- [ ] **Step 1: Rewrite the failing login tests**

El test reescrito debe afirmar:
- `AccessLogin.jsx` no contiene `data.user`, `expectedRecoveryEmail` ni el comentario «puerta personal»;
- `setIdentifier` no se llama desde el resolve de la puerta;
- `RecoveryModal` sigue montado pero sin `expectedRecoveryEmail`;
- `loginLocal(identifier, password, { slug, ctx })` conserva el door;
- `accessDoor.js` documenta la puerta como entidad/rol, no personal.
- Las demás aserciones del archivo sobre alta con `username` y sobre `Activar`/`LocalLogin` se conservan.

- [ ] **Step 2: Run the tests and verify they fail**

Run: `cd frontend/AIFormBuilder && node --test qa/new-user-login-identifier.test.js`
Expected: FAIL por el prefill actual.

- [ ] **Step 3: Implement the login change**

Quitar en `AccessLogin.jsx` el bloque `if (data?.user?.email) {...}`, el estado `expectedRecoveryEmail` y su prop en `RecoveryModal`. Actualizar el comentario de `accessDoor.js`. No tocar `wrong_door` ni el envío de `slug`/`ctx` al login.

- [ ] **Step 4: Run the tests and verify they pass**

Run: `cd frontend/AIFormBuilder && node --test qa/new-user-login-identifier.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/AIFormBuilder/src/pages/AccessLogin.jsx frontend/AIFormBuilder/src/lib/accessDoor.js frontend/AIFormBuilder/qa/new-user-login-identifier.test.js
git commit -m "feat(front): shared door without user prefill"
```

---

### Task 9: Probes, registros y puertas finales

**Files:**
- Modify: `backend/qa/welcome-mail-probe.js`
- Modify: `backend/qa/entity-admin-registration-probe.js`
- Modify: `backend/qa/new-user-username.test.js`
- Modify: `AGENTS.md`
- Modify: `frontend/AIFormBuilder/AGENTS.md`

**Interfaces:**
- Consumes: todos los cambios anteriores.
- Produces: todos los probes usan una URL canónica por entidad/rol; la documentación registra el cambio y el reinicio del backend.

- [ ] **Step 1: Update probes and assertions**

En `welcome-mail-probe.js` y `entity-admin-registration-probe.js`, crear una sola URL por entidad/rol y añadir aserciones de `409 access_url_exists`, regeneración en sitio y regeneración de entidad con scope forzado. En `backend/qa/new-user-username.test.js`, retirar la aserción sobre `getAccessUrlContext.user`.

- [ ] **Step 2: Run focused backend suites**

Run: `cd backend && node --test --test-concurrency=1 qa/access-url-canonical.test.js qa/access-url-assignment.test.js qa/admin-access-url-routes.test.js qa/entity-admin-access-url-routes.test.js qa/new-user-username.test.js`
Expected: PASS. Los probes se ejecutan por separado si requieren BD de prueba.

- [ ] **Step 3: Run focused frontend suites**

Run: `cd frontend/AIFormBuilder && node --test --test-concurrency=1 qa/access-url-assignment.test.js qa/access-url-shared.test.js qa/new-user-login-identifier.test.js qa/set-password-role-interface.test.js`
Expected: PASS.

- [ ] **Step 4: Run static and project gates**

Run desde `frontend/AIFormBuilder`: `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm run qa:brand`, `npm run qa:routes`. Run desde `backend`: `node --check` en los archivos tocados. Expected: `tsc` 0; lint 0 errores (warnings preexistentes permitidos); build 0; `qa:brand` 0 conflictos/1 congelamiento preexistente; `qa:routes` 124/2 baseline.

- [ ] **Step 5: Run the DB migration test**

Run: `cd backend && npm run test:access-url-canonical-db`
Expected: PASS con `ACCESS_URL_TEST_DATABASE_URL` apropiado; sin esa variable, el test se niega a ejecutarse.

- [ ] **Step 6: Record the change**

Añadir una entrada fechada 2026-12-16 en ambos `AGENTS.md` con: modelo canónico, archivos tocados, pruebas, verificación y aviso de **reiniciar backend**. No modificar código de producto en este paso.

- [ ] **Step 7: Commit**

```bash
git add backend/qa/welcome-mail-probe.js backend/qa/entity-admin-registration-probe.js backend/qa/new-user-username.test.js AGENTS.md frontend/AIFormBuilder/AGENTS.md
git commit -m "docs(qa): verify canonical access URL rollout"
```
