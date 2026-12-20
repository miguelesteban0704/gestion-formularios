# URLs de acceso canónicas por entidad y rol — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sustituir las URLs por usuario por una URL canónica bajo demanda por entidad y rol, compartida por muchos `form_creator`, sin permitir más de un `entity_admin` por entidad.

**Architecture:** La exclusividad se mueve de `users.access_url_id` al par `access_urls(entity_id, role)`, y la primera URL se crea bajo demanda. Una migración transaccional consolida duplicados antes de añadir la restricción única; el repositorio inserta con `ON CONFLICT (entity_id, role) DO NOTHING`, así una carrera devuelve `409 access_url_exists` con la canónica en lugar de fallar o duplicar. `users.access_url_id` sigue siendo el vínculo por cuenta para correo, recovery y auditoría; la puerta deja de precargar la identidad.

**Tech Stack:** Node.js ESM, Express, PostgreSQL/`pg`, zod, React, Vite, Node built-in `node:test`, ESLint/Oxlint, TypeScript check.

**Spec:** [../specs/2026-12-16-access-url-canonical-design.md](../specs/2026-12-16-access-url-canonical-design.md)

## Global Constraints

- La primera URL de cada entidad se crea bajo demanda; después existe como máximo una fila por `(entity_id, role)` para `entity_id IS NOT NULL`. PostgreSQL permite varias filas sintéticas con `entity_id NULL`.
- `users.access_url_id` sigue siendo FK nullable **no única**: muchas cuentas `form_creator` apuntan a la misma canónica.
- El vínculo por usuario se conserva para correo de bienvenida, reenvío, reset y auditoría.
- Un `entity_admin` por entidad se mantiene con `users_entity_admin_entity_unique_idx`.
- La migración consolida filas duplicadas y reasigna usuarios dentro de una transacción que bloquea escrituras concurrentes a `access_urls` y `users`.
- Crear URL para un par existente no inserta: responde `409` con `details.code === "access_url_exists"`, `details.existingUrl` y `details.isActive`.
- Dos primeras creaciones concurrentes del mismo par producen una URL: una petición crea y la otra recupera la canónica como `409`; otros errores de integridad no se traducen como duplicados.
- Si la canónica existente está inactiva (`details.isActive === false`), el mensaje lo indica y la reactivación la hace el super_admin; no se añade toggle de entity_admin.
- `Regenerar` rota `slug`/`context` en la misma fila; `Desactivar` conserva vínculos; no hay acción ni endpoint `DELETE`.
- Modales de usuario: se conservan selector y botones Generar/Regenerar; el selector ya no bloquea URLs por estar asignadas.
- Puerta `/a/:slug`: sin prefill desde la URL; la recuperación usa el identificador tecleado; `wrong_door` sigue rechazando rol/entidad distintos.
- Todas las claves nuevas existen en es y en; se retira la clave de bloqueo obsoleta.
- Sin dependencias nuevas. Pruebas focalizadas en secuencial (`--test-concurrency=1`) para evitar agotar memoria en los arneses SSR.
- Puertas: `qa:brand` 0 conflictos (1 congelamiento preexistente) y `qa:routes` 124/2 (baseline).
- Requiere reiniciar backend; el frontend basta recargar.

## Review Focus

- **Duplicados reales por entidad/rol durante la migración:** se conserva la activa con más usuarios (luego `use_count`, `created_at` e `id`); si no hay activa, se usa el mismo orden sin filtrar; pin en Task 2 (`access-url-canonical-db.test.js`).
- **Dos solicitudes crean el primer URL simultáneamente:** queda una fila; una petición crea y la otra recibe `409` con la misma canónica; pin en Task 3 (`access-url-canonical-db.test.js`).
- **Canónica inactiva y edición de cuenta:** el alta no la asigna, mientras un cambio de nombre/correo conserva el ID sin exigir que esté activa; pin en Tasks 5 y 7 (`access-url-shared.test.js`).
- **Cardinalidad por rol:** varios `form_creator` comparten la fila, pero una segunda cuenta `entity_admin` sigue rechazada; pin en Task 2 (`access-url-canonical-db.test.js`) y Task 3.
- **Puerta compartida y rotación:** no hay fuga de identidad; login/recovery conservan sus contratos; regenerar invalida el slug anterior para todas las cuentas; pin en Tasks 5, 7 y 8.

