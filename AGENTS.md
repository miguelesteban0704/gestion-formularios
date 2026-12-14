# AGENTS.md

Ver `frontend/AIFormBuilder/AGENTS.md` para las reglas del proyecto frontend.

## Registro de cambios — 2026-12-14

### Bitácora: el botón Detalle siempre existe y el detalle nombra al elemento, no su ID

**Reporte:** «algunos registros no tienen el botón de Detalle» y «al dar clic en Detalle, en algunos registros sigue apareciendo el ID en vez del elemento: en «Eliminó usuario» no aparece el usuario eliminado, solo el ID; lo mismo al crear un usuario nuevo».

**Causas raíz:** (1) `AuditRow` condicionaba el botón a `raw` (JSON de `details`), así que todo registro con `details` vacío (p. ej. logout) nacía sin Detalle aunque el modal tiene acción/actor/IP/fecha/ID que mostrar; (2) la mayoría de `auditNow` guardaba solo `entityType`/`entityId`: en `user.create` viajaba rol y URL pero nunca nombre/correo, y en `user.delete` ni eso —y para cuando se audita, la fila ya fue borrada y nadie puede resolverla—; (3) la resolución del titular en frontend era por orden de claves sin mirar el tipo (`formTitle || entityName || userName…`), así que en un alta de usuario con entidad de contexto el titular era la entidad o el UUID; (4) si había nombre, la fila del ID se ocultaba y los campos salían con claves técnicas (`accessUrlId`, `scopeEntityId`, roles y visibilidades como códigos).

**Cambio (frontend + backend):**
- Backend — nuevo `backend/utils/auditTarget.js` (snapshots puros por tipo: `userName`/`userEmail`/`userRole`, `entityName`/`entityCode`, `formTitle`, `categoryName`/`categoryCode`, `accessUrlSlug` + contexto, con `applyTargetSnapshot` que solo rellena huecos y jamás pisa un snapshot capturado antes de borrar). Los DELETE capturan el snapshot **antes** de borrar: `user.delete` (admin y entity_admin, desde `target`), `entity.delete`, `category.delete` y `access_url.delete`; `access_url.regenerate` guarda el slug anterior como titular y el nuevo como `newAccessUrlSlug`. Altas/ediciones/verificaciones de correo y reenvíos guardan `...userSnapshot(user)` (localAuth, entityAdmin, admin) y equivalentes de entidad/categoría/URL/formulario (incl. `form.visibility.changed`).
- `backend/repositories/audit.repo.js` — enriquecimiento central best-effort en dos caminos: al escribir rellena el snapshot desde la tabla del tipo si la fila aún existe (cubre auth/sesiones/reenvíos sin tocar cada sitio) y lo incluye en el payload SSE; al listar resuelve por lote (`ANY($1::uuid[])`, una consulta por tipo) los registros antiguos sin nombre cuyo objeto aún existe —crear/editar se corrigen solos; un usuario ya borrado antes de esta versión conserva el ID, ahora rotulado como «Sin nombre registrado»—.
- Frontend — `getAuditTarget(log, rt)` en `auditFormat.js` (titular **por tipo**: persona por nombre o correo, entidad por nombre, formulario por título, categoría por nombre, URL por slug; `secondary` con correo·rol·entidad/código) y `formatDetail` lo usa: «Eliminó el usuario «Ana Pérez»». `AuditRow` pinta el botón Detalle **siempre**. El modal presenta «Objeto afectado» con el elemento en grande, su contexto debajo, el tipo en humano (`Usuario (user)`) y el ID siempre visible y copiable; la tarjeta del actor ya no repite la entidad. «Campos del detalle» usa etiquetas humanas (`DETAIL_FIELD_LABELS`), traduce rol/visibilidad/origen/motivo, acorta los UUID con el completo en tooltip y oculta duplicados (tipo/ID ya mostrados, alias del titular, `scopeEntityId`/`accessUrlId` cuando ya hay nombre/slug); sin campos, dice «Sin campos adicionales» en vez de dejar un hueco. El buscador Spotlight indexa el nombre del objetivo y su ID.
- Pruebas nuevas: `backend/qa/audit-target-snapshot.test.js` (8) y `frontend/.../qa/audit-detail-target.test.js` (6).

**Verificación:** backend focalizado 21/21 (`audit-target-snapshot` + `audit-filter`) · frontend focalizado 10/10 (`audit-detail-target` + `audit-format-i18n`) · `node --check` 0 en tocados · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes) · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). **Hay que reiniciar el backend.**

### Tooltip negro premium en todo el sitio (sustituye al `title` nativo del navegador)

**Reporte:** «revisa cada página buscando botones, badges, cards y otros elementos sin información detallada que muestren el tooltip nativo negro del navegador; rediseña ese tooltip por defecto con fondo negro y letras blancas, moderno y premium, sin modificar el tooltip premium de las tarjetas KPI».

**Cambio (solo frontend):**
- Nuevos `src/components/ui/BlackTip.jsx` + `black-tip.css` (`.bk-tip`): fondo negro en capas (`#26262d→#0a0a0c` con luz radial superior), letra blanca 12px/600, anillo de luz degradado por máscara, filo superior luminoso, barrido único al abrir, flecha al centro del ancla según `data-side`, sombra profunda e `inset`, portal con volteo top/bottom y clamp al viewport, entrada 180 ms ease-out `[0.23,1,0.32,1]` y respeto a `prefers-reduced-motion`. Deliberadamente distinto del cristal `.cr-tooltip` de `Tooltip.jsx` (KPI), que queda intacto.
- Nuevo `src/components/ui/BlackTipManager.jsx`, montado en `App.jsx`: intercepta cualquier `[title]` restante (hover/foco), retira el atributo al programar (~420 ms, antes de que el nativo aparezca), muestra la misma caja negra en un portal imperativo único y lo restaura al salir; omite las anclas `data-bk-anchor` de `BlackTip` y su propio portal, y se oculta en scroll/resize/Escape.
- Migrados a `BlackTip` (quitando `title`): `RowAction` (AdminKit), `IconPill`/`Segmented`/botones de densidad (ListChrome), métricas/píldoras de `PublicFormCard`, badges de respuestas/vistas de `FormCard`, disparador del `FabSpeedDial`, botones del Builder (deshacer/rehacer/respuestas/estadísticas), copiar de `Audit`, presets de `AccentPicker` y badge verificado de `Inbox`. Se conservan en `title` solo donde envolver rompería el layout (`flex-1 min-w-0 truncate`, elementos con posicionamiento absoluto como los copiar de Inbox, celdas de gráficos/heatmap y el `ThemeToggle` con clases de layout externas): el gestor global los cubre igual, sin tooltip nativo visible. Prueba nueva `qa/black-tip.test.js` (4).

**Verificación:** focalizado 4/4 · `tsc` 0 · `oxlint` 0 errores en tocados · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin reinicio de backend por esta parte.

### Estadísticas: paridad 100% pantalla ↔ backend ↔ Excel/Word/PDF

**Reporte:** «revisa al detalle todas las páginas de estadísticas y todos los datos de formularios; corrige cualquier discrepancia y refleja la información actualizada correctamente en Excel, Word y PDF».

**Causas raíz:** (1) el fallback SSE (`_fallbackPoll`) se descartaba en todos los consumidores y el hook no resincronizaba al reconectar ni releía el token; (2) alcances divergentes (super_admin incluía `unlisted` en el agregado pero lo vetaba en el detalle; archivados alcanzables por slug; `visibility` NULL excluida por `<>` sin COALESCE); (3) `response_count` se ajustaba fuera de transacción y el borrado podía descontar sin fila; (4) sin snapshot de visibles, `skipped`/finalización castigaban preguntas nunca vistas y duplicados por envío contaban doble; (5) la exportación usaba otro denominador (`q.total`) que la pantalla, omitía «Sin responder», medias, dispositivos por formulario, acumulada y el heatmap.

