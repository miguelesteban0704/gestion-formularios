# URLs de acceso canónicas por entidad y rol

## Contexto y objetivo

Hoy cada cuenta gestionada lleva su propia URL de acceso: `users.access_url_id`
apunta a una fila de `access_urls` y la capa de aplicación prohíbe reutilizar esa
URL para otra cuenta (`hasOtherAssignedUser` → 409 «Esta URL de acceso ya está
asignada a otro usuario»). `AGENTS.md` (entrada del 2026-12-14) documenta esa
exclusividad como intención vigente, y el frontend la reproduce con píldoras
«Asignado/Sin asignar», `cursor-not-allowed` y un tooltip «ya está asignada a
otro usuario».

El objetivo nuevo, pedido como cambio radical y con verificación previa
exhaustiva, es que **cada entidad tenga como máximo una URL de acceso para
`entity_admin` y como máximo una para `form_creator`**, y que **muchas cuentas
`form_creator` de esa entidad compartan la misma URL**. La creación sigue siendo
bajo demanda: antes de generar la URL de un rol puede haber cero; una vez creada,
se conserva una única URL canónica para ese par entidad↔rol. No se crean enlaces
automáticamente al crear una entidad. Se conserva el vínculo por cuenta, pero
la exclusividad deja de ser por usuario y pasa a ser por entidad↔rol.

Este documento congela el diseño aprobado. No autoriza escribir código de
producto. El plan de implementación correspondiente ya existe en
`docs/superpowers/plans/2026-12-16-access-url-canonical.md`; se actualizará y
revisará después de que el usuario apruebe este spec.

## Estado verificado antes del diseño

Auditoría de solo lectura sobre backend, frontend, QA, documentación y base de
datos real. Ningún archivo de producto fue modificado; la sonda temporal de BD
solo ejecutó DDL idempotente ya aplicado por la app y fue retirada.

- `backend/db/schema.sql:146-160` y `backend/config/db.js:264-279`: `access_urls`
  tiene `slug` único, `entity_id`, `role`, `context` cifrado, `is_active`,
  `use_count` y `last_used_at`. **No existe** `UNIQUE(entity_id, role)`.
- `backend/db/schema.sql:30` y `backend/config/db.js:318-323`:
  `users.access_url_id` es `uuid REFERENCES access_urls(id) ON DELETE SET NULL`
  con índice no único. La BD ya admite que varias cuentas apunten a la misma
  URL.
- Existe una restricción parcial real de **un `entity_admin` por entidad**
  (`users_entity_admin_entity_unique_idx`); no hay equivalente para
  `form_creator`.
- En BD real había **2 entidades con 2 URLs `form_creator` cada una** y ninguna
  URL compartida por varias cuentas.
- `backend/utils/accessUrlAssignment.js:11-14` y
  `backend/services/accessUrl.service.js:54-64` son el bloqueo de aplicación;
  `backend/repositories/accessUrl.repo.js:27-41` ya agrega `assignedUsers` y el
  propio `schema.sql:123` comenta que una URL puede vincular varias cuentas.
- `backend/controllers/localAuth.controller.js:301-316` autoriza el login por
  **rol + entidad**, no por `access_url_id`: es compatible con una puerta
  compartida.
- `backend/services/accessUrl.service.js:68-96` devuelve un único usuario vía
  `findUserByAccessUrlId(... LIMIT 1)` y
  `frontend/.../src/pages/AccessLogin.jsx:95-105` precarga el identificador y el
  correo de recovery desde esa cuenta. Ese es el punto de identidad a retirar.
- `backend/controllers/entityAdmin.controller.js:285-312` y
  `frontend/.../src/pages/entity-admin/EntityUsers.jsx:193-210` crean una URL
  nueva por usuario; `AccessUrls.jsx:270` ya afirma «Una dirección por entidad
  y rol», pero sus acciones y tabla siguen pensadas por fila independiente.

## Decisiones aprobadas por el usuario

1. **Identidad en la puerta compartida:** cada persona teclea su usuario o
   correo para iniciar sesión. La URL solo fija entidad y rol. Se elimina el
   prefill desde `data.user` y el `expectedRecoveryEmail`; el modal de recovery
   sigue pidiendo el correo propio de la cuenta (no el nombre de usuario), que
   es el destino al que el backend envía el código.