---

## File Map

- `backend/utils/accessUrlCanonical.js` — selección pura de la URL canónica entre duplicadas.
- `backend/repositories/accessUrl.repo.js` — búsqueda por entidad+rol e inserción atómica si el par no existe; Task 4 retira `deleteAccessUrl` junto con su último caller.
- `backend/db/migrations/accessUrlCanonical.js` — consolidación idempotente por SQL dentro de la transacción inyectada y creación del índice único.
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
- `AGENTS.md` y `frontend/AIFormBuilder/AGENTS.md` — registro del cambio y sustitución explícita de la regla previa de URL exclusiva por usuario.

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
  - Regla: preferir activas; dentro del grupo ordenar por `assignedCount` desc, `useCount` desc, `createdAt` asc e `id` asc. Si ninguna está activa, ordenar todas con el mismo criterio.
  - `findAccessUrlByEntityAndRole(entityId, role): Promise<Url | null>`.
  - `insertAccessUrlIfAbsent({ entityId, role, slug, context, createdBy }): Promise<Url | null>`, usando `ON CONFLICT (entity_id, role) DO NOTHING RETURNING *`; `null` significa que otra fila ya ocupa ese par.

- [ ] **Step 1: Write the failing pure tests**

En `backend/qa/access-url-canonical.test.js`, importar `chooseCanonicalUrl` y afirmar:
- con activa con 2 usuarios y otra inactiva con 9, gana la activa con 2;
- sin activas, gana la que tenga más usuarios asignados;
- entre dos activas, gana la de mayor `assignedCount`;
- en empate de asignados, gana la de mayor `useCount`;
- en empate de asignados y usos, gana la de `createdAt` menor y luego menor `id`;
- `[]` devuelve `null`.

- [ ] **Step 2: Run the tests and verify it fails**

Run: `Set-Location backend; node --test qa/access-url-canonical.test.js`
Expected: FAIL porque `backend/utils/accessUrlCanonical.js` no existe.

- [ ] **Step 3: Implement the pure helper and repo reads**

Crear `chooseCanonicalUrl` con la regla anterior. En `accessUrl.repo.js` añadir `findAccessUrlByEntityAndRole` usando `SELECT ... WHERE u.entity_id = $1 AND u.role = $2` y `insertAccessUrlIfAbsent` con `ON CONFLICT (entity_id, role) DO NOTHING RETURNING *`. No añadir lecturas de candidatos duplicados al repositorio; la migración usará `client.query` dentro de su transacción.

- [ ] **Step 4: Add repo source-contract assertions**

En el mismo test, leer el repo como texto y afirmar que contiene `findAccessUrlByEntityAndRole`, `insertAccessUrlIfAbsent`, `ON CONFLICT (entity_id, role) DO NOTHING` y `u.entity_id = $1 AND u.role = $2`.

- [ ] **Step 5: Run the tests and verify they pass**

Run: `Set-Location backend; node --test qa/access-url-canonical.test.js`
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
- Consumes: `chooseCanonicalUrl()` de Task 1 y `withTransaction()` de `backend/config/db.js`, inyectado desde `migrate()` para evitar un ciclo de imports.
- Produces:
  - `applyAccessUrlCanonicalMigration({ withTransaction }): Promise<void>`.
  - La migración obtiene y agrupa candidatos con `client.query`, elige la canónica, reasigna usuarios, elimina redundantes y crea `UNIQUE (entity_id, role)` de forma idempotente, todo en una sola transacción.
  - Se invoca una sola vez desde `migrate()` después de crear `access_urls` y `users.access_url_id`.

- [x] **Step 1: Write the failing DB integration test**

