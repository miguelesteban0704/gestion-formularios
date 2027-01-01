# AGENTS.md

Ver `frontend/AIFormBuilder/AGENTS.md` para las reglas del proyecto frontend.

### 2027-01-01 — Bitácora: revisión completa del modal Detalle y tabla real de modificaciones sin diffs inventados

**Revisión y ajustes finales (backend + frontend):** se revisó el flujo completo del modal de Detalle (`AuditRow` → `setDetailLog` o `?logId=` → `adminApi.auditLog` → `getAuditLogById`/`listAuditLogs` en `audit.repo.js`: `sanitizeAuditDetails` → `loadHistoryForLogs` → `attachReconstructedChanges` → `enrichLogDetails` → `AuditDetailModal` en `Audit.jsx`). Las modificaciones (`isAuditModification`: `update`, `toggle`, `regenerate`, `publish`, `visibility.changed` y ahora también `logo.delete`) pintan siempre la tabla real `<table class="adt-diff-table">` de `AuditChangesTable` (columnas `auditDetailChangedField`/`auditDetailBefore`/`auditDetailAfter` bajo `auditDetailModifiedTitle`, `th[scope="col"]` y `th[scope="row"]`, celdas con `FieldValue` y fila `—` para valores borrados); si `getAuditChanges` devuelve `null` muestran `<p class="adt-diff-empty">` con `auditDetailNoChanges` (ES/EN), nunca un `<dl>` plano ni diffs inventados. Altas y acciones no modificativas (`*.create`, `form.duplicate`, borrados de elementos como `user.delete`/`form.delete`, `auth.password.changed`, `session.*`) conservan el `<dl class="adt-kv">` habitual.

**Cobertura `form`, `user`, `entity`, `access_url` (y `category`):** la captura nueva guarda `details.changes` con `buildAuditChanges`/`auditChangesFor` (formularios en `form.service.js`, usuarios/entidades/categorías/URLs en `admin.controller.js` y `entityAdmin.controller.js`), ahora incluido `clearFormLogo` (`form.logo.delete`, que antes pasaba `{}`, guarda `logo` previo y `after` sin logo). La reconstrucción histórica de registros antiguos (`backend/utils/auditReconstruct.js`) corre antes de `enrichLogDetails`, respeta siempre `details.changes` propio y parte de `stateFromEntry`: superpone sobre los detalles planos el post-estado de `changes` (`after` y claves de `before` ausentes en `after` como `""` conocido), resuelve el `status` posterior de `form.publish` antiguos desde el booleano `published` (en `405d358` `status` guardaba el estado previo y se invertían las publicaciones/despublicaciones encadenadas), toma `visibility` de `to` en `form.visibility.changed` y amplía los alias escalares de `form` (`description`, `isFavorite`, `isArchived`, `questionsCount`). `relevant` exige `k in beforeState && k in afterState` (solo campos que ESTE registro guardó y cuyo valor previo consta, distinguiendo «vacío conocido» de «desconocido»); `entityId` de `access_url` solo sale de `scopeEntityId`, `title` de `["title", "formTitle"]`, y los especiales `form.visibility.changed` (`from`/`to`) y `access_url.regenerate` (`accessUrlSlug`/`newAccessUrlSlug`) siguen intactos.

**Logo e imagen legibles en la tabla:** `FieldValue` (`Audit.jsx`) añade `· v<versión>` cuando la URL de `logo`/`image` trae `?v=` (sustituir un `.png` por otro `.png` ya no muestra Antes y Después idénticos) y conserva la URL completa en `title`; sin `<img>` de miniatura porque el archivo en disco se sobrescribe.

**Verificación:** backend focalizado 67/67 en secuencial (`audit-*` —incluye 4 pruebas nuevas en `qa/audit-changes-coverage.test.js`—, `admin-audit-detail`, `form-audit-notifications`, `image-block-persistence`, `admin-access-url-routes`, `entity-admin-access-url-routes`) · frontend focalizado 29/29 SSR en secuencial (`audit-*` —2 pruebas nuevas en `qa/audit-changes-table.test.js`— + `black-tip`) · `tsc --noEmit` 0 · `oxlint` 0 errores en tocados (solo warnings preexistentes) · `node --check` 0 · `vite build` exit 0 · `qa:export` 138/138 · `qa:brand` 0 conflictos semánticos (15 FROZEN preexistentes) · `qa:routes` 124/4 (baseline) · `git diff --check` limpio (solo avisos CRLF). Sonda real de solo lectura contra `formbuilddb` replicando `listAuditLogs` + `loadHistoryForLogs`: `suspiciousDeletes = 0` y `publishMismatch = 0` (form: 16 mods —6 directas, 9 reconstruidas, 1 mensaje honesto—; user: 10 —2 reconstruidas, 8 mensaje honesto—; access_url: 1 `regenerate` antiguo → mensaje honesto). El backend local con `npm run dev` (`node --watch`) ya recargó solo tras la última edición (verificado por `uptime` y `/api/health` 200 OK); en un despliegue sin `--watch` hay que **reiniciar el backend**, y el frontend basta recargarlo. Nota: parte del trabajo previo de esta tabla ya lo commiteó el usuario (`b40d3b2` y `9ed4c4c`); estos ajustes finales quedan **sin commitear**.

### 2027-01-01 — Builder: «Título SEO» y «Descripción SEO» conectados al título y la descripción del formulario

**Cambio (solo frontend):** el panel derecho «Diseño» → «SEO» y la cabecera/lienzo del builder comparten ahora el mismo texto en ambos sentidos, al instante y en un solo parche (`settings.seoTitle` ↔ `title`, `settings.seoDescription` ↔ `description`, conservando el resto de `settings` y llamando a `markDirty()`). Nuevo `frontend/AIFormBuilder/src/lib/formSeoSync.js` (`linkedSeoTitlePatch`, `linkedSeoDescriptionPatch`, `linkedSeoTitleValue`, `linkedSeoDescriptionValue`): los campos SEO muestran el título/descripción reales del formulario aunque `seoTitle`/`seoDescription` estén vacíos en formularios anteriores, y su `onChange` pasa por `onChange` de `SettingsPanel` en vez de `setSettings`. En `Builder.jsx` los tres editable inputs (barra superior, título y descripción del lienzo) usan los mismos parches para mantener sincronizado el panel SEO. Sin backend ni esquema nuevos: `SAVE_FIELDS` ya envía `title`, `description` y `settings`, y `PublicForm.jsx` sigue priorizando `settings.seoTitle || title`. Regresión nueva `qa/builder-seo-sync.test.js` (2, con SSR real de `SettingsPanel` en es/en y comprobación de los parches en `Builder.jsx`).

**Verificación:** focalizado 4/4 (`builder-seo-sync` + `form-title-i18n`) y vecinas del builder 22/22 · sonda CDP en Chrome real contra Vite + API: SEO → cabecera/lienzo al instante, lienzo → SEO al instante, y guardado persistido en ambos niveles (`title`/`description` y `settings.seo*`); formulario temporal borrado · `tsc` 0 · `oxlint` 0 errores en tocados (solo warnings preexistentes) · `vite build` OK · `qa:brand` 0 conflictos semánticos (15 FROZEN preexistentes) · `qa:routes` 124/4 (baseline). Sin reinicio de backend; basta recargar el frontend. Sin commitear.

### 2026-12-29 — Estadísticas por formulario: mismo cristal + sombra coloreada en sus tarjetas

**Cambio (solo frontend):** se aplicó el mismo diseño de cristal neutro con sombra translúcida de color debajo a las tarjetas de la página de estadísticas de un formulario (`Analytics.jsx`): los 5 `KpiCard` pasaron a usar la superficie `.kpi` dentro de `.kpi-shell` (mismo cristal `--surface` al 60 % + `backdrop-filter` y sombra coloreada por rol), los 4 `ChartCard` montan ahora la variante `glass` y el estado vacío usa `kpi-glass-shell` + `kpi-glass-card`. La raíz del panel fija `--kpi-tint: insightKpiTint(user)` (superadmin: acento guardado; gestor de entidad: `#001adb`; creador de formularios: acento de marca), igual que en `Insights`/`EntityStats`. `KpiCard` también gana el diseño en `Responses.jsx` por compartir el componente. Regresión `insights-chart-glass` actualizada para reflejar que `Analytics` ya usa `glass`. Verificación: 11/11 focalizadas, `tsc` 0, `oxlint` 0 errores, `vite build` OK. Sin backend; basta recargar el frontend. Sin commitear.

### 2026-12-29 — Estadísticas (super_admin y entity_admin): cristal neutro con sombra coloreada debajo, sin placa de fondo en KPI

**Reporte:** en los KPI y gráficas de Estadísticas de ambos roles el color se estaba aplicando como fondo translúcido dentro del card; se pidió convertir ese color en una **sombra translúcida debajo de cada tarjeta** (el cristal la recoge levemente) y **quitar el fondo translúcido con bordes radius arriba** que aparecía detrás de los KPI.

**Causa raíz de la placa superior:** `.kpi-grid::before` (`inset: -1.25rem; border-radius: 32px` con gradientes radiales de `--kpi-a/b/c` al 28 %) pintaba una lámina redondeada sobresaliendo 20 px detrás y por encima de las tarjetas. Y el relleno de `.kpi` / `.kpi-glass-card` mezclaba `color-mix(var(--kpi-tint) 22%, var(--surface))` directamente en el `background`, además de un halo `::after` dentro de la esquina inferior.

**Cambio (solo frontend):**
- `src/index.css` — eliminada la regla `.kpi-grid::before` (y las variables `--kpi-a/b/c`). Nuevo patrón de dos capas por tarjeta: envoltura `.kpi-shell` (KPI) / `.kpi-glass-shell` (gráficas y estado vacío) con `position: relative`, cuyo `::before` (`top: 34%; bottom: -14px; left/right: 7%; filter: blur(26px); background: var(--kpi-tint)`, opacidad 0,42 en claro y 0,58 en oscuro, subiendo un poco al hover) se pinta detrás del cristal (`z-index: 0`). El card (`.kpi` y `.kpi-glass-card`) queda con `z-index: 1`, sin `isolation: isolate`, fondo neutro `color-mix(in srgb, var(--surface) 60%, transparent)` (cero tinte en el relleno), `backdrop-filter: blur(28px) saturate(1.3)`, brillo fino superior (`::before`), sombra neutra de elevación y entrada `kpi-rise` con `backwards` (sin `transform` residual). Así el desenfoque del cristal toma la sombra coloreada real que tiene detrás/debajo y la recoge levemente. Eliminados los halos internos `.kpi::after` y `.kpi-glass-card::after`. Respaldos `prefers-reduced-transparency`, `prefers-reduced-motion`, `@supports not (backdrop-filter)` y hover adaptados a las envolturas.
- `InsightKpis.jsx` — cada `<article className="kpi">` va dentro de `<div className="kpi-shell">`; la rejilla solo fija `--kpi-tint` (`insightKpiTint(user)`).
- `ChartCard.jsx` — la variante `glass` monta `<div className={cn("kpi-glass-shell", className)} style={style}>` con `<section className="kpi-glass-card ...">` dentro, de modo que `className` (p. ej. `mt-5`) y `style` quedan fuera del cristal. El modo por defecto (`Analytics.jsx`, `Funnel`, `QuestionChart`) no cambia.
- `Insights.jsx` y `EntityStats.jsx` — conservan `--kpi-tint: insightKpiTint(user)` en la raíz (superadmin: `var(--color-brand-500)`, acento guardado en Ajustes; gestor de entidad: `MANAGED_ACCENT` `#001adb`); el estado vacío (`!hasData`) también usa `kpi-glass-shell` + `kpi-glass-card` en vez del `Card` opaco/spotlight (import `Card` retirado).
- Regresiones actualizadas: `qa/insight-kpi-uniform-tint.test.js` y `qa/insights-chart-glass.test.js` fijan: fondo sin `--kpi-tint`, ausencia de `.kpi-grid::before` y `.kpi-glass-card::after`, capa de sombra detrás del cristal, `--kpi-tint` por rol en SSR y `Analytics` sin `glass`.

**Verificación:** focalizado 11/11 (en secuencial, incluido `stats-performance`) · `tsc --noEmit` 0 · `oxlint` 0 errores en tocados (solo warnings preexistentes) · `vite build` `✓ built` · `qa:brand` 0 conflictos semánticos (15 FROZEN preexistentes) · `git diff --check` limpio. Sonda CDP en Chrome real contra Vite con las clases reales y muestreo de píxeles del PNG (pestaña temporal cerrada tras medir): fondo computado `color(srgb 1 1 1 / 0.6)` en claro y `color(srgb 0.0706 0.0824 0.1137 / 0.6)` en oscuro (neutro), `backdrop-filter: blur(28px) saturate(1.3)`, `isolation: auto`, `.kpi-grid::before` = `content: none`, `::before` de envoltura `rgb(157,78,221)` (super con acento morado de prueba) / `rgb(0,26,219)` (entidad); el cristal sale limpio arriba (`[250,247,255]`) y toma un velo leve del color de la sombra abajo (`[243,230,255]` / `[219,224,255]`) con sombra coloreada suave proyectada debajo tanto en claro como en oscuro. Sin cambios de backend; sin reinicio (basta recargar el frontend). Sin commitear.

### 2026-12-28 — Estadísticas/Respuestas: transición suave y Bandeja interactiva

**Cambio (solo frontend):** en `Analytics.jsx` la alternancia «Estadísticas/Respuestas» es un crossfade WAAPI interrumpible (240/150 ms, altura 260 ms) sobre dos paneles absolutos que permanecen montados; `Inbox` se precarga en idle y luego queda oculto con `content-visibility: hidden` (sin remount ni refetch). `FormPageHeader` usa una píldora activa única y persistente (`.fh-pill`) con deslizamiento `transform/width` y color/contador instantáneos (`transition: none`).

**Arreglo Bandeja:** en «Respuestas» no funcionaban filas ni buscador porque la caja propia del panel inactivo (oculta solo por `content-visibility`, que afecta a descendientes) seguía capturando hit-testing. Fix: `pointer-events: none/auto` por panel desde el instante 0 (incluido el fade-out) en `syncTabPanels`/estilos iniciales, más dependencias `[view, mountResponses, loading]` y guarda `inactive` nulo antes de montar `Inbox`. Confirmado en CDP real (fila abre drawer, buscador filtra/limpia) y regresión `qa/analytics-tabs-transition.test.js` (5).

**Verificación:** 35/35 focalizados · `typecheck` 0 · `oxlint` 0 errores (2 warnings preexistentes) · `build` 0 · `git diff --check` solo avisos CRLF. Sin backend. Sin commitear.

### 2026-12-27 — Bandeja de entrada: sidebar fluido y comprobación en vivo idéntica al campo publicado

**Bandeja (gestor de entidad y super_admin):** `src/pages/Inbox.jsx` y `src/pages/inbox.css` compartían 63 animaciones (`@property --ix-sweep`, escalonados por respuesta, haces `::after` infinitos) y un panel con `backdrop-filter` sobre el scroller, con lo que al abrir un grupo y hacer scroll las tarjetas se cortaban y el desplazamiento se interrumpía. Se retiraron las animaciones de entrada/escalonado y el brillo infinito (anillo estático completo), y el cajón pasa a fondo opaco `var(--surface)` sin `backdrop-filter`, manteniendo el chrome, hover y estados. Regresión `qa/inbox-drawer-scroll-fluidity.test.js` (3); sonda CDP en ambos roles: 0 animaciones activas/infinitas, 0 tarjetas recortadas y `backdrop: none`. De paso, Sí/No y «Address» se localizan desde el LanguageContext (`yesNoDisplay` en `src/lib/i18n.js`, `responseDisplay.js`, `Inbox.jsx`, `FieldRenderer.jsx`, `qa/yes-no-address-language-context.test.js`).