**Cambio (frontend + backend):**
- Backend — `withTransaction` (db.js) para insertar/borrar respuesta + contador (`rowCount`); `visibleQuestionIds` en `meta` al enviar y `completionTime` saneado; `buildQuestionAnalytics` deduplica por envío y calcula `skipped` sobre lo visible; `computeCompletionRate` exportada con denominador snapshot; conversión con clamp 0–100; archivados fuera de `findPublishedBySlug`/`incrementViews`; `emitFormStatsChanged` en vista/publicar/visibilidad/archivar/borrar/duplicar/crear; `canSeeStats` super_admin = no privado; `publicAggregate` con denominador único (`sumPublicResponseCounts(all, counts)`).
- Frontend — `useRealtimeStats` relee token por `connect()`, cierra la anterior y emite `_resync` al reconectar tras caída; consumidores ya no descartan `_fallbackPoll` (Insights/EntityStats/Dashboard con `createRefreshScheduler` con trailing, Inbox suscrito); `responsesDeltaNatural` (ventanas naturales de 7 días) e `isPublishedStatus` (legados `visible`/`publico`) en `lib/statsWindow.js`; filtro `archived` de EntityForms por `isArchived`; `message` fuera del conteo de finalización; Sí/No localizado en `QuestionChart`.
- Exportación — denominador único (contestadas + sin responder) con fila «Sin responder», columna de promedio (media y `averageScore`), dispositivos y encuestados IDP por formulario, acumulada diaria, heatmap día×hora en la vista general, cuota y estado real en destacados, porcentaje a 1 decimal y aviso de truncamiento de muestras. Claves `exportAverage`/`exportSkipped`/`exportCumulative`/`statusArchived` es/en.
- Pruebas nuevas: `backend/qa/stats-parity.test.js` (9) y `frontend/.../qa/stats-realtime-parity.test.js` (9); `qa/export-probe.js` ampliado a 126.

**Verificación:** backend focalizado 37/37 · frontend focalizado 34/34 · `qa:export` 126/126 · `tsc` 0 · `oxlint` 0 errores en tocados · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). **Hay que reiniciar el backend.**

### Auditoría: Reconectar recarga la Bitácora completa (y el SSE ya trae el Actor)

**Reporte:** «cuando gestiono algún elemento la tabla se actualiza pero en Actor sale "Usuario no identificado / Sistema" y solo se arregla recargando; Reconectar no cambia nada. Quiero que Reconectar cargue solo la tabla, como una recarga de página».

**Causas raíz (dos):** (1) el evento SSE (`writeAudit`) llevaba `actorId`/`actorRole` pero no `actorName`/`actorEmail` —esos solo venían en el listado REST, del JOIN a `users`—, así que la fila en vivo caía al fallback de `formatActor`; (2) el botón Reconectar solo llamaba a `reconnect()` del hook, que reabre el `EventSource` sin pedir datos (y sin cerrar la conexión anterior: duplicaba fuentes), con un «ocupado» fingido por temporizador fijo de 1600 ms.

**Cambio (frontend + backend):**
- `Audit.jsx` — nuevo `handleReconnect`: `reconnect()` + `await load()` (la misma carga inicial: listado filtrado por grupo + global para las tarjetas, con el `loading` y la secuencia anti-carreras existentes). Solo se recargan los datos de la Bitácora; la página no se recarga ni se tocan retención/buscador/filtros. `ReconnectButton` espera esa promesa: su estado «ocupado» dura lo que dura la recarga real.
- `useRealtimeAudit.js` — `connect()` cierra primero la conexión anterior y limpia el temporizador de reconexión pendiente.
- `backend/repositories/audit.repo.js` — `writeAudit` resuelve `actorName`/`actorEmail` (`SELECT name, email FROM users WHERE id = $1`, best-effort) y los incluye en el payload SSE, igual que el listado; de paso, `broadcastAudit(log)` ya no encadena `.catch` sobre una función síncrona. Con esto la fila en vivo muestra el actor correcto al instante, sin esperar al botón.
- `backend/qa/audit-filter.test.js` (+3) — el payload SSE lleva el actor resuelto, Reconectar recarga con `load()` sin recargar la página, y el hook cierra antes de abrir.

**Verificación:** backend focalizado 13/13 · frontend `audit-format-i18n` 4/4 · `node --check` 0 en tocados · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes) · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). **Hay que reiniciar el backend** para cargar el enriquecimiento del SSE.

### Valoraciones: el texto de cada estrella/número es editable en el builder

**Reporte:** «quiero que el texto que determina la valoracion de cada estrella o numero sea editable en el canvas o en la configuracion del campo en el builder».

**Diagnóstico:** el descriptor de cada valor salía solo del diccionario (`ratingRange*`: Pésimo…Excelente) y `FieldRenderer` pasaba `scale={fieldScale}` a unos componentes que reciben `min`/`max` sueltos: la escala configurada ni siquiera llegaba al pintado.

**Cambio (frontend + backend aditivo):**
- `frontend/AIFormBuilder/src/lib/fieldTypes.js` — `scale.labels[]` (un texto por valor, alineado por posición; `""` = palabra por defecto), `scaleStepLabel()` con prioridad rótulo propio → anclas `minLabel`/`maxLabel` → defecto, y `RATING_RANGE_LABEL_KEYS` compartido.
- `src/components/builder/FieldSettings.jsx` — la configuración de la escala gana una entrada por estrella/número (solo en `RATING_TYPES`), con la palabra por defecto como placeholder; al cambiar min/max la lista se re-dimensiona conservando lo escrito.
- `src/components/ui/Rating.jsx` — `ScoreRating`/`StarRating` aceptan `labels`/`minLabel`/`maxLabel` y el descriptor (letra pequeña junto a la nota, lectura en vivo y `aria-label`) usa el texto propio; sin él, comportamiento anterior. `FieldRenderer.jsx` pasa la escala resuelta (con `scale_i18n.labels` si existe) como props. Claves `scaleStepLabels`/`scaleStepLabelsHint` es/en en `LanguageContext.jsx`.
- `backend/utils/formNormalize.js` + `services/ai.service.js` — `normalizeScale` conserva `labels` (array o el objeto por valor de la IA) y solo emite la clave si algún valor trae texto: sin rótulos, la escala guardada conserva exactamente su forma anterior.

**Verificación:** frontend focalizado 4/4 (`qa/rating-step-labels.test.js`) · backend 8/8 (`qa/rating-scale-labels.test.js` + `classification-scale`) · `node --check` 0 en backend tocados · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes) · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). La prueba vieja `qa/rating-theme.test.js` sigue con 1 fallo preexistente de las clases del rediseño en oscuro (2/3 ya fallaba antes de este cambio). **Hay que reiniciar el backend** para cargar la parte de normalización.

### Builder: el campo de hora ya no se ofrece en el lienzo

**Reporte:** «necesito que elimines el campo de hora en el lienzo del builder».

**Cambio (solo frontend):** `time` pasa a `hidden: true` en `fieldTypes.js` (el mismo mecanismo con el que se retiró `rating`): la paleta del builder filtra los tipos ocultos, así que el «Selector de hora» ya no aparece en Avanzados ni se puede añadir al lienzo. Se retiran sus etiquetas del diccionario de `FieldPalette.jsx` y se añade `qa/time-field-retired.test.js` (3/3) como regresión. La definición se conserva oculta: los formularios que ya tienen un campo de hora lo siguen pintando y guardando igual; el formulario público y el backend no cambian.