`backend/qa/access-url-canonical-db.test.js` debe:
- exigir `ACCESS_URL_TEST_DATABASE_URL`, verificar que el nombre termina en `_test` y que no es igual a `DATABASE_URL`;
- fijar `process.env.DATABASE_URL` a esa URL antes de importar dinámicamente `config/db.js`;
- crear entidades desechables y URLs duplicadas `form_creator` para un par: una activa con 2 usuarios y otra más usada pero con 1 usuario;
- ejecutar `applyAccessUrlCanonicalMigration({ withTransaction })` y afirmar: queda **una** URL para ese par, es la activa con 2 usuarios, ambos usuarios apuntan a ella, la otra fila desaparece, y una segunda ejecución no cambia nada;
- afirmar que otro `form_creator` puede apuntar a la misma URL, que una segunda cuenta `entity_admin` de esa entidad sigue fallando por `users_entity_admin_entity_unique_idx`, y que otra entidad puede tener el mismo rol;
- afirmar que un segundo URL con el mismo par entidad+rol falla con `23505`, y que varias filas sintéticas `entity_id IS NULL` siguen permitidas;
- limpiar solo esos fixtures.

- [x] **Step 2: Run the test and verify it fails**

Run from the repository root in PowerShell: `$env:ACCESS_URL_TEST_DATABASE_URL = "<aislada, nombre terminado en _test>"; Set-Location backend; node --test qa/access-url-canonical-db.test.js`
Expected: FAIL porque el módulo de migración no existe. Sin la variable, el test debe fallar con mensaje explícito.

- [x] **Step 3: Implement the migration module**

Crear `applyAccessUrlCanonicalMigration({ withTransaction })` con SQL en el cliente recibido por la transacción, sin importar `config/db.js` ni el repositorio. Antes de leer duplicados, bloquear escrituras con `LOCK TABLE access_urls, users IN SHARE ROW EXCLUSIVE MODE`; agrupar solo filas con `entity_id IS NOT NULL`; ordenar por activa, `assigned_count` desc, `use_count` desc, `created_at` asc e `id` asc; reasignar usuarios, borrar filas redundantes y ejecutar `CREATE UNIQUE INDEX IF NOT EXISTS access_urls_entity_role_unique_idx ON access_urls (entity_id, role)` dentro de la misma transacción. En `schema.sql`, declarar el índice para instalaciones nuevas. Invocar la migración desde `migrate()` después de crear `users.access_url_id` y antes de que el servidor acepte peticiones.

- [x] **Step 4: Add the test script**

Añadir en `backend/package.json`: `"test:access-url-canonical-db": "node --test qa/access-url-canonical-db.test.js"`. No añadir dependencias.

- [x] **Step 5: Run the test and verify it passes**

Run: `Set-Location backend; npm run test:access-url-canonical-db`
Expected: PASS con el fixture limpio y la segunda ejecución idempotente.

- [x] **Step 6: Commit** (`facc53d`)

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
- Modify: `backend/qa/access-url-canonical-db.test.js`

**Interfaces:**
- Consumes: `findAccessUrlByEntityAndRole(entityId, role)` y `insertAccessUrlIfAbsent(...)` de Task 1; `findAccessUrlById` del repo; `ApiError`; `randomAccessSlug`, `sealAccessContext`; `entityRepo.findEntityById`.
- Produces:
  - `assertAccessUrlFor({ accessUrlId, entityId, role }): Promise<Url>`: mantiene existencia, actividad, rol y entidad; no consulta asignaciones de otros usuarios ni recibe `excludeUserId`.
  - `ensureAccessUrl({ entityId, role, createdBy }): Promise<Url>`. Si ya existe, o `insertAccessUrlIfAbsent` devuelve `null` por carrera, lanza `ApiError.conflict(message, { code: "access_url_exists", existingUrl, isActive })`; si es nueva, valida entidad activa, crea slug/contexto sellado y devuelve la URL. Un conflicto de slug u otro error de integridad se propaga sin traducirse.
  - `getAccessUrlContext(slug, suppliedContext)`: el objeto `data` ya no contiene la clave `user`.

- [x] **Step 1: Rewrite the failing backend contract tests**

`backend/qa/access-url-assignment.test.js` debe afirmar ahora:
- `assertAccessUrlFor` no importa ni llama a `hasOtherAssignedUser`/`findUsersByAccessUrlId`, y no conserva `excludeUserId`;
- una URL con 3 `assignedUsers` pasa la validación cuando coinciden entidad, rol y `isActive`;
- `ensureAccessUrl` con par existente lanza `ApiError` 409 con `details.code === "access_url_exists"`, `details.existingUrl._id` y `details.isActive === false` cuando corresponda;
- `ensureAccessUrl` con par inexistente devuelve una URL nueva y usa `sealAccessContext`;
- `getAccessUrlContext` no contiene `findUserByAccessUrlId` ni `user:` en el objeto devuelto;
- `backend/utils/accessUrlAssignment.js` ya no existe.