**Builder — «Comprobación en vivo»:** `ValidationSettings.jsx` mantenía un render paralelo (`PremiumSelect`, `PremiumImportancia` deshabilitado, `LikertMatrix` propio, `Input` genérico) que divergía del formulario publicado. Ahora `LivePreview` monta el propio `FieldRenderer` con el campo real, `answers`/`questions` locales, enlace Provincia→Municipio con `requires` y limpieza al cambiar de provincia, enrutamiento `<id>_other`, i18n y validación `validateField` + autodescripción de Género; la caja existe para todos los tipos y el input de mensaje de error ya no condiciona su presencia. `FieldSettings.jsx` pasa `allQuestions`; `FieldRenderer.jsx` y `Rating.jsx` aceptan `t` opcional y usan `useOptionalLanguage()`; `LanguageContext.jsx` gana `livePreviewTryIt` es/en y `useOptionalLanguage`. Regresión nueva `qa/builder-live-preview-parity.test.js` (4, compara SSR del widget contra `FieldRenderer` en 29 tipos × es/en) y actualización de aserciones obsoletas en `qa/province-municipality-chronoselect.test.js` y `qa/likert-matrix.test.js`.

**Verificación:** focalizado 81/81 · `typecheck` 0 · `oxlint` 0 errores · `build` 0 · `qa:export` 138/138 · `qa:brand` 0 conflictos semánticos (4 congelamientos preexistentes) · `qa:routes` 124/4 (baseline) · `git diff --check` solo avisos CRLF. Solo frontend; basta recargar. Sin commitear.

### 2026-12-27 — Builder: la imagen del «Bloque de imagen» persiste al guardar y reabrir sesión

**Reporte:** al subir una imagen de PC en un «Bloque de imagen», guardar, cerrar sesión y volver a abrir el borrador, la imagen no cargaba.

**Causa raíz (confirmada contra BD):** `ImageUpload.jsx` guardaba `URL.createObjectURL(file)` (`blob:https://…`), que es una URL de sesión del navegador: al guardar quedaba persistido en `forms.questions[].content` el `blob:` (confirmado en el borrador real `6e385c94-…`, pregunta `q_my3llso9_7898`, estado `draft`), pero al reabrir sesión ese objeto ya no existe y el navegador no lo puede resolver. La subida de logos ya usaba el patrón durable (`/api/forms/:id/logo` → archivo en disco + URL versionada); el bloque de imagen no.

**Cambio (backend + frontend):**
- Backend — nuevo endpoint `POST /api/forms/:id/image` (`multipart/form-data`, campo `image`, 8 MB, solo `image/*`), espejo del flujo de logo: multer en memoria, nombre `<formId>/<questionId>.<ext>` derivado del MIME en el servidor (el cliente no elige ruta ni extensión), escritura en `backend/public/form-images/` y respuesta con la URL durable `/form-images/<formId>/<questionId>.<ext>?v=<mtime>`. Servido como estático en `/form-images` con `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox` y `X-Content-Type-Options: nosniff`. Requiere `canWriteForm` (mismos predicados compartidos en `backend/utils/formAccess.js`, reexportados por `form.service.js`).
- Saneado de `blob:` heredados: `normalizeQuestionImageContent`/`sanitizeImageQuestions` vacían `content` cuando es `blob:` al leer (`formRepo.mapForm`), al crear/actualizar (`form.repo.js`) y al normalizar el cuerpo de guardado (`form.service.js`); `FieldRenderer.jsx` también rechaza `blob:` como defensa. Así un borrador antiguo muestra el marcador de posición y admite re-subir, en vez de un recurso roto.
- Ciclo de vida de archivos: `cleanupUnusedFormImages` borra al guardar las imágenes ya no referenciadas; `copyFormImages` duplica los bloques de imagen al duplicar un formulario (URLs reescritas al nuevo formId) y `removeFormImages` limpia la carpeta al borrar el formulario.
- Frontend — `ImageUpload.jsx` sube el `File` por `await onUpload({ file })` (sin `URL.createObjectURL`), muestra estado «Subiendo…»/error localizado y conserva vista previa solo mientras sube; `FieldSettings.jsx` llama a `formApi.uploadImage(formId, field.id, file)` y aplica `set({ content: data.content })` solo a ese campo (sin pisar otros cambios sin guardar). `formId` fluye `Builder.jsx` → `SortableField.jsx` (incluido en `mismasProps`) → `FieldSettings.jsx`. Proxy Vite `/form-images` + bypass del fallback SPA; claves `imageUpload*` es/en en `LanguageContext.jsx`.

**Verificación:** sonda E2E real contra backend (login → crear formulario → `POST /api/forms/:id/image` → 200 URL durable, `GET` 200 `image/png` byte-idéntico con CSP defensiva → reabrir en sesión nueva conserva la URL → `blob:` heredado saneado a `""` → borrar formulario limpia carpeta) 5/5 · backend `node --test --test-concurrency=1 qa/image-block-persistence.test.js` 4/4 · `node --check` 0 en los 8 archivos backend tocados · frontend `qa/image-block-persistence.test.js` + `qa/image-block.test.js` 4/4 y focalizado 15/15 (con `builder-live-preview-parity`, `yes-no-address-language-context`, `inbox-drawer-scroll-fluidity`) · `typecheck` 0 · `oxlint` 0 errores (solo warnings preexistentes) · `build` 0 · `qa:export` 138/138 · `qa:brand` 0 conflictos semánticos (4 congelamientos preexistentes) · `qa:routes` 124/4 (baseline) · `git diff --check` solo avisos CRLF.

**Operación:** **backend reiniciado** para cargar el endpoint y el estático `/form-images`; el frontend basta recargar. El archivo real del borrador reportado quedó servido en `/form-images/6e385c94-cd35-45e8-9146-2ec3085c14ec/q_my3llso9_7898.jpg?v=…` y la fila en BD ya guarda esa URL durable. Sin commitear.

### 2026-12-27 — IDP: corregir el `403 Forbidden` al responder formularios con identidad digital

**Reporte:** al pulsar «Responder con proveedor de identidad» el navegador abría
`https://idp.datys.cu/realms/CUBA/protocol/openid-connect/auth?...&redirect_uri=https%3A%2F%2F192.168.5.248%3A8000%2Fapi%2Fauth%2Fcallback...` y mostraba `Forbidden — You don't have permission to access this resource.`

**Causa raíz (verificada contra el IDP):** no era de la app ni de permisos de
cuenta. El WAF/Apache de `idp.datys.cu` responde `403 Forbidden` (cabecera
`server: Apache`, 199 bytes) a **cualquier** `redirect_uri` con IP literal:
`192.168.5.248` y `192.168.5.105` → 403; `localhost`, `portal.datys.cu` y
`example.com` → 200. `backend/.env` tenía `OIDC_REDIRECT_URI` (y los dos
retornos) apuntando a `https://192.168.5.248:…`, y `getRequestRedirects` usaba
el `Host` como fallback, que detrás del proxy de Vite es `127.0.0.1:8000` (otra
IP literal). El mismo problema ya estaba documentado el 2026-10-20 y había
vuelto al migrar la IP a `.248`.

**Cambio (backend + entorno):**
- `backend/.env` — `OIDC_REDIRECT_URI=https://localhost:8000/api/auth/callback`,
  `OIDC_LOGIN_REDIRECT_URI=https://localhost:5173/auth/callback`,
  `OIDC_POST_LOGOUT_REDIRECT_URI=https://localhost:5173/` (con comentario
  explicando la restricción del WAF). Se conservan `CLIENT_URL` y `FRONTEND_URL`
  con `.248` para compartir enlaces por LAN.
- `backend/controllers/auth.controller.js` — `getRequestRedirects` exportado con
  fallback `localhost` (nunca deriva del `Host`); nuevos helpers puros
  `allowedFrontendOrigins`/`resolveFinalFrontendBase` (lista blanca solo de
  entorno) para recordar el origen de entrada en `startLogin` y devolver al
  usuario a ese mismo origen en `handleCallback` (tanto el flujo de encuestado
  `?rid=` como el del panel `?token=`), evitando perder el borrador de
  `sessionStorage` al entrar por la IP de la red.
- Documentación en `frontend/AIFormBuilder/DESPLIEGUE.md` §4 y regresión nueva
  `backend/qa/idp-redirect-uri.test.js` (3).

**Limitación conocida:** el IDP redirige el navegador a `localhost:8000`, así
que el inicio de sesión con IDP solo funciona en el equipo donde corre el
backend (abrir la app en `https://localhost:5173`). Para que funcione desde
otros equipos de la LAN hace falta registrar un hostname en el client
`portal-public` del IDP y un certificado TLS para ese hostname.

**Verificación:** sonda real contra el IDP (URL exacta del reporte → 403
`server: Apache`; hostname `localhost:8000` → 200) · `GET
https://localhost:5173/api/auth/login?return=/f/prueba` → 302 con
`redirect_uri=https%3A%2F%2Flocalhost%3A8000%2Fapi%2Fauth%2Fcallback`, y esa
URL del IDP → **200** · `node --check controllers/auth.controller.js` 0 ·
`node --test qa/idp-redirect-uri.test.js qa/user-idp-upsert.test.js` 4/4.
**Reiniciado el backend** para cargar `.env` y el controlador; el frontend no
se toca.

### 2026-12-25 — Más ancho en el modal de vista previa, el canvas, las preguntas y el texto de Municipio

`dialogSize` gana `2xl` (`max-w-[1040px]`, antes `xl` = 880 px) y el modal de vista previa del builder pasa a `size="2xl"`; el contenedor `<form>` de `FormView` pasa de `max-w-xl` (576 px) a `max-w-3xl` (768 px), así que el bloque de preguntas crece tanto en el formulario publicado como en la vista previa (área útil 480 → 672 px); el contenedor del canvas del builder pasa de `max-w-[640px]` a `max-w-[760px]` (tarjeta 608 → 728 px a 1440 px). En `ChronoSelect.css` el área de texto del trigger (`.chrono-select-trigger .cs-main`) pasa a `flex: 1 1 auto; min-width: min(16rem, calc(100% - 3rem))` para TODOS los estados —antes solo `.cs-unlocked` con `12.5rem`—, de modo que ni «Selecciona primero una provincia» en el canvas ni «Municipios disponibles: N» al desbloquear en vista previa/publicado se recortan; la pastilla de la provincia y la flecha ceden espacio. Regresiones `qa/preview-modal-and-questions-width.test.js` (4) y `qa/chrono-select-ready-text-width.test.js` (4, con SSR real del placeholder del canvas). Verificación: sonda Chrome headless con CSS compilado (modal 1040 px, form 768 px, preguntas 672 px; canvas 760 px / tarjeta 728 px / placeholder 600 px a 1440 px; 0 recortes en 10 casos de aviso y 6 de canvas) · focalizado 30/30 · `tsc` 0 · `oxlint` 0 errores · `build` OK · `git diff --check` solo avisos CRLF. Solo frontend; basta recargar. Sin commitear.

> **Supersede:** la nota «Municipios disponibles: N» sin recortar el número» (`min-width: 12.5rem` solo bajo `.cs-unlocked`): el ancho ahora es `16rem` y aplica al área de texto de todo el trigger, incluido el placeholder del canvas.

### 2026-12-25 — Builder: corregir `t is not defined` en las ranuras de arrastre

`DropSlot` (`frontend/AIFormBuilder/src/pages/Builder.jsx`) usaba `t(...)` sin tener `t` en su ámbito tras la migración al `LanguageContext`; ahora llama a `useLanguage()` en el propio componente. Regresión SSR nueva `qa/builder-drop-slot-i18n.test.js` (rojo con el error exacto, verde tras el cambio). Verificación: focalizado 11/11 · `typecheck` 0 · `oxlint` 0 errores · `build` OK. Los 401 de `/api/auth/local/login` son intentos de login fallidos ajenos al builder. Solo frontend; basta recargar. Sin commitear.

### 2026-12-24 — Bitácora: «Detalles del elemento modificado / nuevo» y tabla antes/después

**Cambio (backend + frontend):** el modal Detalle rotula la sección según la acción (`Detalles del elemento modificado`, `Detalles del elemento nuevo` o `Campos del detalle` en el resto), con claves nuevas en `LanguageContext` ES/EN. En modificaciones con diferencias, una tabla «Campo | Antes | Después» reutiliza `DETAIL_FIELD_LABELS` y `FieldValue` y sustituye al volcado plano de campos; el JSON técnico sigue mostrando el registro completo.

**Datos:** nuevo helper puro `backend/utils/auditChanges.js` (`buildAuditChanges`/`auditChangesFor`) guarda en `details.changes = { before, after }` únicamente los campos que cambiaron, con claves legibles alineadas con el frontend (`is_active` de categorías resuelto a `isActive`). Lo capturan `user.update`, `updateEntity`, `updateCategory`, `toggleAccessUrl` y `regenerateAccessUrl` en `admin.controller.js`, y `user.update` y `access_url.regenerate` en `entityAdmin.controller.js`. Saneado de secretos y enriquecimiento de snapshots intactos; sin cambios de esquema (JSONB `details`).

**Verificación:** backend focalizado 23/23 · frontend focalizado 20/21 (único fallo preexistente ajeno: `settings localizes…`, `1 !== 2` en `superadmin-pages-i18n.test.js:417`) · `tsc` 0 · `oxlint` enfocado 0 errores (warnings preexistentes) · `node --check` 0 · `build` 0 · `qa:brand` 0 conflictos · `qa:routes` baseline · `git diff --check` OK (solo avisos CRLF). **Reiniciar el backend** para cargar la captura de `changes`; el frontend basta recargar. Sin commitear.

### 2026-12-23 — Builder: proteger Atrás/Adelante con cambios pendientes

**Causa raíz:** el listener del `BrowserRouter` podía procesar `popstate` antes que el guard instalado desde el efecto del builder; la ruta cambiaba y podía desmontar el guard antes de que apareciera la confirmación.

**Cambio (solo frontend):** el guard global se registra antes de montar `BrowserRouter`; el builder lo activa sincrónicamente en `useLayoutEffect` mientras haya cambios pendientes. Atrás y Adelante usan el mismo diálogo Guardar/Descartar/Cancelar y conservan el estado de navegación.

**Verificación:** regresiones focalizadas 18/18 · integración en navegador con `BrowserRouter` real (Atrás/Adelante, Cancelar, Guardar y Descartar) · typecheck 0 · lint enfocado sin errores (warning preexistente de `Sparkles`). Suite completa frontend 365/391; 26 fallos en pruebas de otras áreas del workspace, ninguno del builder.

### 2026-12-23 — Auditoría: abrir desde la campana el registro exacto

**Cambio:** nuevo `GET /api/admin/audit/:id`, exclusivo de `super_admin`, devuelve el registro saneado. Las notificaciones de auditoría muestran la acción y el objetivo localizados y abren la Bitácora con `?logId=…`; el detalle se carga aparte de los filtros, se cierra limpiando el parámetro y un registro borrado muestra un aviso localizado. Se conservan los destinos de las notificaciones de formularios. Sin cambios de esquema; reiniciar backend y recargar frontend al desplegar.

**Verificación:** backend focalizado 16/16 · frontend focalizado 13/13 · `typecheck` 0 · lint focalizado exit 0 (avisos de hooks) · `git diff --check` OK. Lint global bloqueado por el error de sintaxis preexistente `src/components/admin/AccessUrls.jsx:364`; build bloqueado porque `src/pages/admin/AccessUrls.jsx` importa `./usermodal.css`, que existe en `src/components/admin/`. No se alteraron esos cambios ajenos.

## Registro de cambios — 2026-12-23

### Toast global de conexión perdida y restaurada

**Causa raíz:** el sondeo aceptaba `/api/health` como prueba de internet (aunque la API local siga disponible sin internet). Además, el sistema de toast propio no admite `duration: Infinity` ni interpreta un `id` pasado en las opciones: el aviso desaparecía enseguida y no se podía descartar al reconectar.