**Verificación:** focalizado 3/3 · `tsc` 0 · `oxlint` 0 errores en tocados · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin reinicio de backend.

## Registro de cambios — 2026-12-11

### Formularios: filtrar, ahora calmado (fundidos largos y curva suave)

**Reporte:** «mejoro bastante pero quiero que la transición de salida
y entrada sea mas suave que no se tan brusca y rapida, por favor
implementa una animacion de entrada y salida mucho mas suave y
fluida, algo calmado».

**Diagnóstico (capturas de la sonda):** con la curva ease-out fuerte
anterior, a los 180 ms de salida las tarjetas ya estaban casi
invisibles: la curva concentra el cambio al principio y la cola
larga apenas se percibe, así que alargar duraciones a secas no
bastaba.

**Cambio (solo frontend, `filterMotion.js` + `FormsGrid.jsx`):**
curva simétrica suave `FILTER_EASE_CALM = [0.65, 0, 0.35, 1]` (arranca
y termina despacio, sustituye a `FILTER_EASE_OUT`), salida **0,5 s**
con relevo a los **530 ms**, entrada **0,6 s** con cascada
`min(index * 0.03, 0.12)`, y desplazamiento más corto
(`translateY(8px) scale(0.99)` al entrar, `-4px` al salir). El fundido
del estado vacío acompaña a 0,5 s. Con movimiento reducido, igual que
antes: relevo inmediato y fundido rápido. La coreografía en dos fases
(sin solapes) no cambia.

**Verificación:** sonda CDP repetida con capturas a los 180 ms
(tarjetas aún presentes fundiéndose despacio): **0 solapes visibles**
en los cuatro cambios de filtro y posiciones finales exactas ·
focalizado 22/22 · `tsc` 0 · `oxlint` 0 en tocados · `build` 0 ·
`qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes`
124/2 (baseline). Sin reinicio de backend.

### Formularios: al filtrar ya no se solapan las tarjetas (fuera el deslizamiento FLIP)

**Reporte:** «en la pagina de gestion del gestor de formularios como
aparecen tantos cards de formularios cuando cambio entre los filtros
de:Todos. Públicos, borradores, favoritos y archivados se solapan
entre si los formularios cuando se desaparecen y cuando aparecen,
necesito que esta transicion salir y entrar de los formularios en
dependencia del filtro debe ser suave y fluida sin trabarse, verifica
que esta sucediendo y arreglalo».

**Verificación (arnés temporal con el `FormsGrid` real + Chrome headless
por CDP, rectángulos de cada tarjeta cada 40 ms):** la versión anterior
seguía solapando —peor caso **23 372–52 768 px²** (hasta ~90 % de una
tarjeta) a mitad de transición— porque hacía las tres cosas a la vez:
las salientes flotaban en su celda con `popLayout` mientras las demás
se deslizaban (`layout` FLIP) **a través** de ellas, y al deslizarse
las que permanecen cruzaban sus trayectorias entre sí o con las
entrantes en su celda final. Sin solape permanente al terminar.

**Cambio (solo frontend):** desaparece el deslizamiento por la rejilla.
El nuevo `src/components/forms/FormsGrid.jsx` (compartido por panel,
Mis Formularios y portada vía `FormsBrowser`/`FilteredFormsList`)
filtra en **dos fases**: 1) las que salen y las que cambian de celda se
fundan en su sitio (0,22 s), sin que nada se mueva; 2) al relevo
(250 ms) las salientes salen del DOM y las recolocadas —ya en su celda,
invisibles— se funden al entrar con las nuevas (0,28 s escalonadas).
El cambio de celda nunca se ve en tránsito, así que no hay trayectorias
que cruzar ni tarjetas flotando. Sin `popLayout`/`layout`/`AnimatePresence`
de tarjetas; la carga inicial no anima y con movimiento reducido el
relevo es inmediato con fundido rápido. `filterMotion.js` pierde
`FILTER_LAYOUT_TRANSITION`/`FILTER_EASE_IN_OUT` y gana las constantes
de fase. Sustituye el enfoque por-simulación de la entrada anterior
(«filtrar entra/sale suave»), cuyo deslizamiento era la causa.

**Verificación:** sonda CDP tras el arreglo: **0 solapes visibles** en
Todos→Favoritos, Favoritos→Todos, Todos→Archivados y
Archivados→Borradores, con capturas intermedias limpias · focalizado
22/22 · `tsc` 0 · `oxlint` 0 en tocados · `build` 0 · `qa:brand` 0
conflictos (1 congelamiento preexistente) · `qa:routes` 124/2
(baseline). Arnés y sonda retirados. Sin reinicio de backend.

### Formularios: filtrar entra/sale suave en inicio, panel y Mis Formularios

**Reporte:** «tanto en la pagina de inicio en el filtro de formularios como
en la pagina de panel de gestion del gestor de formularios en la
seccion:Tus formularios y la pagina de Mis formularios la trasicion en el
filtro de esos formularios cuando aparecen y cuando desaparecen, quiero
que esa trasicion sea mucho mas suave que no se tan brusca».

**Causa raíz:** había dos sistemas distintos y ninguno deslizaba a las
tarjetas que permanecían. Panel/Mis Formularios (`FormsBrowser`) fundía
entrar/salir en 0,15 s con `popLayout` pero las que se quedaban saltaban a
su nueva celda; la portada (`FilteredFormsList` + `useFilterAnimation`)
usaba keyframes CSS de 460 ms, también sin reubicar a las que permanecían.

**Cambio (solo frontend):**
- `src/components/forms/filterMotion.js` (nuevo) — movimiento único
  compartido: `getFilterMotion` (enter/exit 0,28 s, ease-out fuerte
  `[0.23, 1, 0.32, 1]`, desplazamiento corto `translateY(10px) scale(0.98)`
  al entrar y `-6px` al salir, cascada ≤0,08 s) y
  `FILTER_LAYOUT_TRANSITION` (0,35 s, ease-in-out fuerte
  `[0.77, 0, 0.175, 1]`) para que las que permanecen se deslicen a su nueva
  celda. Con `prefers-reduced-motion`: solo opacidad, 0,12 s, sin
  desplazamiento ni deslizamiento.
- `FormsBrowser.jsx` (panel «Tus formularios» y Mis Formularios) — usa el
  módulo compartido: las tarjetas llevan `layout` + la transición de
  deslizamiento; `initial={false}` mantiene fuera la animación de carga.
- `FilteredFormsList.jsx` (portada) — reescrito sobre Motion con el mismo
  movimiento (`AnimatePresence` + `popLayout` + `layout`); se retiran el
  hook `useFilterAnimation` y los keyframes de `FilteredFormsList.css`
  (queda solo la rejilla). Sin `will-change` permanente por tarjeta.

**Verificación:** focalizado 21/21 (`forms-filter-animation`,
`home-performance`, `role-auth-empty-state-copy`,
`dashboard-single-load`, `form-card-performance`) · `tsc` 0 · `oxlint` 0
en tocados · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento
preexistente) · `qa:routes` 124/2 (baseline). Sin reinicio de backend.

### Rendimiento: el acceso al panel es ~3,5× más rápido (bcryptjs 12 → 10, con migración)

**Reporte:** «cuando un usuario ingresa las credenciales y le da al botón
entrar se demora tanto en acceder al panel de gestión».