- [x] **Step 2: Run the tests and verify they fail**

Run: `Set-Location backend; node --test qa/access-url-assignment.test.js`
Expected: FAIL por el helper antiguo y por `ensureAccessUrl` ausente.

- [x] **Step 3: Implement the service changes**

Sustituir el bloque de exclusividad en `assertAccessUrlFor` por el retorno directo de `url`; retirar `excludeUserId` de los callers en `admin.controller.js` y `entityAdmin.controller.js`. Añadir `ensureAccessUrl`: consultar primero; si no existe, generar slug/contexto y llamar a `insertAccessUrlIfAbsent`; si devuelve `null`, volver a consultar y lanzar el mismo `409` con la canónica. La query inserta mediante la restricción única, no con un catch genérico. Quitar el bloque `findUserByAccessUrlId` de `getAccessUrlContext`. Eliminar `backend/utils/accessUrlAssignment.js`.

- [x] **Step 4: Run the tests and verify they pass**

Run: `Set-Location backend; node --test qa/access-url-assignment.test.js`
Expected: PASS.

- [x] **Step 5: Run the concurrent DB integration test**

Añadir al test de `access-url-canonical-db.test.js` una carrera real de dos `ensureAccessUrl` para un mismo par vacío; afirmar una sola fila, una respuesta con URL creada y otra con `409` que referencia el mismo ID.

Run: `$env:ACCESS_URL_TEST_DATABASE_URL = "<aislada, nombre terminado en _test>"; Set-Location backend; node --test qa/access-url-canonical-db.test.js`
Expected: PASS; sin variable segura o con nombre que no termine en `_test`, el test se niega explícitamente a ejecutarse.

- [x] **Step 6: Commit** (`7c6bf8a`)

```bash
git add backend/services/accessUrl.service.js backend/utils/accessUrlAssignment.js backend/qa/access-url-assignment.test.js
git commit -m "feat(back): allow shared canonical access URLs"
```

---

### Task 4: Endpoints del super_admin: crear, regenerar, retirar borrado

**Files:**
- Modify: `backend/controllers/admin.controller.js`
- Modify: `backend/routes/admin.routes.js`
- Modify: `backend/repositories/accessUrl.repo.js`
- Test: `backend/qa/admin-access-url-routes.test.js`
- Test: `backend/qa/access-url-canonical.test.js`
- Test: `backend/qa/access-url-assignment.test.js`

**Interfaces:**
- Consumes: `ensureAccessUrl()` de Task 3; `accessUrlRepo.updateAccessUrl`, `findAccessUrlById`, `accessUrlSnapshot`, `auditNow`, `randomAccessSlug`, `sealAccessContext`.
- Produces:
  - `POST /api/admin/access-urls` responde `201 {url}` si se crea; si el par ya existe, propaga el `409` de Task 3.
  - `PATCH /api/admin/access-urls/:id` (toggle) sin cambios.
  - `POST /api/admin/access-urls/:id/regenerate` rota en sitio y audita `access_url.regenerate` con slug anterior y `newAccessUrlSlug`.
  - `DELETE /api/admin/access-urls/:id` no existe.
  - `updateUser` valida una URL al asignarla/cambiarla, pero una edición que conserva la URL inactiva no bloquea cambios no relacionados ni borra `access_url_id`.

- [ ] **Step 1: Write the failing route-source tests**

`backend/qa/admin-access-url-routes.test.js` debe afirmar leyendo fuentes que:
- `createAccessUrl` llama a `ensureAccessUrl({ ...data, createdBy: req.user._id })`;
- `auditNow(..., "access_url.create", ...)` se ejecuta solo después de que `ensureAccessUrl` cree una fila;
- no existe `export const deleteAccessUrl`;
- `accessUrl.repo.js` ya no contiene `export async function deleteAccessUrl`;
- `admin.routes.js` no contiene `access-urls/:id"` con método `delete`;
- `regenerateAccessUrl` sigue pasando `newAccessUrlSlug: url.slug` y `...accessUrlSnapshot(current)`.