**Cambio (solo frontend):** `ConnectionStatus` permanece montado globalmente, detecta `offline` de inmediato y confirma la recuperación con sondas externas. Los resultados tardíos no pisan eventos más recientes. El aviso persistente usa `duration: 0` y el identificador real que devuelve el store; textos localizados es/en. Regresión de sondas y cambios de estado, además de prueba en navegador del toast.

**Verificación:** regresión focalizada 2/2 · `typecheck` 0 · lint 0 · build OK · suite frontend 348/370 (los mismos 22 fallos preexistentes ajenos). Sin cambios de backend.

### Superadmin: corregir `t is not defined` en URLs de acceso

La fila `AccessUrlRow` usaba `t` para rotular su menú, pero `t` solo existe dentro de `AccessUrls`. La página ahora resuelve el texto localizado y lo pasa como prop a la fila. Regresión vista en rojo antes del cambio y verde después (7/7 URLs de acceso); typecheck y build correctos. Sin cambios de backend.

### 404: corregir `es is not defined`

La página «Página no encontrada» aún usaba `es` para dos textos después de migrar el resto de sus etiquetas a `LanguageContext`; la variable ya no estaba definida. Ahora esos textos también usan las claves existentes `notFoundHintDone` y `notFoundFooter`. Regresión focalizada en `qa/not-found-language.test.js`.

## Registro de cambios — 2026-12-22

### Cierre de sesión: tarjeta visible al menos 2 s y sin loader duplicado

El logout mantiene el card «Signing you out… / Cerrando sesión…» un mínimo de 2 s antes de redirigir. En `ProtectedRoute`, el logout ya no pinta además el `PageLoader`; las transiciones de login conservan su loader. Solo frontend.

### Mis Formularios: el filtro ya no repite la salida y la transición se siente continua

**Reporte:** al cambiar entre Publicados, Borradores y Todos, algunas tarjetas salían dos veces antes de mostrar la categoría elegida.

**Causa raíz:** respuestas de peticiones anteriores podían restaurar las tarjetas de la categoría previa; además, una animación CSS de entrada competía con la de `FormsGrid` sobre las mismas propiedades.

**Cambio (solo frontend):** `useForms` descarta resultados y estados obsoletos con una guarda por generación de petición; `FormsGrid` queda como único dueño de entrada/salida al retirar la animación CSS de `.fb-grid`. La transición comparte un recorrido suave de opacidad/transform, salida y entrada de ~250 ms, relevo sin pausa extra y soporte de movimiento reducido. Regresión de respuestas fuera de orden y actualización del test de carga.

**Verificación:** regresiones de filtros/plantillas/layout 14/14 · `typecheck` 0 · `build` OK · suite frontend 344/366 (22 fallos preexistentes ajenos, incluidos 2 checks del panel `dashboard-single-load`). Sin backend ni reinicio.

## Registro de cambios — 2026-12-21

### Builder: 20 px de aire a la derecha y 15 px más de altura en el header

**Reporte:** en la barra superior del builder, los botones de acciones quedaban pegados al borde derecho; al activar el hover el botón subía 1 px y el glifo crecía 7 %, lo que hacía aparecer un scroll interno antiestético en el contenedor `overflow-x-auto`. Después se pidió, además, un poco más de altura para la barra.

**Cambio (solo frontend):** `src/pages/Builder.jsx` añade `py-2` (8 px arriba/abajo) y `pr-5` (20 px) al grupo de acciones junto a `overflow-x-auto scrollbar-thin` y cambia el header de `h-16` (64 px) a `h-[79px]` (79 px, 15 px más). El grupo sigue alineado a la derecha con `ml-auto ... justify-end`; todos los botones —empezando por Publicar, el último— se corren 20 px hacia la izquierda y el hover ya no alcanza el borde del scrollport. El `py-2` evita que el scrollport recorte el filete del LanguageSwitcher (ver entrada siguiente). No se tocan estilos globales ni otros encabezados. Regresión ampliada: `qa/builder-header-button-clearance.test.js` (5).

**Verificación:** sonda temporal en Chrome headless con el CSS compilado: header de 79 px, botón Publicar a 20 px del borde del scrollport, 8 px de aire vertical para la cápsula y sin `scrollWidth > clientWidth` antes ni durante el hover · focalizado 20/20 (nueva + modal/vecinas) · `tsc` 0 · `oxlint` 0 errores (1 warning preexistente de `Sparkles`) · `build` 0 · `qa:brand` 0 conflictos semánticos (4 congelamientos preexistentes) · `qa:routes` 124/4 (baseline ajeno: títulos de puerta/404). Sin cambios de backend ni reinicio; basta recargar el frontend. Sin commitear.

### LanguageSwitcher: el filete de la cápsula ya no se corta en el builder

**Reporte:** en el nuevo diseño «Glass Pill» del LanguageSwitcher se cortaba el borde del contorno (el filete de 1 px y su halo) en la barra del builder.

**Causa raíz:** el selector vive dentro del grupo de acciones del header, que lleva `overflow-x-auto`. Según la especificación CSS, cuando un eje es `auto` el otro (`visible`) se computa como `auto`: el scrollport recortaba también el eje Y. La cápsula (40 px) quedaba exactamente pegada a los bordes superior e inferior del contenedor (`topRoom`/`bottomRoom` = 0), así que se le comía el `box-shadow: 0 0 0 1px var(--border)` y el halo exterior. No era un defecto de los estilos `.ls-` ni de las banderas: en el resto de pantallas (layout del panel, `AuthCard`, `SuperAdminStage`) el selector no tiene un ancestor con overflow y se veía completo.

**Cambio (solo frontend):** `src/pages/Builder.jsx` añade `py-2` al grupo de acciones (`overflow-x-auto scrollbar-thin py-2 pr-5`), con 8 px de aire arriba y abajo. No se tocan los estilos del LanguageSwitcher ni otros encabezados. La regresión `qa/builder-header-button-clearance.test.js` comprueba ahora el `py-2` y que el selector sigue dentro del scrollport con aire vertical.

**Verificación:** sonda en Chrome headless con el CSS compilado: antes `pill.top === actions.top` y `pill.bottom === actions.bottom` (0 px de margen); después 8 px arriba y 8 px abajo, sin desbordamiento vertical · focalizado 20/20 · `tsc` 0 · `oxlint` 0 errores (1 warning preexistente) · `build` 0 · `qa:brand` 0 conflictos (4 congelamientos preexistentes) · `qa:routes` 124/4 (baseline). Sin backend ni reinicio; basta recargar el frontend. Sin commitear.

### Builder móvil: «Añadir campos» abre la misma paleta en un modal

**Reporte:** en resolución móvil no se ve la columna lateral «Añadir campos», así que el botón «Añadir campo» debía abrir un modal moderno con TODOS los campos del menú lateral, reutilizando los modales existentes. En escritorio debía conservarse la columna izquierda sin cambios. Sin tocar backend ni tablas.

**Cambio (solo frontend):**
- `src/pages/Builder.jsx` — estado `paletteOpen`; botón `lg:hidden` bajo las pestañas y variante móvil del `EmptyState` que abre el diálogo (en escritorio el botón sigue haciendo `addField("short_text")`). El `Modal` existente se monta bajo `DndContext` con la MISMA `FieldPalette`; al elegir un campo se añade, se cierra el diálogo y se vuelve a la pestaña «Construir». Efecto con `matchMedia("(min-width: 1024px)")` que cierra el modal si la ventana pasa a escritorio.
- `src/components/builder/FieldPalette.jsx` —Extraídos `fieldLabel`, `PaletteButton`, `PaletteItem` (draggable) y `StaticPaletteItem` (no draggable). `FieldPalette({ onAdd, draggable = true })`: el aside conserva el drag y el modal usa botones normales, evitando ids `palette:*` duplicados y que el drag táctil robe el scroll del diálogo. Mismos grupos, mismos campos y misma acción de añadir en ambos sitios.
- `src/contexts/LanguageContext.jsx` — clave `addFieldsHint` en es/en para la descripción del diálogo; el texto del sidebar de escritorio queda intacto.
- Regresión nueva: `qa/builder-mobile-field-modal.test.js` (5), con SSR real de la paleta del modal.

**Verificación:** `tsc` 0 · `oxlint` 0 errores en tocados (1 warning preexistente de `Sparkles` sin uso en `Builder.jsx`) · `build` 0 · focalizado 17 pruebas (5 nuevas + vecinas); los 2 fallos de `field-palette-plus-contrast` ya fallaban en HEAD (el CSS actual pide `opacity: 0.5`/`color: #ffffff`, no lo que espera la prueba) · `qa:brand` 0 conflictos semánticos · `qa:routes` 124/2 (baseline). Sin cambios de backend ni reinicio; basta recargar el frontend. Sin commitear.

## Registro de cambios — 2026-12-20

### Filas de «Formularios publicados»: el mismo spotlight del hero

**Reporte:** faltaba aplicar el nuevo diseño de las tarjetas del hero a las filas de la tabla «Formularios publicados», y solo a esas filas.

**Cambio (solo frontend):** `PublicFormCard.jsx` deja de pasar `spotlight={false}` en la `Card` de cada fila (densidad «a»), así que consume `card-surface` y el gestor delegado sin listeners por fila. En densidad «b» las filas siguen dentro del panel `card-surface` que ya recibe el tratamiento. No se tocan cabecera, filtros, bentos del panel, tarjetas de formularios ni otras páginas. El comentario de exenciones en `index.css` nombra ahora solo las filas de la entidad como `card-surface--plain`. La regresión `qa/card-surface-spotlight.test.js` vio el estado anterior en rojo y comprueba ahora, con SSR real, que la fila usa `card-surface`, sin `plain` ni el hover antiguo.

> **Supersede:** la nota del rollout anterior que incluía `PublicFormCard` entre las exenciones del spotlight.

**Verificación:** rojo antes (fila con `card-surface--plain` y `hover:-translate-y-0.5`) · enfocado 6/6 · vecinas sin nuevos fallos (solo el baseline ya conocido de `form-card-colors`, cuyo `RowShell` espera `STRIP` desde HEAD) · suite completa 343 pruebas / 21 fallos, exactamente los mismos 21 nombres que HEAD · `tsc` 0 · `oxlint` 0 errores en tocados · `build` 0 · `qa:brand` 0 conflictos semánticos (4 congelamientos preexistentes) · `qa:routes` 124/4 (baseline). Sin backend ni reinicio; basta recargar el frontend. Sin commitear.

### Hover de las tarjetas spotlight: sombra azul-blanca moderada y borde blanco

**Reporte:** en el hover de los cards, la sombra debe combinar `#001ADB` con blanco, de forma moderada, y el borde debe volverse blanco con un acabado cuidado.

**Cambio (solo frontend):** `src/index.css` reescribe el `:hover` de las superficies spotlight con una sombra en tres capas —halo azul de marca mezclado con blanco, brillo blanco corto y filete interior— y un borde casi blanco (`color-mix` de blanco con `--color-brand-500`, 92 % en claro y 72 % en oscuro). El azul pedido se toma del token `--color-brand-500` (valor por defecto `#001ADB`), no de un hex fijo, para que siga al acento configurable. Se mantiene `translate: 0 -4px`, la transición suave y todas las exenciones: los cinco bentos del panel y las tarjetas de formularios conservan su hover anterior. La regresión `qa/card-surface-spotlight.test.js` gana una sexta prueba, escrita antes que el cambio y vista en rojo.

**Verificación:** rojo antes (borde `rgb(255 255 255 / 0.75)`) · enfocado 6/6 · suite completa 343 pruebas / 21 fallos, exactamente los mismos 21 nombres que HEAD (337/21), todos ajenos · `tsc` 0 · `oxlint` 0 errores en tocados · `build` 0 · `qa:brand` 0 conflictos semánticos (4 congelamientos preexistentes) · `qa:routes` 124/4 (baseline). Arnés Chrome headless claro/oscuro con `mouseMoved` real y estilos computados (retirado): `Card`/`StatCard`/menú muestran el borde blanco azulado y la sombra azul-blanca; las superficies exentas conservan su borde, sombra y `backdrop-filter` anteriores. Sin backend ni reinicio; basta recargar el frontend. Sin commitear.

### El diseño spotlight del hero se aplica a todas las tarjetas, salvo el bento del panel y las tarjetas de formularios

**Reporte:** extender a todos los `card-surface` el diseño completo de las tarjetas del hero (cristal, filetes de luz, halo que sigue al cursor, tilt, entrada y temas claro/oscuro), excepto los cinco bentos del panel del gestor («Crear formulario», «Plantillas», «Todos los formularios»/«Mis formularios», «Publicados» y «Borradores») y las tarjetas de formularios. Los desplegables también entran en el diseño.

**Causa raíz:** el halo, el tilt y la entrada vivían dentro de `SpotlightCard` (`HomeHeroSection.jsx`), con un `onMouseMove` por tarjeta; el resto del sitio usaba un `card-surface` con otro tratamiento. Duplicar los listeners por tarjeta al extender el efecto habría penalizado el scroll y las interacciones.

**Cambio (solo frontend):**
- `src/index.css` — `card-surface` pasa a ser la única fuente del diseño: fondo translúcido claro/oscuro, sin `backdrop-filter`, dos filetes, halo de dos tonos, elevación al hover, entrada de 0,6 s, tilt de hasta 3° y guardias de `prefers-reduced-motion`. La entrada usa `translate` para no pelearse con el `transform` del tilt.
- `src/components/ui/SpotlightSurfaceManager.jsx` (nuevo) — un único gestor delegado en `document`, coalescido con `requestAnimationFrame`, escribe `--spot-x/--spot-y/--spot-rx/--spot-ry` y `data-spotlight` en la tarjeta bajo el cursor; no hay listeners por tarjeta ni re-renderización de React por frame. Con movimiento reducido no se registra.
- `src/App.jsx` — monta el gestor una sola vez. `HomeHeroSection.jsx` — `SpotlightCard` consume la superficie compartida y conserva únicamente su plano interior (`home-spot-tilt` con `translateZ(20px)`).
- `src/components/ui/Card.jsx` — nuevo `spotlight` (activo por defecto); `spotlight={false}` añade `card-surface--plain` y conserva el hover anterior. `AdminKit.jsx`, `FormFields.jsx`, `AccessUrlSelect.jsx` y `EntitySelect.jsx` marcan sus desplegables con `card-surface--menu`: reciben halo y tilt, pero no la entrada porque ya traen `animate-scale-in`.
- Exenciones sin cambio visual: `NavCard`/`FormCard` conservan `dashboard-nav-card` (y la tarjeta de formularios, además, `form-card-lite`); la fila de `EntityForms` opta out con `spotlight={false}` a través de `RowShell`. `PublicFormCard` consume la superficie compartida (ver entrada posterior).
- Regresión nueva: `frontend/AIFormBuilder/qa/card-surface-spotlight.test.js` (5), con SSR real de `Card`.

**Verificación:** focalizado 5/5 · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes) · `build` 0 (con `--max-old-space-size=4096`; el primer intento agotó memoria por el entorno) · `qa:brand` 0 conflictos semánticos (4 congelamientos preexistentes) · `qa:routes` 124 comprobaciones / 4 fallos de baseline, ajenos a este cambio. Arnés temporal de Chrome headless claro/oscuro (retirado): en las tarjetas spotlight el halo y los filetes se encienden, el tilt del hero vive en el plano interior y el de `StatCard`/`Card`/desplegables en la raíz; los desplegables conservan `scale-in`; las superficies exentas mantienen su cristal, borde, sombra y animación anteriores. Sin cambios de backend ni reinicio; basta recargar el frontend. Cambio sin commitear.

### Builder: la etiqueta de pregunta admite espacios y «Misma pregunta» se lee del LanguageContext