2. **Ciclo de vida:** una sola fila canónica por entidad y rol. `Regenerar`
   rota `slug` y `context` en esa misma fila; `Desactivar` alterna `is_active`
   sin desvincular cuentas; `Eliminar` se retira de la interfaz y del endpoint.
   El historial de slugs queda en Bitácora, no en filas inactivas.
3. **Modales de usuario:** se conservan el selector y los botones
   Generar/Regenerar. Al crear una URL y seleccionar entidad+rol, si ya existe
   una URL vinculada a ese par se muestra un mensaje de validación y no se crea
   un duplicado.
4. **«Conservar todo» significa solo los modales de usuario**, no las acciones
   de la página de URLs: allí se mantiene lo aprobado en el punto 2.
5. **Consolidación inicial:** entre URLs duplicadas se conserva la activa con
   más cuentas asignadas; en empate, la de mayor `use_count` y luego la más
   antigua. Se reasignan los usuarios y se eliminan las filas redundantes en una
   migración única.
6. **Creación bajo demanda:** no se provisionan URLs automáticamente al crear
   entidades. La primera petición crea la URL del par; las siguientes detectan
   la canónica y devuelven un conflicto con ella, para que la interfaz pueda
   seleccionarla sin insertar otra.
7. **Concurrencia:** dos creaciones simultáneas del mismo par no pueden producir
   una respuesta 500 ni dos filas. El índice único arbitra la carrera y el
   perdedor recupera la fila canónica para responder con el conflicto de
   duplicado previsto.
8. **Gestor de entidad:** se mantiene la regla existente de un solo usuario
   `entity_admin` por entidad; el enlace canónico de ese rol no habilita cuentas
   adicionales.

## Alcance

- Persistencia y migración idempotente de `access_urls` y `users.access_url_id`.
- Servicios, repositorios, controladores y rutas de URLs de acceso.
- Modales de alta/edición de usuarios del super_admin y del entity_admin.
- Página de URLs del super_admin, selector compartido, puerta `/a/:slug` y
  textos ES/EN asociados.
- Regresiones backend/frontend y probes de correo/registro.

## Fuera de alcance

- Cambios en RBAC de estadísticas, respuestas o formularios.
- Alta automática de usuarios sin `accessUrlId`: el modal sigue enviándolo y el
  backend sigue guardándolo en `users.access_url_id`.
- Crear un `entity_admin` adicional por entidad: la restricción actual se
  mantiene.
- Nuevo portal del super_admin: su slug sintético
  `gestion-de-formularios-loginadmin` sigue siendo un caso especial y no entra en la
  tabla.
- Registro público `register-by-access`: sigue siendo solo para `entity_admin`
  y conserva su contrato; únicamente deja de esperar un usuario único en el
  contexto de la puerta.
- `UNIQUE` sobre `users.access_url_id`: la compartición se apoya en que la FK
  **no** es única.
- Filas inactivas históricas por rotación de slug.

## Modelo de datos y migración

- Añadir `UNIQUE (entity_id, role)` a `access_urls` en `backend/db/schema.sql` y
  en la migración idempotente de `backend/config/db.js`. La regla aplica a URLs
  asociadas a una entidad; `entity_id` continúa nullable para el portal
  sintético y PostgreSQL permite varias filas `NULL` en una restricción única.
- `users.access_url_id` se mantiene como FK nullable no única. Muchos
  `form_creator` pueden apuntar a la misma fila canónica; el vínculo por usuario
  sigue siendo la fuente para correo de bienvenida, reenvío, reset y auditoría.
- La migración, en este orden:
  1. Detectar pares `(entity_id, role)` con más de una fila.
  2. Preferir las filas activas; dentro de ese grupo elegir la de más usuarios
     asignados, luego mayor `use_count`, luego menor `created_at` y, como último
     desempate estable, menor `id`. Si ninguna está activa, aplicar el mismo
     orden a todas las candidatas.
  3. `UPDATE users SET access_url_id = <canónica> WHERE access_url_id IN (<resto>)`.
  4. `DELETE FROM access_urls WHERE id IN (<resto>)`.
  5. Crear el índice único si aún no existe.