**Medición antes de tocar:** `bcryptjs` (JS puro) a coste 12 —el que tenía
`ROUNDS`— tardaba **~485 ms por comparación** en esta máquina (coste 11:
~170 ms; coste 10: ~95 ms; cada punto son 2×). El login inexistente medido
contra el backend corriendo: 349–603 ms. El resto de la ruta (lookup,
sesión, auditoría) son milisegundos: el coste dominaba.

**Cambio (backend, 3 archivos):**
- `backend/utils/password.js` — `ROUNDS` 12 → 10, más `hashCost()` y
  `needsRehash()`. Ojo: comparar lee el coste del hash guardado, así que
  bajar el número a secas no acelera a ningún usuario existente.
- `backend/controllers/localAuth.controller.js` — tras verificar la
  contraseña, si el hash viene de otro coste se re-hashea en segundo plano
  (fire-and-forget) vía el nuevo `updatePasswordHash`: el primer acceso tras
  el despliegue paga el coste viejo **una** vez; los siguientes, el nuevo.
  Además dejan de bloquear la respuesta el reset de intentos, la expulsión
  de sesiones por rol y las auditorías del login. `createSession` sigue
  awaited a propósito: `protect` valida la fila de sesión en cada petición
  y el token no debe llegar antes de que exista.
- `backend/repositories/user.repo.js` — `updatePasswordHash` (solo toca
  `password_hash` y `password_set_at`).

**Verificación:** instancia aislada en el puerto 8001 contra la misma BD,
con un usuario desechable de hash a coste 12 (creado y borrado por la sonda
temporal, ya retirada): login #1 1293 ms → hash migrado a 10 → login #2
**374 ms**; inexistente 221 ms. `node --check` 0 en tocados · `test:mail`
13/13 (zona no tocada). **Hay que reiniciar el backend** para cargar el
cambio; el frontend no se toca.

### Rendimiento: exportar estadísticas ~2-4× más rápido (charts sin supersampling)

**Reporte:** «cuando le doy al botón de exportar en las estadísticas se
demora tanto en descargar el documento».

**Medición (arnés temporal en Chrome headless contra Vite, formulario
sintético de 30 preguntas / 32 charts con datos distintos por pregunta):**
dibujar los charts a SS=2 (1920 px de ancho) costaba 625 ms y generaba
**7,13 MB de PNG**; XLSX 2440 ms / 6,59 MB, DOCX 1883 ms / 6,84 MB y
**PDF 6423 ms** (jsPDF re-codifica cada PNG). Los tres documentos muestran
los charts a 640–780 px: la mitad de la resolución era peso muerto en las
tres fases caras (codificar, embeber, comprimir).

**Cambio (solo frontend):** `src/lib/exportCharts.js` — `SS` 2 → 1: se
dibuja a 960 px, que es lo que se incrusta. Sin cambios de formato ni de
contenido; el `ratio` de cada imagen no cambia y la sonda de Node (sin
canvas) ni se entera.

**Verificación:** mismo arnés, después: charts 241 ms / 2,38 MB · XLSX
1099 ms / 2,32 MB · DOCX 794 ms / 2,30 MB · PDF 1799 ms / 1,65 MB
(−55 %…−72 % de tiempo). Arnés retirado tras medir. Puertas:
`qa:export` 124/124 · `tsc` 0 · `lint` 0 en tocados · `build` 0 ·
`qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes`
124/2 (baseline). Sin reinicio de backend.

### Exportaciones: Provincia/Municipio guardados en inglés ya se localizan

**Reporte:** «siguen existiendo textos fijos como Provincia y Municipio que
aparecen como Municipality y Province» en los documentos exportados.

**Causa raíz:** no eran literales del generador, sino el `label` guardado en
el formulario: las plantillas/IA crean el campo de provincia con «Province»
y el de municipio con «Municipality», y al exportar el modelo copiaba
`q.label` tal cual. En pantalla ya se resuelve con `localizedStoredLabel`
(`QuestionChart`), pero la exportación no lo usaba — de ahí la asimetría.

**Cambio (solo frontend):**
- `exportService.js` — tres ayudantes en el modelo, con el mismo criterio que
  la pantalla: `questionDisplayLabel` aplica `localizedStoredLabel(label,
  type, t)` a la tabla resumen y a los títulos por pregunta;
  `breakdownOptionLabel` traduce «Yes»/«No» solo en preguntas `yes_no` (el
  backend los emite como dato canónico); `deviceDisplayLabel` traduce los
  navegadores (`Chrome`…`Other` → `browser*`) en el donut y la tabla, como ya
  hacen `Insights`/`EntityStats`. Una pregunta redactada por la persona y una
  opción «Yes» escrita por el autor en una radio se respetan tal cual.
- `qa/export-probe.js` (§11, +8 comprobaciones) — modelos reales es/en con
  etiquetas guardadas «Province»/«Municipality», opciones yes_no y
  navegadores «Chrome»/«Other»: el documento dice Provincia/Municipio, Sí/No
  y Otro según el idioma activo.

**Verificación:** `qa:export` 124/124 · `tsc` 0 · `lint` 0 errores en
tocados · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento
preexistente) · `qa:routes` 124/2 (baseline). Sin reinicio de backend.

### Exportaciones: fuera los textos fijos de los documentos

**Reporte:** «en los archivos que se exportan están apareciendo textos fijos
que no están integrados en el LanguageContext». Con la app en inglés, los
documentos salían mezclando español de literales del código.

**Literales que había:** «Panel ejecutivo» (chip Excel), «Dashboard
ejecutivo» (Word/PDF), «CubaGob» (cabeceras), respaldos de hoja
«Resumen»/«Graficos», el nombre `estadisticas-<fecha>`, el autor «Formly»
en metadatos y el error de formato no soportado del toast.

**Cambio (solo frontend):**
- `LanguageContext.jsx` — `exportBrand`, `exportDashboard` y
  `exportUnsupportedFormat` en es/en. Se retiran 7 claves muertas del
  bloque español (`Add`, `Empty`, …) que duplicaban a las `rank*` y
  rompían la paridad (1198 = 1198 tras la limpieza).
- `exportService.js` — el modelo gana `brand`, `dashboardTag` y
  `summaryTitle` resueltos con `t()`; ningún generador conserva un literal
  de idioma. El nombre de archivo sale de `t("insights")`
  (`estadisticas-…` / `insights-…` según el idioma) y la píldora del PDF
  mide su ancho con el texto ya traducido.
- `qa/export-probe.js` — el lector de diccionarios de la sonda cortaba mal
  el bloque `en` (los valores en español sobrescribían a los ingleses y
  ocultaban el fallo); corregido, la §11 comprueba el modelo real en ambos
  idiomas, que Excel/Word/PDF pintan esos campos y que el fuente no
  contiene los literales antiguos.

**Verificación:** `qa:export` 116/116 · `tsc` 0 · `lint` 0 errores en
tocados · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento
preexistente) · `qa:routes` 124/2 (baseline). Sin reinicio de backend.

### Fix: exportar a Excel fallaba en el navegador (`ws.columns` null)

**Reporte:** «No se pudieron exportar tus datos. Cannot read properties of
null (reading 'forEach')» al exportar estadísticas.

**Causa raíz (reproducida en Chrome headless):** solo Excel y solo en el
navegador. ExcelJS deja `_columns = null` hasta la primera columna/celda; la
hoja «Gráficos» del rediseño de exportación hacía `ws.columns.forEach` sin
haber escrito nada. En Node no se veía porque sin canvas no hay charts ni
hoja nueva.