**Reporte:** al renombrar una pregunta no se podía escribir el nombre con espacios; y en la configuración de «Matriz de opciones» la opción del selector de condición decía «Misma Pregunta» en vez de «Misma pregunta», gobernada por el LanguageContext.

**Causa raíz:** el input controlado de «Etiqueta de la pregunta» toma su `value` de `localizedStoredLabel`, que recortaba espacios (`trim`) y borraba el espacio final al repintar. La clave `sameQuestion` del diccionario español valía «Misma Pregunta» y el `ConditionEditor` ocultaba esa opción para `likert_matrix`.

**Cambio (solo frontend):** `src/lib/i18n.js` conserva la etiqueta escrita sin recortarla (el matching de rótulos conocidos sigue en `normalizeLabelText`); `LanguageContext.jsx` traduce `sameQuestion` a «Misma pregunta»; `FieldSettings.jsx` ofrece `__same_field__` también en la Matriz de opciones con la etiqueta desde `t("sameQuestion")`. Regresión nueva: `frontend/AIFormBuilder/qa/question-label-spaces-and-same-question.test.js` (3).

> **Supersede:** la nota del registro de «Matriz Likert (`likert_matrix`)» que decía ««Misma Pregunta» no se ofrece en la matriz».

**Verificación:** focalizado 35/35 vecinos + 3/3 nueva · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes) · `build` 0 · `qa:export` 138/138 · `qa:brand` 0 conflictos (4 congelamientos preexistentes) · `qa:routes` 124/4 (fallos ajenos a este cambio, procedentes del trabajo sin commitear de títulos/puerta). Sin cambios de backend ni reinicio; basta recargar el frontend.

### Rail: el ThemeToggle vuelve a un solo icono al cambiar de tema

**Reporte:** con el rail recogido, cambiar el tema desde su botón dejaba el interruptor con la pista y la etiqueta del header hasta que se movía el cursor.

**Causa raíz:** los selectores de estado recogido usaban `:focus-within`, y el foco que deja un clic de ratón mantenía el rail expandido (`index.css` también mostraba la etiqueta con esa misma pseudo-clase). Además, `html.theme-switching *` anula TODAS las transiciones durante el volteo, así que el regreso al círculo podía hacerse de golpe.

**Cambio (solo frontend):** los estados recogidos pasan a `:has(:focus-visible)` —solo el teclado ensancha el rail— en `ThemeToggle.css` e `index.css`; `.sb-foot` anima altura y radio con la misma curva del rail; durante `theme-switching` se reabren únicamente `width`/`height`/`border-radius`/`transform` del medallón (sin fondo/color/sombra, que son lo que encarecía el cambio), con guardia de `prefers-reduced-motion`. Regresión ampliada en `qa/theme-toggle-rail-spacing.test.js` (7).

**Verificación:** focalizado 7/7 (19/19 junto a las regresiones vecinas de Plantillas, formularios y etiqueta) · `tsc` 0 · `oxlint` 0 errores · `build` 0 · `qa:brand` 0 conflictos semánticos (4 congelamientos preexistentes) · `qa:routes` 124/4 (baseline). Sin cambios de backend ni reinicio; basta recargar el frontend.

## Registro de cambios — 2026-12-16

### URLs de acceso canónicas: una por entidad y rol, compartida entre gestores de formularios

**Cambio (frontend + backend):** cada entidad tiene como máximo una URL `entity_admin` y una `form_creator`; varios gestores de formularios comparten la misma fila y conservan `users.access_url_id` como referencia no única. La migración consolida duplicados, reasigna usuarios y crea el índice único `(entity_id, role)` para entidades no nulas. Las altas usan `ensureAccessUrl` y devuelven `409 access_url_exists` con la URL existente; regenerar rota el slug/contexto en la misma fila. Se retiró el borrado de URL. El selector permite reutilizar URLs y muestra cuántas cuentas las comparten; la puerta de login no precarga ni revela identidad y recuperación usa el correo escrito.

**Archivos clave:** `backend/db/migrations/accessUrlCanonical.js`, `backend/services/accessUrl.service.js`, `backend/repositories/accessUrl.repo.js`, controladores/rutas de administración, `frontend/AIFormBuilder/src/components/admin/AccessUrlSelect.jsx`, `src/pages/admin/AccessUrls.jsx`, `src/pages/entity-admin/EntityUsers.jsx`, `src/pages/AccessLogin.jsx` y `src/lib/accessDoor.js`.

**Regresiones/probes:** `backend/qa/access-url-canonical-db.test.js`, `backend/qa/access-url-assignment.test.js`, `backend/qa/admin-access-url-routes.test.js`, `backend/qa/entity-admin-access-url-routes.test.js`, `backend/qa/new-user-username.test.js`, `backend/qa/welcome-mail-probe.js`, `backend/qa/entity-admin-registration-probe.js` y las pruebas frontend de URL compartida y login sin prefill.

**Verificación:** backend focalizado 27/27; integración de migración en PostgreSQL aislado 2/2; probes de bienvenida y registro/alcance ejecutados contra DB y API locales desechables (URL canónica, `409 access_url_exists`, rotación en sitio y rechazo de regeneración fuera de entidad). El probe de correo se fijó a `127.0.0.1:1` y confirmó el fallo de entrega esperado; no se envió correo externo. Frontend focalizado 25/25; `node --check` OK; `tsc` 0; lint 0 errores (warnings existentes); build OK; `qa:brand` 0 conflictos semánticos (exit 1 por 4 congelamientos: 3 acentos de `FieldPalette` y 1 SVG de portada); `qa:routes` 124 comprobaciones, 2 fallos de baseline. No se conectó ni modificó la base de datos de la aplicación; no había autorización explícita para la verificación de rollout.

**Rollout:** la migración corre al iniciar el backend. **Reiniciar el backend** para aplicarla; luego comprobar duplicados por entidad/rol, vínculos y asignaciones en el entorno objetivo con autorización explícita.

> **Supersede:** la entrada «URLs de acceso: pastilla “Asignado/Sin asignar” y bloqueo de las ocupadas en Nuevo usuario» describía el modelo anterior exclusivo por usuario. El badge/bloqueo ya no aplica; las URLs canónicas sí se comparten.

## Registro de cambios — 2026-12-15

### La columna Título de la tabla de la entidad usa el diseño de «Formularios publicados»

**Reporte:** aplicar a la tabla de formularios de la entidad (dashboard del gestor de entidad) el diseño bonito de la columna Título de la tabla «Formularios publicados» del super_admin. En pantalla salió transitoriamente `shortId is not defined` al extraer la celda.

**Causa raíz:** la celda Título de `PublicFormCard` (título, píldora `card-pill` del ID corto y línea de tiempo creado→modificado con avatar de iniciales) vivía solo ahí; la de `EntityForms` era otra con líneas sueltas (`MetaLine` + `TimeBadge` sólido). El error fue del paso intermedio de la extracción (definiciones retiradas antes de sustituir el JSX), no del estado final.

**Cambio (solo frontend):**
- `PublicFormCard.jsx` — la celda Título se extrae tal cual a `FormTitleCell` exportado en el mismo archivo (única definición; `PublicStats` la monta sin `slug`, con el mismo aspecto de siempre). El slug opcional solo lo pasa la entidad, junto a la píldora.
- `EntityForms.jsx` — `EntityFormRow` monta `<FormTitleCell form={form} slug={form.slug} />`; fuera `RowHeading`/`MetaLine`/`MetaDot`/`TimeBadge` locales y las etiquetas «Creado/Modificado» a mano (ahora `rt("created"/"updated")` es/en de la celda compartida). El resto de columnas intacto.
- Regresión `qa/entity-forms-title-cell.test.js` (6): una sola definición, ambas tablas montan la misma celda, la entidad conserva el slug y SSR real de la celda y de `PublicFormCard` completa (título + píldora, sin `ReferenceError`).

**Verificación:** focalizado 32/32 (`entity-forms-title-cell` + `public-stats-visibility-header` + `form-card-colors` + `form-card-title-hover` + `form-visibility-dashboard` + `stats-realtime-parity`), secuencial · `tsc` 0 · `oxlint` 0 en tocados · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio (recargar el frontend; si el navegador conserva el módulo del HMR intermedio, recarga dura con Ctrl+F5).

### Desglose de preguntas: radio de cápsula, tooltips en la Matriz y estrella en todas las tarjetas

**Reporte:** tres no conformidades en el desglose de preguntas de las estadísticas de un formulario: (1) las filas de la Matriz de opciones se veían rectangulares en hover; (2) faltaban en la Matriz los tooltips modernos que Clasificación por escala ya tenía sobre sus datos; (3) la estrella con número del encabezado no llevaba tooltip y solo aparecía en algunas preguntas.

**Causas raíz:** (1) las filas de dos líneas usan `fn-row qb-row2` sin la clase `pb-row`, y `.qb-row2` no definía `border-radius`: nacían con radio 0 (el resto de filas lo hereda de `.pb-row`, 14px); en reposo se disimula, en hover la inclinación 3D y el resplandor lo hacen evidente. (2) `LikertBreakdown` pintaba píldora y conteo sin `Tooltip`. (3) el badge solo se renderizaba con `question.average != null` (ratings/número/Matriz) y sin tooltip.

**Cambio (solo frontend):**
- `PrismBars.css` — `.qb-row2` gana `border-radius: 14px`, el mismo de `.pb-row`; el brillo `::before` de la fila hereda el radio. Aplica también a Clasificación por escala, que comparte la fila de dos líneas y tenía el mismo defecto sin reportar.
- `QuestionChart.jsx` — `LikertBreakdown`: píldora «media / máximo» y conteo envueltos en el mismo `Tooltip` de `ImportanciaBreakdown` (título, media, máximo, personas, rango de las columnas), con claves nuevas `likertInfoAvg`/`likertInfoCount` es/en; el resto reutiliza `scaleInfo*`.
- `QuestionChart.jsx` — la estrella del encabezado aparece en TODAS las tarjetas con su tooltip (título + número + significado, claves nuevas `starAvgInfo`/`starTotalInfo` es/en): puntuación media en numéricas (`average` del backend; ponderada desde el desglose en Clasificación por escala, cuyo payload no trae media global) y total de respuestas de la pregunta en el resto de tipos.
- Regresiones: +3 en `qa/question-breakdown-funnel-design.test.js`.

**Verificación:** focalizado 45/45 (`question-breakdown-funnel-design` + `classification-scale` + `likert-matrix`), secuencial · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes) · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio (basta recargar el frontend).

### Matriz de opciones: las respuestas ya se leen como texto en Bandeja, Estadísticas, Respuestas y CSV

**Reporte:** en las estadísticas de un formulario, en la Bandeja de entrada (tarjetas y detalle) y en las respuestas por formulario, las respuestas de Matriz de opciones (`likert_matrix`) salían como claves internas crudas (`opt_mxoqwyt0_5: 3`, `opt_mxot5ba6_1: 4`) en vez de «afirmación: texto de columna»; el CSV escribía `[object Object]`.

**Causas raíz:** (1) la respuesta guardada es un mapa `{ [rowId]: columnValue }` sin definición de pregunta: el backend (`mergeInboxAnswers`) no adjuntaba `options`/`likertColumns` y el frontend construía la pregunta recortada `{id,label,type}`, así que `answerDisplay` solo podía imprimir el id y el número; (2) en estadísticas, la etiqueta de fila salía de `opcion.label` sin resolver `label_i18n` ni la forma objeto heredada `{es}`; (3) el CSV cocía el mapa con `String()` a «[object Object]». La Clasificación por escala (`importancia`) tenía el mismo defecto (`o1: 4`).

**Cambio (frontend + backend):**
- Backend — `insights.service.js`: `mergeInboxAnswers` adjunta `options`/`likertColumns` (matriz) u `options`/`conditionalOption` (escala) SOLO a esos tipos; el resto de respuestas viaja por referencia intacta (contrato de `inbox-all-questions`). La búsqueda de la Bandeja indexa también los valores de esos mapas.
- Backend — `analytics.service.js`: resolver `textoOpcion` compartido por `importancia` y `likert_matrix` (formI18n → `label_i18n[language|es|en]` no vacío → `label` texto → forma objeto `{es}` → `value` → id); el texto de columna cae a su valor si está en blanco.
- Backend — `utils/csv.js`: `valorCelda` escribe «afirmación: columna/puntuación» en el orden del formulario, con los textos de la propia pregunta.
- Frontend — `responseDisplay.js` e `Inbox.jsx`: `answerDisplay(answer, t, question, language)` con resolvers por idioma (`i18nText`/`plainText`/`rowText`/`columnText`) y orden del formulario (`orderedKeys`); la tarjeta de Bandeja pasa la propia respuesta enriquecida como pregunta y aplana los saltos a `; `. `AnswerItem.jsx` y la tabla de `Responses.jsx` pasan pregunta e idioma. Sin cambio del formato guardado.
- Regresiones: +3 en `frontend/.../qa/likert-matrix.test.js` (orden+idioma, forma enriquecida sin pregunta, `importancia`) y +3 en `backend/qa/likert-matrix.test.js` (enriquecimiento de bandeja, resolución `label_i18n`/objeto en analítica, CSV sin `[object Object]`); regexes de contrato actualizadas en `qa/inbox-local-components.test.js` y `qa/superadmin-pages-i18n.test.js`.

**Verificación:** rojo antes (frontend devolvía `o1: 4` y texto siempre en español; backend devolvía la etiqueta-objeto `{ es: … }` en el desglose) · backend focalizado 35/35 (`likert-matrix` + `inbox-all-questions` + `analytics-other-text` + `classification-scale` + `analytics-question-totals` + `stats-parity`) · frontend focalizado 53/55 (`likert-matrix` + `classification-scale` + `inbox-local-components` + `superadmin-pages-i18n`; los 2 fallos son preexistentes en HEAD y ajenos: conteo `1 ≠ 2` en Settings y regex `formatDetail(log` en Audit) · `node --check` 0 en tocados · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes) · `build` 0 · `qa:export` 138/138 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). **Hay que reiniciar el backend** para cargar el enriquecimiento de la Bandeja; el frontend basta recargar.

### «Formularios destacados» (estadísticas generales) con el diseño del embudo

**Reporte:** aplicar en la página de estadísticas general, sección «Formularios destacados», el mismo diseño de los charts del embudo/desglose.

**Cambio (solo frontend, `PrismTopForms.jsx/.css`):** cada fila es ahora una cápsula `.pb-row.fn-row` con el tubo compartido `FluidTube` (mide EXACTAMENTE el % de conversión mostrado; >100 % lo recorta el tubo y la píldora enseña el % real), el chip `.fn-icon` lleva el número de ranking (fuera el punto de color redundante) y la píldora es la `.fn-pill` legible en claro/oscuro de la entrada anterior. La raíz suma `fn-list qb-list pb-dark|pb-light`. Sin cambios en el tooltip (día+mes, mini-histograma, hora pico), el conteo ni la navegación (`onSelect`/`guestMode`/panel). De paso, el tooltip se reposiciona como máximo una vez por frame y el `ResizeObserver` ya no se recrea en cada hover.

### Estadísticas de un formulario: carga y scroll ágiles con el mismo diseño

**Reporte:** la página de estadísticas de un formulario carga muy lento con el nuevo diseño y al bajar con el scroll se traba mucho; mantener el diseño y eliminar lo que ralentiza, con detalle.

**Diagnóstico (arnés temporal en Chrome headless, página sintética completa: 5 KPI, volumen, gauge, donut, columnas, embudo, destacados y 12 desgloses; retirado):** 224 animaciones infinitas vivas y tirones al bajar. Causas: `backdrop-blur-xl` por tarjeta sobre fondo opaco (no difuminaba nada y se recalculaba en cada frame de scroll), órbitas con `blur-2xl`, turbulencias SVG animadas por SMIL en embudo/barras/gauge/columnas, ~10 animaciones perpetuas por columna de `PrismColumnBars` (70 en el chart) y por barra KPI, `will-change`+`preserve-3d` permanentes en cada fila del desglose (~80), `filter: blur()` por tubo/cáustica y todo el desglose montado y pintado al cargar aunque estuviera bajo el pliegue.