- La migración debe ser idempotente y reproducible en arranques consecutivos.
- No se crean seeds ni scripts de backfill nuevos.

## Backend

- `backend/repositories/accessUrl.repo.js`: nuevo
  `findAccessUrlByEntityAndRole(entityId, role)`; se retira el helper de borrado
  al eliminar el endpoint `DELETE`.
- `backend/services/accessUrl.service.js`:
  - `assertAccessUrlFor` deja de usar `hasOtherAssignedUser`; valida que la URL
    exista, esté activa y coincida en rol y entidad. Las URLs `form_creator`
    pasan a ser compartibles.
  - Nuevo `ensureAccessUrl({ entityId, role, createdBy })`: si el par ya existe,
    devuelve el conflicto `access_url_exists` con la URL canónica; si no, crea
    la fila con slug aleatorio y contexto sellado. Si el índice único detecta
    una carrera, vuelve a leer la canónica y devuelve el mismo conflicto; los
    demás errores de integridad no se ocultan.
  - `getAccessUrlContext` deja de consultar `findUserByAccessUrlId` y **no
    devuelve la clave `user`**. Mantiene entidad, rol, slug y
    `registrationAvailable`.
  - Se elimina `backend/utils/accessUrlAssignment.js`; su única regla era la
    exclusividad por usuario.
- `backend/controllers/admin.controller.js` y `backend/routes/admin.routes.js`:
  - `createAccessUrl` usa `ensureAccessUrl`. Si ya existe el par, responde `409`
    con `{ code: "access_url_exists", message, existingUrl }` y no inserta.
  - Se retira `DELETE /api/admin/access-urls/:id` y su handler.
  - `regenerateAccessUrl` rota `slug`/`context` en la misma fila, reactiva si
    hacía falta y audita slug anterior y nuevo.
  - `toggleAccessUrl` se conserva igual.
- `backend/controllers/entityAdmin.controller.js` y
  `backend/routes/entityAdmin.routes.js`:
  - `createAccessUrl` usa `ensureAccessUrl` con entidad forzada del actor y rol
    forzado `form_creator`; el mismo `409 access_url_exists` devuelve la URL
    existente. Si esa fila está inactiva, el payload incluye `isActive: false`;
    no se añade un toggle para entity_admin: la reactivación la hace el
    super_admin desde la página de URLs.
  - Nuevo `POST /api/entity-admin/access-urls/:id/regenerate`: resuelve la URL
    por id, exige que pertenezca a la entidad del actor y al rol `form_creator`,
    y rota en sitio. Sustituye al antiguo «generar otra URL» del botón
    Regenerar del modal.
  - `createUser`/`updateUser` siguen recibiendo `accessUrlId`; validan entidad,
    rol y `is_active` al crear o cambiar la asignación, sin comprobación de
    «otro usuario asignado». Una edición que conserva la URL inactiva no
    revalida su actividad ni bloquea cambios no relacionados.
- `backend/controllers/localAuth.controller.js`:
  - `localRegister` sigue exigiendo `entityId` + `accessUrlId` del modal y
    guarda el vínculo, ahora sin exclusividad por usuario.
  - `localLogin` no cambia: autoriza por rol + entidad contra la URL resuelta.
  - `registerByAccess`, `resetContext`, `reset` y `localForgot` conservan su
    contrato; el `door` sale del vínculo del usuario, que apunta a la canónica.
- `backend/services/welcome.service.js`: sin cambios. El correo y el reenvío
  usan `/a/<slug>` derivado de `users.access_url_id`; con la canónica compartida
  siguen funcionando.
- `backend/utils/auditTarget.js`: sin cambios; los snapshots siguen incluyendo
  `accessUrlSlug`, `entityId` y `role`.

## Frontend

- `src/lib/accessUrlAssignment.js`: desaparece el bloqueo por asignación.
  `isAccessUrlBlocked` deja de usarse como filtro; la asignación pasa a ser
  información (`sharedCount` / número de cuentas).
- `src/components/admin/AccessUrlSelect.jsx`: conserva selector, píldoras y
  `BlackTip`, pero `choose()` ya no rechaza una URL asignada, el teclado no la
  salta, se retiran `aria-disabled` y `cursor-not-allowed`, y el tooltip muestra
  cuántas cuentas comparten la puerta.