En `backend/qa/access-url-assignment.test.js`, afirmar que `admin.controller.updateUser` no vuelve a validar actividad cuando mantiene el mismo `accessUrlId` y el mismo par entidad/rol.

- [ ] **Step 2: Run the tests and verify they fail**

Run: `Set-Location backend; node --test qa/admin-access-url-routes.test.js qa/access-url-assignment.test.js`
Expected: FAIL porque el controlador aún usa `buildAccessUrl` y conserva `deleteAccessUrl`.

- [ ] **Step 3: Implement the controller and route changes**

Sustituir `buildAccessUrl` por `ensureAccessUrl` en `createAccessUrl`; auditar solo después del éxito de creación (un conflicto lanza antes de auditar); eliminar el handler, la ruta y el helper `deleteAccessUrl` del repositorio. En `updateUser`, conservar la condición que evita validar de nuevo una URL inactiva cuando el par y el ID no cambian. No tocar `toggle` ni `regenerate` salvo la firma interna necesaria.

- [ ] **Step 4: Run the tests and verify they pass**

Run: `Set-Location backend; node --test qa/admin-access-url-routes.test.js qa/access-url-assignment.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/controllers/admin.controller.js backend/routes/admin.routes.js backend/repositories/accessUrl.repo.js backend/qa/admin-access-url-routes.test.js backend/qa/access-url-canonical.test.js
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
  - `updateUser` valida con `assertAccessUrlFor` solo si el ID de URL cambia; conservar una asignación inactiva permite editar otros campos y mantiene `access_url_id`.

- [ ] **Step 1: Write the failing route-source tests**

`backend/qa/entity-admin-access-url-routes.test.js` debe afirmar:
- `createAccessUrl` contiene `ensureAccessUrl` y ya no contiene `randomAccessSlug()` directo;
- la ruta `post("/access-urls/:id/regenerate", entityAdmin.regenerateAccessUrl)` existe;
- `regenerateAccessUrl` contiene `ROLES.CREATOR`, `requireEntity(req)`, comprobación de `current.entityId !== entityId` y `auditNow(..., "access_url.regenerate", ...)` con `newAccessUrlSlug`.
- `updateUser` omite la validación de actividad cuando `data.accessUrlId` es igual a `target.accessUrlId`, pero valida cualquier URL nueva o diferente.

- [ ] **Step 2: Run the tests and verify they fail**

Run: `Set-Location backend; node --test qa/entity-admin-access-url-routes.test.js`
Expected: FAIL porque no existe `regenerateAccessUrl` ni su ruta.

- [ ] **Step 3: Implement both handlers and the route**

Reemplazar el cuerpo de `createAccessUrl` por `ensureAccessUrl`; añadir `regenerateAccessUrl` con scope forzado y auditoría; registrar la ruta. Mantener `listAccessUrls` igual.

- [ ] **Step 4: Run the tests and verify they pass**

Run: `Set-Location backend; node --test qa/entity-admin-access-url-routes.test.js`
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
- `AccessUrlField.jsx` conserva entre sus opciones el vínculo ya seleccionado aunque esté inactivo, mientras que solo las opciones nuevas se toman de URLs activas;
- `roleI18n.js` contiene `accessUrlShared`, `accessUrlExists` y `accessUrlRegenerateWarn` en ambos bloques de idioma y ya no contiene `accessUrlAssignedBlocked`.

- [ ] **Step 2: Run the tests and verify they fail**

Run: `Set-Location frontend\AIFormBuilder; node --test qa/access-url-assignment.test.js`
Expected: FAIL por los exports y cableos antiguos.

- [ ] **Step 3: Implement helper, selector, field e i18n**

Simplificar `accessUrlAssignment.js`; quitar del selector el cálculo `blocked`, el guard en `choose`, el salto de teclado y el `BlackTip` de bloqueo. Mostrar el recuento informativo (`sin asignar`, `1 usuario`, `compartida por N`) y mantener `BlackTip` para explicar el conteo sin marcar la opción como deshabilitada. Quitar `currentUserId` de `AccessUrlField` y de sus llamadores en este task solo donde pase por el field. Añadir las tres claves nuevas en es/en.

- [ ] **Step 4: Run the tests and verify they pass**

Run: `Set-Location frontend\AIFormBuilder; node --test qa/access-url-assignment.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/AIFormBuilder/src/lib/accessUrlAssignment.js frontend/AIFormBuilder/src/components/admin/AccessUrlSelect.jsx frontend/AIFormBuilder/src/components/admin/AccessUrlField.jsx frontend/AIFormBuilder/src/lib/roleI18n.js frontend/AIFormBuilder/qa/access-url-assignment.test.js
git commit -m "feat(front): allow selecting shared access URLs"
```

---

### Task 7: Modales y página de URLs: duplicado, regeneración y tabla compartida

**Files:**
- Modify: `backend/controllers/entityAdmin.controller.js`
- Modify: `backend/qa/entity-admin-access-url-routes.test.js`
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
  - Los manejadores de `409 access_url_exists` leen `err.details.existingUrl`; solo se selecciona una URL activa. Si la canónica está inactiva, se explica que debe reactivarla el super_admin.

- [ ] **Step 1: Write the failing UI-contract tests**

`qa/access-url-shared.test.js` debe afirmar leyendo fuentes que:
- `EntityUsers.jsx` contiene `err.details?.code === "access_url_exists"`; para una URL activa usa `existingUrl._id`, pero con `isActive === false` muestra el aviso y no asigna ese id;
- `EntityUsers.jsx` llama a `entityAdminApi.regenerateAccessUrl` en edición y confirma que la rotación afecta a todas las cuentas de la entidad;
- `AccessUrls.jsx` ya no contiene `deleteAccessUrl` ni «Eliminar URL» como acción y maneja el mismo código de error en `create`, permitiendo abrir/activar la fila existente;
- `adminApi` ya no expone `deleteAccessUrl`, pero `entityAdminApi` expone `regenerateAccessUrl`;
- `Users.jsx` sigue enviando `accessUrlId` en alta y edición y ya no pasa `currentUserId` al field;
- la edición de usuarios del super_admin y del entity_admin conserva la URL inactiva ya asignada cuando no se cambia ese ID.

- [ ] **Step 2: Run the tests and verify they fail**

Run: `Set-Location backend; node --test qa/entity-admin-access-url-routes.test.js; Set-Location ..\frontend\AIFormBuilder; node --test qa/access-url-shared.test.js`
Expected: FAIL por los cableos y el servicio ausentes.

- [ ] **Step 3: Implement modals, page and services**

Ajustar `EntityUsers.jsx`: en `generateUrl`, atrapar el 409; si la URL está activa, seleccionarla y mostrar el mensaje, y si está inactiva, informar y dejar `accessUrlId` sin asignar en altas. En edición, conservar el ID inactivo ya presente en el estado del formulario hasta que se elija explícitamente una canónica activa. Regenerar usa el nuevo endpoint tras confirmación con `rt("accessUrlRegenerateWarn")`. En `entityAdmin.controller.js`, validar actividad solo cuando cambia el ID de URL. Ajustar `AccessUrls.jsx`: quitar Delete, mostrar el mensaje de duplicado en Crear y permitir localizar/reactivar la fila existente; la tabla muestra el conteo compartido. Quitar `deleteAccessUrl` de `services/index.js`/`.d.ts` y añadir `entityAdminApi.regenerateAccessUrl`.

- [ ] **Step 4: Run the tests and verify they pass**

Run: `Set-Location backend; node --test qa/entity-admin-access-url-routes.test.js; Set-Location ..\frontend\AIFormBuilder; node --test qa/access-url-shared.test.js`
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
- Consumes: `accessApi.resolve(slug, ctx)` sin `data.user`; `AccessLogin` deja de pasar `expectedEmail` a `RecoveryModal`.
- Produces: el estado `identifier` arranca vacío y `expectedRecoveryEmail` deja de existir en `AccessLogin`.

- [ ] **Step 1: Rewrite the failing login tests**

El test reescrito debe afirmar:
- `AccessLogin.jsx` no contiene `data.user`, `location.state?.username/email`, `navIdentifier`, `expectedRecoveryEmail` ni el comentario «puerta personal»;
- `setIdentifier` no se llama desde el resolve de la puerta;
- `identifier` se inicializa como `useState("")`; `Activar.jsx` puede seguir enviando esos valores de navegación, pero la puerta no los consume;
- `AccessLogin` monta `RecoveryModal` sin `expectedEmail`; el modal mantiene el campo de correo y `localForgot` conserva su contrato;
- `loginLocal(identifier, password, { slug, ctx })` conserva el door;
- `accessDoor.js` documenta la puerta como entidad/rol, no personal.
- Las demás aserciones del archivo sobre alta con `username` y sobre `Activar`/`LocalLogin` se conservan.

- [ ] **Step 2: Run the tests and verify they fail**

Run: `Set-Location frontend\AIFormBuilder; node --test qa/new-user-login-identifier.test.js`
Expected: FAIL por el prefill actual.

- [ ] **Step 3: Implement the login change**

Quitar en `AccessLogin.jsx` la lectura de `location.state.username/email`, `navIdentifier`, el bloque `if (data?.user?.email) {...}`, el estado `expectedRecoveryEmail` y la prop `expectedEmail` de su instancia de `RecoveryModal`; inicializar `identifier` con `useState("")`. No retirar el soporte opcional de esa prop en el componente, que puede tener otros consumidores. Actualizar el comentario de `accessDoor.js`. No cambiar la validación de email de `RecoveryModal`/`localForgot`; no tocar `wrong_door` ni el envío de `slug`/`ctx` al login.

- [ ] **Step 4: Run the tests and verify they pass**

Run: `Set-Location frontend\AIFormBuilder; node --test qa/new-user-login-identifier.test.js`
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

Run: `Set-Location backend; node --test --test-concurrency=1 qa/access-url-canonical.test.js qa/access-url-assignment.test.js qa/admin-access-url-routes.test.js qa/entity-admin-access-url-routes.test.js qa/new-user-username.test.js`
Expected: PASS. Los probes se ejecutan por separado si requieren BD de prueba.

- [ ] **Step 3: Run focused frontend suites**

Run: `Set-Location frontend\AIFormBuilder; node --test --test-concurrency=1 qa/access-url-assignment.test.js qa/access-url-shared.test.js qa/new-user-login-identifier.test.js qa/set-password-role-interface.test.js`
Expected: PASS.

- [ ] **Step 4: Run static and project gates**

Run desde `frontend/AIFormBuilder`: `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm run qa:brand`, `npm run qa:routes`. Run desde `backend`: `node --check` en los archivos tocados. Expected: `tsc` 0; lint 0 errores (warnings preexistentes permitidos); build 0; `qa:brand` 0 conflictos/1 congelamiento preexistente; `qa:routes` 124/2 baseline.

- [ ] **Step 5: Run the DB migration test**

Run: `Set-Location backend; npm run test:access-url-canonical-db`
Expected: PASS con `ACCESS_URL_TEST_DATABASE_URL` apropiado; sin esa variable, el test se niega a ejecutarse.

- [ ] **Step 6: Verify the existing database around rollout**

Con autorización explícita para el entorno objetivo, ejecutar una consulta/probe temporal de solo lectura antes del reinicio controlado para registrar pares duplicados y usuarios asignados; después de que arranque el backend y aplique la migración, repetirla y verificar cero pares duplicados no nulos, cero vínculos a filas eliminadas y cero usuarios reasignados a `NULL`. No usar ese entorno como `ACCESS_URL_TEST_DATABASE_URL`; retirar el probe temporal al terminar.

- [ ] **Step 7: Record the change**

Añadir una entrada fechada 2026-12-16 en ambos `AGENTS.md` con: modelo canónico, archivos tocados, pruebas, verificación y aviso de **reiniciar backend**. Marcar como supersedida la entrada anterior que declara una URL por usuario; no dejar instrucciones contradictorias. No modificar código de producto en este paso.

- [ ] **Step 8: Commit**

```bash
git add backend/qa/welcome-mail-probe.js backend/qa/entity-admin-registration-probe.js backend/qa/new-user-username.test.js AGENTS.md frontend/AIFormBuilder/AGENTS.md
git commit -m "docs(qa): verify canonical access URL rollout"
```