**Cambio (solo frontend, mismo aspecto en pantalla):**
- `ChartCard`/`KpiCard`: fuera `backdrop-blur-*` (fondo opaco en ambos temas) y las órbitas `blur-2xl` pasan a degradados radiales con el mismo halo; `transition-all` acotado a lo que anima el hover.
- Fuera lo perpetuo decorativo (flujo, resplandor pulsante, oleaje, destellos, partículas, «respiración» de cáusticas) en `PrismBar.css`, `PrismColumnBars.css` y `PrismGauge.css`, y las turbulencias SMIL en `Funnel`/`PrismBar`/`PrismGauge`/`PrismColumnBars`: cada capa queda en su estado de reposo —se ve igual en cualquier instante— y deja de re-rasterizar por frame. El embudo conserva su vida (3 filas).
- `PrismBars.css`: sin `will-change`/`preserve-3d` permanentes (la capa 3D solo se pide en hover), menisco quieto en el desglose y `filter: blur()` por tubo sustituidos por fundidos con degradado/máscara. `cursorVars.js` escribe como máximo una vez por frame (rAF) en vez de leer el rect en cada `pointermove`.
- `Analytics.jsx`: las tarjetas del desglose no se montan hasta que su hueco se acerca a la pantalla (`DeferredQuestion`, IntersectionObserver con margen de 900px; esqueleto mientras tanto) y lo montado fuera de pantalla no se pinta (`content-visibility:auto` + `contain-intrinsic-size:auto` en desglose, fila del embudo/dispositivos/días y encuestados IDP). Fuera los `backdrop-blur-sm` restantes de la página.
- Regresión en `qa/stats-performance.test.js`: `PrismTopForms` pasa su % a `FluidTube` sin la barra plana anterior, `Analytics` difiere el desglose, y sin `backdrop-blur`/`blur-2xl` por tarjeta ni animaciones infinitas/`filter: blur()` en las hojas de barras/columnas/gauge/tubos.

**Verificación:** focalizado 26/26 (`question-breakdown-funnel-design` + `stats-performance` actualizada + `top-forms-tooltip-month` + `browser-distribution-labels` + `stats-realtime-parity`) y 19/19 `classification-scale`, secuencial · arnés Chrome headless claro/oscuro (retirado): animaciones infinitas 224 → 24 y montaje 865 → ~545 ms, capturas de destacados y desglose idénticas en ambos temas (píldora computada oscura en claro, como en el desglose); los ms/frame del render por software no son concluyentes entre corridas, la ganancia es estructural (lo que no está en pantalla ni se pinta) · `qa:export` 138/138 · `likert-matrix` 17/17 · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes) · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio. El código quedó commiteado en el curso del trabajo (`00d553a`); el arnés temporal, commiteado por accidente en ese mismo commit, se retira ahora junto a este registro.

### Desglose de preguntas con el diseño del embudo; una sola respuesta en Clasificación por escala ya se pinta y la píldora del % se lee

**Reporte:** (1) aplicar al desglose de preguntas, correctamente, el mismo diseño del chart «Tasa de conversión de respuestas y finalización»; (2) en el campo Clasificación por escala, las opciones con 1 respuesta aparecían vacías en el chart; (3) el número con el porcentaje del extremo derecho de cada respuesta casi no se veía por su color brillante —manteniendo el color, rediseñar cómo se visualiza para que el número se lea claramente—.

**Causa raíz de (2), confirmada con sonda real contra BD:** el tubo medía `(score−min)/(max−min)`; una opción con una única respuesta puntuada en el mínimo (p. ej. `averageScore = 1` sobre escala 1–8: «qqqww», «QQQQQ») medía `(1−1)/7 = 0 %` y se veía vacía pese a estar contestada. De (3): la píldora pintaba el número en `--fl`, el tono claro de la paleta (`#67e8f9`, `#ffd687`…), sobre fondo casi blanco en tema claro.

**Cambio (solo frontend):**
- Todo el desglose numérico con el diseño del embudo: nuevo `FluidTube.jsx` (tubo de cristal `.fn-*` compartido, modo simple y modo `segments` para la Matriz Likert) y `cursorVars.js` (reactividad al cursor por variables CSS, sin estado por fila); `PrismBars.jsx` reescrito como cápsulas del embudo y `QuestionChart.jsx` sin donut (también `yes_no` y conjuntos ≤4). Adaptación a escala: llenado CSS de entrada único (sin Framer ni SVG por fila) y barrido/burbujas solo al hover; el fluido mide el % EXACTO mostrado, sin mínimo visual. «Sin responder» es la fila pizarra (`muted`) en todos los tipos. `Funnel.jsx` comparte `cursorVars.js` sin cambiar su comportamiento.
- **Clasificación por escala:** el tubo mide `score/max` —la misma fracción que enseña la píldora «6.4 / 8»— con mínimo visible del 4 % para media > 0: 1/8 pinta el 12,5 % y ya no se ve vacío. Las tooltips de puntuación/conteo se conservan.
- **Píldora legible:** en `.fn-list` (desglose y embudo) el color manda en fondo/borde y el número va en tinta fuerte de la misma familia: en claro, `--fd` oscurecido 72 % con negro sobre fondo teñido de `--fb` y sin resplandor; en oscuro, `--fl` sobre fondo teñido con resplandor contenido.
- Regresión en `qa/question-breakdown-funnel-design.test.js` (6, con SSR real de `FluidTube`: 12,5 %/0 %/100 % y segmentos) y actualización de `qa/stats-performance.test.js` (el ancho exacto vive ahora en `FluidTube`).

**Verificación:** focalizado 9/9 (nueva + `stats-performance`) y 33/33 vecinas (`classification-scale` + `likert-matrix`), secuencial · sonda real de solo lectura contra BD (opciones de 1 respuesta con `averageScore` 1/4/5/7: con la fórmula vieja las de 1 medían 0 %) · arnés temporal en Chrome headless claro/oscuro (retirado): tubos y píldoras del desglose y del embudo legibles, «1 / 8» con su segmento pintado · `tsc` 0 · `oxlint` 0 en tocados · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin cambios de backend ni de exportaciones (pantalla únicamente; sin reinicio, basta recargar el frontend).

### Estadísticas de un formulario: «Other» de «Distribución por navegador» sale del LanguageContext («Otro»)

**Reporte:** en la página de estadísticas de un formulario, la sección «Distribución por navegador» seguía mostrando el texto «Other», que debe estar integrado al LanguageContext.

**Causa raíz:** la clave `browserOther` («Otro»/«Other») ya existía y la usaban las estadísticas generales, las de entidad y la exportación —cada una con su copia del mismo mapa—, pero `Analytics.jsx` (la página del formulario) no traducía nada: pasaba las etiquetas crudas del backend (`analytics.devices`) al donut. Esa copia por sitio era justo como se había quedado fuera una pantalla.

**Cambio (solo frontend):** el mapa de navegadores vive ahora en un único helper compartido en `lib/statsWindow.js` (`browserDisplayLabel`/`translateDevices`, pantalla ↔ documento) y lo consumen las cuatro superficies: `Analytics` (la del reporte), `Insights`, `EntityStats` y `exportService.js` —fuera las tres copias inline/locales—. El backend sigue emitiendo las etiquetas canónicas en inglés desde el user-agent; la localización es del frontend, como en el resto de pantallas. Regresión en `qa/browser-distribution-labels.test.js` (5): «Other»→«Otro»/«Other», resto de navegadores por su clave `browser*`, desconocidos intactos, Analytics traduce antes del donut y nadie conserva una copia del mapa.

**Verificación:** rojo antes · focalizado 5/5 nueva + 9/9 `stats-realtime-parity` · `node --check` 0 · `tsc` 0 · `oxlint` 0 errores en tocados · `build` 0 · `qa:export` 138/138 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio (basta recargar el frontend). El código quedó commiteado en el curso del trabajo (`c692693`); este registro y la entrada gemela en `frontend/AIFormBuilder/AGENTS.md` quedan por commitear.

### Exportaciones Word/PDF: el título ya no queda huérfano en la hoja anterior a su contenido

**Reporte:** al exportar, en Word y en PDF algunas hojas terminaban con el título de una estadística/chart y su contenido (chart o tabla) salía en la hoja siguiente; el título debe coincidir en la misma hoja con su contenido. Además, en «Formularios destacados» un nombre largo de formulario salía cortado con «…»: debe pintarse completo en 2 líneas, centrado horizontalmente con el chart de barras y todo perfectamente alineado.

**Causas raíz:** (1) en el PDF la decisión de salto de página solo comprobaba que cupiera el título (`needed = título + 26`); tras pintarlo, `autoTable` o las tarjetas KPI arrancaban en la hoja siguiente si no quedaba sitio. En Word los títulos no llevaban ningún «mantener con el siguiente». (2) El chart de barras truncaba el rótulo a su columna (278 px) con «…» (`truncate` en `exportCharts.js`), sin partirlo en líneas.

**Cambio (solo frontend, `exportService.js` + `exportCharts.js`):**
- **Word** — el párrafo de título de sección lleva `keepNext` + `keepLines` + `widowControl`, y el párrafo de la imagen del chart también `keepNext` (enlaza con su tabla gemela): título, gráfico y primera fila quedan en la misma hoja o saltan juntos. Filas de tabla y de tarjetas KPI con `cantSplit` (una fila ya no se parte entre hojas) y `keepLines` en las celdas.
- **PDF** — antes de pintar el título se calcula lo que el contenido necesita para *arrancar* en esa hoja: cabecera + dos primeras filas de la tabla (`estimateTableStartHeight`, estimación por exceso) o el bloque entero de tarjetas (`kvPlan`); si no cabe, título y contenido saltan juntos con el título aún sin pintar. El chart además mira a su tabla gemela siguiente y suma su arranque a lo necesario (si ni en una hoja nueva cupieran gráfico + arranque, no se salta en vano). Fuera el salto de las tarjetas *después* de pintar el título, que era el huérfano.
- **Formularios destacados** — el modelo marca su chart con `wrapLabels: true` y el nuevo `hbarLayout` parte el nombre por palabras en ≤2 líneas sin recortarlo nunca (una palabra más ancha que la columna se parte por caracteres): es la fuente la que cede (23→17 px, un solo tamaño para todo el chart) hasta que el nombre más largo cabe en dos líneas. El nombre va centrado horizontalmente en su columna y verticalmente sobre su fila; la fila crece a dos líneas y la barra se centra en ella, así nombre-barra-valor quedan como un solo renglón alineado. El desglose por pregunta conserva su rótulo de una línea a la izquierda. El mismo PNG con los nombres completos va a Excel, Word y PDF.
- Regresión en `qa/export-probe.js` (§7 + §12, +12): el XML de Word lleva `keepNext` en cada título y `cantSplit` en las filas; un PDF calibrado (el relleno deja sitio solo para el título) pone título, cabecera y primera fila en la misma hoja; y `hbarLayout` con medidor falso prueba nombre entero sin «…», ≤2 líneas con fuente reducida y fila crecida solo en el nombre largo.

**Verificación:** `qa:export` 138/138 · arnés temporal en Chrome headless (retirado): nombre de formulario de 61 caracteres en 2 líneas, centrado en su columna, con su barra centrada en la fila y el resto de filas alineadas · `node --check` 0 en tocados · `tsc` 0 · `oxlint` 0 errores en tocados · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio (basta recargar el frontend).

### «Añadir opción» en Matriz de opciones ya no revienta el lienzo

**Reporte:** al hacer clic en «Añadir opción» en Afirmaciones (Matriz de opciones), la consola mostraba `Objects are not valid as a React child (found: object with keys {es})`.

**Causa raíz:** `addOption` (`FieldSettings.jsx`) creaba la opción con `label: { [activeLang]: "Option N" }`, un objeto en el campo que todo el sistema trata como texto; al pintar la fila en el lienzo, `LikertMatrix` lo renderizaba como hijo y React reventaba. El alta gemela `addOtherOption` (importancia) tenía el mismo defecto.

**Cambio (solo frontend):** ambas altas nacen con `label` de texto + `label_i18n: { [activeLang]: texto }`; defensas ante datos ya guardados con la forma corrupta — `getI18nValue` (input del editor), `pickI18n` de `FieldRenderer` (lienzo/vista previa/publicado) y `optionLabelText` de `classificationScale.js` resuelven un respaldo `{es}` a su texto en vez de devolver el objeto. Regresiones: `qa/likert-matrix.test.js` (+2) y `qa/classification-scale.test.js` (+1).

**Verificación:** rojo antes (reproduce el error exacto de consola) · focalizado 40/40 en secuencial (`--test-concurrency=1`; en paralelo los arneses SSR agotan memoria en este equipo) · `tsc` 0 · `oxlint` 0 errores en tocados · `build` 0 · `qa:export` 126/126 · `qa:brand` 0 conflictos · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio.

### Panel del gestor: carga en paralelo y hover del bento sin cámara lenta

**Reporte:** el panel de gestión del gestor de formularios tarda en cargar, y la entrada/salida del hover de sus cinco tarjetas (Crear formulario, Plantillas, Todos los formularios, Borradores, Publicados) se siente demasiado lenta.

**Diagnóstico (sonda CDP con sesión de gestor desechable, retirada tras verificar; el fixture de BD quedó limpio):** la restauración de sesión corría dos veces y pedía `/me` dos veces; la lista de formularios no empezaba hasta que `/me` terminaba (cadena en serie tras una pantalla de carga a pantalla completa); `SessionAlert` duplicaba `/auth/sessions`. En el hover, las transiciones del bento duraban 340–820 ms (tarjeta 420, haz 600, dial 820…).

**Cambio (solo frontend):** precarga de la lista EN PARALELO a `/me` (`lib/formsPrefetch.js`: `__noLogout`, se consume una sola vez y se descarta si cambia el token); guarda `restoreStartedRef` contra la doble restauración; snapshot por usuario en `sessionStorage` (`formly_forms_cache_<userId>`) para pintar conteos y tarjetas al instante y corregir con la petición real; `ProtectedRoute` pinta la carcasa mientras la sesión se restaura (`RoleRoute` sigue esperando dentro del contenido); `SessionAlert` comparte la petición de sesiones en vuelo. Hover: todas las transiciones del bento ≤300 ms con la misma curva premium (tarjeta 240, haz 260, dial 300; la capa decorativa acotada a 200 ms frente a la regla global de cards que le imponía 350 ms). El script temporal `backend/qa/_panel-probe-setup.mjs` (versionado por accidente en `c00f2bf`) se retira del repo.

**Verificación:** rojo antes (7) · focalizado 10/10 (`navcard-hover-speed` + `panel-load-fast` + `theme-switch-smooth`) y 7/7 tras acotar la decorativa · sonda CDP tras el cambio: `/me` y la lista UNA vez y en paralelo (mismo `responseEnd`), sesiones sin duplicar; hover computado ≤0,30 s y gesto de salida asentado en 239 ms · `tsc` 0 · `oxlint` 0 errores en tocados · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). `dashboard-single-load` sigue 3/5 igual que en HEAD (espera `f.status === "published"`; ajeno a este cambio). Sin cambios de backend; sin reinicio (basta recargar el frontend).

### La etiqueta heredada «Likert Matrix» ya no se ve en lienzo ni en la pregunta

**Reporte:** en el canvas del builder y en la etiqueta de pregunta seguía apareciendo «Likert Matrix»; corregirlo con el nombre nuevo del LanguageContext.