- `src/components/admin/AccessUrlField.jsx`: sigue filtrando por entidad+rol y
  avisando cuando no hay URL activa; deja de usar `currentUserId` como bloqueo.
- `src/lib/roleI18n.js`: `accessUrlAssignedBlocked` se sustituye por
  `accessUrlShared(count)`; se añaden `accessUrlExists` y
  `accessUrlRegenerateWarn` en es/en. `accessUrlAssigned` y
  `accessUrlUnassigned` se conservan con sentido informativo, no de propiedad.
- `src/pages/admin/Users.jsx`: mantiene el selector y la exigencia de
  `accessUrlId` en alta; al cambiar entidad/rol sigue limpiando la selección
  incoherente. No crea URLs: consume la canónica existente.
- `src/pages/entity-admin/EntityUsers.jsx`: mantiene «Generar URL» y
  «Regenerar». `Generar` llama a `createAccessUrl`; con `409 access_url_exists`
  muestra el mensaje de validación y, si la URL está activa, selecciona
  `existingUrl._id` sin duplicar. Si `existingUrl.isActive` es `false`, informa
  que debe reactivarla el super_admin y no la asigna al usuario nuevo.
  `Regenerar` llama al nuevo endpoint de entity_admin y pide confirmación con
  `accessUrlRegenerateWarn`, porque afecta a todas las cuentas `form_creator` de
  la entidad.
- `src/pages/admin/AccessUrls.jsx`: se retira la acción Eliminar; `Crear` maneja
  el `409` mostrando el mensaje y ofreciendo usar la URL existente;
  `Regenerar` rota en sitio; la columna de usuario pasa a «Compartida por N».
- `src/pages/AccessLogin.jsx`: se elimina el prefill desde `data.user`, el
  `expectedRecoveryEmail` y el comentario de «puerta personal». La recuperación
  usa el identificador tecleado.
- `src/pages/Activar.jsx`: puede seguir pasando `email`/`username` en el
  `state` de navegación por compatibilidad, aunque la puerta ya no los consuma.
- `src/lib/accessDoor.js`: se mantiene un slug recordado por rol; se reescribe
  el comentario como «puerta de entidad/rol», no personal.
- `src/services/index.js` y `src/services/index.d.ts`: añadir la llamada de
  regeneración de entity_admin; quitar la de borrado de access URL.

## Flujos de extremo a extremo

1. **Crear URL duplicada:** el super_admin o entity_admin elige entidad+rol →
   `ensureAccessUrl` encuentra la canónica → `409 access_url_exists` → el modal
   muestra «Ya existe una URL vinculada a esta entidad y rol» y ofrece usar la
   devuelta si está activa; si está inactiva, informa que debe reactivarla el
   super_admin y no la asigna → no se inserta ninguna fila.
2. **Alta de segundo `form_creator`:** el modal conserva el selector → elige la
   URL compartida (ya no bloqueada) → el backend valida entidad+rol+activa →
   guarda `users.access_url_id` apuntando a la canónica → correo y reset usan
   ese mismo `/a/<slug>`.
3. **Login compartido:** la persona entra a `/a/<slug>` → el resolver devuelve
   entidad/rol sin usuario único → teclea su usuario o correo y contraseña →
   `localLogin` comprueba credenciales y rol+entidad → entra.
4. **Rotar la puerta:** Regenerar cambia slug y contexto en la única fila →
   audita slug anterior y nuevo → los enlaces antiguos dejan de funcionar y los
   correos posteriores usan el slug nuevo.

## Criterios de aceptación

1. En BD y en la migración existe como máximo una fila de `access_urls` por
   `(entity_id, role)`, con restricción única aplicada; la primera URL se crea
   bajo demanda.
2. Varias cuentas `form_creator` de una entidad pueden seleccionar y conservar
   la misma URL; el selector ya no las bloquea ni muestra «asignada a otro
   usuario».
3. Crear una URL para un par entidad+rol existente no inserta una segunda fila:
   devuelve `409 access_url_exists` y el frontend muestra el mensaje de
   validación, ofreciendo la URL existente. La misma garantía se cumple si dos
   peticiones crean simultáneamente el primer enlace del par.