**Cambio (solo frontend, 1 archivo):** en `exportService.js` los anchos de
la hoja de gráficos y de la portada se asignan con el setter
`ws.columns = [...]`. De paso, la portada ya aplica los anchos a las 8
columnas (las tarjetas KPI exteriores quedaban al ancho por defecto).

**Verificación:** arnés temporal en Chrome (retirado): xlsx OK 281 KB con
hojas portada+tablas+«Gráficos» y 3 imágenes; docx/pdf OK · `node --check` 0
· `lint` 0 en el tocado · `qa:export` 107/107 · `build` 0. Sin reinicio de
backend.

### Exportación de estadísticas: rediseño premium con charts en Excel, Word y PDF

**Objetivo (petición del usuario):** revisar el cambio sin commitear de
`exportTheme.js` y rediseñar los tres documentos exportados dibujando charts
modernos y premium en cada uno —incluido Excel—.

**Lo que traía `exportTheme.js`:** 21 líneas sin commitear — `ramp()`
monocroma, `seriesColors(palette, n)`, `NEUTRAL_SERIES`/`TRACK` y
`palette.track`/`palette.neutral` — de las que ningún generador se servía
todavía. El respaldo sin trackear `exportTheme-.js` (versión anterior) queda
intacto.

**Cambios (solo frontend, 4 archivos + 1 nuevo + sonda):**
- `src/lib/exportCharts.js` (nuevo) — `renderChartPng()`: dibuja en canvas
  (×2) y devuelve PNG, el único formato que aceptan ExcelJS/`docx`/jsPDF, así
  el mismo chart se incrusta en los tres documentos. Tipos: área suave con
  degradado y pico marcado (evolución diaria), barras horizontales con pista
  y degradado por barra (desglose por pregunta y destacados; «Otros» en
  gris) y donut con total al centro (dispositivos). Sin canvas devuelve
  `null` y el documento conserva la tabla gemela.
- `src/services/exportService.js` — el modelo gana `kind: "chart"`
  emparejado con su tabla (título compartido). Excel: portada con tarjetas
  KPI, chart de evolución en portada y hoja «Gráficos» con el resto. Word:
  métricas como tarjetas KPI y charts como imagen. PDF: métricas como
  tarjetas dibujadas y charts `addImage` con salto de página calculado.
- `src/contexts/LanguageContext.jsx` — `exportCharts` es/en y, de paso, las
  traducciones es de `recoverySentTitle/Body` (asimetría preexistente que
  tumbaba la §11 de la sonda).
- `qa/export-probe.js` — chequeos de paleta/charts del modelo y cuenta de
  tablas sin los `chart`.

**Contrato de datos intacto:** sin backend ni endpoints nuevos; los datos ya
viajaban en `analytics`/`insights`. Sin canvas, los documentos salen como
antes (solo tablas).

**Verificación:** `qa:export` 107/107 · visual en Chrome headless (arnés
temporal retirado; ajustado el techo del eje Y según la captura) · `tsc` 0 ·
`lint` 0 errores en tocados · `build` 0 · `qa:brand` 0 conflictos (1
congelamiento preexistente en `HomeHeroSection.jsx:418`) · `qa:routes` 124/2
(baseline). No requiere reiniciar el backend.

### Estadísticas: la barra del tooltip de destacados se pinta el día real de las respuestas

**Problema (reporte del usuario):** tras añadir el mes al tooltip, la barra
del chart seguía sin pintarse en el día en que se dieron las respuestas.
El detalle operativo permanece en `frontend/AIFormBuilder/AGENTS.md`.

**Causa raíz (sonda real de solo lectura):** hoy es 2026-12-11 y las
respuestas reales son de noviembre (13–30 nov, pico de 6 el 16 nov), pero
`historyFor` solo cubría los últimos 7 días naturales a cero y la serie
horaria del agregado, 14 días: el día pico ni entraba en la serie.

**Cambios:**
- `backend/services/insights.service.js` — `buildTopFormHistory` (pura,
  exportada): últimos 7 días distintos **con respuestas** de cada
  formulario (cronológico, con su hora pico); sin actividad, últimos 7
  naturales a cero. `computeInsights` pide la serie horaria de los 6
  destacados **sin cota temporal** en vez de la ventana de 14 días.
- `backend/repositories/response.repo.js` — `hourlyByForms(formIds,
  days = null)`: `null` = toda la actividad; con `days`, ventana reciente.
- `frontend/.../PrismTopForms.jsx` — con menos de 7 días con respuestas,
  barras y etiquetas ocupan solo sus huecos de 1/7 centrados.
- `backend/qa/top-forms-history.test.js` (nuevo) + aserciones en la
  prueba frontend del tooltip.

**Consecuencia visible:** al pasar el ratón sobre «Necesidades…», la
barra dorada del pico cae en el **16 nov (6 respuestas)** y el rango bajo
el eje lee «13 nov – 30 nov»; ya no sale el chart vacío de diciembre.

**Verificación:** sonda real por `computeInsights` (serie de noviembre
completa, pico incluido) · backend focalizado 14/14 · frontend 5/5 ·
`node --check` 0 · `tsc` 0 · `lint` 0 en tocados · `build` 0 ·
`qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes`
124/2 (baseline). Hay que **reiniciar el backend** para cargar el cambio.

### Estadísticas: el tooltip de «Formularios destacados» muestra el mes

**Objetivo (petición del usuario):** el tooltip al pasar el ratón sobre un
formulario destacado solo nombraba el día de la semana (titular del pico y
siglas del mini-histograma), sin el mes de las respuestas. El detalle
operativo permanece en `frontend/AIFormBuilder/AGENTS.md`.

**Cambios (solo frontend):**
- `src/components/analytics/PrismTopForms.jsx` — `dayMonthLabel`
  (`parseDateOnly` + `Intl.DateTimeFormat` es/en, día + mes abreviado; sin
  fecha válida, cadena vacía y texto anterior intacto). El pico muestra su
  fecha («LUNES 8 DIC · MEJOR DÍA») y bajo el eje de días va el rango con
  mes del histograma («1 dic – 7 dic»; si cruza de mes, «28 nov – 4 dic»).
  El `title` de cada barra también lleva día + mes.
- `src/components/analytics/PrismTopForms.css` — `.pt-mini-range` para el
  rango bajo el eje.
- `qa/top-forms-tooltip-month.test.js` (nuevo).

**Contrato de datos intacto:** sin cambios de backend (la fecha de cada día
ya viajaba en `history`); solo presentación. Lo ven las estadísticas
generales y las de entidad, que comparten el componente.

**Verificación:** focalizado 4/4 · sonda `Intl` es/en · `tsc` 0 · `lint` 0
en tocados · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento
preexistente) · `qa:routes` 124/2 (baseline).

### Panel «Tus formularios»: una sola carga de formularios

**Objetivo (con la OK explícita del usuario):** cerrar el pendiente de la
optimización del panel `form_creator`: unificar la doble carga
(`Dashboard.loadAll()` pedía la lista sin filtro para los conteos y
`FormsBrowser`/`useForms` otra filtrada para la rejilla), el doble refresco
SSE `general` con throttle de 900 ms y el parpadeo de conteos a cero al
recargar. El detalle operativo permanece en
`frontend/AIFormBuilder/AGENTS.md`.

**Cambios:**
- `backend/repositories/form.repo.js` + `controllers/form.controller.js` —
  opt-in aditivo `?includeArchived=true|1` en el listado con scope: una
  pasada devuelve activos y archivados. Sin el flag (y con
  `filter="archived"`) el comportamiento es el histórico.