**Causa raíz:** los campos creados antes del renombre guardan `label: "Likert Matrix"`; al comparar contra el nombre nuevo («Options Matrix») ya no casaba como etiqueta por defecto y salía crudo.

**Cambio (solo frontend):** `localizedStoredLabel` (`lib/i18n.js`) resuelve «Likert Matrix»/«Matriz Likert» a `field_likert_matrix` vía `KNOWN_LABEL_KEYS`; `FieldRenderer.jsx` suma `LEGACY_DEFAULT_LABELS` a la detección de etiqueta por defecto (vista previa, lienzo y publicado pintan `t("field_likert_matrix")`); `SortableField.jsx` resuelve el título de la tarjeta y el campo de vista previa con `localizedStoredLabel`; `FieldSettings.jsx` muestra en «Etiqueta de la pregunta» el valor ya resuelto (`labelValue`). Una etiqueta escrita por la persona no se toca. Sin reescribir lo guardado ni backend. Regresión en `qa/likert-matrix.test.js` (+2).

**Verificación:** rojo antes · focalizado 37/37 · `tsc` 0 · `oxlint` 0 errores en tocados · `build` 0 · `qa:export` 126/126 · `qa:brand` 0 conflictos · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio.

### La matriz Likert se llama «Matriz de opciones» (nombre en el LanguageContext)

**Reporte:** cambiar el nombre de «Matriz Likert» a «Matriz de opciones», integrado en el LanguageContext.

**Cambio (solo frontend):** el nombre visible del campo pasa a «Matriz de opciones» / «Options Matrix» — claves `likert_matrix` y `field_likert_matrix` del `LanguageContext.jsx` en ambos idiomas (de ahí lo leen el chip de tipo y la localización de la etiqueta por defecto), diccionarios de la paleta (`FieldPalette.jsx`), etiqueta por defecto del campo nuevo (`FIELD_DEFS.likert_matrix.label`, criterio `importancia`) y respaldo en inglés de `FieldRenderer.jsx`. Regresión en `qa/likert-matrix.test.js` (+1). Solo cambia el nombre visible: el tipo sigue `likert_matrix`, el componente `LikertMatrix`, sin migración ni backend.

**Verificación:** rojo antes · focalizado 35/35 · `tsc` 0 · `oxlint` 0 errores en tocados · `build` 0 · `qa:export` 126/126 · `qa:brand` 0 conflictos · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio.

### Fuera la sección «Idioma de edición» de la configuración de cada campo

**Reporte:** quitar de la configuración de cada campo la sección «Idioma de edición» del builder.

**Cambio (solo frontend, `FieldSettings.jsx` + `LanguageContext.jsx`):** fuera el selector Español/English de la cabecera de «Opciones»; `activeLang` se deriva del idioma de la interfaz (`const activeLang = language`), así que los textos del campo se editan en el idioma de la app y la vista previa de validación lo sigue. El modelo i18n por campo no cambia: la traducción ya guardada en el otro idioma se conserva (para editarla se cambia el idioma de la interfaz). Limpieza de la prop muerta `setActiveLang` (llamadas y firmas de `ScaleEditor`/`SortableOption`/`ConditionEditor`) y de las claves `editingLanguage`/`editingLanguageHint` en ambos diccionarios. Regresión: `qa/field-settings-editing-language.test.js` (3).

**Verificación:** rojo antes · focalizado 34/34 · `tsc` 0 · `oxlint` 0 errores en tocados · `build` 0 · `qa:export` 126/126 · `qa:brand` 0 conflictos · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio.

### Matriz Likert: «Personalizada» ya no hereda los textos del preset anterior

**Reporte:** «la opcion de personalizada tiene lo mismo que Frecuente (Nunca - Siempre)».

**Diagnóstico:** elegir «Personalizada» guardaba el modo pero conservaba las columnas del preset activo, así que si venías de Frecuencia la escala personalizada se veía idéntica (Nunca…Siempre) en editor, lienzo y publicado.

**Cambio (solo frontend):** nuevo helper `blankLikertColumns(count)` en `likertScale.js` (valores 1..n, textos vacíos, conteo 2–10); `applyPreset("custom")` entra al modo con las columnas en blanco (mismo número) y guarda `field.likertPreset !== "custom"` para que re-elegirla no borre lo escrito; inputs con placeholder «Texto de la columna N» (clave nueva es/en). Re-elegir un preset restaura sus textos; editar desde un preset sigue pasando a personalizada conservando el resto. Regresión en `qa/likert-matrix.test.js`.

**Verificación:** rojo antes · focalizado 31/31 · `tsc` 0 · `oxlint` 0 errores en tocados · `build` 0 · `qa:brand` 0 conflictos · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio.

### Matriz Likert: «Personalizada» del select de escala ya se puede elegir

**Reporte:** en el select «Escala predefinida» de la configuración del campo, la opción «Personalizada» no funcionaba.

**Causa raíz:** `applyPreset` hacía `return` anticipado para `"custom"` sin guardar. Como el `BuilderSelect` es controlado por `field.likertPreset`, el trigger volvía al preset anterior nada más soltar el clic: la opción era inalcanzable (editar un texto a mano sí cambiaba a «Personalizada» vía `save()`).

**Cambio (solo frontend, `FieldSettings.jsx` + regresión):** la rama custom persiste `likertPreset: "custom"` conservando las columnas actuales; aserción nueva en `qa/likert-matrix.test.js` (persiste custom y prohíbe el `return` pelado).

**Verificación:** rojo antes (1 fallo) · focalizado 30/30 · `tsc` 0 · `oxlint` 0 errores en tocado · `build` 0 · `qa:brand` 0 conflictos · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio.

### Matriz Likert (`likert_matrix`): campo usable en «Opciones» del builder

**Reporte:** incorporar el nuevo componente `LikertMatrix.jsx` como campo usable en el lienzo del builder, en la sección «Opciones», revisándolo bien antes de integrarlo.

**Diseño (espejo de `importancia`):** las filas (afirmaciones) son `options` y reutilizan el editor de opciones, el aviso de «sin opciones» y la analítica por opción; las columnas (la escala) son `likertColumns` (`{value, label, label_i18n}`, 1..n sin repetir) más `likertPreset` (agreement/satisfaction/frequency/custom). Helpers puros nuevos en `frontend/.../src/lib/likertScale.js` (presets es/en, `likertColumnsOf` con respaldo al preset de acuerdo, `isLikertComplete`, `validateLikertAnswer`) sin importar el CSS del componente desde la lógica. La respuesta es el mapa `{ [rowId]: columnValue }`.

**Cambio (frontend + backend):**
- Frontend — `fieldTypes.js` registra el tipo (`hasOptions`, `group: "choice"`, icono `Rows3`; `createField` siembra 3 afirmaciones bilingües y la escala de acuerdo), `FieldPalette.jsx` la etiqueta en «Opciones», `LanguageContext.jsx` gana las claves `likert*` es/en; `FieldRenderer.jsx` la pinta en lienzo y publicado (filas por `resolveOptionLabel`, columnas por `likertColumnsOf` con respaldo `form_i18n`), `FormView.jsx` excluye el mapa del desempaquetado `otherText`, y `validate.js` delega en `validateLikertAnswer` (obligatorio = todas las filas; opcional a medias pasa con valores válidos).
- Builder — `FieldSettings.jsx`: filas como «Afirmaciones» (editor de opciones) y nuevo `LikertColumnsEditor` (preset + textos por columna i18n, añadir/quitar con renumeración 1..n, «Personalizada» al editar a mano); «Misma Pregunta» no se ofrece en la matriz. `ValidationSettings.jsx`: la prueba en vivo pinta la matriz real y valida el mapa.
- Resultados — `responseDisplay.js` y la copia de `Inbox.jsx` leen el mapa como «afirmación: texto de columna»; `AnswerItem.jsx` (ambos) chip «Matriz Likert» y respondido real (`{}` no cuenta). Estadísticas: `LikertBreakdown` en `QuestionChart.jsx` (media por fila, barra apilada por columna, leyenda de escala).
- Backend — `likert_matrix` en `FIELD_TYPES`/`OPTION_FIELD_TYPES`; `formNormalize.js` conserva filas, siembra/sanea columnas (`normalizeLikertColumns` con presets propios); `response.service.js` valida la matriz ANTES del bloque genérico de opciones (que cosería el mapa a «[object Object]») y trata `{}` como vacío; `analytics.service.js` desglosa por fila (`averageScore`, `distribution`, `columns` localizadas).
- Regresiones: `frontend/.../qa/likert-matrix.test.js` (8) y `backend/qa/likert-matrix.test.js` (4). Detalle operativo en `frontend/AIFormBuilder/AGENTS.md`.

**Verificación:** rojo antes · frontend focalizado 8/8 · backend 16/16 (nueva + vecinas) · `tsc` 0 · `oxlint` 0 errores en tocados · `node --check` 0 · `build` 0 · `qa:export` 126/126 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). **Hay que reiniciar el backend.**

### Cambiar de tema ya no se frena: fuera la tormenta de transiciones, cambio instantáneo

**Reporte:** al pulsar el botón de tema claro/oscuro la página tardaba en cambiar y se ponía lenta; la transición debe ser super fluida y suave.

> **Corrección (mismo día, a petición del usuario):** el fundido con View Transitions de la primera versión se veía en el navegador real como la página «partida» y más lenta; retirado. La solución definitiva es la simple: parar todas las transiciones durante el volteo y que el tema entre de una vez. Los bullets describen ya el estado final.

**Causa raíz (medida con sonda CDP y clics reales de ratón sobre la portada, 814 nodos):** voltear `.dark` en `<html>` disparaba a la vez **149 transiciones CSS** en toda la página —`background-color`, `color`, los cuatro `border-*-color`, `box-shadow`, `scrollbar-color`—, porque cada elemento trae su `transition-all`/`transition` de hover (97 usos vivos de `transition-all`, tarjetas con `box-shadow` de 340 ms, botones con fondo/sombra/filtro de 220 ms…). Cada frame repintaba el sitio entero durante 160–340 ms: peor hueco entre frames de **217 ms**, 3 huecos >50 ms y una tarea larga de 83 ms. No era React (la re-renderización de consumidores del tema es menor): era animar propiedades de pintado en masa.

**Cambio (solo frontend):**
- `src/index.css` — nueva clase `html.theme-switching` que anula `transition` en todo el árbol (y pseudos) solo mientras dura el volteo, sin capa para ganar a las utilities de Tailwind; las animaciones en curso (aurora, iconos) no se tocan. Sin `::view-transition` de ningún tipo.
- `src/contexts/ThemeContext.jsx` — nuevo `flipTheme(next)` único camino de `toggle` y `setTheme`: supresión primero, volteo de clase y estado después, y la supresión se retira tras dos frames con el tema nuevo ya pintado. Si el tema resuelto no cambia (sistema oscuro → oscuro manual), no se voltea nada. El efecto que aplica `.dark` suprime igual los volteos que no vienen del botón (cambio del tema del SO en modo sistema).
- Regresión: `qa/theme-switch-smooth.test.js` (3).

**Verificación:** rojo antes (3 fallos) · sonda CDP tras la corrección (sin fundido) con clics reales y flips resueltos verificados en ambos sentidos: **0 transiciones** durante el volteo (antes 149), `theme-switching` activa durante el volteo y retirada tras dos frames, tema final correcto claro/oscuro y captura limpia sin dobles imágenes · focalizado 3/3 (`theme-switch-smooth`) · `tsc` 0 · `oxlint` 0 errores en el tocado (2 warnings preexistentes) · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio (basta recargar el frontend). Nota: en Chrome headless con render por software el repintado único por volteo sigue costando ~100 ms de CPU; en el navegador real con GPU es el coste de un repintado normal, sin los ~340 ms de frames tirados de la tormenta de transiciones.

### NotificationBell: el menú de notificaciones ya es opaco (detrás no se ve nada)

**Reporte:** el nuevo diseño del `NotificationBell` se veía muy transparente; detrás del menú de notificaciones no debe verse nada de la página.

**Causa raíz:** el panel usaba `--nb-glass` semitransparente (`rgba(255,255,255,0.8)` / `rgba(18,22,33,0.82)`) con `backdrop-filter: blur(28px)` — el efecto cristal — y la cabecera pegajosa de grupo se degradaba a `transparent`, trasluciendo las notificaciones al hacer scroll. El bloque `nb-*` vive duplicado en `NotificationBell.css` y en `index.css`, así que había que corregirlo en ambas copias.

**Cambio (solo frontend):** `--nb-glass`/`--nb-glass-solid` pasan a `var(--color-surface, …)` sólido en claro (`#ffffff`) y oscuro (`#12151d`); `.nb-panel` pierde el `backdrop-filter` (conserva sombra, borde y entrada); `.nb-group` queda con fondo sólido sin degradado a transparente. Aurora, tintes internos y la campana no cambian (van sobre el panel ya opaco). Regresión: `qa/notification-bell-opaque.test.js` (2, ambas hojas).

**Verificación:** rojo antes (2 fallos) · focalizado 2/2 · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes) · `build` 0 · `qa:brand` 0 conflictos · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio.

### PremiumDatePicker: «Confirmar» se habilita al completar fecha y hora, y el campo refleja ambos

**Reporte:** una vez seleccionadas la fecha y la hora, el botón **Confirmar** no se habilitaba; al confirmar, tanto la fecha como la hora debían verse reflejadas en el campo.

**Diagnóstico:** reproducido con clics reales (Chrome headless/CDP) sobre `PremiumDateField`, `FormView` real y la vista previa dentro del `Modal`, en escritorio y en móvil estrecho: el flujo normal ya habilitaba el botón. Las trampas reales del diseño eran dos: (1) los días del mes vecino se pintaban `disabled`, así que clicarlos era un clic muerto —se veían elegidos pero `selected` nunca se fijaba y Confirmar jamás se habilitaba—; (2) los efectos de sincronización con el `value` del padre corrían con el diálogo abierto, así que un re-render del padre a mitad de elección (p. ej. la vista previa del builder) podía borrar la selección en curso.

**Cambio (solo frontend, `PremiumDatePicker.jsx`):**
- Nuevo `canConfirm` = fecha elegida y, con hora activa, hora en curso válida; el botón usa `disabled={!canConfirm}` y confirma con `commit(selected)`, que emite `"YYYY-MM-DDTHH:mm"`. Al cerrar, el trigger muestra la fecha larga y la pastilla de hora (también al reabrir con un valor ya guardado).
- Los días vecinos dejan de ser botones muertos: `pickDay` los elige y sigue la vista a su mes (`goTo`), sin `disabled={!currentMonth}`; sin hora, elegir día sigue cerrando al instante como antes.
- La sincronización fecha/hora con el valor entrante solo corre con el diálogo **cerrado** (`if (open) return;` / `!open && …`): abierto, manda la elección en curso y ningún re-render del padre la pisa.
- Regresión ampliada en `qa/premium-datetime-with-time.test.js` (+1): `canConfirm`, días vecinos clicables y guardas de sincronización.

**Verificación:** rojo antes (1 fallo en la prueba nueva) · sonda CDP con clics reales: día vecino 1 ene 2027 → Confirmar habilitado → ruedas 9:45 → confirmar → el campo muestra «Viernes 1 de enero de 2027 · 09:45»; flujo normal (día 20 + ruedas 15:45) intacto · focalizado 12/12 (`premium-datetime-with-time` + `time-field-retired` + `date-only`) y 22/22 (`conditional-fields` + `classification-scale`) · `tsc` 0 · `oxlint` 0 errores en tocados · `build` 0 · `qa:brand` 0 conflictos · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio.

### PremiumDateField: la sección de hora se ve en el campo de fecha

**Reporte:** tras activar `withTime` por defecto en el picker, la hora seguía sin verse en el campo de fecha del formulario.