4. Regenerar rota en sitio; desactivar conserva los vínculos; no existe acción
   ni endpoint para borrar URLs de acceso.
5. La puerta compartida no precarga identificador ni correo de recovery desde
   un usuario único; el login acepta usuario o correo y recovery conserva su
   contrato actual de correo propio de la cuenta.
6. El alta y edición de usuarios siguen enviando y guardando `accessUrlId`, sin
   comprobación de exclusividad por usuario. Solo una URL nueva o cambiada
   debe estar activa; conservar una asignación inactiva permite editar otros
   datos del usuario sin perder el vínculo.
7. El login sigue rechazando `wrong_door` cuando rol o entidad no coinciden con
   la URL.
8. Correo de bienvenida, reenvío, reset-context y auditoría siguen resolviendo
   el slug desde el vínculo del usuario.
9. Claves ES/EN añadidas/actualizadas presentes en ambos diccionarios, sin textos
   fijos que contradigan la nueva regla.
10. Pruebas focalizadas y puertas existentes terminan sin regresiones nuevas
    respecto de la baseline documentada.

## Verificación

- Reescribir `backend/qa/access-url-assignment.test.js`: compartir está
  permitido, `assertAccessUrlFor` ignora `assignedUsers`, y el duplicado por
  entidad+rol se rechaza.
- Reescribir `frontend/AIFormBuilder/qa/access-url-assignment.test.js`:
  selección permitida, contador compartido, sin `aria-disabled` ni
  `cursor-not-allowed`, sin tooltip «otro usuario».
- Actualizar `frontend/AIFormBuilder/qa/new-user-login-identifier.test.js` y
  `backend/qa/new-user-username.test.js` para retirar prefill y
  `getAccessUrlContext.user`.
- Actualizar `backend/qa/welcome-mail-probe.js` y
  `backend/qa/entity-admin-registration-probe.js` a una URL canónica por par;
  añadir aserciones de `409`, regeneración en sitio y regeneración de entidad
  con scope forzado.
- Añadir `backend/qa/access-url-canonical.test.js` (`ensureAccessUrl`, elección
  de canónica, reasignación y constraint) y
  `frontend/AIFormBuilder/qa/access-url-shared.test.js` (dos `form_creator` con
  la misma URL y flujo de duplicado en ambos modales).
- Ejecutar en secuencial (`--test-concurrency=1`) los focalizados; después
  `node --check` en backend tocado, `tsc --noEmit`, `oxlint` en tocados,
  `npm run build`, `qa:brand` y `qa:routes` contra baseline 124/2.
- Sonda de solo lectura antes/después de la migración: los 2 duplicados quedan
  reducidos a una fila por par, sin usuarios huérfanos; retirar la sonda.

## Riesgos y mitigaciones

- **Rotación rompe enlaces ya enviados:** es consecuencia decidida; el modal de
  regeneración pide confirmación y la Bitácora conserva slug anterior y nuevo.
- **Constraint aplicado antes de consolidar:** la migración consolida primero;
  si quedara un duplicado, el `CREATE UNIQUE INDEX` fallaría y debe corregirse
  antes de reintentar.
- **Pérdida de comodidad al quitar el prefill:** se compensa permitiendo
  cualquier usuario/correo en la puerta y manteniendo el recordatorio de puerta
  por rol; la recuperación pasa a usar el identificador tecleado.
- **Regeneración desde el modal de entidad afecta a todos:** se avisa
  explícitamente en la confirmación; es la consecuencia de compartir la URL.
- **Copia obsoleta:** revisar `roleI18n.js`, `AccessUrls.jsx`, `AccessLogin.jsx`
  y `accessDoor.js` buscando «personal», «asignada a otro usuario» y
  «Sin asignar» para no dejar textos falsos.
- **Paridad i18n:** todas las claves nuevas se declaran en español e inglés y se
  comprueba que no existe la clave antigua de bloqueo.

## Operación

Requiere **reiniciar el backend** para cargar la migración, el constraint, el
código de error `access_url_exists`, la retirada del endpoint `DELETE` y el
nuevo endpoint de regeneración de entity_admin. El frontend basta recargarlo.
No hay cambios de formato en las respuestas guardadas ni migración de
`users.access_url_id` más allá de la reasignación única descrita.