- `src/pages/Dashboard.jsx` — el panel es el único dueño de la lista
  (`useForms({ includeArchived: true })`); los conteos salen de esa misma
  lista sumando solo activos (mismos totales que antes) y es el único
  suscriptor SSE, con recarga silenciosa.
- `src/components/forms/FormsBrowser.jsx` — en fuente controlada no carga
  ni se suscribe: filtra la lista del padre en cliente por pestaña y
  buscador con la misma semántica del servidor. Mis Formularios y el
  escaparate público conservan su carga propia intacta.
- `src/hooks/useForms.js` — modos `includeArchived`/`enabled`, petición en
  curso deduplicada y `silent` también en la rama autenticada.
- `src/hooks/useRealtimeStats.js` — `enabled=false` no abre el
  `EventSource`.
- `qa/dashboard-single-load.test.js` y
  `backend/qa/forms-include-archived.test.js` (nuevos).

**Consecuencia visible:** al archivar, desfavoritear o despublicar, la
tarjeta abandona al instante la pestaña que ya no cumple y los conteos se
recalculan sin petición extra (antes la tarjeta permanecía hasta la
siguiente recarga).

**Verificación:** sonda real de solo lectura (sin flag = solo activos; con
flag = unión exacta; publicados idénticos) · frontend focalizado 29/29 ·
backend focalizado 28/28 · `tsc` 0 · `lint` 0 errores en tocados ·
`build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) ·
`qa:routes` 124/2 (baseline).

## Registro de cambios — 2026-11-22

### Auto-refresco por SSE (sin recargar) de todas las páginas con estadísticas

**Objetivo (petición del usuario):** que cualquier página que muestre datos
estadísticos se actualice sola cuando entra o se borra una respuesta, **sin
recargar** la página. Cubre estadísticas generales (`Insights`), por formulario en
`super_admin`/`entity_admin` (`form_creator` no tiene página de estadísticas por
RBAC), de entidad, y las del inicio del sitio.

**Causa raíz / contexto:** el refresco en vivo es un SSE en memoria del proceso
(no hay triggers de BD): `emitStatsUpdated` difunde `stats_updated` a `general`,
`form:{id}` y `entity:{id}` al crear/borrar una respuesta. Ya lo consumían
`Insights`, `Analytics` y `EntityStats`; faltaban varios consumidores y la portada
pública (sin token, no puede usar SSE).

**Cambios (solo frontend, 7 archivos):**
- `src/pages/admin/PublicStats.jsx` — `useRealtimeStats({ general: true })`;
  `runSearch` a `useCallback` re-ejecutado con throttle de 900 ms.
- `src/pages/entity-admin/EntityForms.jsx` — `useRealtimeStats({ entityId:
  user?.entityId })`; `loadForms` a `useCallback` re-ejecutado con throttle de
  900 ms. Corrige `user?.entity?._id` → `user?.entityId` (mismo UUID que usa
  `EntityStats`).
- `src/pages/Dashboard.jsx` — `useRealtimeStats({ general: true })` refresca
  `loadAll` con throttle de 900 ms.
- `src/components/forms/FormsBrowser.jsx` — SSE en la vista autenticada
  (MyForms/parrilla); se omite en `guestMode`.
- `src/hooks/usePublicInsights.js` — sondeo cada 30 s en la portada pública (sin
  token no hay SSE); no toca `loading` y limpia el intervalo al desmontar.
- `src/hooks/useForms.js` — `load({ silent })` + sondeo cada 30 s en `guestMode`
  (silent no toca `loading`, sin parpadeo del skeleton).

**`form_creator`:** sin página de estadísticas (lo deniega `canSeeStatsPage`), así
que no hay superficie que cablear.

**Contrato de datos intacto:** sin cambios de backend ni persistencia; solo
suscripciones SSE y sondeos de solo lectura en el cliente.

**Verificación:** `tsc` 0 · `lint` 0 errores (solo warnings preexistentes) ·
`build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente en
`PrismGauge.css`, ajeno) · `qa:routes` 124/2 (baseline).

### Fix: 401 en el SSE de respuestas al cargar las estadísticas de un formulario

**Objetivo:** quitar el `401 "Authentication required"` que salía en la consola
del navegador al abrir las estadísticas de un formulario, sin cambiar el diseño
de esa página.

**Causa raíz:** el backend montaba `formRoutes` en `/api/forms` antes que
`responseRoutes` en `/api`. El `router.use(protect)` global de `form.routes.js`
se ejecutaba para cualquier path bajo `/api/forms` —incluido
`/api/forms/:id/responses/stream`— y `protect` solo lee la cabecera
`Authorization`, que `EventSource` no puede enviar. Rechazaba la petición con
401 antes de que el controlador leyera el token de la query.

**Cambio (solo backend, 1 archivo):**
- `backend/app.js` — `responseRoutes` se monta **antes** que `formRoutes`, con
  comentario explicativo. El resto de endpoints conservan su `protect` por ruta;
  `insightsRoutes` no comparte prefijo `/forms`.

**Contrato de datos intacto:** sin cambios de endpoints ni persistencia; solo el
orden de montaje.

**Verificación:** `node --check backend/app.js` 0 · SSE por query-token → 200
`: connected` (antes 401) · `GET /api/forms/:id` con header → 200 · sin header →
401 (protect intacto) · `/api/events/stats?token=…` → 200.

### Estadísticas: tooltip «holograma HUD», KPI cards más anchos y flecha que apunta al centro del icono

**Objetivo (petición del usuario):** rediseñar el acabado del tooltip a un estilo
«holograma HUD»; dar **más ancho** a la tarjeta del tooltip de los KPI de
estadísticas (para que el texto no se vea apilado); y que la **punta de la flecha
señale al centro del icono** disparador, no al centro del tooltip.

**Cambios (solo frontend, 3 archivos):**
- `frontend/AIFormBuilder/src/components/ui/crystal.css` — `.cr-tooltip` gana un
  acabado «holograma HUD»: borde de luz con barrido al abrir, marcas de esquina
  tipo visor, halo teñido con el acento y flecha con relleno `--tt-mid` y filete
  solo en las aristas que asoman (`[data-side]`). Solo `color-mix`/`var()`, sin hex
  de marca; respeta dark y `prefers-reduced-motion`.
- `frontend/AIFormBuilder/src/components/ui/Tooltip.jsx` — entrada con
  desenfoque que se aclara; flecha marcada con `data-side`; la **posición de la
  flecha se calcula en el `useLayoutEffect`** y se guarda en estado (en vez de leer
  los refs durante el render), apuntando al centro del ancla y limitada al borde
  del tooltip (`[8, tip.width - 8]`). Se retiran `SIDE_OFFSET`/`actualAlign` sin
  uso. El resto de consumidores del `Tooltip` heredan el rediseño sin tocar su
  contrato.
- `frontend/AIFormBuilder/src/components/analytics/KpiCard.jsx` — el `Tooltip`
  del KPI pasa de `maxWidth={240}` a `maxWidth={300}` (más ancho); se mantiene
  `side="top"`, `align="center"` (centrado sobre el icono ℹ) y `cursor-help`.

**Contrato de datos intacto:** sin cambios de backend ni persistencia; solo
presentación.

**Verificación:** `tsc` 0 · `lint` exit 0 (el único aviso en `Tooltip.jsx` es el
`only-export-components` preexistente; desaparecen los `react(refs)`) · `build`
exit 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente en
`PrismGauge.css`, ajeno) · `qa:routes` 124/2 (baseline) · QA 25/25.