**Causa raíz:** el wrapper `PremiumDateTime.jsx` tenía `withTime = false` y pasaba `withTime={showTime}` explícito (`showTime=false` para `type="date"`), anulando el nuevo default `true` del picker en el camino real `FieldRenderer → PremiumDateField`. La primera entrada del 2026-12-14 quedó superseded en este punto: el campo `date` **sí** gana hora.

**Cambio (solo frontend):**
- `PremiumDateTime.jsx` — default `withTime = true`, alineado con el picker; `type="datetime"` la fuerza y solo `withTime={false}` explícito la apaga (entonces `date` emite solo-fecha). Comentario actualizado avisando de que un default `false` aquí anulaba el picker.
- `FieldRenderer.jsx` no se toca: su caso `date` no pasa la prop y hereda la hora activa del wrapper. Las respuestas nuevas del campo emiten `"YYYY-MM-DDTHH:mm"`; los valores antiguos solo-fecha se siguen leyendo vía `parseValue`, y el backend no valida formato de fecha (`validateAnswer`), así que nada se rompe.
- Regresión actualizada en `qa/premium-datetime-with-time.test.js`: default activo, opt-out con `withTime={false}` y render SSR real del camino `PremiumDateField` tipo `date` (título «Seleccionar fecha y hora» y pastilla `15:30`).

**Verificación:** rojo antes (3 pasan, 2 fallan) · focalizado 11/11 y 22/22 en vecinas (`conditional-fields` + `classification-scale`) · usuario confirmó en pantalla que «ya se visualiza la sección de la hora». Con el arreglo de Confirmar de arriba: `tsc` 0 · `oxlint` 0 errores en tocados · `build` 0 · `qa:brand` 0 conflictos · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio.

## Registro de cambios — 2026-12-14

### PremiumDatePicker: la hora (`withTime`) queda conectada

**Reporte:** el usuario hizo modificaciones en `PremiumDatePicker.jsx` para incorporar la modificación de la hora y avisa de que, para activarla, se inserta `<PremiumDatePicker withTime value={v} onChange={setV} language="es" />`.

**Estado previo:** la implementación ya estaba en el picker (pestañas «Fecha | Hora», ruedas con imán, emisión `"YYYY-MM-DDTHH:mm"`, lectura de valores solo-fecha), pero nadie la activaba: el wrapper `PremiumDateTime.jsx` no aceptaba la prop y el único `datetime-local` nativo seguía en `FormLifecycleSettings.tsx` (caducidad).

**Cambio (solo frontend):**
- `PremiumDateTime.jsx` — `PremiumDateField` acepta `withTime = false`, lo reenvía al picker, y `type="datetime"` también lo activa; `date`/`time` conservan su contrato.
- `FormLifecycleSettings.tsx` — la «Fecha de caducidad» usa `<PremiumDatePicker withTime value={values.expiresAt ?? ""} onChange={…} language="es" />` en vez del input nativo; mismo campo `expiresAt`, mismo formato. (Hoy la app no importa este componente: queda listo para montar.)
- Regresión: `frontend/.../qa/premium-datetime-with-time.test.js` (5, con render SSR real del trigger con/sin hora).

**Verificación:** rojo antes (2 fallos) · focalizado 11/11 · `tsc` 0 · `oxlint` 0 errores en tocados · `build` 0 · `qa:brand` 0 conflictos · `qa:routes` 124/2 (baseline). Sin cambios de backend; el campo `date` del formulario no gana hora (quedaría a un paso vía `type="datetime"` si se pide). Sin reinicio.

### Gestores de la misma entidad comparten ver/modificar; eliminar es solo del autor

**Reporte:** todos los usuarios con rol de gestor de formularios (`form_creator`) de la misma entidad deben poder acceder y modificar todos los formularios de esa entidad; eliminar un formulario solo debe estar disponible para quien lo creó, y el usuario autenticado solo debe ver la opción de eliminar si es el autor de ese formulario en específico. Quirúrgico, sin margen de error.

**Estado previo (inconsistente):** el listado del gestor ya mostraba los formularios de su entidad (`listFormsScoped`, entidad O huérfanos), pero `canViewForm`/`canWriteForm` solo admitían al dueño: abrir o guardar el formulario de un compañero devolvía 403. Y eliminar pasaba por `getWritableForm`, así que cualquiera con permiso de escritura (compañero de entidad en el panel de entidad, el propio administrador) podía borrar formulario ajeno. La tarjeta enseñaba «Eliminar» siempre.

**Cambio (frontend + backend):**
- Backend — `form.service.js`: predicados exportados `canViewForm`/`canWriteForm` para `form_creator` = **propio O misma entidad** (ambas entidades no vacías e iguales); lo propio se conserva siempre. Nuevo predicado `canDeleteForm` = **solo el autor** (`owner` = actor), para cualquier rol —el super_admin además nunca escribe—; `deleteForm` ya no usa `getWritableForm`: 404 si no existe, 403 «Solo el autor del formulario puede eliminarlo» si no es el autor. Ver/modificar heredan en bloque: guardar, publicar/despublicar, visibilidad, logo y duplicar (la copia nace con el duplicador como autor). Sin cambios: super_admin solo lectura, `form_creator` sin estadísticas/respuestas (`canSeeStats` intacto), alcance del `entity_admin` intacto salvo que eliminar también queda solo-autor.
- Backend — `form.repo.js` `listFormsScoped` (rama `form_creator`): espejo exacto del acceso — `(f.entity_id = $E OR f.owner = $actor)` con entidad, `f.owner = $actor` sin ella. Los huérfanos ajenos salen del panel (sin entidad no pertenecen a la suya; abrirlos habría dado 403).
- Frontend — `FormCard.jsx`: `const esAutor = !!user?._id && !!form.owner && String(form.owner) === String(user._id)`; el ítem «Eliminar» del menú kebab solo se pinta con `esAutor`. El resto de acciones (editar, duplicar, archivar, favorito) se mantiene para todo compañero con acceso.
- Regresiones: `backend/qa/entity-shared-form-access.test.js` (9, con las tablas de verdad propias/ajenas/otra entidad/huérfanos) y `frontend/.../qa/entity-shared-form-delete.test.js`.

**Verificación:** rojo antes del cambio · backend focalizado 29/29 · frontend focalizado 17/17 (`dashboard-single-load` sigue fallando igual que en HEAD: espera `f.status === "published"` donde el código publicado usa `isPublishedStatus`; ajeno a este cambio) · sonda real desechable contra BD (entidad + 2 gestores: A ve y modifica el formulario de B, la lista de A lo incluye, A eliminar → 403 y el formulario sigue existiendo, B autor elimina OK; sonda y datos retirados) · `node --check` 0 en tocados · `tsc` 0 · `oxlint` 0 en tocado · `build` 0 · `qa:brand` 0 conflictos · `qa:routes` 124/2 (baseline). **Hay que reiniciar el backend**; el frontend basta recargar.

### Editar un usuario no cambiaba el Usuario en la tabla (ni se enviaba, ni el backend lo aceptaba)

**Reporte:** al editar el usuario de «mike» y darle «Actualizar», el cambio no se reflejaba en la tabla.

**Causa raíz (confirmada en la Bitácora, 18:14 y 18:15):** doble descarte silencioso. (1) El `submit` de `Users.jsx` (super_admin) no incluía `username` ni `password` en el payload de edición —solo nombre/rol/entidad/URL— aunque el modal sí muestra ambos campos al editar; (2) el esquema zod de `admin.controller.js` ni siquiera declaraba esos campos, así que aunque hubieran viajado, se habrían descartado. El panel de entidad (`EntityUsers.jsx`/`entityAdmin.controller.js`) sí los enviaba y aceptaba: el repo `adminUpdateUser` ya soportaba `username`/`passwordHash` desde antes.

**Cambio (frontend + backend):**
- Frontend — `Users.jsx`: ambas ramas de edición (super_admin y cuenta gestionada) envían ahora `username: values.username || undefined` y `password: values.password || undefined`. Vacío = sin cambios.
- Backend — `admin.controller.js`: `adminUpdateSchema` acepta `username` (mismo patrón que entidad) y `password`; unicidad del nuevo usuario vía `findUserWithSecret` (409 si es de otra cuenta); la contraseña se guarda con `hashPassword`, sale de `data` (`delete data.password`) para que ni el repo ni la auditoría la vean, y su cambio revoca las sesiones de la cuenta (motivo `credentials`, conservando la sesión del super_admin que edita). El correo no se toca: su campo está deshabilitado en edición a propósito.
- Regresiones: `frontend/.../qa/user-edit-username.test.js` y `backend/qa/admin-update-username.test.js` (3).

**Verificación:** rojo antes del cambio · backend focalizado 30/30 · frontend focalizado 36/36 · sonda real desechable contra BD (crear → renombrar usuario → login por usuario y por correo OK → borrado) · `node --check` 0 · `tsc` 0 · `oxlint` 0 errores en tocado (2 warnings preexistentes) · `build` 0 · `qa:brand` 0 conflictos · `qa:routes` 124/2 (baseline). **Hay que reiniciar el backend** para cargar el esquema de actualización; el frontend basta recargar.

### «Correo o usuario» acepta ambos de verdad: toda cuenta nueva nace CON usuario

**Reporte:** el campo de acceso «Correo o usuario» no debe obligar a poner solamente el correo: se debe poder poner también el usuario.

**Causa raíz:** el login ya aceptaba ambos (`findUserWithSecret` busca por `LOWER(email)` O `LOWER(username)`), pero las cuentas creadas por el super_admin nacían SIN usuario: el modal «Nuevo usuario» ocultaba el campo Usuario al crear (solo aparecía al editar) y el backend guardaba `username = NULL`. Sin usuario en la fila, da igual que el campo lo admita: no había nada que teclear excepto el correo.

**Cambio (frontend + backend):**
- Backend — nuevo `backend/utils/username.js` (`deriveUsernameBase`/`uniqueUsernameCandidate`, puras): del correo se deriva un usuario saneado `[a-z0-9._-]{3,32}` con sufijo si está ocupado. `createLocalUser` (punto único de los tres altas: super_admin, entidad y registro por puerta) usa el usuario explícito o el derivado, así **toda** cuenta local nace con usuario. El contexto de la puerta expone `user.username`, y `localResetContext`/`localReset` devuelven también `username`.
- Frontend — en `Users.jsx` el campo Usuario se muestra también al CREAR (la contraseña sigue solo en edición, porque al crear llega por correo); en `EntityUsers.jsx` ya se mostraba. La precarga de la puerta y del portal pasa a ser **usuario∘correo** (`AccessLogin`, `Activar`, `LocalLogin`): el campo sigue editable y vale cualquiera de los dos.
- Datos — relleno único ejecutado: 1 cuenta sin usuario (`mike` → `@miguel.gomez28903`); verificado que se encuentra por usuario y por correo. Al editar un usuario, su Usuario se puede cambiar (p. ej. a «mike») y el acceso lo acepta igual.
- Regresiones: `backend/qa/new-user-username.test.js` (5) y actualización de `qa/new-user-login-identifier.test.js` (precarga usuario∘correo y campo Usuario visible al crear).

**Verificación:** rojo antes del cambio · backend focalizado 27/27 + sonda `welcome-mail-probe` OK · frontend focalizado 35/35 · `node --check` 0 en tocados · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes) · `build` 0 · `qa:brand` 0 conflictos · `qa:routes` 124/2 (baseline). **Hay que reiniciar el backend** para cargar el alta con usuario y el contexto de la puerta.

### Usuario nuevo: «Credenciales inválidas» constantes tras guardar la contraseña (escribía su nombre; la cuenta no tiene username)

> **Supersedida 2026-12-16 en la puerta compartida:** el identificador de login ya no se precarga desde la URL/contexto; cada persona escribe su correo o username. El portal personal del super_admin conserva su precarga.

**Reporte:** tras guardar la contraseña en «Establecer contraseña» y redirigir a Acceso, el toast «Credenciales inválidas» salía constantemente pese a escribir la contraseña correcta (usuario «mike», recién creado).

**Causa raíz (confirmada en BD):** la cuenta nació sin `username` (el modal de alta no muestra ese campo —solo aparece al editar—, así que `username = NULL`) y el único identificador válido es el correo: `findUserWithSecret` busca por `LOWER(email)`/`LOWER(username)`, nunca por el nombre visible. Escribiendo «mike» no se encuentra ninguna cuenta y el backend responde el mismo «Credenciales inválidas» **sin** registrar intento fallido ni bloquear nunca — por eso salía constantemente. Verificado en la BD: `password_set_at` = 17:43 (la contraseña SÍ quedó guardada), `failed_login_attempts = 0`, cero auditorías `auth.local.failed` ese día y `findUserWithSecret('mike') → null`, `findUserWithSecret('miguel.gomez28903@gmail.com') → la cuenta`.

**Cambio (solo frontend, 3 páginas + regresión):** la puerta de acceso es personal (URL asignada a una sola cuenta) y su contexto ya trae el correo (`ctx.user.email`): `AccessLogin.jsx` precarga el identificador con ese correo si el campo está vacío. Además, `localReset` ya devolvía `email` y `Activar.jsx` lo pasa ahora en el `state` de la navegación a la puerta, que lo usa como valor inicial (también en el restablecimiento por token de la propia puerta). Mismo patrón en el portal del super_admin (`LocalLogin.jsx`): precarga desde el `state` de la activación, desde el correo configurado (`getSuperAdminEmail`) y fija el identificador devuelto por `localReset` al volver al modo login. La persona solo teclea su contraseña —que es correcta— y el identificador ya no puede ser su nombre de cuenta.

**Verificación:** rojo antes del cambio · focalizado 26/26 (nueva `new-user-login-identifier` + `set-password-role-interface` + `set-password-confirm-validation` + `user-created-no-modal`) · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes) · `build` 0 · `qa:brand` 0 conflictos · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio (basta recargar el frontend).

### El modal verde con códigos del correo, eliminado en todas sus acciones (era el interceptor de `mail.logs`)

**Reporte:** en Usuarios del super_admin, «Acciones → Reenviar correo» volvía a abrir el modal verde con códigos extraños; debe eliminarse y revisarse toda acción que pueda activar ese tipo de modal para que no vuelva a mostrarse nunca.

**Causa raíz (no era la página de usuarios):** el interceptor de respuesta de `frontend/.../src/lib/api.js` leía `data.mail.logs` / `data.mailLogs` de CUALQUIER respuesta y llamaba a `showMailDialogs(logs)`, que abría un `AlertDialog` por cada línea de diagnóstico del backend —la de éxito («✅ APIMailer respondió con éxito: {JSON crudo}») clasificada como success/verde—. El backend mete esos logs en el resultado del correo (`mail.service.js`) y los controladores los devuelven por HTTP. Solo `forgot` estaba exento (`__noMailDialogs`); el alta y el reenvío (super_admin y entidad) no, por eso el modal sobrevivía aunque las páginas ya confirmaban con toast. El alta además apilaba este modal sobre el antiguo `SuccessModal` (retirado en la entrada del alta sin modal).