### Estadísticas: mismo tooltip moderno de «Clasificación por Escala» en los KPI cards (Respuestas, Vistas Totales, Tasa de conversión, Finalización, Tiempo)

**Objetivo:** aplicar el mismo diseño de tooltip moderno (el `Tooltip` de cristal
del sistema) a los 5 KPI cards de estadísticas: Respuestas, Vistas Totales, Tasa
de conversión de respuestas, Finalización y Tiempo.

**Cambios (solo frontend, 1 archivo):**
- `frontend/AIFormBuilder/src/components/analytics/KpiCard.jsx` — el tooltip del
  card pasa de `StatTooltip` (group-hover + contenedor absoluto) al `Tooltip` del
  sistema (portal, variante cristal que sigue al acento vivo), el mismo del
  desglose de «Clasificación por Escala». El icono ℹ del label es el disparador
  (`cursor-help`, `shrink-0`); el contenido rotula título, descripción y lista
  de definición `label` + `value`. Colores neutros, sin hex de marca; respeta
  `prefers-reduced-motion`.

**Contrato de datos intacto:** sin cambios de backend ni persistencia; solo
presentación. `StatTooltip` se conserva en `Card.jsx` (lo usa `StatCard`).

**Verificación:** `tsc` 0 · `lint` 0 errores · `build` exit 0 · `qa:brand` 0
conflictos (1 congelamiento preexistente en `PrismGauge.css`, ajeno) · `qa:routes`
124/2 (baseline) · QA 25/25.

### Estadísticas: tooltip moderno que explica los números de «Clasificación por Escala»

**Objetivo:** en «Desglose de preguntas», los números de la pregunta de
**Clasificación por Escala** (`importancia`) —el promedio «2.8 / 8», el entero
«5 / 8» y el conteo de personas— no eran intuitivos. Se añadió un **tooltip
moderno** (el `Tooltip` de cristal del sistema) que, al pasar el ratón por encima,
explica qué significa cada cifra.

**Cambios (solo frontend, 2 archivos):**
- `frontend/AIFormBuilder/src/components/analytics/QuestionChart.jsx` — el número
  de la escala y la insignia de conteo se envuelven en `Tooltip`:
  - «2.8 / 8»: título «Qué significa» + lista que rotula `2.8` (puntuación media),
    `/ 8` (máximo de la escala) y `10` (personas que puntuaron), más el rango total
    «1–8».
  - Conteo: tooltip compacto «personas puntuaron esta opción».
  - Disparadores con `cursor-help`; colores neutros, sin hex de marca; respeta
    `prefers-reduced-motion`.
- `frontend/AIFormBuilder/src/contexts/LanguageContext.jsx` — 5 claves nuevas
  (`scaleInfoTitle/Avg/Max/Count/Range`) en es/en.

**Contrato de datos intacto:** sin cambios de backend ni persistencia; solo
presentación.

**Verificación:** `tsc` 0 · `lint` 0 errores · `build` exit 0 · `qa:brand` 0
conflictos (1 congelamiento preexistente en `PrismGauge.css`, ajeno) · `qa:routes`
124/2 (baseline) · QA 25/25.

## Registro de cambios — 2026-11-22

Resumen de las modificaciones de producto realizadas hoy. El detalle operativo
del frontend permanece en `frontend/AIFormBuilder/AGENTS.md` (§10).

### Estadísticas: «Desglose de preguntas» traduce Provincia/Municipio y muestra el número de la escala (`importancia`)

**Objetivo:** en «Desglose de preguntas» de las estadísticas, (1) las tarjetas de
**Provincia** y **Municipio** se rotulaban en inglés (p. ej. «Province»,
«Municipality»); (2) la pregunta de **Clasificación por Escala** (`importancia`)
no mostraba el **número de la escala** elegido por cada persona (solo contaba
cuántas la puntuaron).

**Causa raíz:**
1. `QuestionChart.jsx` usaba `question.label` crudo como título; los formularios
   creados por IA/plantillas guardan la etiqueta por defecto en inglés (coincide
   con `FIELD_DEFS[type].label`), así que la tarjeta salía en inglés aunque el
   subtítulo ya pasaba por `t("field_"+type)`.
2. El backend ya calculaba `averageScore` por opción, pero el frontend lo
   descartaba y la escala (`min`/`max`) no viajaba al cliente: sin contexto para
   mostrar «2.8 / 8».

**Cambios:**
- `backend/services/analytics.service.js` — la rama `importancia` añade `scale`
  (`{ min, max, minLabel, maxLabel }`) al payload de la pregunta (campo de
  lectura nuevo; `averageScore` ya se calculaba).
- `frontend/AIFormBuilder/src/components/analytics/QuestionChart.jsx` — el título
  usa el nombre de tipo traducido por `LanguageContext` cuando la etiqueta sigue
  siendo el valor por defecto en inglés; nuevo `ImportanciaBreakdown` que muestra
  por opción el promedio de la escala («2.8 / 8») y cuántas la puntuaron, con la
  paleta Prism y respeto a `prefers-reduced-motion`.

**Contrato de datos intacto:** sin migración ni cambios de endpoints; solo se añade
un campo de lectura (`scale`) y se usa el `averageScore` existente.

**Verificación:** backend 10/10 · sonda real (13 respuestas) `scale={1,8}` +
`averageScore` por opción · frontend QA 25/25 · `tsc` 0 · `lint` exit 0 ·
`build` exit 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente en
`PrismGauge.css`, ajeno) · `qa:routes` 124/2 (baseline).

## Registro de cambios — 2026-11-16

Resumen de las modificaciones de producto realizadas hoy. El detalle operativo
del frontend permanece en `frontend/AIFormBuilder/AGENTS.md` (§10).

### Estadísticas: total de respuestas por pregunta

**Objetivo:** hacer que la cantidad de respuestas de cada pregunta en «Desglose
de preguntas» coincida con el total de respuestas de la encuesta, tanto en la
estadística general como en la de un formulario concreto.

**Causa:** el KPI usaba todas las respuestas enviadas, mientras cada tarjeta
usaba solo las que contestaron esa pregunta. Los envíos parciales (preguntas no
obligatorias u ocultas por condición) hacían que cada tarjeta mostrara un total
distinto sin explicar la diferencia.

**Cambios:**

- `backend/services/analytics.service.js` — cada pregunta declara `responses`
  (total de la encuesta), `total` (contestadas, se conserva) y `skipped`
  (en blanco).
- `frontend/AIFormBuilder/src/components/analytics/QuestionChart.jsx` — las
  tarjetas muestran el total de la encuesta y añaden el segmento «Sin
  responder» en preguntas de valor único; en multiselección, ranking, escala y
  texto libre se indica aparte.
- `frontend/AIFormBuilder/src/contexts/LanguageContext.jsx` — clave
  `notAnswered` en español e inglés.
- `frontend/AIFormBuilder/src/services/exportService.js` — la cobertura del
  informe usa contestadas/total.
- `backend/qa/analytics-question-totals.test.js` — 4 pruebas del contrato.

**Verificación:** backend 14/14 pruebas; sonda real con 8 respuestas (todas las
preguntas devuelven `responses=8` y `total + skipped = 8`); sonda CDP con las 13
tarjetas mostrando «8 respuestas»; `/api/insights` cuadra (9 = 8 + 1). Puertas
frontend: `tsc` 0, `lint` 0 errores, `build` 0, `qa:brand` TODO CORRECTO,
`qa:routes` 124/2 (baseline preexistente).

## Registro de cambios — 2026-11-12