**Cambio (frontend + backend):**
- Frontend — fuera el mecanismo entero: bloque de correo del interceptor de `lib/api.js` (ya no abre diálogos por el contenido de ninguna respuesta), módulo `feedback/mailDialogs.ts` eliminado, bandera `__noMailDialogs` retirada de `services/index.js` y de los comentarios de `LocalLogin.jsx`. Barrido de gemelos (mismo tipo: modal de resultado de una acción de correo): `RecoveryModal` ya no abre el `SuccessModal` verde «Instrucciones enviadas» —toast `recoverySentTitle/Body` y salto directo al paso del código—; el portal del super_admin ya no abre su modal «Código enviado» ni los `ErrorModal` de ese flujo (correo no-super y sin conexión pasan a `toast.error`, y el envío se confirma con `toast.success(accessCodeSent*)` entrando al paso del código); `Users.jsx` y `EntityUsers.jsx` ya no abren el `ErrorModal` offline (`guard` → toast `notifyUsersError`/`notifyError`; en `EntityUsers` el estado ni siquiera se pintaba). Ya NO queda ningún `SuccessModal`/`InfoModal`/`ErrorModal`/`WarningModal` en el código de producto (solo su definición en `Modal.tsx` y la galería `DesignShowcase`). Los `StatusModal` que quedan son las alertas de retención de la Bitácora (info/aviso, no resultado de una acción de correo).
- Backend (defensa en profundidad) — los logs de diagnóstico dejan de viajar por HTTP: `welcome.service.js` limpia el resultado con `sinLogsDeCorreo` (`{ logs, ...publico }`) en el alta, el reenvío y el acceso del super_admin, y `localForgot` ya no devuelve `mailLogs`. El diagnóstico sigue en la consola del servidor; la respuesta solo lleva `{ sent, reason, to }`.
- Regresiones: «el mecanismo no existe» y «reenvío = solo toast» en `qa/user-created-no-modal.test.js` (+4); `backend/qa/mail-logs-not-exposed.test.js` (+2).

**Verificación:** rojo antes del cambio · frontend focalizado 22/22 (`user-created-no-modal` + `set-password-role-interface` + `set-password-confirm-validation`) · backend 11/11 (`mail-logs-not-exposed` + `recovery-code-logging` + `set-password-role-context`) · `node --check` 0 en tocados · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes) · `build` 0 · `qa:brand` 0 conflictos · `qa:routes` 124/2 (baseline). **Hay que reiniciar el backend** para que deje de enviar los logs (el frontend ya no los mostraría de todos modos).

### «Confirmar nueva contraseña»: el aviso solo se activa tras escribir en ese campo, y «coinciden» es igualdad pura

**Reporte:** en la tarjeta de establecer contraseña, el segundo campo enseñaba «Las contraseñas no coinciden» aunque ambas coincidían, y el aviso saltaba en cuanto se escribía en el primer campo (Contraseña), antes de tocar el segundo.

**Causa raíz (una sola expresión en `SetPasswordForm`):** el error del campo de confirmación era `password.length > 0 && !passwordsMatch`, donde `passwordsMatch = password.length >= 8 && password === confirmPassword`. (1) El disparador era que el PRIMER campo tuviera texto, no haber escrito en el segundo; (2) la longitud mínima estaba mezclada dentro de «coinciden», así que dos contraseñas idénticas de menos de 8 caracteres se declaraban «no coincidentes» siendo iguales.

**Cambio (solo frontend, `SetPasswordForm.jsx` + regresión):** «coinciden» pasa a igualdad pura (`password === confirmPassword`) y la longitud queda en su propia comprobación (`passwordsLongEnough`), que sigue siendo requisito para habilitar el botón en `ready` pero ya no contamina el mensaje. El aviso (`showMismatch`) exige además `confirmTouched` —se activa al escribir o pegar en el campo de confirmación (`handleConfirmChange`/`handleConfirmPaste`)— y texto en ese campo; escribir en Contraseña ya no lo dispara, y si después se edita la primera y deja de coincidir, el aviso aparece porque la confirmación ya fue tocada. Al guardar se limpia también `confirmTouched`. Aplica a las tres pantallas que comparten el formulario (`/activar`, puerta `/a/<slug>` y portal del super_admin).

**Verificación:** rojo antes del cambio · focalizado 13/13 (nueva `set-password-confirm-validation` 4 + `set-password-role-interface` 9) · `tsc` 0 · `oxlint` 0 errores en el tocado (1 warning preexistente de `es` sin uso) · `build` 0. Sin cambios de backend; sin reinicio.

### «Establecer contraseña»: fuera el destello del super_admin al abrir el enlace del correo

**Reporte:** «estoy volviendo a dar click en el enlace del botón Establecer mi contraseña enviado por correo y primero se abre la interfaz del superadmin y después redirecciona a la interfaz del rol del usuario creado; quiero que se vea directamente la interfaz del rol del usuario nuevo».

**Causa raíz:** en `/activar`, el tramo «aún sin rol conocido» (correo antiguo sin `?role=`, resolviendo el contexto desde el token) montaba `SuperAdminStage` con `verifying`: el escenario del super_admin se veía un instante y al llegar el rol saltaba a la tarjeta del gestor. Con `?role=` ese tramo ni se pisaba —la interfaz del rol ya era la del primer pintado—, pero el enlace reutilizado era de los anteriores al parámetro. La pantalla de «Enlace no válido» también usaba el escenario del super_admin.

**Cambio (solo frontend, `Activar.jsx` + regresión):** la espera sin rol es ahora neutra (`PageLoader` con «Verificando acceso…» sobre fondo de la app, sin escenario de ningún rol) y «Enlace no válido» es una pantalla neutra propia. `SuperAdminStage` aparece una sola vez en la página: la rama `role === "super_admin"`. Con `?role=` (correos nuevos) la interfaz del rol se pinta desde el primer render, sin espera ni salto; con un correo antiguo, el único paso intermedio es la espera neutra. Prueba nueva en `qa/set-password-role-interface.test.js` (9): el tramo sin rol no contiene `SuperAdminStage` ni `AuthCard` y el super solo aparece tras `const form =`.

**Verificación:** rojo antes del cambio · focalizado 9/9 · `tsc` 0 · `oxlint` 0 en el tocado · `build` 0 · `qa:brand` 0 conflictos semánticos · `qa:routes` 124/2 (baseline). Sin cambios de backend por esta parte (sigue haciendo falta el reinicio de la entrada anterior para los correos nuevos con `?role=`).

### «Establecer contraseña» abre con la interfaz del rol del enlace (y la pestaña ya no dice «Página no encontrada»)

**Reporte:** al crear un gestor de formularios y abrir el enlace del correo, la página «Establecer contraseña» se veía con el diseño del super_admin y la pestaña del navegador decía «Página no encontrada»; debe mostrar la interfaz del rol creado —la del super_admin es única y distinta; gestor de entidad y de formularios, la suya— y la pestaña, «Establecer contraseña».

**Causas raíz:** (1) `/activar` pintaba siempre `SuperAdminStage` con campos `SaField`, sin mirar el rol; (2) `/activar` no existía en la tabla de títulos (`pageTitle.js` caía al 404) y el título no recibía la `search`, así que el restablecimiento por `?token=` desde `/a/<slug>` o el portal tampoco se distinguía del acceso.

**Cambio (frontend + backend):**
- Backend — `activationUrlFor(base, token, role)` añade `&role=…` solo si es un rol real (el correo de bienvenida ya pasaba `role` en ambos altas y en el reenvío); sin rol o inventado, el enlace conserva su forma anterior. Nuevo `POST /auth/local/reset-context` (`localResetContext`, con el limiter local en `app.js`): público, por token y **sin consumirlo**, devuelve rol + entidad + puerta para los correos antiguos sin `?role=`. `findUserEntityContext` ahora incluye también `role`.
- Frontend — `Activar.jsx` lee `?role=` para pintar al instante la interfaz del rol y siempre pide el contexto del token (`localAuthApi.resetContext`, nuevo en `services/index.js`, sin consumirlo): confirma el rol —manda el del servidor si llega— y trae la entidad para el sello; sin `?role=` (correos antiguos) ese contexto es el que decide la interfaz, con el esqueleto de verificación mientras llega y «Enlace no válido» si el token no vale. `super_admin` → `SuperAdminStage` (su escenario propio, con la credencial del rol); `entity_admin`/`form_creator` → `AuthCard` con `role`/`entity` (el mundo y el medallón de su puerta). `SetPasswordForm` gana `variant` (`"sa"` por defecto → `SaField`; `"ac"` → `AuthField`) y la puerta `/a/<slug>` ya restablece con `variant="ac"`; el portal del super_admin queda intacto. `pageTitle.js` acepta `search` y `App.jsx` se la pasa: `/activar` y cualquier `?token=` en puerta/portal titulan «Establecer contraseña»; sin token, los títulos de siempre.
- Pruebas nuevas: `frontend/.../qa/set-password-role-interface.test.js` (8) y `backend/qa/set-password-role-context.test.js` (5) (+ la vecina `recovery-code-logging`).

**Verificación:** rojo antes del cambio · frontend focalizado 8/8 y backend 9/9 (nueva + `recovery-code-logging`) · `node --check` 0 en tocados · `tsc` 0 · `oxlint` 0 errores en tocados (2 warnings preexistentes) · `build` 0 · `qa:brand` 0 conflictos · `qa:routes` 124/2 (baseline). **Hay que reiniciar el backend** para cargar el enlace con rol y el endpoint de contexto.

### Crear usuario ya no abre el modal verde de resultado: solo el toast, en palabras normales

**Reporte:** «verifica el modal verde que aparece primero cuando se crea un usuario nuevo, que muestra códigos y textos inintendibles; quiero que ese modal no aparezca».

**Diagnóstico:** tras el alta se disparaban DOS avisos: el toast de confirmación (`notifySaved`) y, encima, un `SuccessModal` verde («Credenciales enviadas») o un `InfoModal` («Cuenta creada · correo pendiente») según saliera el correo de bienvenida (`setCreated({ user, mail })` en `Users.jsx`). Ese diálogo duplicaba el toast y era el que sobraba.

**Cambio (solo frontend, 3 archivos + regresión):**
- `src/pages/admin/Users.jsx` y `src/pages/entity-admin/EntityUsers.jsx` — fuera el estado `created` y los dos modales de resultado post-alta (y sus imports huérfanos). El alta sigue confirmándose con el toast habitual, que ahora lleva la descripción humana del envío: «Se enviaron el usuario, la contraseña y la URL de acceso a …» o «…no se pudieron enviar las credenciales a …. Compártelas manualmente.», según `mail.sent`. Sin backend nuevo.
- `src/components/admin/AdminKit.jsx` — `notifySaved` acepta `options.description` y lo reenvía al toast; sin descripción conserva el comportamiento anterior en el resto del panel.
- Prueba nueva `qa/user-created-no-modal.test.js` (5): ningún `SuccessModal`/`InfoModal`/`setCreated` en ambos flujos de alta, y la descripción humana viaja en el toast.

**Verificación:** rojo antes del cambio · focalizado 18/18 (nueva + `access-url-assignment` + `black-tip` + `users-status-labels`) y backend 11/11 · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes; se retiró un import sin uso) · `build` 0 · `qa:brand` 0 conflictos · `qa:routes` 124/2 (baseline). Sin reinicio de backend por esta parte.

### Fix: crear usuario fallaba con «password Required» (el modal no pide contraseña, el backend la exigía)

**Reporte:** al crear un usuario con una URL «Sin asignar» el alta devolvía `invalid_type … path: ["password"], message: "Required"`.

**Causa raíz:** desacople modal ↔ backend. El modal «Nuevo usuario» (`Users.jsx`) no pide contraseña a propósito —las credenciales llegan en el correo de bienvenida (enlace de activación, variante A, o contraseña temporal, variante B)— y su payload nunca incluye `password`; pero `registerSchema` en `localAuth.controller.js` la exigía (`z.string().min(8)`), así que zod reventaba antes de crear nada. El mismo desacople existía en el alta de creadores del admin de entidad (`EntityUsers.jsx` tampoco envía contraseña y `createUserSchema` la exigía).

**Cambio (solo backend, 2 archivos + regresión):**
- `backend/controllers/localAuth.controller.js` — `password` pasa a `.optional()` en `registerSchema`; en `localRegister`, `initialPassword = data.password || generateTempPassword()` es la que se hashea y la que viaja a `sendWelcomeForNewUser` (en variante A la ignora el correo y queda sustituida al activar; en B es la temporal que recibe la persona, con `mustChangePassword`). El registro público por URL (`register-by-access`) conserva la contraseña obligatoria vía `.extend()` sobre el esquema compartido: ahí la elige la persona.
- `backend/controllers/entityAdmin.controller.js` — mismo tratamiento en `createUserSchema`/`createUser`.
- Prueba nueva `backend/qa/admin-register-password.test.js` (6): alta sin contraseña en ambos caminos, hash/correo con la inicial, registro público sigue exigiéndola, endpoint sigue siendo solo de super_admin y los payloads de ambos modales no incluyen `password`.

**Verificación:** rojo antes del cambio · focalizado 11/11 (`admin-register-password` + `access-url-assignment`) · `node --check` 0 en tocados. Compatibilidad: quien sí envíe `password` explícita conserva el comportamiento anterior. **Hay que reiniciar el backend** para cargar el arreglo.

### URLs de acceso: pastilla «Asignado/Sin asignar» y bloqueo de las ocupadas en Nuevo usuario

> **Supersedida 2026-12-16:** la URL no es exclusiva de una cuenta. Es canónica por entidad/rol y se comparte; no se bloquea por contar con usuarios asignados. Véase el registro de URLs canónicas al inicio.

**Reporte:** «cada URL de acceso es única para cada usuario»: en el modal «Nuevo usuario», al elegir entidad y desplegar sus URLs, las ya asignadas a otros usuarios deben llevar un badge moderno (el diseño de la tabla de usuarios para el Estado) en rojo de la paleta con el texto «Asignado», y las libres «Sin asignar»; al intentar usar una asignada, cursor `not-allowed` con el tooltip moderno explicando que no se puede porque ya pertenece a otro usuario.

**Cambio (frontend + backend):**
- Frontend — nuevos `src/lib/accessUrlAssignment.js` (lógica pura: `getAssignedUsers`/`isAccessUrlAssigned`/`isAccessUrlBlocked`/`assignedUserLabel` y navegación `first/last/stepEnabledIndex` que salta las bloqueadas) y `AccessUrlSelect.jsx` usa la `Pill` existente de la tabla (`tone="rose"` = `--color-danger` para «Asignado», `tone="green"` para «Sin asignar», con punto, también en el disparador). La fila ocupada es el ancla de `BlackTip` (delay 200 ms): cursor `not-allowed`, fondo `danger/5`, icono en rojo, `aria-disabled` + motivo `sr-only`, y `choose()` la rechaza (clic y Enter); el teclado la salta. El tooltip nombra al usuario dueño (««Ana Pérez» ya tiene esta URL asignada…»). `AccessUrlField`/`Users.jsx` pasan `currentUserId` solo al editar, para que una cuenta conserve su propia URL. Claves `accessUrlAssigned`/`accessUrlUnassigned`/`accessUrlAssignedBlocked` es/en en `roleI18n.js`. El listado ya traía `assignedUsers` (`SELECT_LIST` en `accessUrl.repo.js`), sin tocar el backend de datos.
- Backend — la unicidad deja de ser solo visual: `user.repo.findUsersByAccessUrlId` (nuevo) + `hasOtherAssignedUser` puro (`backend/utils/accessUrlAssignment.js`) dentro de `assertAccessUrlFor` (punto único de validación): una URL asignada a otra cuenta devuelve 409 «Esta URL de acceso ya está asignada a otro usuario». Las ediciones de `admin.controller.js` y `entityAdmin.controller.js` pasan `excludeUserId: target._id`. Sin índice único nuevo en BD (podría haber duplicados heredados; la validación en servicio ya gobierna los caminos de alta/edición).
- Pruebas nuevas: `frontend/.../qa/access-url-assignment.test.js` (8) y `backend/qa/access-url-assignment.test.js` (5), en rojo antes de implementar.

**Verificación:** frontend focalizado 13/13 (`access-url-assignment` + `black-tip` + `users-status-labels`) y vecinos 4/4 · backend focalizado 5/5 · `node --check` 0 en tocados · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes) · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Dos pruebas vecinas ya fallaban en HEAD sin tocar sus ficheros (`users-role-select` y `superadmin-pages-i18n`, conteos de `aria-label`). **Hay que reiniciar el backend** para cargar la validación 409.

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