Este registro resume las modificaciones de producto realizadas hoy. El detalle
operativo del frontend permanece también en `frontend/AIFormBuilder/AGENTS.md`.

### Campo «Clasificación por Escala» (`importancia`)

**Objetivo:** completar el campo existente del builder y del formulario que
responde la persona, conservando el identificador `importancia`, las respuestas
JSON existentes y la compatibilidad; no se añadió un tipo duplicado ni una
migración de base de datos.

**Builder y definición del campo**

- `frontend/AIFormBuilder/src/lib/fieldTypes.js` registra `importancia` como
  campo con opciones y escala; `createField` proporciona opciones con IDs
  estables y una escala inicial configurable.
- `frontend/AIFormBuilder/src/components/builder/FieldPalette.jsx` muestra el
  nombre localizado «Clasificación por Escala» / “Classification by scale”.
- `frontend/AIFormBuilder/src/components/builder/FieldSettings.jsx` configura
  opciones, límites y etiquetas de la escala, permite reordenar opciones,
  limita «Otros» a una sola opción y mantiene los datos condicionales al cambiar
  temporalmente su configuración.
- `frontend/AIFormBuilder/src/components/builder/ValidationSettings.jsx`
  presenta una vista previa basada en las opciones y el rango configurados, no
  en una escala fija.
- `frontend/AIFormBuilder/src/contexts/LanguageContext.jsx` incorpora las
  etiquetas y mensajes nuevos en español e inglés.

**Normalización y respuesta**

- `backend/utils/constants.js` incorpora `importancia` a los tipos y campos con
  opciones, y define `SCALE_FIELD_TYPES` sin mezclar este campo con los ratings
  numéricos de una sola respuesta.
- `backend/utils/formNormalize.js` reconoce el alias «Clasificación por
  Escala», conserva la escala, las opciones y la marca `isOther`, y evita
  convertir este campo a `score_rating` por una descripción que empiece con
  números.
- `frontend/AIFormBuilder/src/lib/classificationScale.js` centraliza la
  obtención de filas, normalización tolerante de respuestas anteriores,
  actualización de puntuaciones y validación del rango.
- `frontend/AIFormBuilder/src/lib/validate.js` valida la respuesta del campo:
  puntuaciones enteras dentro del rango, completitud de las filas visibles y
  texto y puntuación para «Otros» cuando se activa. Las puntuaciones repetidas
  entre elementos son válidas.
- `frontend/AIFormBuilder/src/components/public/FieldRenderer.jsx` conecta el
  campo con `PremiumImportancia`, compartido por la vista previa interactiva y
  el formulario publicado.
- `frontend/AIFormBuilder/src/components/ui/PremiumImportancia.jsx` y
  `PremiumImportancia.css` presentan los elementos, sus puntuaciones y el flujo
  de respuesta libre «Otros».
- Al activar «Agregar Otros», la persona puede escribir su respuesta y
  asignarle una puntuación. La opción de respuesta «Otros» se conserva
  diferenciada de la opción condicional configurada por el creador.
- Se retiró de la vista previa y de la respuesta la fila duplicada «Elemento
  adicional» que aparecía debajo de «Otros». Sus controles de configuración se
  mantienen disponibles en el builder, tal como se solicitó.
- Los controles y validaciones nuevos tienen textos ES/EN; no se cambió el
  esquema de almacenamiento ni se requiere migración.

**Selector de escala y corrección visual**

- Se reemplazaron los botones numéricos por `ChronoSelect`, cuyas opciones se
  generan a partir de los extremos de escala configurados y cuyo valor inicial
  es `#`. El selector cerrado conserva un ancho compacto de 4.5 rem.
- La inspección del menú abierto mostró la causa del texto aparentemente
  blanco: el portal del menú heredaba el ancho compacto del selector (72 px) y
  no dejaba espacio a las etiquetas. `ChronoSelect` admite un ancho mínimo
  independiente para el menú; la escala usa 96 px y la posición se limita al
  viewport.
- El `#`, el valor seleccionado y las opciones usan el token `--fg`. Se
  comprobó el color calculado con ambos temas: `rgb(15, 23, 42)` en claro y
  `rgb(233, 237, 244)` en oscuro. En una vista de 320 px, el menú conservó sus
  96 px, mostró las cinco etiquetas y quedó dentro de la pantalla.
- `frontend/AIFormBuilder/src/components/ui/chronoSelectUtils.js` contiene el
  cálculo del ancho mínimo, con regresión en
  `frontend/AIFormBuilder/qa/classification-scale.test.js`.

**Pruebas del campo**

- `backend/qa/classification-scale.test.js` cubre el tipo canónico, límites,
  opciones, `isOther` y alias.
- `frontend/AIFormBuilder/qa/classification-scale.test.js` cubre filas
  condicionales, valores por defecto y heredados, límites, obligatoriedad,
  valores repetidos, activación de «Otros», uso de `ChronoSelect` y el ancho
  mínimo independiente del popup.
- Verificación ejecutada: `node --test qa/classification-scale.test.js
  qa/conditional-fields.test.js` en el frontend, 22 pruebas aprobadas; el
  runner mostró un aviso de que el puerto WebSocket 24678 ya estaba ocupado.
- Verificación visual del selector abierto: en claro y oscuro, en la vista
  previa y en el renderizado del componente usado por el formulario publicado;
  las opciones tuvieron ancho visible y color computado acorde al tema.
- `npm run build` terminó correctamente, con advertencias existentes de
  `@utility` y del tamaño de chunks. El lint enfocado terminó con código 0 y
  señaló dos identificadores sin uso preexistentes en `ChronoSelect.jsx`
  (`X` y `language`).

### Condiciones «Misma Pregunta» y autodescripción de Género

- `frontend/AIFormBuilder/src/components/builder/FieldSettings.jsx` construye
  las opciones de la condición de Género desde el mismo `field.customOptions`
  que se usa al responder; así los valores personalizados coinciden entre
  configuración y selección.
- `frontend/AIFormBuilder/src/components/public/FieldRenderer.jsx` compara las
  opciones de Género por identidad entre español e inglés, y renderiza el campo
  de autodescripción cuando se selecciona «Prefiero autodescribir mi
  identidad».
- `frontend/AIFormBuilder/src/components/public/FormView.jsx` revalida el
  campo al editar la autodescripción, exige texto si esa opción está activa y
  envía el texto escrito como respuesta, no la etiqueta que activa la
  condición. La solución aplica tanto a la vista previa interactiva como al
  formulario publicado.
- `frontend/AIFormBuilder/src/lib/fieldTypes.js` habilita los catálogos
  personalizables de Género y nivel de escolaridad; excluye los campos de
  nomenclátor del editor genérico de opciones.
- `frontend/AIFormBuilder/src/contexts/LanguageContext.jsx` incluye los textos
  bilingües de esta experiencia.

### Contraste de elementos del formulario

- `frontend/AIFormBuilder/src/components/public/FormView.jsx` fija en blanco
  (`#ffffff`) el número de pregunta y el texto del botón de envío sobre el
  fondo de acento, tanto en la vista previa como en la publicación.

### URL para compartir el formulario

- `backend/app.js` prioriza, entre las direcciones de red detectadas, la IPv4
  configurada en `FRONTEND_URL`, evitando que el orden de interfaces virtuales
  cambie el enlace de red mostrado al compartir.
- La respuesta del endpoint conserva el contrato `{ ips, networkUrls,
  frontendPort }`; no se codificó una IP fija.
- La comprobación de la lógica local confirmó que se prioriza el host
  configurado; `node --check app.js` y `GET /api/health` respondieron
  correctamente.