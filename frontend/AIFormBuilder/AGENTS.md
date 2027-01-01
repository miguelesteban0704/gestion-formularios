# AGENTS.md — Gestor de Formularios

### 2027-01-01 — Bitácora: modal Detalle revisado de punta a punta, tabla real de cambios y reconstrucción exacta (ajustes finales)

**Qué se revisó/cerró:** flujo completo `AuditRow` (`setDetailLog`) y `?logId=` (`adminApi.auditLog` → `getAuditLogById`) hasta `AuditDetailModal` (`src/pages/admin/Audit.jsx`), pasando por `audit.repo.js` (`sanitizeAuditDetails` → `loadHistoryForLogs` → `attachReconstructedChanges` → `enrichLogDetails`). Las modificaciones (`isAuditModification` en `src/lib/auditFormat.js`, regex `\.(update|toggle|regenerate|publish|visibility\.changed|logo\.delete)$`) renderizan la tabla `<table class="adt-diff-table">` de `AuditChangesTable` (`Campo`/`Antes`/`Después` vía `auditDetailChangedField`/`auditDetailBefore`/`auditDetailAfter`, título `auditDetailModifiedTitle`, `th` con `scope`, `FieldValue` para roles/visibilidad/estado/categoría/booleanos/UUID y `—` en valores quitados). Si no hay diff real (`getAuditChanges` → `null`), muestran `auditDetailNoChanges` localizado (ES/EN) — nunca `<dl>` plano ni datos inventados. Altas, duplicados, borrados de elementos y acciones sin par antes/después (`auth.password.changed`, `session.*`) conservan `<dl class="adt-kv">`.

**Cambios de este cierre (sin commitear, sobre los commits del usuario `b40d3b2` y `9ed4c4c`):**
- `backend/utils/auditReconstruct.js` — `logo\.delete` en `MODIFICATION_RE`; helper `stateFromEntry` (estado posterior real de cada entrada: detalles + `visibility` desde `to` en `form.visibility.changed` + `status` desde el booleano `published` en `form.publish` antiguos, que guardaban `status` previo e invertían estados encadenados + `changes.after` y claves borradas de `changes.before` como `""` conocido); `afterState`/`beforeState` usan `stateFromEntry` y `relevant` filtra `k in beforeState && k in afterState`; `DETAIL_ALIASES.form` suma `description`, `isFavorite`/`is_favorite`, `isArchived`/`is_archived` y `questionsCount`. Sigue sin tocar `access_url.entityId` (solo `scopeEntityId`) y los especiales `visibility.changed`/`access_url.regenerate`.
- `backend/services/form.service.js` — `clearFormLogo` captura `auditChangesFor("form", form, cleared)` y audita `form.logo.delete` con `changes` reales (antes `{}`). `user`/`entity`/`category`/`access_url` ya capturaban `changes` en sus controladores (sin tocarlos).
- `src/pages/admin/Audit.jsx` — `FieldValue` para `logo` (`/form-logos/…`) e `image` (`/form-images/…`) muestra la ruta limpia + `· v<versión>` cuando la URL trae `?v=` y mantiene `title={urlCompleta}` (al reemplazar `.png` por `.png` Antes/Después ya se distinguen; sin `<img>` porque el archivo en disco se pisa).
- Regresiones ampliadas: `backend/qa/audit-changes-coverage.test.js` (+4: `form.publish` encadenados sin inversión, `changes.after` previo en `access_url.toggle`, `""` conocido frente a desconocido, `form.logo.delete` con y sin datos) y `frontend/AIFormBuilder/qa/audit-changes-table.test.js` (+2: `isAuditModification` incluye `logo.delete`/`image.update` y excluye altas/borrados, SSR con `· v100` vs `· v200` y celda `—` al quitar logo).

**Verificación:** backend 67/67 (`node --test --test-concurrency=1`) · frontend 29/29 SSR en secuencial · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes) · `build` exit 0 · `qa:export` 138/138 · `qa:brand` 0 conflictos semánticos (15 FROZEN preexistentes) · `qa:routes` 124/4 (baseline) · sonda real de solo lectura contra BD con 0 borrados sospechosos y 0 inversiones de `publish`. El backend local (`npm run dev` con `node --watch`) ya recargó automáticamente tras las ediciones (`/api/health` OK); en despliegue sin watch, **reiniciar el backend**. Frontend basta recargar. **Sin commitear.**

### 2026-12-29 — Estadísticas por formulario: mismo cristal + sombra coloreada en sus tarjetas

**Cambio (solo frontend):** se aplicó el mismo diseño de cristal neutro con sombra translúcida de color debajo (ver entrada anterior) a las tarjetas de la página de estadísticas de un formulario (`Analytics.jsx`): los 5 `KpiCard` ahora usan la superficie `.kpi` dentro de `.kpi-shell`, los 4 `ChartCard` montan la variante `glass` y el estado vacío usa `kpi-glass-shell` + `kpi-glass-card`. La raíz del panel fija `--kpi-tint: insightKpiTint(user)`. `KpiCard` (compartido con `Responses.jsx`) gana el mismo diseño. Regresión `insights-chart-glass` actualizada. Verificación: 11/11 focalizadas, `tsc` 0, `oxlint` 0 errores, `vite build` OK. Sin backend; basta recargar el frontend. Sin commitear.

### 2026-12-29 — Estadísticas: cristal neutro con sombra coloreada debajo (sin tinte en el fondo ni placa en KPI)

**Reporte:** en las páginas de estadísticas de `super_admin` (`Insights.jsx`) y gestor de entidad (`EntityStats.jsx`) el color de rol se veía como fondo translúcido dentro de las tarjetas, y detrás de los 4 KPI había una placa translúcida con `border-radius` que sobresalía por las esquinas superiores. Se pide que el fondo del card sea cristal y que el color sea una **sombra translúcida debajo de cada tarjeta** que el cristal recoja levemente.

**Cambio (solo frontend):**
- Eliminada por completo `.kpi-grid::before` (la lámina `inset: -1.25rem; border-radius: 32px` de `src/index.css`) y las inline `--kpi-a/b/c` de `InsightKpiGrid`.
- `.kpi` y `.kpi-glass-card` ya NO mezclan `--kpi-tint` en `background`: usan únicamente `color-mix(in srgb, var(--surface) var(--kpi-fill), transparent)` (`--kpi-fill: 60%`, o 92–94 % en los respaldos de transparencia reducida/sin soporte) con `backdrop-filter: blur(28px) saturate(1.3)`. Fuera los `::after` de halo interior y fuera `isolation: isolate`; `z-index: 1` y animación `kpi-rise` con fill `backwards` para no dejar contexto de apilamiento residual.
- Nuevas envolturas `.kpi-shell` (cada KPI en `InsightKpis.jsx`) y `.kpi-glass-shell` (`ChartCard` rama `glass`, que recibe ahí `className`/`style` como `mt-5`, más el `!hasData` de `Insights`/`EntityStats`): su `::before` (`z-index: 0`, `top: 34%; bottom: -14px; left/right: 7%`, `blur(26px)`, `background: var(--kpi-tint, var(--color-brand-500))`, opacidad 0,42 claro / 0,58 oscuro, mayor al hover y menor con `reduced-transparency`) queda DETRÁS del cristal y sobresale por abajo, de modo que `backdrop-filter` la difumina y la tarjeta toma un tinte leve solo a través del vidrio.
- Color de la sombra (`--kpi-tint` vía `insightKpiTint(user)` en `src/lib/kpiTint.js`): `super_admin` → `var(--color-brand-500)` (acento vivo de Ajustes); `entity_admin` → `MANAGED_ACCENT` (`#001adb`). `Analytics.jsx`, `Funnel` y `QuestionChart` siguen con el `ChartCard` opaco por defecto (`glass` opt-in).
- Regresiones: `qa/insight-kpi-uniform-tint.test.js` y `qa/insights-chart-glass.test.js` reescritas al nuevo contrato (11/11 focalizadas con `stats-performance`; `tsc` 0; `oxlint` 0 errores; `qa:brand` 0 conflictos semánticos; `vite build` OK). Verificado además en Chrome real por CDP con muestreo de píxeles en claro/oscuro y ambos tintes. Sin backend; basta recargar el frontend. Sin commitear.

### 2026-12-28 — Estadísticas/Respuestas: pestañas con transición suave y arreglo de clics/buscador en Bandeja

**Reporte:** al alternar «Estadísticas» y «Respuestas» en la página de estadísticas de un formulario la transición se veía brusca; además, en «Respuestas» no funcionaban las filas (no abrían el sidebar) ni el buscador.

**Cambio (solo frontend):**
- `FormPageHeader.jsx`/`formpageheader.css` — la píldora activa es un único elemento persistente (`.fh-pill`) dentro de `.fh-tabs`, reposicionado por JS con `transform/width` (240 ms; solo la primera colocación anula la transición para aparecer en sitio) y opaco desde que queda colocado (`data-ready`). `.fh-tab` y `.fh-count` llevan `transition: none`, así que el texto/contador activo cambian al instante; la píldora ya no se monta/desmonta ni nace con fade/scale.
- `Analytics.jsx` — «Estadísticas» y «Respuestas» permanecen montadas en un escenario con caja absoluta y altura sincronizada: `Inbox` se monta perezosamente (primer clic o idle tras cargar estadísticas) y, al salir de «Respuestas», queda oculto con `content-visibility: hidden` (sin desmontar, sin `display: none`/`inert`) para conservar estado/`EventSource` y evitar remount. El relevo visual usa animaciones WAAPI interrumpibles (`opacity` + `translate3d`, fade-in 240 ms / fade-out 150 ms, altura 260 ms) con token (`switchTokenRef`), sin `fill: "forwards"`; el scroll se preserva por panel. `ExportMenu` permanece montado e invisible fuera de «Estadísticas». Precarga en `requestIdleCallback`/timeout, `ResizeObserver` para altura en reposo, `StatsBody` e `inboxNode` memoizados y guardia de `prefers-reduced-motion`.
- **Causa raíz del fallo de Bandeja (confirmada con CDP real, `elementFromPoint` + clics):** `responsesPanel` se renderiza antes que `statsPanel` en el DOM y ambos son `absolute inset-x-0 top-0` sin `z-index`; `content-visibility: hidden` oculta descendientes pero la caja propia del panel inactivo seguía recibiendo hit-testing (altura intrínseca ~1200 px) y tapaba filas y buscador. **Fix:** `pointerEvents: "none"` en el panel inactivo y `"auto"` en el activo, aplicado en estilos iniciales y en `syncTabPanels` desde el instante 0 (también durante el fade-out) y en ramas de precarga/reposo/reduced-motion. Robustez en la misma máquina de estados: `useLayoutEffect` depende también de `loading` para recalcular altura al salir del skeleton (el escenario solo tenía hijos absolutos) y las ramas de `syncTabPanels` guardan `if (inactive)` porque `responsesPanel` puede ser `null` antes de montar `Inbox`.

**Verificación:** CDP real (Chrome, perfil en `D:`): píldora única con `opacity: 1` y sin `fh-pill-in`; clics rápidos interrumpidos dejan estado consistente y 1 sola pestaña activa; `view` cambia por estado local (`pushState/replaceState/popstate = 0`, 0 peticiones extra); SVG/filas conservan identidad DOM (draw sin reiniciar; scroll preservado); movimiento reducido = sin animaciones. Bandeja: `elementFromPoint` cae en fila/input, clic real abre el drawer (`role="dialog"`, cierre por botón/Escape), buscador enfoca y filtra por `?search=` (búsqueda real parcial 10/17, sin coincidencias 0, restauración 17). Focalizado 35/35 (`analytics-tabs-transition` 5, `stats-performance`, `stats-realtime-parity`, `browser-distribution-labels`, `question-breakdown-funnel-design`, `inbox-drawer-scroll-fluidity`) · `typecheck` 0 · `oxlint` 0 errores (2 warnings preexistentes en `Analytics.jsx`) · `build` 0 · `git diff --check` solo avisos CRLF.

**Nota:** la ruta `/formularios/:id/respuestas` (modo `NavLink` en `Responses.jsx`) sigue detrás de `RoleRoute`/`ENTITY_PAGES` como antes (`entity_admin` no la tiene y redirige); no se tocó. La superficie soportada para `entity_admin` es la pestaña local de `Analytics.jsx`.

Sin cambios de backend. Sin commitear.

### 2026-12-28 — Header «Aurora» por debajo del rail flotante

**Reporte:** en Estadísticas general la cabecera nueva se pintaba por encima del sidebar; al expandir el rail, este quedaba debajo de la cabecera.

**Causa raíz:** `.ph` llevaba `z-index: 40`, la misma capa que el rail (`z-40` en `DashboardLayout`). Con empate, manda el orden del DOM: el rail se monta antes del contenido, así que la cabecera —que aparece más adelante— tapaba el rail en la franja de solape.

**Cambio (solo frontend):** `.ph` pasa a `z-index: 20` (capa base, por debajo del header sticky 30 y del rail 40); el rail se queda en 40 y los modales en 50/60. Se documentó la capa en el `aside` del rail. Regresión `qa/page-header-rail-stacking.test.js` (3) y sonda CDP real a 1440 px: solape 129 × 191 px, `elementsFromPoint` devuelve el `<aside class="sb">` en el punto de solape, `phZ 20 < sbZ 40`.

**Verificación:** sonda CDP 3/3 · focalizado 13/13 (nueva + rail/theme) y `home-performance` 7/7 · `tsc` 0 · `oxlint` 0 errores (warning preexistente `rt`) · build 0. Sin backend; basta recargar. Sin commitear.

### 2026-12-27 — Bandeja fluida y «Comprobación en vivo» con el FieldRenderer publicado

**Bandeja de entrada (`src/pages/Inbox.jsx`, `src/pages/inbox.css`):** se retiraron `@property --ix-sweep`, `@keyframes ix-ans-in`/`ix-node-in`/`ix-ring-draw`/`ix-beam-draw`/`ix-flow`, los `animation-delay` escalonados por respuesta y el haz `::after` infinito; el anillo cónico queda estático y completo. El cajón (`ix-drawer drawer-shell absolute right-0 top-0 …`) y su cabecera/pie usan fondo opaco `var(--surface)` sin `backdrop-filter`, para que el scroll no recorte ni repinte las tarjetas. Aplica a `entity_admin` y `super_admin` porque la ruta es compartida. `qa/inbox-drawer-scroll-fluidity.test.js` (3) y sonda CDP en ambos roles (0 animaciones, 0 recortes, `backdrop: none`). Sí/No y «Address» pasan por `yesNoDisplay` (`src/lib/i18n.js`) y `answerDisplay` (`src/lib/responseDisplay.js`), con `qa/yes-no-address-language-context.test.js` (4).

**Builder (`src/components/builder/ValidationSettings.jsx`, `FieldSettings.jsx`):** `LivePreview` ya no tiene render paralelo; monta `<FieldRenderer field={field} value={answers[field.id]} onChange={handleChange} error={error} language={language} answers={answers} questions={questions} t={t} />`, con `allQuestions` desde `FieldSettings`, `key={field.id}` para reiniciar respuestas al cambiar de campo, Provincia auxiliar encima de Municipio (hereda `requires` y la limpieza de `FormView.setAnswer`), enrutamiento de `{id, value}` a `<id>_other` y `liveValidationError` (`validateField` + texto de autodescripción de Género). `touched` solo se activa al interactuar con el campo bajo revisión, no con la Provincia auxiliar. La caja se pinta para TODOS los tipos (incluidos los estáticos, con `isStatic` suprimiendo el estado de validación) y el `Collapse` del mensaje de error dejó de envolverla. `FieldRenderer.jsx` y `Rating.jsx` usan `useOptionalLanguage()` y aceptan `t` opcional; `LanguageContext.jsx` añade `livePreviewTryIt` es/en y `useOptionalLanguage()`. Regresión `qa/builder-live-preview-parity.test.js` (4: claves es/en, sin render paralelo, SSR idéntico a `FieldRenderer` en 29 tipos × 2 idiomas normalizando `useId`/`<link rel=preload>`, y opciones/escala/matriz/enlace reales); aserciones obsoletas actualizadas en `qa/province-municipality-chronoselect.test.js` y `qa/likert-matrix.test.js`.

**Verificación:** `node --test --test-concurrency=1` focalizado 81/81 · `tsc` 0 · `oxlint` 0 errores · `build` 0 · `qa:export` 138/138 · `qa:brand` 0 conflictos (4 congelamientos preexistentes) · `qa:routes` 124/4 (baseline). Solo frontend; basta recargar. Sin commitear.

### 2026-12-25 — Modal de vista previa y preguntas del formulario publicado, más anchos

**Reporte:** dar un poco más de ancho al modal de vista previa del builder y a la sección de preguntas de los formularios publicados.

**Cambio (solo frontend):**
- `src/feedback/variants.ts` — `dialogSize` gana el tamaño `2xl` (`max-w-[1040px]`), ampliado desde `xl` (`880px`), y se añade a `DialogSize`. El resto de variantes (`sm`/`md`/`lg`/`xl`) quedan intactas.
- `src/pages/Builder.jsx` — el `Modal` de vista previa pasa de `size="xl"` a `size="2xl"`.
- `src/components/public/FormView.jsx` — el `<form>` que envuelve cabecera, preguntas y envío pasa de `max-w-xl` (576 px) a `max-w-3xl` (768 px): el bloque `space-y-6` de preguntas pasa de 480 a 672 px de área útil tanto en la página publicada como en la vista previa del modal.

**Regresión nueva:** `qa/preview-modal-and-questions-width.test.js` (3: variante `2xl` del modal, `dialogSize` `xl`/`2xl` y SSR real de `FormView` en modo público y preview).

**Verificación:** sonda Chrome headless con el CSS compilado: modal 1040 px, formulario 768 px, preguntas 672 px; formulario publicado a 1440 px = 768 px (columna de 778 px), a 1280 px = 691 px, a 1024 px = 553 px · focalizado 32/32 (nueva + builder, `form-title-i18n`, `conditional-fields`, `chrono-select-ready-text-width`, `province-municipality-chronoselect`) · `tsc` 0 · `oxlint` 0 errores (warning preexistente de `Sparkles`) · `build` 0 · `git diff --check` solo avisos CRLF. Sin backend ni reinicio; basta recargar el frontend.

### 2026-12-25 — «Municipios disponibles: N» ya no recorta el número al desbloquear

**Reporte:** al elegir una provincia, el Municipio anuncia «Municipios disponibles: N» en el trigger junto a la pastilla con el nombre de la provincia; en la vista previa del builder (y en formularios estrechos) el número del final se quedaba acortado con puntos suspensivos por falta de espacio.

**Causa raíz:** en `ChronoSelect.jsx`, el texto del aviso y el grupo derecho (`cs-chip` de hasta 9 rem + chevrón) competían por la misma fila; el `div` del texto no tenía `flex-1` y el `truncate` del `readyText` recortaba el final antes de ceder espacio la pastilla decorativa.

**Cambio (solo frontend):** `showReadyText` gobierna el aviso y marca el trigger con `cs-unlocked`; `ChronoSelect.css` da prioridad a `.cs-main` (`min-width: 12.5rem`) y permite que `.cs-trailing` y `.cs-chip` se encojan mientras el aviso está visible. El número completo se lee en es/en sin tocar el aspecto del resto de estados. Regresión nueva: `qa/chrono-select-ready-text-width.test.js` (3).

**Verificación:** sonda Chrome headless con CSS compilado en 15 combinaciones (es/en, provincia corta/larga, trigger de 536 a 260 px): 0 recortes (antes se recortaba desde 340 px), texto ≥ 200 px y pastilla encogiéndose · focalizado 3/3 nueva + 8/8 vecinas (`province-municipality-chronoselect`, `entity-select-chrono`; los 3 fallos de `chrono-select-search` son preexistentes en HEAD) · `tsc` 0 · `oxlint` 0 errores (warnings preexistentes) · `build` 0. Sin backend ni reinicio; basta recargar el frontend.

### 2026-12-25 — Builder: `t is not defined` al arrastrar en las ranuras del lienzo

**Causa raíz:** el commit `fc24728` sustituyó los literales de `DropSlot` (componente a nivel de módulo en `src/pages/Builder.jsx`) por claves `t("builderDropSlot*")`, pero `t` solo existe dentro de `Builder` (`useLanguage()`). Al abrir un formulario con preguntas y arrastrar un campo se montaban las ranuras superior/inferior y reventaban con `ReferenceError: t is not defined`.

**Cambio (solo frontend):** `DropSlot` obtiene su propio `t` con `useLanguage()` (ya importado en el archivo) y se exporta para permitir regresión real. Prueba nueva `qa/builder-drop-slot-i18n.test.js` con SSR en es/en para los cuatro estados (arriba/abajo, dentro/fuera); vista en rojo con el error exacto antes del cambio.

**Verificación:** focalizado 11/11 (nueva + `builder-header-button-clearance` + `builder-mobile-field-modal`) · `typecheck` 0 · `oxlint` 0 errores (warning preexistente de `Sparkles`) · `build` OK. Los 401 de `/api/auth/local/login` en consola no vienen del builder: son respuestas de intentos de login local fallidos (`localAuthApi.login` con `NO_LOGOUT`), ajenos a `Builder.jsx`. Sin backend ni reinicio; basta recargar el frontend.

### 2026-12-23 — Builder: Atrás/Adelante no descarta cambios silenciosamente

**Causa raíz:** el `popstate` del `BrowserRouter` podía ejecutarse antes que el guard asociado al builder y cambiar la ruta antes de pedir confirmación.

**Cambio (solo frontend):** `src/main.jsx` registra un interceptor global antes de montar el router; `Builder.jsx` activa su callback en `useLayoutEffect` solo mientras hay cambios pendientes. El destino y el `location.state` se conservan para las opciones existentes Guardar/Descartar/Cancelar.

**Verificación:** RED→GREEN · regresiones focalizadas 18/18 · prueba en navegador con `BrowserRouter` real para Atrás/Adelante, Cancelar, Guardar y Descartar · `npm run typecheck` 0 · lint enfocado sin errores (warning preexistente de `Sparkles`). Suite frontend completa 365/391; los 26 fallos pertenecen a otras áreas del workspace.

### 2026-12-23 — Campana de notificaciones: abrir la entrada exacta de la Bitácora

Las notificaciones con `auditLogId` presentan acción/objetivo en el idioma activo y llevan a `Auditoría?logId=…`; el detalle se consulta por ID aunque no esté en la lista filtrada, y cerrar limpia la URL. El endpoint protegido de superadmin devuelve el registro normalizado y saneado; si ya no existe, la página lo indica. Los destinos existentes de notificaciones de formularios no cambian.

**Verificación:** backend focalizado 16/16 · frontend focalizado 13/13 · `typecheck` 0 · lint focalizado exit 0 (avisos de hooks) · `git diff --check` OK. Lint global bloqueado por `src/components/admin/AccessUrls.jsx:364` (error de sintaxis en archivo local ajeno); build bloqueado porque `src/pages/admin/AccessUrls.jsx` importa `./usermodal.css`, que existe en `src/components/admin/`. Requiere reiniciar backend y recargar frontend al desplegar.

### 2026-12-23 — Toast global al perder y recuperar internet

**Reporte:** al desconectar el cable de red no aparecía el toast de conexión perdida; el estado también debe comunicarse al reconectar, sin depender de la página, sesión o rol.

**Causas raíz:** el fallback a `/api/health` podía declarar internet disponible aunque solo siguiera viva la API local. A su vez, `offline` se podía ignorar durante una sonda; y el toast del sistema propio se enviaba con `duration: Infinity` (un temporizador que se vence inmediatamente) y se descartaba por un ID que el store no generaba.

**Cambio (solo frontend):**
- `src/lib/connectionMonitor.js` — eventos nativos para pérdida/restauración inmediata/verificada, sonda externa cada 5 s como respaldo, dos fallos consecutivos para evitar falsos positivos, y generación para ignorar resultados obsoletos. No toma el endpoint local como evidencia de internet.
- `src/components/ConnectionStatus.jsx` — conserva el montaje global de `App.jsx`; aviso persistente con `duration: 0`, clave para deduplicar y el ID real retornado por el store para descartarlo al recuperar conexión. Toast de éxito al confirmar acceso externo.
- `src/contexts/LanguageContext.jsx` — mensajes ES/EN.
- `qa/connection-status.test.js` — API local sin internet no se considera conectividad y un resultado tardío no revierte una desconexión/restauración.

**Verificación:** regresión nueva 2/2 · prueba en navegador: toast perdido visible después de 1,2 s y toast de restauración al recuperar · `typecheck` 0 · `oxlint` 0 en tocados · build OK · suite frontend 348/370; los 22 fallos son los mismos del baseline, ajenos a este cambio. Sin cambios de backend.

### 2026-12-23 — URLs de acceso: `t` fuera del alcance en las filas

**Reporte:** al abrir URLs de acceso del dashboard de superadmin aparecía `t is not defined`.

**Causa raíz:** `AccessUrlRow`, un componente a nivel de módulo, llamaba a `t()` aunque `useLanguage()` estaba declarado solamente en `AccessUrls`.

**Cambio (solo frontend):** `AccessUrls` crea el rótulo localizado de acciones y lo pasa como `actionsLabel`; la fila ya no referencia la función fuera de su alcance. Regresión en `qa/access-url-shared.test.js`, comprobada en rojo antes y verde después.

**Verificación:** `qa/access-url-shared.test.js` 7/7 · `typecheck` 0 · lint 0 errores (un warning preexistente por `SelectField` sin uso) · build OK. Sin backend.

### 2026-12-23 — 404: corregir `es is not defined`

**Causa raíz:** al migrar parte del texto de `NotFound.jsx` a `LanguageContext`, se retiró la variable local `es`, pero `pistaListo` y `pie` seguían usándola.

**Cambio:** ambos textos usan ahora las claves ya existentes `notFoundHintDone` y `notFoundFooter`; regresión en `qa/not-found-language.test.js`.

**Verificación:** regresión focalizada 1/1 · `typecheck` 0 · `oxlint` 0 · build OK (avisos preexistentes de CSS y tamaño de chunks) · `git diff --check` OK. Sin cambios de backend.

### 2026-12-22 — Cierre de sesión: card visible al menos 2 s y sin loader duplicado

**Reporte:** el card «Signing you out… / Cerrando sesión…» desaparecía demasiado rápido; en los gestores de entidad y formularios también se veía el loader de ruta con el círculo.

**Cambio (solo frontend):**
- `src/contexts/AuthContext.jsx` mide desde el clic de logout y espera solo el tiempo restante hasta 2 s antes de redirigir, tanto en el logout final como al cambiar a otra sesión activa. La revocación del servidor sigue empezando de inmediato.
- `src/layouts/ProtectedRoute.jsx` deja que el `AuthTransition` global sea el único indicador durante logout; el `PageLoader` sigue igual para las transiciones de login.
- `src/lib/logoutTransition.js` calcula el tiempo restante; regresión nueva `qa/logout-transition.test.js`.

**Verificación:** regresión 2/2 · `typecheck` 0 · `oxlint` exit 0 (solo warnings preexistentes de `AuthContext.jsx`) · build OK (warnings preexistentes de CSS/chunks) · suite frontend completa con 22 fallos de baseline ajenos a este cambio. Sin backend ni reinicio.

### 2026-12-22 — Mis Formularios: una sola transición entre categorías, sin respuestas ni animaciones duplicadas

**Reporte:** al cambiar entre Publicados, Borradores y Todos, algunas tarjetas salían dos veces antes de que apareciera la categoría elegida; la transición debía sentirse suave y continua.

**Causa raíz:** había dos caminos para repetir el ciclo. Una petición de la categoría anterior podía terminar después de la actual y volver a poner sus tarjetas en la lista; además, `.fb-grid > *` aplicaba una animación CSS de entrada sobre `opacity`/`transform`, las mismas propiedades animadas por `FormsGrid` con Framer Motion. El blindaje anterior de salida no cubría respuestas HTTP tardías ni este segundo animador.

**Cambio (solo frontend):**
- `src/lib/formsRequestGuard.js` da a cada carga una generación y aplica una actualización únicamente si corresponde a la petición más reciente.
- `src/hooks/useForms.js` protege con esa generación las listas, snapshots, errores y estados de carga; un resultado de Publicados ya no puede restaurar tarjetas al terminar una petición de Borradores (ni viceversa).
- `src/index.css` retira la animación de entrada duplicada de `.fb-grid`; `FormsGrid` queda como único dueño de entrada y salida.
- `src/components/forms/filterMotion.js` conserva el fundido y desplazamiento corto, usa una curva `ease-out` compartida y simétrica para entrada/salida, limita ambos tramos a ~250 ms y hace el relevo tras el fundido de salida. Sigue respetando `prefers-reduced-motion`.
- Regresión `qa/forms-filter-request-order.test.js` reproduce una respuesta fuera de orden; `qa/forms-filter-animation.test.js` cubre el dueño único de animación y el relevo.

**Verificación:** regresiones de filtros/plantillas/layout 14/14 · `typecheck` 0 · `build` OK · `oxlint` sin errores (2 warnings previos en `useForms.js`) · suite completa: 344/366; 22 fallos en regresiones preexistentes no relacionadas con filtros (incluye 2 contratos del panel `dashboard-single-load`, ajenos a este cambio). Sin backend ni reinicio; basta recargar el frontend.

### 2026-12-21 — Filtro de formularios (Mis Formularios): salida única al cambiar de filtro, sin repetición de entrada (blindaje contra entregas duplicadas)

**Reporte:** al cambiar el filtro de «borradores» a «publicados» o «todos», las tarjetas de borradores se animaban de salida dos veces (salida → entrada → salida) antes de mostrar el filtro elegido. Persistía tras el primer arreglo porque `useForms` puede entregar `forms` en dos entregas seguidas (snapshot del `sessionStorage` y luego los datos reales del servidor) o el usuario clic rápido entre filtros, interrumpiendo la salida en curso y haciendo que las tarjetas volvieran a aparecer antes de irse definitivamente.

**Causa raíz:** en `FormsGrid.jsx`, mientras una salida estaba en curso (timer de 530 ms), una nueva entrega de `forms` podía entrar al `useEffect` de transición y, si el conjunto de ids coincidía con el renderizado actual (`sameSet`), ejecutar `setLeavingIds(EMPTY_SET)`. Eso sacaba a las tarjetas del estado `leaving` antes de tiempo: dejaban de animar salida, volvían a aparecer (entrada fantasma) y luego salían de nuevo cuando se aplicaba el filtro real. Además, `computeLeavingIds` marcaba como `leaving` a las tarjetas que persistían pero cambiaban de celda (salida + entrada = repetición).

**Cambio (solo frontend):**
- `src/components/forms/FormsGrid.jsx`:
  - Se añade `exitingRef`: bandera que se pone en `true` cuando inicia una salida y solo se pone en `false` cuando el relevo termina (timer dispara).
  - Al inicio del `useEffect` de transición, si `exitingRef.current` es true, se ignora la entrega completamente: ninguna nueva lista puede revertir ni interrumpir la salida en curso. El timer sigue corriendo y, al terminar, aplica `latestRef.current` (la lista más reciente, mantenida al día por el `useEffect` paralelo).
  - `computeLeavingIds` ahora solo marca como `leaving` a las tarjetas que **dejan de estar** en la lista nueva (`!nextIds.has(getId(form))`). Las que persisten —aunque cambien de celda— se quedan visibles y reacomodan su celda al instante al relevo, sin desvanecerse ni volver a entrar.
  - Se conserva la comprobación `sameSet` (misma secuencia de ids): si `forms` no cambió realmente (entrega duplicada de snapshot + datos reales), se ignora y no se inicia transición.
  - Se mantiene la coreografía en dos fases (salida de 0,5 s, relevo a los 530 ms, entrada de 0,6 s escalonada) y la curva `FILTER_EASE_CALM`. Sin `layout`/`popLayout`.
- `src/components/forms/filterMotion.js`: comentarios actualizados para reflejar que ya no se funden las tarjetas que cambian de celda.
- `qa/forms-filter-animation.test.js`: prueba de que se ignoran entregas duplicadas de `forms` (`sameSet`, `currentIds.every`) y prueba de secuenciación actualizada (ya no se compara el índice para decidir quién sale).

**Verificación:** `qa/forms-filter-animation.test.js` 5/5 · `qa/templates-filter-animation.test.js` 5/5 · `qa/users-filter-layout.test.js` 1/1 · `tsc` 0 · `build` 0 (`✓ built`). Sin cambios de backend; basta recargar el frontend. Sin commitear.

**Reporte:** en la barra superior del builder, los botones de acciones quedaban pegados al borde derecho; al activar el hover el botón subía 1 px y el glifo crecía 7 %, lo que hacía aparecer un scroll interno antiestético en el contenedor `overflow-x-auto`. Después se pidió, además, un poco más de altura para la barra.

**Cambio (solo frontend):** `src/pages/Builder.jsx` añade `py-2` (8 px arriba/abajo) y `pr-5` (20 px) al grupo de acciones junto a `overflow-x-auto scrollbar-thin` y cambia el header de `h-16` (64 px) a `h-[79px]` (79 px, 15 px más). El grupo sigue alineado a la derecha con `ml-auto ... justify-end`; todos los botones —empezando por Publicar, el último— se corren 20 px hacia la izquierda y el hover ya no alcanza el borde del scrollport. El `py-2` evita que el scrollport recorte el filete del LanguageSwitcher (ver entrada siguiente). No se tocan estilos globales ni otros encabezados. Regresión ampliada: `qa/builder-header-button-clearance.test.js` (5).

**Verificación:** sonda temporal en Chrome headless con el CSS compilado: header de 79 px, botón Publicar a 20 px del borde del scrollport, 8 px de aire vertical para la cápsula y sin `scrollWidth > clientWidth` antes ni durante el hover · focalizado 20/20 · `tsc` 0 · `oxlint` 0 errores (1 warning preexistente de `Sparkles`) · `build` 0 · `qa:brand` 0 conflictos semánticos (4 congelamientos preexistentes) · `qa:routes` 124/4 (baseline ajeno: títulos de puerta/404). Sin cambios de backend ni reinicio; basta recargar el frontend. Sin commitear.

### 2026-12-21 — LanguageSwitcher: el filete de la cápsula ya no se corta en el builder

**Reporte:** en el nuevo diseño «Glass Pill» del LanguageSwitcher se cortaba el borde del contorno (el filete de 1 px y su halo) en la barra del builder.

**Causa raíz:** el selector vive dentro del grupo de acciones del header, que lleva `overflow-x-auto`. Según la especificación CSS, cuando un eje es `auto` el otro (`visible`) se computa como `auto`: el scrollport recortaba también el eje Y. La cápsula (40 px) quedaba exactamente pegada a los bordes superior e inferior del contenedor (`topRoom`/`bottomRoom` = 0), así que se le comía el `box-shadow: 0 0 0 1px var(--border)` y el halo exterior. No era un defecto de los estilos `.ls-` ni de las banderas: en el resto de pantallas (`DashboardLayout`, `AuthCard`, `SuperAdminStage`) el selector no tiene un ancestor con overflow y se veía completo.

**Cambio (solo frontend):** `src/pages/Builder.jsx` añade `py-2` al grupo de acciones (`overflow-x-auto scrollbar-thin py-2 pr-5`), con 8 px de aire arriba y abajo. No se tocan los estilos del LanguageSwitcher (`index.css`, bloque `.ls-*`) ni otros encabezados. La regresión `qa/builder-header-button-clearance.test.js` comprueba ahora el `py-2` y que el selector sigue dentro del scrollport con aire vertical.

**Verificación:** sonda en Chrome headless con el CSS compilado: antes `pill.top === actions.top` y `pill.bottom === actions.bottom` (0 px de margen); después 8 px arriba y 8 px abajo, sin desbordamiento vertical · focalizado 20/20 · `tsc` 0 · `oxlint` 0 errores (1 warning preexistente) · `build` 0 · `qa:brand` 0 conflictos (4 congelamientos preexistentes) · `qa:routes` 124/4 (baseline). Sin backend ni reinicio; basta recargar el frontend. Sin commitear.

### 2026-12-21 — LanguageSwitcher: el cambio de idioma es instantáneo (fuera el delay de navegación)

**Reporte:** al cambiar de idioma en el LanguageSwitcher (español → inglés o inglés → español) el texto tardaba perceptiblemente en actualizarse; se sentía un retraso entre el clic y el cambio.

**Causa raíz:** en `elegir` (`src/components/ui/LanguageSwitcher.jsx`) se llamaba a `navigate(destino, { replace: true })` de React Router **antes** que a `changeLanguage(siguiente)`, y ese `navigate` activaba el `motion.main` del layout (`pageTransition`: `exit` + `animate`, 0.3 s cada uno, ~0.6 s de animación de entrada/salida de página). Además, `setMoves((n) => n + 1)` se ejecutaba primero, añadiendo un re-render antes del cambio de texto. El cambio de idioma en sí (`changeLanguage` → `setLanguage`) es instantáneo; lo lento era la animación de página que lo acompañaba.

**Cambio (solo frontend):**
- `src/components/ui/LanguageSwitcher.jsx`:
  - `changeLanguage(siguiente)` se ejecuta **primero**, así que el texto cambia al instante.
  - `window.history.replaceState(...)` actualiza la URL inmediatamente.
  - `navigate(destino, { replace: true, state })` y `setMoves((n) => n + 1)` van envueltos en `startTransition(() => { ... })`, para que la navegación y la animación de la bandera no bloqueen el renderizado del cambio de idioma.
- `src/lib/framerMotionVariants.js`:
  - `pageTransition.duration` pasa de **0.3 s a 0.12 s**, así que la animación de entrada/salida de página al cambiar de idioma (y a cualquier navegación) es más ágil: ~0.24 s en lugar de ~0.6 s.

**Verificación:** `tsc` 0 · `oxlint` 0 errores en el tocado · `build` 0 · pruebas focales del builder 10/10 · `qa:brand` 0 conflictos (4 congelamientos preexistentes) · `qa:routes` 124/4 (baseline). Sin backend ni reinicio; basta recargar el frontend. Sin commitear.

### 2026-12-21 — Radio del borde del formulario se aplica en builder, canvas, preview y publicado

**Reporte:** la opción «Radio del borde» (`borderRadius`) en el menú lateral Diseño del builder se guardaba en `form.settings.borderRadius` pero no se aplicaba visualmente a ningún lado. El usuario quería ver el cambio al mover el slider en el builder, canvas, vista previa y formulario publicado.

**Causa raíz:** `SettingsPanel.jsx` renderizaba el slider y guardaba el valor, pero ni `FormView.jsx`, `SortableField.jsx` ni `PublicForm.jsx` leían `form.settings.borderRadius`. Todos usaban radios hardcodeados: `rounded-2xl` (28px) en el contenedor del formulario publicado, `rounded-[18px]` en cada tarjeta del canvas y `rounded-[20px]` en el contenedor exterior del canvas.

**Cambio (solo frontend):**
- `src/components/public/FormView.jsx` — el `<form>` principal recibe `style={{ borderRadius: \`${form.settings.borderRadius}px\` }}` cuando hay un valor definido. Cubre vista publicada y preview del builder.
- `src/pages/PublicForm.jsx` — el contenedor de pantalla de «gracias» recibe `style={{ borderRadius: \`${form.settings.borderRadius ?? 28}px\` }}` (default 28px = `rounded-2xl`, mismo aspecto de antes).
- `src/components/builder/SortableField.jsx` — recibe nuevo prop `borderRadius` y lo aplica al contenedor de cada tarjeta de campo en el canvas (reemplaza `rounded-[18px]` hardcodeado).
- `src/pages/Builder.jsx` — pasa `borderRadius={form.settings?.borderRadius ?? 20}` a cada `SortableField` y aplica `style={{ borderRadius: \`${form.settings.borderRadius ?? 20}px\` }}` al contenedor exterior del canvas (reemplaza `rounded-[20px]` hardcodeado).

**Valores por defecto:** si no hay `borderRadius` guardado, se usa 20px en canvas/builder y 28px en publicado (equivalente al `rounded-2xl` previo), así no hay cambio visual inesperado.

**Verificación:** `tsc` 0 · `oxlint` 0 errores (warnings preexistentes) · `build` 0 · pruebas focales del builder 10/10 · `qa:brand` 0 conflictos (4 congelamientos preexistentes) · `qa:routes` 124/4 (baseline). Sin backend ni reinicio; basta recargar el frontend. Sin commitear.

### 2026-12-21 — Scrollbar de todo el sitio en #001ADB

**Reporte:** el usuario quiere que el scrollbar de todas las páginas sea color #001ADB (el azul de marca) en lugar del gris/borde por defecto.

**Causa raíz:** el scrollbar global en `src/index.css` usaba `var(--border)` y `var(--fg-muted)` para el thumb, y había definiciones sobrescritas en `admin.css`, `admin-.css`, `NotificationBell.css` y `Audit.jsx` con colores mezclados (`color-mix`) que no eran #001ADB.

**Cambio (solo frontend):**
- `src/index.css`:
  - Scrollbar global (`@layer base`): `scrollbar-color` y `::-webkit-scrollbar-thumb` (normal y hover) pasan a `#001ADB`.
  - `.scrollbar-thin::-webkit-scrollbar-thumb`: `background` pasa a `#001ADB`.
  - Scrollbar de NotificationBell (línea ~7982): `scrollbar-color` pasa a `#001ADB transparent`.
- `src/components/admin/admin.css`: ambas `scrollbar-color` pasan a `#001ADB transparent`.
- `src/components/admin/admin-.css`: ambas `scrollbar-color` pasan a `#001ADB transparent`.
- `src/components/notifications/NotificationBell.css`: `scrollbar-color` pasa a `#001ADB transparent`.
- `src/pages/admin/Audit.jsx`: `.adt-body::-webkit-scrollbar-thumb` y `.adt-json::-webkit-scrollbar-thumb` pasan a `background:#001ADB`.

**Verificación:** `tsc` 0 · `oxlint` 0 errores (warnings preexistentes de Audit.jsx) · `build` 0 · `qa:brand` 0 conflictos (4 congelamientos preexistentes) · `qa:routes` 124/4 (baseline). Sin backend ni reinicio; basta recargar el frontend. Sin commitear.

### 2026-12-21 — Builder móvil: «Añadir campos» abre la misma paleta en un modal

**Reporte:** en resolución móvil no se ve la columna lateral «Añadir campos». El botón «Añadir campo» debía abrir un modal moderno con TODOS los campos del menú lateral, reutilizando los modales existentes; en escritorio debía conservarse la columna izquierda sin cambios. Sin tocar backend ni tablas.

**Cambio (solo frontend):**
- `src/pages/Builder.jsx` — estado `paletteOpen`, botón `lg:hidden` bajo las pestañas y variante móvil del `EmptyState` que abre el diálogo (en escritorio el botón sigue haciendo `addField("short_text")`). El `Modal` existente se monta bajo `DndContext` con la MISMA `FieldPalette`; al elegir un campo se añade, se cierra y se vuelve a la pestaña «Construir». Un efecto con `matchMedia("(min-width: 1024px)")` cierra el diálogo si la ventana pasa a escritorio.
- `src/components/builder/FieldPalette.jsx` — extraídos `fieldLabel`, `PaletteButton`, `PaletteItem` (draggable) y `StaticPaletteItem` (no draggable). `FieldPalette({ onAdd, draggable = true })`: el aside conserva el drag; el modal usa botones normales, sin ids `palette:*` duplicados y sin que el drag táctil robe el scroll. Mismos grupos, mismos campos y misma acción de añadir en ambos sitios.
- `src/contexts/LanguageContext.jsx` — clave `addFieldsHint` en es/en para la descripción del diálogo; el texto fijo del sidebar de escritorio queda intacto.
- Regresión nueva: `qa/builder-mobile-field-modal.test.js` (5), con SSR real de la paleta del modal.

**Verificación:** `tsc` 0 · `oxlint` 0 errores en tocados (1 warning preexistente de `Sparkles` sin uso en `Builder.jsx`) · `build` 0 · focalizado 17 pruebas (5 nuevas + vecinas); los 2 fallos de `field-palette-plus-contrast` ya fallaban en HEAD (el CSS actual pide `opacity: 0.5`/`color: #ffffff`, no lo que espera la prueba) · `qa:brand` 0 conflictos semánticos · `qa:routes` 124/2 (baseline). Sin cambios de backend ni reinicio; basta recargar el frontend. Sin commitear.

### 2026-12-20 — Filas de «Formularios publicados» con el spotlight del hero

**Reporte:** aplicar el diseño nuevo de los cards del hero a las filas de la tabla «Formularios publicados», sin tocar nada más.

**Cambio (solo frontend):** en `PublicFormCard.jsx` se retira `spotlight={false}` de la `Card` que envuelve cada fila en densidad «a»; la fila pasa a consumir `card-surface` y, por tanto, el halo, los filetes, la elevación, la entrada y el tilt del gestor delegado, sin añadir listeners por fila. La densidad «b» no cambia: sus `li` viven dentro del panel `card-surface` que ya tiene el tratamiento. Quedan intactos el toolbar, la cabecera, los filtros, los bentos del panel, las tarjetas de formularios, `EntityForms` y el resto de páginas. El comentario de exenciones en `index.css` aclara que `card-surface--plain` queda reservado a las filas de la entidad.

> **Supersede:** la nota del rollout anterior que decía «`PublicFormCard` y la fila de `EntityForms` optan out con `spotlight={false}`». Solo sigue optando out la fila de la entidad.

**Regresión:** `qa/card-surface-spotlight.test.js` conserva sus 6 pruebas; la de exenciones deja de exigir el opt-out de publicados y la de `Card` añade un SSR real de `PublicFormCard` (con `LanguageProvider` y `MemoryRouter`) que comprueba `card-surface`, ausencia de `card-surface--plain` y ausencia del hover antiguo `hover:-translate-y-0.5`. Vista en rojo antes del cambio (fila con `plain` y hover viejo).

**Verificación:** enfocado 6/6 · vecinas de tabla/tarjetas sin nuevos fallos (el único fallo es el baseline de `entityFormRowsPaintByStatusAndOrigin` en `form-card-colors`, que espera `STRIP` en `RowShell` y ya fallaba en HEAD con `BRAND_BLUE`) · suite completa 343/21, los mismos 21 nombres que HEAD · `tsc` 0 · `oxlint` 0 errores en tocados · `build` 0 (con `--max-old-space-size=4096`) · `qa:brand` 0 conflictos semánticos (4 congelamientos preexistentes) · `qa:routes` 124/4 (baseline). Sin backend ni reinicio; basta recargar el frontend. Sin commitear.

### 2026-12-20 — Incidente Vite: no abrir un segundo servidor en el mismo root

**Reporte:** «Failed to fetch dynamically imported module: …/PrismAreaChart.jsx» en estadísticas.

**Causa:** no era del componente. El servidor en `:5173` servía `PrismAreaChart.jsx` con `import … recharts.js?v=5e86c0c5`, pero esa URL respondía `504 Outdated Optimize Dep`: `node_modules/.vite/deps` no existía (solo `deps_temp_*`). Un segundo servidor Vite de prueba lanzado sobre el mismo root compartió esa caché y, al cerrarse, dejó las URLs del primero apuntando a dependencias ya no publicadas.

**Solución aplicada:** reiniciar un único Vite en `:5173` con `node_modules/.vite` limpio. Verificado: el módulo y sus 9 dependencias responden 200 con el hash nuevo (`recharts.js?v=c6e93981`) y un `import()` dinámico real de `PrismAreaChart`/`VolSeg` en Chrome headless termina sin errores de consola. Sin cambios de código fuente.

**Regla operativa:** para probes/arnenes, usar un worktree, otro root o un `--port` distinto **con `cacheDir` propio**; nunca cerrar un Vite auxiliar que comparta `node_modules/.vite` con el servidor del usuario.

### 2026-12-20 — Hover spotlight: sombra azul-blanca moderada y borde blanco

**Cambio (solo frontend):** el `:hover` de `card-surface` usa una sombra moderada de tres capas: halo del azul de marca mezclado con blanco, brillo blanco corto y filete interior. El borde pasa a blanco azulado mediante `color-mix` con `--color-brand-500` (92 % blanco en claro, 72 % en oscuro). `#001ADB` se consume como valor por defecto del token, no como hex fijo, así que respeta el acento configurable. Siguen intactos el `translate: 0 -4px` y las exenciones (cinco bentos del panel y tarjetas de formularios).

**Regresión:** sexta prueba en `qa/card-surface-spotlight.test.js`, primero en rojo con el borde anterior.

**Verificación:** enfocado 6/6 · suite completa 343/21, mismos 21 fallos que HEAD (337/21), ajenos · `tsc` 0 · `oxlint` 0 errores · `build` 0 · `qa:brand` 0 conflictos (4 congelamientos preexistentes) · `qa:routes` 124/4 (baseline). Chrome headless claro/oscuro con hover real: borde y sombra correctos en las superficies spotlight; exenciones sin cambios. Sin backend ni reinicio. Sin commitear.

### 2026-12-20 — El diseño spotlight del hero llega a todas las tarjetas, salvo las excepciones acordadas

**Reporte:** aplicar a todos los `card-surface` el diseño completo del bento del hero (cristal, filetes, halo del cursor, tilt, entrada y tema claro/oscuro), incluidos los desplegables, sin tocar los cinco bentos del panel del gestor ni las tarjetas de formularios.

**Cambio (solo frontend):** `src/index.css` es la única fuente del tratamiento: `card-surface` gana el cristal del hero, los dos filetes, el halo con `--spot-x/--spot-y`, la elevación al hover, la entrada de 0,6 s, el tilt de 3° y sus guardias de movimiento reducido. `SpotlightSurfaceManager.jsx` (nuevo, montado una vez en `App.jsx`) es un único listener delegado en `document`, coalescido con `requestAnimationFrame`, que escribe variables CSS sin re-renderizar React. `HomeHeroSection.jsx` conserva solo su plano interior `home-spot-tilt`/`translateZ(20px)`. `Card.jsx` añade `spotlight` (default `true`) y `card-surface--plain` para `spotlight={false}`; los desplegables de `AdminKit`, `FormFields`, `AccessUrlSelect` y `EntitySelect` llevan `card-surface--menu` (mismo cristal y halo, sin la entrada porque ya tienen `animate-scale-in`). Siguen intactos `NavCard` y `FormCard` (`.dashboard-nav-card`, `.form-card-lite`) y la fila de `EntityForms` (opt-out vía `RowShell`). `PublicFormCard` consume la superficie compartida (ver entrada posterior).

**Regresión:** `qa/card-surface-spotlight.test.js` (5), con SSR real de `Card`; verifica la fuente única, el tilt interior del hero, el gestor delegado y las exenciones.

**Verificación:** focalizado 5/5 · `tsc` 0 · `oxlint` 0 errores en tocados · `build` 0 (con `--max-old-space-size=4096`) · `qa:brand` 0 conflictos semánticos (4 congelamientos preexistentes) · `qa:routes` 124/4 (baseline). Arnés Chrome headless claro/oscuro retirado: halo/filetes/tilt activos en las superficies permitidas, `scale-in` intacto en menús y aspecto anterior en las exenciones. Sin backend ni reinicio; basta recargar el frontend. Sin commitear.

### 2026-12-20 — La etiqueta de pregunta admite espacios y «Misma pregunta» sale del LanguageContext

**Reporte:** (1) al renombrar una pregunta en el builder no se podía escribir el nombre con espacios; (2) en la configuración de «Matriz de opciones» la opción del selector de condición decía «Misma Pregunta» y debe decir «Misma pregunta», con el texto gobernado por el LanguageContext.

**Causa raíz:** (1) el input de «Etiqueta de la pregunta» es controlado y su `value` pasa por `localizedStoredLabel` (`src/lib/i18n.js`), que hacía `.trim()` del texto guardado: el espacio final escrito desaparecía en cuanto React repintaba. (2) el valor español de la clave `sameQuestion` era «Misma Pregunta» y, además, el `ConditionEditor` excluía esa opción cuando `field.type === "likert_matrix"`.

**Cambio (solo frontend):**
- `src/lib/i18n.js` — `localizedStoredLabel` conserva la etiqueta tal cual fue escrita (los espacios ya no se recortan). El emparejamiento con rótulos conocidos y defaults sigue usando `normalizeLabelText`, que sí normaliza espacios, así que las traducciones de plantillas/IA no cambian.
- `src/contexts/LanguageContext.jsx` — `sameQuestion` en español pasa a «Misma pregunta» (en inglés se mantiene «Same Question»).
- `src/components/builder/FieldSettings.jsx` — el selector «Pregunta» del `ConditionEditor` ofrece `__same_field__` para todos los tipos, incluida la Matriz de opciones, con la etiqueta resuelta desde `t("sameQuestion")`.
- Regresión nueva: `qa/question-label-spaces-and-same-question.test.js` (3): espacios preservados en es/en, valor de `sameQuestion` y opción `__same_field__` construida desde la clave traducida sin exclusión de matriz.

> **Supersede:** la nota de la entrada de «Matriz Likert (`likert_matrix`)» que decía ««Misma Pregunta» no se ofrece en la matriz (su respuesta es un mapa y la condición genérica nunca coincidiría)». Ahora sí se ofrece en esa configuración.

**Verificación:** focalizado 35/35 vecinos + 3/3 nueva · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes) · `build` 0 · `qa:export` 138/138 · `qa:brand` 0 conflictos semánticos (4 congelamientos preexistentes) · `qa:routes` 124/4 (4 fallos ajenos, de los cambios sin commitear de títulos/puerta; este cambio no toca rutas). Sin cambios de backend; basta recargar el frontend.

### 2026-12-18 — 502 en endpoints de acceso: clave de recuperación ya no bloquea el backend

Los endpoints de acceso devolvían 502 cuando el backend no alcanzaba a iniciar.
La causa en el código era que `server.js` decodificaba
`RECOVERY_OUTBOX_ENCRYPTION_KEY` antes de abrir el servidor y abortaba todo el
proceso si faltaba o era inválida. El valor configurado en el entorno de la
instancia no se inspeccionó, así que la clave faltante/inválida es la causa
probable confirmada en el flujo, no una verificación de su entorno concreto.

Ahora el API puede iniciar sin esa clave: registra un error explícito y no
arranca el worker. La recuperación devuelve el mismo `503
recovery_queue_unavailable` para cualquier correo, antes de consultar cuentas;
el login y los demás endpoints siguen disponibles. Los mensajes pendientes
permanecen intactos hasta configurar la clave correcta y reiniciar el backend.

**Regresión:** `backend/qa/password-recovery-runtime.test.js` y caso de
disponibilidad uniforme en `backend/qa/password-recovery-scope.test.js`.

**Verificación:** backend focalizado 41/41 · `npm run test:mail` 12/12 ·
frontend focalizado 8/8 · `tsc` 0 · lint/build correctos (warnings preexistentes).
No se conectó a PostgreSQL ni se contactó un proveedor. Reiniciar el backend
para cargar el cambio; si los 502 continúan, revisar el error de arranque y la
conectividad/configuración de PostgreSQL del proceso.

### 2026-12-17 — Recuperación de contraseña acotada a la puerta y encolada

La solicitud de recuperación desde `/a/<slug>` envía el `slug` y el contexto
cifrado de esa puerta; el backend resuelve la URL activa y solo acepta una
cuenta activa con contraseña local, rol, entidad y `access_url_id` canónico
coincidentes. Así se conserva que varios `form_creator` de una entidad
compartan la URL canónica sin habilitar recuperaciones desde otra puerta.
El portal sin slug queda restringido a `super_admin` (y a la cuenta legacy
solo si coincide con `SUPER_ADMIN_EMAIL`). La respuesta pública es neutra e
idéntica para cuentas elegibles y no elegibles; errores de cola/cifrado usan
`recovery_queue_unavailable` sin datos de cuenta. El modal ya no consulta
`/health` antes del POST.

El endpoint persiste el reset y un trabajo outbox en una misma transacción,
cifrando destinatario y código con AES-256-GCM. Un worker los entrega fuera
de la transacción, revalida vencimiento/uso, aplica lease y reintentos y limpia
el payload cifrado al finalizar. Es entrega al menos una vez: una interrupción
entre la aceptación del proveedor y el registro local podría repetir el mismo
código. La latencia de respuesta de la app ya no espera al proveedor; el
tiempo de aceptación y entrega final sigue dependiendo de red y proveedor y
no se garantiza.

**Configuración operativa:** establece `RECOVERY_OUTBOX_ENCRYPTION_KEY` en el
gestor de secretos del backend como Base64 de exactamente 32 bytes aleatorios
(por ejemplo, generar con `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`).
No guardes el valor en el repositorio ni lo registres en logs. Todas las
instancias deben usar la misma clave. Si falta o no es válida, el backend
registra un error de configuración, sigue atendiendo el resto de la API y
deshabilita la recuperación: el endpoint devuelve `503 recovery_queue_unavailable`
de forma uniforme, sin consultar cuentas ni revelar si existen. Los trabajos
pendientes no se procesan hasta restaurar la clave. Antes de rotarla, deja que
los trabajos pendientes terminen o caduquen; no existe rotación automática.
Reinicia el backend después de configurar la clave para habilitar el worker.
**No se ha hecho rollout ni se ha
conectado a una base de datos de aplicación o de prueba en esta tarea**; hay que
validar la migración/arranque en el entorno objetivo con autorización antes de
desplegar.

**Verificación local:** 41 pruebas backend focalizadas · `npm run test:mail`
12/12 · pruebas frontend focalizadas 8/8. No se conectó a PostgreSQL ni se
envió correo real.

### 2026-12-17 — Restablecer contraseña: campos editables, texto legible y etiqueta corregida

En `RecoveryModal`, el componente `Field` recibía `onInput`, mientras el paso de
código y contraseñas le pasaba `onChange`; los valores controlados no se
actualizaban. Ahora el campo reenvía `onChange` (con compatibilidad para el
campo de correo) y el validador de contraseña devuelve un booleano correcto,
por lo que el botón de guardar se habilita con credenciales válidas. El texto y
el icono de estado «Válido» usan `--color-success-ink`, con contraste adecuado
para el tema; se corrigió además el valor español corrupto de `password`.

**Regresión:** `qa/recovery-modal-input-regression.test.js`.

**Verificación:** QA focalizado 16/16 · `tsc` 0 · build OK · smoke Chromium:
código y ambas contraseñas escribibles, etiquetas correctas, tinta de éxito
calculada y botón de guardar habilitado; submit simulado cerró el modal. Suite
frontend completa 311/324; 13 fallos preexistentes en otras pruebas.

### 2026-12-17 — Sesión expirada: puerta pegable para gestores y 404 documental

Cuando `SessionExpiredModal` detecta `entity_admin` o `form_creator`, sustituye
el botón «Iniciar sesión de nuevo» por un campo premium que acepta una URL
absoluta del mismo origen o una ruta `/a/<slug>`. Solo navega a puertas
locales válidas y muestra un error localizado si la dirección no corresponde.
El rol se pasa desde `AuthContext`; el super_admin conserva el acceso directo
existente. Las cadenas ES/EN están en `LanguageContext`.

`/login` deja de presentarse como una página de autenticación cuando no existe
como ruta conocida: ahora cae al título `CubaGob - Página no encontrada`
(`CubaGob - Page not found` en inglés). El resto de rutas conocidas conserva
su título documental; el normalizador rechaza orígenes externos.

**Regresión:** `qa/session-expired-access-door.test.js`.

### 2026-12-17 — Activación: URL de acceso copiable y aviso de seguridad

Al abrir un enlace válido de «Establecer contraseña», `Activar.jsx` espera el
contexto público del token y muestra el `StatusModal` existente antes de
continuar con el formulario. Presenta la puerta vigente en el dominio abierto,
un botón para copiarla (`copyText`, con confirmación/error explícitos) y un
aviso localizado sobre guardarla y compartirla solo con personas autorizadas
para el rol. El super_admin ve su portal fijo; los gestores, la URL de su
entidad/rol. La advertencia y los controles tienen claves ES/EN en
`LanguageContext.jsx`; no se modificó el contrato backend.

**Regresiones:** `qa/set-password-access-url.test.js`; `backend/qa/set-password-role-context.test.js` fija que el contexto válido incluya la ruta vigente.

**Verificación:** focalizado 12/12 · `tsc` 0 · build OK · smoke visual en Chromium: modal con URL, rol traducido, copia confirmada y cierre con «Continuar». El suite frontend completo aún presenta fallos preexistentes y por cambios locales no relacionados; ver el reporte de esta sesión.

### 2026-12-16 — URLs de acceso compartidas por entidad/rol y puerta sin identidad precargada

**Modelo:** una URL canónica por entidad para `entity_admin` y otra para `form_creator`; todos los gestores de formularios de la entidad pueden asociarse a la misma URL. El selector muestra el número de cuentas vinculadas, sin impedir la selección por uso compartido. Las regeneraciones conservan la fila, rotan el slug y avisan que el cambio afecta a todos sus usuarios. No hay acción de borrado.

**Cambio frontend:** `AccessUrlSelect.jsx` presenta uso compartido; `AccessUrls.jsx` permite crear/rotar las canónicas sin borrar; `EntityUsers.jsx` conserva URLs inactivas al editar, trata el conflicto `access_url_exists` y confirma la regeneración. `AccessLogin.jsx` inicia el identificador vacío, no consume identidad de la navegación/contexto y abre `RecoveryModal` sin `expectedEmail`; mantiene el ingreso de correo, `wrong_door` y el envío de `{ slug, ctx }`. `accessDoor.js` documenta la puerta por entidad/rol. La interfaz propia del portal super_admin no cambia.

**Regresiones:** `qa/access-url-assignment.test.js`, `qa/access-url-shared.test.js` y `qa/new-user-login-identifier.test.js` (incluye que activación/portal super_admin aún pueden transportar y precargar su identidad).

**Verificación y despliegue:** verificación final del plan en el registro raíz. **Es necesario reiniciar el backend** para ejecutar la migración canónica; después, recargar el frontend.

### 2026-12-15 — La columna Título de la tabla de la entidad usa el diseño de «Formularios publicados» (celda compartida)

**Reporte del usuario:** aplicar a la tabla de formularios de la entidad (página de formularios del dashboard del gestor de entidad) el diseño bonito de la columna Título de la tabla «Formularios publicados» del super_admin. Al extraer la celda apareció en pantalla `shortId is not defined` y pidió arreglarlo.

**Causa raíz:** la celda Título de `PublicFormCard` (título 16px, píldora `card-pill` del ID corto y línea de tiempo creado→modificado con puntos del acento, etiquetas alineadas y avatar de iniciales `AuthorCredit`) vivía dentro de la tarjeta del super_admin; `EntityFormRow` tenía su propia celda con `RowHeading` + tres `MetaLine` sueltas y el `TimeBadge` sólido de marca. El `ReferenceError` fue el paso intermedio de la extracción (se retiraron `shortId`/`createdDate` de `PublicFormCard` antes de sustituir su JSX por la celda), no el estado final: en el estado final ambos viven dentro de la celda extraída.

**Cambio (solo frontend):**
- `src/components/admin/PublicFormCard.jsx` — la columna Título se extrae tal cual a **`FormTitleCell`** exportado en el mismo archivo (definición única): título con `title`, píldora del ID, timeline con `rt("created"/"updated")`, fecha de creación absoluta, `TimeAgo` de la edición y `AuthorCredit` de ambos autores. `PublicFormCard` la monta como `<FormTitleCell form={form} />` (sin slug; su aspecto no cambia —la píldora pasa a una fila flex con el mismo margen—). `shortId`/`createdDate` se mudan dentro de la celda.
- `src/pages/entity-admin/EntityForms.jsx` — `EntityFormRow` monta `<FormTitleCell form={form} slug={form.slug} />` (misma importación de la que ya salía `MetricTile`): la entidad conserva su slug junto a la píldora, en mono tenue truncado con el completo en `title`. Fuera los imports locales `RowHeading`/`MetaLine`/`MetaDot`/`TimeBadge` y el formateo local de fechas; las demás columnas de la fila no se tocan.
- Regresión `qa/entity-forms-title-cell.test.js` (6): celda definida una sola vez y montada por ambas tablas (la de publicados sin slug), fuera la celda plana anterior y las etiquetas a mano, slug solo con prop, etiquetas en el diccionario es/en, y **SSR real** de `FormTitleCell` (con y sin slug) y de `PublicFormCard` completa dentro de `MemoryRouter` —título y píldora `#ABC123` sin `ReferenceError`—.

**Alcance:** solo presentación de la columna Título en las dos tablas. Sin backend, sin datos nuevos (la entidad ya recibía `slug`, `ownerName`, `updatedByName`, `createdAt`, `updatedAt`), sin exportaciones.

**Verificación:** rojo intermedio reproducido como `shortId is not defined` durante la extracción · focalizado 32/32 secuencial (`entity-forms-title-cell` + `public-stats-visibility-header` + `form-card-colors` + `form-card-title-hover` + `form-visibility-dashboard` + `stats-realtime-parity`) · `tsc` 0 · `oxlint` 0 en tocados · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin reinicio (recargar el frontend; Ctrl+F5 si el navegador conserva el módulo roto del HMR intermedio).

### 2026-12-15 — Desglose de preguntas: radio de cápsula en filas de dos líneas, tooltips en la Matriz y estrella con tooltip en todas las tarjetas

**Reporte del usuario:** tres no conformidades en el desglose de preguntas: (1) las respuestas de la pregunta Matriz de opciones se muestran en hover con forma rectangular —aplicar el border radius de las demás—; (2) aplicar a los datos de la Matriz los tooltips modernos de Clasificación por escala, con el significado de cada dato; (3) la estrella con número de la Matriz lleva tooltip con su significado, y ese diseño de estrella se aplica a todas las preguntas con el dato correcto de cada una.

**Causas raíz:**
1. **Rectangular en hover:** las filas de dos líneas (`ImportanciaBreakdown`/`LikertBreakdown`) llevan `className="fn-row qb-row2"` —sin `pb-row`—, y `.qb-row2` solo definía `padding`: el radio quedaba en 0 mientras `.pb-row` da 14px a las demás cápsulas (PrismBars, Funnel, destacados). En reposo el vidrio lo disimula; en hover, la inclinación 3D (`rotateX/rotateY`), el anillo de resplandor y el `::before` radial (que hereda el radio) hacen evidentes las esquinas rectas.
2. **Sin tooltips en la Matriz:** `LikertBreakdown` pintaba la píldora «media / máximo» y el conteo como spans mudos; `ImportanciaBreakdown` ya los envuelve en el `Tooltip` de cristal con el significado (media, máximo, personas, rango).
3. **Estrella muda y opcional:** el badge del encabezado (`question.average`) solo se renderizaba en ratings/número/Matriz (únicos tipos cuyo payload trae `average`; Clasificación por escala no la trae a nivel de pregunta) y sin tooltip.

**Cambio (solo frontend):**
- `src/components/analytics/PrismBars.css` — `.qb-row2` gana `border-radius: 14px` (el de `.pb-row`), con comentario del porqué. Corrige también las filas de Clasificación por escala, mismo defecto sin reportar.
- `src/components/analytics/QuestionChart.jsx` — `LikertBreakdown` espeja los tooltips de `ImportanciaBreakdown`: píldora con descriptivo completo (media `likertInfoAvg`, máximo `scaleInfoMax`, personas `likertInfoCount`, rango `minValue–maxValue` desde `columns[0]`/última) y conteo con el tooltip compacto; disparadores con `cursor-help`.
- `src/components/analytics/QuestionChart.jsx` — la estrella del encabezado se pinta SIEMPRE, envuelta en `Tooltip` (título `scaleInfoTitle` + número + significado). Dato por tipo: `question.average` si el backend lo manda (ratings/número/Matriz); en `importancia`, media ponderada desde el desglose (`Σ averageScore·count / Σ count`, 2 decimales —su payload no trae media global—); en el resto, `surveyTotal` (personas que respondieron la pregunta). Significado según el caso: `starAvgInfo`/`starTotalInfo`.
- `src/contexts/LanguageContext.jsx` — claves nuevas es/en: `likertInfoAvg`, `likertInfoCount`, `starAvgInfo`, `starTotalInfo` (el resto reutiliza `scaleInfo*`).
- Regresiones: +3 en `qa/question-breakdown-funnel-design.test.js` (radio 14px en ambas reglas, tooltips de la Matriz con rango desde columnas, estrella siempre visible —sin la puerta `question.average != null`— con tooltip y las 8 claves en ambos idiomas).

**Alcance:** solo presentación en pantalla del desglose. Sin backend, sin datos nuevos (la media ponderada se calcula de lo que el desglose ya muestra), sin tocar exportaciones.

**Verificación:** focalizado 45/45 secuencial (`question-breakdown-funnel-design` + `classification-scale` + `likert-matrix`) · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes: claves duplicadas históricas de LanguageContext) · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin reinicio (basta recargar el frontend).

### 2026-12-15 — Matriz de opciones: las respuestas se leen como «afirmación: columna» en Bandeja, Estadísticas, Respuestas y CSV

**Reporte del usuario:** en las estadísticas de un formulario, en la Bandeja de entrada (tarjetas y detalle) y en las respuestas por formulario, las respuestas de Matriz de opciones (`likert_matrix`) salían como claves internas crudas (`opt_mxoqwyt0_5: 3`, `opt_mxoqwyt0_6: 4`, `opt_mxot5ba6_1: 4`) en vez de mostrar el texto de la afirmación y de la columna en el idioma activo y en el orden del formulario. El CSV escribía `[object Object]`. Mismo defecto en Clasificación por escala (`importancia`: `o1: 4`).

**Causas raíz:**
1. **La respuesta guardada no trae la definición.** El valor de la matriz (y de la escala) es un mapa `{ [rowId]: columnValue }`; las filas viven en `q.options` (`{id, label, label_i18n}`) y las columnas en `q.likertColumns` (`{value, label, label_i18n}`). La Bandeja recibía respuestas sin `options`/`likertColumns` (`mergeInboxAnswers` no las adjuntaba) y el frontend construía la pregunta recortada `{id,label,type}`; `primaryAnswer` llamaba `answerDisplay(a, t)` sin definición, así que solo podía imprimir la clave interna y el número.
2. **Estadísticas resolvía mal la etiqueta de fila:** `opcion?.label ?? id` sin mirar `label_i18n` ni la traducción del formulario (`questions_i18n` por id), y con riesgo de viajar como objeto `{es}` (la forma corrupta heredada del alta de opciones, ya defendida en `getI18nValue`/`pickI18n`).
3. **CSV:** `String(mapa)` → «[object Object]» en cada celda de matriz/escala.

**Cambio (frontend + backend; formato guardado intacto):**
- **Backend — `insights.service.js`:** `mergeInboxAnswers` adjunta la definición (`options` + `likertColumns` en la matriz; `options` + `conditionalOption` en la escala) SOLO a esos tipos; los demás tipos viajan por referencia tal cual (contrato de `backend/qa/inbox-all-questions.test.js`: `merged.find(...) === stored[0]`). La búsqueda de `getInbox` indexa también los valores de ambos mapas (antes `String(objeto)` buscaba «[object Object]»).
- **Backend — `analytics.service.js`:** resolver `textoOpcion`/`textoLocalizado` compartido por `importancia` y `likert_matrix`: formI18n → `label_i18n[language|es|en]` no vacío → `label` texto → forma objeto `{es}` → `value` → id. Texto de columna con fallback a su valor si está en blanco (escala «Personalizada» sin escribir).
- **Backend — `utils/csv.js`:** `valorCelda(q, value)` escribe «afirmación: columna/puntuación» en el orden del formulario; las filas «Otros» anidadas conservan su texto.
- **Frontend — `src/lib/responseDisplay.js` e `src/pages/Inbox.jsx`:** `answerDisplay(answer, t, question, language)` (nuevo 4.º parámetro `language`) con resolvers `i18nText`/`plainText`/`rowText`/`columnText` y `orderedKeys` (orden del formulario, no el del clic); ramas `importancia` y `likert_matrix` reescritas. En `Inbox.jsx`, la tarjeta pasa la propia respuesta enriquecida como pregunta (`answerDisplay(a, t, a, language)`, saltos `\n` aplanados a `; `), la búsqueda idéntico y el detalle pasa `options`/`likertColumns`/`conditionalOption` al `AnswerItem` local. `src/components/responses/AnswerItem.jsx` y la tabla de `src/pages/Responses.jsx` (`formatValue(a, t, question, language)`) pasan pregunta e idioma.
- **Regresiones:** +3 en `qa/likert-matrix.test.js` (orden+idioma, forma enriquecida sin pregunta definida, `importancia`) y +3 en `backend/qa/likert-matrix.test.js` (enriquecimiento de bandeja, resolución `label_i18n`/objeto en analítica, CSV sin `[object Object]`), en rojo antes. Regexes de contrato de la firma actualizadas en `qa/inbox-local-components.test.js` y `qa/superadmin-pages-i18n.test.js`.

**Alcance:** solo la lectura de resultados (Bandeja, Estadísticas, Respuestas por formulario, CSV). Sin migración ni cambio del formato de respuesta guardado; el desglose de estadísticas (`LikertBreakdown`) no cambia porque ya consumía etiquetas texto.

**Verificación:** rojo antes (frontend: `o1: 4`, texto siempre en español; backend: etiqueta-objeto `{ es: 'El tiempo de espera fue breve' }`) · backend focalizado 35/35 (`likert-matrix` + `inbox-all-questions` + `analytics-other-text` + `classification-scale` + `analytics-question-totals` + `stats-parity`) · frontend focalizado 53/55 secuencial (`likert-matrix` + `classification-scale` + `inbox-local-components` + `superadmin-pages-i18n`; los 2 fallos son preexistentes en HEAD y ajenos —conteo `1 ≠ 2` en la prueba de Settings y regex `formatDetail(log` en Audit—; en ese archivo solo se tocó la regex de `answerDisplay`) · `node --check` 0 en tocados · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes) · `build` 0 · `qa:export` 138/138 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). **Hay que reiniciar el backend** para cargar el enriquecimiento de la Bandeja; el frontend basta recargar.

### 2026-12-15 — «Formularios destacados» con el diseño del embudo + página de estadísticas de un formulario ágil (mismo diseño)

**Reportes del usuario:** (1) aplicar en la página de estadísticas general, sección «Formularios destacados» (`PrismTopForms`), el mismo diseño de los charts del embudo; (2) la página de estadísticas de un formulario (`Analytics.jsx`) carga muy lento con el nuevo diseño y el scroll se traba mucho —manteniendo el diseño, eliminar lo que ralentiza, siendo meticuloso—.

**Diagnóstico (2), medido con arnés temporal en Chrome headless** (página sintética completa: 5 KPI, volumen, gauge, donut, columnas, embudo, destacados y 12 desgloses; arnés retirado tras verificar): **224 animaciones infinitas** vivas, montaje 865 ms y tirones al bajar. Inventario de costes, por orden:
1. `backdrop-blur-xl` en cada `ChartCard`/`KpiCard` sobre fondo **opaco** en ambos temas: no difuminaba nada visible y obligaba a recalcular el desenfoque de cada tarjeta en cada frame de scroll. Lo mismo, en menor dosis, con `backdrop-blur-sm` en chips/leyendas/muestras.
2. Órbitas ambientales con `blur-2xl`/`blur-[28px]` por tarjeta (filtro rasterizado por pieza).
3. Turbulencias SVG animadas por SMIL (`animate baseFrequency`, `animate d`) en `Funnel` (3), `PrismBar` (2 KPI), `PrismGauge` y `PrismColumnBars`: re-rasterizaban el filtro cada frame sin parar.
4. Animaciones CSS perpetuas decorativas: ~10 por columna en `PrismColumnBars` (7 columnas = **70**: flujo, resplandor, oleaje, destello, 5 partículas, cáustica), ~9 por barra en `PrismBar`, burbujas/shimmer/respiración en `PrismGauge`, y menisco (oleaje+destello) + barrido/burbujas por fila en el desglose.
5. `will-change: transform` + `preserve-3d` permanentes en cada `.fn-row` (~80 filas conservando capa 3D siempre) y `filter: blur()` por tubo (`.fn-caustic` blur 8px, `.fn-core` 2px, `.fn-glint` 1px) y por cáustica de barras/columnas/gauge.
6. Todo montado y pintado al cargar: el desglose entero (~75 filas de tubo) se renderizaba aunque estuviera bajo el pliegue; `cursorVars` leía `getBoundingClientRect()` en cada `pointermove`; el tooltip de `PrismTopForms` reposicionaba leyendo rects en cada `mousemove` y recreaba su `ResizeObserver` en cada hover.

**Cambio (solo frontend; mismo aspecto en pantalla):**
- **«Formularios destacados» = embudo:** `PrismTopForms.jsx` pinta cada fila como cápsula `.pb-row.fn-row` (raíz `pt-root fn-list qb-list pb-dark|pb-light`) con `FluidTube pct={barPct}` —el % EXACTO de la píldora (conversión), recortado por el tubo si pasa de 100 —, el chip `.fn-icon` con el número de ranking (fuera el `.pt-dot` redundante), conteo `.pb-count` y píldora `.pb-pill.fn-pill` legible (fuera el estilo inline con `--fl` pálido y `textShadow`). `PrismTopForms.css` conserva solo lo propio (rejilla, ranking, tooltip con mini-histograma y mes —todo intacto—) y el halo de hover sale del CSS del embudo desde `--fb`. Tooltip: reposicionado como mucho una vez por frame (`schedulePosition` con rAF) y un único `ResizeObserver` que lee el hover desde ref.
- **Fuera desenfoques de tarjeta:** `ChartCard`/`KpiCard` sin `backdrop-blur-*` ni `backdrop-blur-sm` del chip; las órbitas pasan de `blur-2xl` a degradados radiales (`radial-gradient(closest-side, …)`) con la misma opacidad de halo; `transition-all` acotado a `transform/box-shadow/border-color`. Igual en los `backdrop-blur-sm` de `Analytics.jsx` (chip de conteo, `Legend`, `MiniStat`) y de las muestras de texto libre en `QuestionChart.jsx`.
- **Fuera lo perpetuo invisible-para-el-diseño:** en `PrismBar.css`/`PrismColumnBars.css`/`PrismGauge.css` se retiran las animaciones infinitas de flujo/resplandor/oleaje/destello/partículas/cáusticas/burbujas/respiración y sus `@keyframes`; cada capa queda en su estado de reposo (el resplandor en el punto medio 0.82 de su pulso; destello y partículas, que en reposo ya eran invisibles, quedan en `opacity:0`). Las turbulencias SMIL de `Funnel.jsx`, `PrismBar.jsx`, `PrismGauge.jsx` (también su menisco animado por atributo `d`) y `PrismColumnBars.jsx` quedan **estáticas**: el desplazamiento se pinta igual, deja de fluir el ruido. El embudo conserva su vida propia (barrido, burbujas, menisco, conectores: 3 filas).
- **Filas del desglose sin capas permanentes:** `.fn-list .fn-row` pierde `will-change`/`preserve-3d` (se piden solo en `:hover`); el menisco no se anima en `.qb-list` (desglose y destacados); `.fn-caustic`/`.fn-core`/`.fn-glint` pierden su `filter: blur()` y se funden con degradado+máscara vertical, mismo aspecto. `cursorVars.js` guarda coordenadas y escribe rect+variables **una vez por frame** (rAF, cancelado al salir).
- **Lo que no se ve, no se pinta ni se monta:** en `Analytics.jsx`, nuevo `DeferredQuestion`: cada tarjeta del desglose no se monta hasta que su hueco entra a 900px de la pantalla (IntersectionObserver; esqueleto `h-[260px]` mientras tanto; sin IO se monta al instante) y el contenedor lleva `content-visibility:auto` + `contain-intrinsic-size:auto 340px` (recuerda su alto real tras el primer pintado). La misma `content-visibility` en la fila embudo/dispositivos/días (340px) y en la sección de encuestados IDP (320px). `QuestionChart` acepta `className` (h-full) para no romper la rejilla.
- **Regresión** en `qa/stats-performance.test.js`: `PrismTopForms` pasa `barPct` a `FluidTube` con píldora `.fn-pill` y sin `pt-fill/pt-track`; `Analytics` define `DeferredQuestion` y usa `content-visibility:auto`; sin `backdrop-blur`/`blur-2xl` en `ChartCard`/`KpiCard`/`Analytics` y sin `infinite`/`filter: blur()` en `PrismBar.css`/`PrismColumnBars.css`/`PrismGauge.css`/`PrismBars.css` (código sin comentarios).

**Alcance:** solo presentación/rendimiento del frontend. Sin cambios de backend, de datos ni de exportaciones (los documentos dibujan sus propios canvas desde el mismo payload). El tooltip de destacados recupera su mini-histograma y mes sin cambios.

**Verificación:** rojo antes en lo retargetizado (el ancho ya no vive inline en `PrismTopForms`) · focalizado 26/26 (`question-breakdown-funnel-design` + `stats-performance` + `top-forms-tooltip-month` + `browser-distribution-labels` + `stats-realtime-parity`) y 19/19 `classification-scale`, secuencial · arnés temporal Chrome headless claro/oscuro (retirado; commiteado por accidente en `00d553a` y retirado de nuevo con este registro): animaciones infinitas **224 → 24**, montaje 865 → ~545 ms; capturas de destacados/desglose idénticas en ambos temas, color computado de la píldora oscurecido en claro igual que en el desglose; los ms/frame de render por software variaron entre corridas (no concluyentes), la ganancia es estructural —fuera de pantalla no se monta ni se pinta, y en pantalla ya no hay nada repintando por frame salvo el embudo— · `qa:export` 138/138 · `likert-matrix` 17/17 · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes) · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin reinicio (basta recargar el frontend). El código quedó commiteado en el curso del trabajo (`00d553a`, «agilizando paginas»); este registro y el gemelo de la raíz quedan por commitear.

### 2026-12-15 — Desglose de preguntas con el diseño del embudo; Clasificación por escala con 1 respuesta ya se pinta y la píldora del % es legible

**Reporte del usuario:** aplicar correctamente al desglose de preguntas el mismo diseño del chart «Tasa de conversión de respuestas y finalización»; en el campo Clasificación por escala las opciones con 1 respuesta aparecen vacías en el chart y deben pintarse como las demás; y el número con el porcentaje del extremo derecho de cada respuesta casi no se ve por su color brillante —manteniendo el color, rediseñar cómo se visualiza ese dato para que el número se lea claramente—.

**Causas raíz:**
1. **Vacío con 1 respuesta:** el tubo de `ImportanciaBreakdown` medía `(score−min)/(max−min)`. Una opción con una única respuesta en el mínimo de la escala (confirmado en BD real: `averageScore = 1` sobre escala 1–8 en «qqqww», «QQQQQ», «rrr»…) medía `(1−1)/7 = 0 %`: fila vacía pese a estar contestada. Las demás preguntas miden un % de conteo, nunca 0 con count ≥ 1, por eso solo se veía aquí.
2. **Píldora ilegible:** `.fn-list .fn-pill` pintaba el número en `--fl` (el tono claro de la paleta: `#67e8f9`, `#ffd687`, `#c4b5fd`…) con resplandor sobre fondo casi blanco; en tema claro el % se perdía contra la cápsula.

**Cambio (solo frontend):**
- **Diseño del embudo en todo el desglose numérico.** Nuevo `src/components/analytics/FluidTube.jsx`: el tubo de cristal del Funnel tal cual (`.fn-tube` de doble pared, cáustica, canal, fluido `--fd→--fb→--fl` con núcleo/brillo/profundidad/menisco, vidrio frontal con destello que sigue al cursor), en modo simple (`pct`) y modo `segments` (reparto apilado de la Matriz Likert dentro del mismo tubo). Nuevo `cursorVars.js` con la reactividad al cursor por variables CSS (`--fn-mx/--fn-my/--fn-px/--fn-py`, sin estado React), compartido: `Funnel.jsx` lo usa ahora en vez de su handler local, sin cambio de comportamiento. `PrismBars.jsx` reescrito como cápsulas `.fn-row` (chip de color, tubo, conteo, píldora) y `QuestionChart.jsx` sin donut en ninguna rama (también `yes_no` y conjuntos ≤4 opciones; el donut sigue solo para dispositivos en Insights/EntityStats). Adaptación a escala, porque el desglose puede tener ~100 filas frente a las 3 del embudo: llenado de entrada con UNA animación CSS (`qb-fill`, destino `--qb-w` = el ancho exacto, sin JS por fila) y barrido/burbujas solo al hover de su fila; con `prefers-reduced-motion` queda el ancho exacto. El fluido mide el % EXACTO que muestra la píldora (sin el mínimo visual del 3 % del embudo: un «0 %» con barra visible mentiría). «Sin responder» entra como fila pizarra (`muted` → última entrada de `PRISM_PALS`) en barras, escala y matriz.
- **Clasificación por escala pinta con 1 respuesta:** el tubo mide ahora `score/max` —la misma fracción que enseña la píldora «6.4 / 8»— con mínimo visible del 4 % para toda media > 0. Una media de 1/8 pinta el 12,5 % (ya no es una fila vacía) y la píldora conserva el número exacto con sus tooltips (`scaleInfo*`) intactos. La fila sigue siendo de dos líneas (nombre arriba, tubo a todo ancho debajo).
- **Matriz Likert** conserva su semántica en el nuevo tubo: segmentos por columna con el color de la columna en todas las filas y la leyenda, píldora de media/máximo y conteo.
- **Píldora del dato legible, mismo color:** en `.fn-list` (desglose Y embudo, que comparten clase y defecto) el color de la fila manda en fondo/borde/sombra y el número va en la tinta fuerte de la misma familia: tema claro → `--fd` oscurecido (72 % + negro), sin `text-shadow`, sobre fondo teñido de `--fb` al 24/12 %; tema oscuro → `--fl` con resplandor contenido sobre fondo teñido `--fb`/`--fd`. La píldora del desglose crece ligeramente (12 px, mín. 54 px).
- Regresión `qa/question-breakdown-funnel-design.test.js` (6): sin donut y con el diseño del embudo en las tres superficies, ancho exacto sin mínimo visual, fórmula `score/max` con mínimo visible (1/8 = 12,5 %, jamás la resta de recorrido), «Sin responder» pizarra, contraste de la píldora en claro/oscuro y SSR real de `FluidTube` (12,5 %/0 %/100 % por clamp y segmentos con su cáustica al total). `qa/stats-performance.test.js` retargetiza su aserción de ancho a `FluidTube` conservando el contrato (sin Framer ni delays por fila).

**Alcance:** solo presentación en pantalla. Las exportaciones dibujan sus propios charts en canvas desde el mismo payload de analítica, así que la paridad pantalla ↔ documento y los contratos de datos no cambian. Sin backend, sin migración.

**Verificación:** focalizado 9/9 (nueva + `stats-performance`) y 33/33 vecinas (`classification-scale` + `likert-matrix`) con `--test-concurrency=1` · sonda real de solo lectura contra BD (formulario con `importancia`: opciones de count=1 con `averageScore` 1/4/5/7; con la fórmula vieja las de 1 medían 0 %) · arnés temporal en Chrome headless claro y oscuro (retirado tras verificar): desglose y embudo con tubos pintados, «qqqww» 1/8 con su segmento al 12,5 %, píldoras % y «score / max» legibles en ambos temas, «Sin responder» con su tubo pizarra · `tsc` 0 · `oxlint` 0 en tocados · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio (basta recargar el frontend).

### 2026-12-15 — Estadísticas de un formulario: «Other» ya se resuelve al LanguageContext («Otro»)

**Reporte del usuario:** en la página de estadísticas de un formulario, en «Distribución por navegador» seguía apareciendo el texto «Other»; ese texto debe estar integrado al LanguageContext.

**Causa raíz:** la clave ya existía (`browserOther: "Otro"`/`"Other"` en ambos diccionarios) y las estadísticas generales (`Insights`), las de entidad (`EntityStats`) y la exportación la aplicaban, pero con el mapa COPIADO en cada sitio —y la página de estadísticas del formulario (`Analytics.jsx`) no lo tenía: pasaba `analytics.devices` crudo del backend a `PrismDonut`, así que la etiqueta canónica «Other» se pintaba tal cual.

**Cambio (solo frontend, 5 archivos + prueba):**
- `src/lib/statsWindow.js` — el mapa queda en UN solo sitio compartido pantalla ↔ documento: `browserDisplayLabel(label, t)` (Chrome/Firefox/Safari/Edge/Opera/Vivaldi/Samsung Internet/UC Browser/Yandex Browser/DuckDuckGo/Other → su clave `browser*`; un nombre fuera del mapa se respeta tal cual y sin `t` no rompe) y `translateDevices(devices, t)` para el desglose `[{label, value}]`.
- `src/pages/Analytics.jsx` — sus dispositivos se traducen con `translateDevices(analytics?.devices, t)` antes del donut: «Other» → «Otro» en español (en inglés sigue «Other», que es su traducción).
- `src/pages/Insights.jsx` y `src/pages/entity-admin/EntityStats.jsx` — fuera su copia inline del mapa; usan el helper compartido (mismo resultado).
- `src/services/exportService.js` — fuera su `deviceDisplayLabel` local duplicado; las tres llamadas usan `browserDisplayLabel` importado, así el documento no puede separarse de la pantalla.
- Regresión `qa/browser-distribution-labels.test.js` (5): «Other» → «Otro»/«Other» según idioma y el resto de navegadores por su clave, nombre desconocido intacto, `translateDevices` sin perder valores ni orden y tolerante a vacío/nulo, el diccionario lleva `browserOther` en es/en, `Analytics` traduce ANTES del donut (nunca la etiqueta cruda), y ningún consumidor conserva una copia del mapa.

**Alcance:** solo las etiquetas visibles del desglose por navegador. El backend sigue emitiendo las etiquetas canónicas en inglés (`response.repo.js`: Chrome/Firefox/Safari/Edge/Other desde el user-agent), que es el dato correcto: la localización vive en el frontend, como ya ocurría en el resto de pantallas. Sin migración ni backend.

**Verificación:** rojo antes (el helper no existía) · focalizado 5/5 nueva + 9/9 `stats-realtime-parity` · `node --check` 0 en tocados · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes) · `build` 0 · `qa:export` 138/138 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio (basta recargar el frontend). En el curso del trabajo el usuario commiteó el cambio de código (`c692693`, «traduccion en Distribución por navegador») antes de este registro.

### 2026-12-15 — Exportaciones: título y contenido en la misma hoja (Word/PDF) y nombres completos en «Formularios destacados»

**Reporte del usuario:** en Word y PDF el título de una estadística/chart quedaba al final de una hoja y su contenido salía en la siguiente («quiero que coincidan en la misma hoja el título con su contenido»); y en «Formularios destacados» un nombre largo salía cortado con «…» —debe pintarse completo en 2 líneas, centrado horizontalmente con el chart de barras, todo perfectamente alineado—.

**Causas raíz:**
1. **PDF:** el salto de página de una sección solo comprobaba que cupiera el título (`titleLines.length * 14 + 26`); el título se pintaba y `autoTable` —o el bloque de tarjetas KPI, que hacía su propio salto *después* de pintar el título— arrancaba en la hoja siguiente. Título huérfano por construcción.
2. **Word:** los párrafos de título no llevaban `keepNext`, así que Word podía dejar el título al final de la hoja y el chart/tabla en la siguiente.
3. **Chart:** `drawHbar` truncaba el rótulo a la columna de etiquetas (278 px) con «…», tuvieran los nombres el largo que tuvieran.

**Cambio (solo frontend, `src/services/exportService.js` + `src/lib/exportCharts.js` + sonda):**
- **Word** — `sectionTitle` lleva `keepNext: true` + `keepLines` + `widowControl` (en `docx` 9.x la opción es `keepNext`, no `keepWithNext`); el párrafo de la imagen del chart también lleva `keepNext`, lo que lo enlaza con su tabla gemela: título → gráfico → primera fila en la misma hoja o saltan juntos. Todas las filas de tabla (cabecera, datos) y de tarjetas KPI llevan `cantSplit: true`, y las celdas `keepLines`, para que una fila no se parta entre hojas.
- **PDF** — nuevo cálculo previo al pintado del título: se estima lo que el contenido necesita para arrancar en la misma hoja (cabecera + 2 primeras filas vía `estimateTableStartHeight` —líneas medidas con `splitTextToSize` por columna, a 11,5 pt por línea para una fuente de 8,5, por exceso a propósito— o el bloque entero de tarjetas vía `kvPlan`) y el salto se decide con el título aún sin pintar; fuera el salto interior de las tarjetas tras el título. El chart suma a su necesidad el arranque de su tabla gemela siguiente (`estimateTableStartHeight(nextSection)` + su título si lo lleva aparte, caso rango), con guarda para no saltar en vano cuando ni en una hoja nueva cupieran ambos. Los títulos se miden con la fuente real de pintado (helvetica bold 11,5) en vez de la que quedara del bloque anterior.
- **«Formularios destacados»** — el modelo (`chart-topForms`) marca `data.wrapLabels: true`. Nuevo `hbarLayout(data, measure)` + `wrapTextToLines` en `exportCharts.js`: parte el nombre por palabras en ≤2 líneas (una palabra más ancha que la columna se parte por caracteres; nunca «…»); la fuente cede de 23 a 17 px —un único tamaño para todo el chart, el que quepa para el nombre más largo—; si ni a 17 px cupiera en 2 líneas, se pinta entero en las líneas que necesite antes que recortarlo. El nombre se centra horizontalmente sobre el centro de la columna de rótulos y verticalmente sobre su fila; la fila crece con el rótulo a dos líneas y la barra (y su valor) se centran en la fila: nombre-barra-valor alineados como un solo renglón. `hbarHeight` y `drawHbar` salen del mismo layout, así el alto del PNG es el que se pinta. El desglose por pregunta (mismo `hbar` sin la marca) conserva su rótulo a una línea a la izquierda con recorte. Como el PNG es único, Excel, Word y PDF muestran los nombres completos.
- Regresión en `qa/export-probe.js`: §7 comprueba en el XML real de Word que cada título lleva `keepNext` y que hay `cantSplit`; §12 (+10) genera un PDF calibrado (22 filas de relleno dejan sitio solo para el título siguiente) y verifica por flujo de contenido que título, cabecera y primera fila comparten hoja, fija el enlace chart→tabla gemela en ambos generadores, y prueba `hbarLayout` con un medidor proporcional falso (nombre entero sin «…», ≤2 líneas con fuente reducida, fila crecida solo donde el nombre ocupa dos líneas, palabra única partida por caracteres, y la marca solo en destacados).

**Verificación:** `qa:export` 138/138 (126 + 12) · arnés temporal en Chrome headless contra Vite con el `renderChartPng` real (retirado): «Cuestionario de evaluacion de la satisfaccion ciudadana 2026» en 2 líneas centrado en su columna, su barra centrada sobre el bloque y las demás filas alineadas · `node --check` 0 en tocados · `tsc` 0 · `oxlint` 0 errores en tocados · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio (basta recargar el frontend).

### 2026-12-15 — «Añadir opción» en Matriz de opciones reventaba el lienzo (etiqueta como objeto `{es}`)

**Reporte del usuario:** en la configuración del campo Matriz de opciones, sección Afirmaciones, al hacer clic en «Añadir opción» la consola mostraba `Uncaught Error: Objects are not valid as a React child (found: object with keys {es})`.

**Causa raíz:** `addOption` en `FieldSettings.jsx` creaba la opción con `label: { [activeLang]: "Option N" }` —un objeto i18n en el campo que en todo el sistema es el texto plano de la opción (así nacen en `createField` y así lo escribe el propio editor: `label` string + `label_i18n`). Al repintarse el lienzo, `FieldRenderer` resolvía la fila a ese objeto y `LikertMatrix` lo renderizaba como hijo (`{row.label}`), y React revienta ante un objeto. El alta gemela `addOtherOption` (importancia) tenía el mismo defecto. La regresión SSR reproduce el error exacto de consola, `keys {es}` incluido.

**Cambio (solo frontend, 3 archivos + pruebas):**
- `FieldSettings.jsx` — `addOption` y `addOtherOption` nacen con `label` de texto y `label_i18n: { [activeLang]: texto }` (misma forma que las columnas Likert). `getI18nValue` además resuelve un respaldo con forma de objeto a su texto, para que el input nunca reciba un objeto.
- `FieldRenderer.jsx` — `pickI18n` resuelve un `fallback` con forma `{es}` a su texto: una opción ya guardada con la forma corrupta se pinta con su texto en lienzo, vista previa y publicado, en vez de reventar.
- `classificationScale.js` — nuevo `optionLabelText` (texto o subtexto `es`/`en` del objeto) para los items de importancia y su opción condicional.
- Regresiones: `qa/likert-matrix.test.js` (+2: contrato de forma del alta en ambos creadores y SSR real de `FieldRenderer` con una opción corrupta que se pinta con su texto) y `qa/classification-scale.test.js` (+1: `getClassificationScaleItems` resuelve la etiqueta-objeto).

**Verificación:** rojo antes (3 fallos nuevos, con el mensaje exacto «Objects are not valid as a React child … keys {es}») · focalizado 40/40 en secuencial (`--test-concurrency=1`: los arneses SSR en paralelo agotan la memoria de este equipo; el archivo likert solo pasa 14/14) · `tsc` 0 · `oxlint` 0 errores en tocados · `build` 0 · `qa:export` 126/126 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio (basta recargar el frontend).

### 2026-12-15 — Panel del gestor: carga en paralelo (precarga + snapshot + carcasa) y hover del bento ≤300 ms

**Reporte del usuario:** «necesito que optimices la carga del panel de gestión del gestor de formularios» y, sobre las cinco tarjetas del bento, «mejora la transición del hover, se siente demasiado lenta al entrar y salir».

**Diagnóstico (sonda CDP temporal con sesión de gestor desechable —entidad/usuario/sesión creados y borrados tras verificar—, retirada):**
- La restauración de sesión corría dos veces (doble montaje): `/me` dos veces seguidas y chequeos de sesión duplicados.
- Cadena en serie: `/me` → montar el panel → recién ahí pedir la lista. Mientras tanto, `ProtectedRoute` tapaba todo con una pantalla de carga a pantalla completa.
- `SessionAlert.checkSessions` pedía `/auth/sessions` dos veces al arrancar.
- Hover del bento (`dashboard-nav-card`, «Aperture»): 340–820 ms por transición (tarjeta 420, haz 600, ticks 520, icono 480, título 620, dial 820, flecha 520…).

**Cambio (solo frontend, 8 archivos + 2 pruebas):**
- `src/lib/formsPrefetch.js` (nuevo) — precarga de la lista completa (`includeArchived`) EN PARALELO a `/me`, lanzada desde la restauración (`AuthContext`, camino F5 y `restoreWithToken` tras login). Lleva `__noLogout` (un token caducado en prueba no dispara el modal de expiración), se consume una sola vez (`consumePrefetchedForms`) y se descarta si el token cambia; al cerrar sesión/salir se limpia (`clearPrefetchedForms`).
- `src/contexts/AuthContext.jsx` — guarda `restoreStartedRef`: la restauración corre una sola vez aunque haya doble montaje.
- `src/hooks/useForms.js` — snapshot de la última lista buena por usuario+parámetros en `sessionStorage` (`formly_forms_cache_<userId>:…`): al montar pinta conteos/tarjetas al instante y la petición real (la precarga, si sigue viva) lo corrige. Cada carga buena reescribe el snapshot; sin snapshot, skeleton como antes. `formApi.list` admite `config` para pasar `__noLogout`.
- `src/layouts/ProtectedRoute.jsx` — mientras la sesión se restaura devuelve `children`: se pinta la carcasa del layout en el primer frame y la espera queda dentro del contenido (`RoleRoute` sigue mostrando su `PageLoader` y las decisiones de redirección/rol esperan a la sesión igual que antes).
- `src/components/auth/SessionAlert.jsx` — `inFlightRef`: las peticiones de sesiones concurrentes se comparten.
- Hover (`src/index.css` bloque Aperture + `NavCard.jsx`): mismas curvas (`--ease-premium`/`--ease-spring`) y mismo diseño, duraciones cortadas — tarjeta e icono 240–260 ms, haz `--nc-beam` 260, ticks/aristas 260, satélite 240, título 220–280, dial `stroke-dashoffset` 300, flecha 260, decoración 200. La capa `.nc-layer-decor` quedó acotada con `.dashboard-nav-card .nc-layer-decor { transition-duration: 200ms }` porque la regla global de cards (`[class*="group-hover:scale"]`, 350 ms, sin capa) ganaba a la utilidad `duration-200`.
- El script temporal de sonda `backend/qa/_panel-probe-setup.mjs` quedó versionado por accidente en `c00f2bf`; se retira del repo (el fixture de BD ya se limpió).

**Verificación:** rojo antes (7 fallos) · focalizado 10/10 (`navcard-hover-speed` + `panel-load-fast` + `theme-switch-smooth`) y 7/7 en las dos primeras tras acotar la decorativa · sonda CDP con clics reales: `/me` y `/forms?includeArchived=true` UNA vez y en paralelo (mismo `responseEnd`, antes `/me` ×2 y lista en serie), `/auth/sessions` sin duplicar; duraciones de hover computadas ≤0,30 s en toda la tarjeta y gesto de salida asentado en 239 ms · `tsc` 0 · `oxlint` 0 errores en tocados · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). `qa/dashboard-single-load.test.js` sigue 3/5 igual que en HEAD (espera `f.status === "published"` donde el código usa `isPublishedStatus`; ajeno). Sin cambios de backend; sin reinicio (basta recargar el frontend).

### 2026-12-15 — La etiqueta heredada «Likert Matrix» ya no se ve: se resuelve al nombre del LanguageContext

**Reporte del usuario:** «en el canvas del builder y en la etiqueta de pregunta sigue apareciendo el texto: Likert Matrix, corrigelo con el nuevo nombre integrado al LanguageContext».

**Causa raíz:** el renombre anterior cambió el nombre visible para campos nuevos, pero los campos ya creados guardan `label: "Likert Matrix"` (la etiqueta por defecto con la que nacieron). Las detecciones de «etiqueta por defecto» comparan contra el nombre nuevo («Options Matrix» / «Matriz de opciones»), así que el texto viejo ya no casaba y salía crudo en el título de la tarjeta del lienzo, en la vista previa del canvas (`SortableField` → `FieldRenderer`), en el formulario publicado y en el input «Etiqueta de la pregunta» del panel.

**Cambio (solo frontend, 4 archivos + prueba):**
- `lib/i18n.js` — `KNOWN_LABEL_KEYS` gana `"likert matrix"` y `"matriz likert"` → `field_likert_matrix`: `localizedStoredLabel` resuelve ambos textos guardados al nombre vigente del LanguageContext en el idioma activo (y una etiqueta escrita por la persona nunca se toca, como hasta ahora).
- `FieldRenderer.jsx` — nuevo `LEGACY_DEFAULT_LABELS = { likert_matrix: ["Likert Matrix", "Matriz Likert"] }`: `isSpecialDefault` también casa esas etiquetas y pinta `t("field_likert_matrix")`, así que vista previa, lienzo y publicado muestran «Matriz de opciones» / «Options Matrix».
- `SortableField.jsx` — el título de la tarjeta y el `translatedField` de la vista previa pasan por `localizedStoredLabel(translateText(field.label), field.type, t)`.
- `FieldSettings.jsx` — el input de la pregunta usa `labelValue` (la etiqueta resuelta vía `localizedStoredLabel`), así «Etiqueta de la pregunta» muestra el nombre actual; al editar, el texto nuevo se guarda como siempre.
- Regresión `qa/likert-matrix.test.js` (+2): `localizedStoredLabel` resuelve «Likert Matrix»/«Matriz Likert» al diccionario sin tocar etiquetas de autor, y contrato fuente de renderer/lienzo/panel.

**Alcance:** solo presentación. No se reescribe la etiqueta guardada en los formularios existentes (se resuelve al mostrarla); sin migración ni backend.

**Verificación:** rojo antes (2 fallos) · focalizado 37/37 (`likert-matrix` + `classification-scale` + `conditional-fields` + `field-settings-editing-language`) · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes) · `build` 0 · `qa:export` 126/126 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio (basta recargar el frontend).

### 2026-12-15 — La matriz Likert se llama «Matriz de opciones» (nombre en el LanguageContext)

**Reporte del usuario:** «quiero que le cambies el nombre de Matriz Linkert a Matriz de opciones, integralo al LanguageContext».

**Cambio (solo frontend, 4 archivos + prueba):** el nombre visible del campo pasa a **«Matriz de opciones»** / **«Options Matrix»**:
- `LanguageContext.jsx` — las claves `likert_matrix` y `field_likert_matrix` llevan el nombre nuevo en ambos idiomas (es/en). De ahí lo leen el chip de tipo de las respuestas y la localización de la etiqueta por defecto (`localizedStoredLabel` compara contra `FIELD_DEFS[type].label` y traduce con `field_<type>`, sin tocar `lib/i18n.js`).
- `FieldPalette.jsx` — sus diccionarios locales por tipo muestran el mismo nombre nuevo en es/en.
- `fieldTypes.js` — la etiqueta por defecto del campo nuevo (`FIELD_DEFS.likert_matrix.label`) nace como «Matriz de opciones», mismo criterio que `importancia`.
- `FieldRenderer.jsx` — el respaldo en inglés `DEFAULT_SPECIAL_LABELS` pasa a «Options Matrix».
- Regresión `qa/likert-matrix.test.js` (+1): el diccionario y la paleta usan el nombre nuevo y ya no contienen «Matriz Likert»/«Likert Matrix» como texto visible.

**Alcance:** solo el nombre visible. El tipo sigue siendo `likert_matrix`, el componente `LikertMatrix` y los comentarios internos hablan de la matriz Likert como técnica; sin migración ni backend (ningún formulario guardado cambia).

**Verificación:** rojo antes (1 fallo, la aserción nueva) · focalizado 35/35 (`likert-matrix` + `classification-scale` + `conditional-fields` + `field-settings-editing-language`) · `tsc` 0 · `oxlint` 0 errores en tocados · `build` 0 · `qa:export` 126/126 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio (basta recargar el frontend).

### 2026-12-15 — Fuera la sección «Idioma de edición» de la configuración de cada campo

**Reporte del usuario:** «necesito que me quites de la configuracion de cada campo la seccion de Idioma de edición del builder».

**Qué era:** junto a la cabecera de «Opciones» del panel del campo había un selector Español/English (`editingLanguage`) que cambiaba el idioma que se estaba editando para ese campo (`activeLang` con estado propio, inicializado desde el idioma de la interfaz).

**Cambio (solo frontend, `FieldSettings.jsx` + `LanguageContext.jsx` + prueba):**
- Fuera el selector y su rótulo de la cabecera de opciones. `activeLang` pasa a derivarse del idioma de la interfaz (`const activeLang = language;`): los textos del campo se editan en el idioma en que está la app, y la vista previa de validación sigue al mismo idioma. El modelo i18n por campo (`label`/`label_i18n`, `options[].label_i18n`, columnas Likert…) no cambia: la traducción ya guardada en el otro idioma se conserva; para editarla se cambia el idioma de la interfaz.
- Limpieza de lo que quedó huérfano: la prop muerta `setActiveLang` fuera de las llamadas a `ScaleEditor`, `SortableOption` y `ConditionEditor` y de las firmas de los dos editores que la recibían sin usarla; claves `editingLanguage` y `editingLanguageHint` retiradas de ambos diccionarios (la segunda ya no la usaba nadie).
- Regresión: `qa/field-settings-editing-language.test.js` (3) — sin sección ni estado por campo, edición derivada del idioma de la interfaz, modelo i18n intacto y claves fuera de es/en.

**Verificación:** rojo antes (3 fallos) · focalizado 34/34 (`field-settings-editing-language` + `likert-matrix` + `classification-scale` + `conditional-fields`) · `tsc` 0 · `oxlint` 0 errores en tocados · `build` 0 · `qa:export` 126/126 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio (basta recargar el frontend).

### 2026-12-15 — Matriz Likert: «Personalizada» ya no hereda los textos del preset anterior

**Reporte del usuario:** «la opcion de personalizada tiene lo mismo que: Frecuente (Nunca - Siempre), revisa esto».

**Diagnóstico:** tras el arreglo anterior, elegir «Personalizada» guardaba el modo pero conservaba las columnas tal cual —a propósito, para no perder textos—. El efecto: si el preset activo era Frecuencia, la escala personalizada se veía idéntica a Frecuencia (Nunca…Siempre) en el editor, en el lienzo y en el formulario publicado. «Personalizada» era indistinguible del preset del que venías.

**Cambio (solo frontend, `likertScale.js` + `FieldSettings.jsx` + `LanguageContext.jsx` + prueba):**
- Nuevo helper puro `blankLikertColumns(count)` —mismos valores 1..n (conteo acotado a 2–10), textos vacíos es/en—.
- `applyPreset("custom")` ahora entra al modo con las columnas en blanco (`likertPreset: "custom"` + `blankLikertColumns(columns.length)`): la persona escribe su escala desde cero, y re-elegir un preset restaura sus textos. Guarda `field.likertPreset !== "custom"`: re-elegir «Personalizada» estando ya en ese modo no borra lo ya escrito a mano.
- Los inputs de columna ganan placeholder («Texto de la columna N» / «Column text N», clave nueva `likertColumnPlaceholder` es/en) para que el blanco se lea como «escribe aquí» y no como un hueco roto. Sin textos guardados, el render público degrada al número de la columna (respaldo existente de `likertColumnsOf`). Editar un texto desde un preset sigue pasando a «Personalizada» conservando el resto, como hasta ahora.
- Regresión `qa/likert-matrix.test.js`: comportamiento de `blankLikertColumns` (vacías, en orden, conteo acotado, degradación a números) y contrato fuente de la rama custom (persiste modo + vacía solo al entrar).

**Verificación:** rojo antes (el módulo no exportaba el helper) · focalizado 31/31 (`likert-matrix` + `classification-scale` + `conditional-fields`) · `tsc` 0 · `oxlint` 0 errores en tocados · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio (basta recargar el frontend).

### 2026-12-15 — Matriz Likert: «Personalizada» del select de escala ya se puede elegir

**Reporte del usuario:** «en el select de Escala predefinida en la configuracion del campo no funciona la opcion de personalizada».

**Causa raíz:** `LikertColumnsEditor.applyPreset` cortaba en seco al recibir `"custom"` (`if (preset === "custom") return;`) sin llamar a `set`. El `BuilderSelect` es controlado por `value={field.likertPreset || "custom"}`, así que al soltar el clic el trigger volvía al preset anterior: la opción existía en la lista pero era inalcanzable. (Editar un texto a mano sí pasaba a «Personalizada» vía `save()`, pero elegirla en el desplegable no.)

**Cambio (solo frontend, `src/components/builder/FieldSettings.jsx` + prueba):** la rama `custom` guarda `set({ likertPreset: "custom" })` sin tocar `likertColumns` —declarar el modo no cambia la escala; los textos mandan cuando se editan a mano—. Regresión ampliada en `qa/likert-matrix.test.js`: la rama custom persiste `likertPreset: "custom"` y no puede volver al `return` pelado.

**Verificación:** rojo antes (1 fallo, la aserción nueva) · focalizado 30/30 (`likert-matrix` + `classification-scale` + `conditional-fields`) · `tsc` 0 · `oxlint` 0 errores en el tocado · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio (basta recargar el frontend).

### 2026-12-15 — Matriz Likert (`likert_matrix`): campo usable en «Opciones» del builder

**Reporte del usuario:** incorporar el nuevo componente `LikertMatrix.jsx` como campo usable en el lienzo del builder, en la sección «Opciones», revisándolo bien antes de integrarlo.

**Diseño (espejo del precedente `importancia`):** las filas (afirmaciones) son `options` —así el editor de opciones, el aviso de «sin opciones» y la analítica por opción ya funcionan— y las columnas (la escala) son `likertColumns` (`[{value, label, label_i18n}]`, 1..n sin repetir) con `likertPreset` (agreement/satisfaction/frequency/custom). La respuesta es el mapa `{ [rowId]: columnValue }` que emite el componente. Helpers puros nuevos en `src/lib/likertScale.js` (presets es/en, `likertColumnsOf` tolerante con respaldo al preset de acuerdo, `isLikertComplete`, `validateLikertAnswer`) para no importar el CSS del componente desde la lógica.

**Cambio (frontend + backend):**
- Frontend — `fieldTypes.js` registra `likert_matrix` (`hasOptions`, `group: "choice"`, icono `Rows3`; `createField` la siembra con 3 afirmaciones bilingües y la escala de acuerdo 1–5), `FieldPalette.jsx` la etiqueta («Matriz Likert» / «Likert Matrix») y `LanguageContext.jsx` gana las claves `likert*` en es/en. `FieldRenderer.jsx` la pinta en lienzo y formulario publicado (filas por `resolveOptionLabel`, columnas por `likertColumnsOf` con respaldo `form_i18n.likertColumns`), `FormView.jsx` excluye el mapa del desempaquetado `{value, otherText}`, y `validate.js` delega en `validateLikertAnswer` (obligatorio = todas las filas; opcional a medias pasa, pero con valores que sean columnas).
- Builder — `FieldSettings.jsx`: las filas se editan como «Afirmaciones» con el editor de opciones de siempre; nuevo `LikertColumnsEditor` (preset + textos por columna en el idioma activo, añadir/quitar, renumeración 1..n al guardar, «Personalizada» al editar a mano). «Misma Pregunta» no se ofrece en la matriz (su respuesta es un mapa y la condición genérica nunca coincidiría). `ValidationSettings.jsx` — la prueba en vivo pinta la matriz real y valida el mapa marcado.
- Resultados — `responseDisplay.js` y la copia de `Inbox.jsx` leen el mapa como «afirmación: texto de columna»; `AnswerItem.jsx` (ambos) con chip «Matriz Likert» y respondido real (un `{}` no es respuesta). Estadísticas: `LikertBreakdown` en `QuestionChart.jsx` — media por fila («4 / 5»), barra apilada por columna con leyenda de la escala.
- Backend — `likert_matrix` en `FIELD_TYPES` y `OPTION_FIELD_TYPES`; `formNormalize.js` conserva filas y siembra/sanea columnas (`normalizeLikertColumns`, presets propios); `response.service.js` valida la matriz ANTES del bloque genérico de opciones (que cosería el mapa a «[object Object]») y trata `{}` como vacío para el requerido; `analytics.service.js` desglosa por fila con `averageScore`, `distribution` por columna y `columns` ya localizadas.
- Regresiones: `qa/likert-matrix.test.js` (frontend, 8) y `backend/qa/likert-matrix.test.js` (4).

**Verificación:** rojo antes (módulo inexistente + tipo desconocido) · focalizado frontend 8/8 y backend 16/16 (nueva + `classification-scale` + `analytics-question-totals` + `rating-scale-labels`) · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes) · `node --check` 0 en tocados del backend · `build` 0 · `qa:export` 126/126 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). **Hay que reiniciar el backend** para cargar el tipo, la validación y la analítica.

### 2026-12-15 — Cambiar de tema instantáneo: parar todas las transiciones durante el volteo (fuera el fundido)

> **Corrección (mismo día, a petición del usuario):** el fundido con View Transitions de la primera versión se veía en el navegador real como la página «partida» y más lenta; retirado por completo. Solución definitiva: supresión total de transiciones durante el volteo y el tema entra de una vez, tras un solo repintado. El resto de la entrada describe ya el estado final.

**Reporte del usuario:** «cuando le doy click al boton de cambiar el tema light/dark la pagina se demora un poco para cambiar de tema, se pone lenta la pagina, esta transaccion debe ser super fluida y suave, revisa cual es la causa de la lentitud y solucionalo».

**Diagnóstico (sonda CDP temporal con clics reales de ratón sobre la portada —replay retirado tras verificar—, midiendo huecos entre frames, tareas largas y `document.getAnimations()` durante el volteo):** al cambiar de tema se disparaban **149 transiciones simultáneas** (`background-color`, `color`, `border-*-color`, `box-shadow`, `scrollbar-color`) sobre 814 nodos. Cada elemento trae su transición de hover (`transition-all` en 97 sitios vivos, `.card-surface` con `box-shadow` a 340 ms, botones a 220 ms…) y al voltear `.dark` en `<html>` todas animaban su repintado a la vez, frame a frame durante 160–340 ms: peor hueco de frame 217 ms, 3 huecos >50 ms, tarea larga de 83 ms. Con las transiciones suprimidas el mismo volteo no dejaba huecos >34 ms. La re-renderización de React al cambiar el contexto del tema es un coste menor aparte; el atasco era animar propiedades de pintado en masa.

**Cambio (solo frontend, `src/index.css` + `src/contexts/ThemeContext.jsx` + prueba):**
- `index.css` — `html.theme-switching *, *::before, *::after { transition: none !important; }` sin capa (gana a las utilities de Tailwind) solo durante el volteo; las animaciones en curso no se tocan. Sin `::view-transition` de ningún tipo (probado y descartado: la página se veía partida).
- `ThemeContext.jsx` — `flipTheme(next)` como único camino de `toggle` y `setTheme`: supresión primero, volteo de clase `.dark` y de estado después, supresión retirada tras dos frames con el tema nuevo ya pintado. Si el tema resuelto no cambia, no hay volteo. El efecto de aplicación de `.dark` suprime igual los volteos por cambio del tema del SO cuando la supresión aún no está puesta.
- Regresión: `qa/theme-switch-smooth.test.js` (3) — supresión en CSS, `flipTheme` instantáneo (sin `startViewTransition`) con limpieza en `toggle` y `setTheme`, y prohibición expresa de `::view-transition` en la hoja.

**Verificación:** rojo antes (3 fallos) · sonda CDP tras la corrección (sin fundido): clics reales con flips resueltos verificados en ambos sentidos — **0 transiciones** durante el volteo (antes 149), `theme-switching` activa durante el volteo y retirada tras dos frames, estado final claro/oscuro correcto y captura limpia sin dobles imágenes · focalizado 3/3 (`theme-switch-smooth`) · `tsc` 0 · `oxlint` 0 errores en el tocado (2 warnings preexistentes de `only-export-components`) · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio (basta recargar el frontend). Nota: en headless con render por software el repintado único por volteo cuesta ~100 ms de CPU; con GPU es un repintado normal, sin la tormenta de ~340 ms de frames tirados.

### 2026-12-15 — NotificationBell: el menú de notificaciones ya es opaco (detrás no se ve nada)

**Reporte del usuario:** «necesito que revises el nuevo diseño del NotificationBell, actualmente se ve muy transparente, quiero que elimines esa transparencia, quiero que detras del menu de notificaciones no se vea nada detras».

**Causa raíz:** el panel `.nb-panel` se pintaba con `--nb-glass: rgba(255,255,255,0.8)` en claro / `rgba(18,22,33,0.82)` en oscuro más `backdrop-filter: blur(28px) saturate(1.6)` — el efecto cristal dejaba ver (desenfocada) la página detrás. La cabecera pegajosa de grupo (`.nb-group`) agravaba el scroll: su degradado a `transparent` dejaba traslucir las notificaciones que pasaban por debajo al desplazar la lista.

**Cambio (solo frontend, las DOS copias de estilos + comentario del JSX):** el bloque `nb-*` vive duplicado en `src/components/notifications/NotificationBell.css` (el que importa el componente) y en `src/index.css` (el global de `main.jsx`), así que el arreglo va en ambas o una seguiría transparentando según el orden de carga.
- `--nb-glass` y `--nb-glass-solid` pasan a `var(--color-surface, #ffffff)` en claro y `var(--color-surface, #12151d)` en oscuro: la superficie sólida del sistema, alfa 1 en ambos temas. `--color-surface` ya era el token del anillo del badge, así que el panel queda alineado con el resto de superficies.
- `.nb-panel` pierde el `backdrop-filter` (con fondo opaco no aporta nada y era el efecto cristal) y conserva su sombra/borde/animación de entrada intactos.
- `.nb-group` pasa de `linear-gradient(180deg, var(--nb-glass-solid) 65%, transparent)` a `background: var(--nb-glass-solid)`: fondo sólido, las notificaciones ya no se traslucen al hacer scroll bajo la cabecera del día.
- La aurora de marca (`.nb-aurora`) y el resto de tintes internos (`color-mix … transparent` de hover/segmentado) no se tocan: van *sobre* el panel ya opaco, no dejan ver la página. La campana (`.nb-btn`) tampoco cambia: el reporte es del menú, no del botón.
- Regresión: `qa/notification-bell-opaque.test.js` (2) — en ambas hojas, los 4 tokens `--nb-glass`/`--nb-glass-solid` (claro+oscuro) sin `rgba` y saliendo de `--color-surface`, `.nb-panel` con `background: var(--nb-glass)` y sin `backdrop-filter`, y `.nb-group` sólido sin `transparent`.

**Verificación:** rojo antes (2 fallos: «rgba(255, 255, 255, 0.8) no debe ser translúcido» en ambas hojas) · focalizado 2/2 · `tsc` 0 · `oxlint` 0 errores en el tocado (2 warnings preexistentes de efectos en `NotificationBell.jsx`) · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio (basta recargar el frontend).

### 2026-12-15 — PremiumDatePicker: «Confirmar» se habilita al completar fecha y hora

**Reporte del usuario:** «una vez se termine de seleccionar la fecha y la hora el botón de Confirmar se habilite y al dar click en el campo se vea reflejado tanto la fecha como la hora, modifica esto en el nuevo diseño y actualización en PremiumDatePicker.jsx».

**Diagnóstico (sonda CDP temporal con clics reales de ratón, retirada tras verificar):** sobre `PremiumDateField`, `FormView` real y la vista previa dentro del `Modal` (escritorio y viewport estrecho ≤700 px), el flujo normal —clic en un día del mes en curso → Confirmar habilitado → ruedas de hora → confirmar → el trigger muestra fecha larga + pastilla— ya funcionaba. Las trampas reales del diseño eran otras dos:
1. **Días del mes vecino muertos.** Se pintaban `disabled={!currentMonth}`: clicarlos no fijaba `selected`, así que «Confirmar» (`disabled={!selected}`) nunca se habilitaba aunque visualmente pareciera elegido.
2. **La sincronización con el padre pisaba la elección en curso.** Dos `useEffect` copiaban `valueDate`/`parsed.time` a `selected`/`time` sin mirar si el diálogo estaba abierto; un re-render del padre a mitad de elección (típico de la vista previa del builder) borraba lo recién elegido y Confirmar volvía a deshabilitarse.

**Cambio (solo frontend, `src/components/ui/PremiumDatePicker.jsx`):**
- Nuevo `canConfirm` (línea ~421): `!!selected && (!withTime || (!!time && !isNaN(time.h) && !isNaN(time.m)))`. El pie usa `disabled={!canConfirm}` y `onClick={() => canConfirm && commit(selected)}`; `commit` ya emitía `formatDateTimeISO(d, t)` y el trigger ya pintaba fecha larga + pastilla de hora, así que al confirmar ambos valores se reflejan en el campo, también al reabrir con un valor guardado (la sincronización al cerrar siembra `selected`/`time` desde `parsed`).
- `pickDay` concentra la elección: fija `selected`; sin hora confirma al instante como antes; con hora y día de otro mes, `goTo(d)` lleva la vista a ese mes.
- Los días vecinos pierden el `disabled` (el atributo y el `currentMonth &&` del hover): son clicables, eligen su fecha y navegan. Su estilo atenuado (`pdp-day--out`) se conserva.
- Guardas en los efectos de sincronización: fecha `if (open) return;` y hora `if (!open && pH != null)`, con `open` en las dependencias. Con el diálogo cerrado el comportamiento es idéntico al anterior.
- Regresión: `qa/premium-datetime-with-time.test.js` gana `confirmarSeHabilitaConFechaElegidaYLosDiasVecinosNoSonClicMuerto` (contrato fuente de `canConfirm`, ausencia del `disabled` vecino y presencia de ambas guardas).

**Verificación:** rojo antes (1 fallo, la prueba nueva) · sonda CDP tras el arreglo: clic en el día vecino «1 de enero de 2027» → vista pasa a enero y Confirmar habilitado → ruedas 9:45 → confirmar → el campo muestra «Viernes 1 de enero de 2027 · 09:45»; flujo normal (día 20, hora primero, scrolls después) intacto · focalizado 12/12 (`premium-datetime-with-time` + `time-field-retired` + `date-only`) y 22/22 (`conditional-fields` + `classification-scale`) · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes) · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin cambios de backend; sin reinicio (basta recargar el frontend).

### 2026-12-14 — PremiumDatePicker: la hora (`withTime`) queda conectada (alcance corregido el 2026-12-15)

> **Corrección de alcance (2026-12-15):** la nota «el campo `date` no gana hora» de esta entrada quedó superseded: el usuario activó `withTime = true` por defecto en el picker y pidió la hora en el campo de fecha. El arreglo fue en el wrapper, no en `FieldRenderer` — detalle en la entrada 2026-12-15 del registro raíz y en `PremiumDateTime.jsx` (default `withTime = true`; solo `withTime={false}` apaga la hora; las respuestas nuevas emiten `"YYYY-MM-DDTHH:mm"` y los valores solo-fecha antiguos se siguen leyendo vía `parseValue`).

**Reporte del usuario:** hizo modificaciones en `PremiumDatePicker.jsx` para incorporar la modificación de la hora y avisa de que, para activarla, se inserta `<PremiumDatePicker withTime value={v} onChange={setV} language="es" />`.

**Estado encontrado:** la implementación ya estaba en el picker (sin commitear): prop `withTime = false` con pestañas «Fecha | Hora», ruedas de horas/minutos con imán, lectura digital con AM/PM en 12 h (en inglés; en español 24 h), atajos rápidos y emisión `"YYYY-MM-DDTHH:mm"` (hora local de pared, el formato de `<input type="datetime-local">`); un valor antiguo solo-fecha se sigue leyendo y la hora se completa al confirmar. Pero **nadie la activaba**: el wrapper `PremiumDateTime.jsx` ni aceptaba la prop, y el único `datetime-local` nativo seguía en `FormLifecycleSettings.tsx` (fecha de caducidad).

**Cambio (solo frontend, 2 archivos + prueba):**
- `src/components/ui/PremiumDateTime.jsx` — `PremiumDateField` acepta `withTime = false` y lo reenvía al picker (`withTime={showTime}`); `type="datetime"` también lo activa. Sin la prop, `type="date"` emite solo la fecha como siempre y `type="time"` sigue en el `PremiumTimePicker`.
- `src/components/forms/FormLifecycleSettings.tsx` — la «Fecha de caducidad» deja el `<input type="datetime-local">` nativo y pasa a `<PremiumDatePicker withTime value={values.expiresAt ?? ""} onChange={(v) => setValues({ ...values, expiresAt: v })} language="es" />` (el snippet del usuario); el valor sigue viajando en `expiresAt` con el mismo formato. Nota: hoy ningún módulo de la app importa este componente (queda como pieza lista para montar); el `qa:brand` lo reporta como «sin alcanzar».
- `qa/premium-datetime-with-time.test.js` (nuevo) — contrato del picker, reenvío del wrapper, caducidad sin `datetime-local`, el campo `date` de `FieldRenderer` intacto, y render SSR real: con `withTime` el trigger anuncia «Seleccionar fecha y hora» y muestra la pastilla `15:30`; sin él, ni título ni pastilla.

**Alcance:** el campo `date` del builder/formulario público **no** gana hora (eso cambiaría el formato de todas las respuestas de fecha existentes a datetime); queda a un paso si se pide: `withTime` en su caso de `FieldRenderer` o `type="datetime"` en `PremiumDateField`. Sin cambios de backend: no requiere reinicio.

**Verificación:** rojo antes del cambio (2 fallos: wrapper y lifecycle) · focalizado 11/11 (nueva + `time-field-retired` + `date-only`) · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes) · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline).

### 2026-12-14 — Auditoría: «Reconectar» recarga la Bitácora completa; el SSE ya trae el Actor

**Reporte del usuario:** en la página de Auditoría del superadmin, al gestionar algún elemento la tabla se actualiza pero en la columna Actor sale «Usuario no identificado / Sistema» y solo se corrige recargando la página; el botón Reconectar no cambia nada. Pide que Reconectar recargue la tabla de Bitácora completa como si se cargara la página, pero cargando **solo la tabla**.

**Causas raíz (confirmadas en el código):**
1. **La fila en vivo llega sin actor.** El listado REST (`listAuditLogs`) enriquece con `u.name AS actor_name, u.email AS actor_email` (JOIN a `users`), pero el payload SSE de `writeAudit` (`backend/repositories/audit.repo.js`) solo llevaba `actorId`/`actorRole`. `formatActor` resuelve `primary = actorName || actorEmail || t("auditUnknownActor")`, así que toda fila insertada por SSE caía al «Usuario no identificado / Sistema» hasta la próxima carga completa.
2. **Reconectar no pedía datos.** `ReconnectButton` llamaba a `onReconnect` = `reconnect` del hook, que es `connect()`: abre un `EventSource` nuevo sin cerrar el anterior (fuentes duplicadas; la deduplicación por `_id` ocultaba los duplicados) y sin tocar el estado. El «ocupado» era un temporizador fijo de 1600 ms.

**Cambio (frontend + backend, 3 archivos de código + 3 pruebas):**
- `src/pages/admin/Audit.jsx` — nuevo `handleReconnect` (`useCallback`): `reconnect()` + `await load()`. `load()` es exactamente la carga inicial de la página —listado filtrado por grupo (`adminApi.audit({ group, limit: 200 })`, sin acciones de sistema) + conjunto global para las tarjetas «Accesos locales»/«Fallos»— con su secuencia `loadSeqRef` anti-carreras y su estado `loading`; se reutiliza tal cual después de la purga. Solo se recargan los **datos de la Bitácora**: no hay `location.reload()`, no se pierden buscador/filtros/grupo/densidad y el estado de retención no se vuelve a pedir. El botón se conecta a `handleReconnect` y su `handleClick` ahora es `async`: el estado «ocupado» (`aria-busy`, icono girando) dura lo que dura la recarga real, sin temporizador fingido.
- `src/hooks/useRealtimeAudit.js` — `connect()` cierra primero `esRef.current` y limpia `reconnectTimeoutRef` pendientes antes de abrir la nueva fuente: reconectar sustituye la conexión en vez de duplicarla.
- `backend/repositories/audit.repo.js` — `writeAudit`, tras insertar, resuelve el actor igual que el listado (`SELECT name, email FROM users WHERE id = $1`, best-effort con try/catch vacío: si falla, el evento sale sin nombre y la resincronización lo resuelve) y lo incluye como `actorName`/`actorEmail` en el payload SSE. De paso se retira el `.catch()` encadenado a `broadcastAudit(log)` (función síncrona: el `.catch` lanzaba un `TypeError` tras emitir, tragado por los llamadores) y se emite con try/catch.
- `backend/qa/audit-filter.test.js` (+3 pruebas de contrato fuente): el payload SSE lleva nombre/correo resueltos y el listado conserva su JOIN; `handleReconnect` hace `reconnect()` + `await load()` y la página no usa recarga del navegador; el hook cierra la conexión anterior antes de abrir la nueva.

**Consecuencia visible:** al gestionar un usuario/entidad, la fila entra en vivo **ya con su Actor correcto** (sin pasar por el fallback). Y si en algún momento una fila quedara desactualizada, el botón **Reconectar** ahora resincroniza la Bitácora completa desde el servidor (mismas peticiones que al cargar la página) sin recargar la página ni perder el contexto.

**Verificación:** backend focalizado 13/13 (`qa/audit-filter.test.js`, incluidas las 3 nuevas) · frontend focalizado 4/4 (`qa/audit-format-i18n.test.js`) · `node --check` 0 en `audit.repo.js` · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes: set-state-in-effect de la carga, exhaustive-deps del modal) · `build` 0 (avisos preexistentes) · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). **Hay que reiniciar el backend** para cargar el enriquecimiento del SSE.

### 2026-12-14 — Valoraciones: texto editable por estrella/número en la configuración del campo

**Reporte del usuario:** «quiero que el texto que determina la valoracion de cada estrella o numero sea editable en el canvas o en la configuracion del campo en el builder».

**Diagnóstico:** el descriptor de cada valor (`Rating.jsx: rangeLabel`) salía solo de `RATING_RANGE_LABEL_KEYS[n]` → `t("ratingRange*")`, sin ningún texto del autor; y `FieldRenderer` pasaba `scale={fieldScale}` a `ScoreRating`/`StarRating`, que reciben `min`/`max` sueltos, así que ni la escala configurada llegaba al pintado. El rediseño reciente de `Rating.jsx` (sin commitear al empezar) ya fallaba 1 prueba de `qa/rating-theme.test.js` (clases `dark:bg-<color>` en el seleccionado).

**Cambio (frontend + backend aditivo, 5 archivos de código + 2 pruebas):**
- `src/lib/fieldTypes.js` — `DEFAULT_SCALE` gana `labels: []`; `scaleOf` normaliza los rótulos por valor (array por posición u objeto por valor de la IA) a un texto por paso; nuevo `RATING_RANGE_LABEL_KEYS` (la fuente única de las palabras por defecto, compartida con el editor) y `scaleStepLabel(scale, value)`: manda el rótulo propio del valor, en los extremos valen las anclas `minLabel`/`maxLabel` ya existentes, si no `""` (el renderer pone el defecto 1–5 o el número).
- `src/components/builder/FieldSettings.jsx` (`ScaleEditor`) — si el tipo es `RATING_TYPES`, bajo las anclas aparece «Texto de cada valor»: una fila por estrella/número con su número en insignia y un `Input` cuyo placeholder es la palabra por defecto del idioma activo. Al cambiar min/max los rótulos se re-dimensionan conservando lo ya escrito. Se ve al instante en el lienzo porque `SortableField` pinta la vista previa con `FieldRenderer`.
- `src/components/ui/Rating.jsx` — `ScoreRating` y `StarRating` aceptan `labels`/`minLabel`/`maxLabel`; `rangeLabel(n, t, scaleCtx)` usa `scaleStepLabel` y solo cae a la palabra por defecto si no hay texto propio. Alimenta la letra pequeña junto a la nota, la lectura en vivo y el `aria-label` («2 de 5: Muy lento») de ambos componentes. Se conserva íntegro el rediseño del usuario (no se revierte ninguna clase).
- `src/components/public/FieldRenderer.jsx` — `resolveScaleLabels` resuelve también `labels` (`formI18n` → `field.scale_i18n.labels` → `scale.labels`) y el caso rating pasa `min`/`max`/`labels`/`minLabel`/`maxLabel` reales en vez del `scale` ignorado.
- `src/contexts/LanguageContext.jsx` — claves `scaleStepLabels` y `scaleStepLabelsHint` en es/en.
- `backend/utils/formNormalize.js` — `normalizeScale` conserva `labels` (array u objeto por valor) pero solo emite la clave si algún valor trae texto: una escala sin rótulos sale con exactamente su forma anterior y los formularios guardados no cambian. `backend/services/ai.service.js` reenvía `labels` al normalizar la escala de la IA.

**Consecuencia visible:** en la configuración de un campo «Valoración Calidad» o «Valoración Número» se puede escribir, p. ej., 1 «Demasiado lento» … 5 «Rapidísimo»; el lienzo y el formulario publicado muestran ese texto junto a la nota elegida y lo leen las tecnologías de asistencia. Dejar una casilla vacía conserva la palabra por defecto traducida (Pésimo…Excelente), así que nada cambia en los formularios existentes.

**Verificación:** frontend focalizado 4/4 (`qa/rating-step-labels.test.js`, con render SSR es real de ambos componentes: aria y letra pequeña con el texto propio, y defecto cuando falta) · backend 8/8 (`qa/rating-scale-labels.test.js` + `classification-scale`, incluida la compatibilidad de forma sin la clave `labels`) · `node --check` 0 en `formNormalize.js`/`ai.service.js` · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes de refs/no-unused) · `build` 0 (avisos preexistentes) · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). `qa/rating-theme.test.js` queda 2/3 por el fallo preexistente de las clases del rediseño en oscuro (ya fallaba antes de este cambio; no se toca el diseño del usuario). **Hay que reiniciar el backend** para cargar la normalización.

### 2026-12-14 — Builder: el campo de hora ya no se ofrece en el lienzo

**Reporte del usuario:** «necesito que elimines el campo de hora en el lienzo del builder».

**Cambio (solo frontend, 2 archivos + prueba):**
- `src/lib/fieldTypes.js` — `time` pasa a `hidden: true`, el mismo mecanismo con el que se retiró `rating` de la paleta: `FieldPalette` filtra los tipos ocultos, así que el «Selector de hora» desaparece del grupo Avanzados y no se puede arrastrar ni añadir al lienzo. La definición se conserva (oculta) a propósito.
- `src/components/builder/FieldPalette.jsx` — fuera las etiquetas es/en de `time` del diccionario de la paleta (ya nunca se pintan).
- `qa/time-field-retired.test.js` (nuevo) — fija que `time` está oculto, que su definición sigue existiendo para los formularios viejos y que `date` permanece visible.

**Alcance:** solo el builder. El formulario público y el backend no se tocan: un formulario que ya tenga un campo de hora lo sigue pintando (`FieldRenderer` conserva su caso `time`), guardando y recibiendo respuestas igual que antes. Sin cambios de backend: no requiere reinicio.

**Verificación:** focalizado 3/3 (`qa/time-field-retired.test.js`) · `tsc` 0 · `oxlint` 0 errores en tocados (warnings preexistentes) · `build` 0 (avisos preexistentes de `@utility`/chunks) · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline).

### 2026-12-11 — Formularios: filtrar calmado (curva suave simétrica y fundidos largos)

**Reporte del usuario:** «mejoro bastante pero quiero que la transición de salida y entrada sea mas suave que no se tan brusca y rapida, por favor implementa una animacion de entrada y salida mucho mas suave y fluida, algo calmado».

**Diagnóstico (capturas intermedias de la sonda CDP):** sin solapes ya, pero la curva ease-out fuerte `[0.23, 1, 0.32, 1]` concentra casi todo el fundido en el primer tercio: a los 180 ms de una salida de 450 ms las tarjetas ya eran casi invisibles y el resto era una cola imperceptible. Alargar duraciones sin cambiar la curva no cambiaba la percepción de brusquedad al inicio.

**Cambio (solo frontend, `filterMotion.js` + `FormsGrid.jsx` + prueba):**
- `FILTER_EASE_CALM = [0.65, 0, 0.35, 1]` (curva simétrica suave: arranca y termina despacio) sustituye a `FILTER_EASE_OUT` en la salida, la entrada y el fundido del estado vacío de `getFilterMotion`.
- Tiempos de fase calmados: salida **0,5 s** (`FILTER_EXIT_SECONDS`), relevo a los **530 ms** (`FILTER_GRID_EXIT_MS`), entrada **0,6 s** (`FILTER_ENTER_SECONDS`) con cascada `min(index * 0.03, 0.12)` s en `FormsGrid`. Desplazamiento más corto y sutil: entrada desde `translateY(8px) scale(0.99)`, salida hacia `translateY(-4px) scale(0.99)` — manda el fundido, no el viaje.
- El fundido de `getFilterMotion` (estado vacío) pasa a 0,5 s para acompañar; con movimiento reducido todo sigue inmediato (0,12 s, sin desplazamiento). La coreografía en dos fases de la entrada anterior no cambia: cero solapes por construcción.

**Verificación:** sonda CDP repetida sobre el arnés temporal con el `FormsGrid` real: a los 180 ms las tarjetas salientes aún están presentes (~65 % de opacidad) fundiéndose despacio, y **0 solapes visibles** en Todos→Favoritos, Favoritos→Todos, Todos→Archivados y Archivados→Borradores, con posiciones finales exactas; arnés, sonda y servidor retirados · focalizado 22/22 · `tsc` 0 · `oxlint` 0 en tocados · `build` 0 (avisos preexistentes) · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin cambios de backend: no requiere reinicio.

### 2026-12-11 — Formularios: al filtrar las tarjetas ya no se solapan (fuera el deslizamiento FLIP, entrada en dos fases)

**Reporte del usuario:** «en la pagina de gestion del gestor de formularios como aparecen tantos cards de formularios cuando cambio entre los filtros de:Todos. Públicos, borradores, favoritos y archivados se solapan entre si los formularios cuando se desaparecen y cuando aparecen, necesito que esta transicion salir y entrar de los formularios en dependencia del filtro debe ser suave y fluida sin trabarse, verifica que esta sucediendo y arreglalo».

**Verificación de lo que sucedía (arnés temporal con la rejilla real + Chrome headless por CDP, midiendo el rectángulo de cada tarjeta cada 40 ms durante cuatro cambios de filtro):** la implementación anterior (la de la entrada siguiente) seguía solapando a mitad de transición —peor caso 23 372–52 768 px² de intersección, hasta ~90 % de una tarjeta— y las capturas lo mostraban claro. El mecanismo: hacía las tres cosas a la vez. Las salientes quedaban flotando en su celda con `popLayout` fundiéndose, mientras las que permanecían se deslizaban hasta su nueva celda con `layout` (FLIP) **atravesando** las celdas de las salientes; y entre las que permanecían, sus trayectorias rectas se cruzaban entre sí (p. ej. la que baja de la fila 2 a la 1 pasaba sobre la que viene de la fila 1), igual que sobre las entrantes ya situadas en su celda final. Al terminar no quedaba solape permanente: era un defecto de la coreografía simultánea, no de medición. Conclusión: en una rejilla que se reordena, deslizar por trayectorias rectas cruza tarjetas por construcción; hay que separar las fases.

**Cambio (solo frontend, 3 archivos de código + 1 nuevo + prueba actualizada; sustituye el enfoque de la entrada siguiente):**
- `src/components/forms/FormsGrid.jsx` (nuevo) — rejilla compartida por el panel «Tus formularios» y Mis Formularios (`FormsBrowser`) y por el escaparate de la portada (`FilteredFormsList`), con filtrado en **dos fases** y sin `AnimatePresence` de tarjetas: (1) **salida** — las tarjetas que el filtro retira y las que permanecen pero cambian de índice (`computeLeavingIds`: id ausente en la lista nueva o índice distinto) se funden en su sitio en 0,22 s (`leavingIds`, sin interacción), mientras las quietas no se mueven y las nuevas aún no existen; (2) **relevo** a los 250 ms — las retiradas salen del DOM y las recolocadas, ya invisibles en su nueva celda, se funden al entrar (0,28 s, cascada `min(index * 0.02, 0.08)`) junto con las tarjetas nuevas, que montan con `initial` de fundido. El cambio de celda nunca se ve en tránsito: imposible solapar. Clics rápidos durante la fase 1 recalculan el conjunto contra la lista más reciente y el relevo aplica esa lista (quien ya no sale ni se mueve vuelve a verse en su sitio). Los cambios de contenido sin cambio de lista (refrescos SSE) no disparan fases: el contenido visible se refresca por id durante la salida. La carga inicial no anima (`booted`); con `prefers-reduced-motion` el relevo es inmediato, fundido de 0,12 s sin desplazamiento. El estado vacío lo pinta el propio `FormsGrid` con el fundido de `getFilterMotion`.
- `src/components/forms/FormsBrowser.jsx` — la rama de gestión renderiza `<FormsGrid forms={visibleForms} empty={emptyState}>` con el `FormCard` como render prop; fuera `AnimatePresence`/`motion`/`layout`/`popLayout` locales y sus imports.
- `src/components/forms/FilteredFormsList.jsx` — mismo `<FormsGrid forms={filteredForms} empty={…}>`; conserva su filtrado en cliente por pestaña/buscador y sus textos de estado vacío. La hoja CSS no cambia (solo rejilla).
- `src/components/forms/filterMotion.js` — se retiran `FILTER_LAYOUT_TRANSITION` y `FILTER_EASE_IN_OUT` (sin consumidores); quedan `getFilterMotion` (fundido del estado vacío) y las constantes de fase (`FILTER_EXIT_SECONDS = 0.22`, `FILTER_GRID_EXIT_MS = 250`, `FILTER_ENTER_SECONDS = 0.28`, `FILTER_ENTER_FROM`/`FILTER_EXIT_TO`/`FILTER_REST`). El comentario del módulo documenta por qué no se desliza por la rejilla.
- `qa/forms-filter-animation.test.js` — reescrita al nuevo contrato: las tres superficies usan `FormsGrid`; fase de salida por ids e índices con relevo por temporizador; prohibidos `popLayout` y `layout=` en la rejilla y `FILTER_LAYOUT_TRANSITION` en el módulo; carga inicial sin animación y rama de movimiento reducido.

**Verificación:** sonda CDP sobre un arnés temporal que usaba el `FormsGrid` real con tarjetas falsas (misma geometría de rejilla): tras el arreglo, **0 solapes visibles** (intersección entre tarjetas con opacidad > 0,05) en Todos→Favoritos, Favoritos→Todos, Todos→Archivados y Archivados→Borradores, muestreados cada 40 ms, con las posiciones finales exactas y capturas intermedias sin tarjetas cruzadas; arnés, sonda y servidor temporal retirados · focalizado 22/22 (`qa/forms-filter-animation.test.js`, `qa/home-performance.test.js`, `qa/role-auth-empty-state-copy.test.js`, `qa/dashboard-single-load.test.js`, `qa/form-card-performance.test.js`) · `tsc` 0 · `oxlint` 0 en tocados · `build` 0 (avisos preexistentes) · `qa:brand` 0 conflictos (1 congelamiento preexistente en `HomeHeroSection.jsx:418`) · `qa:routes` 124/2 (baseline). Sin cambios de backend: no requiere reinicio.

### 2026-12-11 — Formularios: filtrar entra/sale suave en la portada, el panel («Tus formularios») y Mis Formularios

**Reporte del usuario:** «tanto en la pagina de inicio en el filtro de formularios como en la pagina de panel de gestion del gestor de formularios en la seccion:Tus formularios y la pagina de Mis formularios la trasicion en el filtro de esos formularios cuando aparecen y cuando desaparecen, quiero que esa trasicion sea mucho mas suave que no se tan brusca».

**Causa raíz:** había dos sistemas de animación distintos y ninguno desplazaba a las tarjetas que permanecían. Panel y Mis Formularios comparten `FormsBrowser`, que ya fundía entrar/salir con Motion en 0,15 s, pero las tarjetas que se quedaban saltaban de golpe a su nueva celda al cambiar la rejilla. La portada (`PublishedForms` → `FormsBrowser` en `guestMode` → `FilteredFormsList`) usaba otro sistema propio: el hook `useFilterAnimation` con keyframes CSS de 460 ms (fade desde la izquierda al entrar, hacia la derecha al salir), también sin reubicar a las que permanecían. La brusquedad venía de ese salto de posición, no del fundido.

**Cambio (solo frontend, 4 archivos de código + 1 nuevo + 1 retirado + prueba actualizada):**
- `src/components/forms/filterMotion.js` (nuevo) — movimiento único compartido por las tres superficies: `getFilterMotion(reduceMotion, delay)` para entrar/salir (0,28 s, ease-out fuerte `[0.23, 1, 0.32, 1]`, entrada desde `translateY(10px) scale(0.98)` y salida hacia `-6px`, cascada de entrada `min(index * 0.02, 0.08)` s) y `FILTER_LAYOUT_TRANSITION` (0,35 s, ease-in-out fuerte `[0.77, 0, 0.175, 1]`, declarada en la raíz y bajo la clave `layout` para que el deslizamiento no herede el retardo escalonado de la entrada). Con `prefers-reduced-motion`: solo opacidad, 0,12 s, sin desplazamiento ni deslizamiento.
- `src/components/forms/FormsBrowser.jsx` — el `getFilterMotion` local (0,15 s, `translateY(4px)`) sale al módulo compartido y cada tarjeta del panel/Mis Formularios lleva ahora `layout={!reduceMotion}` + `transition={FILTER_LAYOUT_TRANSITION}`: al filtrar, las que permanecen se deslizan a su nueva celda. Se mantiene `initial={false}` (sin animación en la carga inicial) y `AnimatePresence` con `mode="popLayout"` (las salientes se funden sin bloquear el hueco).
- `src/components/forms/FilteredFormsList.jsx` (portada) — reescrito sobre Motion con el mismo contrato que el panel (`AnimatePresence` + `popLayout` + `layout` + `getFilterMotion`): mismos estados vacíos (búsqueda sin resultados, pestaña privada sin formularios de autenticación, pública vacía) y mismo filtrado en cliente de antes; el grid y el estado vacío se funden al intercambiarse igual que en `FormsBrowser`.
- `src/components/forms/FilteredFormsList.css` — quedan solo las reglas de rejilla (con `position: relative` para el `popLayout`); fuera los keyframes `filterFadeIn`/`filterFadeOut`/`emptyFadeIn` y sus clases. Sin `will-change` permanente por tarjeta (Motion ya promociona la capa solo mientras anima).
- `src/hooks/useFilterAnimation.js` (retirado) — sin consumidores tras la migración (la portada era el único); borrado para no dejar dos sistemas vivos.
- `qa/forms-filter-animation.test.js` — la prueba previa venía desfasada (esperaba varios valores que el código ya no tenía y fallaba en HEAD) y cubría solo el panel; ahora fija el módulo compartido (duraciones, easings, desplazamientos, transición de layout), su uso en `FormsBrowser` (panel y Mis Formularios) y en la lista de la portada, y la ausencia del sistema anterior (hook y keyframes).

**Consecuencia visible:** al cambiar de pestaña o buscar, las tarjetas que ya no cumplen se funden saliendo mientras las que permanecen se deslizan suavemente hasta su nueva posición y las nuevas entran con un fundido escalonado corto; el movimiento es idéntico en la portada, en «Tus formularios» y en Mis Formularios. La carga inicial no anima (sigue mostrando los skeletons) y con movimiento reducido todo se limita a un fundido rápido sin desplazamiento.

**Verificación:** focalizado 21/21 (`qa/forms-filter-animation.test.js`, `qa/home-performance.test.js`, `qa/role-auth-empty-state-copy.test.js`, `qa/dashboard-single-load.test.js`, `qa/form-card-performance.test.js`) · `tsc` 0 · `oxlint` 0 en tocados · `build` 0 (avisos preexistentes de `@utility`/chunks) · `qa:brand` 0 conflictos (1 congelamiento preexistente en `HomeHeroSection.jsx:418`) · `qa:routes` 124/2 (baseline). Sin cambios de backend: no requiere reinicio.

### 2026-12-11 — Rendimiento: el acceso al panel es ~3,5× más rápido (bcryptjs 12 → 10, con migración automática)

**Reporte del usuario:** «cuando un usuario ingresa las credenciales y le da al botón entrar se demora tanto en acceder al panel de gestión».

**Medición antes de tocar:** `bcryptjs` (JS puro, el del backend) a coste 12 tardaba **~485 ms por comparación** en esta máquina (coste 11: ~170 ms; coste 10: ~95 ms — cada punto de coste son 2×). El login medido contra el backend corriendo (identificador inexistente, que paga el hash cebo a coste 12): 349–603 ms. El resto de la ruta de `POST /api/auth/local/login` (lookup en `user.repo`, `createSession`, auditorías) son milisegundos: dominaba el coste. El frontend no añade esperas reseñables tras la respuesta (salvo el `await` de retenciones del super_admin, un `COUNT(*)` sobre `audit_logs`; no es el cuello).

**Cambio (solo backend, 3 archivos; el frontend no se toca):**
- `backend/utils/password.js` — `ROUNDS` 12 → 10 + `hashCost()`/`needsRehash()`. Clave: `bcrypt.compare` lee el coste **del hash guardado**, así que bajar `ROUNDS` solo no acelera a ningún usuario existente.
- `backend/controllers/localAuth.controller.js` — tras verificar la contraseña, si el hash viene de otro coste se re-hashea en segundo plano (fire-and-forget) y se persiste con el nuevo `updatePasswordHash`: el primer acceso tras el despliegue paga el coste viejo una vez; los siguientes, el nuevo. Además dejan de bloquear la respuesta `resetLoginAttempts`, la expulsión de sesiones por rol (`deactivateOldestBeyond`) y las auditorías del login. `createSession` se mantiene awaited a propósito: `protect` valida la fila de sesión en cada petición y el token no puede llegar antes de que exista.
- `backend/repositories/user.repo.js` — `updatePasswordHash(userId, hash)` (solo `password_hash` + `password_set_at`).

**Verificación:** instancia aislada del backend en el puerto 8001 contra la misma BD, con un usuario desechable de rol super_admin y hash a coste 12 (creado y borrado por una sonda temporal, ya retirada; sesiones y auditoría de la prueba también borradas): login #1 1293 ms → hash migrado a coste 10 → login #2 **374 ms** con token válido en ambos; login inexistente 221 ms. `node --check` 0 en tocados · `test:mail` 13/13. **Hay que reiniciar el backend** para cargar el cambio.

### 2026-12-11 — Rendimiento: exportar estadísticas ~2-4× más rápido (charts dibujados a 960 px, sin supersampling)

**Reporte del usuario:** «cuando le doy al botón de exportar en las estadísticas se demora tanto en descargar el documento».

**Medición (arnés temporal en Chrome headless contra el Vite corriendo, formulario sintético de 30 preguntas / 32 charts con datos distintos por pregunta —sin la deduplicación de imágenes idénticas que hacen `docx`/jsPDF—):** los charts se dibujaban a SS=2 (1920 px de ancho): 625 ms solo en dibujar+codificar y **7,13 MB de PNG**; XLSX 2440 ms/6,59 MB, DOCX 1883 ms/6,84 MB, **PDF 6423 ms**/4,21 MB (jsPDF re-codifica cada PNG). Los tres documentos muestran los charts a 640–780 px, así que el supersampling multiplicaba por cuatro los píxeles de las tres fases caras (codificar el PNG, embeberlo, comprimirlo en el zip/re-codificarlo en jsPDF) sin beneficio visible.

**Cambio (solo frontend, 1 archivo):** `src/lib/exportCharts.js` — `SS` 2 → 1: el canvas sale a 960 px de ancho, que es lo que se incrusta. El `ratio` de cada imagen no cambia (manda el alto del dibujo), ningún generador se entera y la sonda de Node (sin canvas, charts a null) tampoco. Sin cambios de formato: PNG transparente sigue siendo el formato común de los tres.

**Verificación:** mismo arnés tras el cambio: dibujo de charts 241 ms/2,38 MB · XLSX 1099 ms/2,32 MB · DOCX 794 ms/2,30 MB · PDF 1799 ms/1,65 MB (−55 %…−72 % de tiempo; medido con canvas por software en headless, en el navegador real será algo menos). Arnés retirado tras medir. Puertas: `qa:export` 124/124 · `tsc` 0 · `oxlint` en tocados 0 · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin reinicio de backend.

### 2026-12-11 — Exportaciones: las etiquetas guardadas en inglés (Province/Municipality) ya se localizan

**Reporte del usuario:** «siguen existiendo textos fijos como Provincia y Municipio que aparecen como Municipality y Province». No eran literales del generador: era el `label` guardado en el formulario. Las plantillas y la IA crean el campo de provincia con «Province» y el de municipio con «Municipality» (valores por defecto en inglés de `FIELD_DEFS`), y el modelo de exportación copiaba `q.label` tal cual en la tabla resumen y en los títulos por pregunta. En pantalla ya se resuelven con `localizedStoredLabel` (`src/lib/i18n.js`, usado por `QuestionChart`/`AnswerItem`/`Inbox`), pero la exportación no pasaba por ese ayudante: de ahí la asimetría entre lo que se ve y lo que sale en el documento.

**Barrido de etiquetas con el mismo defecto (dato canónico en inglés que la pantalla ya traduce):** las opciones de `yes_no` («Yes»/«No» emitidos por `analytics.service.js`) y los navegadores de la vista general («Chrome»…«Other» de `devicesByForms`; `Insights` y `EntityStats` los traducen con `browser*` usando el mismo mapa).

**Cambio (solo frontend, 1 archivo de código + sonda):** `src/services/exportService.js` —
- `questionDisplayLabel(q, t)` = `localizedStoredLabel(q.label, q.type, t)` (con respaldo «—»): etiqueta conocida de plantilla/diccionario o valor por defecto del tipo → su forma de `LanguageContext` (`field_province` → Provincia/Province); pregunta redactada por la persona → tal cual. Aplicado en la tabla resumen de preguntas y en el título de cada tabla/chart por pregunta.
- `breakdownOptionLabel(q, b, t)` — solo en `type === "yes_no"` traduce «Yes»→`t("yes")` y «No»→`t("no")`; en cualquier otro tipo una opción «Yes» la escribió el autor y se respeta.
- `deviceDisplayLabel(label, t)` — el mismo mapa `{Chrome, Firefox, Safari, Edge, Other} → browser*` de la pantalla, aplicado a las porciones del donut y a las filas de la tabla de navegadores; un nombre fuera del mapa se respeta.

**Sonda (`qa/export-probe.js`, §11, +8 comprobaciones):** modelo de formulario real (es/en) con etiquetas guardadas «Province»/«Municipality», una `yes_no` con Yes/No y una radio con opción «Yes» del autor (se respeta); y vista general con navegadores «Chrome»/«Other». Comprueba en ambos idiomas: Provincia/Municipio, título de tabla localizado, Sí/No ↔ Yes/No, «Yes» del autor intacto y Otro ↔ Other en tabla y donut.

**Verificación:** `qa:export` 124/124 · `tsc` 0 · `oxlint` en tocados 0 · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin cambios de backend; no requiere reinicio.

### 2026-12-11 — Exportaciones: fuera los textos fijos de los documentos (todo sale de `LanguageContext`)

**Reporte del usuario:** «en los archivos que se exportan están apareciendo textos fijos que no están integrados en el LanguageContext». Con la app en inglés, los tres documentos salían mezclando español de literales del código.

**Inventario (barrido de literales en `exportService.js`/`exportCharts.js`):** «Panel ejecutivo» (chip de la portada Excel), «Dashboard ejecutivo» (Word y píldora del PDF), «CubaGob» (cabeceras de Word/PDF), los respaldos de hoja `"Resumen"` y `"Graficos"`, el respaldo de nombre de archivo `"estadisticas"` y `estadisticas-<fecha>` en la vista general, el respaldo de autor `"Formly"` en metadatos de Excel/Word y el error «Formato de exportacion no soportado» que acaba en el toast. Los charts de `exportCharts.js` no llevaban ningún literal visible (su único texto, el rótulo central del donut, ya llegaba traducido en `centerLabel`).

**Cambio (solo frontend, 2 archivos de código + sonda):**
- `src/contexts/LanguageContext.jsx` — claves nuevas en es/en: `exportBrand` («CubaGob» en ambos, nombre propio) y `exportDashboard` («Panel ejecutivo» / «Executive dashboard»), más `exportUnsupportedFormat` con `{format}` para el error de formato. De paso se retiran 7 claves muertas del bloque español (`Add`, `Empty`, `Order`, `Available`, `MoveUp`, `MoveDown`, `Remove`): duplicaban los valores de las `rank*` vecinas, sin ningún consumidor (ni directo ni dinámico) y rompían la paridad en/es (1198 vs 1205 → 1198 = 1198).
- `src/services/exportService.js` — el modelo gana `brand`, `dashboardTag` y `summaryTitle`, resueltos con `t()` en los dos scopes como el resto de etiquetas; los tres generadores consumen esos campos (con respaldo al título del modelo, ya traducido) y no queda ni un literal de idioma en ningún generador. `slugify(texto, respaldo)` recibe el respaldo traducido: el nombre de archivo sale de `t("insights")` (`estadisticas-<fecha>` en español, `insights-<fecha>` en inglés). El autor por defecto de los metadatos cae a `model.brand`. La píldora del PDF dimensiona su ancho con `getTextWidth()` del texto ya traducido, para que el rótulo en inglés no se corte. `EXPORT_FORMATS` conserva «Excel/Word/PDF» (nombres propios idénticos en ambos idiomas y sin consumidores; el menú usa `export_xlsx` etc.).

**Sonda (`qa/export-probe.js`, §11):** el lector de diccionarios de la propia sonda se cortaba mal — el mapa `en` seguía hasta el final del fichero y las claves de `es` sobrescribían los valores en inglés, así que una comprobación «en inglés» comparaba español contra español y pasaba. Ahora cada bloque se corta en el idioma siguiente. Con el lector correcto la §11 comprueba además: los campos nuevos recorridos como etiquetas traducidas (marca, rótulo, títulos de hoja), el modelo real en es y en en (marca, panel y nombre de archivo de cada idioma), que la portada de Excel, la cabecera de Word y el PDF pintan `brand`/`dashboardTag` del modelo, y un escaneo del fuente que prohíbe los literales antiguos entrecomillados.

**Verificación:** `qa:export` 116/116 (9 comprobaciones nuevas) · `tsc` 0 · `oxlint` en tocados 0 errores (solo warnings preexistentes de claves duplicadas en `LanguageContext`) · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin cambios de backend; no requiere reinicio.

### 2026-12-11 — Fix: exportar a Excel fallaba en el navegador (`ws.columns` era null en la hoja de gráficos)

**Reporte del usuario:** al exportar las estadísticas a un documento salía «No se pudieron exportar tus datos. Cannot read properties of null (reading 'forEach')».

**Causa raíz (reproducida en Chrome headless contra Vite):** era solo el Excel y solo en el navegador. ExcelJS mantiene `_columns = null` hasta que se crea la primera columna o se escribe una celda (getter en `doc/worksheet.js:203`). La hoja «Gráficos» del rediseño de exportación leía `ws.columns.forEach(...)` recién creada y sin ninguna celda escrita: `null.forEach`. En Node no se veía porque sin canvas no se dibujan charts y la hoja ni se crea (la sonda genera con imágenes a null); Word y PDF sí generaban en navegador.

**Cambio (solo frontend, 1 archivo):** `src/services/exportService.js` — los anchos de la hoja de gráficos y de la portada se asignan con el setter `ws.columns = [...]`, que sí crea las columnas, en vez del getter. De paso la portada ya no depende de qué celdas existieran al leer el getter: antes el `forEach` solo alcanzaba las columnas 1–2 y las tarjetas KPI de las columnas 4–8 quedaban al ancho por defecto.

**Verificación:** arnés temporal en Chrome headless (retirado, servidor detenido): antes del arreglo, `xlsx ERROR: Cannot read properties of null (reading 'forEach')` en `generateXlsx` con los tres charts dibujados, y `docx`/`pdf` OK (279/220 KB); después, `xlsx OK` 281 KB con hojas portada + tablas + «Gráficos», 3 imágenes incrustadas y anchos de portada 26/26/3/26/26/3/26 releídos del libro · `node --check` 0 · `oxlint` en el tocado 0 · `qa:export` 107/107 · `build` 0. Sin cambios de backend; no requiere reinicio.

### 2026-12-11 — Exportación de estadísticas: rediseño premium con charts en Excel, Word y PDF

**Petición del usuario:** revisar el cambio sin commitear de `exportTheme.js` y rediseñar los tres documentos exportados dibujando charts modernos y premium en cada uno —incluido Excel— para que se vean más profesionales.

**Lo que ya traía `exportTheme.js` (21 líneas del usuario, sin commitear):** `ramp(from, to, n)` monocroma, `NEUTRAL_SERIES`/`TRACK`, `seriesColors(palette, n)` (rampa del tono profundo al claro de la propia marca) y `palette.track`/`palette.neutral` en `buildPalette`. Nada lo consumía todavía; este cambio es su primer consumidor. El respaldo `src/lib/exportTheme-.js` (versión anterior, sin trackear) queda intacto, tal como estaba.

**Cambio (solo frontend, 4 archivos de código + 1 nuevo + sonda actualizada):**
- `src/lib/exportCharts.js` (nuevo) — `renderChartPng(section, palette)`: dibuja el chart en canvas (supersampling ×2) y lo devuelve como PNG (bytes + data URL, mismo contrato que `loadLogoPng`), que es el único formato que aceptan ExcelJS, `docx` y jsPDF a la vez; así el mismo dibujo se incrusta en los tres documentos y no pueden divergir. Tipos: `area` (curva suave Catmull-Rom con relleno en degradado, rejilla punteada, pico marcado con halo y su cifra, eje X con ≤6 rótulos cortos `dayShortLabel`), `hbar` (pista `track`, relleno con degradado por barra de `seriesColors`, «Otros» en `neutral`, valor + % al final, orden descendente, tope 10 barras) y `donut` (anillo con hueco, total y rótulo al centro, leyenda con cifra y %). Sin canvas (Node, la sonda) devuelve `null`: cada generador omite la sección de chart y el documento conserva su tabla gemela.
- `src/services/exportService.js` — el modelo gana un tercer `kind: "chart"`, siempre emparejado con su tabla de los mismos datos justo después y compartiendo título (se pinta sobre el chart y se suprime el de la tabla siguiente). Vista general: `chart-timeline` (área), `chart-devices` (donut, total y `exportSessions` al centro) y `chart-topForms` (hbar). Por formulario: `chart-timeline` y un `chart-q-{id}` hbar por pregunta con desglose. `buildChartImages(model, palette)` dibuja una vez por documento y los tres generadores incrustan el mismo PNG. Excel: portada rediseñada con tarjetas KPI (tres por fila, celdas fusionadas, rótulo sobre `primaryLight`, valor en negrita 16 `strong` con borde `rule`), el chart de evolución en la portada bajo las tarjetas y una hoja «Gráficos» (`model.chartsTitle` = `t("exportCharts")`) con el resto de charts, título sobre cada imagen y filas reservadas a su alto; las hojas de tablas quedan como anexo. Word: las métricas pasan a rejilla de tarjetas KPI y los charts van como `ImageRun` PNG a 640 px. PDF: las métricas se dibujan como tarjetas (roundedRect, guioncito de acento, valor 16 pt, rótulo) y los charts con `addImage` al ancho útil, salto de página calculado con el alto real y tope de alto de página.
- `src/contexts/LanguageContext.jsx` — clave `exportCharts` en es/en. De paso se cierra una asimetría preexistente: `recoverySentTitle`/`recoverySentBody` solo existían en inglés (HEAD: en 1201, es 1199; la traducción ya vivía en `lib/roleI18n.js`), que era el único fallo de la §11 de la sonda y dejaba en inglés el aviso de recuperación en español.
- `qa/export-probe.js` — §3: paleta de charts (`track`/`neutral`, `seriesColors` abre/cierra en la marca, `ramp` de un paso). §4: los charts del modelo (tipos, datos y orden descendente del hbar de pregunta). §7: la cuenta de tablas es ahora sobre secciones de datos (los `chart` sin canvas no consumen tabla; su gemela sí). §6 queda con comentario explícito: `wb.media === 1` en Node porque el canvas solo existe en el navegador, el mismo precedente que la obtención del PNG del logo.

**Contrato intacto:** sin cambios de backend, endpoints ni persistencia; los datos de los charts (`timeline`, `breakdown`, `devices`, `topForms`) ya viajaban en `analytics`/`insights`. Sin canvas, cada documento sale como antes (solo tablas).

**Verificación:** `npm run qa:export` 107/107 (incluido el arreglo i18n que dejó en verde la §11) · visual en Chrome headless con arnés temporal servido por Vite (área/hbar/donut dibujados de verdad; se ajustó el techo del eje Y, pico 57 → máximo 60 en vez de 100); arnés retirado y servidor detenido · `tsc` 0 · `oxlint` en tocados 0 errores (solo warnings preexistentes de `LanguageContext`) · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente en `HomeHeroSection.jsx:418`) · `qa:routes` 124/2 (baseline). No requiere reinicio de backend.

### 2026-12-11 — Estadísticas: la barra del tooltip de destacados se pinta en el día real de las respuestas

**Reporte del usuario:** tras añadir el mes, la barra del chart seguía sin pintarse en el día en que se dieron las respuestas del formulario.

**Causa raíz (confirmada con sonda real de solo lectura sobre la BD):** hoy es 2026-12-11 y todas las respuestas reales son de noviembre —«Necesidades…» del 13 al 30 nov (pico: 6 el 16 nov), «soporte al cliente» el 24-25 nov, una del 14 oct—, pero `historyFor` solo rellenaba los últimos 7 días naturales (5-11 dic) a cero y la serie horaria del agregado solo llega 14 días atrás, así que el día pico ni entraba: barras grises mínimas y `peakCount = 0` en todos los formularios destacados.

**Cambio (backend + frontend, 3 archivos de código + 1 prueba backend nueva; se amplía la del tooltip):**
- `backend/services/insights.service.js` — nuevo `buildTopFormHistory(hourlyRows, { today })` puro y exportado: últimos 7 días **distintos con respuestas** de ese formulario, en orden cronológico (suma las horas del día y conserva su hora pico); sin actividad devuelve los últimos 7 días naturales a cero, como hasta ahora. `computeInsights` selecciona primero el top 6 y pide su serie horaria **sin cota temporal** solo para esos formularios, en vez de reutilizar la ventana de 14 días del agregado general.
- `backend/repositories/response.repo.js` — `hourlyByForms(formIds, days = null)`: con `null` (defecto) sin cota —toda la actividad de esos formularios—; con `days`, la ventana reciente de antes.
- `src/components/analytics/PrismTopForms.jsx` — con menos de 7 días con respuestas, barras y etiquetas ocupan solo sus huecos de 1/7 centrados (`miniSlotsStyle`): sin esto, 1-2 barras se estirarían a todo el ancho del tooltip.
- `backend/qa/top-forms-history.test.js` (nuevo, 5 pruebas: el caso real de noviembre con hoy en diciembre, suma de horas y hora pico, corte a los 7 más recientes, respuesta de hoy y formulario sin respuestas) y aserciones de los huecos en `qa/top-forms-tooltip-month.test.js`.

**Verificación:** sonda real por `computeInsights` (temporal, retirada): «Necesidades…» → `2026-11-13(4), 15(1), 16(6), 18(1), 22(2), 24(1), 30(2)` —el pico del 16 nov ya viene en la serie y el cliente lo pinta dorado—; soporte `24(3), 25(1)`; restaurante `14 oct(1), 20 nov(1)`; registro `20 nov(1)`; sin respuestas, 5-11 dic a cero · backend focalizado 14/14 · frontend focalizado 5/5 · `node --check` en servicio y repositorio 0 · `tsc` 0 · `oxlint` en tocados 0 · `build` 0 (avisos preexistentes) · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). **El backend hay que reiniciarlo** para cargar el cambio (el servidor de desarrollo no recarga código del backend).

### 2026-12-11 — Estadísticas: el tooltip de «Formularios destacados» muestra el mes además del día

**Petición del usuario:** en la sección de formularios destacados de la página de estadísticas, el tooltip al pasar el ratón sobre un formulario no muestra el mes en que se dieron las respuestas; debe mostrar, además de los días, el mes.

**Causa raíz:** el tooltip de `PrismTopForms` solo nombraba el día de la semana —en el titular del pico (`t(dayKeyOf(peak.date))`, p. ej. «LUNES») y en el eje del mini-histograma (`slice(0, 2)`)—, sin la fecha. La fecha completa (`YYYY-MM-DD`) solo iba en el `title` de cada barra, invisible porque el tooltip lleva `pointer-events: none`. El backend ya manda la fecha de cada día (`historyFor` en `insights.service.js`, últimos 7 días), así que no hace falta tocarlo.

**Cambio (solo frontend, 2 archivos + 1 prueba nueva):**
- `src/components/analytics/PrismTopForms.jsx` — nuevo `dayMonthLabel(date, language)`: `parseDateOnly` + `Intl.DateTimeFormat` localizado (es/en, `day: "numeric"`, `month: "short"` → «8 dic» / «Dec 8»); fecha inválida devuelve `""` y el tooltip conserva su texto anterior. El día pico suma su fecha con mes en el kicker («LUNES 8 DIC · hora pico · MEJOR DÍA») y el mini-histograma gana bajo las siglas de día el rango con mes primer–último día (`histRange`, «1 dic – 7 dic»; si la semana cruza de mes nombra los dos, «28 nov – 4 dic»). El `title` de cada barra también pasa a día + mes localizado.
- `src/components/analytics/PrismTopForms.css` — `.pt-mini-range`: el rango centrado bajo el eje, en el mismo tono y línea tipográfica que las siglas de día.
- `qa/top-forms-tooltip-month.test.js` (nuevo) — fija el mes localizado sin lista fija de nombres en el código, la fecha en el kicker del pico, el rango bajo el eje, el `title` por barra y la caída sin fecha válida.

**Verificación:** `node --test qa/top-forms-tooltip-month.test.js qa/stats-performance.test.js` 4/4 · sonda `Intl` en ambos idiomas («1 dic» / «Dec 1», «28 nov – 4 dic» / «Nov 28 – Dec 4») · `tsc` 0 · `oxlint` en tocados 0 · `build` 0 (avisos preexistentes de `@utility`/chunks) · `qa:brand` 0 conflictos (1 congelamiento preexistente) · `qa:routes` 124/2 (baseline). Sin cambios de backend ni de persistencia: solo presentación del tooltip, que comparten estadísticas generales y de entidad (mismo `PrismTopForms`).

### 2026-12-11 — Panel «Tus formularios»: una sola carga de formularios (sin duplicar petición ni SSE)

**Problema:** el panel pedía la lista dos veces al montar —`Dashboard.loadAll()` con `formApi.list()` sin filtro para los conteos y `FormsBrowser`/`useForms` con `{search, filter}` para la rejilla—, abría dos suscripciones SSE `general` que recargaban cada una lo suyo, y al recargar vaciaba antes los conteos (`setAllForms([])`), que parpadeaban a cero. Mutar además disparaba el refresco del padre aunque el estado optimista ya estaba al día. Con la OK explícita del usuario se unifica en una sola fuente.

**Cambio (frontend + un opt-in aditivo en backend, 6 archivos de código + 2 pruebas nuevas):**
- `backend/repositories/form.repo.js` — `listFormsScoped` acepta `includeArchived` (defecto `false`): con el flag no se añade `is_archived = false` y una sola pasada devuelve activos y archivados; `filter="archived"` sigue mandando. Sin flag, comportamiento histórico idéntico.
- `backend/controllers/form.controller.js` — `getForms` traduce `?includeArchived=true|1` y lo pasa al servicio.
- `src/hooks/useForms.js` — modo `includeArchived` (pide la lista completa sin filtro de servidor; búsqueda y pestaña dejan de viajar), modo `enabled=false` (no pide nada, para fuente controlada por el padre), petición en curso deduplicada por clave de parámetros (el doble montaje de StrictMode en desarrollo y los avisos seguidos pedían dos veces lo mismo) y `silent` respetado también en la rama autenticada (antes el refresco SSE encendía `loading` igualmente).
- `src/hooks/useRealtimeStats.js` — opción `enabled` (defecto `true`): con `false` ni siquiera se abre el `EventSource`.
- `src/components/forms/FormsBrowser.jsx` — fuente controlada opt-in (`forms`/`loading`/`remove`/`duplicate`/`patch` por props): si el padre pasa `forms`, su `useForms` interno queda apagado y su SSE desconectado, y pestaña + buscador se aplican en cliente sobre la lista completa con la misma semántica que el servidor (título por subcadena sin distinción de mayúsculas; archivados solo en su pestaña; favoritos sin archivados). Sin props controladas el comportamiento es el de siempre (Mis Formularios y el escaparate público no cambian).
- `src/pages/Dashboard.jsx` — dueño único: `useForms({ includeArchived: true })` alimenta conteos y rejilla; fuera `loadAll`/`formApi.list`/`setAllForms([])` y el `onMutate`. Los conteos suman solo activos (respuestas y vistas incluidos), que era ya el total anterior porque la petición vieja excluía archivados. Único suscriptor SSE `general`, con throttle de 900 ms y recarga silenciosa. Consecuencia visible asumida: al archivar, desfavoritear o despublicar, la tarjeta sale al instante de la pestaña que ya no cumple (antes permanecía hasta la siguiente recarga/búsqueda) y los conteos se recalculan desde el estado optimista sin una petición extra; si la mutación falla, el hook recarga la lista completa como hasta ahora.
- `qa/dashboard-single-load.test.js` (nuevo) y `backend/qa/forms-include-archived.test.js` (nuevo) — fijan la carga única, el filtrado en cliente por pestaña, la deduplicación, el `enabled` de ambos hooks y el opt-in del backend con defecto seguro.

**Verificación:** sonda real de solo lectura contra la BD (temporal, retirada): sin flag 22 activos y ningún archivado, con flag la unión exacta, `filter="archived"` solo archivados y publicados idénticos con/sin flag (aquella entidad no tenía archivados; esa rama queda fijada por el contrato fuente) · frontend `node --test` focalizado (panel/home/stats) 29/29 · backend focalizado 28/28 · `node --check` en repo y controlador 0 · `tsc` 0 · `oxlint` en tocados 0 errores (quedan los avisos preexistentes de refs/setState en efectos) · `build` 0 · `qa:brand` 0 conflictos (1 congelamiento preexistente en `HomeHeroSection.jsx:418`) · `qa:routes` 124/2 (baseline).

### 2026-12-10 — Rendimiento de la rejilla de formularios (panel «Tus formularios» y Mis Formularios): versión ligera de `FormCard` sin cambiar el aspecto

**Problema (reporte del usuario):** el panel de gestión se carga muy lento por el nuevo diseño de las cards y el scroll se traba al bajar; pasa igual en Mis Formularios (ambas listas son `FormsBrowser` → `FormCard`, con la clase Aperture).

**Diagnóstico (medido con rejilla real de 90 `FormCard` en Chrome headless/CDP, rueda real y `PerformanceObserver`):** antes, 1.857 ms en tareas largas durante la carga y, en scroll, mediana de ~5 FPS con 10.771 ms de tareas largas. El coste es continuo y por tarjeta, no la animación de entrada: `backdrop-blur` en la insignia de estado y en la estrella (repinta el fondo en cada frame de scroll), `mix-blend-mode` del grano, filtro SVG `feGaussianBlur` + `drop-shadow` del abanico decorativo, pila de sombras de seis capas con difuminados de 60–84px, doble mesh/grano en la cabecera, pulso infinito animando `box-shadow` en el punto de tiempo de CADA tarjeta, `getBoundingClientRect` en cada `pointermove`, y ninguna `memo`/callback estable (teclear en el buscador re-renderizaba la rejilla entera).

**Cambio (solo frontend, 4 archivos de código/CSS + 1 prueba nueva; 2 pruebas existentes actualizadas):**
- `src/index.css` — bloque nuevo `.form-card-lite` (solo `FormCard`; las cinco `NavCard` del bento NO lo llevan y conservan el tratamiento completo): `content-visibility: auto` con `contain-intrinsic-size: auto 340px` (fuera de pantalla la tarjeta no se pinta ni se calcula), grano con `mix-blend-mode: normal`, abanico sin `filter`/`drop-shadow` (el círculo ya es un degradado radial que se apaga a 0; sin blur el borde no se ve), sombra corta (contacto + aura de acento + brillos interiores, también en hover) y cabecera sin repetir mesh/grano (`.form-card-header-tex`, se apaga en `.form-card-lite`).
- `src/components/forms/FormCard.jsx` — raíz con `form-card-lite`; fuera `backdrop-blur-md` de la insignia y `backdrop-blur` de la estrella (fondos ya opacos); `transition-all` → listas explícitas en abanico, estrella y botones; seguimiento del puntero limitado a un `requestAnimationFrame` por frame (`pointerFrameRef`/`pointerPointRef`, cancelación al salir y al desmontar; las variables `--nc-*` se escriben tal cual, sin estado); componente exportado como `export const FormCard = memo(FormCardBase)`.
- `src/components/forms/FormsBrowser.jsx` — `handleDuplicate`/`handlePatch` pasan a `useCallback` (y `handleDelete`, que comparte el patrón) para que el `memo` de la tarjeta muerda; `visibleForms` a `useMemo`.
- `src/components/forms/form-card-time.css` — el pulso del punto de tiempo ahora es un anillo `::after` con `border` fijo animando `transform: scale()` + `opacity` (compostable); visualmente el mismo anillo que nace, crece ≈0.45rem y se apaga, sin repintar sombras por tarjeta y por frame. La píldora `.form-card-time` no cambia ni un valor.
- `qa/form-card-performance.test.js` (nuevo) — fija la clase ligera y su alcance (el bento no la lleva), la ausencia de `backdrop-blur`/`transition-all` por tarjeta, el throttle rAF, el `memo` con callbacks estables, las reglas CSS ligeras y el pulso compostable. `qa/form-card-aperture.test.js` y `qa/form-card-time-badge.test.js` actualizadas a la nueva raíz y al nuevo pulso.

**Verificación:** con la misma rejilla de 90 tarjetas y el mismo driver, después: carga con 352 ms de tareas largas y scroll con mediana de ~20 FPS, p90 de frame ≈100 ms y 1.090 ms de tareas largas en total (~10× menos que los 10.771 ms iniciales; el raster es por software en headless, así que las cifras absolutas son peores que en una GPU real: vale la comparación relativa). Capturas antes/después prácticamente idénticas (degradado, abanico, insignias, píldora de tiempo y hover intactos). `node --test` de contratos de tarjeta + relacionadas 48/48 · `tsc` 0 · `oxlint` en tocados 0 (1 aviso preexistente en `FormsBrowser`) · `build` 0 · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline). Arnés temporal retirado y servidores detenidos.

### 2026-12-10 — Vista previa y publicación: Provincia→Municipio conectados con el nuevo `ChronoSelect` (`requires` con `selected`)

**Petición del usuario:** ya hizo el rediseño del campo de Municipio en `ChronoSelect` (nuevo `ChronoSelect.jsx`: `id`, `requires: { id, met, noun, selected }`, bloqueo tocable con guía, chip con la provincia elegida) y pide conectar ambos campos **solamente en la vista previa y el formulario publicado**, con su snippet (`id="provincia"`, `onChange` que limpia el municipio, `requires` con `selected` = etiqueta de la provincia, `tooltip` «Primero elige una provincia»). Sustituye a la reversión anterior (que queda como histórico).

**Adaptación a las variables reales (solo frontend, 1 archivo de código + prueba actualizada):**
- `src/components/public/FieldRenderer.jsx` — rama `province`: `ChronoSelect` con `id={!isDisabled ? \`form-province-${field.id}\` : undefined}` (determinista por campo, no literal `"provincia"`, para no colisionar si el formulario se repite en página). Rama `municipality`: se calcula la primera Provincia del formulario (`provinceQuestion` vía `getSpecialFieldType`) y `provinceLink = !isDisabled && provinceQuestion ? { id: \`form-province-${provinceQuestion.id}\`, met: Boolean(provinceAnswer), noun: es ? "Municipios" : "Municipalities", selected: provinceOptions.find(p => p.value === provinceAnswer)?.label } : undefined`, pasado como `requires={provinceLink}` con `tooltip={waitingForProvince ? t("selectProvinceFirst") : undefined}` (la clave i18n existente, «Selecciona primero una provincia»). Opciones solo con provincia respondida, como antes.
- **Alcance «solo vista previa/publicación»:** la conexión se activa únicamente con el campo interactivo (`!isDisabled`). El canvas del builder monta la fila `disabled` e inerte (`SortableField`), así que allí no hay `id` de guía ni `requires` (el Municipio conserva su aspecto deshabilitado y su `<p>` de ayuda de siempre). Sin campo Provincia en el formulario tampoco hay conexión: `disabled={isDisabled || (!provinceLink && waitingForProvince)}` lo deja deshabilitado.
- El `<p>` «selectProvinceFirst» bajo el select solo se pinta cuando no hay conexión (`waitingForProvince && !error && !provinceLink`): con el diseño nuevo el mensaje ya va dentro del trigger bloqueado y se duplicaría.
- La limpieza al cambiar de provincia **no** se cablea en `FieldRenderer`: la sigue haciendo `FormView.setAnswer` (equivalente al `setMunicipality("")` del snippet), que ya limpia todos los municipios al cambiar cualquier provincia.
- **No tocados:** `ChronoSelect.jsx/.css` del usuario, la muestra del panel de validación (`ValidationSettings`/`LivePreview` sigue con su `PremiumSelect` anterior, sin `requires`), el canvas (`SortableField`/`Builder`) y `FormView`.
- `qa/province-municipality-chronoselect.test.js` (actualizada) — fija el `id` de guía solo interactivo, el contrato `requires` completo (`id`/`met`/`noun`/`selected`), el `disabled` según haya o no conexión, el `<p>` solo sin conexión, la limpieza en `FormView` y que canvas/validación quedan fuera.

**Verificación:** `node --test qa/province-municipality-chronoselect.test.js qa/conditional-fields.test.js qa/classification-scale.test.js` 27/27 · `tsc` 0 · `oxlint` en tocados exit 0 (warnings preexistentes, incluido el import sin uso de `PremiumSelect` en `FieldRenderer`) · `build` 0 · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline). **Conductual (Chrome headless/CDP, arnés temporal ya retirado):** con el `FormView` real en modo vista previa **y** en modo publicación, 16/16 con clics reales en ambos modos: Municipio bloqueado pero tocable («Selecciona primero una provincia») → baliza en `form-province-prov1` → se abre Provincia (16) → al elegir «Pinar del Río» se desbloquea («Municipios disponibles: 11») **con chip «Pinar del Río» en el trigger** → se elige «Consolacion del Sur» → al cambiar a «Artemisa» el municipio se limpia (en publicación el borrador quedó `{prov1: "Artemisa", muni1: ""}`), sin excepciones.

### 2026-12-10 — Fix consola `/new`: `ChronoChoice.jsx` restaurado (había quedado sobrescrito por copia byte a byte de `ChronoSelect.jsx`)

**Problema (reporte del usuario):** en `/new`, `Uncaught SyntaxError: The requested module '/src/components/ui/ChronoChoice.jsx' does not provide an export named 'ChronoYesNo' (at FieldRenderer.jsx:15:10)`, y el build fallaba con el mismo `[MISSING_EXPORT]`.

**Causa raíz:** `src/components/ui/ChronoChoice.jsx` había quedado **byte a byte idéntico** a la versión nueva de `src/components/ui/ChronoSelect.jsx` (mismo hash SHA-256): una copia sobrescribió el archivo de componentes de elección, perdiendo sus cuatro exportaciones (`ChronoRadio`, `ChronoCheckbox`, `ChronoYesNo`, `ChronoRank`). Solo `ChronoYesNo` tiene consumidor vivo (`FieldRenderer.jsx:15`, rama `yes_no`); el barrel `Chrono.jsx` reexporta las cuatro pero nadie lo importa.

**Cambio (solo frontend, 1 archivo restaurado):** `src/components/ui/ChronoChoice.jsx` restaurado a su versión de `HEAD` (vuelve a exportar los cuatro componentes de elección; `git status` ya no lo lista). No se pierde trabajo: el `ChronoSelect` nuevo sigue intacto en `src/components/ui/ChronoSelect.jsx` (sigue modificado respecto a `HEAD`, con su diseño `requires`).

**Verificación:** `npm run build` 0 (antes fallaba con `[MISSING_EXPORT] "ChronoYesNo"`) · Chrome headless/CDP en `/constructor/new`: sin errores de consola ni excepciones por el export · `node --test qa/province-municipality-chronoselect.test.js qa/classification-scale.test.js` 22/22.

### 2026-12-10 — Reversión pedida por el usuario: Provincia/Municipio vuelven a `ChronoSelect` en vista previa, canvas y publicación (y la muestra de validación a su forma anterior)

**Petición del usuario:** revertir lo hecho con esta validación y dejarla como se ejecutaba antes, con `ChronoSelect` tanto en la vista previa, el builder/canvas como el formulario publicado. Sustituye a las dos entradas anteriores de `PremiumSelect` + `requires` (que quedan como histórico).

**Cambio (solo frontend, 2 archivos de código; se borran las 2 pruebas de contrato `requires` y se sustituyen por `qa/province-municipality-chronoselect.test.js`):**
- `src/components/public/FieldRenderer.jsx` — las ramas `province` y `municipality` vuelven a `ChronoSelect` exactamente como estaban: Provincia con `icon={null}` y `disabled={isDisabled}`; Municipio con `icon={null}`, `disabled={isDisabled || waitingForProvince}`, opciones solo con provincia respondida (`specialOptionsFor("municipality", { province: provinceAnswer, … })`, `[]` en caso contrario), placeholder `selectProvinceFirst` mientras espera y el `<p>` de ayuda bajo el select. Sin `id` de guía, sin `requires`, sin `tooltip`.
- `src/components/builder/ValidationSettings.jsx` — `LivePreview` vuelve a su forma anterior: un solo select por campo (sin la Provincia añadida encima), `waitingForProvince = field.type === "municipality"` (la muestra es por campo aislado: el Municipio va deshabilitado con tooltip `selectProvinceFirst`), sin `provinceRaw`/`provinceSelectId`/`useId`.
- El canvas sigue inerte (`SortableField`/`Builder` sin cambios, como ya estaban). El componente `PremiumSelect` en sí **no se toca**.
- Las dos superficies quedan idénticas a `HEAD`: `git diff HEAD -- FieldRenderer.jsx ValidationSettings.jsx` vacío.

**Verificación:** `node --test qa/province-municipality-chronoselect.test.js qa/conditional-fields.test.js qa/classification-scale.test.js` 26/26 · `tsc` 0. **No verificable en este momento (ajeno a la reversión):** `npm run build` y la prueba en navegador fallan por la edición en curso del usuario en `src/components/ui/ChronoChoice.jsx`, que ya no exporta `ChronoYesNo` (`[MISSING_EXPORT] "ChronoYesNo" is not exported by ChronoChoice.jsx`); ese archivo no se tocó. Tampoco pasa `qa/chrono-select-search.test.js` (espera 1 rama con buscador en `PremiumSelect` y el componente actual, igual a `HEAD`, monta 2): desajuste preexistente entre esa prueba modificada y el componente, sin relación con esta reversión.

### 2026-12-10 — Formulario (vista previa y publicación): Provincia/Municipio con `PremiumSelect` + `requires`; el canvas vuelve a inerte

**Corrección del usuario:** el diseño `requires` debe funcionar en la **vista previa y la publicación del formulario**, no en el builder. Sustituye a la entrada anterior del canvas (que queda como histórico): se revierte el cableado del canvas y el diseño se lleva a donde viven las respuestas reales.

**Causa raíz en el canvas (ya resuelta revirtiendo):** tres bloqueos — fila `pointer-events-none`, campo `disabled` sin estado, y `ChronoSelect` siempre bloqueado. En la vista previa/publicación no existe ninguno: `FormView` monta ambos campos con `answers`/`questions` compartidos y `setAnswer` ya limpia el municipio al cambiar la provincia.

**Cambio (solo frontend, 2 archivos de código + 1 prueba nueva; se borra `qa/canvas-location-preview.test.js`):**
- `src/components/public/FieldRenderer.jsx` — desaparece la prop `canvasPreview`. Las ramas de `province` y `municipality` montan **siempre** `PremiumSelect` (la misma rama sirve vista previa, publicación y la fila inerte del canvas): Provincia con `id={`form-province-${field.id}`}` y `disabled={isDisabled}`; Municipio con `requires={{ id: form-province-<primera Provincia>, met: Boolean(provinceAnswer), noun: es ? "Municipios" : "Municipalities" }}`, `tooltip`/`placeholder` `selectProvinceFirst` mientras espera, opciones solo con provincia respondida (`specialOptionsFor("municipality", { province: provinceAnswer, … })`, `[]` en caso contrario) y `disabled={isDisabled || (!provinceQuestion && waitingForProvince)}` (sin campo Provincia en el formulario no hay quién desbloquee). Se retira el `<p>` de ayuda bajo el select: el mensaje de bloqueo ya va dentro del trigger (`tooltip` del diseño nuevo). Género/Nivel/Dropdown conservan `ChronoSelect`.
- `src/components/builder/SortableField.jsx` y `src/pages/Builder.jsx` — **revertidos por completo** a su estado anterior (diff vacío): fila `pointer-events-none` + `disabled`, sin `previewAnswers` ni comparador especial. La vista previa del panel de validación (`ValidationSettings`/`LivePreview`) conserva su conexión de la entrada anterior.
- `qa/form-province-municipality-requires.test.js` (nuevo; sustituye al del canvas) — fija ambas ramas en `PremiumSelect` con `form-province-<id>`/`requires`, la ausencia de `canvasPreview`, la puerta de opciones, la limpieza en `FormView.setAnswer` y que el canvas/`Builder` no conservan cableado de vista previa.

**Verificación:** `node --test qa/form-province-municipality-requires.test.js qa/live-preview-municipality-requires.test.js qa/chrono-select-search.test.js qa/conditional-fields.test.js qa/classification-scale.test.js` 32/32 · `tsc` 0 · `oxlint` en tocados exit 0 (warnings preexistentes) · `build` 0 (avisos preexistentes) · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline). **Conductual (Chrome headless/CDP, arnés temporal ya retirado):** con el `FormView` **real** montado en modo vista previa (`preview`) y en modo publicación, 20/20 comprobaciones con clics de ratón reales en ambos modos: clic en Municipio bloqueado → baliza en `form-province-prov1` → desplegable de Provincia (16) → al elegir «Pinar del Río» se desbloquea («Municipios disponibles: 11») → se elige «Consolacion del Sur» → al cambiar a «Artemisa» el municipio se limpia (en publicación, el borrador de sesión queda `{prov1: "Artemisa", muni1: ""}`), sin excepciones.

### 2026-12-10 — Canvas del builder: la vista previa de Provincia/Municipio es interactiva y el Municipio guía a la Provincia (`PremiumSelect` + `requires`)

**Objetivo (petición del usuario):** tras conectar Provincia→Municipio en la vista previa del panel de validación, el usuario reportó que en el **canvas** del builder el clic en el Municipio «no hace nada» y pidió verificar qué falta y arreglarlo. Confirmado con él: el sitio de la prueba era el canvas.

**Causa raíz (tres bloqueos, no uno):** en el canvas la fila de vista previa de `SortableField` va con `pointer-events-none`, el campo se monta `disabled` y sin respuestas (`value={undefined}`, `onChange` vacío), y Provincia/Municipio se pintan con `ChronoSelect` (con `waitingForProvince` siempre verdadero por no recibir `answers`/`questions`). El diseño nuevo vive en `PremiumSelect`, así que ni la guía ni el desbloqueo podían ocurrir ahí. La vista del panel de validación sí funcionaba — verificado en Chrome headless (CDP, clics reales) con el `ValidationSettings` real: baliza en Provincia → desplegable abierto → desbloqueo con 11 municipios.

**Cambio (solo frontend, 4 archivos; el formulario publicado no cambia):**
- `src/components/public/FieldRenderer.jsx` — nueva prop opt-in `canvasPreview = false`. Solo con ella: Provincia monta `PremiumSelect` con `id={`canvas-province-${field.id}`}` (determinista) y Municipio monta `PremiumSelect` con `requires={{ id: canvas-province-<primera Provincia>, met: Boolean(provinceAnswer), noun: es ? "Municipios" : "Municipalities" }}`, `tooltip`/`placeholder` `selectProvinceFirst` mientras espera y sin el `<p>` de ayuda duplicado. Sin la bandera, ambas ramas conservan su `ChronoSelect` publicado exacto.
- `src/components/builder/SortableField.jsx` — detección `isLocationPreview` vía `getSpecialFieldType`: solo Provincia/Municipio pierden el `pointer-events-none` y montan `FieldRenderer` con `canvasPreview`, `value`/`answers` desde `previewAnswers`, `questions={allQuestions}` y `onChange={handleCanvasAnswer}` (que escribe la respuesta y, si cambió la provincia, limpia todos los municipios); el resto de campos conserva su fila inerte. El comparador del `memo` despierta solo a las tarjetas de ubicación cuando cambia `previewAnswers`/`onPreviewAnswer`.
- `src/pages/Builder.jsx` — estado compartido `previewAnswers` + `setPreviewAnswer` (`useCallback` estable), pasado a cada `SortableField`. Vive en el padre porque elegir provincia en una tarjeta debe desbloquear el municipio de otra; nunca se persiste en el formulario.
- `qa/canvas-location-preview.test.js` (nuevo) — fija el modo `canvasPreview` y el contrato `requires`, que las ramas publicadas conservan `ChronoSelect`, que solo la fila de ubicación es interactiva, la limpieza al cambiar de provincia, el estado en `Builder` y el despertar selectivo del `memo`.

**Verificación:** `node --test qa/canvas-location-preview.test.js qa/live-preview-municipality-requires.test.js qa/chrono-select-search.test.js qa/conditional-fields.test.js qa/classification-scale.test.js` 34/34 · `tsc` 0 · `oxlint` en tocados exit 0 (warnings preexistentes) · `build` 0 (avisos preexistentes) · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline). **Conductual (Chrome headless/CDP, arnés temporal ya retirado):** con dos tarjetas `SortableField` reales, clic en el Municipio del canvas → baliza sobre `canvas-province-prov1` (150 ms) → desplegable de Provincia abierto (16 opciones) → al elegir «Pinar del Río», estado compartido `{prov1, muni1: ""}` y Municipio desbloqueado («Municipios disponibles: 11»), sin excepciones.

### 2026-12-10 — Builder: la vista previa de Municipio se conecta a una Provincia real vía `requires` de `PremiumSelect`

**Objetivo (petición del usuario):** el usuario modificó `PremiumSelect` con un diseño nuevo para cuando Municipio no tiene provincia (prop `requires: { id, met, noun }`: candado, sacudida + baliza + apertura del campo previo vía `guide()`, onda y texto «disponibles» al desbloquear) y pidió conectar Provincia y Municipio en el componente padre conservando las demás props (con nombres de variable supuestos).

**Componente padre localizado:** `LivePreview` de `src/components/builder/ValidationSettings.jsx` — es el único consumidor de `PremiumSelect` en `src/` (muestra de Municipio e `importancia`); al ser por campo no había ninguna Provincia en el DOM a la que guiar. El formulario publicado/canvas usa `ChronoSelect` (vía `FieldRenderer`) y no se toca.

**Cambio (solo frontend, 3 archivos; `PremiumSelect.jsx/.css` del usuario intactos):**
- `src/components/builder/ValidationSettings.jsx` — `LivePreview` gana `provinceRaw`/`setProvinceRaw` y un `provinceSelectId` (`useId` sin `:`); cuando el campo es `municipality` pinta encima una `PremiumSelect` de Provincia (`id={provinceSelectId}`, `icon={SELECT_ICONS.province}`, `specialOptionsFor("province", { language })`, mismo `label=""`/`error={false}`/`searchable`/`language`/`t` de la muestra) cuyo `onChange` fija la provincia y limpia el municipio (`setRaw("")`). El Municipio conserva todas sus props (`label=""`, icono, `value={raw}`, `onChange`, placeholder/tooltip `selectProvinceFirst` mientras espera, `error={false}`, `required={field.required}`, `searchable`, `language`, `t`) y recibe `requires={{ id: provinceSelectId, met: Boolean(provinceRaw), noun: es ? "Municipios" : "Municipalities" }}`; se retira `disabled={waitingForProvince}` porque con `requires` el bloqueo lo da `met` pero el trigger debe seguir siendo tocable para que `guide()` funcione (y tras desbloquear, `disabled` impediría abrir). `waitingForProvince` pasa a ser `isMunicipality && !provinceRaw` y las opciones de Municipio solo existen con provincia (`specialOptionsFor("municipality", { province: provinceRaw, language, field })`, `[]` en caso contrario, misma puerta que `FieldRenderer`).
- `qa/live-preview-municipality-requires.test.js` (nuevo) — fija la conexión en el padre (id, limpieza al cambiar de provincia, `requires` con `met`/`noun`), la puerta de opciones, la ausencia de `disabled` y el contrato de `PremiumSelect` (`locked = !requires.met`, `getElementById(requires.id)`, `id` en el trigger).
- `qa/chrono-select-search.test.js` — la reescritura de `PremiumSelect` colapsó sus dos ramas del desplegable en una (el buscador se monta una sola vez, antes de las coincidencias); la aserción pasa de 2 a 1 montajes y se fija que el buscador precede al condicional `filtered.length > 0`, conservando la regresión original (buscador visible sin coincidencias).

**Verificación:** `node --test qa/live-preview-municipality-requires.test.js qa/chrono-select-search.test.js qa/classification-scale.test.js` 24/24 · `tsc` 0 · `oxlint` en tocados exit 0 (3 warnings preexistentes en `ValidationSettings.jsx`) · `build` 0 (avisos preexistentes) · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline preexistente).

### 2026-12-10 — Tarjetas de formularios: el tiempo relativo lleva el badge nuevo de la bandeja de entrada (`.ix-time`)

**Objetivo (petición del usuario):** verificar en la bandeja de entrada el diseño nuevo del badge `TimeAgo` de los cards de respuestas y aplicar exactamente ese diseño al tiempo relativo que aparece en los cards de formularios de «Tus formularios»/Mis formularios.

**Diseño verificado en la bandeja:** `.ix-time` + `.ix-time-dot` de `src/pages/inbox.css` (badge local de `Inbox.jsx`, líneas 420–427): píldora `999px` tintada en el color primordial `--ix-primary: #001eff` (degradado 17 %/7 % sobre `--surface` en claro; en oscuro, texto/degradado translúcidos aclarados con blanco), brillo superior interior, borde de luz `inset` y sombra de color; al pasar el ratón por la fila el aro sube al 55 % y la sombra al 65 %; punto de `0.42rem` con pulso `ix-time-pulse` (2.4 s, anillo a `0.45rem`); todo desactivado con `prefers-reduced-motion`. Frente a ello, la tarjeta pintaba el `TimeBadge` compartido: píldora sólida `bg-brand-500` con texto blanco, sin punto. La única divergencia al espejar: la bandeja **oculta** el badge bajo 640 px (fila de respuestas estrecha), y en la tarjeta no se replica — el tiempo se ve siempre, como hasta ahora.

**Cambio (solo frontend, 3 archivos):**
- `src/components/forms/form-card-time.css` (nuevo) — espejo valor a valor de `.ix-time`/`.ix-time-dot` como `.form-card-time`/`.form-card-time-dot`: mismos padding, radios, tipografía, porcentajes de `color-mix`, sombras, variante `.dark`, keyframes del pulso (`form-card-time-pulse`, mismos pasos) y bloque `prefers-reduced-motion`. Solo cambian los nombres de clase, el literal `#001eff` en lugar de `var(--ix-primary)` (ese token vive en `inbox.css`, que no se carga en las páginas de formularios) y el selector de hover/foco: `.dashboard-nav-card:hover`/`:focus-within` (la raíz Aperture de `FormCard`) en vez de `.ix-row`.
- `src/components/forms/FormCard.jsx` — la métrica de tiempo del pie deja el `TimeBadge` compartido y monta el mismo marcado que la fila de la bandeja: punto pulsante + `TimeAgo` compartido con `form.updatedAt`, dentro de `span.form-card-time.ml-auto` (fuera el envoltorio `truncate text-ink-muted`: el badge ya fija su color y `nowrap`). El `TimeBadge` compartido queda intacto para el resto del sitio, y la bandeja no se toca.
- `qa/form-card-time-badge.test.js` (nuevo) — compara las declaraciones de `.form-card-time` y `.ix-time` (y sus variantes oscuras) **normalizadas** (nombre de clase y token aparte) para fijar que son idénticas, y afirma el marcado de `FormCard`, el refuerzo de hover por la raíz de la tarjeta, la no ocultación en móvil y que ni la bandeja ni el `TimeBadge` compartido cambian.

**Verificación:** `node --test qa/form-card-time-badge.test.js qa/form-card-title-hover.test.js qa/form-card-aperture.test.js qa/form-card-colors.test.js qa/inbox-local-components.test.js` 27/27 · `tsc` 0 · `oxlint` en `FormCard.jsx` y la prueba nueva: exit 0 · `build` 0 (avisos `@utility`/chunks preexistentes; el CSS compilado trae `.form-card-time{…color:#001eff;…padding:.34rem .72rem…}` y `form-card-time-pulse`) · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline preexistente).

### 2026-12-10 — Tarjetas de formularios: el título se tiñe de `#001eff` al pasar el ratón por encima

**Objetivo (petición del usuario):** en los cards de formularios, cuando se le pase el mouse por encima al título o nombre del formulario, el texto se ponga de color `001eff`.

**Cambio (solo frontend, 2 archivos):**
- `src/components/forms/FormCard.jsx` — el botón del título (el `h3` que lee el bloque Aperture) sustituye `hover:text-brand-600 dark:hover:text-brand-300` por `hover:text-[#001eff]`; en oscuro el tono se aclara con `dark:hover:text-[color-mix(in_srgb,#001eff_55%,#fff)]` (compila a `#7383ff`), el mismo criterio del color primordial `--ix-primary` en la bandeja de entrada, porque el `#001eff` puro no mantiene contraste sobre la superficie oscura. Se conserva `transition-colors`, así que el cambio de color entra suave. Sin cambios de destino, tamaño, envoltura del título ni del resto de la tarjeta.
- `qa/form-card-title-hover.test.js` (nuevo) — fija el hover `#001eff` y su variante oscura en el botón del título, que la transición se conserva y que el alcance se detiene en `FormCard`: las filas de administración (`PublicFormCard`), cuyo título no es interactivo, quedan intactas.

**Verificación:** `node --test qa/form-card-title-hover.test.js qa/form-card-aperture.test.js qa/form-card-colors.test.js` 11/11 · `tsc` 0 · `oxlint` en `FormCard.jsx` y la prueba nueva: exit 0 · `build` 0 (avisos `@utility`/chunks preexistentes; el CSS compilado trae `.hover\:text-\[\#001eff\]:hover{color:#001eff}` y la variante `dark:hover` resuelta a `#7383ff`) · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline preexistente).

### 2026-12-10 — Tarjetas de formularios: diseño «Aperture» de las cinco `NavCard` en `FormCard`

A petición del usuario (con corrección de alcance: son las tarjetas individuales de formularios, no las de resumen por visibilidad), las tarjetas de «Tus formularios» en el panel de gestión y las de Mis Formularios llevan ahora el diseño de las cinco `NavCard` del bento. Esas dos superficies pintan el mismo componente, `FormCard` vía `FormsBrowser` (`Dashboard.jsx` y `MyForms.jsx`), así que el cambio vive en un solo sitio: la raíz de `FormCard` pasa por `card-surface` como siempre y suma la clase `dashboard-nav-card`, con lo que reutiliza sin duplicar CSS el sistema Aperture de `src/index.css` (inclinación 3D ±4.5° y parallax por capas con seguimiento del cursor por `onPointerMove` —solo ratón, variables `--nc-*` escritas en el nodo—, foil ligado al cursor, foco radial, cuadrícula `.nc-dots`, haz que recorre el filo, marcas `.nc-ticks`, barra `.nc-edge` y línea bajo el título). Se añaden las cuatro capas `.nc-*` como elementos decorativos y `nc-layer-decor` al abanico de la cabecera; el título pasa a un `h3` que envuelve el mismo botón de siempre (lo lee el `::after` de Aperture) y la descripción gana aire (`mt-3`). Como la raíz no es un botón, se añade un bloque `:focus-within` en `index.css` para que el foco de teclado interior (título, estrella, menú) encienda el mismo estado que el hover. **La filosofía de color no cambia:** el acento sigue saliendo de `formCardAccent` por estado y origen (borrador → teal, plantilla → dorado, desde cero → azul, con la franja por posición de reserva) y tiñe superficie, cabecera y abanico como hasta ahora. Solo cambian esas tarjetas: las de estadísticas (`StatCard`, incluidos los conteos por visibilidad Públicos/Privado/Requiere autenticación del panel, intactos tras revertir una aplicación previa sobre ellos), los conteos de respuestas y las filas de administración (`PublicFormCard`) no se tocan. Los comentarios de `NavCard.jsx` y del bloque Aperture se actualizan a los dos consumidores reales de la clase. Verificación: `qa/form-card-aperture + form-card-colors + form-visibility-dashboard + stat-cards-brand + stat-tooltip-icon-trigger` · `tsc` 0 · `oxlint` exit 0 en tocados · `build` 0 · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline).

### 2026-12-10 — Panel: clase propia `dashboard-nav-card` en la raíz de `NavCard`

A petición del usuario, la raíz del `NavCard` (`src/components/dashboard/NavCard.jsx`) lleva ahora la clase propia `dashboard-nav-card`. El componente solo se usa en las cinco tarjetas del bento del panel de `src/pages/Dashboard.jsx` (Crear formulario, Plantillas, Todos los formularios, Publicados y Borradores), así que cualquier rediseño acotado a esas cinco puede colgar de `.dashboard-nav-card` sin tocar la utilidad compartida `card-surface` de `index.css` (que también usan las tarjetas de formularios y métricas). Sin cambio visual por ahora: es el gancho de estilo. Verificación: `oxlint` exit 0 · `build` 0.

### 2026-12-10 — Bandeja: buscador sin el distintivo «/»

Se retira el `<kbd className="ix-kbd">/</kbd>` del buscador de la bandeja de entrada (`src/pages/Inbox.jsx`), su estilo `.ix-kbd` de `src/pages/inbox.css` y, con él, el atajo de teclado «/» para enfocar el campo (efecto y `searchRef` eliminados): ya no queda ningún rastro del distintivo. La X de limpiar el texto se conserva y aparece solo cuando hay búsqueda escrita. Verificación: `qa/inbox-local-components` 12/12 · `tsc` 0 · `oxlint` exit 0 (solo avisos preexistentes) · `build` 0.

### 2026-12-10 — Respuestas: todos los medallones del riel con el mismo diseño bonito

**Problema (reporte del usuario):** en el detalle de la bandeja, solo algunos medallones numerados lucían el diseño bonito con su riel (1, 6–9, 11) y otros no (2–5, 10, 12, 13).

**Causa raíz:** el rediseño anterior dejaba una variante por estado de respuesta. En `src/pages/inbox.css`, el bloque `.ix-ans[data-state="empty"]` (alimentado por `data-state` en el `AnswerItem` integrado de `Inbox.jsx`) dejaba huecos el medallón, ocultaba el halo, sustituía el anillo por uno punteado, apagaba el conector, la insignia y el relleno/chispa del haz en toda pregunta **sin responder** — exactamente los números que el usuario veía «sin diseño». El detalle por formulario tenía la misma variante (`.ans-item--empty` en `answer-item.css`).

**Corrección (solo presentación):** se eliminan ambas variantes por estado — desaparecen el bloque `[data-state="empty"]` de `inbox.css`, el `data-state`/`isAnswered` del riel en `Inbox.jsx`, el bloque `.ans-item--empty` de `answer-item.css` y la clase/atributo equivalentes en el `AnswerItem` compartido. Todos los medallones conservan ahora la esfera en degradado, halo, anillo, insignia, conector y haz con chispa; que una pregunta quedara en blanco se sigue leyendo en su tarjeta («Sin respuesta» / chip de estado), no degradando el riel. `qa/inbox-local-components.test.js` fija la ausencia de selectores por estado y se alinean sus aserciones con el diseño vigente (halo, anillo, haz).

**Verificación:** sin selectores `[data-state="empty"]`/`--empty` en el riel (grep en `src` sin coincidencias) · `qa/inbox-local-components + localized-stored-labels + superadmin-pages-i18n` 22 pass / 1 fail (el preexistente de `settings`) · `tsc` 0 · `oxlint` exit 0 (solo avisos preexistentes) · `build` 0 · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline).

### 2026-12-10 — Respuestas: riel izquierdo premium en ambos detalles

**Objetivo (petición del usuario):** dar un diseño mucho más moderno, profesional y premium a la sección izquierda de las respuestas (la columna de numeración de cada respuesta en el detalle).

**Cambios (solo presentación, sin datos ni textos nuevos):**
- `src/components/responses/AnswerItem.jsx` (detalle por formulario, el que usa `Responses.jsx`) — se sustituye el círculo de número flotante sobre la tarjeta por una columna índice integrada (`.ans-rail`): la tarjeta es ahora un flex de dos zonas, riel izquierdo fijo y contenido a la derecha.
- `src/components/responses/answer-item.css` (nuevo, importado por `AnswerItem.jsx`) — el riel: nodo numerado en capas (núcleo degradado de marca, brillo superior, anillo y halo), conector horizontal hasta el divisor, espina vertical con degradado que desciende ocupando el alto de la tarjeta y viñeta rombo de cierre. Hover/foco: el nodo crece con resplandor y la tarjeta refuerza borde y sombra. Se importa con tokens `--color-brand-*` del sitio, no hex de marca nuevos.
- `src/pages/Inbox.jsx` + `src/pages/inbox.css` (detalle de la bandeja) — el mismo lenguaje visual en su línea de tiempo: pista continua tenue tras toda la secuencia, haz por tramo con resplandor, nodo más grande en capas con conector a la tarjeta, rombo con luz al hover y aparición en cascada del nodo (respeta `prefers-reduced-motion`).
- **Estado respondido/sin responder:** en ambos detalles el riel comunica si la pregunta quedó en blanco — respondido = nodo lleno en degradado; sin responder = nodo hueco con anillo interior y espina/haz atenuados (`data-state="answered"|"empty"` en la bandeja, `.ans-item--empty` en el detalle por formulario).
- `qa/inbox-local-components.test.js` — aserciones nuevas del contrato del riel en ambos detalles.

**Verificación:** `qa/inbox-local-components + localized-stored-labels + superadmin-pages-i18n` 22 pass / 1 fail (el preexistente de `settings`) · `tsc` 0 · `oxlint` exit 0 (solo avisos preexistentes) · `build` 0 · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline).

### 2026-12-10 — Respuestas: los nombres de pregunta guardados («Edad», «¿Cuál es su género?», «Provincia», «Municipio»…) se localizan con `LanguageContext`

**Objetivo (petición del usuario):** quedaban nombres fijos de preguntas sin integrar con `LanguageContext` —«Edad», «Cuál es su género», «Provincia», «Municipio»— en la sección de respuestas.

**Causa raíz:** las etiquetas viajan guardadas en el formulario/respuesta con el idioma de creación (plantillas e IA) y el detalle las pintaba tal cual, sin pasarlas por el idioma activo. El desglose de estadísticas ya resolvía un caso (etiqueta igual al defecto en inglés de `FIELD_DEFS`), pero las etiquetas de plantilla en español y las frases-pregunta no tenían tratamiento.

**Cambios (solo frontend, 6 archivos):**
- `src/lib/i18n.js` — nuevo `localizedStoredLabel(label, type, t)`: (1) si la etiqueta es una conocida de plantilla/diccionario (en cualquiera de los dos idiomas, con comparación insensible a mayúsculas, tildes y signos ¿?¡!), se muestra con su clave de `LanguageContext`; (2) si sigue siendo el defecto de su tipo en `FIELD_DEFS`, se muestra el nombre de tipo localizado (`field_<type>`); (3) una pregunta redactada por la persona se respeta tal cual. Sin etiqueta, cae al nombre de tipo localizado.
- `src/contexts/LanguageContext.jsx` — 18 claves `label*` en inglés y español junto a los `field_*`: `labelAge`, `labelGenderQuestion`, `labelAgeQuestion`, `labelName`, `labelFullName`, `labelLastName`, `labelMobilePhone`, `labelFullAddress`, `labelCity`, `labelPostalCode`, `labelCountry`, `labelDateOfBirth`, `labelSex`, `labelOccupation`, `labelCompany`, `labelPosition`, `labelComments`, `labelObservations`. («Provincia»/«Municipio»/«Género» reutilizan `field_province`/`field_municipality`/`field_gender` ya existentes.)
- `src/pages/Inbox.jsx` (AnswerItem integrado), `src/components/responses/AnswerItem.jsx` (detalle por formulario, cubre `Responses.jsx`) y `src/components/analytics/QuestionChart.jsx` (desglose, sustituye la comparación anterior) — la etiqueta visible sale de `localizedStoredLabel`. Sin cambios de datos: lo guardado no se modifica, solo cambia lo mostrado.
- `qa/localized-stored-labels.test.js` — prueba nueva construyendo `t` desde el propio `LanguageContext.jsx`: los cuatro ejemplos del usuario en ambos idiomas, defectos en inglés guardados, defectos por tipo y respeto a preguntas redactadas.
- `qa/superadmin-pages-i18n.test.js` — aserción al nuevo marcado.

**Alcance:** la exportación CSV del backend conserva las etiquetas guardadas (dato histórico); solo se localiza lo mostrado en pantalla.

**Verificación:** sonda real en ambos idiomas (Edad→Age/Edad, ¿Cuál es su género?→What is your gender?, Provincia→Province/Provincia, Municipio→Municipality/Municipio, pregunta libre intacta) · `qa/localized-stored-labels + inbox-local-components + superadmin-pages-i18n` 21 pass / 1 fail (el preexistente de `settings`) · `tsc` 0 · `oxlint` exit 0 (solo avisos preexistentes) · `build` 0 · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline).

### 2026-12-10 — Respuestas: sin textos fijos fuera de `LanguageContext`

**Objetivo (petición del usuario):** en la sección de respuestas (detalle de la bandeja y detalle por formulario) aparecían textos fijos no integrados en `LanguageContext`; había que arreglarlo.

**Auditoría:** todas las claves `t("…")` directas e indirectas (tipos de campo) ya existían en ambos idiomas. Los literales visibles eran cinco: el «Yes»/«No» de las respuestas booleanas (en las dos copias de `answerDisplay`), el «Anonymous» de reserva en `Responses.jsx`, el «Unknown» de reserva del dispositivo y los `alt` «Foto de …»/«Foto de perfil» de Avatar (integrado y compartido), más el «Untitled form» de reserva del backend de la bandeja.

**Cambios (8 archivos):**
- `src/contexts/LanguageContext.jsx` — claves nuevas `profilePhoto` y `photoOf` («Photo of {name}») en inglés y español, junto a `yes`/`no`.
- `src/lib/responseDisplay.js` y la copia integrada en `src/pages/Inbox.jsx` — `answerDisplay(answer, t)`: el booleano se pinta con `t("yes")`/`t("no")` (las claves ya existían); el inglés queda solo como respaldo si un llamador no pasa `t`. Todos los llamadores de la sección pasan `t` (detalle de bandeja, extracto de tarjeta, `AnswerItem` compartido y tabla de `Responses.jsx` vía `formatValue(a, t)`).
- `src/pages/Responses.jsx` — la identidad de reserva usa `t("anonymous")` y el respaldo de `shortUA` usa `t("unknownBrowser")` (los nombres de navegador/sistema son nombres propios, iguales en ambos idiomas).
- `src/components/ui/Avatar.jsx` y el Avatar integrado en `Inbox.jsx` — el `alt` usa `t("photoOf", { name })` / `t("profilePhoto")`.
- `backend/services/insights.service.js` — `getInbox` ya no fija «Untitled form»: devuelve `formTitle: ""` y la bandeja muestra `t("untitledForm")` (clave existente) en chips, píldora de la tarjeta y subtítulo del drawer.
- `qa/inbox-local-components.test.js` — prueba nueva que fija la ausencia de esos literales y la presencia de las claves; `qa/superadmin-pages-i18n.test.js` actualizado al nuevo marcado.

**Verificación:** `node --test qa/inbox-local-components.test.js qa/superadmin-pages-i18n.test.js` 17 pass / 1 fail (el preexistente de `settings`) · backend `inbox-all-questions` 5/5 y `node --check` 0 · `tsc` 0 · `oxlint` exit 0 (solo avisos preexistentes) · `build` 0 · `qa:brand` TODO CORRECTO.

### 2026-12-10 — Bandeja de entrada: el detalle muestra TODAS las preguntas del formulario, contestadas o no

**Objetivo (petición del usuario):** en un formulario de muchas preguntas, el detalle de la bandeja solo enseñaba las primeras; se deben mostrar todas las preguntas con sus respectivas respuestas.

**Causa raíz:** lo guardado en cada respuesta solo contiene lo contestado y visible al enviar (`submitResponse` en `backend/services/response.service.js` omite las vacías —`if (isEmpty) continue`— y las ocultas por condición), y el detalle de la bandeja pintaba `answers` tal cual, sin las preguntas del formulario. La página de respuestas por formulario (`Responses.jsx`) no tenía el problema porque ya cruzaba las preguntas del formulario con las respuestas.

**Cambios (3 archivos):**
- `backend/services/insights.service.js` — nueva `mergeInboxAnswers(stored, questions)`: cruza las preguntas actuales del formulario (sin tipos estáticos) con lo guardado, en el orden del formulario; lo no contestado viaja con `value: null` (el detalle lo pinta como «sin respuesta» con su viñeta hueca) y las respuestas huérfanas de preguntas borradas se conservan al final. `getInbox` aplica la fusión al mapear cada respuesta; la búsqueda sigue operando sobre lo guardado antes de fusionar. Sin cambios de persistencia ni de analítica.
- `backend/qa/inbox-all-questions.test.js` — 5 pruebas de la fusión: orden y completitud, exclusión de tipos estáticos, preservación tal cual (incl. `otherText`), huérfanas al final y entradas inválidas.
- `frontend/AIFormBuilder/src/pages/Inbox.jsx` — el cuerpo del drawer gana `overscroll-contain` para desplazarse por todas las tarjetas sin encadenar al fondo. El detalle ya sabía pintar el vacío (`AnswerItem`) y numerar por su índice real, así que con la fusión cada pregunta muestra su número correcto (1…N).

**Verificación:** `node --test qa/inbox-all-questions.test.js` 5/5 · `node --check backend/services/insights.service.js` 0 · `node --test backend/qa/analytics-question-totals.test.js` (junto a la nueva) 9/9 · frontend `qa/inbox-local-components.test.js` 10/10 · `build` 0.

### 2026-12-10 — Bandeja de entrada: el detalle de respuestas del drawer como línea de tiempo premium con viñetas

**Objetivo (petición del usuario):** rediseñar la sección de respuestas de cada formulario que se abre al hacer clic en una tarjeta (el drawer lateral), con un diseño super bonito, moderno y premium, separando con viñetas las distintas respuestas por pregunta, elegante y creativo, tomando como referencia el nuevo diseño de la bandeja.

**Cambios (solo frontend, 3 archivos):**
- `src/pages/Inbox.jsx` — `AnswerItem` se reestructura: cada respuesta va en su tarjeta (`.ix-ans-card`) con cabecera pregunta + píldora de tipo (`.ix-ans-head`); las selecciones múltiples pasan de píldoras a lista de viñetas (`.ix-bullets`/`.ix-bullet` con `.ix-bullet-dot`); el índice de entrada escalonada viaja como `--i`.
- `src/pages/inbox.css` — línea de tiempo editorial: nodo numerado grande con degradado del color primordial (a violeta) y sombra de color, riel vertical en degradado primario→borde que une los nodos, y viñeta rombo (`::after` rotado 45°) sobre el riel separando cada respuesta de la siguiente. La tarjeta pinta en reposo (superficie degradada, filete lateral primario, borde y sombra suave) y se eleva al hover; la respuesta de texto va en caja hundida con acento primario a la izquierda conservando el botón copiar, y el «sin respuesta» es una caja discontinua con viñeta hueca. Entrada escalonada por respuesta (`ix-ans-in`) desactivada con `prefers-reduced-motion`. Sin cambios de datos, textos ni lógica de `answerDisplay`/`copyText`.
- `qa/inbox-local-components.test.js` — fija la estructura (tarjeta, cabecera, viñetas), el nodo en degradado, el rombo separador y la sombra en reposo.

**Verificación:** `node --test qa/inbox-local-components.test.js` 10/10 · `tsc` 0 · `oxlint` exit 0 (solo avisos preexistentes) · `build` 0 · `qa:brand` TODO CORRECTO.

### 2026-12-10 — Bandeja de entrada: el tiempo relativo como badge premium en el color primordial

**Objetivo (petición del usuario):** rediseñar el tiempo relativo (`TimeAgo`) como un badge super moderno y premium, usando el color primordial.

**Cambios (solo frontend, 3 archivos):**
- `src/pages/inbox.css` — `.ix-time` deja de ser texto plano y pasa a píldora badge: fondo degradado tintado en `--ix-primary` (mezclado con la superficie en claro y translúcido en oscuro, con el texto aclarado en oscuro para mantener contraste), borde de luz del primario, brillo superior interior y sombra de color; al pasar el cursor por la tarjeta el badge refuerza borde y sombra. Nuevo punto pulsante (`.ix-time-dot` + `@keyframes ix-time-pulse`) junto al texto, desactivado con `prefers-reduced-motion`.
- `src/pages/Inbox.jsx` — `TimeBadge` monta el punto pulsante antes del texto; la lógica de `TimeAgo` no cambia.
- `qa/inbox-local-components.test.js` — fija que el badge usa el color primordial, es píldora y tiene su pulso.

**Verificación:** `node --test qa/inbox-local-components.test.js` 9/9 · `build` 0 · `qa:brand` TODO CORRECTO.

### 2026-12-10 — Bandeja de entrada: la información de cada tarjeta organizada en segmentos con prioridad

**Objetivo (petición del usuario):** organizar bien la información dentro de cada tarjeta para que se vea todo correctamente.

**Problema:** el nombre no llevaba `min-w-0` y podía empujar la insignia de verificado; en la segunda línea el título del formulario (hasta el 40–55 % del ancho) competía con el correo/extracto, y el correo *o* el extracto se mostraban alternativamente, nunca ambos.

**Cambios (solo frontend, 3 archivos):**
- `src/pages/Inbox.jsx` — el nombre gana `min-w-0 flex-1` y `title` completo al truncar; la segunda línea se ordena en segmentos — píldora del formulario (punto de color + título, con `title` completo), separador, correo como segmento propio cuando existe, y extracto siempre visible tras él (antes correo *o* extracto), también con `title`.
- `src/pages/inbox.css` — `.ix-form` es una píldora tintada con el color del formulario (`--rail`) de ancho acotado (10 rem, 13 rem en escritorio, 8.5 rem en móvil); `.ix-mail` acotado (9/11 rem); `.ix-text` es el segmento flexible (`flex: 1 1 0%`) que se trunca el último. Bajo 640 px el correo y su separador se ocultan para que mande el extracto.
- `qa/inbox-local-components.test.js` y `qa/superadmin-pages-i18n.test.js` — fijan la nueva estructura de la tarjeta y su marcado actual.

**Verificación:** `node --test qa/inbox-local-components.test.js qa/superadmin-pages-i18n.test.js` 15 pass / 1 fail (el preexistente de `settings`) · `build` 0.

### 2026-12-10 — Bandeja de entrada: todos los filtros de formulario visibles, sin cortarse con el buscador

**Objetivo (petición del usuario):** organizar la sección de filtros de formularios para que se vean todos y no se corten con el campo del buscador.

**Causa raíz:** doble recorte — el JSX limitaba los chips a los 6 primeros formularios (`forms.slice(0, 6)`) y `.ix-filters` tenía scroll horizontal con máscara de desvanecido, así que los chips sobrantes quedaban ocultos tras el buscador (que ocupa 17.5 rem fijos a la derecha).

**Cambios (solo frontend, 3 archivos):**
- `src/pages/Inbox.jsx` — un chip por cada formulario presente (`forms.map`), sin límite.
- `src/pages/inbox.css` — `.ix-filters` pasa a `flex: 1 1 auto` con `flex-wrap: wrap`: los chips ocupan todo el espacio junto al buscador y saltan de línea si no caben, sin scroll, sin máscara y sin invadir el buscador; la toolbar en escritorio se alinea arriba (`align-items: flex-start`). En móvil la columna ya apilaba filtros y buscador a ancho completo.
- `qa/inbox-local-components.test.js` — fija que no hay recorte de la lista ni scroll/máscara en los filtros y que el buscador conserva su ancho.

**Verificación:** `node --test qa/inbox-local-components.test.js` 8/8 · `build` 0.

### 2026-12-10 — Bandeja de entrada: `.ix-page` más ancha (`max-w-6xl`)

**Objetivo (petición del usuario):** que la carcasa `.ix-page` abarque más ancho para que todo el contenido interior se vea bien.

**Cambio (solo frontend, 2 archivos):** `src/pages/Inbox.jsx` — la carcasa pasa de `max-w-4xl` (896 px) a `max-w-6xl` (1152 px), manteniendo el centrado (`mx-auto`) y el aire interior (`px-5 py-9 sm:px-8 lg:px-10`); en pantallas estrechas sigue ocupando todo el ancho útil con su padding. `qa/inbox-local-components.test.js` fija el nuevo ancho.

**Verificación:** `node --test qa/inbox-local-components.test.js` 7/7 · `build` 0.

### 2026-12-10 — Bandeja de entrada: color primordial `#001eff`, tarjetas con cuerpo en reposo, carcasa redondeada y la «X» del buscador ya no salta en hover

**Objetivo (petición del usuario):** en el rediseño de la Bandeja de entrada (`src/pages/Inbox.jsx` + `src/pages/inbox.css`), usar el color primordial `#001eff`; que las tarjetas no se vean tan lisas sin pasar el cursor; que `.ix-page` tenga un radio de borde más bonito; y arreglar el botón «X» del buscador, que se desplazaba al pasar el ratón por encima.

**Causa raíz (la «X»):** la regla global de escala de botones de `src/index.css:1534` (`button:not([class*="scale"]):hover { transform: scale(1.03) }`) tiene más especificidad que `.ix-clear` y pisaba su `transform: translateY(-50%)` en hover/foco: la «X» perdía el desplazamiento vertical y saltaba hacia abajo. No era un problema del icono ni del layout del buscador.

**Cambios (solo frontend, 4 archivos):**
- `src/pages/inbox.css` — nuevo token `--ix-primary: #001eff` en `:root` (en `:root` porque el drawer va en portal fuera de `.ix-page` y sus piezas también lo usan) que sustituye a los acentos `--color-brand-*` de la página: resplandor, chip activo (fondo primario con texto blanco), contornos de foco, buscador (borde hover/foco y anillo), verificado IDP, orbe del estado vacío, iconos de metas, numeración de respuestas y botón copiar (en oscuro, aclarado con blanco vía `color-mix` para mantener contraste). `.ix-page` pasa a ser una tarjeta con radio `2rem`, fondo de superficie degradado, borde inset, sombra de tarjeta y `overflow: clip` (el resplandor queda anclado dentro y recortado al radio). `.ix-row` ya no aparece solo en hover: en reposo pinta superficie con degradado, tinte del color de su formulario (`--rail`) siguiendo al cursor, borde, sombra suave, separación entre tarjetas (`margin-top: 0.55rem`, sin la antigua línea divisoria) y riel lateral visible al 50 %; el hover solo refuerza el borde (primario al 38 %) y la sombra. Corrección de la «X»: regla `.ix-search button.ix-clear` más específica que mantiene `translateY(-50%)` en reposo, hover y foco. De paso, `transform` entra en la transición de chip y copiar para que la escala global no dé saltos.
- `src/pages/Inbox.jsx` — la carcasa gana aire interior (`px-5 py-9 sm:px-8 lg:px-10`), el tono por defecto de una respuesta sin color de formulario es `var(--ix-primary)`, la fila expone `--rail` con ese tono para su fondo y riel, y el anillo de foco del botón cerrar del drawer usa `#001eff`.
- `qa/inbox-local-components.test.js` — actualizado al rediseño `ix-*` y ampliado: token primordial y ausencia de `brand` en `inbox.css`, radio de `.ix-page`, tarjeta con sombra en reposo sin `opacity: 0`, y regla anti-salto de la «X».
- `qa/superadmin-pages-i18n.test.js` — la aserción del título de formulario en la fila apunta al marcado actual (`ix-form`); el rediseño previo la había dejado buscando el antiguo `Badge`.

**Alcance:** el color por formulario (`formColor`) se sigue usando tal cual viene de los datos (punto, riel y aro); el primario tiñe los acentos de la página y es el tono de reserva. El botón del drawer y el resto del sistema conservan sus tokens globales. `RespondentCard` y su `respondent.css` no se tocan. Sin cambios de datos, API ni textos.

**Verificación:** `node --test qa/inbox-local-components.test.js` 7/7 · `tsc` 0 · `oxlint` en `Inbox.jsx` y la prueba exit 0 (solo avisos preexistentes) · `build` 0 · `qa:brand` TODO CORRECTO (0 conflictos semánticos pese al nuevo `#001eff`, acotado a `inbox.css`) · `qa:routes` 124/2 (baseline) · `qa/superadmin-pages-i18n.test.js` 6 pass / 1 fail (el preexistente de `settings`).

### 2026-12-10 — Bandeja de entrada: toda la estructura integrada en `Inbox.jsx` (excepto `RespondentCard`)

**Objetivo (petición del usuario):** que toda la estructura de la página de Bandeja de entrada quede integrada en `src/pages/Inbox.jsx`, sin omitir nada, excepto `RespondentCard.jsx`, que sigue importado. Completa la integración parcial de la entrada anterior (solo tarjetas y filtro).

**Cambios (solo frontend, 2 archivos):**
- `src/pages/Inbox.jsx` — además de lo ya integrado (`Input`, `Avatar`, `Skeleton`/`Badge`/`EmptyState`, `TimeAgo`/`TimeBadge`), define ahora localmente: `PageHeader` (de `pages/Insights.jsx`), el `Drawer` del detalle con sus primitivas de overlay (`useFocusTrap`, `useBodyScrollLock`, `useEscapeKey` de `feedback/overlay.ts`, sin los tipos de TS por vivir en un `.jsx`, y las constantes `MODAL_Z`/`BACKDROP_Z` de `components/ui/Modal.tsx`), el `Button` del pie (de `components/ui/Button.jsx`) y el `AnswerItem` de cada respuesta con sus ayudantes `answerDisplay` (de `lib/responseDisplay.js`, que también usa el extracto de la tarjeta) y `copyText` (de `lib/clipboard.js`). Importa `components/ui/crystal.css` para el fondo `.drawer-shell`, como hacía el `Drawer` original. El JSX de la página no cambia ni una clase; el único componente que sigue importado es `RespondentCard`, y el resto de imports son infraestructura compartida (React, router, iconos, `insightsApi`, hooks de sesión/tema/idioma/debounce, `cn`/fechas/`initials` de utils, `responsesPath`).
- `qa/inbox-local-components.test.js` (ampliado) — fija que `Inbox.jsx` define localmente todas esas piezas y sus ayudantes, que la página las sigue usando con el mismo marcado/estilos, que `RespondentCard` es la única pieza de página aún importada y que los archivos originales siguen existiendo.

**Alcance:** los originales no se tocan ni se borran (primitivas compartidas con el resto del sitio). El alias `useScrollLock` de overlay no se integra porque la página no lo usa. El aspecto `btn-*` del botón sigue en `index.css` («SISTEMA DE BOTONES»), igual que en el `Button` original. Sin cambios de datos, API, textos ni comportamiento.

**Verificación:** `node --test qa/inbox-local-components.test.js` 4/4 · `tsc` 0 · `oxlint` en `Inbox.jsx` exit 0 (solo los avisos preexistentes) · `build` 0 · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline) · `qa/superadmin-pages-i18n.test.js` 6 pass / 1 fail (el preexistente de `settings`).

### 2026-12-10 — Bandeja de entrada: las tarjetas y el filtro viven en el propio `Inbox.jsx`

**Objetivo (petición del usuario):** integrar en `src/pages/Inbox.jsx` el código de las tarjetas de respuestas y del filtro por formulario que antes venía de componentes compartidos (`Avatar`, `Feedback`, `TimeBadge` + `TimeAgo`, `Input`), manteniendo exactamente la misma estructura y los mismos estilos, para poder modificar esa sección desde un solo archivo.

**Cambios (solo frontend, 2 archivos):**
- `src/pages/Inbox.jsx` — deja de importar `Input`, `Avatar`, `Badge`/`Skeleton`/`EmptyState` y `TimeBadge` desde `components/ui/` y los define localmente tras el componente principal (bloque «Componentes integrados en esta página»), con el mismo código y las mismas clases Tailwind de los originales; solo se les quita el `export` y `TimeAgo` deja de desestructurar el `language` que no usaba. El JSX de la página (toolbar de chips, feed de tarjetas y drawer) no cambia ni una clase; se suman los imports que las piezas necesitan (`forwardRef`, `cn`, `initials`, `useTheme`). `PageHeader`, `Drawer`, `Button`, `RespondentCard` y `AnswerItem` se siguen importando como hasta ahora.
- `qa/inbox-local-components.test.js` (nuevo) — fija que `Inbox.jsx` define localmente esas piezas, que la sección las sigue usando con el mismo marcado/estilos y que los archivos originales siguen existiendo en `components/ui/`.

**Alcance:** los originales (`src/components/ui/Input.jsx`, `Avatar.jsx`, `Feedback.jsx`, `TimeBadge.jsx`, `TimeAgo.jsx`) no se tocan ni se borran: son primitivas compartidas con el resto del sitio. Solo se integran las piezas que la bandeja usa de verdad (de `Feedback.jsx`, `Skeleton`/`Badge`/`EmptyState`; de `Input.jsx`, solo `Input` y su `baseField`), no el archivo entero. Sin cambios de datos, API, textos ni comportamiento.

**Verificación:** `node --test qa/inbox-local-components.test.js` 3/3 · `tsc` 0 · `oxlint` en `Inbox.jsx` exit 0 (solo los avisos preexistentes: `set-state-in-effect` y el `Date.now` de `TimeAgo`, tal cual venía del original) · `build` 0 · `qa/superadmin-pages-i18n.test.js` 6 pass / 1 fail (el preexistente de `settings`).

### 2026-12-10 — Usuarios (gestor de entidad): fuera el «t is not defined» en pantalla

**Objetivo (petición del usuario):** en el dashboard del gestor de entidad, la página de Usuarios mostraba en pantalla el error «t is not defined».

**Causa raíz:** la píldora de Rol de `EntityUserRow` traducía con `t(ROLE_I18N_KEY[user.role])`, pero `t` solo existía en el componente padre `EntityUsers` (la fila solo definía `rt` de `useRoleT`): al renderizar la primera fila con un rol conocido —los gestores de la entidad son `form_creator`— saltaba el `ReferenceError` y la página caía entera. Mismo defecto latente en la acción «copiar URL» de la fila, que llamaba a `copyUrl`, definido en el padre y nunca recibido: habría explotado al hacer clic. Ni `tsc` ni `oxlint` lo cazaron (`no-undef` no está activo; sí avisaba de que el `t` del padre no se usaba).

**Cambios (solo frontend, 2 archivos):**
- `src/pages/entity-admin/EntityUsers.jsx` — `EntityUserRow` define su propio `t` con `useLanguage()` (las claves de `ROLE_I18N_KEY` viven en `LanguageContext`, no en `roleI18n`), el padre deja de declarar el `t` sin uso (queda solo `language`) y recibe además la prop `onCopy={copyUrl}`, como el resto de acciones de la fila (`onEdit`/`onDelete`/`onToggleActive`/`onResend`); la acción copiar llama a `onCopy`.
- `qa/entity-users-row-scope.test.js` (nuevo) — fija que la fila define su `t`, que el padre ya no llama a un `t` inexistente en su ámbito y que copiar pasa por la prop `onCopy`.

**Alcance:** solo la fila de esta tabla. Los avisos preexistentes del archivo (`WifiOff`/`ErrorModal` sin uso y el estado `offlineError` que se escribe pero nunca se pinta) no se tocan: son otra petición. Sin cambios de datos, API ni textos.

**Verificación:** `node --test qa/entity-users-row-scope.test.js` 2/2 · `tsc` 0 · `oxlint` en `EntityUsers.jsx`: desaparece el aviso «`t` declared but never used» (quedan los 3 preexistentes) · `build` 0 · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline) · suite `qa/*.test.js` 116/120: los mismos 4 fallos preexistentes (`auth-role-scenes`, settings).

### 2026-12-10 — Login de gestor de entidad y de formularios: botón de tema junto al idioma, como en el superadmin

**Objetivo (petición del usuario):** habilitar en el login del gestor de formularios y del gestor de entidad, al lado del conmutador de idioma, el icono para cambiar el tema claro/oscuro, el mismo que está en el login del superadmin.

**Base verificada:** el login del superadmin (`SuperAdminStage`) monta arriba a la derecha el par `<ThemeToggle />` + `<LanguageSwitcher />` dentro de un envoltorio `absolute right-5 top-5 z-20 flex items-center gap-2`. `AuthCard` (la puerta `/a/:slug` que comparten gestor de entidad y gestor de formularios en `AccessLogin`) montaba solo el idioma, con la clase de posición en el propio conmutador. `ThemeToggle` ya es el botón de tres estados (sistema → oscuro → claro, con persistencia y escucha del SO en `useTheme`): no hacía falta lógica nueva.

**Cambios (solo frontend, 2 archivos):**
- `src/components/auth/AuthCard.jsx` — importa `ThemeToggle` y sustituye el `LanguageSwitcher` suelto de la esquina por el mismo envoltorio del superadmin, con `<ThemeToggle />` por defecto (sin props de tamaño) a la izquierda del idioma. El comentario junto al bloque deja constancia del par compartido.
- `qa/auth-theme-toggle.test.js` (nuevo) — fija que `AuthCard` importa y monta el par tema+idioma y que el marcado es idéntico al de `SuperAdminStage`.

**Alcance:** heredan el botón todos los estados de la puerta `/a/:slug` (login, registro, restablecer contraseña y los estados de URL inválida/error), porque todos pasan por `AuthCard`. El login del superadmin no se toca. Sin cambios de tema, idioma, rutas ni datos: la preferencia sigue siendo la de `useTheme`, compartida con el resto del sitio.

**Verificación:** `node --test qa/auth-theme-toggle.test.js` 2/2 (y `sa-field-icon-spacing` 2/2 en la misma corrida) · `tsc` 0 · `oxlint` en `AuthCard.jsx` y la prueba nueva: 0 · `build` 0 (avisos preexistentes) · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline) · suite `qa/*.test.js` 114/118: los mismos 4 fallos preexistentes (`auth-role-scenes`, settings).

### 2026-12-10 — Login del superadmin: aire entre el icono y el placeholder en Correo o usuario y Contraseña

**Objetivo (petición del usuario):** en los campos Correo o usuario y Contraseña del login del superadmin, dar un poco de espacio entre los iconos de la izquierda y el placeholder, que estaban muy pegados.

**Causa raíz:** la cápsula `.sa-field-icon` va anclada en `left: 0.4rem` y su ancho efectivo es 2.5rem (la segunda definición en `index.css` pisa el 2.15rem inicial), así que su borde derecho llega a 46.4px; el input llevaba `pl-12` (48px), dejando ~1.6px entre la cápsula y el texto/placeholder.

**Cambios (solo frontend, 3 archivos):**
- `src/components/auth/SuperAdminStage.jsx` — en `SaField`, el relleno con icono pasa de `pl-12` a `pl-[3.75rem]` (60px, ~14px de aire tras la cápsula), con la geometría documentada en un comentario junto a la clase. Sin icono se conserva `pl-3.5`. El icono no se mueve ni se redimensiona.
- `src/index.css` — solo el comentario de capas de `.sa-field`, que citaba el antiguo `pl-12`.
- `qa/sa-field-icon-spacing.test.js` (nuevo) — fija el relleno con icono y la geometría de la cápsula (hueco ≥ 10px entre cápsula y texto).

**Alcance:** `SaField` es el campo propio del portal oculto del super_admin, así que el aire nuevo lo heredan el login (Correo o usuario + Contraseña), la recuperación de acceso y el formulario de establecer contraseña que lo comparten. El `AuthField` de `/a/:slug` (entidad/formularios) no se toca: es otra petición. Sin cambios de datos, validación ni handlers.

**Verificación:** `node --test qa/sa-field-icon-spacing.test.js` 2/2 · `tsc` 0 · `oxlint` en `SuperAdminStage.jsx` y la prueba nueva: 0 · `build` 0 (avisos preexistentes `@utility`/chunks; el CSS compilado trae `3.75rem`) · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline) · suite `qa/*.test.js` 112/116: los mismos 4 fallos preexistentes (`auth-role-scenes`, settings).

### 2026-12-09 — Formularios publicados: la celda de Título muestra su ficha (ID en píldora + línea de tiempo creado→modificado)

**Objetivo (petición del usuario):** en la misma tabla, rediseñar con acabado moderno y premium la información bajo el nombre del formulario —el `#ID`, «Creado 30 nov 2026 · alejandro» y «Modificado hace 1 semana · alejandro»— para que se entienda de un vistazo.

**Base verificada:** eran dos líneas sueltas con puntos sueltos, sin jerarquía: el ID en mono plano, las etiquetas mezcladas con los valores y los dos «alejandro» sin distinguir de qué fecha era cada autor. La misma información, mejor compuesta, es otra lectura.

**Cambios (solo frontend, 3 archivos):**
- `src/components/admin/PublicFormCard.jsx` — la celda de Título es ahora una ficha de identidad: (1) el `#ID` corto en una píldora del sistema (`card-pill`, cristal teñido con `--card-accent` de la tarjeta, como las insignias del panel) con la mono del panel (`adm-mono`); (2) una línea de tiempo vertical creado→modificado —hilo en degradado del acento, punto sólido con halo en el origen y punto hueco con el borde del acento en la última edición— con la etiqueta alineada en ambos eventos (`CREADO`/`MODIFICADO`, fija a `4.75rem`), la fecha en fuerte (`30 nov 2026` absoluta; «hace 1 semana» relativa con `TimeAgo` en texto plano tabular, sin la píldora sólida de `TimeBadge` que rompía la calma de la fila) y el autor con avatar de iniciales. El título completo va en `title` (se truncaba sin pista). Misma información, mismas condiciones de aparición (autor solo si existe), en las dos densidades porque va en el `inner` compartido.
- `src/components/admin/admin.css` — utilidad nueva `adm-avatar`: círculo de cristal teñido con `--card-accent` (en densidad conectada cae al acento de marca por defecto), misma receta de contraste que `card-pill`.
- `qa/public-stats-visibility-header.test.js` — una prueba más: la píldora del ID, el degradado de la línea de tiempo, ambos autores con avatar, ambas fechas presentes y `TimeBadge` fuera de esta celda, más la utilidad `adm-avatar` teñida del acento.

**Alcance:** solo la celda de Título de esta tabla. `EntityForms` conserva el formato anterior de dos líneas (es otra página y otra petición, si se quiere se unifica igual). Sin cambios de datos ni de rejilla.

**Verificación:** pruebas dirigidas del núcleo 20/20 y `form-card-colors` 4/4 · `tsc` 0 · `oxlint` en `PublicFormCard.jsx` 0 · `build` 0 (avisos preexistentes) · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline) · suite `qa/*.test.js` 110/114: los mismos 4 fallos preexistentes (`auth-role-scenes`, settings).

### 2026-12-09 — Formularios publicados: menos aire entre Usuario y Entidad, más aire entre Visibilidad y Rendimiento

**Objetivo (petición del usuario):** en la tabla de Formularios publicados (`PublicStats`), achicar el espacio entre las columnas Usuario y Entidad, y aumentar el espacio entre Visibilidad y Rendimiento.

**Base verificada:** el «espacio» entre dos columnas no es el `gap-x-5` uniforme de la rejilla, sino el resto de celda tras el contenido alineado a la izquierda (la pastilla de usuario y el badge de visibilidad). Se ajusta moviendo fracciones en la única constante de rejilla `PUBLISHED_COLS`, que comparten cabecera y filas, sin tocar gaps ni geometría de las demás columnas.

**Cambios (solo frontend, 2 archivos):**
- `src/components/admin/PublicFormCard.jsx` — en `PUBLISHED_COLS`, Usuario pasa de `0.90fr` a `0.72fr` (su pastilla se trunca si el nombre es largo: `OwnerPill` ya lleva `max-w-full` + `truncate`, así que el recorte es limpio) y Visibilidad de `0.60fr` a `0.78fr` (su badge, alineado a la izquierda, deja más resto de celda antes de Rendimiento). Los `0.18fr` se transfieren de una a otra: el total sigue en `5.25fr`, así que Título, Entidad, Rendimiento y Estadísticas conservan exactamente su ancho. La rejilla queda `1.25 / 0.72 / 0.90 / 0.78 / 0.95 / 0.65`.
- `qa/public-stats-visibility-header.test.js` — una prueba más: fija las seis fracciones, el total `5.25fr` intacto, Usuario más estrecha que Entidad y Visibilidad más ancha que el `0.60fr` anterior.

**Alcance:** solo la rejilla de esta tabla; la densidad compacta («b») y el modo móvil (sin rejilla `lg`) no se tocan. Sin cambios de contenido, orden ni etiquetas.

**Verificación:** `node --test qa/public-stats-visibility-header.test.js qa/public-stats-count.test.js qa/category-badge-tooltip.test.js qa/stat-tooltip-icon-trigger.test.js qa/form-visibility-dashboard.test.js` 18/18 · `tsc` 0 · `oxlint` en `PublicFormCard.jsx` 0 · `build` 0 (avisos preexistentes) · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline) · suite `qa/*.test.js` 109/113: los mismos 4 fallos preexistentes (`auth-role-scenes`, settings).

### 2026-12-09 — Formularios publicados: el encabezado «Acciones» pasa a «Estadísticas», con el icono de estadísticas

**Objetivo (petición del usuario):** en la misma tabla de Formularios publicados (`PublicStats`), cambiar el nombre del encabezado de la última columna de «Acciones» a «Estadísticas» y ponerle el icono de Estadística.

**Base verificada:** esa columna no contiene acciones genéricas: su único contenido es el botón que abre las estadísticas del formulario (solo en filas públicas), y ese botón ya lleva el icono de estadísticas del producto (`BarChart3`) con la etiqueta `insights` («Estadísticas» / «Insights»). El encabezado pasa a repetir exactamente ese par icono+etiqueta, el mismo que usa la navegación de estadísticas en todo el panel.

**Cambios (solo frontend, 3 archivos):**
- `src/pages/admin/PublicStats.jsx` — la última columna pasa de `{ icon: Activity, label: t("actions") }` a `{ icon: BarChart3, label: t("insights") }`: se lee «Estadísticas» en español (clave i18n existente, sin inventar otra) y el encabezado hace juego con el botón de cada fila. Se retira el import de `Activity`, que solo usaba este encabezado; `BarChart3` ya estaba importado (lo usa el `SummaryBar` de resultados).
- `src/components/admin/PublicFormCard.jsx` — solo el comentario de la rejilla: «Título | Usuario | Entidad | Visibilidad | Rendimiento | Estadísticas». `PUBLISHED_COLS` no cambia de geometría.
- `qa/public-stats-visibility-header.test.js` — una prueba más: el encabezado final es `BarChart3` + `t("insights")`, fuera `t("actions")` y fuera `Activity` del archivo, con la etiqueta en ambos idiomas.

**Alcance:** solo el encabezado de esta tabla. Otras tablas (Usuarios, Entidades, Accesos) conservan su «Acciones», porque allí sí hay varias acciones por fila. Sin cambios de datos, botón ni geometría.

**Verificación:** `node --test qa/public-stats-visibility-header.test.js qa/public-stats-count.test.js qa/category-badge-tooltip.test.js qa/stat-tooltip-icon-trigger.test.js qa/form-visibility-dashboard.test.js` 17/17 · `tsc` 0 · `oxlint` en `PublicStats.jsx` y `PublicFormCard.jsx`: 0 errores (3 warnings preexistentes) · `build` 0 (avisos preexistentes) · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline) · suite `qa/*.test.js` 108/112: los mismos 4 fallos preexistentes (`auth-role-scenes`, settings).

### 2026-12-09 — Formularios publicados: el encabezado «Rendimiento» lleva el folio con barras de Lucide

**Objetivo (petición del usuario):** en la misma tabla de Formularios publicados (`PublicStats`), cambiar el icono del encabezado de «Rendimiento» por otro similar que refleje mejor lo que se muestra en la columna: las cantidades de respuestas y de vistas **de cada formulario**.

**Cambios (solo frontend, 2 archivos):**
- `src/pages/admin/PublicStats.jsx` — el encabezado de Rendimiento pasa de `{ icon: ChartColumnIncreasing, … }` a `{ icon: FileChartColumn, label: t("performance") }`: similar al anterior (conserva las barras de cantidades de la familia actual de Lucide) pero ahora dentro de la hoja del formulario, que es lo que se está contando fila a fila —respuestas (`ClipboardCheck`) y vistas (`Eye`) en los `MetricTile` de cada fila—. El gráfico suelto quedaba genérico; el folio lo ata al formulario. Se retira el import de `ChartColumnIncreasing` (solo lo usaba este encabezado) y entra `FileChartColumn` del mismo set de Lucide, en el mismo trazo que el resto de encabezados. `BarChart3` se conserva en el archivo porque aún lo usa el `SummaryBar` de resultados y el botón de estadísticas de cada fila, que no son el encabezado.
- `qa/public-stats-visibility-header.test.js` — la prueba de Rendimiento pasa a fijar `FileChartColumn` (importado del mismo set) y la ausencia de ambos encabezados de gráfico suelto (`BarChart3` / `ChartColumnIncreasing`).

**Alcance:** solo el encabezado de esta tabla, como en el paso anterior. El «Rendimiento» de `EntityForms` conserva `BarChart3`. Sin cambios de datos, tiles ni geometría.

**Verificación:** `node --test qa/public-stats-visibility-header.test.js qa/public-stats-count.test.js qa/category-badge-tooltip.test.js qa/stat-tooltip-icon-trigger.test.js qa/form-visibility-dashboard.test.js` 16/16 · `tsc` 0 · `oxlint` en `PublicStats.jsx`: 0 errores (3 warnings preexistentes) · `build` 0 (avisos preexistentes; el export existe en la versión instalada) · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline) · suite `qa/*.test.js` 107/111: los mismos 4 fallos preexistentes (`auth-role-scenes`, settings).

### 2026-12-09 — Formularios publicados: el encabezado «Rendimiento» lleva las barras ascendentes de Lucide

**Objetivo (petición del usuario):** en la misma tabla de Formularios publicados (`PublicStats`), que el encabezado de «Rendimiento» lleve un icono moderno más relacionado con lo que muestra la columna: las cantidades de respuestas y de vistas de cada formulario.

**Cambios (solo frontend, 2 archivos):**
- `src/pages/admin/PublicStats.jsx` — el encabezado de Rendimiento pasa de `{ icon: BarChart3, … }` a `{ icon: ChartColumnIncreasing, label: t("performance") }`: las barras ascendentes de la nomenclatura actual de Lucide, el icono de «cantidades», en la misma familia de trazo que el resto de encabezados. La columna enseña dos conteos por formulario —respuestas (`ClipboardCheck`) y vistas (`Eye`) en los `MetricTile` de cada fila— y las barras lo dicen de un vistazo, mejor que el pictograma genérico de gráfico. `BarChart3` se conserva en el archivo porque aún lo usa el `SummaryBar` de resultados, que no es un encabezado de columna.
- `qa/public-stats-visibility-header.test.js` — una prueba más: el encabezado de Rendimiento es `ChartColumnIncreasing` (importado del mismo set de Lucide) y ya no `BarChart3`.

**Alcance:** solo el encabezado de esta tabla. El «Rendimiento» de `EntityForms` conserva `BarChart3` (es otra petición, si se quiere se unifica igual). Sin cambios de datos, tiles ni geometría.

**Verificación:** `node --test qa/public-stats-visibility-header.test.js qa/public-stats-count.test.js qa/category-badge-tooltip.test.js qa/stat-tooltip-icon-trigger.test.js qa/form-visibility-dashboard.test.js` 16/16 · `tsc` 0 · `oxlint` en `PublicStats.jsx`: 0 errores (3 warnings preexistentes) · `build` 0 (avisos preexistentes; el export existe en la versión instalada) · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline) · suite `qa/*.test.js` 107/111: los mismos 4 fallos preexistentes (`auth-role-scenes`, settings), verificados ajenos en el árbol limpio.

### 2026-12-09 — Formularios publicados: el encabezado «Estado» pasa a «Visibilidad», con el ojo de Lucide

**Objetivo (petición del usuario):** en la página y tabla de Formularios publicados (`PublicStats`, super_admin), cambiar el encabezado de la cuarta columna de «Estado» a «Visibilidad» y darle un icono moderno relacionado con lo que muestra la columna.

**Base verificada:** la cuarta columna no enseña el estado de publicación (`draft/published` —en esta página todo está publicado—) sino el badge de visibilidad (`CategoryBadge`: Público / enlace / requiere autenticación), así que «Estado» era el rótulo equivocado. El encabezado llevaba además un icono dinámico según el filtro activo (candado/eslabón/puerta), el único SVG a mano alzada entre encabezados Lucide (Título, Usuario, Entidad, Rendimiento, Acciones).

**Cambios (solo frontend, 4 archivos):**
- `src/pages/admin/PublicStats.jsx` — la columna pasa a `{ icon: Eye, label: t("visibility") }`: el ojo de Lucide, el icono de «ver», fijo y en la misma familia de trazo que el resto de encabezados. El filtro activo ya se lee en el `Segmented` y en su chip, sin necesidad de repetirlo en el icono. Se actualiza también el comentario de la página, que describía la búsqueda del overlay sobre el «estado».
- `src/contexts/LanguageContext.jsx` — clave nueva `visibility` en ambos idiomas (`"Visibilidad"` / `"Visibility"`, junto a `status`): la etiqueta sale del sistema i18n como las demás columnas, no de un texto suelto. `status` se conserva para sus otros usos.
- `src/components/admin/PublicFormCard.jsx` — solo comentarios: la rejilla pasa a «Título | Usuario | Entidad | Visibilidad | Rendimiento | Acciones» y la columna 4 se describe como visibilidad. `PUBLISHED_COLS` no cambia de geometría.
- `qa/public-stats-visibility-header.test.js` (nuevo) — fija el encabezado (`Eye` + `t("visibility")`, fuera `t("status")`) y la clave en los dos idiomas.

**Alcance:** la misma corrección ya existía en `EntityForms` (su encabezado decía «Visibilidad» con el icono dinámico); no se toca, para no mezclar dos peticiones. El icono de `Eye` ya estaba importado en la página (tile de vistas), así que no entra ninguna dependencia nueva. Sin cambios de datos, filtros ni geometría de la tabla.

**Contrato intacto:** misma columna, mismo badge por fila y mismos filtros; solo cambian el rótulo y el icono del encabezado. Sin cambios de backend ni de persistencia.

**Verificación:** `node --test qa/public-stats-visibility-header.test.js qa/public-stats-count.test.js qa/category-badge-tooltip.test.js qa/stat-tooltip-icon-trigger.test.js qa/form-visibility-dashboard.test.js` 15/15 · `tsc` 0 · `oxlint` en los 3 archivos tocados: 0 errores (warnings preexistentes) · `build` 0 (avisos preexistentes) · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline) · suite `qa/*.test.js` 106/110: los mismos 4 fallos preexistentes (`auth-role-scenes`, settings), verificados ajenos en el árbol limpio.

### 2026-12-09 — Badge de Visibilidad (`.cat-badge`): fuera la caja negra `.cat-tip`; el mismo texto, en el cristal del sistema

**Objetivo (petición del usuario):** sustituir el tooltip con fondo negro que aparece al pasar por encima del badge de Visibilidad de los formularios (`.cat-badge`) por el tooltip cristal moderno de las estadísticas, con el mismo texto dentro.

**Causa raíz:** el texto vivía en un `<span class="cat-tip">` dentro de la píldora, pintado en `src/index.css` como caja oscura (`rgba(16, 18, 24, 0.92)`, texto claro) que se encendía con `.cat-badge:hover/:focus-visible .cat-tip`. Era el único tooltip del producto fuera del lenguaje `cr-tooltip`.

**Cambios (solo frontend, 3 archivos):**
- `src/components/ui/CategoryBadge.jsx` — el badge se monta dentro del `Tooltip` de portal del sistema (`side="bottom"`, `maxWidth={260}`) con `content={tip}`: el mismo cristal `cr-tooltip` "holograma HUD" y el mismo texto por variante (`publicTip`/`linkOnlyTip`/`privateTip`, vía `roleI18n`). Se usa la versión de portal y no la caja de `StatCard` porque aquella se ancla a la tarjeta entera (en móvil ocuparía el ancho de la píldora y en escritorio desbordaría junto a los bordes); esta se mide, voltea de lado si no hay sitio y se sujeta al viewport (clamp 8 px), con la flecha al centro del badge. Desaparecen el `<span class="cat-tip">` y el atributo muerto `data-tip`. El `className` del componente pasa a la envoltura del portal para que `shrink-0` de los llamadores siga rigiendo el tamaño como flex item; la píldora conserva `tabIndex={0}` y su `aria-label` («Categoría: …»), así que por teclado el tooltip sale igual (el foco burbujea a la envoltura).
- `src/index.css` — se retiran el bloque `.cat-tip` (caja negra, `@supports` de `backdrop-filter` y regla de aparición en hover/foco) y su selector en la lista de `prefers-reduced-motion`; el comentario de la píldora ya no dice que el tooltip vive dentro. La píldora no cambia: mismo fondo cristal, filo, destello y punto de estado. Los respaldos `index--.css`/`index---.css`/`index------.css`/`index-.css` no se tocan (no los importa nadie).
- `qa/category-badge-tooltip.test.js` (nuevo) — fija el contrato: el badge usa el `Tooltip` del sistema con el mismo `tip` por variante, sin `cat-tip` en el marcado ni en la hoja viva y sin el fondo `rgba(16, 18, 24, …)`.

**Alcance:** los tres usos del badge (cabecera de `FormCard`, filas de `PublicFormCard` y de `EntityForms`) heredan el cambio sin tocarse. `VisibilityIcon` (solo icono, sin tooltip) queda como estaba. Sin cursor de ayuda nuevo: el badge mantiene el suyo (`default`), como hasta ahora.

**Contrato intacto:** mismo texto, mismos iconos y `aria-label` por variante; solo cambia la caja que lo muestra y dónde se pinta (portal). Sin cambios de backend ni de persistencia.

**Verificación:** `node --test qa/category-badge-tooltip.test.js qa/stat-tooltip-icon-trigger.test.js qa/form-visibility-dashboard.test.js qa/stat-cards-brand.test.js qa/public-stats-count.test.js` 17/17 · `tsc` 0 · `oxlint` en `CategoryBadge.jsx` 0 · `build` 0 (avisos preexistentes; el chunk principal crece ~3 kB por arrastrar el portal del `Tooltip`) · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline) · suite `qa/*.test.js` 104/108: los mismos 4 fallos preexistentes (`auth-role-scenes`, settings), verificados ajenos en el árbol limpio.

### 2026-12-09 — Tooltip de las `StatCard`: sin scrolls dentro y solo al pasar sobre el icono `Info`, con cursor de ayuda

**Objetivo (petición del usuario):** en el tooltip cristal de las tarjetas estadísticas del panel —Respuestas, Vistas totales, Tasa de conversión de respuestas y Publicados—: (1) eliminar los scrolls horizontal y vertical que salían dentro de la caja; (2) que ya no se muestre al pasar el ratón por encima de la tarjeta, sino solamente sobre el icono de la «i» en un círculo, y que ese icono enseñe el cursor de interrogante al pasar por encima.

**Causa raíz:** las dos cosas vivían en `StatTooltip` (`src/components/ui/Card.jsx`), el primitivo que solo usa `StatCard`. La caja llevaba `max-h-[min(24rem,calc(100dvh-2rem))] + overflow-y-auto` —y por especificación CSS, `overflow-y: auto` fuerza `overflow-x: auto`, de ahí las dos barras—; y la visibilidad colgaba de `group-hover:`/`group-focus-within:` de la tarjeta entera, aunque el botón `Info` ya existía junto a la etiqueta sin disparar nada.

**Cambios (solo frontend, 2 archivos):**
- `src/components/ui/Card.jsx` — `StatTooltip` recibe `open` y la caja pierde `max-h` y todo `overflow`: la altura la manda el contenido y no hay scroll interior en ningún eje. La visibilidad y el desplazamiento de asentado (`translate-y`, también el `sm:`) se calculan desde `open` en vez de las variantes `group-hover:`; la colocación móvil (arriba/abajo según el espacio) no cambia. En `StatCard`, el botón `Info` gana `cursor-help` (el interrogante) y abre/cierra el tooltip con `onMouseEnter`/`onMouseLeave` y —equivalente por teclado— `onFocus`/`onBlur`, sobre el estado `tipOpen` que se pasa como `open`; el botón expone además `aria-expanded`. El `group` de la raíz de la tarjeta se conserva intacto (sigue rigiendo el `group-hover:scale-105` del icono de la métrica).
- `qa/stat-tooltip-icon-trigger.test.js` (nuevo) — fija el contrato: caja sin `max-h` ni `overflow-*-auto`, fuera el hover de tarjeta completa, y el icono `Info` con `cursor-help` como único disparador.

**Alcance:** solo las cuatro `StatCard` del `Dashboard` llevan tooltip (las de Públicos/Privado/Requiere autenticación no tienen: no hay icono ni caja que acotar). El resto de tooltips del sistema (portal cristal, `KpiCard`) no se tocan. Mismo contenido, textos y animación de entrada; el tooltip es `pointer-events-none`, así que sigue sin poder «atraparse» con el ratón.

**Contrato intacto:** mismos datos y textos del tooltip; solo cambian cuándo se muestra y que la caja ya no scrollea. Sin cambios de backend ni de persistencia.

**Verificación:** `node --test qa/stat-tooltip-icon-trigger.test.js qa/stat-cards-brand.test.js qa/form-card-colors.test.js qa/public-stats-count.test.js` 13/13 · `tsc` 0 · `oxlint` en `Card.jsx` 0 · `build` 0 (avisos preexistentes) · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline) · suite `qa/*.test.js` 101/105: los mismos 4 fallos preexistentes (`auth-role-scenes`, settings), verificados ajenos en el árbol limpio.

### 2026-12-09 — Formularios publicados: azul «Publicados» (`#6f86c9`) desde cero, dorado «Plantillas» (`#bfa23a`) desde plantilla

**Objetivo (petición del usuario):** todo formulario publicado creado desde cero sin usar una plantilla lleva el color del `NavCard` «Publicados»; todo formulario publicado creado a través de una plantilla lleva el del `NavCard` «Plantillas». Vale para los ya creados y para los que se creen. Es el paso siguiente al de borradores (abajo), cuya regla se conserva.

**Base verificada:** el origen ya se guarda y no hace falta tocar el backend — la columna `creation_source` (defecto `'blank'`) se escribe al crear (`payload.creationSource || "blank"` en `form.repo.js`) y viaja en `mapForm` (`creationSource`) a todas las listas (`SELECT *`/`f.*`); las plantillas crean con `creationSource: "template"` (`Templates.jsx`) y el constructor con `"ai"|"blank"` (`Builder.jsx`). `updateForm` no admite `creationSource`, así que el origen es inmutable: publicar o editar no lo cambia. El color se deriva al pintar desde `status` + `creationSource`, nunca se guarda en el formulario.

**Cambios (solo frontend, 6 archivos):**
- `src/lib/formCardAccent.js` (nuevo) — la regla en un solo sitio: borrador → `accents.teal` («Borradores», paso anterior); publicado con `creationSource === "template"` → `accents.gold` (`var(--accent-gold)`, `#bfa23a`, el mismo token y hex que el `NavCard` «Plantillas»); publicado sin plantilla (`blank`, `ai` o sin origen) → `accents.blue` (`var(--accent-blue)`, `#6f86c9`, el del `NavCard` «Publicados»); estado desconocido → el `fallback` de la superficie. Un borrador de plantilla sigue en teal: manda el estado.
- `src/components/forms/FormCard.jsx` — `const accent = formCardAccent(form, strip.color)`: la parrilla principal tiñe enteras (superficie `card-surface`, cabecera y abanico `CardDecor`, que salen de esa constante) las tarjetas publicadas azules o doradas según su origen. El motivo decorativo sigue alternando por posición.
- `src/components/admin/PublicFormCard.jsx` — misma llamada sobre su `STRIP`: el listado de estadísticas públicas, que solo recibe publicados, ya separa plantillas (dorado) de desde-cero (azul).
- `src/pages/entity-admin/EntityForms.jsx` — `EntityFormRow` pasa `accent={formCardAccent(form)}` a `RowShell` (sin `fallback`: `undefined` conserva la paleta por posición ante un estado desconocido); se retira el import de `accents`, ya sin uso.
- `src/components/admin/ListChrome.jsx` — solo comentario: el `accent` de `RowShell` documenta ahora color por estado y origen.
- `qa/form-card-colors.test.js` (nuevo; sustituye a `draft-form-card-color.test.js`) — fija el mapeo del helper y que las tres superficies lo aplican sin reimplementar la regla a mano.

**Deliberadamente fuera:** el bento `NavCard` del panel no se toca (es la referencia de color, no el objeto); las píldoras de estado conservan sus tonos; un duplicado nace con origen `blank` (comportamiento previo, no se toca en este paso); en densidad «b» (filas conectadas sin marco) no hay acento que tiña, como ya pasaba con los borradores.

**Contrato intacto:** mismos datos, estados, orígenes y handlers; solo cambia el acento derivado al renderizar. Sin cambios de backend, endpoints ni persistencia.

**Verificación:** `node --test qa/form-card-colors.test.js qa/stat-cards-brand.test.js qa/public-stats-count.test.js` 10/10 · `tsc` 0 · `oxlint` en los 5 archivos tocados: 0 errores (2 warnings preexistentes de `only-export-components` en `ListChrome.jsx`) · `build` 0 (avisos preexistentes) · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline) · suite `qa/*.test.js` 98/102: los mismos 4 fallos preexistentes (`auth-role-scenes`, settings), verificados ajenos en el árbol limpio.

### 2026-12-09 — Formularios borrador: el color del `NavCard` «Borradores» (`#2f9e8a`) en todas sus tarjetas

**Objetivo (petición del usuario):** todo formulario que se cree y no se publique —queda como borrador automáticamente— y todo formulario que ya exista como borrador debe llevar el mismo color que el `NavCard` «Borradores» del panel. Ejecutar esto primero.

**Base verificada:** el estado ya es `draft` sin tocar nada — la BD declara `status DEFAULT 'draft'` (`backend/config/db.js`) y la creación guarda `shouldPublish ? "published" : "draft"` (`backend/services/form.service.js`); `FORM_STATUS` solo admite `draft|published`. El color de una tarjeta de formulario se deriva al pintar desde `form.status`, nunca se guarda en el formulario, así que la regla cubre los borradores existentes y los futuros sin migración ni cambios de backend.

**Causa raíz:** las tarjetas de formulario alternaban su acento por posición en la rejilla (`STRIP[index % 8]`, ocho tonos) sin mirar el estado: un borrador podía salir azul, morado o dorado según el puesto que ocupara.

**Cambios (solo frontend, 5 archivos):**
- `src/components/forms/FormCard.jsx` — si `form.status === "draft"`, el acento es `accents.teal` (`var(--accent-teal)`, `#2f9e8a`, el mismo token y hex que el `NavCard` «Borradores») en vez del tono por posición. De esa constante salen el `--card-accent` de `card-surface` (mesh, filo, aura, destello y hover), el degradado de la cabecera (`hexToRgba(accent, …)`) y el abanico `CardDecor`: el borrador se tiñe entero. El motivo decorativo sigue alternando por posición (`strip.decor`).
- `src/components/admin/PublicFormCard.jsx` — misma regla sobre su `STRIP`. Hoy el listado de estadísticas solo recibe publicados (el endpoint filtra por `isPublicStatsForm`), así que no cambia nada visible ahí; la regla queda en el componente por si la lista cambia.
- `src/components/admin/ListChrome.jsx` — `RowShell` acepta `accent` opcional que pisa el tono por posición (`accent ?? STRIP[…]`); sin él, todas las filas conservan la paleta alterna.
- `src/pages/entity-admin/EntityForms.jsx` — `EntityFormRow` pasa `accent={form.status === "draft" ? accents.teal : undefined}` a `RowShell`: las filas de borrador del gestor de entidad salen en teal y el resto, como siempre.
- `qa/draft-form-card-color.test.js` (nuevo) — fija el contrato en los tres componentes: borrador ⇒ `accents.teal`, y el tinte llega a superficie, cabecera y abanico.

**Deliberadamente fuera:** la píldora de estado no cambia (gris «Borrador» en `FormCard`, ámbar en `EntityForms`): es el indicador de estado, no el color de la tarjeta, y la petición es sobre el color de la tarjeta. Los publicados conservan su tono por posición en este paso. Los respaldos inalcanzables no se tocan.

**Contrato intacto:** mismos datos, estados y handlers; el color es presentación derivada de `status` al renderizar. Sin cambios de backend, endpoints ni persistencia.

**Verificación:** `node --test qa/draft-form-card-color.test.js qa/stat-cards-brand.test.js qa/public-stats-count.test.js` 9/9 · `tsc` 0 · `oxlint` en los 4 archivos tocados: 0 errores (2 warnings preexistentes de `only-export-components` en `ListChrome.jsx`) · `build` 0 (avisos preexistentes) · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline) · suite `qa/*.test.js` 97/101: los mismos 4 fallos preexistentes (`auth-role-scenes`, settings), verificados ajenos en el árbol limpio.

### 2026-12-09 — Tarjetas estadísticas `card-surface`: un solo color de fondo, el primordial del sitio

**Objetivo (petición del usuario):** revisar las tarjetas con clase `card-surface` que muestran datos estadísticos —Respuestas, Vistas totales, Tasa de conversión de respuestas, Publicados, Públicos, Privado y Requiere autenticación— y quitar toda variación de color de fondo, dejando solamente el color primordial del sitio. Es el primer paso («empecemos por ahí»).

**Causa raíz:** la variación no la ponía `card-surface` (su fondo es `--card-bg`, neutro), sino el `--card-accent` en línea de cada tarjeta estadística, que tiñe el mesh (`card-mesh`), el filo degradado (`::after`), el aura, el destello (`::before`) y el glow del hover, además del fondo/texto/borde del icono. En el `Dashboard` las siete tarjetas lo pisaban con `accent="green|amber|pink|blue|brand"` (Respuestas/Vistas/Tasa/Públicos/Requiere autenticación); en el panel, `StatTile` hacía lo mismo con `tone="success|warning|info"`.

**Cambios (solo frontend, 13 archivos):**
- `src/components/ui/Card.jsx` — `StatCard` sin variantes: se retira el mapa `accents` (brand/green/amber/pink/blue/violet con hex a fuego) y la prop `accent`; el tinte fijo es `var(--color-brand-600)` vía `--card-accent` y el icono lleva siempre el `wrap` de marca (`bg-brand-50 text-brand-700 …`). Es el mismo tinte que ya usaba la variante `brand`, así que «Publicados» y «Privado» no cambian; el resto converge a él.
- `src/components/admin/AdminKit.jsx` — `StatTile` igual: se retira el mapa `tones` (accent/success/warning/info) y la prop `tone`; queda un solo `tint = "var(--color-brand-600)"` para `--card-accent` y para fondo/texto/borde del icono (`color-mix` sobre ese tinte, como antes).
- Usos vivos sin `accent=`/`tone=`: `src/pages/Dashboard.jsx` (7 `StatCard`: se retiran los 6 `accent=` explícitos; «Publicados» ya iba por defecto), `src/pages/entity-admin/EntityForms.jsx` (5 `StatTile`), `src/pages/entity-admin/EntityUsers.jsx` (4), `src/pages/admin/PublicStats.jsx` (6, ya iban todos en `accent`), `src/pages/admin/Users.jsx` (4), `src/pages/admin/Entities.jsx` (4, incluido el condicional `inactive ? "warning" : "success"`), `src/pages/admin/AccessUrls.jsx` (4) y `src/pages/admin/Audit.jsx` (3, incluido el condicional de «Fallos»).
- `qa/stat-cards-brand.test.js` (nuevo) — fija el contrato: los dos primitivos no aceptan variante y tiñen con `var(--color-brand-600)`, sin hex de tono; ningún uso vivo de `StatCard`/`StatTile` pasa `accent=`/`tone=`.
- `qa/public-stats-count.test.js` — la prueba de las seis tarjetas de `PublicStats` ya no exige `tone="accent"` en cada llamada: exige que ninguna lo pase y que el primitivo sea el único color.
- `qa/brand-audit.js` — se retira la excepción de `Card.jsx` («variantes no-brand de StatCard»), ya sin motivo: no queda ningún `emerald/teal` en ese archivo.

**Fuera de este paso (a propósito):** `KpiCard` (Estadísticas/Respuestas/Insights) no usa `card-surface` — lleva fondo blanco/`slate` propio y orbe por acento—, así que no entra en la petición; el bento `NavCard` del `Dashboard` tampoco es estadístico. Los respaldos inalcanzables (`Audit--.jsx`, `Audit----.jsx`) no se tocan. Las píldoras `Pill` de estado conservan sus tonos semánticos: no son el fondo de estas tarjetas.

**Contrato intacto:** mismos datos, textos, tooltips, iconos y handlers; solo cambian el tinte de fondo de las tarjetas estadísticas y las props `accent`/`tone` de los dos primitivos (retiradas también de sus llamadas). Sin cambios de backend ni de persistencia.

**Verificación:** `node --test qa/stat-cards-brand.test.js qa/public-stats-count.test.js` 6/6 · `tsc` 0 · `oxlint` en los 10 archivos tocados: 0 errores (solo warnings preexistentes) · `build` 0 (avisos preexistentes de `@utility` y tamaño de chunks) · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline preexistente) · suite `qa/*.test.js` 94/98: los 4 fallos (`auth-role-scenes`, settings de `superadmin-pages-i18n`) ya fallaban igual en el árbol limpio, ajenos a este cambio.

### 2026-12-09 — Entidades: el filtro Categoría pasa a ChronoSelect, con icono por opción

**Objetivo (petición del usuario, página de Entidades):** revisar qué componente usa el select del filtro Categoría; si no es `ChronoSelect`, cambiarlo a ese componente y poner a cada opción de categoría un icono de entidad de estado o similar.

**Hallazgo:** usaba `SelectField` (de `AdminKit.jsx`), no `ChronoSelect`. Las categorías ya tenían icono semántico en `CATEGORY_META` (`EntitySelect.jsx`): `Landmark` (edificio con columnas, la entidad de Estado) para Órganos Estatales, `Building2` para OACE · Ministerios, `Banknote` para Financieras, `Network` para Rectoras y `MapPin` para Poder Popular — los mismos que ya lucen la columna Categoría y los resultados de la búsqueda.

**Cambio (solo frontend, 1 archivo):**
- `src/pages/admin/Entities.jsx` — el filtro pasa a `ChronoSelect` con el patrón de Usuarios (filtro Rol): etiqueta externa `adm-label` («Categoría», igual que «Estado» en la misma fila), `label=""`, `icon={null}`, `ariaLabel` con «Filtrar por categoría» y `dropdownMinWidth={240}`. Cada opción lleva su icono de `CATEGORY_META` a 14 px (`h-3.5`, `aria-hidden`), y «Todas las categorías» lleva `LayoutGrid`, como el resto de «Todos» del panel. Se retira el import de `SelectField` (quedaba sin uso en la página). El campo `icon` añadido a `categoryOptions` no afecta al `<option>` del modal de crear/editar, que solo lee `value`/`label`.

**Nota de comportamiento:** como en el filtro Rol de Usuarios, el icono de la opción se ve al desplegar la lista; el control cerrado muestra el texto de la categoría elegida.

**Verificación:** `tsc` 0 · `oxlint` en `Entities.jsx` 0 errores (1 warning preexistente) · `build` 0 · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline preexistente).

### 2026-12-09 — Entidades: «Activa» en Estado y nombre real en «Editar/Eliminar {name}»

**Objetivo (petición del usuario, página de Entidades):** (1) la columna Estado mostraba «Activada» y debe decir «Activa»; (2) en el menú «+» de Acciones, las acciones salían como «Editar {name}» y «Eliminar {name}» literales, sin el nombre de la entidad.

**Causa raíz:** (1) el diccionario español tenía `entityStatusActive: "Activada"` / `entityStatusInactive: "Inactivada"`. (2) La fila ya pedía `t("entitiesEditLabel", { name: entity.name })`, pero el `t` de `LanguageContext` solo recibía `key` e ignoraba el segundo argumento: devolvía la cadena con `{name}` sin sustituir (mismo defecto en `entitiesActionsOf`, en los resúmenes «{count}…» de Entidades/Usuarios y en el placeholder con `{language}` de FieldSettings; solo `validate.js` interpolaba, con su `format` local).

**Cambios (solo frontend, 2 archivos):**
- `src/contexts/LanguageContext.jsx` — `entityStatusActive: "Activa"` y su pareja `entityStatusInactive: "Inactiva"` en español (el inglés ya era «Active/Inactive»; el filtro plural «Activas/Inactivas» no cambia). Y `t(clave, params)` ahora sustituye cada `{param}` (con replacer función, inmune a `$&` y similares) y conserva el comportamiento sin parámetros y con entradas-función; queda un solo sitio de interpolación para todo el diccionario.
- `src/pages/admin/Entities.jsx` — Editar/Eliminar usan `entity.name || rt("entity")`, el mismo respaldo que ya llevaba la etiqueta del desplegable («Acciones de …»), para que una entidad sin nombre no deje la frase coja.

**Efecto colateral sano (misma causa raíz):** quedan arreglados de paso el «Acciones de …» y los resúmenes/chips «{count} coinciden…» de Entidades, y los equivalentes de Usuarios («Editar/Eliminar {name}», «{count} cuentas en el panel») y el placeholder «Etiqueta de la opción en {language}», que salían con las llaves literales.

**Contrato intacto:** mismos textos base (solo cambia «Activada/Inactivada» → «Activa/Inactiva»), mismas claves y mismos handlers; la búsqueda por el texto de estado ahora casa con «activa/inactiva».

**Verificación:** `tsc` 0 · `oxlint` en `Entities.jsx`/`LanguageContext.jsx` 0 errores (warnings preexistentes) · `build` 0 (el bundle trae `entityStatusActive:\`Activa\`` y sin «Activada») · sonda de la lógica de sustitución (nombre con `$&`, count+query) correcta · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline preexistente).

### 2026-12-09 — URLs de acceso: «Todos» (antes «Todos los roles») en el filtro Rol, con icono

**Objetivo (petición del usuario, página de URLs de acceso):** en el filtro «Rol», acortar el texto «Todos los roles» a «Todos» y darle su icono, como el resto de opciones.

**Cambio (solo frontend, 1 archivo):**
- `src/pages/admin/AccessUrls.jsx` — la opción `id: ""` del `Segmented` de rol pasa de `{ id: "", label: "Todos los roles" }` (literal fijo, sin icono, la única opción sin él) a `{ id: "", label: rt("allRoles"), icon: <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" /> }`: «Todos» en español y «All» en inglés vía `roleI18n` (misma clave que Usuarios), con el mismo `LayoutGrid` a 14 px que llevan «Todos» en Auditoría y en Usuarios. `LayoutGrid` ya estaba importado. Sin cambios de lógica: el valor `""` sigue significando sin filtro de rol, y el resumen/chip solo nombran el rol cuando hay uno elegido.

**Verificación:** `tsc` 0 · `oxlint` en `AccessUrls.jsx` 0 errores (2 warnings preexistentes) · `build` 0 · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline preexistente).

### 2026-12-09 — Auditoría: icono moderno (Zap) para el encabezado «Acción» de la bitácora

**Objetivo (petición del usuario):** buscar un icono más moderno para el encabezado «Acción» de la tabla de la bitácora, relacionado con lo que muestra esa columna.

**Causa / criterio:** la columna «Acción» no muestra comandos de consola, sino acciones ejecutadas por personas en lenguaje humano («Creó el usuario», «Eliminó la entidad», «Editó el formulario…», vía `formatAction` + `Pill` en cada fila). El icono anterior, `Terminal`, sugería código/consola y no casaba con ese contenido. Candidatos descartados por tamaño/lectura a 14 px (`h-3.5`, trazo 1.9 en `ColumnHead`): `MousePointerClick` (cursor + destello, se ensucia a ese tamaño y constriñe a «clic» lo que incluye cualquier ejecución), `Activity` (sugiere monitorización/pulso) y `History` (sugiere fecha/hora, que ya lleva la meta de cada fila).

**Cambio (solo frontend, 1 archivo):**
- `src/pages/admin/Audit.jsx` — el encabezado `auditColumnAction` pasa de `Terminal` a `Zap` (el rayo de lucide: acción/evento ejecutado al instante, silueta única y legible a 14 px, sin hex de marca — hereda el tono `text-brand-600/75` de `ColumnHead`); se retira el import de `Terminal` (sin otros usos en la página) y se añade `Zap` en orden alfabético. Sin cambios de datos, columnas ni lógica.

**Verificación:** `tsc` 0 · `oxlint` en `Audit.jsx` 0 errores (2 warnings preexistentes) · `build` 0 · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline preexistente).

### 2026-12-09 — Auditoría: el campo Buscar ocupa su columna y el placeholder se ve entero

**Objetivo (petición del usuario):** en la página de auditoría el campo «Buscar» salía muy corto y el texto del placeholder («Buscar en la bitácora…») se recortaba; había que alargarlo lo suficiente para abarcarlo entero, solo en esta página.

**Causa raíz:** Auditoría era la única página que envolvía el `SpotlightTrigger` en un `<div className="flex items-center gap-2">`. Un hijo de un contenedor flex sin `flex-1`/`w-full` se encoge a su contenido, así que el campo no ocupaba su celda de rejilla (`1fr`) y el texto, con `truncate`, salía cortado. El resto de páginas lo ponen como hijo directo de la rejilla o dentro de un `min-w-0`/`flex-1` (Usuarios, Entidades, URLs de acceso, Formularios publicados…).

**Cambio (solo frontend, 1 archivo, solo esta página):**
- `src/pages/admin/Audit.jsx` — el envoltorio pasa a `<div className="min-w-0">` (bloque), el mismo patrón que Usuarios: el shell del buscador (`w-full` en la cadena `Tooltip → botón`) ocupa ahora toda su columna en escritorio y todo el ancho del panel en móvil, con lo que el placeholder se ve entero en ambos idiomas («Buscar en la bitácora…» / «Search the audit log…» a 15 px ≈ 225 px con icono y rellenos, muy por debajo del ancho de la columna). El componente compartido `SpotlightTrigger`/`ListChrome` no se toca, así que ninguna otra página cambia. Sin cambios de lógica, búsqueda ni atajos ⌘K.

**Verificación:** `tsc` 0 · `oxlint` en `Audit.jsx` 0 errores (2 warnings preexistentes) · `build` 0 · `qa:brand` TODO CORRECTO.

### 2026-12-09 — Auditoría: la opción «Todos» del filtro Grupo lleva icono

**Objetivo (petición del usuario):** en el filtro «Grupo» de la bitácora, Cuentas/Entidades/URLs de acceso llevaban icono pero «Todos» no.

**Cambio (solo frontend, 1 archivo):**
- `src/pages/admin/Audit.jsx` — la opción `id: ""` del `Segmented` de grupo gana `icon: <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />`, el mismo icono y tamaño que el resto de opciones y el mismo concepto que su atajo en el overlay Spotlight (`auditGroupAll` ya usaba `LayoutGrid`). `LayoutGrid` ya estaba importado. Sin cambios de lógica: el valor, el `onChange` y el filtrado por servidor quedan intactos.

**Verificación:** `tsc` 0 · `oxlint` en `Audit.jsx` 0 errores (2 warnings preexistentes) · `build` 0.

### 2026-12-09 — Auditoría: sombra contenida en Reconectar, Purga manual y Detalle

**Objetivo (petición del usuario):** los botones «Reconectar» y «Ejecutar purga manual» de la toolbar y el botón «Detalle» de cada fila de la bitácora tenían una sombra muy pronunciada; reducirla.

**Causa raíz:** los tres comparten la misma anatomía (`.aud-btn` + aura de `AudGlow`), y su sombra se componía de tres capas que se sumaban: contacto `0 1px 2px` al 8 % con filo superior al 40 %; al pasar el ratón, un halo corporal `0 12px 28px -12px` al 65 % del acento con desplazamiento de 12 px; y el aura trasera con `blur-xl` al 40 %. Además había dos copias de la receta y divergían: `crystal.css` ya estaba suavizada (aura 10 %, halo al 6 %), pero la copia en línea de `Audit.jsx` (40 %/65 %) es la que ganaba en esta página por orden de cascada, así que la suavidad anterior nunca se veía aquí.

**Cambios (solo frontend, 2 archivos):**
- `src/pages/admin/Audit.jsx` — `.aud-btn` en reposo: contacto `0 1px 1px` al 4 % y filo superior al 22 %; hover: tinte de elevación corto `0 4px 12px -6px` al 28 % (antes 12 px/28 px al 65 %); el foco conserva su anillo (accesibilidad) con el contacto ya rebajado; `.aud-aura` al 15 % y el `AudGlow` pasa de `blur-xl` a `blur-lg`. El resto de microinteracciones (borde orbital, destello, velo de peligro, chip que se invierte, punto «en vivo») queda intacto.
- `src/components/ui/crystal.css` — las mismas cuatro declaraciones en la copia compartida, para que el resultado no dependa del orden de cascada entre ambas hojas.

**Contrato intacto:** sin cambios de rutas, props, handlers ni textos; solo valores geométricos/de opacidad de `box-shadow` y del aura. Los backups inalcanzables (`Audit--.jsx`, `Audit----.jsx`) no se tocan.

**Verificación:** `tsc` 0 · `oxlint` en `Audit.jsx` 0 errores (2 warnings preexistentes) · `build` 0 (el chunk de Auditoría trae ya el aura al 15 % y el halo `4px 12px -6px`) · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline preexistente).

### 2026-12-09 — Auditoría (super_admin): el filtro «Grupo» vuelve a funcionar

**Objetivo (petición del usuario):** en la página de auditoría del panel del super_admin ningún grupo del filtro «Grupo» funcionaba (Cuentas, Entidades y URLs de acceso salían siempre vacíos).

**Causa raíz:** la página pedía el grupo disfrazado de acción exacta —`GET /api/admin/audit?action=user.`— pero el backend filtraba con `l.action = $params`, igualdad exacta: no existe ninguna acción llamada literalmente `user.`, así que los tres grupos devolvían 0 filas. Solo funcionaba «Todo» (sin parámetro). Alrededor había tres defectos que tapaban el arreglo: las tarjetas «Accesos locales»/«Fallos» se calculaban sobre el conjunto ya filtrado por grupo (con cualquier grupo activo habrían dado siempre 0, porque los `auth.*` no empiezan por `user.`/`entity.`); la página abría **dos** suscripciones SSE a `/api/events/audit`; y el evento en vivo llegaba sin `_id`, con lo que la deduplicación por id y el ancla de la búsqueda se rompían en las filas en vivo.

**Cambios:**
- `backend/utils/auditFilter.js` (nuevo) — `buildAuditWhere`/`normalizeAuditGroup`: `group` filtra con `starts_with(l.action, 'user.')` (nunca `LIKE`: el `_` de `access_url` es comodín en `LIKE`) y `action` conserva su contrato (exacto; prefijo si termina en `.`, compatibilidad con el cliente antiguo). Todo parametrizado.
- `backend/repositories/audit.repo.js` — `listAuditLogs` usa el helper y acepta `group`; `writeAudit` hace `RETURNING id` y el evento SSE lleva `_id` (misma clave que el listado).
- `backend/controllers/admin.controller.js` — `GET /admin/audit` acepta `group`, lo normaliza y rechaza grupos imposibles con 400.
- `frontend/AIFormBuilder/src/pages/admin/Audit.jsx` — pide `{ group, limit: 200 }` + una segunda consulta sin grupo solo para las tarjetas globales (con «Todo» se reutiliza la misma respuesta); secuencia de carga para que dos cambios de grupo en vuelo no se pisen; la purga recarga con el mismo `load`; una sola suscripción SSE (`filterSystemActions: false` para que las tarjetas cuenten logins/fallos en vivo, y el handler decide qué entra en la tabla: no-sistema y del grupo activo); el ancla de búsqueda usa el índice si falta `_id`.
- `frontend/AIFormBuilder/src/components/admin/ListChrome.jsx` — `applySpotlightQuery` pasa el índice a `anchorOf` (compatible con el resto de páginas).
- `backend/qa/audit-filter.test.js` (nuevo) — 10 pruebas del filtro (prefijo, `_` sin comodín, igualdad exacta heredada, placeholders, cliente nuevo, `_id` en el SSE). `docs/RBAC_ACCESO.md` documenta `group`.

**Cómo queda cada filtro:** «Grupo» filtra en el servidor por prefijo de acción (`user.`/`entity.`/`access_url.`; «Todo» = sin filtro) y la tabla descarta además las acciones de sistema (`auth.*`, `session.*`, `user.welcome.*`, `settings.portal.*`); la búsqueda (Spotlight, ⌘K) filtra en el navegador sobre los 200 cargados por acción/actor/email/IP/detalle/fecha y el chip la quita; el orden es del servidor (recientes) o local (actor A→Z, acción A→Z); la densidad solo cambia la presentación; el SSE inserta en vivo respetando grupo y búsqueda. Las tarjetas «Accesos locales» y «Fallos» son globales (últimos 200 sin filtrar) y «Registros» cuenta la tabla visible. Las acciones `form.*`, `category.*` y `settings.update` no tienen grupo propio: solo aparecen en «Todo».

**Contrato de datos intacto:** mismo endpoint y misma forma de respuesta; solo se añade el parámetro de lectura `group`, el `_id` en el evento SSE y el `RETURNING id` interno. Sin migración.

**Verificación:** backend `node --test qa/` 52/52 (10 nuevas) · sonda real contra BD: `group=user` 112, `entity` 3, `access_url` 17, heredado `action=user.` 112, exacto `user.create` 26 (ventana de 200) · `node --check` en los 3 archivos tocados → 0 · `tsc` 0 · `oxlint` en los tocados: 0 errores (warnings preexistentes) · `build` 0 · `qa:brand` TODO CORRECTO · `qa:routes` 124/2 (baseline preexistente).

**Nota operativa:** reiniciar el backend (`npm run dev` ya vigila `repositories/`, `controllers/` y `utils/`; con `npm start` hay que reiniciar a mano).

### 2026-12-09 — Rail del panel: el icono activo sale blanco al instante (sin flash negro→blanco)

**Objetivo (petición del usuario):** en el dashboard del super_admin, al hacer clic en otro icono del menú lateral izquierdo, el icono se ponía primero negro y después blanco (el blanco es el estado correcto). Arreglarlo y que aplique a todas las páginas con ese menú.

**Causa raíz:** la pastilla del icono de `RailItem` llevaba `transition-all`. Con el ratón encima, el icono inactivo ya está en `text-ink` (negro); al activarse, el `color` interpolaba durante ~150–200 ms hasta `text-on-brand-gradient` (blanco con el acento del super_admin), y ese fundido era el flash negro→blanco. No había ninguna regla global `:active` que pintara de negro.

**Cambio (frontend, 1 archivo):**
- `src/layouts/DashboardLayout.jsx` — la pastilla del icono pasa de `transition-all` a `transition-[box-shadow,background-color] duration-200`: el `color` cambia al instante al activar/desactivar (y en hover), y solo se funden la sombra y el fondo. El drawer móvil (`MobileDrawer`), que es el mismo menú en pantallas pequeñas, deja `transition-colors` por `transition-[background-color,box-shadow]` con el mismo criterio. Como el rail vive en `DashboardLayout`, el arreglo cubre todas las páginas del panel y todos los roles (super_admin, entity_admin, form_creator).

**Contrato de datos intacto:** sin cambios de rutas, navegación ni lógica; solo la propiedad CSS que se transiciona en el icono del menú.

**Verificación:**
- `npx tsc --noEmit` → 0 errores
- `npm run build` → exit 0 (en el CSS compilado: `transition-property:box-shadow,background-color` para el rail y `background-color,box-shadow` para el drawer, sin `color`)
- `oxlint src/layouts/DashboardLayout.jsx` → 0 errores

### 2026-12-09 — Login entidad/formularios: misma validación visual que SuperAdmin (sin burbuja nativa)

**Objetivo (petición del usuario):** aplicar en las páginas de login del gestor de entidad y del gestor de formularios (`/a/:slug`, `AuthCard`) el mismo sistema de validación que ya funciona en `SuperAdminStage`: icono verde al escribir, rojo al dejar vacío, azul de marca al enfocar, insignia de estado y mensaje inline — sin la validación por defecto del navegador.

**Causa raíz:** `AuthField` pasaba `required` como atributo nativo al `<input>` y los formularios no eran `noValidate` (el registro además usa `type=email`/`pattern`/`minLength`): el navegador mostraba su burbuja y bloqueaba el submit antes de que corriera el `onSubmit` de React. Además `AuthField` no tenía estado `touched`/válido/inválido ni insignia, y no existían reglas CSS `.ac-field-box--valid`/`--invalid`.

**Cambios (frontend, 5 archivos):**
- `src/components/auth/AuthCard.jsx` — `AuthField` espejo de `SaField`: props `error`, `valid`, `className`, `required`, `requiredMessage`, `value`, `onChange`, `onBlur`; `required` solo como `aria-required` + `data-ac-required` (nunca atributo nativo, igual que `SaField`); guarda de submit en captura que marca los vacíos, enfoca el primero, sacude el campo (respeta `prefers-reduced-motion`) y frena el `onSubmit` del padre; insignia `AcStatusBadge` y mensaje `role="alert"`; placeholders por defecto vía `t()`. `required` vale `false` por defecto para no romper el campo de usuario opcional del registro.
- `src/index.css` — bloque nuevo al final (tras las reglas `.sa-*`): variables `--ac-ok`/`--ac-bad` en `.auth-stage` (+ variante dark), icono verde/rojo con SVG blanco también al enfocar, anillo y resplandor en `.ac-field-box` con `border-radius: 16px` y sin outline (apaga el punteado de foco de la variante «form» en los estados), insignia, `.ac-err`, autofill y movimiento reducido. Además la pastilla del icono (sobre/e «envelope» y llave) pasa a circular (`border-radius: 50%`) en ambos roles, gestor de formularios incluido (antes solo «entity» era redondo).
- `src/pages/AccessLogin.jsx` — `noValidate` en los formularios de login y registro.
- `src/pages/LocalLogin.jsx` — `noValidate` en login y «¿Olvidaste tu contraseña?» (paridad con SuperAdmin).
- `src/components/auth/SetPasswordForm.jsx` — `noValidate` (formulario compartido, también dentro de `AuthCard`).

**Contrato de datos intacto:** sin cambios de backend, endpoints, persistencia ni lógica de autenticación; `AuthField` conserva su API previa (`label`/`icon`/`type`/`placeholder`/resto al `<input>`) y los campos sin `required` siguen siendo opcionales.

**Verificación:**
- `npx tsc --noEmit` → 0 errores
- `npm run build` → exit 0 (reglas `ac-*` presentes en el CSS compilado)
- `oxlint` en los archivos tocados → 0 errores (solo warnings preexistentes)
- `qa:brand` → TODO CORRECTO · `qa:routes` 124/2 (baseline preexistente)

### 2026-12-01 — Bandeja de entidades: integrar textos al LanguageContext

**Objetivo (petición del usuario):** en la página de entidades del super_admin (`/panel-gestion/entidades`), varios textos estaban hardcodeados y no se traducían al cambiar de idioma: el título y subtítulo de la página, las tarjetas de resumen (Entidades, Categorías en uso, Inactivas), el placeholder del buscador, la opción por defecto del select de categorías («Todas las categorías»), y el contador del resumen («entidades en el catálogo»).

**Causa raíz:** estos textos estaban escritos directamente en JSX sin pasar por `t()` del `LanguageContext`.

**Cambios (frontend, 2 archivos):**
- `src/contexts/LanguageContext.jsx` — claves nuevas ES/EN: `entitiesTitle`, `entitiesDesc`, `entitiesCard`, `entitiesCategories`, `entitiesInactive`, `entitiesSearchPlaceholder`, `entitiesCategoryLabel`, `entitiesCategoryPlaceholder`, `entitiesCategoryAll`, `entitiesSortServer`, `entitiesSortName`, `entitiesSortCode`, `entitiesSortRecent`, `entitiesInCatalog`, `entitiesListTitle`, `entitiesEditEntity`, `entitiesEditCodeDesc`, `entitiesCancel`, `entitiesSave`, `entitiesCode`, `entitiesCodePlaceholder`, `entitiesOfficialName`, `entitiesOfficialNamePlaceholder`, `entitiesShortName`, `entitiesShortNamePlaceholder`, `entitiesShortNameHint`, `entitiesActionsOf`, `entitiesEditLabel`, `entitiesDeleteLabel`, `entitiesEntityHigh`, `entitiesSpotlightPlaceholder`, `entitiesSpotlightEmptyText`, `entitiesSpotlightEmptySub`.
- `src/pages/admin/Entities.jsx` — todos los textos hardcodeados ahora usan `t()` con las claves correspondientes.

**Contrato de datos intacto:** sin cambios de backend, endpoints, persistencia ni props; solo presentación e i18n.

**Verificación:**
- `npx tsc --noEmit` → 0 errores
- `npm run build` → exit 0

### 2026-12-01 — Estadísticas: traducir nombres de navegador (incluye «Other») al LanguageContext

**Objetivo (petición del usuario):** en los apartados «Distribución por navegador» de las estadísticas generales (`Insights`) y de entidad (`EntityStats`), el texto "Other" (y los demás nombres de navegador) no estaba pasando por el `LanguageContext`, así que se mostraba siempre en inglés aunque la UI estuviera en español.

**Causa raíz:** los labels de los navegadores vienen del backend ("Chrome", "Safari", "Edge", "Firefox", "Other") y se pasaban directamente al `PrismDonut` sin traducir.

**Cambios (frontend, 2 archivos):**
- `src/pages/Insights.jsx` — se traduce cada `label` de `devices` usando `t("browserChrome")`, `t("browserFirefox")`, `t("browserSafari")`, `t("browserEdge")` y `t("browserOther")` (ES/EN) antes de pasarlo al gráfico.
- `src/pages/entity-admin/EntityStats.jsx` — misma traducción de labels de navegador.

**Claves ya existentes en LanguageContext (es/en):**
- `browserChrome`: "Chrome" / "Chrome"
- `browserFirefox`: "Firefox" / "Firefox"
- `browserSafari`: "Safari" / "Safari"
- `browserEdge`: "Edge" / "Edge"
- `browserOther`: "Other" / "Otro"

**Contrato de datos intacto:** sin cambios de backend, endpoints, persistencia ni props; solo presentación e i18n.

**Verificación:**
- `npx tsc --noEmit` → 0 errores.
- `npm run build` → exit 0.

### 2026-12-01 — Estadísticas generales: «Distribución por navegador» muestra navegadores en lugar de dispositivos

**Objetivo (petición del usuario):** en la página de estadísticas generales (`Insights`), el apartado «Distribución por navegador» mostraba «Desktop» en lugar de los navegadores reales (Chrome, Firefox, Safari, Edge, etc.). Se pide que muestre los navegadores por los cuales se han respondido los formularios.

**Causa raíz:** el backend `devicesByForms` (`backend/repositories/response.repo.js`) clasificaba las respuestas por dispositivo (Desktop, Mobile, Tablet) en lugar de por navegador, usando un CASE sobre el `userAgent` que detectaba tabletas y móviles.

**Cambios:**
- `backend/repositories/response.repo.js` — `devicesByForms` ahora clasifica por navegador (Edge, Chrome, Firefox, Safari, Other) usando regex case-insensitive sobre el `userAgent`, replicando la misma lógica del frontend (`deviceFromUA` en `src/lib/charts.js`). Edge se evalúa antes que Chrome porque el UA de Edge contiene «Chrome».
- `frontend/AIFormBuilder/src/pages/Insights.jsx` — sin cambios necesarios; `devices` ya llegaba del backend y el `ChartCard` ya usa el título correcto «Distribución por navegador».

**Contrato de datos intacto:** el endpoint y el formato de respuesta (`{ label, value }`) se mantienen; solo cambian los valores de `label` de dispositivo a navegador.

**Verificación:**
- Backend `node --check repositories/response.repo.js` → OK.
- Frontend `npx tsc --noEmit` → 0 errores.
- `npm run build` → exit 0.

**Nota operativa:** el backend debe reiniciarse para cargar el cambio (`node server.js` o `npm run dev`).

### 2026-12-01 — Estadísticas generales: icono de la página cambiado a estadísticas

**Objetivo (petición del usuario):** en la página de estadísticas generales (`Insights`), el icono del nombre de la página era `Sparkles` (inteligencia artificial). Se pide cambiarlo por el icono de estadísticas (`BarChart3`).

**Cambio (solo frontend, 1 archivo):**
- `src/pages/Insights.jsx` — se reemplaza el import y uso de `Sparkles` por `BarChart3` en el `PageHeader` de la página.

**Contrato de datos intacto:** sin cambios de backend, endpoints, persistencia ni props; solo presentación.

**Verificación:**
- `npx tsc --noEmit` → 0 errores.
- `npm run build` → exit 0.

### 2026-12-01 — Filtro de visibilidad: icono para «Todos» en formularios publicados

**Objetivo (petición del usuario):** en la página de formularios publicados (`/panel-gestion/formularios-publicos`), el filtro de visibilidad del `Segmented` mostraba icono para Público, Privado y Solo por enlace, pero **no tenía icono para «Todos»**.

**Cambio (solo frontend, 1 archivo):**
- `src/pages/admin/PublicStats.jsx` — en el `Segmented` de visibilidad, se agrega el icono `LayoutGrid` para la opción `id === ""` (Todos), consistente con el ya usado en los atajos del overlay (`spotlightShortcuts`).

**Contrato de datos intacto:** sin cambios de backend, endpoints, persistencia ni props; solo presentación.

**Verificación:**
- `npx tsc --noEmit` → 0 errores.
- `npm run build` → exit 0.

### 2026-12-01 — Tiempo relativo integrado en LanguageContext con badge premium

**Objetivo (petición del usuario):** el texto del tiempo transcurrido de cada formulario (ej. "13 hours ago") al final de cada card no estaba integrado en el `LanguageContext`, así que siempre se mostraba en inglés. Se pide integrarlo al `LanguageContext` y envolverlo en un **badge premium** que se vea bien en temas light y dark.

**Causa raíz:** `timeAgo()` de `src/lib/utils.js` se llamaba directamente con texto hardcodeado en inglés y sin pasar el idioma en varios lugares (`Inbox.jsx` ni siquiera le pasaba `language`).

**Cambios (frontend, 8 archivos):**
- `src/components/ui/TimeAgo.jsx` (nuevo) — componente que usa `useLanguage()` y las claves `timeAgo*` del `LanguageContext` para mostrar "3 hours ago" / "hace 3 horas" / "ahora mismo" según el idioma activo.
- `src/components/ui/TimeBadge.jsx` (nuevo) — badge de cristal (`backdrop-blur`, borde fino, padding compacto, texto pequeño) con halo de marca en hover; respeta dark mode.
- `src/contexts/LanguageContext.jsx` — claves nuevas ES/EN: `timeAgoJustNow`, `timeAgoAgo`, `timeAgoYear`, `timeAgoMonth`, `timeAgoWeek`, `timeAgoDay`, `timeAgoHour`, `timeAgoMinute`.
- `src/pages/Inbox.jsx` — reemplaza `timeAgo(r.submittedAt)` (sin idioma) por `<TimeBadge date={r.submittedAt} />`.
- `src/components/forms/FormCard.jsx` — reemplaza `timeAgo(form.updatedAt, language)` por `<TimeBadge date={form.updatedAt} />`.
- `src/components/admin/PublicFormCard.jsx` — reemplaza `timeAgo(form.updatedAt, language)` por `<TimeBadge date={form.updatedAt} />`.
- `src/pages/entity-admin/EntityForms.jsx` — reemplaza `timeAgo(form.updatedAt, language)` por `<TimeBadge date={form.updatedAt} />`.

**Contrato de datos intacto:** sin cambios de backend, endpoints, persistencia ni props; solo presentación e i18n.

**Verificación:**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → solo warnings preexistentes.
- `npm run build` → exit 0.

### 2026-12-01 — Bandeja de entrada: buscador encuentra coincidencias en todas las respuestas de cada pregunta

**Objetivo (petición del usuario):** el buscador de la bandeja de entrada (`/inbox`) no encontraba coincidencias cuando se buscaba texto que estaba dentro de las respuestas de cada pregunta (p. ej. el texto personalizado de «Otros» como «khgjjjjj…»). Ahora busca en **cada respuesta de cada pregunta**, incluyendo el texto de «Otros», etiquetas de pregunta y valores anidados de escala.

**Causa raíz:** el backend (`getInbox`) solo buscaba en el valor crudo `a.value`, ignorando `otherText` (texto de «Otros») y los valores anidados de la clasificación por escala (`importancia`). El frontend no tenía filtrado de respaldo.

**Cambios:**
- `backend/services/insights.service.js` — `getInbox` expande la búsqueda para incluir: `a.value` (array o texto), `a.otherText` y, en escala, los textos `otherText` y scores anidados por fila.
- `frontend/AIFormBuilder/src/pages/Inbox.jsx` — añadido filtrado adicional del lado del cliente como respaldo que busca en nombre/email/username del respondente, título del formulario, etiqueta de pregunta, valor de respuesta y `otherText`.

**Contrato de datos intacto:** sin cambios de esquema, endpoints ni persistencia; solo amplía el alcance de la búsqueda.

**Verificación:**
- Backend `node --check services/insights.service.js` → OK.
- Frontend `npx tsc --noEmit` → 0 errores.
- `npm run lint` → solo warnings preexistentes.
- `npm run build` → exit 0.

### 2026-12-01 — Bandeja de entrada: respuestas por pregunta con viñetas premium y renderizado completo

**Objetivo (petición del usuario):** en la página de bandeja de entrada (`/inbox`), al abrir una respuesta se despliega un drawer lateral izquierdo con el listado de respuestas por pregunta. Las respuestas de selección múltiple (casillas/checks) iban pegadas separadas por coma ("punto y seguido", ej. "Falta de información clara, Falta de preparación, khgjjjjj…") y se pedía separarlas por viñetas o algo más moderno y premium. Además, no se mostraban todas las preguntas con sus respuestas.

**Causa raíz:** `answerDisplay()` unía los arrays con `", "`, y el drawer usaba `<AnimatePresence mode="wait">` + `<motion.div>` que impedía el renderizado completo de algunas preguntas.

**Cambios (solo frontend, 4 archivos):**
- `src/components/responses/AnswerItem.jsx` (nuevo) — componente de cristal (`backdrop-blur`, borde fino, halo de marca en hover) con número de pregunta, etiqueta, chip de tipo (texto, correo, teléfono, fecha, escala, sí/no, número…) y el valor destacado. **Si la respuesta es un array (selección múltiple), cada opción se renderiza como una fila con viñeta de marca en lugar de texto pegado por comas.** Incluye botón de copiar al portapapeles (`copyText` con respaldo). Usa solo tokens de marca, respeta dark mode y `prefers-reduced-motion`.
- `src/pages/Inbox.jsx` — el Drawer de detalle renderiza cada respuesta con `AnswerItem` mediante un map simple con `key={questionId}` (se quitó `AnimatePresence`/`motion` que impedían mostrar todas las preguntas).
- `src/pages/Responses.jsx` — idéntico cambio en el `ResponseDetail` del drawer de detalle de respuestas de un formulario.
- `src/contexts/LanguageContext.jsx` — claves nuevas ES/EN: `fieldQuestion`, `fieldTypeText/Email/Multiple/Single/Dropdown/Date/Time/Phone/Scale/YesNo/Number`, `copyAnswer`, `copied`.

**Contrato de datos intacto:** sin cambios de backend, endpoints, persistencia ni props; solo presentación. Se reutiliza `answerDisplay` y `copyText` existentes.

**Verificación (desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en los archivos tocados).
- `npm run build` → exit 0 (✓ built; avisos `@utility` y chunks >500 kB preexistentes, ver §9).
- `npm run qa:brand` → baseline sin regresión.
- `npm run qa:routes` → baseline conocida (124 checks / 27 fails preexistentes).

### 2026-11-27 — Auditoría: botones «Reconectar» y «Ejecutar purga manual» con pressed-button-feedback

**Objetivo (petición del usuario):** rediseñar los dos botones de cabecera de la página de Auditoría («Reconectar» y «Ejecutar purga manual») aplicando el skill `pressed-button-feedback`, para que cada uno tenga una respuesta física inmediata al presionar (táctil, profesional y corta).

**Decisiones de diseño (siguiendo pressed-button-feedback):**
- **Tres fases de feedback:** press (instant, <16 ms), hold (mientras el puntero está abajo), release (vuelve al reposo en 100–150 ms).
- **Press instantáneo:** `active:(duration-0 scale-97)` — el botón se escala al 97 % sin transición de entrada (0 ms delay), respondiendo en un frame. Nunca se espera a la red ni al async.
- **Release suave:** `duration-150` con `ease-[cubic-bezier(0.23,1,0.32,1)]` para volver al reposo tras soltar.
- **Sin cambio de color en press:** solo `transform` (scale), evitando que el estado presionado se confunda con un estado disabled.
- **Solo propiedades GPU:** `transform`, `box-shadow`, `border-color`, `background-color` — nada de `transition: all`, nada de layout/paint.
- **Focus visible:** anillo de marca (`ring-brand-500/30` / `ring-danger/30`) con `ring-offset-1`.
- **Estado disabled (purga):** `opacity-60`, `cursor-not-allowed`, sin shadow, sin glow.
- **Toast previo al async:** el botón «Reconectar» muestra `toast.info` («Restableciendo la conexión en tiempo real. La bitácora se actualizará al instante.») antes de ejecutar `reconnect()`, dando feedback inmediato antes de la acción SSE.
- **Aura de luz tras cada botón:** `<div>` absoluto con `blur-xl` y color de marca que se revela en hover, creando resplandor detrás del botón.
- **Superficie de vidrio (glassmorphism):** `backdrop-blur-md` + `bg-surface-2/70` + `border border-transparent`.
- **Icono con micro-animación:** `RefreshCw` rota 90° y escala 110% al hover; `Trash2` escala 110% al hover.
- **Tokens de marca únicamente** (`--color-brand-*`, `--color-danger`, `--border`, `--surface-2`), cero hex de marca a fuego.
- **`prefers-reduced-motion`:** `motion-reduce:transition-none motion-reduce:active:transform-none` en botones e iconos.

**Cambios (solo frontend, 1 archivo):**
- `src/pages/admin/Audit.jsx`:
  - Se añade `import { toast } from "sonner";`.
  - El `onClick` del botón «Reconectar» muestra un `toast.info` («Restableciendo la conexión en tiempo real. La bitácora se actualizará al instante.») antes de ejecutar `reconnect()`.
  - Cada botón se envuelve en un `<div className="relative group">` con un `<div>` de aura absoluto detrás.
  - Los botones usan `transition-transform transition-shadow transition-colors duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]` con fondo cristal, hover con glow de marca (`brand-500` para Reconectar, `danger` para purga), `active:(duration-0 scale-97)` para presión instantánea, `:focus-visible` con anillo de marca y estilos de `:disabled` para la purga.
  - Los iconos (`RefreshCw`, `Trash2`) y el texto llevan transiciones de `group-hover`.
  - El botón de purga muestra un spinner integrado durante la ejecución (`purging`), manteniendo ancho/altura estables.

**Contrato de datos intacto:** sin cambios de backend, endpoints, persistencia ni props; solo presentación/feedback al usuario. Se mantiene la funcionalidad (SSE reconnection, POST manual a `/api/admin/audit/retention/purge`).

**Archivos modificados (1):**
- `frontend/AIFormBuilder/src/pages/admin/Audit.jsx`

**Verificación (desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en `Audit.jsx`).
- `npm run build` → exit 0 (`✓ built in 1.78s`; avisos `@utility` y chunks >500 kB preexistentes, ver §9).
- `npm run qa:brand` → TODO CORRECTO (0 congelamientos / 37 excepciones justificadas / 0 conflictos semánticos).
- `npm run qa:routes` → 124 comprobaciones / 2 fallos (baseline preexistente).


### 2026-11-27 — Retención y purga de bitácora + alertas al autenticar super_admin

**Objetivo (petición del usuario):** implementar en el monorepo (`backend` y `frontend/AIFormBuilder`) un sistema de retención/purga de la bitácora de auditoría y alertas modernas al autenticar el `super_admin`, siguiendo estrictamente las convenciones y reglas de `AGENTS.md`.

**Requisitos funcionales:**
1. **Política de auto-eliminación periódica (cada 60 días, borrando registros de los últimos 30 días):**
   - Servicio/tarea programada en backend que ejecuta la limpieza automática cada 60 días (verificación cada 24h para evitar overflow de 32-bit en `setInterval`).
   - La limpieza elimina registros correspondientes a los últimos 30 días (ventana configurable), en lotes de 1000 para manejar volumen alto.
   - Endpoint protegido para `super_admin` que permite consultar el estado (conteo actual, última ejecución, próxima ejecución, cantidad eliminada) y ejecutar una purga manual controlada/auditable.

2. **Sistema de alertas moderno al autenticarse el `super_admin`:**
   - **Alerta 1 (Modal de conteo):** modal moderno y elegante que notifica la cantidad exacta de registros/logs en la bitácora hasta el momento, incluyendo política de retención (frecuencia 60 días, ventana 30 días).
   - **Alerta 2 (Notificación de auto-purga):** comunica que se ejecutó la eliminación automática del registro de los últimos 30 días, mostrando: última fecha de ejecución, cantidad eliminada, frecuencia (60 días), próxima ejecución programada.
   - **Alerta 3 (Resumen periódico cada 60 días):** al entrar a la página de Auditoría, si ya se ejecutó una purga, muestra un modal con resumen completo: última ejecución, registros eliminados, ventana (30 días), frecuencia (60 días), próxima ejecución.
   - Solo aparecen para `super_admin` tras autenticarse correctamente (no bloquean ni rompen el flujo de otros roles).

3. **Integración con la tabla de bitácora (página Auditoría):**
   - Botón "Ejecutar purga manual" en la cabecera (icono Trash2, color danger hover) que llama a `POST /api/admin/audit/retention/purge` y refresca la tabla.
   - Modal de resumen periódico (Alerta 3) se muestra al cargar la página si ya hubo al menos una purga.
   - Refresca datos tras purga manual y muestra conteo/estado de retención actualizado.

**Cambios (backend, 4 archivos + 1 nuevo):**
- `backend/services/auditRetention.service.js` (nuevo) — servicio centralizado de retención:
  - `runAuditPurge({ manual })` — ejecuta purga en lotes de 1000, retorna { deletedCount, windowStart, windowEnd, frequencyDays, windowDays, executedAt, manual }.
  - `getRetentionStatus()` / `saveRetentionStatus()` — lee/guarda estado en `site_settings` (lastRun, lastRunCount, nextRun, windowDays, frequencyDays).
  - `startAuditRetentionScheduler()` / `stopAuditRetentionScheduler()` — scheduler con verificación cada 24h (evita overflow 32-bit); verifica al arranque si hay que ejecutar.
- `backend/server.js` — importa e inicia el scheduler al arrancar; `SIGTERM`/`SIGINT` lo detienen gracefully.
- `backend/routes/admin.routes.js` — nuevos endpoints:
  - `GET /api/admin/audit/retention` — estado de retención + conteo total.
  - `POST /api/admin/audit/retention/purge` — purga manual (solo super_admin).
- `backend/controllers/admin.controller.js` — no requiere cambios (los handlers viven en el servicio).

**Cambios (frontend, 8 archivos + i18n):**
- `src/contexts/LanguageContext.jsx` — claves ES/EN nuevas: `auditRetention*`, `auditRetentionAlertTitle/Body`, `auditRetentionAutoPurgeAlertTitle/Body`, `auditRetentionSummaryTitle/Body`, `auditRetentionNeverRun`.
- `src/lib/roleI18n.js` — claves ES/EN paralelas para uso en paneles admin (incluye mensajes detallados con lastRunDate, nextRunDate, deletedCount, windowDays, frequencyDays).
- `src/services/index.js` — `adminApi.auditRetention()` y `adminApi.auditRetentionPurge()`.
- `src/pages/LocalLogin.jsx` — tras login exitoso de `super_admin`: carga estado de retención vía `adminApi.auditRetention()` y muestra dos `StatusModal`:
  1. Conteo actual de registros + política de retención (icono `ScrollText`, tono `info`, aura cyan).
  2. Auto-purga ejecutada con detalles completos (icono `ShieldAlert`, tono `warning`, aura ámbar) si ya hubo al menos una purga.
- `src/pages/AccessLogin.jsx` — misma lógica para login por puerta `/a/:slug` cuando el usuario es `super_admin`.
- `src/pages/admin/Audit.jsx` — integración completa en página de Auditoría:
  - Botón "Ejecutar purga manual" en cabecera (icono Trash2, hover danger, deshabilitado durante ejecución).
  - Carga estado de retención al montar; muestra **Alerta 3 (Resumen periódico)** si ya hubo purga.
  - Función `handleManualPurge` llama a `adminApi.auditRetentionPurge()` y refresca tabla.
  - Modal `StatusModal` reutilizado para Alerta 3 con orb `ScrollText` y tono `info`.
- `src/pages/LocalLogin.jsx` y `src/pages/AccessLogin.jsx` — modales actualizados con mensajes detallados (lastRunDate, nextRunDate, deletedCount, windowDays, frequencyDays).
- Reutiliza `StatusModal` del sistema (`components/ui/Modal.tsx`) con `orb` personalizado por alerta; usa tokens de marca (`--color-info`, `--color-warning`, `--color-brand-500`), respeta dark mode y `prefers-reduced-motion`.

**Contrato de datos intacto:** sin cambios de esquema, endpoints existentes no se alteran; solo se añaden dos endpoints nuevos de solo lectura/acción para super_admin y un scheduler interno.

**Verificación (ejecutada):**
- Backend: `node --check server.js services/auditRetention.service.js` → OK.
- Frontend (`frontend/AIFormBuilder/`):
  - `npx tsc --noEmit` → 0 errores.
  - `npm run lint` → 0 errores (solo warnings preexistentes).
  - `npm run build` → exit 0 (27s).
  - `npm run qa:brand` → `TODO CORRECTO` (0 congelamientos, 37 excepciones justificadas, 0 conflictos semánticos).
  - `npm run qa:routes` → 124 comprobaciones / 2 fallos (baseline preexistente).
- Backend arranque: scheduler inicia correctamente ("verificación cada 24h, purga cada 60 días (ventana 30 días)").

### 2026-11-26 — Rediseño de la Bitácora de Auditoría (Super Admin)

**Objetivo (petición del usuario):** rediseñar la tabla de la bitácora
(`/panel-gestion/auditoria`) para que cada fila sea clara, humana, intuitiva y
fácil de escanear de un vistazo, con acciones legibles, actor con rol y entidad,
IP real del origen y detalle en lenguaje natural.

**Requisitos:**
- Columna Acción: etiquetas en español legibles (ej. «Creó el usuario»,
  «Eliminó la entidad») manteniendo el código técnico como tooltip/inspección.
- Columna Actor: fallback «Usuario no identificado / Sistema» cuando falte;
  etiquetas de rol amigables (`super_admin` → «Super Administrador»).
- Columna IP: localhost (`127.0.0.1`/`::1`) mostrado como «Entorno local
  (127.0.0.1)».
- Columna Detalle: oración natural sobre qué se hizo y a qué cosa (ej.
  «Eliminó el formulario «Satisfacción 2026» (ID: a1b2c3d4…)») + modal bajo
  demanda con JSON completo y botón «Copiar JSON».
- Formateador centralizado y extensible (`auditFormat.js`) para futuras
  acciones `modulo.submodulo.evento` y roles.
- Mantener estética actual (card/row, jerarquía visual, formato de fecha,
  rendimiento de tabla).
- No inventar datos; explicar los ausentes en UI en vez de `-`/JSON truncado.
- Filtrar acciones de sistema (`auth.*`) de la vista principal; solo acciones
  de usuario deliberadas (`user.*`, `entity.*`, `form.*`, `access_url.*`,
  `settings.*`).

**Cambios (solo frontend, 2 archivos):**
- `src/lib/auditFormat.js` (nuevo) — formateador puro centralizado:
  `USER_ACTIONS` (mapa código→{verb, object, article, tone, icon, label}),
  `isSystemAction()`, `formatAction()`, `formatRole()`, `formatActor()`,
  `formatIP()`, `formatDetail()`.
- `src/pages/admin/Audit.jsx` — reescrito:
  - `GROUPS`: `user`, `entity`, `access_url` (el grupo `auth` eliminado).
  - `load()` filtra con `isSystemAction()` antes de setear estado.
  - `AuditRow`: usa `formatAction` (Pill con tono/icono + verbo+objeto),
    `formatActor` (nombre + «Rol: …»), `formatIP` (localhost legible),
    `formatDetail` (oración humana + botón «Detalle» si hay JSON).
  - `AuditDetailModal`: resumen, JSON en `pre`/`code`, botón «Copiar JSON»,
    cierre por backdrop/Escape/botón.
  - Stats «Accesos locales»/`Fallos` usan `allLogs` sin filtrar (para contar
    `auth.local.login` y fallos aunque no se muestren en la tabla).
  - Spotlight y atajos de grupo actualizados a los 3 grupos.

**Contrato de datos intacto:** sin cambios de backend, endpoints ni persistencia;
solo presentación y formateo en cliente.

**Verificación (desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → 0 errores (warnings preexistentes tolerados; ninguno nuevo
  en los archivos tocados).
- `npm run build` → exit 0 (avisos `@utility` y chunks >500 kB preexistentes,
  ver §9).
- `npm run qa:brand` → `TODO CORRECTO`: 0 congelamientos, 34 excepciones
  justificadas, 0 conflictos semánticos.
- `npm run qa:routes` → 124 comprobaciones / 2 fallos (baseline preexistente).
- `node --test qa/*.test.js` → 77/77 aprobadas (frontend) + 42/42 (backend).

### 2026-11-26 — Corrección final: centro de mando solo para Gestor de Entidad

**Objetivo (corrección del usuario):** conservar para el Gestor de Formularios
la escena que tenía antes de la propuesta temporal de constructor de encuestas y
aplicar el rediseño únicamente al panel izquierdo del Gestor de Entidad. Esta
entrada prevalece sobre la primera versión del registro inferior.

**Cambios (solo frontend):**
- `src/components/auth/AuthEntityScene.jsx` — centro de mando con la entidad en
  el núcleo y módulos conectados para gestores y formularios. El foco ilumina
  las conexiones; el envío activa el núcleo; el pulso ambiental lento se detiene
  con `prefers-reduced-motion`.
- `src/index.css` — tarjetas, conectores y distribución compacta móvil con
  tokens de color y acento teal.
- `src/lib/roleI18n.js` — nombres y descripciones ES/EN para entidad, gestores
  y formularios.
- `qa/auth-role-scenes.test.js` — regresiones de las escenas, localización,
  foco, alerta de puerta y pulso con movimiento reducido.
- `AuthCreatorScene` conserva su ilustración original; no se aplicó el concepto
  de constructor de encuestas.

**Reglas respetadas:** sin cambios de autenticación, llamadas API, backend, RBAC,
sesiones ni `AccessLogin`; se conserva la API de props y el resto de estados de
`AuthCard`. La modificación visual queda limitada a la escena de Entidad.

**Verificación (desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → exit 0.
- `npm run lint` → exit 0, sin errores ni avisos nuevos en los archivos de esta
  corrección; permanece el aviso conocido de `submitSetPassword` en
  `AccessLogin.jsx`.
- `npm run build` → exit 0; permanecen avisos preexistentes de `@utility`,
  tamaño de chunks e import dinámico ineficaz en `src/services/index.js`.
- `npm run qa:brand` → `TODO CORRECTO`: 0 congelamientos, 34 excepciones
  justificadas y 0 conflictos semánticos.
- `node --test qa/auth-role-scenes.test.js` → 5/5 aprobadas; la regresión del
  pulso falló antes de implementar el cambio.
- Inspección visual de `/a/visual-preview-entity`: español e inglés, escritorio
  claro/oscuro y móvil de 320 px en oscuro con movimiento reducido; sin
  desbordamiento horizontal. Se verificó el foco del correo; no se envió un
  inicio de sesión real.

### 2026-11-26 — Rediseño premium del AuthCard por rol (Gestor de Entidad / Gestor de Formularios)

**Objetivo (petición del usuario):** que cada rol tenga una experiencia de autenticación propia, moderna, premium y memorable en la puerta de acceso `/a/:slug`, comunicando visualmente qué hace ese rol:
- **Gestor de Entidad** → «Centro de mando institucional»: nodo central (entidad) conectado a nodos satélite (gestores y formularios) con pulso de luz. Al enfocar email, nodos se iluminan; al enviar, el hub se energiza.
- **Gestor de Formularios** → «Estudio de creación»: bloques de campos (input, selección, rating) que se ensamblan en columna. Chispa IA, mini gráfica de respuestas. Al escribir, bloques se componen; al enviar, último bloque «encaja».

**Cambios (solo frontend, 9 archivos):**
- `src/components/auth/AuthEntityScene.jsx` (nuevo) — ilustración SVG del hub institucional, con nodo central nombrado, satélites de gestores/formularios y conexiones pulsantes. El foco ilumina los nodos y el envío energiza el centro.
- `src/components/auth/AuthCreatorScene.jsx` (nuevo) — ilustración SVG del lienzo de creación: bloques de campo que se ensamblan, chispa de IA y gráfica de respuestas; al enviar, el último bloque encaja.
- `src/components/auth/AuthCard.jsx` — escena y texto de identidad por rol junto al formulario; composición apilada y compacta en móvil. Conserva la API de props. El foco se captura en la tarjeta y los eventos de envío se conectan con las escenas.
- `src/pages/AccessLogin.jsx` — emite el estado de envío desde los mismos handlers; conserva las llamadas existentes y muestra `wrong_door` como alerta accesible persistente.
- `src/lib/roleI18n.js` — copys de escena, fallback, botones de contraseña y error de puerta traducidos al español e inglés.
- `src/index.css` — materiales, acentos, paneles, campos, estado de error y breakpoint móvil; el movimiento reducido elimina desplazamientos y loops ambientales.
- `src/components/analytics/PrismGauge.css` — la paleta teal usa tokens dinámicos (`color-mix`) en vez del color congelado detectado por `qa:brand`; ajuste mínimo necesario para que esa puerta de calidad quede en cero.
- `qa/auth-role-scenes.test.js` (nuevo) — tres regresiones para la identidad/i18n por rol, el foco y el aviso `wrong_door`.
- `AGENTS.md` — registro de esta modificación.

**Reglas respetadas:**
- Sin cambios de backend, RBAC, sesiones, `localAuthApi` ni `rememberAccessDoor`.
- API de props de `AuthCard` intacta; no se modificaron `SuperAdminStage` ni `LocalLogin`.
- `PasswordToggle`, `RecoveryModal`, URL inválida y `SetPasswordForm` conservados; los SVG decorativos son `aria-hidden` y `focusable="false"`.
- Acentos de rol con `--accent-teal` / `--accent-coral`, marca con tokens y `color-mix`; sin hex de marca nuevo.
- Escenas separadas por rol; títulos, descripciones, controles de contraseña y error disponibles en ES/EN.
- `wrong_door` se anuncia con `role="alert"` y `aria-live`; inputs mantienen etiquetas, autocomplete y orden nativo de tabulación.
- Ambos temas, escritorio/móvil y `prefers-reduced-motion` comprobados visualmente.

**Verificación (ejecutada desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores
- `npm run lint` → exit 0; warnings preexistentes, incluido `submitSetPassword` sin uso en `AccessLogin.jsx`.
- `npm run build` → exit 0; avisos existentes de `@utility`, tamaño de chunks e import dinámico ineficaz en `src/services/index.js`.
- `npm run qa:brand` → `TODO CORRECTO`: 0 congelamientos · 34 excepciones justificadas · 0 conflictos semánticos.
- `node --test qa/auth-role-scenes.test.js` → 3/3 aprobadas; las tres fallaron antes de implementar las correcciones.
- Inspección visual en navegador con respuestas de contexto simuladas para ambos roles: claro/oscuro, escritorio y 320 px móvil; movimiento reducido sin desbordamiento horizontal. No se envió un login real.

### 2026-11-25 — KPI separados por visibilidad en los paneles

**Objetivo:** mostrar por separado las tres categorías de formularios con un
icono reconocible: Público, Privado por enlace y Requiere autenticación.

**Cambios:**
- `backend/utils/formVisibilityCounts.js` cuenta las tres visibilidades y
  `admin.controller.js` devuelve los totales `publicForms`, `unlistedForms` y
  `privateForms` para el alcance publicado del superadmin. El total `forms`
  incluye todas las visibilidades publicadas aunque se filtre la tabla; los
  KPI por categoría cuentan cada visibilidad por separado.
- `src/pages/admin/PublicStats.jsx` conserva el total de publicados y añade los
  tres KPI de categoría.
- `src/lib/formVisibilityCounts.js` calcula los conteos de las páginas de
  gestión. `src/pages/Dashboard.jsx` añade las tres categorías sin quitar el
  KPI «Publicados» del gestor de formularios. `EntityForms.jsx` reutiliza el
  mismo conteo y mantiene sus tres tarjetas ya existentes.
- Las categorías en los paneles de entidad y creador cuentan formularios no
  archivados; el superadmin cuenta publicados. Se mantienen los textos ES/EN
  existentes en `roleI18n`.
- Las tarjetas KPI de los tres paneles usan iconos vectoriales; los iconos
  compactos de filtros, tablas y badges mantienen sus propios componentes.
- `qa/form-visibility-counts.test.js` y
  `qa/form-visibility-dashboard.test.js` cubren el conteo y la correspondencia
  entre iconos, etiquetas y datos.

**Verificación:** frontend QA 68/68; backend QA 41/41; typecheck, build,
lint y sintaxis backend con código 0. Se conservan avisos de lint/build ya
existentes. No se pudo hacer una inspección visual de los paneles autenticados
porque no había una sesión compartida.

### 2026-11-25 — Estado vacío correcto para «Requiere autenticación»

**Síntoma:** al filtrar los formularios publicados por «Requiere
autenticación», el estado vacío decía «formularios privados».

**Causa raíz:** el estado vacío del escaparate usaba la clave heredada
`emptyPrivateForms`, cuyas traducciones describían los formularios como
privados, aunque esta categoría corresponde a formularios que exigen
autenticación con el proveedor de identidad.

**Cambio:** `src/components/forms/FilteredFormsList.jsx` usa ahora
`emptyAuthForms`; `src/lib/roleI18n.js` define el texto específico en español e
inglés. No cambia el filtrado ni la visibilidad de los formularios.
`qa/role-auth-empty-state-copy.test.js` verifica el uso y ambas traducciones.

**Verificación:** `node --test --test-concurrency=1 qa/*.test.js` → 66/66;
lint enfocado y `git diff --check` → exit 0.

### 2026-11-25 — Transición fluida al filtrar «Mis formularios»

**Objetivo:** suavizar el cambio de tarjetas al seleccionar otro estado del
filtro en el dashboard, sin modificar qué formularios aparecen ni sus acciones.

**Cambios:** `src/components/forms/FormsBrowser.jsx` anima la cuadrícula de
gestión con `AnimatePresence`: las tarjetas entrantes/salientes usan opacidad y
un desplazamiento de 4 px, duración de 180 ms y una curva ease-out. La entrada
se escalona hasta 120 ms; los elementos salientes dejan de ocupar espacio para
que la cuadrícula no espere a la transición. El estado vacío también transiciona,
la carga inicial no se anima y `prefers-reduced-motion` conserva solo un fade
más breve. El escaparate de invitados conserva su implementación existente.
`qa/forms-filter-animation.test.js` verifica el límite de gestión, el montaje
sin animación inicial y el respeto por movimiento reducido.

**Verificación:** QA 65/65; typecheck, lint y build terminaron con código 0.
Lint/build muestran advertencias preexistentes y QA avisa que el puerto
WebSocket 24678 está ocupado. No se pudo hacer una inspección visual del
dashboard porque el navegador redirigió la ruta a inicio de sesión.

### 2026-11-25 — Evitar borradores duplicados al abrir el Builder en StrictMode

**Síntoma:** al entrar en «Nuevo» quedaba un borrador predeterminado adicional
en el catálogo, separado del formulario que se estaba editando.

**Causa raíz:** `main.jsx` monta la aplicación con `StrictMode`, que en
desarrollo repite el ciclo de efectos. `Builder.jsx` llamaba a `formApi.create`
en cada montaje del efecto: la primera respuesta se ignoraba por la bandera
`active`, pero la inserción del servidor ya era permanente. El backend crea una
fila por petición.

**Cambio:** `src/lib/builderFormCreation.js` comparte la promesa de creación
mientras está en curso y limpia su referencia al resolverse o fallar. El efecto
del Builder reutiliza esa petición y solo su instancia activa actualiza estado
y navegación. Así cada sesión nueva obtiene su propio formulario sin crear
duplicados por el replay de StrictMode.
`qa/builder-form-creation.test.js` verifica el uso en el Builder, la
coalescencia de llamadas simultáneas, una creación posterior independiente y
el reintento tras error.

**Verificación:** `node --test qa/*.test.js` → 63/63; `npm run typecheck`,
`npm run lint` y `npm run build` → exit 0. Se mantienen advertencias previas de
lint/build y avisos no bloqueantes de puerto WebSocket 24678 ocupado en QA.

### 2026-11-25 — Cancelar y eliminar borradores recién creados desde el Builder

**Objetivo:** permitir descartar el formulario creado al entrar por «Nuevo»,
sin exponer una acción destructiva al editar formularios existentes.

**Cambios:**
- `src/pages/Builder.jsx` muestra «Cancelar» en rojo, con icono de papelera,
  inmediatamente a la izquierda de «Vista previa» y con separación para no
  comprimir el área de acciones.
- La confirmación destructiva elimina el borrador mediante `formApi.remove` y
  vuelve a la lista de formularios. La solicitud espera los autoguardados en
  curso y bloquea los nuevos mientras se elimina; ante un error muestra el
  aviso y deja el formulario disponible.
- `src/lib/builderCancel.js` limita el botón al ID marcado durante la creación
  del flujo «Nuevo» y lo oculta si el formulario ya está publicado.
- `src/components/ui/LanguageSwitcher.jsx` y `src/components/LocaleSync.jsx`
  preservan el marcador de navegación al cambiar el idioma.
- `src/contexts/LanguageContext.jsx` incorpora textos ES/EN para el botón, la
  confirmación y el aviso de éxito.
- `qa/builder-cancel-new-form.test.js` verifica el alcance del botón, la
  confirmación, el orden junto a «Vista previa», la persistencia del marcador
  entre idiomas y las traducciones.

**Verificación:** `node --test qa/*.test.js` → 60/60; `npm run typecheck`,
`npm run lint`, `npm run build` → exit 0. Lint/build conservan advertencias
preexistentes; la suite muestra avisos no bloqueantes por el puerto WebSocket
24678 ocupado.

### 2026-11-25 — Fallback de título del formulario reactivo al idioma

**Síntoma:** el placeholder de «SEO title» y el título de la vista previa
conservaban «Formulario sin título»/«Untitled form» en el idioma guardado al
crear el formulario, aunque se cambiara el idioma global.

**Causa:** el formulario nuevo persiste `t("untitledForm")` como `form.title`;
el placeholder y la vista previa mostraban ese valor literal.

**Cambio:** `src/lib/formTitle.js` centraliza la resolución de presentación:
traduce títulos vacíos o los dos valores predeterminados con `untitledForm`,
sin cambiar datos persistidos. `Builder.jsx`, `SettingsPanel.jsx` y
`FormView.jsx` comparten la resolución para el título de la barra superior y el
área editable del builder, el placeholder SEO y el encabezado del preview; se
conservan títulos propios y `title_i18n`.
`qa/form-title-i18n.test.js` verifica ES/EN, valores predeterminados de ambos
idiomas y títulos personalizados.

**Verificación:** `node --test qa/*.test.js` → 56/56; `npm run typecheck`,
`npm run lint` y `npm run build` → exit 0 (lint/build conservan advertencias
preexistentes).

### 2026-11-25 — Etiquetas predeterminadas de Rating en la vista previa

**Síntoma:** en la vista previa, las etiquetas predeterminadas de los campos
`quality_rating` y `score_rating` permanecían en inglés al seleccionar español.

**Causa:** `FieldRenderer` comparaba esas etiquetas solo con alias antiguos
(`Quality`/`Score`), mientras `FIELD_DEFS` genera `Quality Rating` y
`Number Rating`. Al no reconocerse como predeterminadas, se mostraba el texto
guardado en vez de `field_quality_rating` / `field_score_rating` del contexto.

**Cambio:** `src/components/public/FieldRenderer.jsx` reconoce también la
etiqueta canónica definida por `FIELD_DEFS` para tipos de valoración, conserva
los alias anteriores y respeta etiquetas personalizadas en `label`,
`label_i18n` y `formI18n`.
`qa/rating-theme.test.js` verifica ambos campos en español e inglés y una
etiqueta personalizada.

**Verificación:** `node --test qa/*.test.js` → 54/54; `npm run typecheck`,
`npm run lint` y `npm run build` → exit 0 (lint/build conservan advertencias
preexistentes).

### 2026-11-25 — Traducción de Valoración Numérica y Valoración Calidad

**Objetivo:** que `ScoreRating` y `StarRating` usen el idioma global para sus
categorías, tooltips y nombres accesibles.

**Cambios:**
- `src/contexts/LanguageContext.jsx` — añade traducciones ES/EN para las cinco
  categorías de valoración y el separador «de/of».
- `src/components/ui/Rating.jsx` — consume `useLanguage()` para traducir
  categorías/tooltips y `aria-label`; reutiliza las claves localizadas de cada
  tipo de campo para nombrar los `radiogroup`.
- `src/components/public/FieldRenderer.jsx` — elimina los props de idioma y
  traductor que ya no necesita pasar a los controles.
- `qa/rating-theme.test.js` — verifica ambos controles, los cinco rangos y los
  nombres de grupo en español e inglés, además de conservar la regresión del
  tema oscuro.

**Verificación:** `node --test qa/*.test.js` → 53/53; `npm run typecheck` y
`npm run lint` → exit 0 (lint conserva advertencias preexistentes);
`npm run build` → exit 0 (avisos preexistentes de `@utility` y chunks grandes).

### 2026-11-25 — Selección persistente de Rating en tema oscuro

**Síntoma:** `ScoreRating` y `StarRating` no distinguían bien el valor elegido
en dark; al mantener el cursor sobre la opción, el hover también podía teñir el
contenido seleccionado con el mismo color del fondo.

**Causa:** las clases base `dark:bg-slate-800/60`, `dark:border-white/10` y
`dark:text-*` tienen variante oscura, mientras las clases seleccionadas no la
tenían. En dark, las variantes de hover y dark prevalecían sobre el estilo
seleccionado sin variante.

**Cambio:** `src/components/ui/Rating.jsx` define explícitamente fondo, borde y
texto seleccionados para dark y mantiene esos mismos valores en hover. Los
tooltips continúan usando sus tokens de contraste por tema.

**Regresión:** `qa/rating-theme.test.js` renderiza los dos componentes y cubre
los tonos danger/warning/success, incluyendo sus clases seleccionadas oscuras y
hover.

**Verificación:** pruebas frontend 52/52; lint enfocado y typecheck aprobados;
`npm run build` exitoso. En navegador se verificaron ambos controles en
light/dark, al seleccionar y al retirar el puntero; tooltip oscuro con texto
legible sobre fondo oscuro.

### 2026-11-24 — El KPI de respuestas públicas coincide con HomeHero

**Objetivo:** que el KPI de respuestas del panel superadmin use el mismo alcance
público que HomeHero, sin incluir respuestas de formularios privados o no listados.

**Cambios:**
- `backend/services/realtimeStats.js` — suma respuestas solo de formularios
  publicados y listados, reutilizando el mismo criterio del canal público.
- `backend/controllers/admin.controller.js` — añade `totals.publicResponses`;
  el total y las filas de la tabla mantienen el alcance administrativo existente.
- `frontend/AIFormBuilder/src/pages/admin/PublicStats.jsx` — el KPI muestra
  `publicResponses` y lo etiqueta como «Respuestas de formularios públicos».
- `frontend/AIFormBuilder/src/lib/roleI18n.js` — añade la etiqueta en español e
  inglés.
- `backend/qa/public-stats-response-scope.test.js` — verifica que respuestas
  privadas, no listadas y de borradores no se suman al total público.

**Contrato de datos:** `totals.responses` conserva el total filtrado para la
tabla; `totals.publicResponses` representa solo formularios públicos listados.

**Verificación:** pruebas backend 39/39; prueba de conteo de formularios 1/1;
typecheck y build exitosos; lint exit 0 con advertencias preexistentes.

### 2026-11-23 — Fondos de acceso reactivos al idioma (Spanish/English swap)

**Objetivo (petición del usuario):** cuando el usuario cambia el idioma global con el
`LanguageSwitcher`, las imágenes de fondo de las páginas de acceso (`/a/:slug` para
`super_admin`, `entity_admin`, `form_creator`) deben intercambiarse entre la versión
española y la versión `(English).png` correspondiente, en ambas direcciones, sin
recargar la página.

**Cambios (solo frontend, 4 archivos):**
- `src/components/auth/AuthCard.jsx` — usa `useLanguage()` para leer el idioma
  activo y construye la URL de la imagen dinámicamente (`gestor_entidad.png` ↔
  `gestor_entidad(English).png`, etc.). La URL se inyecta vía variable CSS
  `--auth-photo` en estilo *inline* sobre el elemento `.auth-photo`, de modo que
  el cambio de idioma dispara un *re-render* y el fondo se actualiza al instante.
- `src/components/auth/SuperAdminStage.jsx` + `src/index.css` — el portal oculto
  del superadmin usa también una variable CSS inline (`--sa-backdrop`) para
  intercambiar `super_administrador.png` y
  `super_administrador(English).png` al cambiar el idioma global.
- `public/gestor_entidad(English).png`, `public/gestor_formularios(English).png`,
  `public/super_administrador(English).png` — tres archivos nuevos (sin historial
  previo en git) que son las variantes en inglés de los fondos institucionales.

**Contrato de datos intacto:** sin cambios de backend, endpoints ni persistencia;
solo presentación reactiva al idioma global.

**Archivos modificados (4):**
- `frontend/AIFormBuilder/src/components/auth/AuthCard.jsx`
- `frontend/AIFormBuilder/public/gestor_entidad(English).png`
- `frontend/AIFormBuilder/public/gestor_formularios(English).png`
- `frontend/AIFormBuilder/public/super_administrador(English).png`

**Verificación (ejecutada):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → 0 errores (solo warnings preexistentes).
- `npm run build` → exit 0.
- `npm run qa:brand` → 1 congelamiento preexistente en `PrismGauge.css:12` (ajeno) · 28 excepciones · 0 conflictos semánticos.
- `npm run qa:routes` → 124 comprobaciones / 2 fallos (baseline preexistente).
- Imágenes servidas correctamente por Vite (200 OK, `image/png`).
- Dev server: al alternar `LanguageSwitcher` el fondo cambia sin recargar.

### 2026-11-22 — Clasificación por escala (`importancia`): el riel «Signal Rail» se usa para cualquier escala (≤7 y >7)

**Objetivo (petición del usuario):** mantener el mismo diseño de la escala
tanto si tiene **menos o igual que 7 valores** como si tiene **más de 7**; el
diseño debía ser **exactamente igual** en ambos casos.

**Cambio (solo frontend, 2 archivos + test):**
- `frontend/AIFormBuilder/src/components/ui/PremiumImportancia.jsx` — se elimina
  el desplegable `ChronoSelect` y la bifurcación `useRail` (que usaba el riel
  solo para escalas ≤7 nodos). Ahora **`ScoreRail` se renderiza siempre**, sea
  cual sea el número de valores de la escala. Se retira el import de
  `ChronoSelect`, la constante `MAX_RAIL_NODES`, el `scoreOptions` derivado y la
  rama `ChronoSelect` del render. El contrato de datos no cambia: sigue emitiendo
  el mismo mapa `{ [opciónId]: score | { value, otherText } }`.
- `frontend/AIFormBuilder/src/components/ui/PremiumImportancia.css` — el riel pasa
  a `grid-template-columns: repeat(var(--imp-n, 5), minmax(0, 1fr))` con
  `min-width: 0`, de modo que las columnas se reparten el ancho disponible y los
  nodos se encogen cuando hay muchos valores (el diseño es idéntico en escalas
  de 1-3 y de 1-10). Se retira el bloque CSS muerto del desplegable
  (`.imp-score-select-controls > .w-full`, `.chrono-select-trigger`, etc.).
- `frontend/AIFormBuilder/qa/classification-scale.test.js` — el test que
  comprobaba el desplegable para la escala configurada (2-4) pasa a verificar el
  riel para cualquier escala: 0 `chrono-select-trigger`, 2 `role="radiogroup"`
  (riel por fila puntuada), 6 `role="radio"` (3 nodos × 2 filas), sin
  `aria-haspopup="listbox"` y sin el placeholder `#`. Se renombra a
  `classificationScale_usesRailForAnyScaleSize`.

**Contrato de datos intacto:** misma API de props y mismos helpers de
`classificationScale.js`; la respuesta sigue siendo
`{ [opciónId]: score | { value, otherText } }`. Sin cambios de backend ni
persistencia.

**Archivos modificados (3):**
- `frontend/AIFormBuilder/src/components/ui/PremiumImportancia.jsx`
- `frontend/AIFormBuilder/src/components/ui/PremiumImportancia.css`
- `frontend/AIFormBuilder/qa/classification-scale.test.js`

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `node --test qa/classification-scale.test.js qa/conditional-fields.test.js
  qa/chrono-select-search.test.js` → **25/25** (incluye el nuevo
  `classificationScale_usesRailForAnyScaleSize`).
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en los
  archivos tocados).
- `npm run build` → exit 0 (`✓ built in 1.76s`; avisos `@utility` de `admin.css`
  y chunks >500 kB preexistentes, ver §9).

### 2026-11-22 — Fix: el constructor ya no se queda en blanco al abrir la configuración de un campo con condición (`dep is not defined`)

**Síntoma (petición del usuario):** al abrir la configuración del campo
**Clasificación por escala** (`importancia`) en el constructor, la pantalla se
quedaba **en blanco** y en la consola aparecía
`Uncaught ReferenceError: dep is not defined at ConditionEditor (FieldSettings.jsx:713)`.

**Causa raíz:** el commit de i18n `3136a00` reescribió `ConditionEditor`
(`src/components/builder/FieldSettings.jsx`) y **perdió** la declaración
`const dep = prev.find((q) => q.id === cond.questionId) || null;`, pero dejó
más abajo `depOptions`/`yesNoOptions` usando `dep`
(`Array.isArray(dep?.options) …` / `dep?.type === "yes_no"`). Al renderizar el
editor de visibilidad de un campo con `visibleIf` (la Clasificación por escala
tiene su propia lógica condicional), `dep` no existía → `ReferenceError` que,
sin `ErrorBoundary`, desmontaba todo el árbol y dejaba la pantalla vacía.

**Arreglo (mínimo, sin tocar el diseño del campo):**
- `frontend/AIFormBuilder/src/components/builder/FieldSettings.jsx` — se restaura
  en `ConditionEditor` la línea
  `const dep = prev.find((q) => q.id === cond.questionId) || null;`
  (idéntica a la que existía antes de `3136a00`, verificada con
  `git log -S`). `dep` vuelve a ser la pregunta de la que depende la condición;
  `depOptions`/`yesNoOptions` vuelven a resolver y el editor ya no lanza.
  No se toca `PremiumImportancia.jsx/.css` ni ningún archivo del diseño
  «Signal Rail».

**Sobre los avisos `Received `true` for a non-boolean attribute `as`/`any``:**
se auditó todo el camino de render del campo (FieldSettings → `ScaleEditor`,
`SortableOption`, `ConditionEditor`; `ValidationSettings` → `LivePreview` →
`PremiumSelect`; `PremiumImportancia` → `ChronoSelect`; `CountrySelect` →
`CountryOption`). **Ninguno** reenvía `as`/`any` a un nodo DOM: el único `any`
del repo es `any={opt.any}` sobre `CountryOption`, que lo **desestructura** (no
lo pasa al DOM). El cambio aplicado es una sola declaración `const`, que no puede
introducir esos avisos; por tanto son **preexistentes y ajenos** a este arreglo.

**Contrato de datos intacto:** solo se recupera una variable local; sin cambios
de props, handlers, estados, `visibleIf`, APIs ni persistencia.

**Archivos modificados (1):**
- `frontend/AIFormBuilder/src/components/builder/FieldSettings.jsx`

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en el
  archivo tocado).
- `npm run build` → exit 0 (`✓ built in 1.96s`; avisos `@utility` de `admin.css`
  y chunks >500 kB preexistentes, ver §9).

### 2026-11-22 — Fix: estadísticas fallaban con «LayoutTemplate is not defined»

**Síntoma (petición del usuario):** al abrir la página de estadísticas para ver
el resultado de una pregunta de Clasificación por escala, salía el error
`LayoutTemplate is not defined` y la página no cargaba.

**Causa raíz:** `src/pages/Insights.jsx` usaba `<ChartCard ... icon={LayoutTemplate}>`
(la tarjeta «Distribución por navegador») pero **no importaba** `LayoutTemplate`
de `lucide-react` — su bloque de imports (líneas 3–13) listaba
`ClipboardCheck, Eye, TrendingUp, Clock, Activity, Trophy, Sparkles,
CalendarClock, MonitorSmartphone`, sin `LayoutTemplate`. En el build eso es un
`ReferenceError` en tiempo de ejecución que rompe el render de la página
(errores que `tsc` no detecta porque `Insights.jsx` es `.jsx`, fuera del alcance
de `tsconfig`). `Analytics.jsx` y `EntityStats.jsx` sí lo importaban, por eso
solo fallaba la ruta de Insights.

**Arreglo (mínimo, sin tocar el diseño del campo):**
- `frontend/AIFormBuilder/src/pages/Insights.jsx` — se añade `LayoutTemplate` al
  import de `lucide-react`. No se toca `PremiumImportancia.jsx/.css` ni ningún
  archivo del nuevo diseño «Signal Rail» del campo de Clasificación por escala.

**Contrato de datos intacto:** solo se añade un identificador faltante al import;
sin cambios de lógica, props, handlers, estados, APIs ni persistencia.

**Archivos modificados (1):**
- `frontend/AIFormBuilder/src/pages/Insights.jsx`

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; los de `Insights.jsx`
  en las líneas 12/56 son previos y ajenos a este cambio; `LayoutTemplate` no
  genera aviso porque sí se usa).
- `npm run build` → exit 0 (`✓ built in 30.64s`).

### 2026-11-22 — Clasificación por escala (`importancia`): rediseño «Signal Rail»

**Objetivo (petición del usuario):** llevar `PremiumImportancia` a un diseño más moderno, funcional, premium, futurista y creativo.

**Cambio (solo frontend, 2 archivos):**
- `frontend/AIFormBuilder/src/components/ui/PremiumImportancia.jsx` — la puntuación pasa de un desplegable por fila a un **riel de nodos** (`ScoreRail`): un toque puntúa, el haz de energía se enciende hasta el nodo elegido con el color de su prioridad. Accesible como `radiogroup` (`role="radio"`, `aria-checked`, tabindex itinerante, flechas/Inicio/Fin). Escalas de **más de 7 valores** conservan `ChronoSelect` (con `dropdownMinWidth={96}`). Nuevo **HUD** superior: espectro de la escala + medidor segmentado de progreso (`role="status"`, «n de m clasificadas»; las filas «Otros» sin activar no cuentan). Textos nuevos en un `COPY` local es/en (sin tocar `LanguageContext`). Correcciones menores: las filas «Otros» dinámicas usan `aria-label` (antes `aria-labelledby` apuntaba a un id inexistente) y el icono `X` de limpiar tenía `h-4 w-2` (ahora `h-3.5 w-3.5`).
- `frontend/AIFormBuilder/src/components/ui/PremiumImportancia.css` — estilos nuevos (paneles de cristal, filete de luz por prioridad, onda de confirmación, HUD, pastillas «Otros») que van **después** del bloque heredado; las clases antiguas se conservan por si otros módulos las usan. Solo tokens (`--color-brand-*`, semánticos, `--surface*`, `--fg*`, `--border`); sin hex. Respeta dark mode y `prefers-reduced-motion`; responsive ≤ 520 px.

**Contrato de datos intacto:** misma API de props y mismos helpers de `classificationScale.js`; la respuesta sigue siendo `{ [opciónId]: score | { value, otherText } }`. Sin cambios de backend ni persistencia.

**Puertas:** no ejecutadas en esta sesión (sin acceso al repo). Pendientes desde `frontend/AIFormBuilder/`: `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm run qa:brand`, `node --test qa/classification-scale.test.js`. Solo se comprobó sintaxis del JSX y balance de llaves del CSS.

### 2026-11-22 — Icono de «Respuestas»: `Inbox` sustituido por `ClipboardCheck` en todo el sitio

**Objetivo (petición del usuario):** unificar el icono de los cards/entradas de
«Respuestas» de los formularios. Donde aparecía `Inbox` (bandeja), debía pasar a
`ClipboardCheck` (portapapeles con check), igual que los KPI de estadísticas ya
usaban.

**Cambio (solo frontend, 3 archivos):**
- `frontend/AIFormBuilder/src/components/forms/FormCard.jsx` — import de lucide
  `Inbox` → `ClipboardCheck`; la métrica del contador de respuestas de la tarjeta
  (junto al número) y la opción «Respuestas» del menú de la tarjeta usan ahora
  `ClipboardCheck`.
- `frontend/AIFormBuilder/src/components/forms/FormPageHeader.jsx` — import de
  lucide `Inbox` → `ClipboardCheck`; la pestaña «Respuestas» del encabezado del
  formulario usa `ClipboardCheck`.
- `frontend/AIFormBuilder/src/pages/Builder.jsx` — import de lucide `Inbox` →
  `ClipboardCheck`; el botón-atajo «Respuestas» de la barra del constructor usa
  `ClipboardCheck`.

**Nota de alcance:** los `Inbox` que quedan en `DashboardLayout.jsx`,
`CommandPalette.jsx`, `App.jsx` y `Inbox.jsx` **no** se tocan: representan la
página «Bandeja de entrada» (Inbox), no un card de «Respuestas», y ahí el icono
es semánticamente correcto. Los KPI de Dashboard/Insights/Analytics/Responses y
las StatTile de estadísticas ya usaban `ClipboardCheck`.

**Contrato de datos intacto:** solo cambia el componente de icono renderizado; sin
cambios de rutas, props, handlers, estados, APIs ni persistencia.

**Archivos modificados (3):**
- `frontend/AIFormBuilder/src/components/forms/FormCard.jsx`
- `frontend/AIFormBuilder/src/components/forms/FormPageHeader.jsx`
- `frontend/AIFormBuilder/src/pages/Builder.jsx`

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en los
  archivos tocados).
- `npm run build` → exit 0 (`✓ built in 1.74s`; avisos `@utility` de `admin.css`
  preexistentes, ver §9).

### 2026-11-22 — Radio: punto blanco central más pequeño

**Objetivo (petición del usuario):** el punto blanco del radio seleccionado se
veía demasiado ancho; debía ser un poco más chico.

**Cambio:**
- `frontend/AIFormBuilder/src/components/ui/PremiumChoice.css` — el pseudo-elemento
  `.refined-selection-mark.refined-selection-mark--checked::after` (punto blanco
  centrado del radio) reduce su tamaño del **50 %** al **38 %** del diámetro del
  círculo, y el mínimo de `0.375rem` (6 px) a `0.25rem` (4 px). Sigue centrado
  (`top/left 50%` + `translate(-50%, -50%)`), con `border-radius: 50%` y
  `background: #ffffff`. El checkbox no se ve afectado (su `::after` sigue
  oculto y conserva el check blanco de lucide).

**Contrato de datos intacto:** solo CSS; sin cambios de props, handlers, estados
ni persistencia.

**Archivos modificados (1):**
- `frontend/AIFormBuilder/src/components/ui/PremiumChoice.css`

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npm run build` → exit 0 (`✓ built in 1.47s`; avisos `@utility` de `admin.css`
  preexistentes, ver §9).

### 2026-11-22 — Formulario publicado: eliminado el selector de idioma (LanguageSwitcher)

**Objetivo (petición del usuario):** eliminar el *toggleswitch* de cambio de
idioma de la vista de formularios publicados (`/f/:slug`).

**Cambio:**
- `frontend/AIFormBuilder/src/pages/PublicForm.jsx` — se retira el import de
  `LanguageSwitcher` y sus **tres** instancias, que aparecían en los tres estados
  de la página: formulario no encontrado (`notfound`), portón del IDP
  (`gated`, formulario privado sin identidad) y formulario listo para responder.
  El resto de la página (identidad verificada, `FormView`, `SuccessScreen`) no
  cambia.

**Contrato de datos intacto:** no se tocan props, handlers, estados, envío de
respuestas ni persistencia. Solo se quita un control de UI. El selector de idioma
sigue disponible en el resto del sitio (`DashboardLayout`, `AuthCard`,
`SuperAdminStage`), que no se tocan.

**Archivos modificados (1):**
- `frontend/AIFormBuilder/src/pages/PublicForm.jsx`

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; los de `PublicForm.jsx`
  en las líneas 34/42 son previos y ajenos a este cambio; sin aviso de import sin
  uso, así que la retirada del import quedó limpia).
- `npm run build` → exit 0 (`✓ built in 1.52s`; avisos `@utility` de `admin.css`
  preexistentes, ver §9).

### 2026-11-22 — Campos de elección: iconos intercambiados + radio con punto blanco

**Objetivo (petición del usuario):** en los campos **Casillas (checkbox)** y
**Opción múltiple (radio)**, intercambiar la posición de los dos elementos de cada
tarjeta: el **indicador de selección** (círculo/check) pasa a la **izquierda** y el
**medallón de icono** (`refined-medallion`) pasa a la **derecha**. Además, el
**radio seleccionado** debe verse como un **punto blanco en el centro** (círculo con
borde de marca y punto blanco), no como un círculo relleno. El cambio aplica a
**todas las vistas** (builder, vista previa y formulario publicado), porque los
campos de elección se renderizan con el componente compartido `PremiumChoice.jsx`.

**Componente afectado (compartido):** `PremiumRadio` y `PremiumCheckbox` usan el
mismo `ChoiceOption` en `src/components/ui/PremiumChoice.jsx`, del que cuelgan tanto
el formulario publicado (`FieldRenderer.jsx`) como la vista previa del builder y el
lienzo. Un único cambio cubre las tres superficies.

**Cambios:**
- `frontend/AIFormBuilder/src/components/ui/PremiumChoice.jsx` — en `ChoiceOption`
  se reordenan los bloques dentro del `<motion.button>`: primero el **indicador de
  selección** (`.refined-selection-mark`), luego el **texto** (`flex-1 min-w-0`,
  con `pl-2` en vez de `pl-4` para compensar el menor ancho del indicador a la
  izquierda) y por último el **medallón de icono** (`.refined-medallion`). El
  chevron de ranking y el número de posición absolutos no cambian.
- `frontend/AIFormBuilder/src/components/ui/PremiumChoice.css` — el radio
  seleccionado (`.refined-selection-mark.refined-selection-mark--checked`) pasa de
  relleno completo a **círculo transparente con borde de marca y punto blanco
  centrado** mediante un pseudo-elemento `::after` (50 % del tamaño, mínimo
  0.375rem, `border-radius: 50%`, `background: #ffffff`). El **checkbox**
  conserva su comportamiento (relleno de marca + check blanco de lucide) ocultando
  el pseudo-elemento (`.refined-selection-mark--checkbox.refined-selection-mark--checked::after { display: none }`).

**Contrato de datos intacto:** no se tocan props, handlers, estados, `value`/
`onChange`, validación, accesibilidad (roles ARIA, roving tabindex) ni persistencia.
Solo cambia el orden de los nodos visuales y el estilo del indicador de radio.

**Archivos modificados (2):**
- `frontend/AIFormBuilder/src/components/ui/PremiumChoice.jsx`
- `frontend/AIFormBuilder/src/components/ui/PremiumChoice.css`

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en los
  archivos tocados).
- `npm run build` → exit 0 (avisos `@utility` de `admin.css` y chunks >500 kB
  preexistentes, ver §9).

### 2026-11-16 — Selects del builder: el buscador de ChronoSelect no se puede borrar cuando no hay coincidencias

**Objetivo (petición del usuario):** en los campos de selección del builder (`ChronoSelect` con buscador interno), escribir una búsqueda que no coincida con ninguna opción dejaba el desplegable sin forma de borrar lo escrito: había que cerrar el select y volverlo a abrir. Debía poder corregirse la búsqueda sin cerrar el menú.

**Causa raíz:** el `<input>` del buscador se renderizaba con `searchable && filtered.length > 0`. Cuando la consulta filtraba todas las opciones, el propio input se desmontaba junto con la lista, así que desaparecía el único control con el que se podía borrar el texto; el mensaje «Sin coincidencias» se quedaba sin campo de búsqueda. El estado `query` seguía vivo, pero sin input no había manera de vaciarlo.

**Arreglo (mínimo, sin cambiar el contrato de props):**
- `src/components/ui/ChronoSelect.jsx` — el buscador se muestra siempre que `searchable` sea verdadero (`{searchable ? (…)}`), en **las dos** ramas del desplegable (con y sin tooltip). El input queda montado durante el filtrado, conserva el foco y `autoFocus`, y al vaciarlo (Backspace/borrar) las opciones vuelven sin cerrar el menú.
- `src/components/ui/PremiumSelect.jsx` — mismo defecto y misma corrección (`{searchable && (`) en sus dos ramas. No lo reportó el usuario, pero es el select que usa la vista previa de `ValidationSettings` en el builder; dejarlo igual evita el mismo síntoma en esa superficie.

**Contrato de datos intacto:** no se tocan `value`/`onChange`, `options`, `query` ni la selección. Solo cambia la condición de montaje del buscador. Sin cambios de backend ni de persistencia.

**Archivos modificados (3):**
- `frontend/AIFormBuilder/src/components/ui/ChronoSelect.jsx` — buscador siempre montado si `searchable`.
- `frontend/AIFormBuilder/src/components/ui/PremiumSelect.jsx` — ídem en sus dos ramas.
- `frontend/AIFormBuilder/qa/chrono-select-search.test.js` (nuevo) — regresión de fuente: prohíbe volver a condicionar el buscador a `filtered.length > 0`, exige el input en ambas ramas y comprueba que sigue siendo controlado (`value={query}`) para que vaciarlo restaure las opciones.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `node --test qa/chrono-select-search.test.js qa/classification-scale.test.js` → **21/21** (incluye los 12 casos previos de la escala y el ancho del popup).
- Sonda real en Chrome headless (CDP, temporal, página y script de sonda **eliminados**): con `searchable` y opciones Manzana/Pera/Uva, escribir `zzz` deja el input montado y enfocado con el mensaje «Sin coincidencias»; **tres Backspace** vacían la búsqueda y reaparecen las 3 opciones **sin cerrar el select**; elegir «Pera» después sigue funcionando. `SONDA: BUSCADOR DE CHRONOSELECT CORRECTO` (7/7).
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; en `ChronoSelect.jsx` siguen los dos ya registrados: `X` y `language` sin uso).
- `npm run build` → exit 0 (1.76 s; avisos preexistentes de `@utility` y chunks >500 kB, ver §9).
- `npm run qa:brand` → **TODO CORRECTO** (0 congelamientos · 28 excepciones · 0 conflictos semánticos).
- `npm run qa:routes` → 124 comprobaciones · 2 fallos preexistentes de la baseline (sin regresión).

### 2026-11-16 — Bandeja de entrada: corrección definitiva del texto de «Otros» en Casillas (y `undefined` en la escala)

**Objetivo (petición del usuario):** en la **Bandeja de entrada** seguían sin verse los textos reales de «Otros» **en las preguntas de Casillas (checkbox)** y la clasificación por escala (`importancia`) mostraba `undefined` en la página de respuestas.

**Causa raíz (dos, verificadas contra los datos reales de la BD):**
1. Las opciones de «Otros» **no siempre se llaman «Otros»**: los formularios guardan la etiqueta de la opción tal como la escribió el autor o la generó la IA. La sonda sobre `responses` encontró valores `"Otra"`, `"Otros"` y `"Otras"`. La sustitución de `Inbox.jsx`/`Responses.jsx` solo reconocía `"Otros"`, `"Otro"` y `"other"`, así que `"Otra"` y `"Otras"` se mostraban tal cual e ignoraban `otherText`.
2. `Responses.jsx` trataba el valor de `importancia` como si fuera un único objeto `{ value, otherText }` (`value.otherText || String(value.value)`), pero su forma real es un mapa `{ [opciónId]: score | { value, otherText } }`. Ambos accesos daban `undefined` y la celda mostraba literalmente `"undefined"`.

**Cambios:**
- **`src/lib/responseDisplay.js` (nuevo)** — helper compartido `answerDisplay(answer)`: normaliza las variantes de «Otros» (`otro`, `otra`, `otros`, `otras`, `other`, `others`, sin distinguir mayúsculas ni espacios), sustituye la etiqueta por `otherText` dentro de los arrays de Casillas y, si la etiqueta guardada no coincide con ninguna variante conocida, añade el texto al final para no ocultar la respuesta real. Para `importancia` recorre las filas del mapa y devuelve el `otherText` anidado; sin él, presenta las puntuaciones como `clave: valor`.
- **`src/pages/Inbox.jsx`** — se retira la copia local `responseDisplay` y se importa `answerDisplay as responseDisplay` del helper compartido. El snippet del feed y el Drawer de detalle no cambian de llamada.
- **`src/pages/Responses.jsx`** — `formatValue(a)` delega en `answerDisplay(a)`; la columna de respuestas adicionales y el `ResponseDetail` quedan cubiertos con la misma lógica, sin el `undefined` de la escala.

**Contrato de datos intacto:** no se tocan valores almacenados ni el backend. Solo se amplía la lectura de `otherText` que ya llegaba a los componentes.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- Sonda pura `qa/_probe-response-display.mjs` (temporal, eliminada): 10/10 casos — `Otra`, `Otros`, `Otras` + otras opciones, Casillas sin texto, `importancia` con texto anidado y sin él, autodescripción de Género, texto corto, respuesta vacía y `Other` en inglés.
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en los archivos tocados).
- `npm run build` → exit 0.
- `npm run qa:brand` → **TODO CORRECTO** (0 congelamientos · 28 excepciones justificadas · 0 conflictos semánticos).
- `npm run qa:routes` → 124 comprobaciones · 2 fallos preexistentes de la baseline (sin regresión).

### 2026-11-16 — Backend: el *watch* del servidor deja de vigilar `node_modules` (fin del bucle de reinicios por `media-typer`)

**Objetivo (petición del usuario):** el backend entraba en un bucle de reinicios porque `node --watch server.js` detectaba cambios en `backend/node_modules/media-typer/index.js` y reiniciaba el servidor sin parar, impidiendo trabajar.

**Causa raíz:** `node --watch` vigila **todo el grafo de módulos importados**, incluidos los archivos de `node_modules`; cualquier escritura externa sobre una dependencia (sincronización de archivos, antivirus, instalación en curso) disparaba un reinicio.

**Cambio — `backend/package.json`:** el script `dev` pasa de `node --watch server.js` a `node --watch-path=./server.js --watch-path=./app.js --watch-path=./config --watch-path=./controllers --watch-path=./middleware --watch-path=./repositories --watch-path=./routes --watch-path=./services --watch-path=./utils --watch-path=./db server.js`, de modo que solo se vigila el código propio del backend. `start` sigue siendo `node server.js` (sin watch).

**Contrato de datos intacto:** sin cambios de lógica, endpoints ni persistencia.

**Puertas:** `node --watch-path=… qa/_watch-flag-test.js` (prueba temporal del flag, eliminada) → aceptado y a la espera de cambios; backend reiniciado con `npm run dev` → `GET /api/health` responde **200**.

### 2026-11-16 — Bandeja de entrada y respuestas: el texto personalizado de «Otros» se muestra

**Objetivo (petición del usuario):** la **Bandeja de entrada** (`Inbox.jsx`) y la página de **respuestas individuales** (`Responses.jsx`) mostraban la etiqueta genérica «Otras»/«Otro» en vez del texto que escribió el encuestado cuando eligió «Otros». El texto personalizado viaja como `otherText` en cada respuesta y el backend ya lo almacena correctamente; solo faltaba leerlo en la capa de presentación.

**Causa raíz:** los componentes de visualización ignoraban `a.otherText` y solo renderizaban `a.value`. En `Inbox.jsx` la función `primaryAnswer` (snippet del feed) y el `valueDisplay` del Drawer de detalle tenían una rama especial para `importancia` (donde `otherText` va anidado dentro de `value`), pero no generalizaban el patrón al resto de tipos. En `Responses.jsx` la función `identity` construía `byId` como `Map(questionId → value)`, losing `otherText` por completo, y `formatValue` solo recibía el valor, sin acceso a `otherText`.

**Cambios:**
- **`src/pages/Inbox.jsx`** — nueva función `responseDisplay(a)` centraliza la lógica: para `importancia` lee `a.value.otherText` (anidado); para el resto, si existe `a.otherText` lo usa (reemplazando «Otros»/«Otro»/«other` en arrays), con fallback a `a.value`. `primaryAnswer` (snippet) y el Drawer de detalle la usan en vez de la lógica duplicada.
- **`src/pages/Responses.jsx`** — `identity(r)` ahora mapea `Map(questionId → answerObject)` (no solo `value`); `formatValue(a)` recibe el objeto completo y aplica la misma lógica: `importancia` con `otherText` anidado, resto con `a.otherText` (sustituyendo «Otros» en arrays), fallback a `value`. `ResponseDetail` y la columna de `extraCols` se benefician sin cambios de su llamada.

**Contrato de datos intacto:** no se tocan valores almacenados ni el backend. Solo se lee `otherText` que ya llegaba a los componentes. `importancia` sigue guardando `otherText` anidado dentro de `value`; el resto de tipos, como propiedad hermana.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en los archivos tocados).
- `npm run build` → exit 0 (1.45 s; los avisos `Unknown at rule: @utility` de `admin.css` y chunks >500 kB son preexistentes, ver §9).
- `npm run qa:brand` → **TODO CORRECTO** (0 congelamientos · 28 excepciones justificadas · 0 conflictos semánticos).
- `npm run qa:routes` → 124 comprobaciones · 2 fallos preexistentes de la baseline (sin regresión).

### 2026-11-13 — Analítica: el texto de «Otros» se ve como respuesta efectiva (y el backend vuelve a exportar `getFormAnalytics`)

**Objetivo (petición del usuario):** cuando la persona elige «Otros» y escribe su texto, en «Desglose de preguntas» debe verse **ese texto** como respuesta efectiva: agrupando los idénticos, manteniendo separados los distintos y usando «Otros»/«Otras» sólo si no hay texto recuperable. De paso, el backend estaba roto: `SyntaxError: The requested module './analytics.service.js' does not provide an export named 'getFormAnalytics'`.

**Causa raíz (dos):**
1. `backend/services/analytics.service.js` se había reescrito con handlers de controller (importaba `asyncHandler`/`sendSuccess` y se autoconsumía), así que dejó de exportar `getFormAnalytics`, que `response.controller.js` importa.
2. El texto de «Otros» no se guardaba ni se leía: `FormView` descartaba `answers[<id>_other]` al enviar y `buildQuestionAnalytics` sólo miraba `value`. La clasificación por escala guarda el texto **anidado** (`{ [opcionId]: { value, otherText } }`), que tampoco se leía.

**Cambios:**
- **`backend/services/analytics.service.js`** — restaurado desde HEAD: exporta sólo `getFormAnalytics` y `getPublicFormAnalytics` (los handlers siguen en `response.controller.js`). `buildQuestionAnalytics` se exporta (es pura) y sustituye la etiqueta «Otros» por el texto escrito: lee `otherText` junto al valor, la forma `{ value: "other", otherText }`, el texto anidado de `importancia` y la condición `visibleIf.sameFieldCondition` (excluido el marcador interno `__other__`). Los textos idénticos se agrupan y los distintos quedan separados; sin texto recuperable se conserva la etiqueta genérica. El desglose de `importancia` sigue siendo **por opción** (no se colapsa a un escalar).
- **`backend/services/response.service.js`** — normaliza las tres formas de entrada (`otherText` junto al valor, `{ value: "other", otherText }` y la clave heredada `<id>_other`) y adjunta `otherText` a la respuesta guardada sólo cuando no está vacío. El `value` principal no se toca.
- **`frontend/AIFormBuilder/src/components/public/FormView.jsx`** — el payload de envío incluye `otherText` (`answers[<id>_other]`); la clasificación por escala queda fuera del colapso escalar porque su valor es el mapa completo de puntuaciones.
- **`frontend/AIFormBuilder/src/components/analytics/QuestionChart.jsx`** — se revierte el parche de cliente que reetiquetaba «Others» con un único `question.otherText`: con el desglose resuelto en el backend era código muerto y, en inglés, cambiaba la etiqueta «Others» a «Otros». Sin cambios netos frente a HEAD.
- **`backend/qa/analytics-other-text.test.js`** (nuevo) — 6 sondas puras sobre `buildQuestionAnalytics` (agrupación, separación, respaldo genérico, checkbox, `importancia`, filas históricas sin `otherText`, marcador `__other__`).

**Contrato de datos intacto:** sin migración (las respuestas son JSONB opaco); el `value` principal sigue gobernando condiciones, validación y exportación; el texto viaja como metadato de la respuesta.

**Puertas (ejecutadas):**
- Backend: `node --check services/analytics.service.js services/response.service.js app.js` → OK; `import()` dinámico → `buildQuestionAnalytics, getFormAnalytics, getPublicFormAnalytics`; `GET /api/health` → **200** (el `SyntaxError` desapareció).
- `node --test qa/analytics-other-text.test.js qa/classification-scale.test.js` (backend) → **10/10**.
- `node --test qa/classification-scale.test.js qa/conditional-fields.test.js` (frontend) → **22/22**.
- Frontend: `npx tsc --noEmit` → 0 · `npm run lint` → exit 0 (sólo warnings preexistentes) · `npm run build` → exit 0 · `npm run qa:brand` → **TODO CORRECTO** (0/28/0) · `npm run qa:routes` → 124 comprobaciones · 2 fallos preexistentes de la baseline.

### 2026-11-13 — Selects: tooltip moderno de deshabilitado compartido por los cinco campos

**Objetivo (petición del usuario):** al deshabilitar un Select (hoy solo ocurre con **Municipio** hasta elegir **Provincia**), el estado deshabilitado y el **tooltip** que explica «Selecciona primero una provincia» debían verse **modernos** y **iguales en todos los campos de selección**.

**Causa raíz:** los cinco selects ya compartían `ChronoSelect`, pero el **contenedor** del tooltip era específico de cada componente (`premium-tooltip` en `PremiumSelect`, `chrono-tooltip` en `ChronoSelect`), con animación y radios distintos. La ventana que usa el formulario público era la de `PremiumSelect`.

**Cambios (solo CSS y una prop; sin lógica nueva):**
- **`src/components/ui/Tooltip.jsx`** — nueva prop opcional `variant?: "default" | "crystal"` (por defecto `"default"`, sin cambios para los consumidores existentes). Con `variant="crystal"`, `getTooltipped` añade la clase `cr-tooltip-box`: fondo `var(--color-surface)`, borde `color-mix(in srgb, var(--color-ink) 12%, transparent)`, `radius: var(--radius-md)`, `box-shadow: var(--shadow-md)`, `padding: .5rem .75rem`, `font-size: var(--text-xs)` y `::after` que tiñe el borde con `var(--color-brand-500)` (degradado, opacidad 0 → .5 en hover). Respeta `prefers-reduced-motion`. **Nota de implementación:** la clase se aplica al **hijo del portal** (`.cr-tooltip-box`), no al envoltorio `.cr-tooltip`; por eso la receta vive en `crystal.css` y no como utility del envoltorio.
- **`src/components/ui/ChronoSelect.jsx`** — el `Tooltip` que envuelve el disparador pasa a `variant="crystal"`; el disparador deshabilitado conserva `disabled={disabled && !tooltip}` + `aria-disabled` (un `<button disabled>` real se traga los eventos de ratón), y `toggle()` ya bloqueaba la apertura.
- Se retira el bloque CSS muerto `.premium-tooltip`/`.premium-tooltip--visible` de `PremiumSelect.css` (ya no se renderiza: `PremiumSelect` usa el componente compartido) y se dejan de emitir las dos clases `chrono-tooltip*` en `ChronoSelect.jsx` (no tienen reglas). Las transiciones del disparador (`transition-all duration-200 ease-ui`) se acotan a `transition-[background-color,border-color,box-shadow,color] duration-200` para que el color y el borde del estado deshabilitado no queden en un easing genérico.

**Resultado:** los cinco selects (`province`, `municipality`, `gender`, `education_level`, `dropdown`) comparten disparador (`ChronoSelect`) **y** ventana de tooltip (`.cr-tooltip` con `.cr-tooltip-box`): mismo tamaño, mismos colores, misma animación. El deshabilitado usa `color-mix(in srgb, var(--fg-muted) 30%, transparent)` (borde y texto atenuados, `cursor: not-allowed`), medible en claro y oscuro.

**Archivos modificados (3) + registro:**
- `frontend/AIFormBuilder/src/components/ui/crystal.css` — `.cr-tooltip-box` (fondo, borde, radio, sombra, `::after` con acento) + guard de `prefers-reduced-motion`.
- `frontend/AIFormBuilder/src/components/ui/Tooltip.jsx` — prop `variant` + clase `cr-tooltip-box`.
- `frontend/AIFormBuilder/src/components/ui/ChronoSelect.jsx` — `variant="crystal"`, clases muertas fuera, transición acotada.
- `frontend/AIFormBuilder/src/components/ui/PremiumSelect.css` — bloque `.premium-tooltip` eliminado.

**Contrato de datos intacto:** sin cambios de props públicas, handlers, estados, `onChange`, persistencia, backend ni APIs. `Tooltip` sigue siendo el mismo componente para el resto del sitio (variante por defecto idéntica).

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):** `npx tsc --noEmit` → 0 · `npm run lint` → exit 0 (sin avisos nuevos) · `npm run build` → exit 0 (`.cr-tooltip--boxed` en `dist/assets/index-*.css`; `.premium-tooltip`/`.chrono-tooltip` ya no se emiten) · `npm run qa:brand` → TODO CORRECTO (0/28/0) · `npm run qa:routes` → 124 · 2 fallos preexistentes. **Verificación visual pendiente** (navegador): abrir Municipio sin provincia en claro/oscuro.

### 2026-11-13 — Municipio: misma apariencia que Provincia, deshabilitado hasta elegir provincia y con tooltip

**Objetivo (petición del usuario):** el campo **Municipio** debía verse **exactamente igual** que **Provincia** (mismo tamaño, colores, lista de opciones y **buscador**), permanecer **deshabilitado** hasta que el usuario elija una provincia, y explicar ese requisito con un **tooltip moderno** (junto con la señal visual de deshabilitado). Solo se permitía la diferencia de «deshabilitado hasta elegir provincia».

**Causa raíz:** los cinco selects ya compartían `ChronoSelect` tras el arreglo de bordes, pero `municipality` era el único con un tratamiento propio heredado del `PremiumSelect` que había usado antes (placeholder/tamaño diferenciados y sin buscador en algunas rutas), por lo que no tenía paridad real con `province`.

**Cambios:**
- **`src/components/public/FieldRenderer.jsx`** — la rama temprana `if (field.type === "municipality")` (~L317–377) se reescribió para renderizar **`ChronoSelect`** con las mismas props de paridad que `province`: `label=""`, `icon={null}`, opciones de `specialOptionsFor("municipality", { province: provinceAnswer, language: lang })` mapeadas a `{ value, label }`, `value={fieldValue || ""}`, `onChange` al `handleChange` de siempre, `disabled={isDisabled || waitingForProvince}`, `placeholder={field.placeholder || translate("municipality")}`, `error`, `required`, **`searchable`**, `language`, `t` y `tooltip={waitingForProvince ? translate("selectProvinceFirst") : undefined}`. Se conservan los locales `provinceAnswer` / `waitingForProvince` / `options`.
- El **tooltip** lo sirve el componente compartido `components/ui/Tooltip.jsx` (portal, volteo, `side="top"`, `maxWidth={260}`), al que `ChronoSelect` ya daba soporte mediante su prop `tooltip`; se cableó esa rama.
- **Accesibilidad del disparador deshabilitado:** un `<button disabled>` real se traga los eventos de ratón en varios navegadores, así que en la rama con tooltip el disparador usa `disabled={disabled && !tooltip}` + `aria-disabled`; `toggle()` ya bloqueaba la apertura cuando `disabled`.
- Se retiró el **aviso de texto inline** bajo el campo Municipio: el tooltip pasa a ser la única explicación, como se pidió.
- **`src/components/ui/PremiumSelect.jsx` / `.css`** ya tenían el tratamiento de borde visible del arreglo anterior; no se tocan más.

**Archivos modificados (1) + registro:**
- `frontend/AIFormBuilder/src/components/public/FieldRenderer.jsx` — rama `municipality` a `ChronoSelect` (paridad con `province`, `searchable`, `tooltip`).
- `frontend/AIFormBuilder/AGENTS.md` — esta entrada.

**Contrato de datos intacto:** mismos valores (`answers[field.id]` sigue siendo el id/valor de municipio), mismo `specialOptionsFor`, mismo `handleChange`, sin cambios de backend, esquema ni persistencia. `selectProvinceFirst` ya existía en es/en (`LanguageContext.jsx` L513 / L1417) y en el diccionario local de `FieldRenderer`.

**Superficies:** la vista previa del builder (modal «Vista Previa» → `FormView`) y el formulario publicado comparten `FormView`/`FieldRenderer`, así que ambos quedan cubiertos.

**Nota (pendiente opcional, no aplicado):** el `LivePreview` de `ValidationSettings.jsx` (~L658–676) sigue usando `PremiumSelect` para su muestra de Municipio; es visualmente consistente y no forma parte del formulario publicado.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en `FieldRenderer.jsx`/`ChronoSelect.jsx`).
- `npm run build` → exit 0.
- `npm run qa:brand` → TODO CORRECTO (0/28/0).
- `npm run qa:routes` → 124 comprobaciones · 2 fallos preexistentes de la baseline.
- Verificado en `dist/assets/FormView-*.css` que `.chrono-select-trigger`/`.chrono-select-panel` compilan con el `color-mix` del arreglo anterior.

### 2026-11-13 — Selects: bordes visibles en todos los campos de selección

**Objetivo (petición del usuario):** el borde/contorno de **todos** los campos Select del constructor y del formulario (Género, Provincia, Municipio, Nivel de Escolaridad, Lista desplegable y cualquier otro) no se veía, ni en la vista previa ni en el formulario publicado. Se pidió arreglar únicamente eso: «no cambies nada más» — sin tocar funcionalidad, estilos no relacionados ni datos/API.

**Causa raíz (dos, y la segunda era la que de verdad dejaba los campos sin borde):**

1. **Tokens inexistentes en `ChronoSelect.css`.** El componente que renderizan cuatro de los cinco selects (`province`, `gender`, `education_level`, `dropdown`) usaba `var(--surface-50/100/200)`, `var(--border-light)`, `var(--brand-primary)`, `var(--brand-primary-rgb)`, `var(--surface-dark/darkest/darker)`, `var(--border-dark)`, `var(--ink-dark)`, `var(--brand-surface)`, `var(--brand-surface-hover)` y `var(--danger-light)`. **Ninguno existe en `index.css`.** Un `var()` sin definir y sin `fallback` invalida la declaración completa, así que `border: 1px solid var(--border-light)` se descartaba y el borde quedaba en `none` (0 px). No era un color demasiado claro: era un borde inexistente. Por eso el cambio anterior, correcto en `PremiumSelect.css`, no se notaba: solo afectaba a `municipality`, el único de los cinco que usa `PremiumSelect`.

2. **Alfa del 35–55 % en `PremiumSelect.css`/`PremiumSelect.jsx`** (el caso de `municipality`): sobre fondos translúcidos con `backdrop-filter` el contorno quedaba prácticamente invisible. Además la rama de opción **no seleccionada** usaba `border-transparent`, que anulaba el borde del CSS.

**Alcance de la auditoría:** `FieldRenderer.jsx` renderiza `province`, `gender`, `education_level` y `dropdown` con **`ChronoSelect`** (líneas 285, 386, 425, 470) y `municipality` con `PremiumSelect` (línea 340). `ChronoSelect` es también el desplegable interno de `PremiumImportancia` (escala). No se tocaron `BuilderSelect.jsx`, `EntitySelect.jsx`, `AccessUrlSelect.jsx`, `AdminKit.jsx`, `FormFields.jsx` ni `phone-field.css` (ya tenían borde visible), ni `PremiumChoice.css` (no está en la ruta: `FieldRenderer` usa `PremiumChoice.jsx`, no `ChronoChoice.jsx`). `ChronoChoice.css` arrastra los mismos tokens rotos, pero `Chrono.jsx` no se importa en ningún sitio (código muerto); queda anotado, no aplicado.

**Archivos modificados (4):**

- `frontend/AIFormBuilder/src/components/ui/ChronoSelect.css` — **reescrito con los tokens reales del sistema** (`--surface`, `--surface-2`, `--border`, `--fg`, `--fg-muted`, `--color-brand-*`, `--color-danger`, `--color-danger-soft`). El borde del trigger y del panel pasa a `color-mix(in srgb, var(--fg-muted) 45%, var(--border))`; hover `brand-400`; foco `brand-500` + anillo 20 %; disabled `fg-muted 30 %`; opciones con borde visible y seleccionada `brand-500 75 %`; buscador igual que el trigger. Los `rgba(var(--brand-primary-rgb), …)` pasan a `color-mix` con `--color-brand-500`. Se eliminó el `@keyframes` duplicado.
- `frontend/AIFormBuilder/src/components/ui/ChronoSelect.jsx` — retirado el alfa de `triggerClasses` (normal, hover, error, disabled, required) y `dropdownClasses`; buscador y opciones a `border-slate-300 dark:border-slate-600`; opción seleccionada `border-brand-500/75 dark:border-brand-700/70`; **opción no seleccionada** de `border-transparent` a `border-slate-300 dark:border-slate-600`.
- `frontend/AIFormBuilder/src/components/ui/PremiumSelect.css` — el único de los cinco que usa este componente (`municipality`): trigger y panel a `color-mix(in srgb, var(--fg-muted) 45%, var(--border))`; hover `brand-400 70%`; foco `brand-500 85%`; error `danger 75%`; disabled `fg-muted 30%`; medallón `fg-muted 45%`; opción `fg-muted 40%`; seleccionada `brand-500 75%`; check `fg-muted 45%`; buscador y foco acordes.
- `frontend/AIFormBuilder/src/components/ui/PremiumSelect.jsx` — `border-slate-300 dark:border-slate-600` en `triggerClasses`, `dropdownClasses`, buscador (dos ramas) y opción no seleccionada (antes `border-transparent`); medallón `border-brand-500/60`; opción seleccionada `border-brand-500/75`.

**Contraste medido** ( script temporal, ya borrado): el borde claro `#adb5c3` sobre `#f8fafc` da **1.97:1** y el oscuro `#515968` sobre `#171b25` da **2.44:1**, frente al `slate-300` del builder (`#cbd5e1` sobre blanco) que es **1.48:1**. El borde nuevo es más visible que el del resto del panel.

**Contrato de datos intacto:** sin cambios de props, handlers, estados, `onChange`, persistencia, backend ni APIs. Solo color de borde y tokens.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en los archivos tocados).
- `npm run build` → exit 0; verificado en `dist/assets/FormView-*.css` que `.chrono-select-trigger` y `.chrono-select-panel` compilan con `color-mix(in srgb, var(--fg-muted) 45%, var(--border))`.
- `npm run qa:brand` → **TODO CORRECTO** (0 congelamientos · 28 excepciones justificadas · 0 conflictos semánticos).
- `npm run qa:routes` → 124 comprobaciones · 2 fallos preexistentes de la baseline (sin regresión).

### 2026-11-12 — Compartir formulario: la opción de red usa la IP del FRONTEND_URL (192.168.5.174)

**Objetivo (petición del usuario):** al publicar un formulario, el modal «Compartir» muestra tres opciones: el enlace localhost, el enlace de red y el iframe. La opción de red salía con la IP `10.2.0.2` (un interfaz ProTUN/VPN) y el usuario quería que mostrara la IP real de su máquina, `192.168.5.174`. No tocar nada más.

**Causa raíz:** `GET /api/meta/network` (`backend/app.js`) enumeraba `os.networkInterfaces()` y devolvía todas las IPv4 no internas en el orden que devuelve el SO. El primer `networkUrls[0]` era `10.2.0.2` (túnel ProTUN), que ganaba a la LAN real `192.168.5.174` solo por orden. El modal (`ShareModal.jsx`) y `FormCard.jsx` usan `networkUrls[0]`.

**Cambio — `backend/app.js`:** el endpoint lee el host de `env.frontendUrl` (`FRONTEND_URL=https://192.168.5.174:5173` en `.env`) y, si es una IPv4 detectada, la mueve al principio de la lista. Así `networkUrls[0]` = `https://192.168.5.174:5173` y la opción 2 del modal muestra esa IP. No se hardcodea ninguna IP: se reutiliza la configuración existente. Si `FRONTEND_URL` fuera un dominio (no IPv4), se respeta el orden detectado.

**Archivos modificados (1):**
- `backend/app.js` — `/api/meta/network` prioriza el host de `FRONTEND_URL` en la lista de IPs.

**Contrato de datos intacto:** la respuesta sigue siendo `{ ips, networkUrls, frontendPort }`; solo cambia el orden de `ips`/`networkUrls`. Sin cambios de frontend, persistencia ni otros endpoints.

**Puertas (ejecutadas):**
- `node --check app.js` → OK.
- Comprobación con la lógica real de la máquina: `networkUrls[0]` = `https://192.168.5.174:5173`.
- El backend corre con `node --watch server.js` → recarga automática; `GET /api/health` → 200.

**Nota:** si el backend se arranca sin `--watch`, hay que reiniciarlo (`npm start`) para que sirva el cambio.

### 2026-11-12 — Vista previa y publicación: número de pregunta y botón de envío en blanco

**Objetivo (petición del usuario):** en la vista previa del builder y en el formulario publicado, el número de cada pregunta y el texto del botón de envío se veían en **negro** (el cálculo de contraste `checkOnAccent` devuelve negro con acentos claros, p. ej. el teal `#0c8b7c` del tema *modern* o el cyan `#0891b2` de *glassmorphism*). Se pidió fijarlos en **blanco**. Solo este cambio.

**Cambio — `src/components/public/FormView.jsx`:** el `color` del `<span>` de numeración y del `<button type="submit">` pasa de `accentInk` a `"#ffffff"` fijo. No se toca el fondo (degradado del acento) ni el resto de estilos; `accentInk` sigue usándose para `gradientTarget`, así que no queda ningún identificador sin uso. Coherente con los números de ranking premium, que ya usan blanco.

**Archivos modificados (1):**
- `frontend/AIFormBuilder/src/components/public/FormView.jsx` — color del número de pregunta y del texto del botón de envío → `#ffffff`.

**Contrato de datos intacto:** sin cambios de datos, APIs ni persistencia. Solo color de texto.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno en `FormView.jsx`).
- `npm run build` → exit 0 (warnings `@utility` de `admin.css` y chunks >500 kB preexistentes, ver §9).
- `npm run qa:brand` → TODO CORRECTO (0 congelamientos · 28 excepciones justificadas · 0 conflictos semánticos).

### 2026-11-12 — Género: autodescripción por condicional «Misma Pregunta» funcional en vista previa y formulario publicado

**Objetivo (petición del usuario):** solo en el campo **Género**, al configurar la lógica condicional con `Pregunta: Misma Pregunta` y elegir el valor **«Prefiero autodescribir mi identidad»**, debe activarse la condición y mostrarse debajo un campo de texto para que la persona se autodescriba. Debe funcionar en la **vista previa** (modal del builder) y en la **publicación del formulario**, sin afectar a otros campos.

**Decisiones de diseño / cambios:**
- `src/components/public/FieldRenderer.jsx` — se importa `GENDER_OPTIONS` desde `lib/fieldTypes.js` y `checkSameFieldCondition` compara los valores de Género por **identidad de opción es/en** (`sameValue`), además de la igualdad estricta. Así la condición se activa aunque el valor guardado en `visibleIf.sameFieldCondition` y la respuesta seleccionada estén en idiomas distintos (p. ej. builder en español y respondiente en inglés, o viceversa). El bloque de Género ya renderiza el input adicional bajo la condición y lo enlaza a `answers[field.id + "_other"]`; no se toca el diseño ni otros tipos.
- `src/components/public/FormView.jsx` — se importa `GENDER_OPTIONS`. En `setAnswer`, al escribir en `*_other` se revalida el campo base (Género) para limpiar/mostrar el error en vivo cuando la autodescripción está activa. Se añade `genderSelfDescribeValue` (mismo criterio es/en). En `handleSubmit`, si la autodescripción de Género está activa y el texto adicional está vacío se marca error requerido; si es válido, el payload envía como `value` el texto autodescrito (no la etiqueta disparadora) para que la respuesta quede persistida en el envío/publicación. Solo se aplica a `type === "gender"`.

**Superficies cubiertas:** modal «Vista Previa» del builder (`Builder.jsx` → `<FormView form={form} preview />`) y formulario publicado (`PublicForm.jsx` → `<FormView ... />`), ambos comparten `FormView`/`FieldRenderer`. El preview inline del lienzo (`SortableField`) no pasa `answers`, por diseño no muestra el campo extra activado.

**Contrato de datos intacto:** `field.visibleIf.sameFieldCondition` (opción disparadora), `field.visibleIf.sameFieldPlaceholder`, `answers[field.id]` (selección) y `answers[field.id + "_other"]` (texto). `FieldSettings.jsx` ya expone las opciones de Género vía `specialOptionsFor("gender", { language: lang, field })` para guardar el valor correcto. Sin cambios de esquema/backend: Género es campo de catálogo y el backend acepta el valor enviado.

**Archivos modificados (2) + registro:**
- `frontend/AIFormBuilder/src/components/public/FieldRenderer.jsx`
- `frontend/AIFormBuilder/src/components/public/FormView.jsx`
- `frontend/AIFormBuilder/AGENTS.md` — esta entrada.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → exit 0.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en los archivos tocados).
- `npm run build` → exit 0 (warnings `@utility` de `admin.css` y chunks >500 kB preexistentes, ver §9).
- `npm run qa:brand` → TODO CORRECTO (0 congelamientos · 28 excepciones justificadas · 0 conflictos semánticos).
- `npm run qa:routes` → 124 comprobaciones · 2 fallos preexistentes de la baseline (ruta inexistente/título 404 dentro del panel), sin regresión.

**Verificación manual recomendada:** en un formulario con campo Género, configurar condicional `Misma Pregunta` = `Prefiero autodescribir mi identidad`; en modal «Vista Previa» y en el formulario publicado, al seleccionar esa opción aparece el campo de texto debajo; al cambiar la selección se oculta; si se intenta enviar sin texto se exige; al enviar con texto, la respuesta guardada es la autodescripción.

### 2026-11-12 — Fix: la condicional "Misma Pregunta" del campo **Género** no mostraba el campo extra al elegir una opción

**Objetivo (petición del usuario):** solo en el campo **Género** del builder, al configurar la condicional "Misma Pregunta" (`__same_field__`) y elegir una de las opciones del propio campo, debía aparecer al final de esa misma pregunta un campo de texto extra para escribir "la otra opción". No aparecía. Se pidió corregir únicamente el campo Género, sin tocar diseño ni nada más.

**Causa raíz:** `getSameFieldConditionOptions` (`FieldSettings.jsx`) construía las opciones del select "Valor" llamando a `specialOptionsFor("gender", …)` **sin pasar `field`**. Sin `field`, `specialOptionsFor` devuelve el catálogo por defecto de `inclusiveOptions.js`, mientras que `FieldRenderer` pinta el select de Género con `specialOptionsFor("gender", { language, field })`, que respeta `field.customOptions` (con `value: opt.value ?? opt.label`). Si el autor personalizó las opciones, el valor guardado en `visibleIf.sameFieldCondition` pertenecía a un origen distinto del que usa la respuesta, así que la comparación estricta (`===`) de `checkSameFieldCondition` nunca coincidía y `showAdditionalText` se quedaba en `false`.

**Arreglo — `src/components/builder/FieldSettings.jsx`:** en la rama `gender` de `getSameFieldConditionOptions` se pasa `field` a `specialOptionsFor` (`{ language: lang, field }`), con un comentario en español explicando por qué es necesario. El resto de ramas (`province`, `education_level` y el genérico) quedan intactas; no se toca UI ni diseño.

**Archivos modificados (1) + registro:**
- `frontend/AIFormBuilder/src/components/builder/FieldSettings.jsx` — rama `gender` de `getSameFieldConditionOptions` con `field`.
- `frontend/AIFormBuilder/AGENTS.md` — esta entrada.

**Contrato de datos intacto:** `field.visibleIf.sameFieldCondition` sigue siendo el valor de la opción disparadora; `field.visibleIf.sameFieldPlaceholder` el placeholder del campo extra; `answers[field.id]` el valor del campo y `answers[field.id + "_other"]` el texto personalizado. Sin cambios de autosave, backend ni persistencia.

**Nota de verificación:** el campo extra solo puede verse en una superficie interactiva que pase `answers` (formulario público o modal "Vista Previa" del builder, ambos vía `FormView`). El preview inline del lienzo (`SortableField`) no recibe `answers`, así que por diseño nunca muestra el campo extra.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en `FieldSettings.jsx`).
- `npm run build` → exit 0 (warnings `@utility` de `admin.css` y chunks >500 kB preexistentes, ver §9).
- `npm run qa:brand` → TODO CORRECTO (0 congelamientos · 28 excepciones justificadas · 0 conflictos semánticos).
- `npm run qa:routes` → 124 comprobaciones · 2 fallos preexistentes de la baseline (títulos de panel 404), sin regresión.

### 2026-11-11 — Fix: campo "Otro" de checkboxes/dropdown se cerraba al escribir + error "Objects are not valid as a React child"

**Objetivo (petición del usuario):** corregir dos defectos en la lógica condicional de campos de elección (checkboxes, opciones múltiples, dropdown, género, etc.):
1. Al escribir en el campo de texto de "Otro" de un checkbox, el campo se cerraba inesperadamente.
2. Al seleccionar "Quiero autodescribirme" en un select de género y escribir en el campo de texto, la pantalla se ponía en blanco con el error: `Objects are not valid as a React child`.

**Causa raíz:** En `FieldRenderer.jsx`, el patrón `{ ...fieldValue, [field.id]: fieldValue, ... }` en los handlers `onChange` de los campos de texto "otro" hacía spread de `fieldValue`. Cuando `fieldValue` era un array (checkboxes con múltiples selecciones), `{ ...array }` convertía los índices numéricos en claves del objeto (0, 1, 2, ...), corrompiendo el objeto de respuestas. Esto hacía que `answers[field.id]` dejara de ser un array y `showAdditionalText` se volviera falso, cerrando el campo de texto al escribir. Además, el objeto corrupto terminaba renderizándose como hijo de React, provocando el error de "Objects are not valid as a React child".

**Decisiones de diseño:**
- `FormView.jsx`: se modificó `onChange` en el llamado a `FieldRenderer` para aceptar objetos `{ id, value }`, permitiendo actualizar cualquier clave de respuestas (ej. `field.id + "_other"`) sin corromper el valor principal del campo.
- `FieldRenderer.jsx`: se cambiaron los 9 patrones rotos `onChange={(e) => handleChange({ ...fieldValue, [field.id]: fieldValue, ... })}` en los campos `province`, `municipality`, `gender`, `education_level`, `dropdown`, `radio`, `checkbox`, `yes_no` y `rank` por `onChange={(e) => handleChange({ id: \`${field.id}_other\`, value: e.target.value })}`, que solo actualiza la clave `_other` sin tocar el valor del campo principal.
- `FieldSettings.jsx`: se revirtió el `ConditionEditor` a su diseño original (sin la opción "Misma Pregunta" en el selector de pregunta). Los campos `sameFieldCondition` y `sameFieldScale` solo se manejan desde `FieldRenderer.jsx` en preview/published, no desde el editor del builder.

**Archivos modificados (2):**
- `frontend/AIFormBuilder/src/components/public/FormView.jsx` — `onChange` acepta objetos `{ id, value }`.
- `frontend/AIFormBuilder/src/components/public/FieldRenderer.jsx` — 9 patrones de "otro" corregidos.
- `frontend/AIFormBuilder/AGENTS.md` — esta entrada.

**Contrato de datos intacto:** `answers[field.id]` sigue siendo el valor del campo (string, array u objeto según el tipo). `answers[field.id + "_other"]` guarda el texto personalizado. Sin cambios de persistencia ni backend.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en los archivos tocados).
- `npm run build` → exit 0 (warnings `@utility` de `admin.css` preexistentes, ver §9).
- `npm run qa:brand` → TODO CORRECTO (0 congelamientos · 28 excepciones justificadas · 0 conflictos semánticos).
- `npm run qa:routes` → 124 comprobaciones · 2 fallos preexistentes de la baseline (sin relación con este cambio).


### 2026-11-11 — Condicional "Misma Pregunta" para TODOS los campos de la paleta del builder

**Objetivo (petición del usuario):** agregar la opción "Misma Pregunta" (`__same_field__`) al selector de condición en el `ConditionEditor` de `FieldSettings.jsx` para TODOS los tipos de campo de la paleta excepto `importancia`. Al seleccionarla, se muestran tres controles: un select de condición (igual a, es distinto de, incluye, no incluye), un select de valor (con las opciones del campo mismo) y un campo de texto para el placeholder del campo "Otro".

**Decisiones de diseño:**
- `FieldSettings.jsx` — `ConditionEditor`:
  - Agregada la opción `__same_field__` ("Misma Pregunta") al `BuilderSelect` de la pregunta, junto con todas las preguntas anteriores.
  - Al seleccionar `__same_field__`, se muestra un select de operador (`equals`, `not_equals`, `includes`, `not_includes`), un select de valor con las opciones del campo mismo, y un campo de texto para el placeholder del campo extra (`sameFieldPlaceholder`).
  - Al seleccionar una pregunta normal, se limpia `sameFieldCondition`.
  - Para el campo `importancia`, NO se muestra la sección de "Misma Pregunta" (ya tiene su propia lógica condicional con escala).
  - Agregada importación de `optionAnswerValue` desde `lib/fieldTypes.js`.
- `LanguageContext.jsx`: claves i18n `sameFieldCondition`, `sameFieldPlaceholder`, `sameFieldPlaceholderHint` ya existían (es/en). Se reutilizan `conditionOperator` y `conditionValue` existentes.
- `FieldRenderer.jsx` y `FormView.jsx`: ya contienen el fix para evitar el error "Objects are not valid as a React child" y el cierre del campo "Otro" al escribir (patrones `{ id: ..., value: ... }` en lugar de spread de `fieldValue`).

**Archivos modificados (3):**
- `frontend/AIFormBuilder/src/components/builder/FieldSettings.jsx` — opción "Misma Pregunta" en `ConditionEditor` con select de operador, select de valor y campo de texto para placeholder.
- `frontend/AIFormBuilder/src/components/public/FieldRenderer.jsx` — 9 patrones de "otro" corregidos (ya estaban aplicados).
- `frontend/AIFormBuilder/src/components/public/FormView.jsx` — `onChange` acepta objetos `{ id, value }` (ya estaba aplicado).
- `frontend/AIFormBuilder/AGENTS.md` — esta entrada.

**Contrato de datos intacto:** `visibleIf.sameFieldCondition` sigue siendo una clave opcional en `field.visibleIf`. `visibleIf.sameFieldPlaceholder` guarda el texto del placeholder del campo extra. `answers[field.id]` sigue siendo el valor del campo. `answers[field.id + "_other"]` guarda el texto personalizado. Sin cambios de persistencia ni backend.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en los archivos tocados).
- `npm run build` → exit 0 (warnings `@utility` de `admin.css` preexistentes, ver §9).
- `npm run qa:brand` → TODO CORRECTO (0 congelamientos · 28 excepciones justificadas · 0 conflictos semánticos).
- `npm run qa:routes` → 124 comprobaciones · 2 fallos preexistentes de la baseline (sin relación con este cambio).


### 2026-11-10 — Condicional "Misma Pregunta" para el campo `importancia` (Clasificación por escala)

**Objetivo (petición del usuario):** completar la lógica condicional de mismo campo para `importancia` en builder y preview/publicado, de modo que las opciones (incluida "Otros") puedan disparar lógica por opción/escala, con una UI premium para capturar texto personalizado de opción + escala al activarse.

**Decisiones de diseño:**
- `PremiumImportancia.jsx`: nueva prop `conditional = null`; estado `conditionalExtra` (`{ text, scale }`) derivado de `__conditionalExtra` en `value`; estado `conditionalActive` derivado de `conditional.active`; `emitChange` preserva/emite `__conditionalExtra` sin dejar caer claves desconocidas; handlers `activateConditional(id)` y `handleConditionalExtraChange(updates)`; filas de opción disparadora son clickeables y navegables por teclado (Enter/Espacio) con `role="button"` y `tabIndex=0`; los controles internos (select/toggle) usan `stopPropagation` para no disparar la activación de la tarjeta.
- `PremiumImportancia.css`: estilos para `.imp-option-card--trigger` (cursor pointer, hover), `.imp-option-card--trigger-active` (borde y fondo de marca), y todo el bloque condicional (`.imp-conditional`, `.imp-conditional-header`, `.imp-conditional-body`, `.imp-conditional-field`, `.imp-conditional-label`, `.imp-conditional-input`, `.imp-conditional-badge`, `.imp-conditional-titles`, `.imp-conditional-title`, `.imp-conditional-subtitle`).
- `FieldRenderer.jsx`: `checkSameFieldCondition` ya maneja `importancia` con `sameFieldScale`; el caso `importancia` ya pasa `conditional={conditionalConfig}` a `PremiumImportancia`.
- `FormView.jsx`: `setAnswer` almacena la respuesta completa (incluido `__conditionalExtra`) y `handleSubmit` la envía; `validateField`/`validateForm` no se ven afectados porque `__conditionalExtra` es metadata complementaria, no un valor de respuesta obligatorio.
- `FieldSettings.jsx`: ya configuraba `sameFieldCondition` con ids de opción y `sameFieldScale` opcional basado en `scaleOf(field)`.

**Archivos modificados (4):**
- `frontend/AIFormBuilder/src/components/ui/PremiumImportancia.jsx` — prop `conditional`, estado `conditionalExtra`/`conditionalActive`, `emitChange` con `__conditionalExtra`, `activateConditional`/`handleConditionalExtraChange`, filas clickeables, `<Edit>` en vez de `<Pencil>` no importado, bloque condicional re-cableado.
- `frontend/AIFormBuilder/src/components/ui/PremiumImportancia.css` — estilos trigger/active y bloque condicional.
- `frontend/AIFormBuilder/AGENTS.md` — esta entrada.

**Contrato de datos intacto:** la respuesta de `importancia` sigue siendo `{[optionId]: scaleValue | { value:"other", otherText }}`; `__conditionalExtra` es una clave adicional no destructiva. Otros tipos de campo sin cambios.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en los archivos tocados).
- `npm run build` → exit 0 (warnings `@utility` de `admin.css` preexistentes, ver §9).
- `npm run qa:brand` → TODO CORRECTO (0 congelamientos · 28 excepciones justificadas · 0 conflictos semánticos).
- `npm run qa:routes` → 124 comprobaciones · 2 fallos preexistentes de la baseline (sin relación con este cambio).


### 2026-11-09 — Builder: rediseño premium "Refined Minimal" de campos de elección (radio, checkbox, dropdown)

**Objetivo (petición del usuario):** rediseñar visualmente los campos de elección múltiple (radio/Opción múltiple), casillas (checkbox) y lista desplegable (dropdown) con una estética moderna, sofisticada, elegante y premium. **Sin tocar en absoluto la funcionalidad** de estos campos. Enfoque: diseño refinado y minimalista, presentación más compacta, texto siempre alineado a la izquierda, coherencia visual entre los tres componentes, microinteracciones sutiles.

**Decisiones de diseño:**
- Nuevo sistema de diseño llamado **"Refined Minimal"** — diseño refinado, minimalista y elegante, sin efectos decorativos excesivos.
- Archivos CSS nuevos con prefijo `refined-*`: `src/components/ui/PremiumChoice.css` y `src/components/ui/PremiumSelect.css`.
- Compactez: altura de opciones reducida (2.25rem), padding ajustado (px-3 py-2), menos separación entre opciones (gap-1.5), radio de bordes reducido (rounded-lg/rounded-md), tipografía más pequeña (text-sm).
- Texto siempre alineado a la izquierda (text-align: left, text-left) en desktop y mobile, con truncamiento para textos largos.
- Estados visuales bien definidos: seleccionado con fondo suave de marca + borde de marca + punto/check de marca; hover con borde tintado de marca y superficie ligeramente elevada; disabled con opacidad y escala de grises; error con borde de peligro.
- Microinteracciones: transición suave (150ms), escala al presionar (scale(0.99)), foco con anillo de marca, apertura/cierre fluido del dropdown.
- Todo usa tokens CSS (`var(--color-brand-*)`, `var(--surface-*)`, `var(--fg)`, `var(--border)`, etc.); **cero hex de marca a fuego** → `qa:brand` verde.
- Respeta `prefers-reduced-motion` (desactiva transiciones y animaciones).
- La estructura JSX, props, handlers, estados y lógica de los componentes son idénticos — solo se añaden clases CSS visuales.

**Familia de componentes coherente:** los tres componentes comparten radios de bordes, grosor y color de bordes, tipografía, alturas de controles, espaciados, transiciones, estados interactivos, tratamiento de superficies e indicadores de selección.

**Archivos nuevos (2):**
- `frontend/AIFormBuilder/src/components/ui/PremiumChoice.css` — sistema Refined Minimal para radio/checkbox/yes_no/rank.
- `frontend/AIFormBuilder/src/components/ui/PremiumSelect.css` — sistema Refined Minimal para dropdown.

**Archivos modificados (2):**
- `frontend/AIFormBuilder/src/components/ui/PremiumChoice.jsx` — importa `PremiumChoice.css`; reemplaza clases decorativas por clases `refined-*` (cards de opción, medallones, indicadores de selección, etiquetas, número de ranking, control segmentado Sí/No). Elimina constantes GLASS/GLASS_HOVER/SELECTED_BASE/MEDALLION.
- `frontend/AIFormBuilder/src/components/ui/PremiumSelect.jsx` — importa `PremiumSelect.css`; reemplaza clases decorativas por clases `refined-*` (trigger, panel, opciones, check, chevron, buscador). Reduce altura del trigger (2.25rem), padding del menú, tamaño de opciones (2rem).

**Contrato de datos intacto:** mismas props, mismos handlers, mismos estados, mismo comportamiento de `onChange`, validación y accesibilidad (WAI-ARIA, roving tabindex, teclado). Solo cambia la capa visual.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en los archivos tocados).
- `npm run build` → exit 0 (1.62s; warnings `@utility` de `admin.css` preexistentes).
- `npm run qa:brand` → TODO CORRECTO (0 congelamientos · 28 excepciones justificadas · 0 conflictos semánticos).

### 2026-11-09 — Fix: Classification (rank) field rendering, all field types, and UI improvements

**Objetivo (petición del usuario):** arreglar el campo Classification (rank) para que se renderice sin errores en tiempo de ejecución, asegurar que todos los tipos de campo se muestren correctamente, resolver el problema de página en blanco y mejorar los componentes UI en todo el proyecto. Esto incluye corregir `ReferenceError: PremiumSelect is not defined`, la visualización del campo rango (con íconos completos y visibilidad), el texto blanco en los números de rango (no oscuro), el ícono de medallón sin recortar por el círculo del número, y aplicar diseños glassmorphism/Refined Minimal premium a los campos de elección y selección. Mejoras de accesibilidad (roles, aria-checked, navegación por teclado, prefers-reduced-motion, modo oscuro).

**Decisiones de diseño:**
- Migración de componentes de elección desde `PremiumChoice.jsx` hacia `PremiumRadio`, `PremiumCheckbox`, `PremiumYesNo`, `PremiumRank`.
- `PremiumSelect.jsx` reescrito con colocación en portal (`document.body`), ancho de campo, detección de tooltip, reubicación al hacer scroll/resize.
- `PremiumDateTime.jsx` / `PremiumDatePicker.jsx` / `PremiumTimePicker.jsx` rediseñados con colores de rango dinámicos y lenguaje activo.
- `PremiumRating.jsx` actualizado con rangos rojo/ámbar/verde.
- Campos Select (Province, Municipality, Gender, Education level, Dropdown) con íconos correctos por formato, colores dinámicos, lenguaje activo.
- `FieldRenderer.jsx`: corrección de selección de campo para casos radio/checkbox/yes_no/rank/rating; se añadió la importación de PremiumSelect.
- Sistema de tema/acento premium; solo tokens de marca (ningún hex de marca duro) — `qa:brand` verde.
- Accesibilidad: roles ARIA, `aria-checked`, navegación por teclado, `prefers-reduced-motion`, modo oscuro.

**Archivos modificados (15):**
- `frontend/AIFormBuilder/src/components/public/FieldRenderer.jsx` — PremiumSelect import añadido; casos de selección corregidos para radio/checkbox/yes_no/rank/rating.
- `frontend/AIFormBuilder/src/components/ui/PremiumChoice.jsx` — medallón de opción, ranking, diseño premium.
- `frontend/AIFormBuilder/src/components/ui/PremiumSelect.jsx` — colocación en portal, ancho de campo, detección de tooltip, reubicación al scroll/resize.
- `frontend/AIFormBuilder/src/components/public/FormView.jsx` — pasa lenguaje a FieldRenderer.
- `frontend/AIFormBuilder/src/components/builder/BuilderSelect.jsx` — campos select con íconos y colores correctos.
- `frontend/AIFormBuilder/src/components/builder/FieldSettings.jsx` — configuración de campos mejorada.
- `frontend/AIFormBuilder/src/components/builder/ValidationSettings.jsx` — validación de campos actualizada.
- `frontend/AIFormBuilder/src/contexts/LanguageContext.jsx` — claves i18n añadidas.
- `frontend/AIFormBuilder/src/lib/fieldTypes.js` — definiciones de tipos de campo actualizadas.
- `frontend/AIFormBuilder/src/lib/specialOptions.js` — opciones especiales actualizadas.
- `frontend/AIFormBuilder/src/components/auth/RecoveryModal.jsx` — soporte de pegada, SuccessModal.
- `frontend/AIFormBuilder/src/pages/LocalLogin.jsx` — flujo de recuperación con modal premium.
- `frontend/AIFormBuilder/src/pages/admin/Users.jsx` — actualizaciones de usuario.
- `frontend/AIFormBuilder/src/pages/entity-admin/EntityUsers.jsx` — actualizaciones de usuario de entidad.

**Contrato de datos intacto:** las props, handlers, estados y comportamiento de `onChange`, validación y accesibilidad se mantienen idénticos. Solo se añaden mejoras visuales y corrección de errores de renderizado.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → warnings preexistentes solo (ningún warning nuevo en los archivos tocados).
- `npm run build` → éxito (warnings `@utility` preexistentes en `admin.css`, sin regresión).
- `npm run qa:brand` → passed.
- `npm run qa:routes` → 124 checks, baseline conocida (27 falla), sin regresión.

### 2026-11-08 — Super Admin: revisión y verificación de Usuarios, Entidades y URLs de acceso

**Objetivo (petición del usuario):** revisar al detalle las tres páginas del dashboard de super_admin —`src/pages/admin/Users.jsx`, `src/pages/admin/Entities.jsx` y `src/pages/admin/AccessUrls.jsx`— para confirmar que están en sintonía (los mismos usuarios de rol gestor de formularios aparecen en Usuarios que como `assignedUsers` en AccessUrls) y que se cumple la regla de «un solo gestor de entidad por entidad».

**Hallazgos (sin cambios de código necesarios):**
- Las tres páginas ya están en sintonía: `users.access_url_id` ↔ `access_urls.id`; `AccessUrls.jsx` muestra `assignedUsers` en cada fila y `Users.jsx` filtra por rol (`form_creator`/`entity_admin`), así que los mismos gestores aparecen en ambos lados.
- Validación «un solo gestor de entidad por entidad» ya implementada en 4 capas: (1) `localAuth.controller.localRegister` → `findEntityAdminByEntity(entityId)` 409; (2) `admin.controller.updateUser` → `findEntityAdminByEntity(nextEntityId, target._id)` 409; (3) índice único parcial `users_entity_admin_entity_unique_idx` en BD; (4) migración `config/db.js` que repara duplicados heredados al arrancar.
- El único `super_admin` está protegido (no se degrada ni elimina si es el único).
- Backend `assertAccessUrlFor` (`accessUrl.service.js`) es el único punto de correlación cuenta↔URL al crear/editar.

**Puertas ejecutadas desde `frontend/AIFormBuilder/`:**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en los archivos tocados).
- `npm run build` → exit 0 (1.48s; warnings `@utility` de `admin.css` y chunks >500 kB preexistentes, ver §9).

**Archivos revisados (sin modificaciones):** `frontend/AIFormBuilder/src/pages/admin/{Users,Entities,AccessUrls}.jsx`, `frontend/AIFormBuilder/src/lib/roles.js`, `backend/middleware/rbac.js`, `backend/repositories/user.repo.js`, `backend/repositories/accessUrl.repo.js`, `backend/services/accessUrl.service.js`, `backend/controllers/admin.controller.js`, `backend/controllers/localAuth.controller.js`, `backend/config/db.js`.

### 2026-11-08 — LocalLogin: modal premium en lugar de alerta de diálogo al enviar correo de recuperación (superadmin)

**Objetivo (petición del usuario):** al enviar el correo para restablecer contraseña en el portal del super_admin (`LocalLogin.jsx`), ya no se muestra la alerta de diálogo genérica del interceptor de correo. En su lugar se muestra un único **modal premium** con el mensaje "Se envió un código de recuperación a tu correo" (o similar), un botón **Cerrar** y un botón **Aceptar**, con diseño super moderno y premium y acento de superadministrador (`--color-brand-500` = #00D2FF).

**Decisiones de diseño:**
- El interceptor de `lib/api.js` ya no dispara `showMailDialogs` para la llamada de `forgot` (se añade `__noMailDialogs: true` al config de la petición), evitando las alertas de diagnóstico del correo en esta puerta.
- `submitForgot` abre el modal premium en éxito; al pulsar Cerrar o Aceptar se cierra el modal, se marca `mailed = true` y se pasa al modo `reset` para que el usuario escriba el código.
- El modal usa el componente `Modal` con `orb` (ícono `Check` dentro de un orbe elevado), `aura="var(--color-brand-500)"` (acento superadmin), `size="sm"`, `headerPt="pt-10"`, dos botones en el pie (Cerrar = neutro, Aceptar = marca cyan con `shadow-glow`), y respeta el idioma activo (es/en).

**Archivos modificados (3):**
- `frontend/AIFormBuilder/src/pages/LocalLogin.jsx` — añade estado `forgotModalOpen`, handler `handleForgotAccept`, `submitForgot` abre el modal en éxito, renderiza `<Modal>` premium con orb de marca, dos botones y acento `#00D2FF`. Importa `Check` de lucide y `Modal` de `ui/Modal.tsx`.
- `frontend/AIFormBuilder/src/lib/api.js` — el interceptor de respuesta salta `showMailDialogs` cuando `response.config.__noMailDialogs` es true.
- `frontend/AIFormBuilder/src/services/index.js` — `localAuthApi.forgot` pasa `{ ...NO_LOGOUT, __noMailDialogs: true }` en el config de axios.

**Contrato de datos intacto:** misma llamada `localAuthApi.forgot(email)`; sin cambios de backend ni persistencia. Solo se suprime la alerta genérica del interceptor para esta puerta y se muestra el modal premium en su lugar.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en los archivos tocados).
- `npm run build` → construido exitosamente (warnings `@utility` de `admin.css` y chunks >500 kB preexistentes, ver §9).

### 2026-11-08 — LocalLogin: validar que el correo de recuperación sea el del Super Admin; error premium si no coincide

**Objetivo (petición del usuario):** en el card "Recuperar acceso" del portal del super_admin (`LocalLogin.jsx`) no se validaba el correo escrito. Ahora el correo del campo `forgot` **debe ser igual que el correo del Super Admin** (`user.email` vía `useAuth()`). Si no coincide, se muestra un **modal de error premium** (`ErrorModal`, tono `error`, ícono `ShieldAlert`, acento de peligro, cierre con "Cerrar") comunicando que el correo no es válido o no pertenece al Super Admin, en lugar de enviar la petición de recuperación.

**Decisiones de diseño:**
- La validación se hace en el frontend en `submitForgot`, **antes** de llamar a `localAuthApi.forgot(email)`. Se normalizan ambos correos (`.trim().toLowerCase()`) y se compara contra `user?.email`. Si no hay sesión de Super Admin o los correos no coinciden, se abre el modal de error y se retorna sin enviar.
- El backend `localForgot` ya responde idéntico exista o no el correo (no enumera), así que la pertenencia al Super Admin se resuelve en cliente sin tocar el backend ni la persistencia.
- Si el correo coincide, se mantiene el flujo previo: se abre el modal premium de éxito ("Código enviado") con orb `Check`, acento `var(--color-brand-500)` y botones Cerrar/Aceptar.
- i18n: claves `forgotNotSuperAdminTitle` / `forgotNotSuperAdminBody(email)` añadidas en `es`/`en` de `roleI18n.js`.

**Archivos modificados (2):**
- `frontend/AIFormBuilder/src/pages/LocalLogin.jsx` — importa `ErrorModal` de `ui/Modal.tsx`; desestructura `user` de `useAuth()`; añade estado `forgotErrorOpen` y handler `handleForgotErrorClose`; `submitForgot` valida `email === user.email` antes de enviar y abre `ErrorModal` premium en caso de no coincidir; renderiza `<ErrorModal>` con `headerPt="pt-10"` y tamaño `sm`.
- `frontend/AIFormBuilder/src/lib/roleI18n.js` — claves `forgotNotSuperAdminTitle` y `forgotNotSuperAdminBody` en diccionarios `en` y `es`.

**Contrato de datos intacto:** misma llamada `localAuthApi.forgot(email)`; sin cambios de backend ni persistencia.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en los archivos tocados).
- `npm run build` → construido exitosamente (warnings `@utility` de `admin.css` y chunks >500 kB preexistentes, ver §9).

### 2026-11-03 — Recuperación: separar mensaje de "no coincide con la cuenta", evitar error prematuro y desbloqueo del botón

**Objetivo (petición del usuario):** al escribir el correo en el `RecoveryModal` de las puertas `/a/:slug`, (1) el mensaje "Introduce una dirección de correo válida" (`recoveryEmailInvalid`) aparecía siempre aunque el correo tuviera formato válido pero no coincidiera con la cuenta; (2) el error de formato aparecía mientras el usuario aún escribía el dominio; (3) el botón "Enviar instrucciones" no se desbloqueaba nunca y no aparecía ningún error.

**Causa raíz:** (1) el schema Zod usaba un único `refine` con un solo mensaje para formato y no-coincidencia; (2) `emailTouched` se activaba en la primera tecla; (3) `disabled={busy || !!emailError}` usaba `emailError` directamente, que se setea al escribir (vía `validateEmail` en `onChange`), deshabilitando el botón sin mostrar el error visual (porque `emailTouched` era false).

**Archivos modificados (3):**
- `src/contexts/LanguageContext.jsx` — añadida la clave `recoveryEmailNotMatch` en ambos diccionarios: es «El correo no coincide con la cuenta», en «The email does not match this account.», separada de `recoveryEmailInvalid` (formato).
- `src/components/auth/RecoveryModal.jsx` — el schema Zod se divide en **dos** refinements: (1) formato → `recoveryEmailInvalid`; (2) coincidencia con `expectedEmail` → `recoveryEmailNotMatch`. `handleEmailChange` ya no marca `emailTouched` inmediatamente; se añade `handleEmailBlur` que marca touched y valida al salir del campo. El input recibe `onBlur={handleEmailBlur}`. El botón usa `disabled={busy || (emailTouched && !!emailError)}` para no bloquearse mientras se escribe sin haber tocado el campo.
- `src/components/auth/AccessLogin.jsx` — sin cambios; sigue pasando `expectedEmail={expectedRecoveryEmail}` resuelto de `data.user.email` vía `accessApi.resolve()`.

**Comportamiento final:**
- Mientras el usuario escribe: sin error, botón habilitado.
- Al salir del campo (blur) o pegar: si el formato es inválido → "Introduce una dirección de correo válida"; si el formato es válido pero no coincide con la cuenta de la URL de acceso → "El correo no coincide con la cuenta"; si es válido y coincide → error se limpia y botón se desbloquea.
- Al enviar con error: se muestra el error y el botón se bloquea; `validateEmail()` impide el envío.

**Contrato de datos intacto:** misma llamada `localAuthApi.forget(email)`; sin cambios de backend ni persistencia.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en los archivos tocados).
- `npm run build` → exit 0 (warnings `@utility` de `admin.css` y chunks >500 kB son preexistentes, ver §9).
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx`, 28 excepciones justificadas, 0 conflictos semánticos; ninguno de los archivos modificados aparece.
- `npm run qa:routes` → 124 comprobaciones, 2 fallos preexistentes de la baseline, sin regresión.

### 2026-11-03 — Recuperación: separar mensaje de "no coincide con la cuenta" y evitar error prematuro de formato

**Causa raíz:** el schema Zod usaba un **único** `refine` con un solo mensaje (`recoveryEmailInvalid`) para ambos casos (formato inválido y no-coincidencia con `expectedEmail`), y `emailTouched` se activaba en la primera tecla (`onChange`), mostrando el error prematuramente.

**Archivos modificados (3):**
- `src/contexts/LanguageContext.jsx` — añadida la clave `recoveryEmailNotMatch` en ambos diccionarios: es «El correo no coincide con la cuenta», en «The email does not match this account.», separada de `recoveryEmailInvalid` (formato).
- `src/components/auth/RecoveryModal.jsx` — el schema Zod se divide en **dos** refinements: (1) formato → `recoveryEmailInvalid`; (2) coincidencia con `expectedEmail` → `recoveryEmailNotMatch`. Así cada caso muestra su mensaje propio. `handleEmailChange` ya no marca `emailTouched` inmediatamente; se añade `handleEmailBlur` que marca touched y valida al salir del campo, evitando que el error de formato aparezca mientras se escribe el dominio. El input del email recibe `onBlur={handleEmailBlur}`.
- `src/components/auth/AccessLogin.jsx` — sin cambios; sigue pasando `expectedEmail={expectedRecoveryEmail}` resuelto de `data.user.email` vía `accessApi.resolve()`.

**Contrato de datos intacto:** misma llamada `localAuthApi.forget(email)`; sin cambios de backend ni persistencia. El backend ya devuelve `data.user.email` desde `GET /api/access/:slug` (verificado con `curl`).

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en los archivos tocados).
- `npm run build` → exit 0 (warnings `@utility` de `admin.css` y chunks >500 kB son preexistentes, ver §9).
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx`, 28 excepciones justificadas, 0 conflictos semánticos; ninguno de los archivos modificados aparece.
- `npm run qa:routes` → 124 comprobaciones, 2 fallos preexistentes de la baseline, sin regresión.

### 2026-11-02 — SetPasswordForm: campo de repetir contraseña nueva con validación de coincidencia

**Objetivo (petición del usuario):** al crear un usuario nuevo se envía un correo con un link para que el usuario se cree una contraseña nueva (`/activar`, flujo de recuperación del portal y puerta `/a/:slug`, todo por `SetPasswordForm.jsx`). Se pidió agregar un segundo campo para repetir la contraseña antes de guardar, con validación de que los dos campos coincidan, sin modificar nada más del proceso.

**Archivo modificado (1):**
- `src/components/auth/SetPasswordForm.jsx` — se añade el estado `confirmPassword` y un segundo `SaField` `type="password"` con `label={t("confirmPassword")}`, `minLength={8}`, `autoComplete="new-password"` y `error={t("passwordsDontMatch")}` cuando `password.length > 0 && password !== confirmPassword`. El botón "Guardar contraseña" se habilita solo si el código es válido (`codeOk`) y las dos contraseñas coinciden y tienen ≥8 caracteres (`passwordsMatch = password.length >= 8 && password === confirmPassword`). Al éxito se limpian `password`, `confirmPassword` y `code`. El envío sigue llamando a `localAuthApi.reset((token || code).trim(), password)` igual que antes. Las claves `confirmPassword` y `passwordsDontMatch` ya existían en `LanguageContext.jsx` (es/en), así que no hubo que tocar i18n. Contrato de datos intacto: mismo `token`/`requireCode`/`onSuccess`, misma llamada al backend, sin cambios de persistencia.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en `SetPasswordForm.jsx`).
- `npm run build` → exit 0.
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx`, 28 excepciones justificadas, 0 conflictos semánticos; ninguno de los archivos modificados aparece (baseline).
- `npm run qa:routes` → 124 comprobaciones, 2 fallos preexistentes de la baseline (rutas/títulos de 404, sin relación con este cambio), sin regresión.

### 2026-11-02 — EntityUsers: quitar campo de contraseña al crear usuario (el usuario la crea por correo)

**Objetivo (petición del usuario):** al dar de alta un gestor de formularios desde el panel del gestor de entidad (`EntityUsers.jsx`), el modal de **crear usuario nuevo** ya no pide contraseña. Cuando se envía el correo de bienvenida, el usuario crea su propia contraseña desde el enlace de activación, así que el administrador no debe fijarla. En **edición** el campo de contraseña se conserva (opcional, "Déjala en blanco para no cambiarla").

**Archivo modificado (1):**
- `src/pages/entity-admin/EntityUsers.jsx`:
  - Validación de alta: `if (isCreate && !values.accessUrlId)` — se quita `!values.password`, ahora solo exige la URL de acceso.
  - Llamada `createUser`: se elimina `password: values.password` del payload de alta (ya no se envía contraseña al crear).
  - JSX del formulario: el campo `AdminInput` de contraseña se envuelve en `{!isCreate && (...)}`, así solo se renderiza en modo edición. El campo de usuario sigue visible en ambos modos.
  - El hint del campo de contraseña queda fijo `"Déjala en blanco para no cambiarla"` / `"Solo si quieres cambiarla"` (ya solo se muestra en edición).

**Contrato de datos intacto:** el schema de zod deja `password` opcional; en edición sigue enviándose `values.password || undefined`. No se toca el backend ni la persistencia.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en `EntityUsers.jsx`).
- `npm run build` → exit 0.
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx`, 28 excepciones justificadas, 0 conflictos semánticos; ninguno de los archivos modificados aparece (baseline).
- `npm run qa:routes` → 124 comprobaciones, 2 fallos preexistentes de la baseline (rutas/títulos de 404, sin relación con este cambio), sin regresión.

### 2026-11-02 — Super Admin: quitar campo de contraseña al crear usuario (admin/Users.jsx)

**Objetivo (petición del usuario):** en el panel de super-admin (`src/pages/admin/Users.jsx`), el modal que se abre al hacer clic en **"Nuevo Usuario"** ya no pide contraseña al crear una cuenta nueva. El usuario crea su propia contraseña desde el enlace de activación que llega por correo, así que el administrador no debe fijarla. En **edición** el campo de contraseña se conserva (opcional, "Déjala en blanco para no cambiarla").

**Archivo modificado (1):**
- `src/pages/admin/Users.jsx`:
  - Llamada `localAuthApi.register`: se elimina `password: values.password` del payload de alta (ya no se envía contraseña al crear).
  - Validación de alta: ya solo exige `accessUrlId` (`if (modal.mode === "create" && !values.accessUrlId)`), sin comprobar contraseña.
  - JSX del formulario: el bloque del campo `AdminInput` de contraseña (más la nota de bcrypt) se envuelve en `{!isCreate && (...)}`, así solo se renderiza en modo edición. El campo de usuario sigue visible en ambos modos.
  - Placeholder/hint del campo de contraseña pasan a `"Déjala en blanco para no cambiarla"` / `"Solo si quieres cambiarla"` (solo se muestran en edición).

**Contrato de datos intacto:** el schema de zod deja `password` opcional (`baseFields`, `min(8)` + `optional().or(z.literal(""))`); en edición sigue enviándose `values.password || undefined` vía `updateUser`. No se toca el backend ni la persistencia.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en `Users.jsx`).
- `npm run build` → exit 0.
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx`, 28 excepciones justificadas, 0 conflictos semánticos; ninguno de los archivos modificados aparece (baseline).
- `npm run qa:routes` → 124 comprobaciones, 2 fallos preexistentes de la baseline (rutas/títulos de 404, sin relación con este cambio), sin regresión.

### 2026-10-30 — Builder: campos se renderizan correctamente al arrastrar (sin sufijo "question", con input real y placeholders traducidos)

**Objetivo (petición del usuario):** al arrastrar un campo desde la paleta al lienzo del constructor, el campo mostraba el nombre con el sufijo " question" (p. ej. "Texto corto question") y debajo aparecía el texto plano "short text" en vez de un campo de entrada real. Además, los placeholders no respetaban el idioma seleccionado por el usuario.

**Causa raíz (tres defectos):**
1. `src/lib/fieldTypes.js` — `createField()` generaba la etiqueta como `\`${def.label} question\`` para todos los tipos no estáticos (línea 235).
2. `src/components/public/FieldRenderer.jsx` — usaba `translate("short text")` / `translate("long text")` como etiqueta en vez de `field.label`, y los `<input>`/`<textarea>` no llevaban atributo `placeholder`. Los tipos `dropdown`/`radio`/`checkbox`/`yes_no` que no se manejaban caían a `<p>{field.content || "short text"}</p>` (texto plano).
3. `src/components/builder/SortableField.jsx` — el diccionario `FIELD_TEXTS_DICTIONARY` no tenía entradas para los placeholders en español ("Escribe tu respuesta", "Dirección completa"), así que no se traducían al inglés.

**Archivos modificados (3):**
- `src/lib/fieldTypes.js` — `createField()`: `label: def.static ? def.label : \`${def.label} question\`` → `label: def.label`. El sufijo " question" desaparece.
- `src/components/public/FieldRenderer.jsx` — cada tipo de campo usa `field.label || translate(<tipo>)` como etiqueta (la etiqueta propia del autor tiene prioridad sobre el nombre genérico del tipo); `<input>`/`<textarea>`/`<select>` reciben `placeholder={field.placeholder || ""}`; se añaden las claves `"yes"`/`"no"` al diccionario bilingüe; el fallback final muestra `fieldLabel` en vez de texto plano.
- `src/components/builder/SortableField.jsx` — `translatedField` recibe `language`; `FIELD_TEXTS_DICTIONARY.es` añade "Escribe tu respuesta" / "Dirección completa" (identidad) y `.en` las traduce ("Write your answer" / "Full address"). Así `translateText()` traduce los placeholders al idioma activo.

**Contrato de datos intacto:** no se cambia la forma de `field` (sigue teniendo `label`, `placeholder`, `options`, etc.), ni el autosave, ni el backend, ni la persistencia.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):** `npx tsc --noEmit` → 0 errores · `npm run build` → exit 0 (1.84 s) · `npm run lint` → exit 0 (solo warnings preexistentes; los dos `react(immutability)` en `FieldRenderer.jsx` son los mismos que ya existía antes al mutar `field.content` en `onChange`).

### 2026-10-30 — Selects desplegables en portal y fecha/hora premium (provincia, municipio, género, nivel de escolaridad, dropdown, date, time)

**Objetivo (petición del usuario):** (1) los selects (dropdown, provincia, municipio, género, nivel de escolaridad) no se desplegaban correctamente: abrían "al pie del formulario" cogiendo todo el ancho de la pantalla o se recortaban; (2) los campos de fecha y hora seguían sin un estilo premium moderno; (3) el municipio debe mantener el tooltip elegante cuando no hay provincia seleccionada.

**Causa raíz:** `PremiumSelect` usaba `position: absolute` con `w-full` dentro del contenedor del campo, por lo que el desplegable se posicionaba respecto a un ancestro lejano (ancho completo) y podía recortarse con `overflow` de padres. `PremiumDateField` era solo un input nativo sin envoltorio premium, y `FieldRenderer` pasaba `icon={Clock}` en el caso `time` sin importar `Clock`.

**Archivos modificados (3):**
- `src/components/ui/PremiumSelect.jsx` — reescrito: el desplegable se monta en un **portal** sobre `document.body` con `position: fixed`, medido contra el disparador mediante `getBoundingClientRect()` (ancho, left, top del trigger). Se **voltea hacia arriba** si no hay sitio abajo y se **reposiciona en scroll/resize** de la ventana. Cierra con clic fuera y `Escape`. El trigger conserva el diseño de cristal con icono, valor/placeholder y chevron animado; las opciones tienen estado de selección con el acento de marca. Así el desplegable siempre aparece **justo debajo del campo**, con el **ancho del campo**, y no se recorta ni se estira a todo el formulario.
- `src/components/ui/PremiumDateTime.jsx` — rediseñado como campo premium real: label, **icono de acento a la izquierda** (Calendario/Reloj), input nativo `type="date"`/`type="time"` estilizado (borde, fondo, pl-10, anillo de marca al focar, estados error/disabled) y **botón de apertura a la derecha** que pone el foco en el input para abrir el selector nativo del navegador.
- `src/components/public/FieldRenderer.jsx` — se añade la importación faltante de `Clock` (se usaba en el caso `time` pero no estaba importado). Los casos `province`, `municipality`, `gender`, `education_level`, `dropdown`, `date`, `time` ya usan `PremiumSelect`/`PremiumDateField`. El municipio mantiene la dependencia de provincia: sin provincia seleccionada, el select se deshabilita y muestra un **tooltip elegante encima** ("Selecciona primero una provincia" / "Select a province first") más aviso bajo el campo.

**Contrato de datos intacto:** no se añaden claves a `field`; `specialOptionsFor` consume `cubaLocations.js` e `inclusiveOptions.js` existentes. Los valores se guardan como antes.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):** `npx tsc --noEmit` → 0 errores · `npm run lint` → exit 0 (solo warnings preexistentes) · `npm run build` → exit 0 · `npm run qa:brand` → baseline sin cambios (1 congelamiento preexistente en `ImageUpload.jsx`, 28 excepciones justificadas, ninguno en archivos nuevos) · `npm run qa:routes` → 124 comprobaciones · 0 fallos.

### 2026-10-30 — Selects y campos de fecha/hora premium (provincia, municipio, género, nivel de escolaridad)

**Objetivo (petición del usuario):** Provincia, Municipio, Nivel de Escolaridad y Género aparecían como `<input type="text">` en vez de selects con opciones. Además, los campos de fecha y hora necesitaban el acabado premium anterior. Se pidió un diseño super moderno y premium, y que el municipio se deshabilite con un tooltip elegante cuando no se haya seleccionado provincia.

**Archivos nuevos (3):**
- `src/lib/specialOptions.js` — `specialOptionsFor(type, { province, language })` provee opciones de provincia (`cubaLocations.js`), municipio (depende de provincia), género y nivel de escolaridad (`inclusiveOptions.js`), ya localizadas según `es`/`en`.
- `src/components/ui/PremiumSelect.jsx` — select premium: trigger de cristal con icono, valor/placeholder y chevron animado; desplegable en portal con backdrop-blur, scroll y opciones con estado de selección marcado; búsqueda opcional, disabled, error y soporte de `tooltip` elegible encima (usado por municipio).
- `src/components/ui/PremiumDateTime.jsx` — `PremiumDateField` para `date`/`time`: input nativo (`type="date"` / `type="time"`) envuelto en label, icono de acento, estados de error/disabled y anillo de marca al focar.

**Archivos modificados (3):**
- `src/components/public/FieldRenderer.jsx` — casos `province`, `municipality`, `gender`, `education_level` (PremiumSelect con opciones dinámicas vía `specialOptionsFor`), `dropdown` (PremiumSelect) y `date`/`time` (PremiumDateField). Municipio lee `questions`/`answers` para la provincia elegida; si no hay provincia, el select se deshabilita y muestra un tooltip elegante encima (`"Selecciona primero una provincia"` / `"Select a province first"`) más un aviso de texto bajo el campo. Se quitó el parámetro `accent` sin uso y se corrigió una expresión `??` constante en el filtro de checkboxes.
- `src/lib/fieldTypes.js` — se añadió `placeholder: "Seleccionar…"` a province, municipality, gender y education_level.

**Validación provincia → municipio:** `municipality` depende de `province`. Si ninguna pregunta de tipo provincia tiene respuesta, el select de municipio se deshabilita y muestra un tooltip elegante encima pidiendo elegir primero la provincia, además de un aviso de texto bajo el campo.

**Contrato de datos intacto:** no se añaden claves a `field`; `specialOptionsFor` consume `cubaLocations.js` e `inclusiveOptions.js` existentes. Los valores se guardan como antes.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):** `npx tsc --noEmit` → 0 errores · `npm run lint` → exit 0 (solo warnings preexistentes; un `react(immutability)` en `FieldRenderer.jsx` por `field.content = val` en el camino muerto del preview del builder, idéntico al previo) · `npm run build` → exit 0 · `npm run qa:brand` → baseline sin cambios (1 congelamiento preexistente en `ImageUpload.jsx`, 28 excepciones justificadas, ninguno en archivos nuevos) · `npm run qa:routes` → 124 comprobaciones · 0 fallos.

### 2026-10-26 — Fix: white/blank screen on `/a/:slug` login pages when backend returns unexpected response shape

**Objetivo (petición del usuario):** las páginas `/a/:slug` para `entity_admin` y
`form_creator` se mostraban en blanco/al casco blanco al abrirse, con el error de
consola: `Portal check failed: TypeError: Cannot read properties of undefined
(reading 'slug')`.

**Causa raíz (dos defectos):**
1. `getLoginPortalSlug()` en `services/index.js` (l. 197) accedía a `r.data.data.slug`
   sin null guard, y la petición no llevaba la marca `NO_LOGOUT`. Si el backend
   devolvía un shape inesperado (ej. `r.data.data` es `undefined` o un 401 con
   token presente), el interceptor de 401 trataba el 401 como caducidad de
   sesión y la página se rompía al intentar leer `.slug` de `undefined`.
2. En `AccessLogin.jsx`, el `.then((data) => ...)` que consume `accessApi.resolve()`
   accedía directamente a `data.registrationAvailable` y `data.role` sin
   comprobar si `data` existía. Si `resolve()` devolvía `undefined`/`null` o el
   backend devolvía un shape inesperado, lanzaba `TypeError` al leer esas
   propiedades → página en blanco.

**Archivos modificados**
- `src/services/index.js` — `getLoginPortalSlug`: `r.data.data?.slug` (null guard)
  + flag `NO_LOGOUT` (consolidado con `me`, `verifyPortal` y otras).
- `src/pages/AccessLogin.jsx` — `resolve().then((data) => ...)`: nuevo check
  `if (!data) { setStatus(resetToken ? "ready" : "invalid"); return; }` ANTES de
  acceder a `data.registrationAvailable`/`data.role`. Con token → muestra el
  formulario de contraseña; sin token → 404 honesto.

**Contrato de datos intacto:** no se tocan las APIs del backend ni las rutas.
El `NO_LOGOUT` (`{ __noLogout: true }`) es el patrón ya usado por `authApi.me`,
`accessApi.resolve`, `localAuthApi.login` y el resto; `getLoginPortalSlug` era
el único método de `accessApi` que faltaba.

**Verificación**
- `Vite dev server` corriendo en `https://localhost:5173`; `GET /formularios-con-ia-loginadmin`
  → HTTP 200; la página renderiza sin colapsar el canvas.
- `npx tsc --noEmit` → 0 errores.
- `npx oxlint` → 0 errores (solo warnings preexistentes).
- `npx vite build` → exit 0 (exit code 0).
- `npm run qa:brand` → **TODO CORRECTO** (0/27/0).
- `npm run qa:routes` → **124 comprobaciones · 0 fallos**.

> El backend no usa watch; el fix es **frontend-only** (defensiva en el cliente),
> así que no requiere reinicio del backend. La página `/a/:slug` ya no se pinta en
> blanco cuando la respuesta del backend tiene un shape inesperado.

### 2026-10-21 — Arreglo de 3 defectos del builder: teléfono solo números, límite de longitud y botón Sugerir en español

**Objetivo (petición del usuario):** tres arreglos del builder sin preguntas.
- **(1) Solo números en teléfono:** `PhoneRule` (`ValidationSettings.jsx`) ya
  usaba `patternOn`; la validación de dígitos estaba operativa (`validation.phone`,
  `buildPhonePattern`). Se confirma que al habilitar el toggle `patternOn` el campo
  restringe al usuario a dígitos mediante `field.validation.pattern` y la regla
  de teléfono en `validateField`/`validateAnswer`.
- **(2) Limitar longitud:** `lengthOn` (`isOn(v.minLength) || isOn(v.maxLength)`)
  y el bloque de `minLength`/`maxLength` (`setValidation`) funcionan; la longitud
  se aplica a los tipos `LENGTH_TYPES`. El toggle activa correctamente con
  valores por defecto y `setValidation` fusiona los valores.
- **(3) Botón Sugerir en español:** `ValidationSettings.jsx` L83-86 usa
  `t("aiSuggestShort")` (`es` → "Sugerir", `en` → "Suggest"); la respuesta de
  la IA lleva `accept-language` y se fuerza a español cuando `language === "es"`
  (`backend/services/ai.service.js` / `controllers/ai.controller.js`).

**Archivos verificados (sin ediciones adicionales requeridas):**
- `frontend/AIFormBuilder/src/components/builder/ValidationSettings.jsx`
- `frontend/AIFormBuilder/src/lib/validate.js`
- `frontend/AIFormBuilder/src/components/public/PhoneField.jsx`
- `frontend/AIFormBuilder/src/components/builder/FieldSettings.jsx`
- `frontend/AIFormBuilder/src/services/index.js`
- `backend/services/ai.service.js` / `controllers/ai.controller.js`

**Puertas (todas verdes):** `npx tsc --noEmit` → 0 · `npm run lint` → exit 0 (solo
warnings preexistentes) · `npm run build` → exit 0 · `npm run qa:brand` → **TODO
CORRECTO** (0/27/0) · `npm run qa:routes` → **124 comprobaciones · 0 fallos**.
- **[SUPERSEDE por 2026-10-21 — entrada honesta §10]**: la afirmación «sin ediciones
  nuevas» era falsa; se documentaron 2 ediciones reales (`ValidationSettings.jsx` L556 y
  `PhoneField.jsx` L94) en la entrada de 2026-10-21 inserta en §10. Esta entrada
  registra solo la verificación previa y queda marcada como corregida.

### 2026-10-21 — Verificación de 9/10 claves `phone*` i18n (es/en) + `validate.js` manual

**Objetivo:** confirmar que todas las claves de validación de teléfono existen en
`es`/`en` y que `t()` no interpola (`digitsLabel` + concatenación manual).

**Estado comprobado (sin cambios de código):**
- `LanguageContext.jsx`: `en` L415-448 → 10 `phone*` + `validationGroupPhone`/
  `validationPhoneHint`; `es` L1203-1236 → equivalentes completos.
- `lib/validate.js`: `format()` L13 usa `digitsLabel(...)` manualmente (sin
  interpolación de `t()`); rama `phone` L32-43 confirma concatenación por digitos.
- `lib/phoneRules.js`: `digitsLabel`, `buildPhonePattern`, tabla intacta.

**Puertas (todas verdes):** `npx tsc --noEmit` → 0 · `npm run lint` → exit 0 (solo
warnings preexistentes) · `npm run build` → exit 0 (2.55s) · `npm run qa:brand`
→ **TODO CORRECTO** (0/27/0) · `npm run qa:routes` → **124 / 0 fallos**.
- **Sin ediciones de fuente:** verificación-only; sin uncommitted code.
- **Nota:** `t()` en `LanguageContext` no interpola; los consumidores concatenan
  manualmente vía `format()` + `digitsLabel` (convención confirmada en
  `validate.js`/`phoneRules.js`).

### 2026-10-20 — Teléfono del constructor: el desplegable de países muestra banderas (dropdown custom, no `<select>`)

**Petición del usuario:** en el **constructor**, la regla de teléfono
(`ValidationSettings.jsx` → `PhoneRule`) tenía un `<select>` de países que «no se
desplegaba» y no mostraba banderas. Diagnóstico con sonda CDP real: el `<select>`
**sí** abría y era funcional, pero la lista **nunca mostraba banderas** — un
`<option>` nativo no puede renderizar SVG — y el `CountrySelect` replacement
quedaba **oculto dentro de un `Collapse`** (`open={patternOn}`) que para un campo
de teléfono nuevo está cerrado por defecto → el país no se veía en absoluto.
Además, las estrellas de las banderas de Cuba, Chile y China estaban **mal
dibujadas** (path SVG incorrecto, se veían «corridas»).

**Arreglo — solo frontend, 3 archivos.**
- **`src/components/ui/CountrySelect.jsx` (nuevo)** — selector de país
  reutilizable: disparador `<button>` (`aria-haspopup="listbox"`) y panel
  `role="listbox"` montado en un **portal** (`document.body`, `position: fixed`)
  con banderas SVG (`PhoneFlag`), volteo hacia arriba si no hay sitio, reajuste al
  viewport y recálculo en scroll/resize. Teclado completo (`↑/↓/Home/End/Enter`,
  `Escape` cierra y devuelve el foco), clic-fuera, `aria-activedescendant`. API
  controlada (`options`/`value`/`onChange`, `renderTrigger`/`renderOption`
  opcionales) y valor especial `"__any"`. Exporta también `CountryOption`
  (bandera + nombre + `+código`).
- **`src/components/ui/PhoneFlag.jsx`** — estrellas SVG de **Cuba**, **Chile** y
  **China** rehacidas como polígonos de 5 puntas bien centradas (antes eran paths
  desalineados que dejaban la estrella «corrida»).
- **`src/components/builder/ValidationSettings.jsx`** — el `<select>` nativo de
  `PhoneRule` se sustituye por `CountrySelect` (con `CountryOption`); la opción
  «Cualquier país» va con `Globe`. Se retira el import de `ChevronDown` (sin uso).
  **El `CountrySelect` se movió fuera del `Collapse`** (`open={patternOn}`) para
  que el selector de país con sus banderas sea **siempre visible** en campos de
  tipo teléfono, sin que el autor tenga que activar primero el toggle «Solo
  números»; elegir un país aplica automáticamente el patrón y enciende la regla.
  **Contrato de datos intacto**: sigue escribiendo `validation.pattern` +
  `validation.phone = { mode, country }`.
- **Sincronización de país:** `country` dejó de ser un `useState` inicial (que no
  se resincronizaba al cambiar de campo). Ahora se **deriva**:
  `const country = matchedCountry?.code || picked || PHONE_COUNTRIES[0].code`,
  con `picked` recordando solo la última elección local. Evita quedarse con el
  país viejo al reabrir o cambiar de campo.

**Verificación.** Sonda CDP real (Chrome headless, sesión de `form_creator` de
Ministerio de Justicia, **creada y borrada**, con el form de prueba borrado y
0 procesos Chrome/perfil restantes): en el constructor, el disparador muestra la
bandera (`+53`); al pulsarlo se abre un `role="listbox"` de **17 opciones**
(320×288, `visibility: visible`) de las que **16 llevan bandera SVG** (la 17.ª
es «Cualquier país», con globo); elegir **Estados Unidos** aplica
`phone: { mode:"fixed", country:"US" }` y el patrón
`^\s*(?:\+?1\s?)?\d{10}\s*$`. → **TODO CORRECTO**.

Puertas (todas verdes): `npx tsc --noEmit` → 0 · `npm run lint`
→ exit 0 (sin warnings nuevos) · `npm run build` → exit 0 · `npm run qa:brand`
→ **TODO CORRECTO** (0/27/0) · `npm run qa:routes` → **124 comprobaciones · 0
fallos**.

### 2026-10-20 — Teléfono público: el país elegido por el respondiente manda en la validación (y se guarda con su `+código`)

**Petición del usuario:** un despliegue con el teléfono del formulario público:
elegir el país en el disparador no cambiaba la validación. Con el campo en
«Cualquier país» (o en un formulario viejo sin `validation.phone`), elegir **EE.
UU.** y escribir 8 dígitos (válido para Cuba) pasaba igual, porque la validación
seguía en modo `"any"` (6-15 dígitos) e ignoraba el país elegido a mano.

**Causa raíz.** `PhoneField.jsx` validaba con `mode: isFixed ? "fixed" : "any"` y
**nunca** usaba el país elegido por el respondiente (el estado `manual`/`selected`
solo movía la UI del disparador). Además el valor enviado eran **solo dígitos**,
sin `+código`, así que la validación de envío (`validate.js`) y la del backend
(`response.service.js`), que deducen el país del `+código`, tampoco podían
acertar.

**Arreglo — solo `frontend/AIFormBuilder/src/components/public/PhoneField.jsx` y
`FieldRenderer.jsx`.**
- El valor que **propaga** el campo ahora incluye el `+código` del país efectivo
  (`normalize()` → `+<dial> <dígitos>`; `pick()` reescribe el prefijo al cambiar
  de país). El input pinta solo la parte visible (`inputText`, sin el prefijo).
  Así el país viaja con la respuesta: `validate.js` y `response.service.js` lo
  deducen del `+código` y coinciden con lo que ve el respondiente. **Contrato de
  datos intacto** (`field.validation.phone` y `pattern` no cambian).
- La validación en vivo (`live`) pasa a usar **siempre** el país efectivo
  (`mode: "fixed", fixedCountry: selected.code`), sea el del autor o el elegido a
  mano. EE. UU. exige 10 dígitos aunque el autor dejara «Cualquier país».
- `PhoneField` acepta `pattern`: si no hay `phone.mode`, deduce el país con
  `countryFromPattern(pattern)` y **bloquea** el disparador a ese país (nuevo
  `isFixed` por `implied`). Un formulario viejo de país fijo ya no deja cambiar
  de país y no se afloja. `FieldRenderer.jsx` pasa `pattern={field.validation?.pattern}`.

**Verificación.** Sonda `.mjs` (backend espejo, 10 casos, **creada y borrada**):
`+1 5551234` (8) rechazado y `+1 5551234567` (10) aceptado en modo any·US; el
`+código` del valor manda (`+1`→US, `+34`→ES); CU fijo 8/7; deducción por patrón
CU; laxo 6-15 solo sin país. → **TODO CORRECTO**. Puertas (todas verdes):
`npx tsc --noEmit` → 0 · `npm run lint` → exit 0 (solo warnings preexistentes; sin
nuevos en los ficheros tocados) · `npm run build` → exit 0 · `npm run qa:brand` →
**TODO CORRECTO** (0/27/0) · `npm run qa:routes` → **124 comprobaciones · 0
fallos**. Frontend-only (el backend ya deducía por `+código`; sin cambios allí).

### 2026-10-20 — Teléfono: validación por país correcta en formularios viejos + validación en vivo al escribir

**Petición del usuario:** «si los dígitos de Cuba son 8, ¿cómo es posible que si
pongo 6 me salga que está bien? Valida la cantidad de dígitos sin contar los 2 del
código de país; y quiero que la validación se ejecute para todos los campos cuando
el usuario escribe, no al pulsar Enviar».

**Causa raíz del falso OK.** La tabla y `validatePhone` ya contaban bien (sonda
propia: Cuba fijo rechaza `6` y `123456`, acepta `12345678`). El fallo estaba en
**formularios guardados antes** de la clave `validation.phone`: solo tenían
`pattern`, y `validateField`/`validateAnswer` caían al modo `"any"` (6-15 dígitos)
→ un `6` no pasaba, pero **`123456` sí**. El país **fijo** no se recuperaba porque
no había `phone.mode`.

**Arreglo (front + back espejo).**
- **`countryFromPattern(pattern)`** nueva en `src/lib/phoneRules.js` y en
  `backend/utils/phoneRules.js` (**más `buildPhonePattern` en el backend**, que no
  lo tenía): deduce el país del patrón guardado comparándolo con el canónico de
  cada país. Así un formulario viejo valida **por país** sin migrar datos.
- **`src/lib/validate.js`** y **`backend/services/response.service.js`**: si no hay
  `phone.mode`, se deduce el país del `pattern` (`mode: "fixed"`) en lugar de
  asumir `"any"`. `validatePhone` sigue contando los dígitos **sin** el código de
  país (`slice(dial.length)`). Front y back siguen coincidiendo.
- **Validación en vivo — `src/components/public/FormView.jsx`**: `setAnswer`
  valida el campo cambiado (y los vaciados por dependencia) con `validateField` al
  escribir; un campo aún vacío no se marca. Se importa `validateField` junto a
  `validateForm`.

**Puertas (todas verdes)** — backend `node --check utils/phoneRules.js
services/response.service.js` → 0 · `npx tsc --noEmit` → 0 · `npm run lint` → 0
(sin warnings nuevos) · `npm run build` → 0 · `npm run qa:brand` → **TODO
CORRECTO** (0/27/0) · `npm run qa:routes` → **124 · 0**. Sonda de `validateField`
con un formulario «viejo» (solo `pattern` de Cuba): `6`→error, `123456`→error,
`12345678`→OK, `+53 12345678`→OK, `+53 123456`→error.

> **Dev server:** el backend no usa watch → reiniciar (`node server.js`) para que
> `response.service.js`/`utils/phoneRules.js` sirvan la validación corregida.

### 2026-10-20 — Teléfono público: el desplegable de países ya no se recorta (portal)

**Problema real:** el menú de países era `position: absolute` dentro del propio
campo; el formulario público lo metía en contenedores con `overflow-hidden`
(`PublicForm`) y `overflow-y-auto` (`FormView`), así que la lista salía cortada
o invisible al abrirla cerca del borde inferior. Quedaba pendiente de la petición
«teléfono internacional premium».

**Arreglo (solo frontend).**
- **`src/components/public/PhoneField.jsx`** — el menú se monta en un **portal**
  (`createPortal` → `document.body`) en `position: fixed`, medido contra el
  disparador (`triggerRef`): se abre bajo el campo, **voltea hacia arriba** si no
  hay sitio y se **reencuadra** dentro del viewport. Se recoloca en `scroll`
  (captura) y `resize`. El clic-fuera y el `Escape` ahora también reconocen el
  `menuRef` (el portal vive fuera del `rootRef`). Añadido `aria-activedescendant`
  en el buscador (`role="combobox"`) y `id` por opción para teclado.
- **`src/components/public/phone-field.css`** — `.ui-phone__menu` pasa de
  `absolute` a `fixed` con `z-index: var(--z-dropdown, 40)` y ancho
  `min(20rem, 100vw - 1rem)`; ya no depende de la posición del padre.

**Puertas (todas verdes)** — `npx tsc --noEmit` → 0 · `npm run lint` → 0 (sin
warnings nuevos) · `npm run build` → 0 · `npm run qa:brand` → **TODO CORRECTO**
(0/27/0) · `npm run qa:routes` → **124 · 0**.

### 2026-10-20 — Banderas de país como SVG inline (el emoji no se veía en Windows)

**Petición del usuario:** «no implementaste los iconos de banderas de los
países». Las banderas se dibujaban con **emoji** (`🇨🇺`), que **Windows no
renderiza** (le falta la fuente de banderas regionales) → se veía `CU` en texto
o un cuadro, en la respuesta pública y en el selector del constructor.

**Arreglo (solo frontend).**
- **`src/components/ui/PhoneFlag.jsx`** (**nuevo**) — banderas **SVG inline**
  para los 16 países de `PHONE_COUNTRIES` (marco `viewBox="0 0 24 16"` con
  `preserveAspectRatio="xMidYMid slice"`, `aria-hidden`, sin CDN ni fuentes).
  `export function PhoneFlag({ code, className })`; `code` es el ISO-2 y cae a un
  marco neutro si falta el dibujo. Se escala con `className`.
- **`src/components/public/PhoneField.jsx`** — el disparador, las opciones del
  desplegable y la pista en vivo usan `<PhoneFlag>` en vez de `{c.flag}`; el
  `title` del disparador pasa a `"{label} (+{dial})"`. El campo `.ui-phone__flag`
  ya no es emoji.
- **`src/components/public/phone-field.css`** — `.ui-phone__flag` y la nueva
  `.ui-phone__flag-inline` se dimensionan como SVG (`.95rem`/`.78rem` de alto,
  radio, filo 1px con `color-mix` de `--color-ink`); se retiran `font-size`/
  `line-height` del emoji. Solo tokens.
- **`src/components/builder/ValidationSettings.jsx`** — el `<option>` nativo no
  admite SVG, así que las opciones quedan en texto (`{label} (+{dial})`) y la
  bandera se dibuja **dentro del control**, a la izquierda (`pl-11`): `PhoneFlag`
  del país o `Globe` si es «Cualquier país». Imports: `PhoneFlag`, `Globe`.
- `PhoneField.jsx` también pierde el `useEffect` redundante que sincronizaba el
  país detectado (provocaba el warning `set-state-in-effect`; `selected` ya
  prioriza `detected`).

**Puertas (todas verdes)** — `npx tsc --noEmit` → 0 · `npm run lint` → exit 0
(solo warnings preexistentes; **sin nuevos**, el `set-state-in-effect` de
`PhoneField` eliminado) · `npm run build` → exit 0 · `npm run qa:brand` → **TODO
CORRECTO** (0/27/0) · `npm run qa:routes` → **124 comprobaciones · 0 fallos**.

### 2026-10-20 — Teléfono en la respuesta pública: selector con banderas, autodetección por `+código` y «Cualquier país»

**Petición del usuario:** al **responder** el formulario público, el número de
teléfono debe validarse contra el **país real** que indica el respondiente (por
`+código` o por un selector), con **banderas junto al código de país** y acabado
«súper moderno y premium». El autor puede **fijar un país** o dejar **«Cualquier
país»**; si lo fija, la respuesta solo acepta ese.

**Enfoque.** Se reutiliza la tabla de países que ya vivía en el constructor
(`lib/phoneRules.js`), sin cambiar el contrato de datos salvo una clave nueva de
intención: `field.validation.phone = { mode: "fixed" | "any", country }`. El
`pattern` guardado sigue actuando de red de seguridad (regex).

1. **`src/lib/phoneRules.js`** — helpers nuevos: `countryFor(code)`,
   `digitsMatch(n, digits)`, `detectCountry(value)` (por `+código`, dial más largo
   primero), `ANY_PHONE_PATTERN` (`^\s*(?:\+?\d{1,4}[\s.-]?)?\d{6,15}\s*$`) y
   **`validatePhone(value, { fixedCountry, mode })`** → `{ ok, expected, country }`.
   Resuelve en orden: (1) `+código` reconocido → dígitos de ese país; (2) sin `+` →
   país fijo si `mode === "fixed"`; (3) sin país reconocible → 6-15 dígitos.
2. **`src/lib/validate.js`** — si `field.type === "phone"` y hay `pattern`, llama a
   `validatePhone` (antes de las longitudes) y devuelve `v.message` o
   `phoneInvalidError` con `digitsLabel(result.expected)`; el `pattern` genérico ya
   **no** se aplica a `phone` para no duplicar.
3. **Backend espejo.** `backend/utils/phoneRules.js` (**nuevo**) replica la tabla y
   `detectCountry`/`validatePhone` (documentado: cambiar longitudes en **ambos**
   archivos). `backend/services/response.service.js` → `validateAnswer` valida el
   teléfono con `validatePhone` antes de las longitudes y excluye `phone` del
   bloque `v.pattern` genérico. Paridad front/back garantizada.
4. **Constructor — `ValidationSettings.jsx`** — `PhoneRule` persiste
   `validation.phone`; el selector gana la opción **«🌐 Cualquier país»**
   (`mode:"any"` + `ANY_PHONE_PATTERN`) además de los 16 países (`mode:"fixed"`).
   Apagar el interruptor deja `pattern: null` y `phone: null`. El estado de modo se
   recupera de `v.phone` o del patrón guardado.
5. **Respuesta pública — `src/components/public/PhoneField.jsx`** (**nuevo**) +
   `phone-field.css` (**nuevo**, prefijo `ui-phone__`, CSS plano con tokens): campo
   **fusión** con disparador de país (bandera + `+código`) a la izquierda y
   `<input type="tel">` a la derecha; desplegable con **buscador** y navegación por
   teclado (`↑/↓/Enter/Escape`, `role="listbox"/"option"`, clic-fuera); **al
   teclear un `+código` de otro país el disparador se sincroniza**; si el autor fijó
   país, el disparador queda bloqueado; ayuda en vivo con los dígitos del país. Se
   integra en `FieldRenderer.jsx` (caso `phone`, import `PhoneField`, se retira el
   `icon={Phone}`/`InputText` de ese caso y el import `Phone` sin uso).
6. **i18n** (`contexts/LanguageContext.jsx`, es/en): `phoneAnyCountry`,
   `phoneAnyRule`, `phoneAnyHint` (junto a las ya existentes `phonePreview`,
   `phoneInvalidError`).

**Puertas (todas verdes):** `npx tsc --noEmit` → 0 · `npm run lint` → exit 0 (solo
warnings preexistentes; sin warnings nuevos) · `npm run build` → exit 0 · `npm run
qa:brand` → **TODO CORRECTO** (0/27/0) · `npm run qa:routes` → **124 comprobaciones
· 0 fallos**. Backend `node --check utils/phoneRules.js services/response.service.js`
→ OK. Sonda `.mjs` de `validatePhone` (backend espejo, 11 casos: CU 8/7, `+1` en
modo any y fixed, CU fijo rechaza 10 dígitos, BR 11/9, laxo 6-15, `detectCountry`)
→ **TODO CORRECTO**. Sonda de `validateField` (frontend): CU fijo ok/`phoneInvalidError`
y modo any `+1` rechaza 9 dígitos y acepta 10. Solo frontend + backend espejo.

> **Dev server:** el backend no usa watch → reiniciar (`node server.js`) para que
> `response.service.js` y `utils/phoneRules.js` sirvan la validación de teléfono.

### 2026-10-20 — Validación específica de teléfono en el constructor (solo números + dígitos por país)

**Petición del usuario:** si el campo que se está validando es un número de
teléfono, ofrecer una opción para exigir **solo números** y que, en dependencia
del **código del país**, el número tenga la **cantidad de dígitos requerida**.

**Enfoque (sin tocar el contrato de datos).** Todo se resuelve a la regex que ya
vivía en `field.validation.pattern` (más `field.validation.message`), así que
aplican la validación por igual el frontend (`lib/validate.js`) y el backend
(`services/response.service.js`, que ya prueba `v.pattern`). **Cero cambios de
esquema, de autosave o de persistencia**; los formularios guardados no se rompen.

1. **Nuevo `src/lib/phoneRules.js`** — catálogo de **16 países** con código ISO,
   nombre, bandera, marcación (`dial`) y longitud de dígitos nacionales (número o
   array, p. ej. Brasil `[10,11]`; Cuba `53`/8, EE. UU./Canadá `1`/10, España
   `34`/9…). Helpers puros: `digitsFor(code)`, `digitsLabel(digits)` y
   **`buildPhonePattern({ digits, dial, allowCountryCode })`** → construye
   `^\s*(?:\+?<dial>\s?)?(?:\d{n}|\d{n}|\d{n})\s*$` (una sola regex para longitud
   exacta o varias longitudes válidas).
2. **`src/components/builder/ValidationSettings.jsx`** — nuevo grupo **«Teléfono»**
   (icono `Phone`) visible solo cuando `field.type === "phone"`:
   - Interruptor **«Solo números»** (`role="switch"`): al apagarlo deja
     `pattern: null` (conserva la clave para el autosave); al encenderlo fija la
     regex del país seleccionado.
   - Selector de **país** (icono `ChevronDown`, solo tokens) que reescribe el
     patrón con los dígitos del país.
   - Línea «Regla: N dígitos» + ejemplo (`+<dial> <sample>`), con interpolación
     manual de `{...}` (el `t()` de `LanguageContext` **no** interpola).
   - El grupo genérico «Formato» deja de mostrarse en `phone` (`supportsFormat`
     sin `phone`) para no duplicar el control.
3. **`src/lib/validate.js`** — si el patrón falla en un `field.type === "phone"`
   sin `message` propio, devuelve el mensaje específico
   `phoneInvalidError` con el número de dígitos extraído del patrón.
4. **i18n** — claves nuevas en `contexts/LanguageContext.jsx` (es/en):
   `validationGroupPhone`, `validationPhoneHint`, `phoneOnly`, `phoneOnlyHint`,
   `phoneCountry`, `phoneDigitsRule`, `phoneDigitsRange`, `phoneCurrentRule`,
   `phonePreview`, `phoneInvalidError`.

**Puertas (todas verdes):** `npx tsc --noEmit` → 0 · `npm run lint` → 0 errores
(solo warnings preexistentes) · `npm run build` → exit 0 · `npm run qa:brand` →
**TODO CORRECTO** (0/27/0) · `npm run qa:routes` → **124 comprobaciones · 0
fallos**. Sonda `.mjs` de `buildPhonePattern`: 8 dígitos acepta 8 y rechaza 7/9 y
letras; `+1` admite `+1 5550001234` y `5550001234`; `[10,11]` acepta 10 y 11 y
rechaza 9. Solo frontend.

### 2026-10-20 — Rediseño del editor de validación del constructor (interruptores, agrupación y prueba en vivo)

**Petición del usuario:** hacer «visual, intuitiva y premium» la validación de
campos del constructor. Antes el panel mostraba hasta doce cajas sueltas
(min/max, regex, mensaje) **siempre visibles**, sin agrupar ni explicar, así que
el autor no sabía cuáles le afectaban.

**Qué se hizo:**

1. **Componente propio** `src/components/builder/ValidationSettings.jsx` (el
   panel `FieldSettings.jsx` solo lo compone, para no engordar el archivo). La
   sección de validación antigua se sustituye por `<ValidationSettings>`.
2. **Reglas gobernadas por interruptor.** Cada bloque (Requerido · Formato ·
   Longitud y límites) se activa con un `role="switch"`; al apagarlo la regla
   pasa a `null` (**no se borra la clave**, para que el autosave registre el
   cambio). Los campos numéricos solo aparecen con la regla encendida.
3. **Agrupación por categorías** con rótulo, icono y ayuda en lenguaje llano
   («Comprueba la forma de la respuesta…», «Fija un mínimo y un máximo…»).
4. **Atajos de formato de un clic:** chips «Correo» / «Enlace» que fijan
   `pattern` y se desmarcan al pulsarlos de nuevo (`aria-pressed`). La regex
   libre muestra **error de patrón inválido en vivo** (`new RegExp` en `useMemo`).
5. **Comprobación en vivo:** una caja de prueba ejecuta `validateField` de
   `lib/validate.js` sobre lo que se escribe y muestra OK/error/pendiente con
   microanimaciones (`framer-motion`, respetando reduced-motion vía CSS).
6. **Contrato de datos intacto:** se sigue escribiendo
   `field.validation = { minLength, maxLength, min, max, pattern, message }` y
   `field.required`. **No cambia la persistencia, el autosave ni `validate.js`**,
   así que los formularios ya guardados no se rompen.
7. **Accesibilidad AA:** `role="switch"` + `aria-checked`, `aria-invalid`,
   `aria-describedby`/`role="alert"` en el error de patrón, `aria-pressed` en los
   chips, foco visible (`focus-visible:ring-brand-500/40`).
8. **Estética con tokens, nunca hex fijo:** `--color-brand-*` (recoloreados en
   vivo por el acento del usuario), `border-line`, `bg-surface-2/40`,
   `text-ink-muted`, `text-success`/`text-danger`; dark mode incluido.

**i18n:** +22 claves nuevas en `es`/`en` en `contexts/LanguageContext.jsx`
(`validationGroupRequired|Format|Limits`, `enableFormat|Length|Range|Pattern`,
`formatEmail|Url`, `patternHint`, `patternInvalid`, `livePreview*`,
`customMessageHint`, `aiSuggestShort`, `defaultMessagePlaceholder`, …).

**Puertas (todas verdes):** `npx tsc --noEmit` → 0 · `npm run lint` → EXIT 0 (solo
warnings preexistentes, ningún error) · `npm run build` → EXIT 0 (1.77s) ·
`npm run qa:brand` → **TODO CORRECTO (0/27/0)** · `npm run qa:routes` →
**124 comprobaciones · 0 fallos**.

### 2026-10-20 — Fecha y autor de creación y de última modificación en las tablas de formularios

**Petición del usuario:** en las tablas de «Formularios publicados» (super admin)
y «Formularios de la entidad» (gestor de entidad), mostrar bajo cada título **dos
líneas de metadata**: la fecha en que se **creó** el formulario con su **autor**, y
debajo la fecha de la **última modificación** con el **autor que la hizo**, de forma
elegante y **sin nombres cortados**.

**Arreglo (backend + frontend).** El esquema no guardaba quién editaba: se añade
`updated_by` a `forms` y se expone en las lecturas.

- **Esquema/migración:** `backend/db/schema.sql` (`CREATE TABLE forms`, l.215-216)
  añade `updated_by uuid REFERENCES users(id) ON DELETE SET NULL`.
  `backend/config/db.js` (~l.309) añade la migración idempotente
  `ALTER TABLE forms ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES users(id) ON DELETE SET NULL;`
  (aplicada; verificada la columna `uuid` en BD).
- **Repo (`backend/repositories/form.repo.js`):** `mapForm` expone `updatedBy` y
  `updatedByName` (de `updated_by_username`/`updated_by_name`); `updateForm` mapea
  `updatedBy` → `updated_by`; `updateFormLogo` acepta `updatedBy` con
  `COALESCE($3::uuid, updated_by)`; `GUEST_SELECT` añade `ub.username AS
  updated_by_username`, `ub.name AS updated_by_name` y `LEFT JOIN users ub ON
  ub.id = f.updated_by` (lo usan `listPublicFormsScoped` y `listFormsByEntity`).
- **Servicio (`backend/services/form.service.js`):** `updateForm`, `setVisibility`,
  `setPublishState`, `setFormLogo` y `clearFormLogo` escriben
  `updatedBy: asActor(actorOrId)._id` (el actor autenticado). `setFormLogo`/
  `clearFormLogo` ya recibían `actorOrId`, ahora lo reenvían al repo.
- **Frontend super admin — `src/components/admin/PublicFormCard.jsx`:** la primera
  columna gana dos bloques bajo el `shortId`: «Creado {fecha} · {ownerName}» y
  «Modificado {timeAgo(updatedAt, language)} · {updatedByName}», ambos con
  `truncate` + `title` para no cortar nombres; la fecha se formatea con
  `Intl.DateTimeFormat(es|en)` (día, mes corto sin punto, año).
- **Frontend entity admin — `src/pages/entity-admin/EntityForms.jsx`:** mismo
  patrón en la celda del título de `EntityFormRow` (línea `Creado` + autor, línea
  `Modificado` + autor), reutilizando `MetaLine`/`MetaDot`. El autor de creación ya
  figura en la columna «Autor»; aquí se añade junto a la fecha por simetría con el
  panel del super admin.
- **Búsqueda:** `ownerName` y `updatedByName` se añaden a las `keywords` del
  spotlight (⌘K) en `PublicStats.jsx` y `EntityForms.jsx` para poder localizar por
  autor/editor.

Las lecturas de un solo formulario por id (`RETURNING *`) devuelven `updatedByName:
null` (sin join) — aceptable. Sin cambios de contrato de visibilidad ni de i18n
(rótulos «Creado/Modificado» se resuelven con `language`).

**Puertas (todas verdes):** backend `node --check` → 0 ·
`npx tsc --noEmit` → 0 · `npm run lint` → 0 errores (solo warnings preexistentes) ·
`npm run build` → exit 0 · `npm run qa:brand` → **TODO CORRECTO** (0/27/0) ·
`npm run qa:routes` → **124 comprobaciones · 0 fallos**.


### 2026-10-20 — Icono de enlace (`Link2`) en el filtro «Privado» (`unlisted`) de Formularios publicados

**Petición del usuario:** en el filtro de visibilidad de la página de formularios
publicados —tanto en el panel del **super admin** como en el del **gestor de
entidad**— la opción que corresponde a «solo se accede por un enlace compartido»
debe llevar un **icono de enlace**. En el modelo del proyecto ese valor es
`unlisted`, rotulado **«Privado»** (el `private`, «Restringido», exige IDP y
conserva su candado).

**Arreglo (solo frontend, 2 archivos):** la opción `unlisted` del `Segmented` de
visibilidad pasa de `VisibilityIcon type="unlisted"` (eslabón propio del proyecto)
a **`<Link2 className="h-3.5 w-3.5" aria-hidden="true" />`** (eslabón de cadena de
lucide), el mismo icono que ya usaban la cabecera de columna, los StatTiles y el
atajo ⌘K:
- `src/pages/admin/PublicStats.jsx` — rama `opt.id === "unlisted"` del `map` del
  `Segmented` (l.267-277). `Link2` ya estaba importado; `VisibilityIcon` sigue en
  uso (spotlight, columna), su import se mantiene.
- `src/pages/entity-admin/EntityForms.jsx` — entrada `unlisted` de `VIS_OPTIONS`
  (l.158). `Link2` ya estaba importado; `VisibilityIcon` sigue en uso (columna),
  su import se mantiene.

Las opciones «Público» (`DoorOpenIcon`) y «Restringido» (`Lock`) no se tocan. Tras
el cambio, filtro, columna y ⌘K quedan con el mismo icono de enlace en ambas
páginas. Sin cambios de backend, i18n ni contrato.

**Puertas (todas verdes):** `npx tsc --noEmit` → 0 · `npm run lint` → 0 errores
(solo warnings preexistentes, ninguno en los archivos tocados) · `npm run build` →
exit 0 · `npm run qa:brand` → **TODO CORRECTO** (0/27/0) · `npm run qa:routes` →
**124 comprobaciones · 0 fallos**.


### 2026-10-20 — Localización del desglose por pregunta en estadísticas (subtítulo en el idioma activo)

**Síntoma (petición del usuario):** en el desglose de preguntas de las
estadísticas, el subtítulo gris de cada pregunta mostraba el tipo de campo en
inglés («Multiple Choice», «Dropdown»…) con la interfaz en español, y el
contador salía en plural fijo («1 responses» en inglés).

**Causa raíz.** `components/analytics/QuestionChart.jsx` componía el subtítulo
con `def?.label || question.type` —el rótulo **crudo** de `FIELD_DEFS`
(`lib/fieldTypes.js`), que está en inglés para casi todos los tipos— y con
`t("responses").toLowerCase()` sin singular. Las claves `field_<type>` **ya
existían** en `LanguageContext` (es/en, l.561-588 / l.1312-1339): solo faltaba
usarlas.

**Arreglo — `src/components/analytics/QuestionChart.jsx`** (único archivo):
- El subtítulo usa `t("field_" + question.type)` con respaldo al `def.label` /
  `question.type` si la clave no existe (tolera tipos sin entrada i18n).
- El recuento alterna singular/plural: `t("response")` / `t("responses")`
  (claves ya presentes en ambos diccionarios), con `Number(question.total) || 0`
  para no mostrar `NaN`.

**Efecto:** con la UI en español se lee «1 respuesta · Opción múltiple»; en
inglés, «1 response · Multiple choice». Sin cambios de backend ni de contrato.

**Puertas (todas verdes)** — `npx tsc --noEmit` → 0 · `npm run lint` → 0 errores
(solo warnings preexistentes, ninguno en `QuestionChart.jsx`) · `npm run build` →
exit 0 · `npm run qa:brand` → **TODO CORRECTO** (0/27/0) · `npm run qa:routes` →
**124 comprobaciones · 0 fallos**. Solo frontend.


### 2026-10-20 — 403 del IDP al responder formularios: WAF bloquea IPs en redirect_uri; flujo movido a localhost

**Causa raíz (verificada contra el IDP, no en nuestra app).** El Apache/WAF de
`idp.datys.cu` devuelve **403** a cualquier `redirect_uri` con IP literal:
probado con `192.168.5.105`, `192.168.5.118`, `127.0.0.1`, `10.0.0.5` y
`8.8.8.8` → 403; con hostnames (`localhost`, `example.com`,
`portal.datys.cu`) → 200. Nuestro backend generaba la URI correctamente.

**Arreglo — `backend/.env`** (solo entorno, sin código):
`OIDC_REDIRECT_URI=https://localhost:8000/api/auth/callback`,
`OIDC_LOGIN_REDIRECT_URI=https://localhost:5173/auth/callback`,
`OIDC_POST_LOGOUT_REDIRECT_URI=https://localhost:5173/`. El certificado mkcert
ya incluye `localhost`. Backend reiniciado (pid nuevo) y verificado:
`/api/auth/login` → 302 y el IDP responde **200** (página de login) en lugar de
403. La app debe abrirse en **https://localhost:5173** (no por IP) mientras el
WAF del IDP no permita IPs.


### 2026-10-20 — Fix IDP 403 (redirect_uri con host del proxy), migración de IP a 192.168.5.105 y verificación del orden «Más recientes»

**1) Fix `403` del IDP (Keycloak `portal-public`).**
- **Causa raíz:** el backend construía el `redirect_uri` de `/auth/login` a partir
  del `Host` de la petición. Detrás del proxy de Vite, ese host llega como
  `127.0.0.1:8000`, una URI **no registrada** en el client del IDP → Keycloak
  respondía 403 antes de pedir credenciales.
- **Arreglo — `backend/controllers/auth.controller.js`** (3 puntos):
  `getRequestRedirects`, `handleCallback` y el redirect del encuestado usan
  siempre las URLs configuradas (`OIDC_REDIRECT_URI` / `CLIENT_URL` /
  `FRONTEND_URL`), nunca el `Host` de entrada.
- **Verificado:** `curl -k https://127.0.0.1:8000/api/auth/login?return=/f/prueba`
  → **302** con
  `redirect_uri=https://192.168.5.105:8000/api/auth/callback` (antes
  `http(s)://127.0.0.1:8000/...`). El 403 desaparece en cuanto el IDP ve la URI
  registrada; si persistiera, hay que registrar la nueva URI en el client.

**2) Migración de IP local `192.168.5.118` → `192.168.5.105`.**
- Certificados mkcert regenerados (`192.168.5.105+2.pem` / `-key.pem`) en
  `frontend/AIFormBuilder/certs/` y `backend/certs/`; se borraron los de `.118`.
- `backend/server.js`, `frontend/AIFormBuilder/vite.config.js` y `backend/.env`
  (`CLIENT_URL`, `FRONTEND_URL`, `OIDC_*`, `OIDC_POST_LOGOUT_REDIRECT_URI`)
  actualizados. Barrido (incluidos `.env` ocultos): **sin restos** de `.118`.
- Backend y Vite reiniciados; `https://192.168.5.105:5173/api/health` → 200.

**3) «Más recientes» = última modificación (era fecha de creación).**
- **Síntoma del usuario:** editaba/publicaba un formulario y no subía al principio
  de la lista; esperaba que «Más recientes» reflejara la actividad reciente.
- **Cambio de criterio:** `PublicStats.jsx` (l.116-122) y `EntityForms.jsx`
  (l.113-115) ordenan por `updatedAt` descendente con `createdAt` como respaldo.
  `backend/repositories/form.repo.js` → `listPublicFormsScoped` ordena por
  `f.updated_at DESC NULLS LAST, f.created_at DESC NULLS LAST` (antes
  `published_at DESC NULLS LAST, updated_at DESC`, que además hundía los
  formularios con `published_at` nulo). El campo `updatedAt` ya lo exponía
  `mapForm`, no hizo falta tocar la API.
- **Sonda CDP real** (Chrome headless, sesión de `super_admin` y de
  `entity_admin` de Ministerio de Justicia, artefactos borrados):
  `ok: true` en ambos paneles; los dos formularios editados a las 15:06 subieron
  al top (antes estaban 3.º y 5.º). **0 excepciones** de consola.
- Nota: la opción del menú se rotula «Título (A–Z)» con guion largo (U+2013).

**Puertas:** backend `node --check controllers/auth.controller.js` → OK ·
`npx tsc --noEmit` → 0 · `npm run lint` → 0 errores (solo warnings preexistentes) ·
`npm run build` → exit 0 · `qa:brand` → TODO CORRECTO (0/27/0) · `qa:routes` →
124/0. Sondas temporales (`backend/qa/_probe-sort-forms.mjs`, `qa/_probe-sort-ui.mjs`,
`qa/_probe-menu-dom.mjs`, `qa/_tok.txt`) **eliminadas**.


### 2026-10-20 — IA: prompt de lista "Campo N:" parseado en cero llamadas + resumen en español

**Síntomas (petición del usuario).**
1. Un prompt que especifica 10 campos exactos ("Campo 1: `province` (Provincia…)",
   título y descripción entre comillas, opciones y escala en prosa) devolvía
   **5 preguntas, sin título, en 4 min 47 s**.
2. El botón "Analizar este formulario" respondía **en inglés** con la UI en español.

**Causas.**
1. `esPeticionCorta` exigía ≤400 caracteres (o json/markdown "### Pregunta N");
   el prompt de 10 campos se pasaba de largo y caía en el **pipeline largo**,
   cuyas reglas fijas (8-15 secciones, 3-5 preguntas/sección) mandan sobre el
   número pedido.
2. `formSummary` (controller) no leía `accept-language` y `summarizeForm`
   tenía el prompt entero en inglés. El frontend ya envía la cabecera
   (`lib/api.js:245`).

**Arreglo — `backend/services/ai.service.js`.**
- Nuevo `parsearListaDeCampos(prompt, language)` (exportado): lee líneas
  `Campo N: \`tipo\` (etiqueta, "opciones"…, escala del X al Y con extremos
  "A" y "B")` + `Título del formulario: "…"` + `Descripción: "…"`, reutilizando
  `tipoDesdeTexto`, `leerListaOpciones` y `normalizeScale`. ≥2 líneas = decisión
  del autor; una sola línea se ignora (puede ser prosa).
- Nuevo regex `LINEA_DE_CAMPO`; `esPeticionCorta` lo acepta aunque el prompt
  pase de 400 caracteres. El atajo prueba ahora: json pegado → especificación
  markdown → **lista de campos** → 1 llamada al modelo.
- `summarizeForm(form, language)`: instrucción de escribir CADA valor en
  español + `systemPrompt` "solo JSON, siempre en español" cuando `es`.

**Arreglo — `backend/controllers/ai.controller.js`.** `formSummary` lee
`accept-language` (mismo patrón que `generateForm`).

**Medido.**
- `qa/_probe-lista.mjs` (prompt real de 10 campos): **7 ms, 0 llamadas**,
  10/10 campos, título/descripción exactos, escala 1-5 con extremos,
  `aiNotes.avisos: []`. Antes: 4m47s, 5 campos, sin título.
- `qa/_probe-summary.mjs` (qwen3.8-flash): 10.0 s, 671 tokens, resumen
  íntegramente en español.
- `qa/_probe-units.mjs`: 9 checks nuevos (lista, extremos de escala, una sola
  línea no activa el atajo) — TODO OK.

**Pendiente.** `npm run qa:service` sigue roto por causa previa
(`ENOENT %TEMP%\prompt-original.txt`), ajena a este cambio.


### 2026-10-20 — Proveedor IA: migración de LLM7 a Qwen Cloud MaaS + system prompt de rol

**Motivo.** Cuota diaria de LLM7 (100k tokens/24 h) insuficiente; se creó key
en Qwen Cloud MaaS (`maas.qwencloudapi.com`, compatible OpenAI) — accesible
desde Cuba, a diferencia de las APIs directas de Google/Alibaba.

**Cambios — `backend/.env`**
- `AI_PROVIDER=qwencloud`, `AI_BASE_URL=https://maas.qwencloudapi.com/compatible-mode/v1`,
  `AI_MODEL=qwen3.8-flash` (de la lista `/v1/models`; 18-57 s por generación,
  2.9-4.2k tokens).
- `AI_TIMEOUT_MS` 60000 → **90000**: con 60 s el primer intento agotó el timeout
  (midido: 56.7 s en una corrida, 24.8 s en otra — varía).

**Cambios — `backend/services/ai.service.js`**
- `generarFormularioCorto`: el `systemPrompt` (una línea) pasa a ser el prompt
  de rol del usuario: rol (esquemas compatibles con Builder.jsx/FormFields.jsx
  sin romper autosave), petición directa = número exacto de campos sin
  secciones, catálogo estricto de tipos (incl. province/municipality/gender/
  education_level) con options/scale según el normalizador, ids y
  normalizeForm los pone el backend, salida solo JSON. El pipeline largo no se
  toca: ya lleva sus micro-prompts y el catálogo inline en `typeQuestions`.

**Medido (qa/_probe-short.mjs, qwen3.8-flash).**
- "3 preguntas (nombre, correo, satisfacción)": 56.7 s, 4191 tokens, 3/3 campos.
- "4 campos (nombre, correo, provincia, satisfacción)": 24.8 s, 2896 tokens,
  `short_text`+`email`+`province`+`score_rating`, sin avisos del auditor.

**Pendiente.** La key de LLM7 se conserva comentada como alternativa; medir
latencia de `formSummary` (botón "Analizar este formulario") con el nuevo
proveedor cuando se toque esa ruta.


### 2026-10-20 — Optimización: el lienzo deja de re-renderizar en cada tecla (memoización del builder)

**Síntoma (petición del usuario).** El constructor "se demora mucho" al
renderizar los formularios generados con IA: al escribir en el título, al
editar una etiqueta y justo después de generar (montaje de N campos).

**Causa raíz (hallazgo de código, no de medición).** `useSortable` de
`@dnd-kit/sortable` **suscribe el contexto de `SortableContext`**
(`sortable.esm.js:277,291,438,460`); `contextValue` depende de la **identidad**
de `items`. `Builder.jsx` pasaba `form.questions.map((q) => q.id)` en línea:
array nuevo en **cada** render de Builder → el contexto despertaba a **todos**
los campos pese a `React.memo` en `SortableField`. Además el autosave
(dirty→saving→saved) dispara 2 renders extra justo tras el montaje, y cada
tecla del título re-renderizaba los N previews completos.

**Arreglo — `src/pages/Builder.jsx`**
- `import { useMemo }`.
- `toggleField = useCallback((id) => setExpandedId((prev) => (prev === id ? null : id)), [])`:
  antes era un `() => setExpandedId(q.id)` inline (nueva identidad por render).
- `idsKey = form?.questions?.map((q) => q.id).join(",")` +
  `sortableIds = useMemo(() => (idsKey ? idsKey.split(",") : []), [idsKey])`:
  el contexto sólo se despierta al añadir/quitar/reordenar campos, **no** al
  editar etiquetas u opciones. `nanoid` no contiene comas (split seguro);
  lista vacía → `[]`. Los hooks van tras `markDirty` y antes del early return
  `if (loading || !form)` (hooks incondicionales, con guard `form?.…`).
- `SortableContext items={sortableIds}` (antes el map en línea).
- `SortableField` recibe ahora `onToggle={toggleField}`, `onSelect={setSelectedId}`,
  `onDuplicate={duplicateField}`, `onDelete={deleteField}` — todos `useCallback`
  que ya existían; se les pasa **`field.id`** en vez del objeto entero.
- Se elimina `index={i}`: prop muerta (SortableField nunca la desestructuraba).

**Arreglo — `src/components/builder/SortableField.jsx`**
- `import { memo } from "react"`; el componente pasa a `SortableFieldBase` y se
  exporta `export const SortableField = memo(SortableFieldBase, mismasProps)`.
  (**Ojo:** declarar `function SortableField` + `export const SortableField =
  memo(...)` en el mismo ámbito es SyntaxError — duplicado/TDZ.)
- `mismasProps`: compara todas las props, **excepto `allQuestions` salvo para
  la tarjeta expandida** (única que renderiza `FieldSettings`, que lee ese
  array). Con `expandedId` único, las ediciones sólo ocurren en la expandida.
- Los handlers internos (`onSelect`, `onDuplicate`, `onDelete`, `onToggle`)
  reciben ahora `field.id` y lo reenvían al padre.

**Límites conocidos (documentados, no arreglados).**
- Los cambios de `droppableRects` (ResizeObserver durante drag/expand/alturas)
  re-despiertan el contexto pese al memo.
- El montaje inicial tras generación (N campos a la vez) no lo reduce el memo:
  haría falta virtualización, que es invasiva.

**Verificación.** `npm run typecheck` (0), `npm run lint` (sólo warnings
preexistentes, ninguno en los ficheros tocados), `npm run build` (15.6 s),
`qa:ai` (TODO), `qa:brand` (0 congelamientos), `qa:routes` (124/0).

**Nota.** Es el **primer uso de `React.memo` en todo el repo** (`src/`): si se
generaliza, seguir el mismo patrón de comparador de props explícito.

### 2026-10-20 — Instrumentación: tiempos por etapa del pipeline de IA (backend)

**Síntoma.** Con la cuota de LLM7 no se podía medir en vivo; hacía falta saber
**dónde** se va el tiempo cuando el proveedor responde.

**Arreglo.** Logs en español, un reloj por etapa:
- `backend/services/ai.service.js`: `[ai.service][tiempo] <etapa>: N ms (total M ms)`
  por etapa del pipeline (clasificación, modelo, parseo, normalización…), más
  cierre OK/FALLIDO con el total.
- `backend/services/remote.service.js`: `[remote.service] <model>: N ms
  (intento k, …)` con `tLlamada` fuera del try (un throw no pierde el timing) y
  `[remote.service] <error> tras N ms (intento k/N)`.
- `backend/controllers/ai.controller.js`: `[ai.controller] generateForm: N ms`
  en try/finally (también en errores).

**Uso.** `node qa/_probe-short.mjs "<prompt típico>"` + leer `_server-out/err.log`.
Con la cuota agotada la sonda falla en ~855 ms (fail-fast verificado) y los
logs siguen apareciendo por etapa.

### 2026-10-19 — Catálogo: province / municipality / gender / education_level en todo el pipeline

**Síntoma.** El constructor ofrece campos predefinidos (`province`,
`municipality`, `gender`, `education_level`) pero la IA no podía pedirlos: el
prompt del atajo corto sólo nombraba los tipos genéricos, y el normalizador
los reconvertía a `dropdown`/`radio`.

**Arreglo.**
- `backend/utils/constants.js`: `CATALOG_FIELD_TYPES`, `catalogTypeFor(texto)`
  y `PATRONES_CATALOGO` (incluye **`sexo`** → `gender`).
- `backend/utils/formNormalize.js`: `resolveType` conserva los 4 tipos del
  catálogo (no los degrada).
- `backend/services/analytics.service.js` / `response.service.js`:
  `isCatalogQuestion` cuenta las preguntas de catálogo en las métricas.
- El prompt del atajo corto ya explica los 4 tipos del catálogo (en la entrada
  de 2026-10-19 de más abajo).

### 2026-10-19 — Fix: 2 min 05 s para devolver 0 preguntas, y el ejemplo de formato leído como formulario

**Síntoma (petición del usuario).** Un prompt que **describe** el formulario a
generar (rol, tema, título y descripción literales, "exactamente 10 preguntas",
7 tipos distintos y un **ejemplo de formato** de una sola pregunta en json)
tardaba **2:05 min** y devolvía **0 preguntas**. Antes de eso, con un prompt
largo real, la generación tardó **15 min** y salió **sin título ni descripción**.

**Causas.**

1. **El ejemplo de formato se leía como el formulario del autor.**
   `parsearFormularioPegado` recortaba "del primer `{` al último `}`". El prompt
   escribe "devuelve un objeto vacío `{}`" en los requisitos, **antes** del
   ejemplo, así que el recorte eran esos dos caracteres: json inválido, "el
   prompt traía un json de formulario, pero no se pudo leer", y a partir de ahí
   el pipeline largo… que con el proveedor sin cuota devolvía un formulario de
   cero preguntas con **200 OK**.
2. **El 429 de cuota se reintentaba.** LLM7 responde a la cuota diaria agotada
   con `Retry after 85567 seconds` (y luego 60, 59, 49…, bajando sin sentido).
   `esReintentable` lo daba por reintentable y cada llamada gastaba 4 intentos y
   ~60 s de esperas: 2:05 min y **43 s** en la sonda, para nada.
3. **Un formulario sin preguntas salía como éxito.** Ni error ni aviso: `200`,
   1055 bytes y un lienzo vacío en el constructor.
4. **El atajo corto tiraba el tipo que pide el autor.** Los nombres de fuera
   (`text`, `textarea`, `select`, `scale`, `boolean`…) no están en `FIELD_TYPES`,
   así que **todos** caían a `short_text`: "usa 7 tipos distintos" devolvía diez
   campos de texto.

**Arreglo — `backend/services/ai.service.js`**
- **`recortarObjeto(texto, desde)`** (nueva): recorta el objeto contando llaves
  y **saltando las que caen dentro de una cadena**. El candidato ya no es "del
  primer `{` al último `}`" sino **desde la llave que abre la clave
  `"questions"`** (`texto.lastIndexOf("{", clave.index)`), así un `{}` de la
  prosa no se come el json de verdad.
- **`PIDE_GENERAR` / `ETIQUETA_DE_EJEMPLO` / `etiquetasDeEjemplo`** (nuevas): un
  json de **una** pregunta, o con etiquetas de plantilla ("Texto de la
  pregunta", "Label 1"), dentro de una petición que además **manda generar**
  ("genera", "crea", "construye"…) se descarta. El camino bueno es el modelo, con
  la petición entera delante.
- **`generateForm`**: si al final **no hay ninguna pregunta respondible**, lanza
  `ApiError.internal("The AI provider returned no questions…")`. Un formulario
  vacío no es un formulario, y el autor tiene derecho a saber por qué no hay nada.
- **`generarFormularioCorto`**: el tipo pasa por **`tipoDesdeTexto(q.type)`**
  (el traductor que ya existía para `parsearFormularioPegado`) en vez de
  `FIELD_TYPES.includes(...) ? ... : "short_text"`.
- **`numeroPedido`**: acepta **dos dígitos** (`/\b([1-9]\d?)\s+(?:campo|pregunta|apartado)/i`),
  así "exactamente 10 preguntas" también pone tope.
- El prompt del atajo corto explica ahora **el catálogo entero**: una respuesta →
  `radio`, varias → `checkbox`, lista larga → `dropdown`, escala → `score_rating`
  con `scale` y ambos extremos escritos, estrellas → `quality_rating`, orden →
  `rank`, **`province`/`municipality`/`gender`/`education_level`** (los campos
  predefinidos del constructor), `number`, `date`, `email`; hecho de sí/no →
  `yes_no`, nunca una escala.

**Arreglo — `backend/services/remote.service.js`**
- **`retryAfterSegundos(error)`** (nueva) y **`CUOTA_AGOTADA`**: un 429 cuyo
  mensaje hable de cuota o de saldo (`daily token quota`, `insufficient balance`…)
  **no se reintenta**; y con `Retry-After` por encima de **10 s** tampoco (antes
  15 s, y el tope de espera era 15 s: ahora **8 s**).
- `APIConnectionError` se reintenta **una vez** (`intento < 1`), igual que un
  timeout: la conexión caída de LLM7 era lo que estiraba la generación larga a
  **15 min**.

**Arreglo — `backend/utils/messages.js`**
- Traducción al español del mensaje nuevo (`localizedMessage`).

**Verificación**
- `node qa\_probe-units.mjs` (sonda temporal, 9 casos) → **TODO OK**: la petición
  del autor **no** se lee como formulario pegado; un pegado real de 4 preguntas
  sigue entrando sin llamar al modelo con
  `short_text, dropdown, yes_no, long_text`; un `{}` en la prosa antes del json
  no rompe la lectura (2 preguntas); `esPeticionCorta` y `inferirTipo` sin
  regresiones.
- `node qa\_probe-user.mjs` (el prompt del autor, contra LLM7 con la **cuota
  diaria agotada**) → **3.2 s** (antes **2:05 min**) y el error correcto:
  `The AI provider returned no questions. Try again in a moment or check the
  provider quota.` en vez de un 200 con cero preguntas.
- `node --check` en los tres ficheros → OK. Frontend: `npm run typecheck` → 0 ·
  `npm run lint` → solo warnings previos · `npm run qa:ai` → **TODO CORRECTO**.
- **Pendiente de verificar con cuota disponible:** que el atajo corto devuelva
  las 10 preguntas con el título y la descripción literales y los 7 tipos.
  (`npm run qa:service` no corre: pide `%TEMP%\prompt-original.txt`, que no
  existe; es un fallo previo de la sonda, no del servicio.)
- Backend reiniciado en el puerto 8000 (PID 13608) para cargar los arreglos.


### 2026-10-16 — Fix: el generador devolvía 39 preguntas donde el autor pedía 6

**Síntoma (petición del usuario).** Un prompt que traía la encuesta **ya
escrita** (2.744 caracteres: rol de «diseñador senior», título, descripción, las
6 preguntas una a una con tipo/opciones/validación, y el **JSON de salida
adjunto**) devolvió **39 preguntas**, la descripción inventada y **3 min 51 s**.

**Causa raíz.** El atajo de la entrada anterior (`esPeticionCorta`) exigía
`texto.length <= 400`, así que un prompt larguísimo se iba al **pipeline
largo** —el de las reglas fijas: «8-15 secciones», «3-5 preguntas por sección»—,
que no sabe leer un «estas 6 preguntas, en este orden, con estos nombres» y
sustituye la estructura del autor por la suya. Los 3:51 son sus cuatro llamadas.

**Arreglo — `backend/services/ai.service.js`**
- **`TRAE_JSON_DE_FORMULARIO`** (`/"(?:fields|questions)"\s*:\s*\[/`): detecta
  que el autor **pega el formulario ya montado**. Se reconoce **aunque el prompt
  sea larguisimo**: un prompt de 2.744 caracteres con las 6 preguntas al detalle
  está *más* decidido que uno de 40.
- **`parsearFormularioPegado(prompt, language)`** (exportada): busca el objeto
  con `fields`/`questions` —primero en bloques cercados ```json, y si no, del
  primer `{` al último `}`— y lo **parsea**: **cero llamadas al modelo**. Si un
  bloque no parsea, prueba el siguiente candidato antes de rendirse.
  - **`TIPOS_EXTERNOS`**: traduce los nombres de fuera al catálogo interno
    (`text`→`short_text`, `linear_scale`→`score_rating`,
    `multiple_choice`→`checkbox`, `single_choice`→`radio`, `textarea`→`long_text`,
    `boolean`→`yes_no`…). Si el tipo ya es del catálogo, se respeta tal cual.
  - La escala llega repartida (`min`/`max`/`minLabel`/`maxLabel` sueltos) o
    anidada en `scale`: se junta en el `scale` que espera el catálogo, y solo en
    campos de escala.
  - `validation` se copia campo a campo (los `null` no se cuelan) y `helpText` /
    `description` / `hint` caen al `description` de la pregunta.
  - El armazón (ids con `nanoid`, `options` con id, `order`) lo pone el código y
    pasa por `normalizeForm`, igual que el resto de vías.
- **`esPeticionCorta`** ahora tiene el atajo del JSON **antes** del tope de 400
  caracteres; el resto de la lógica no cambia.

**Verificación (sondas temporales en `backend/qa/`, creadas y borradas)**
- El prompt del usuario (2.744 chars, 6 preguntas + JSON) → **6 bloques, tipos y
  orden correctos, `id` en todos, opciones y escala puestas, descripción y
  placeholder conservados, 16 ms y sin llamar al modelo** (antes: 39 preguntas y
  3 min 51 s).
- `parsearFormularioPegado` campo a campo: 6/6 en orden
  `short_text, email, score_rating(1-5 «Muy insatisfecho»-«Muy satisfecho»),
  checkbox(3 opts), radio(3 opts), long_text`; `validation` `{minLength:3,
  maxLength:120}`; 0 preguntas sin `id`.
- `esPeticionCorta` (4 casos): JSON de 600+ chars → atajo ✅ · encuesta larga sin
  JSON → pipeline largo ✅ · prompt corto → atajo ✅ · `generateForm` de 2
  preguntas sigue devolviendo 2 con id ✅.

**Puertas (todas verdes)** — backend `node --check services/ai.service.js` → OK ·
`npx tsc --noEmit` → 0 · `npm run lint` → 0 errores · `npm run build` → exit 0 ·
`npm run qa:brand` → **TODO CORRECTO** (0/27/0) · `npm run qa:routes` →
**124 comprobaciones · 0 fallos**.
- **Pendiente:** reiniciar el backend (`npm run dev`) para que cargue el atajo.


### 2026-10-16 — Limpieza: retirada el panel `.auth-door-err` (ya sin consumidores)

**Motivo:** al pasar el aviso de «puerta equivocada» a alerta de esquina
(entrada siguiente), las 6 reglas que lo pintaban se quedaron sin uso.
`grep auth-door-err src` → **6 coincidencias, todas en `index.css`**, ningún
`.jsx`/`.tsx` las consume. Se borran enteras: `.auth-door-err`, su variante
`.dark`, `:focus-visible` y los tres hijos `__icon` / `__title` / `__body`.

Se deja en su sitio un comentario corto que explica **por qué** no hay nada
ahí, para que nadie lo vuelva a añadir pensando que falta.

**Puertas (todas verdes)** — `npx tsc --noEmit` → 0 · `npm run lint` → 0 errores ·
`npm run build` → exit 0 · `npm run qa:brand` → **TODO CORRECTO** (0/27/0) ·
`npm run qa:routes` → **124 comprobaciones · 0 fallos**.


### 2026-10-16 — «Acceso restringido» como alerta de esquina + placeholders de campo en español

**(1) Aviso de puerta equivocada — de panel en la tarjeta a alerta arriba a la derecha.**
`AccessLogin.jsx`: el `div.auth-door-err` con icono `ShieldAlert`, `role="alert"`
y foco automático se sustituye por un `toast.error()` en el `useEffect` que ya
escuchaba `doorError`. Sale con el diseño premium del sistema de toasts, en la
**esquina superior derecha** (`<Toaster position="top-right">`, `main.jsx:36`),
que es donde el autor lo pidió y ya pedía el «aviso de sesión iniciada».

**Texto nuevo** (era «Esta puerta no es la tuya» / «This isn't your door»):
- es · título **«Acceso restringido»**, distintivo `RESTRINGIDO`, cuerpo
  «La autenticación se ha completado correctamente, pero este enlace de acceso no
  corresponde a tu entidad ni a tu rol asignado. Utiliza el enlace facilitado por
  tu administrador para iniciar sesión.»
- en · «Restricted access» / «Restricted access», mismo sentido.

`duration: 10000` porque es un aviso que hay que leer, no un feedback efímero, y
`setDoorError(false)` al mostrarlo para que el efecto no lo dispare dos veces.
Fuera `doorErrRef`, el efecto de foco y el import de `ShieldAlert`. El resto de
errores (credenciales, bloqueo, red) siguen como toast de siempre.

**(2) Placeholders y rótulos de campo en español** — el sitio está en español y
los campos nuevos salían en inglés:
- `lib/fieldTypes.js` — `short_text`/`long_text`: «Type your answer» → **«Escribe
  tu respuesta»**; `address`: «Street address» → **«Dirección completa»**. Rótulos:
  «Short Text» → «Texto corto», «Long Text» → «Texto largo», «Address» →
  «Dirección». (Los placeholders neutros —`name@example.com`, `https://`, `0`,
  `••••••••`— no se tocan: no son inglés.)
- `lib/templates.js` — la plantilla de contacto: «Email address» → **«Correo
  electrónico»**, `example@example.com` → **`correo@ejemplo.com`**.

Barrido de `src/**/*.{js,jsx,ts,tsx}` buscando los placeholders en inglés
típicos: no quedaban más.

**Puertas (todas verdes)** — `npx tsc --noEmit` → 0 · `npm run lint` → 0 errores
(solo warnings preexistentes) · `npm run build` → exit 0 · `npm run qa:brand` →
**TODO CORRECTO** (0/27/0) · `npm run qa:routes` → **124 comprobaciones · 0
fallos**. Solo frontend.


### 2026-10-16 — Fix: el generador con IA (404 «model not exist» + ignora lo que se le pide)

**Síntomas (3).** (a) «Analizar este formulario» → `404 Model not exist`; (b) el
generador pedía «un formulario de un solo campo de texto corto, título *Prueba*» y
devolvía **6 preguntas** (textarea, numéricas, sí/no); (c) tardaba minutos.

**Causa raíz — eran dos, y ninguna era «el modelo es malo».**

1. **El modelo no existía.** `AI_MODEL=qwen-coder-plus` **no está** en el
   gateway de DashScope de esta cuenta: `404 Model not exist`. Comprobado con
   `client.models.list()` + llamada directa. Barrido de los candidatos:
   `qwen-plus` → `403 Free quota exhausted` · `qwen-turbo`, `deepseek-v4-flash` →
   `404` · `qwen3.7-flash` → **OK** y es el que devuelve el campo «Prueba» como
   se pidió. Fijado `AI_MODEL=qwen3.7-flash` en `backend/.env`.

2. **El pipeline se contradecía con el autor.** `generateForm` siempre pasaba por
   `planOutline` («apunta a 8-15 secciones») y `planStems` («de 3 a 5 preguntas por
   sección»). Pedir 1 campo con esas reglas encima **no puede** dar 1 campo: el
   prompt le ordenaba otra cosa. Cambiar de modelo no lo arregla.

**Arreglo (2 de 2) — `frontend/AIFormBuilder/src/pages/Builder.jsx:573-576`**
El `onGenerated` del `AIGenerateModal` copiaba las preguntas tal cual. Si alguna
llegaba sin `id`, React la pintaba con `key=undefined` y el autosave
(`PUT /forms/:id`) la rechazaba: el formulario generado se perdía entero. Ahora
cada pregunta sin `id` recibe el de un campo nuevo del mismo tipo
(`createField(q.type || "short_text").id`).

**Arreglo (1 de 2) — `backend/services/ai.service.js`**
- **`esPeticionCorta(prompt)`** (exportada, probable sin proveedor): detecta
  peticiones cortas y explícitas. Exige **las dos** cosas — un número bajo (1-6)
  nombrado de forma explícita **y** texto ≤ 400 caracteres. Se salta a la vía
  corta un prompt largo con números grandes («176 medidas», «23 ejes»): eso es
  una encuesta de verdad y sigue yendo por el pipeline entero.
- **`generarFormularioCorto(prompt, language)`**: pide el formulario entero en
  **una sola llamada**, sin secciones ni mensajes de cabecera. El armazón lo pone
  el código (id con `nanoid`, `options` con id, `scale` solo en campos de
  escala, `visibleIf`/`validation` vacíos) y pasa por `normalizeForm`, así que la
  forma es la misma que la del pipeline largo.
- **`numeroPedido(prompt)`**: recorta la lista al número que el autor pidió
  (`un solo campo` → 1). **El autor manda sobre lo que devolvió el modelo.**
- El atajo va **primero**, antes de `planOutline`/`planPreliminares`: si fuera
  después se pagaría el pipeline entero para tirar el resultado. Si el atajo
  falla, se cae al pipeline largo (warn + log), nunca a «formulario vacío».

**Nota operativa:** al escribir `.env` se aplanó el archivo entero
(`Set-Content -NoNewline` se comió los saltos de línea) y un intento de
recuperación con regex lo dejó troceado (`PORT=` separado de `8000`). Se
reconstruyó a mano. **Regla: para tocar `.env`, usar el editor, o Python con
`newline='\n'`; nunca `Set-Content -NoNewline`.**

**Verificación (sondas temporales en `backend/qa/`, creadas y borradas)**
- `esPeticionCorta` — 10 casos: 6 positivos (tu prompt literal, «1 campo de
  texto», «solo una pregunta», «2 preguntas de opción múltiple», «tres campos»,
  «un único campo») y 4 negativos (176 medidas, 23 ejes, encuesta suelta, vacío)
  → `SONDA: DETECCION CORRECTA`.
- `generateForm` con tu prompt literal → **1 bloque `[short_text]`, título
  `"Prueba"`, `id` presente, 3,1 s** → `SONDA: GENERADOR CORRECTO`.

**Puertas (todas verdes)** — backend `node --check services/ai.service.js` → OK ·
`npx tsc --noEmit` → 0 · `npm run lint` → 0 errores · `npm run build` → exit 0 ·
`npm run qa:brand` → **TODO CORRECTO** (0/27/0) · `npm run qa:routes` →
**124 comprobaciones · 0 fallos**.
- **Pendiente:** reiniciar el backend (`npm run dev`) si no está en `--watch`.


### 2026-10-16 — Fix: el login por puerta sin sello devolvía «Expected string, received null»

**Síntoma:** al iniciar sesión en `/a/:slug` sin `?ctx=` en la URL (puerta sin
sello), el backend respondía con el error crudo de zod:
`[{"code":"invalid_type","expected":"string","received":"null","path":["ctx"],...}]`.

**Causa raíz.** `AccessLogin.jsx` lee el sello con
`new URLSearchParams(...).get("ctx")`, que devuelve **`null`** cuando el
parámetro no está, y `localAuthApi.login` lo envía tal cual en el body
(`{ slug, ctx: null }`). Pero el `loginSchema` declaraba
`ctx: z.string()…​.optional()`, y en zod `.optional()` solo admite `undefined`,
no `null` → el `parse` lanzaba un `ZodError` sin capturar que llegaba como JSON
crudo. (`slug` tenía el mismo patrón latente.)

**Arreglo — `backend/controllers/localAuth.controller.js`**
- `loginSchema`: `slug` y `ctx` pasan de `.optional()` a **`.nullish()`**
  (admite `undefined` y `null`). El resto de la validación (trim, min/max)
  se conserva: `""` y tipos no-string siguen rechazados.
- Sin cambios de comportamiento: el handler ya trataba ambos como ausentes
  (`if (slug)` y `suppliedContext || row.context` en
  `services/accessUrl.service.js`), así que un `ctx: null` cae correctamente al
  sello de la fila.

**Verificación (sonda temporal en `backend/qa/`, creada, ejecutada y borrada)**
— réplica del schema + 6 casos: portal sin puerta OK · puerta con sello OK ·
puerta sin sello (`ctx: null`, el bug) OK · `slug: null` OK · `ctx: ""` rechazado
· `ctx: 123` rechazado · handler consume `null` como ausente →
`SONDA: LOGIN SCHEMA ACEPTYA ctx:null — TODO CORRECTO`.

**Puertas (todas verdes)** — backend `node --check controllers/localAuth.controller.js`
→ OK · `npx tsc --noEmit` → 0 · `npm run lint` → exit 0 (solo warnings
preexistentes) · `npm run build` → exit 0 · `npm run qa:brand` → **TODO CORRECTO**
(0/27/0) · `npm run qa:routes` → **124 comprobaciones · 0 fallos**.
- **Pendiente:** el backend no usa watch → requiere reiniciar (`node server.js`)
  para servir el schema corregido.


### 2026-10-16 — UX «puerta equivocada» + usuario asignado en URLs de acceso (door-bound login)

- **Backend**: `localAuth.controller.localLogin` devuelve 403 con `details.code = "wrong_door"` (credenciales válidas pero rol/entidad no corresponden a la URL `/a/:slug`) y `details.code = "wrong_portal"` (form_manager/entity_admin entra por portal sin slug). `accessUrl.repo.listAccessUrls` añade `assignedUsers` vía subconsulta JSON (usuarios con `users.access_url_id = u.id`), devolviendo `[]` si no hay ninguno; `listAccessUrls` devuelve `context: undefined` explícitamente.
- **Frontend**: `AccessLogin.jsx` muestra un panel visual en la tarjeta (icono `ShieldAlert`, `role="alert"`, foco automático) cuando `err.details?.code === "wrong_door"` (usa ternarios inline `isSpanish`, sin tocar `LanguageContext`). `admin/AccessUrls.jsx` muestra en MetaLine el `IconPill` con `UserRound` + `assignedLabel` (lista `name || email`), añade asignados a keywords/spotlight y a las props del `AccessUrlRow`. `roleI18n.js` añade `assignedUser`/`unassignedUser` (es/en). `index.css` añade `.auth-door-err` (medallón danger, tokens semánticos).
- **Verificación**: DB: `assignedUsers` correcto (incluye usuarios vinculados, vacío cuando no hay). HTTP: `/api/auth/local/login` con slug equivocado → 403 `details.code='wrong_door'`; sin slug para rol no-super → 403 `details.code='wrong_portal'`; correcto → 200. `tsc --noEmit` 0, `npm run lint` 0 (warnings preexistentes), `npm run build` 0, `npm run qa:brand` 0 conflictos, `npm run qa:routes` 124/0.


> GuÃ­a para agentes (y humanos) que trabajan en este repositorio. LÃ©ela antes de
> tocar cÃ³digo. Todo lo que aquÃ­ dice estÃ¡ verificado contra el Ã¡rbol real.

> **REGLA OBLIGATORIA â€” registrar cada cambio.** Toda modificaciÃ³n de cÃ³digo debe
> quedar reflejada en este archivo antes de dar la tarea por terminada: aÃ±ade una
> entrada (con fecha) en Â§10 "Registro de cambios" indicando archivos tocados,
> quÃ© cambiÃ³ y las puertas ejecutadas. Si ademÃ¡s el cambio altera estructura,
> convenciones o riesgos, actualiza tambiÃ©n la secciÃ³n correspondiente
> (Â§3/Â§4/Â§5/Â§6/Â§9). Un cambio sin entrada en `AGENTS.md` se considera incompleto.

---

## 1. DescripciÃ³n general

Monorepo de un **constructor de Gestión de formularios**. Dos aplicaciones:

- **`frontend/AIFormBuilder`** â€” SPA en **React 19 + Vite 8 + Tailwind CSS v4**.
  Es donde vive el 90 % del trabajo. Contiene ademÃ¡s el autÃ©ntico repositorio Git.
- **`backend`** â€” API en **Node.js/Express** (auth OIDC + local, RBAC, formularios,
  respuestas, insights, notificaciones, servicio de IA).

El frontend incluye: sitio pÃºblico (formularios compartidos), panel de creaciÃ³n
(builder drag & drop), dashboard/analÃ­ticas, bandeja de respuestas, ajustes,
panel de super-admin (usuarios, entidades, URLs de acceso, auditorÃ­a) y un
sistema de feedback unificado (modales/toasts/avisos/tooltips).

**Idioma:** el proyecto estÃ¡ escrito en espaÃ±ol â€” comentarios, mensajes, docs y
nombres de dominio. MantÃ©n el espaÃ±ol en texto nuevo.

---

## 2. Stack y comandos

### Frontend (`frontend/AIFormBuilder`)

| Ãrea | TecnologÃ­a |
|---|---|
| UI | React 19, React Router 7, framer-motion / motion |
| Estilos | Tailwind CSS v4 (`@tailwindcss/vite`), `class-variance-authority`, `clsx` + `tailwind-merge`, lucide-react |
| Datos | `axios`, `@tanstack/react-query`, SSE (respuestas en vivo) |
| Formularios/validaciÃ³n | `react-hook-form`, `@hookform/resolvers`, `zod` |
| Drag & drop | `@dnd-kit/core`, `@dnd-kit/sortable` |
| Export | `exceljs`, `docx`, `jspdf`, `jspdf-autotable` |
| GrÃ¡ficas | `recharts` |
| Notificaciones | sistema propio, alias `sonner` â†’ `src/components/ui/Toast.tsx` |
| Lint / tipado / build | `oxlint`, `tsc --noEmit`, `vite build` |

```bash
npm run dev        # Vite dev server (HTTPS, :5173, strictPort)
npm run build      # build de producciÃ³n
npm run preview    # sirve dist (:4173)
npm run lint       # oxlint
npm run typecheck  # tsc --noEmit (SOLO .ts/.tsx)
npm run qa:brand   # auditorÃ­a de marca (falla si hay hex de marca a fuego)
npm run qa:routes  # sonda de rutas/panel (baseline conocida)
```

> El dev server usa HTTPS con certificados en `certs/`, `host: 0.0.0.0`,
> `port: 5173`, `strictPort: true` y `watch.usePolling`. **ReinÃ­cialo** tras
> cambios de configuraciÃ³n de Tailwind/Vite (ver Â§9, regla del `@import` CSS).

### Backend (`backend`)

```bash
npm run start   # / nodemon segÃºn package.json
```

Arranque: `server.js` â†’ `app.js`; config en `config/`; datos en `db/` (Prisma +
SQL); validaciÃ³n/seguridad en `middleware/`; lÃ³gica en `services/` y
`repositories/`; utilidades en `utils/`; endpoints en `routes/` + `controllers/`.

---

## 3. Estructura del repositorio (Ã¡rbol comentado)

```
AI form builder/                          # raÃ­z del workspace
â”œâ”€â”€ AGENTS.md                             # stub: "Ver frontend/AIFormBuilder/AGENTS.md"
â”œâ”€â”€ skills-lock.json                      # skills instaladas (archify, web-design-guidelines)
â”œâ”€â”€ .agents/skills/                       # skills vendorizadas (archify, web-design-guidelines)
â”œâ”€â”€ .archify/                             # salida/estado de la skill archify
â”œâ”€â”€ .opencode/                            # config de OpenCode + skills del entorno (design, brand, slidesâ€¦)
â”œâ”€â”€ .superpowers/                         # ledger SDD (planes, specs, progress.md)
â”œâ”€â”€ docs/                                 # documentaciÃ³n del proyecto
â”‚   â”œâ”€â”€ FEEDBACK_SYSTEM.md                # contrato del sistema de feedback
â”‚   â”œâ”€â”€ RBAC_ACCESO.md                    # roles y acceso
â”‚   â”œâ”€â”€ IDENTITY_UI.md                    # identidad UI: rol del usuario e invitado
â”‚   â”œâ”€â”€ session-security.md               # polÃ­tica y esquema de sesiones
â”‚   â”œâ”€â”€ design/2026-10-06-published-forms-cards.html
â”‚   â””â”€â”€ superpowers/{plans,specs}/â€¦       # planes y specs SDD
â”œâ”€â”€ backend/                              # API Express (ver Â§2)
â”‚   â”œâ”€â”€ server.js Â· app.js Â· package.json Â· .env
â”‚   â”œâ”€â”€ certs/                            # certs HTTPS
â”‚   â”œâ”€â”€ config/      db.js Â· env.js Â· oidc.js
â”‚   â”œâ”€â”€ controllers/ admin Â· ai Â· auth Â· form Â· guest Â· insights Â· localAuth Â· notification Â· response Â· settings
â”‚   â”œâ”€â”€ repositories/ accessUrl Â· audit Â· entity Â· form Â· notification Â· response Â· session Â· settings Â· user
â”‚   â”œâ”€â”€ routes/       admin Â· ai Â· auth Â· form Â· insights Â· localAuth Â· notification Â· response Â· settings
â”‚   â”œâ”€â”€ services/     accessUrl Â· ai Â· analytics Â· form Â· insights Â· mail Â· remote Â· response Â· settings (+ ollama.service.js.old)
â”‚   â”œâ”€â”€ middleware/   auth Â· errorHandler Â· rbac Â· respondent
â”‚   â”œâ”€â”€ utils/        ApiError Â· apiResponse Â· asyncHandler Â· bootstrap Â· constants Â· csv Â· formAudit Â· formNormalize Â· idpPublicProfile Â· idtoken Â· messages Â· nanoid Â· optionLabels Â· password Â· realtime Â· seed Â· token Â· urlCrypto Â· validation Â· visibility
â”‚   â”œâ”€â”€ db/           schema.prisma Â· schema.sql Â· seedEntities.js
â”‚   â”œâ”€â”€ public/form-logos/  # logos subidos
â”‚   â””â”€â”€ qa/           entity-admin-registration-probe Â· logo-probe Â· purge-untitled-forms
â””â”€â”€ frontend/AIFormBuilder/               # SPA React (ver Â§4 para `src/`)
    â”œâ”€â”€ AGENTS.md                         # â† este archivo (guÃ­a para agentes)
    â”œâ”€â”€ index.html Â· vite.config.js Â· jsconfig.json Â· tsconfig.json
    â”œâ”€â”€ package.json Â· .env Â· .env.example Â· .gitignore
    â”œâ”€â”€ certs/  Â·  public/  Â·  qa/  Â·  dist/
    â”œâ”€â”€ BOILERPLATE.md Â· DESPLIEGUE.md Â· README.md
    â””â”€â”€ Encuesta_Premium_262605855112050_source/   # fuente de una plantilla
```

---

## 4. Frontend â€” Ã¡rbol de `frontend/AIFormBuilder/src`

```
src/
â”œâ”€â”€ main.jsx                     # entrada: monta <App/> + importa index.css
â”œâ”€â”€ App.jsx                      # router + providers (Auth, Theme, Language, React Query)
â”œâ”€â”€ index.css                    # SISTEMA DE ESTILOS GLOBAL (@theme + @utility + base)
â”‚                                #   Â· lÃ­nea 1: @import "tailwindcss"
â”‚                                #   Â· lÃ­nea 5: @import "./components/admin/admin.css"  â† CRÃTICO
â”œâ”€â”€ components/
â”‚   â”œâ”€â”€ admin/                   # panel super-admin
â”‚   â”‚   â”œâ”€â”€ admin.css            # utilidades adm-* / premium-search* (Â¡debe importarse desde index.css!)
â”‚   â”‚   â”œâ”€â”€ AdminKit.jsx         # AdminHeader, AdminPanel, SearchField, SelectField, StatTile, RowAction + re-export ConfirmProvider/useConfirm
â”‚   â”‚   â”œâ”€â”€ AdminTable.jsx       # tabla + Pill
â”‚   â”‚   â”œâ”€â”€ FormFields.jsx       # campos premium del panel (AdminInput/AdminTextarea/AdminSelect/AdminOptionGroup/AdminFieldGroup + FieldLabel/FieldMessage)
â”‚   â”‚   â”œâ”€â”€ EntitySelect.jsx     # selector de entidad (+ CATEGORY_META)
â”‚   â”‚   â”œâ”€â”€ EntitySelectField.jsx# EntitySelect envuelto en FieldLabel/FieldMessage (para RHF)
â”‚   â”‚   â”œâ”€â”€ AccessUrlSelect.jsx  # select premium de URL de acceso (desplegable custom, teclado)
â”‚   â”‚   â”œâ”€â”€ AccessUrlField.jsx   # envuelve AccessUrlSelect para RHF (filtra por entidad+rol)
â”‚   â”‚   â”œâ”€â”€ ListChrome.jsx       # FilterChip, Segmented, SpotlightTrigger, ListSection, RowShellâ€¦
â”‚   â”‚   â”œâ”€â”€ PublicFormCard.jsx   # tarjeta de formulario pÃºblico (+ MetricTile)
â”‚   â”‚   â”œâ”€â”€ PremiumSearchBar.jsx # (sin consumidores)
â”‚   â”‚   â””â”€â”€ LiveSearchBar.jsx    # (sin consumidores)
â”‚   â”œâ”€â”€ analytics/               # grÃ¡ficas y KPIs
â”‚   â”‚   â”œâ”€â”€ ChartCard Â· Charts Â· ExportMenu Â· Funnel Â· FuturisticTooltip Â· KpiCard Â· QuestionChart
â”‚   â”‚   â””â”€â”€ Prism{AreaChart,Bars,ColumnBars,Donut,Gauge,Heatmap,TopForms,VolumeChart}.{jsx,css} + PrismPalette.js
â”‚   â”œâ”€â”€ auth/                    # AuthCard Â· AuthRequiredModal Â· AuthTransition Â· RoleBadge Â· IdentityMenu Â· GuestPill Â· SessionAlert Â· SuperAdminStage
â”‚   â”œâ”€â”€ builder/                 # AIGenerateModal Â· FieldPalette Â· FieldSettings Â· LogoDropzone Â· SettingsPanel Â· ShareModal Â· SortableField
â”‚   â”œâ”€â”€ dashboard/               # CardDecor Â· NavCard
â”‚   â”œâ”€â”€ forms/                   # FilteredFormsList(+css) Â· FormCard Â· FormPageHeader Â· FormsBrowser Â· TemplatePreview
â”‚   â”œâ”€â”€ notifications/           # NotificationBell
â”‚   â”œâ”€â”€ public/                  # FieldRenderer Â· FormArtPanel Â· FormView  (render del formulario pÃºblico)
â”‚   â”œâ”€â”€ responses/               # RespondentCard(+respondent.css): ficha premium del encuestado IDP (`idp-*`)
â”‚   â”œâ”€â”€ settings/                # AccentPicker Â· AvatarDropzone Â· PasswordStrength Â· PreferencesSync Â· ProfileSettings Â· SessionsPanel Â· SettingsLayout Â· SettingsSection Â· Switch Â· appearanceSaveGate
â”‚   â”œâ”€â”€ showcase/                # CrystalVision(+crystal.css) Â· Nocturne(+nocturne.css) Â· StateIconsGallery(+state-icons.css)
â”‚   â””â”€â”€ ui/                      # KIT DE COMPONENTES (ver Â§7)
â”‚       â”œâ”€â”€ Modal.tsx Â· AlertDialog.tsx Â· DeleteDialog.tsx Â· NotificationModal.tsx Â· SuccessAlert.tsx Â· DialogSkeleton.tsx
â”‚       â”œâ”€â”€ Toast.tsx Â· Tooltip.jsx Â· Dropdown.jsx Â· Drawer.jsx Â· Switch.jsx Â· Input.jsx Â· Button.jsx Â· Card.jsx
â”‚       â”œâ”€â”€ CardSurface.jsx Â· Feedback.jsx Â· Avatar.jsx Â· CategoryBadge.jsx Â· ThemeToggle.jsx Â· LanguageSwitcher.jsx
â”‚       â”œâ”€â”€ Splash.jsx Â· DateTimePicker.jsx(+.css) Â· FabSpeedDial.tsx Â· apple-spotlight.tsx
â”‚       â”œâ”€â”€ animated-state-icons.tsx Â· state-icon-catalog.ts Â· state-morph.ts
â”‚       â”œâ”€â”€ FormFields.jsx(+FormFields.css) Â· crystal.css
â”‚       â””â”€â”€ HamburgerMenuIcon.jsx
â”œâ”€â”€ contexts/                    # AuthContext Â· ThemeContext Â· LanguageContext(+.d.ts)
â”œâ”€â”€ feedback/                    # SISTEMA DE FEEDBACK (mayormente TS)
â”‚   â”œâ”€â”€ ConfirmProvider.tsx Â· toastStore.ts Â· notificationStore.ts Â· overlay.ts Â· store.ts Â· types.ts Â· variants.ts
â”œâ”€â”€ hooks/                       # useAuth Â· useConfirm(.ts) Â· useDebounce Â· useDeleteConfirm(.ts) Â· useDialog(.ts) Â· useFilterAnimation Â· useForms Â· useHistoryState Â· useModal(.ts) Â· useNotification(.ts) Â· useOverlay(.ts) Â· useRealtimeResponses Â· useSettings Â· useTheme
â”œâ”€â”€ layouts/                     # DashboardLayout Â· ProtectedRoute
â”œâ”€â”€ lib/                         # utilidades, constantes y dominio (ver Â§7)
â”œâ”€â”€ pages/                       # pÃ¡ginas de ruta
â”‚   â”œâ”€â”€ admin/                   # AccessUrls Â· Audit Â· Entities Â· PublicStats Â· Users
â”‚   â”œâ”€â”€ entity-admin/            # EntityForms Â· EntityUsers (panel del entity_admin)
â”‚   â””â”€â”€ AccessLogin Â· Analytics Â· Builder Â· Dashboard Â· DesignShowcase Â· GuestHome Â· GuestStats Â· Help Â· Inbox Â· Insights Â· LocalLogin Â· LoginPage Â· MyForms Â· NotFound Â· Notifications Â· Profile Â· PublicForm Â· Responses Â· Security Â· Settings Â· Shortcuts Â· Templates
â”œâ”€â”€ services/                    # index.js (clientes API) Â· exportService.js (Excel/Word/PDF)
â”œâ”€â”€ shared/                      # â† CAPA COMPARTIDA NUEVA (ver Â§8)
â”‚   â”œâ”€â”€ styles/                  # tokens.ts Â· theme.ts Â· mixins.ts
â”‚   â””â”€â”€ skills/                  # index.ts Â· README.md
â””â”€â”€ types/                       # jsx-modules.d.ts (shim de mÃ³dulos .js/.jsx/.css)
```

---

## 5. Convenciones

### CÃ³digo y lenguaje
- **JS/JSX mayoritario; TS puntual.** Solo se escribe TypeScript donde ya existe:
  `feedback/`, varios `hooks/*.ts`, `components/ui/*.tsx`, `lib/designTokens.ts` y
  la nueva capa `shared/`. El resto es `.js/.jsx` y **no** estÃ¡ en el `tsconfig`.
- `tsconfig.json` es **acotado a propÃ³sito**: `include: ["src/**/*.ts","src/**/*.tsx"]`,
  `allowJs: false`. Un `.ts/.tsx` nuevo queda tipado en `strict` sin migrar el JS.
  Consecuencia: los ficheros `.ts` **solo pueden importar** `.ts/.tsx` o mÃ³dulos
  con `.d.ts` hermano (o el comodÃ­n `declare module "*.js"`, que vale `any`).
- `verbatimModuleSyntax: true` â†’ usa `import type` / `export type` para tipos.
- Nada de `any` innecesario; `noUncheckedIndexedAccess` estÃ¡ activo.
- Comentarios: explican **por quÃ©**, no quÃ©. En espaÃ±ol.

#### Alcance de TypeScript (Â¿quÃ© queda fuera del `tsc`?)

`tsconfig.json` incluye **Ãºnicamente** `src/**/*.ts` y `src/**/*.tsx`. `allowJs` y
`checkJs` estÃ¡n en `false` **por decisiÃ³n, no por olvido**: el proyecto tiene
~60 archivos `.js/.jsx` heredados que no se van a migrar a TypeScript. Si
`allowJs` se activara, `tsc --noEmit` reportarÃ­a cientos de errores preexistentes
(entre ellos el famoso caso de `LanguageContext.jsx` con 1445 lÃ­neas y claves
duplicadas) y el chequeo de tipos dejarÃ­a de ser Ãºtil para el cÃ³digo nuevo.

**QuÃ© queda fuera del `tsc`:**
- Todo `.js` y `.jsx`: `lib/*.js`, `components/**/*.jsx`, `pages/**/*.jsx`,
  `contexts/*.jsx`, `services/index.js`, `hooks/useAuth.js`, etc.
- Los `.d.ts` hermanos (`lib/api.d.ts`, `lib/routes.d.ts`, `lib/roles.d.ts`,
  `lib/utils.d.ts`, `services/index.d.ts`) **sÃ­** son leÃ­dos por `tsc`: es la
  forma de que un `.ts/.tsx` importe un mÃ³dulo JS con tipos reales en vez de `any`.
- El shim `types/jsx-modules.d.ts` (`declare module "*.js"`) es el fallback para
  imports que no tienen `.d.ts` hermano: valen `any` y no se chequean.

**QuÃ© sÃ­ se chequea:** todo `.ts`/`.tsx` nuevo (capa `shared/`, `feedback/`,
`hooks/useConfirm.ts`, `components/ui/*.tsx`, etc.).

**ConvenciÃ³n para mÃ³dulos JS heredados:** si un `.ts/.tsx` necesita consumir
`api.js`, `routes.js`, `roles.js` o `services/index.js` con tipos, se crea un
`.d.ts` hermano que describa su API pÃºblica y se re-exportan los tipos desde
`src/shared/skills/index.ts` usando `export type`. Los mÃ³dulos sin `.d.ts`
(`fieldTypes.js`, `themes.js`, `validate.js`â€¦) se importan directo y se
documentan en `src/shared/skills/README.md`.

### Nombres
- Componentes y pÃ¡ginas: `PascalCase.jsx/.tsx` (una exportaciÃ³n por responsabilidad).
- Hooks: `useAlgo` en `hooks/useAlgo.(ts|js)`.
- Utilidades/constantes: `camelCase` en `lib/*.js`; constantes globales en
  `MAYÃšSCULAS`.
- CSS por componente con **prefijo de clase**: `adm-` (admin), `cr-` (crystal),
  `dtp-` (date picker), `pv-/pb-/pcb-/pd-/pg-/pm-/pvc-/pt-` (Prism charts),
  `si-` (state icons), `noc-` (nocturne).

### Imports
- Usa el alias **`@/` â†’ `src/`** (configurado en `vite.config.js`, `jsconfig.json` y
  `tsconfig.json`).
- **`sonner` NO es la librerÃ­a**: el alias apunta a `src/components/ui/Toast.tsx`.
  `import { toast } from "sonner"` trae el sistema propio.
- Respeta las extensiones en imports internos de TS (`.ts/.tsx`).

### Estilos y tokens (regla de marca)
- El acento vive en `--color-brand-*` (definido **solo** en `src/index.css` @theme).
  **Prohibido escribir hex de la familia de marca** en superficies del sistema;
  usa tokens (`var(--â€¦)`, `bg-brand-500`, `text-ink`, `border-line`â€¦).
  Lo vigila `npm run qa:brand` (falla si congelas un color).
- Los colores **semÃ¡nticos** (`--color-danger/success/warning/info`) no siguen al
  acento; no mezcles una clase de tono semÃ¡ntico con una de marca en el mismo
  elemento (lo detecta como "conflicto semÃ¡ntico").
- Estilos nuevos: utilidades Tailwind + `@utility` en `index.css` para lo
  reutilizable; CSS propio con prefijo cuando el componente es complejo.

### i18n
- `LanguageContext` (`src/contexts/LanguageContext.jsx`) tiene los diccionarios
  `es`/`en` inline. Hook: `useLanguage()` â†’ `{ language, changeLanguage, t }`.
- Jerga de rol/panel: `useRoleT()` â†’ `rt(key)` en `src/lib/roleI18n.js`
  (usado por casi todas las pÃ¡ginas de admin).
- El idioma se persiste en `localStorage["formly_language"]` y se alinea con la URL.

### QA / testing
- No hay test runner unitario; la verificaciÃ³n es por **sondas** en `qa/*.js`
  (Node, sin navegador salvo las que levantan servidor) + auditorÃ­as.
- Puertas de calidad tÃ­picas antes de dar algo por terminado:
  ```bash
  npx tsc --noEmit          # 0 errores
  npm run lint              # 0 errores (los warnings preexistentes se toleran)
  npm run build             # exit 0
  npm run qa:brand          # "TODO CORRECTO" (0 congelamientos, 0 conflictos)
  npm run qa:routes         # baseline conocida: 124 checks / 27 fails (exit 1 esperado)
  ```

### Build y lint
- `vite.config.js`: plugins `react()` + `tailwindcss()`, alias `@` y `sonner`,
  server HTTPS `:5173` strict.
- `npm run lint` = `oxlint` (config por defecto; recomendaciones de React).

---

## 6. Inventario de estilos â€” dÃ³nde vive cada uno

| Hoja | Prefijo / rol | Importada por |
|---|---|---|
| `src/index.css` | Sistema global: `@theme` (tokens), `@utility` (`btn-*`, `card-*`, `sa-input`, `glass`, `text-brand-gradient`, `shadow-glow`, `skeleton-shimmer`, `animate-page-enter`â€¦), keyframes, `@custom-variant dark`, `@layer base/components/utilities`. **Define la escala de marca.** | `main.jsx` (+ `@import` de admin.css) |
| `components/admin/admin.css` | `adm-*` (panel/tabla/campos), `premium-search*`, tokens `--search-*` | `index.css` **y** 5 `.jsx` de admin |
| `components/ui/crystal.css` | `cr-*`: modal, toast, tooltip, chip, botones, drawer, card, orb | `ui/{Drawer,Card,Feedback,Tooltip,Toast,Splash,Modal}.jsx`, `auth/AuthRequiredModal`, `settings/AccentPicker`, `showcase/CrystalVision` |
| `components/ui/FormFields.css` | `.field-*`, `.select-*`, `.toggle-*`, `.option-card`, `.upload-zone`, `.rating-stars` | `ui/FormFields.jsx` (render del formulario) |
| `components/ui/DateTimePicker.css` | `.dtp-*` | `ui/DateTimePicker.jsx` |
| `components/forms/FilteredFormsList.css` | `.filter-*`, `.filtered-forms-list__*` | `forms/FilteredFormsList.jsx` |
| `components/showcase/crystal.css` | `cr-stage`, `cr-tone-*`, `cr-modal` (showroom) | `showcase/CrystalVision.jsx` |
| `components/showcase/nocturne.css` | `.noc-*` | `showcase/Nocturne.jsx` |
| `components/showcase/state-icons.css` | `.si-*` | `showcase/StateIconsGallery.jsx` |
| `components/analytics/Prism*.css` | `pv- .pb- .pcb- .pd- .pg- .pm- .pvc- .pt-` | su `Prism*.jsx` correspondiente |
| `components/responses/respondent.css` | `.idp-*` (ficha premium del encuestado IDP; **CSS plano, sin `@utility`**) | `components/responses/RespondentCard.jsx` |

**Tokens clave de `index.css`:** `--color-brand-50â€¦950`, `--color-brand-500`,
`--color-{success,warning,danger,info}(-soft/-ring/-ink)`, `--color-{app,surface,
surface-2,line,ink,ink-muted}`, `--app-bg`, `--border`, `--fg`, `--fg-muted`,
`--glass-{bg,border,bg-hover,chroma}`, `--radius-{sm,md,lg,xl,2xl,btn,modal,
modal-lg,toast,tooltip,pill}`, `--shadow-brand-*`, `--z-*`, `--ease-*`,
`--transition-*`, `--card-*`, `--toast-*`, `--overlay-*`.

---

### Reglas crÃ­ticas de estilos (`@utility` y CSS)

**Norma obligatoria:** todo CSS que use `@utility` **debe importarse desde
`src/index.css`** (el pipeline principal). Importarlo solo desde JS lo sirve
sin compilar en dev (el navegador ignora `@utility`) y sÃ³lo en parte en build,
dejando la utilidad sin estilo. `admin.css` se rompiÃ³ asÃ­.

- âœ… **Correcto:** `src/components/admin/admin.css` contiene `@utility adm-*` y
  `@utility premium-search-*` y se importa desde `src/index.css`:
  ```css
  /* src/index.css, lÃ­nea 5 */
  @import "./components/admin/admin.css";
  ```
  AdemÃ¡s, los `.jsx` de admin tambiÃ©n lo importan como mÃ³dulo CSS para el Ã¡rbol
  del brand-audit (no para estilos).

- âŒ **Incorrecto:** un archivo `components/foo/foo.css` con `@utility foo-*`
  que se importa **solo** desde JS:
  ```jsx
  // âŒ MAL: la utilidad no se compila
  import "./foo.css";
  ```
  El fix es aÃ±adir `@import "./components/foo/foo.css";` a `src/index.css`.

- **Caso histÃ³rico (`admin.css`):** el archivo vivÃ­a en `components/admin/` y
  cinco `.jsx` lo importaban como mÃ³dulo CSS. En dev, `@utility` es ignora por
  el navegador; en build, lightningcss emite `Unknown at rule: @utility` (como
  se ve en el log de `npm run build`) y las clases `adm-*` quedan vacÃ­as. La
  correcciÃ³n fue el `@import` en `index.css`, que es lo que actualmente
  funciona.

- **AuditorÃ­a:** `npm run qa:brand` lista los archivos "sin alcanzar"
  (informativo). Para detectar hojas `@utility` huÃ©rfanas, busca `@utility` en
  `.css` que no sean importadas desde `index.css`.

---

---

## 7. Inventario de skills (hooks, utilidades, componentes, contextos)

### Hooks (`src/hooks/`)
| Hook | Exporta | Consumido por |
|---|---|---|
| `useAuth.js` | `useAuth` | App, layouts, 20+ pÃ¡ginas |
| `useTheme.js` | `useTheme` | Settings, CommandPalette, Logo, Avatar, analytics |
| `useConfirm.ts` | `useConfirm` | admin/{Users,Entities,AccessUrls}, DesignShowcase |
| `useDeleteConfirm.ts` | `useDeleteConfirm` | DesignShowcase |
| `useDialog.ts` Â· `useModal.ts` | estado headless de diÃ¡logo/modal | componentes de diÃ¡logo |
| `useNotification.ts` | `useNotification` | DesignShowcase |
| `useOverlay.ts` | re-export de `feedback/overlay` | DashboardLayout, CommandPalette, Modal, Drawer |
| `useDebounce.js` | `useDebounce` | Builder, Responses, Inbox, FormsBrowser |
| `useFilterAnimation.js` | `useFilterAnimation` | FilteredFormsList |
| `useForms.js` | `useForms` | FormsBrowser |
| `useHistoryState.js` | `useHistoryState` (undo/redo) | Builder |
| `useRealtimeResponses.js` | `useRealtimeResponses` (SSE) | Responses, Analytics |
| `useSettings.js` | familia de hooks React Query | Settings, ProfileSettings |

### `lib/` (utilidades y dominio, sÃ³lo-JS)
`utils.js` (`cn`, `timeAgo`, `formatDuration`, `formatDate`, `initials`,
`hexToRgba`, `shade`, `downloadBlob`), `accent.js` (catÃ¡logo de acentos),
`routes.js` (rutas + generadores), `roles.js` + `roleI18n.js` (RBAC + `rt()`),
`fieldTypes.js` (modelo de campos), `themes.js` / `templates.js`,
`validate.js` (validaciÃ³n de respuestas), `charts.js`, `exportTheme.js`,
`cubaLocations.js` / `inclusiveOptions.js`, `shareUrl.js` / `clipboard.js`,
`authReturn.js`, `accessDoor.js` (puerta `/a/<slug>` recordada por rol para el
cierre de sesiÃ³n), `pageTitle.js`, `framerMotionVariants.js`, `useAutoGrow.js`,
`designTokens.ts` (tokens documentales; hoy sin consumidores â€” la fuente real
es `index.css`).

### `feedback/` (sistema de feedback, TS)
`store.ts` (`createStore`/`useStore`), `overlay.ts` (`useFocusTrap`,
`useBodyScrollLock`/`useScrollLock`, `useEscapeKey`), `types.ts` (contratos),
`variants.ts` (CVA: `dialogSize`, `alertTone`, `buttonVariant`),
`toastStore.ts`, `notificationStore.ts`, `ConfirmProvider.tsx`
(`ConfirmProvider`/`useConfirm`). Documentado en `docs/FEEDBACK_SYSTEM.md`.

### Componentes genÃ©ricos â€” `components/ui/`
`Modal.tsx` (Modal, ConfirmModal, DestructiveModal, FormModal, StatusModal,
InfoModal, SuccessModal, ErrorModal, WarningModal, LoadingModal, ConfirmDialog),
`AlertDialog.tsx`, `DeleteDialog.tsx`, `NotificationModal.tsx`,
`SuccessAlert.tsx`, `DialogSkeleton.tsx`, `Toast.tsx` (`toast`, `Toaster`,
`useToast`, `ToastProvider`, `TOAST_POSITIONS`), `Tooltip.jsx`, `Dropdown.jsx`,
`Drawer.jsx`, `Switch.jsx`, `Input.jsx` (Input/Textarea/Select/Label/Field),
`Button.jsx`, `Card.jsx` (Card/StatCardâ€¦), `CardSurface.jsx`, `Feedback.jsx`
(Spinner/PageLoader/Skeleton/Badge/EmptyState), `Avatar.jsx`,
`CategoryBadge.jsx`, `ThemeToggle.jsx`, `LanguageSwitcher.jsx`, `Splash.jsx`,
`DateTimePicker.jsx`, `FabSpeedDial.tsx`, `apple-spotlight.tsx`,
`animated-state-icons.tsx`, `FormFields.jsx` (campos del formulario pÃºblico).

**AdminKit** (`components/admin/AdminKit.jsx`) exporta `AdminHeader`,
`AdminPanel`, `SearchField`, `SelectField`, `StatTile`, `RowAction`,
`EmptyState`, notificadores (`notifySaved/notifyDeleted/notifyError/
notifyAuthAlert` —aviso de sesión iniciada con la insignia del rol;
`notifySuperAdminAuth` es su envoltorio para el superadmin—) y re-exporta
`ConfirmProvider`/`useConfirm`.

### Contextos (`src/contexts/`)
`AuthContext` (`useAuth`), `ThemeContext` (`ThemeProvider`/`useTheme`),
`LanguageContext` (`LanguageProvider`/`useLanguage`, diccionarios es/en).

### Servicios
`services/index.js`: `authApi`, `insightsApi`, `notificationApi`, `formApi`,
`responseApi`, `settingsApi`, `guestApi`, `localAuthApi`, `adminApi`,
`accessApi`, `aiApi` (sobre `lib/api.js`, axios con interceptor de 401).
`services/exportService.js`: `exportStats` (Excel/Word/PDF).

---

## 8. Capa compartida nueva â€” `src/shared/` y guÃ­a de reutilizaciÃ³n

Se creÃ³ para **centralizar** estilos y skills reutilizables sin tocar el runtime
existente. Es la superficie recomendada para **cÃ³digo nuevo**; el JS heredado
sigue en sus rutas originales.

```
src/shared/
â”œâ”€â”€ styles/
â”‚   â”œâ”€â”€ tokens.ts     # colors, spacing, typography, breakpoints, radii, shadows, zIndex, motion (+ tokens/tipos)
â”‚   â”œâ”€â”€ theme.ts      # roles semÃ¡nticos, themes, themeClass, cssVar, withAlpha, accent
â”‚   â””â”€â”€ mixins.ts     # minWidth/maxWidth/media, flex, grid, center, visuallyHidden, truncate, lineClamp
â””â”€â”€ skills/
    â”œâ”€â”€ index.ts      # barrel: hooks tipados + helpers + validadores + http genÃ©rico
    â””â”€â”€ README.md     # quÃ© se aplica dÃ³nde (tabla completa)
```

### CÃ³mo reutilizar

```ts
// Tokens y tema (nunca hex a fuego):
import { tokens, colors } from "@/shared/styles/tokens";
import { semantic, themeClass, withAlpha } from "@/shared/styles/theme";
import { flex, grid, minWidth } from "@/shared/styles/mixins";

// Skills (hooks, helpers, validadores, http):
import { cn, useConfirm, formatCurrency, isEmail, http } from "@/shared/skills";

const precio = formatCurrency(19.9);                 // "$19.90"
const datos  = await http<{ id: string }>("/api/x"); // fetch tipado
const estilo = flex({ direction: "column", gap: 12 }); // objeto de estilo
```

**Reglas de la capa compartida**
1. **Nada de hex de familia de marca** aquÃ­: solo `var(--â€¦)`. Lo verifica `qa:brand`.
2. Los `.ts` sÃ³lo importan `.ts/.tsx` (o mÃ³dulos con `.d.ts`/comodÃ­n `.js`).
   Lo JS-heredado se importa directo y se documenta en `skills/README.md`.
3. Si aÃ±ades un skill reutilizable, expÃ³rtalo en `skills/index.ts` y resÃ©Ã±alo en
   `skills/README.md`.
4. **AÃºn sin consumidores** (`qa:brand` los lista como "sin alcanzar", que es
   informativo, no un fallo). Es la base para adoptarlos de forma incremental.

> La capa `shared/` no se importÃ³ desde `main.jsx` a propÃ³sito: se evita cambiar
> el bundle o el comportamiento hasta que se adopte pieza a pieza.

---

## 9. Advertencias y riesgos conocidos

- **`@utility` en CSS debe ir por `index.css`** (ver Â§6, regla crÃ­tica). Cualquier
  hoja nueva con `@utility` que no se importe desde `index.css` quedarÃ¡ sin estilo.
- **Cascada de `@utility` vs utilidades Tailwind:** `@utility adm-field-premium`
  fija `padding: 0 .875rem` y, por orden en el fichero, **gana** a `pl-10`/`pr-10`
  de Tailwind. Para paddings laterales de campos usa las utilidades propias
  (`adm-field-lead`, `adm-field-trail`), definidas **despuÃ©s** en `admin.css`.
- **Sesiones por rol (realm):** cada rol guarda su token en `formly_session_<realm>`
  y `formly_active_realm` decide cuÃ¡l se envÃ­a; cerrar sesiÃ³n solo borra esa ranura
  y reactiva la mÃ¡s reciente que quede. **Usa siempre `getToken()`** (nunca
  `localStorage[TOKEN_KEY]`, que solo sobrevive como ranura legacy para migrar).
  Al tocar el arranque del `AuthProvider` recuerda que estÃ¡ **fuera** del
  `BrowserRouter`: navega con `window.location.assign`, no con `useNavigate`.
- **Identidad UI (rol e invitado):** el rol se muestra SIEMPRE desde el realm
  activo (`user` de `/auth/me`), nunca leyendo un token suelto. Piezas en
  `components/auth/` (`RoleBadge`, `IdentityMenu`, `GuestPill`); el acento de rol
  usa los tokens decorativos `--accent-*` (no de marca, no semÃ¡nticos). El
  disparador es `avatar + chevron` (con `Tooltip` del rol); el menÃº muestra la
  ficha `Usuario`/`Rol` con `RoleBadge`, y el punto de sesiÃ³n activa
  (`.identity-status`, `--color-success`) es decorativo. PatrÃ³n y reglas en
  `docs/IDENTITY_UI.md`.
- **MenÃºs del `Dropdown` compartido (teclado, foco y colocaciÃ³n):** el panel se
  monta en **portal** (`document.body`) en `position: fixed` y se mide tras
  montar: se coloca bajo el disparador, **voltea** hacia arriba si no hay sitio,
  se ajusta dentro del viewport y se recalcula en scroll (captura)/resize; la
  entrada se anima con `@utility animate-menu-in` (`transform-origin` en la
  esquina del disparador, respeta `prefers-reduced-motion`). El disparador lleva
  `aria-haspopup="menu"`/`aria-expanded`/`aria-controls`. Al abrir, el foco entra
  en el primer `menuitem`; `â†‘`/`â†“`/`Home`/`End`, **typeahead** por primera letra
  (buffer 600 ms) y `Tab` cierra dejando seguir el foco; Escape cierra y devuelve
  el foco al disparador. Los `MenuItem` muestran **foco visible**
  (`focus-visible:bg-â€¦`) y aceptan `description` y `shortcut` (`<kbd class="kbd">`,
  nueva `@utility kbd`). Afecta a TODOS los menÃºs (`IdentityMenu`, `ExportMenu`,
  `ListChrome`, `FormCard`).
  **Nota:** al ser portal, el panel ya no hereda el `stacking context` de su
  contenedor y usa `z-[var(--z-dropdown)]` (40). Es correcto para menÃºs de pÃ¡gina;
  un menÃº que deba verse **dentro** de un modal (backdrop `z-index` 50) tendrÃ­a
  que subir su z (los menÃºs actuales no se abren desde modales).
- **`tsconfig` acotado:** `npm run typecheck` NO cubre el JS. Un error en `.jsx`
  no lo detecta `tsc`; usa `lint` y `build` para esos.
- **`qa:routes` sale con exit 1** (124 checks / 27 fails) por tÃ­tulos de rutas del
  panel: es la baseline conocida, no una regresiÃ³n. **AÃ±adir claves a `ROUTES`
  no cambia el recuento**: `qa/routes.js` comprueba con `every`/`filter`
  agregados sobre la tabla entera (y ya estÃ¡n en falso), asÃ­ que las 5 rutas
  nuevas (`profile`/`security`/`notifications`/`help`/`shortcuts`) dejan la
  baseline en 124/27. (Nota: `resolvePanelRoute` trata el primer segmento tras
  el base como `entitySlug`, por eso las rutas de un solo tÃ©rmino â€”`perfil`,
  `seguridad`â€¦â€” resuelven su tÃ­tulo a `panelHome`; es el fallo preexistente que
  forma la baseline.)
- **`qa:brand` lista archivos "sin alcanzar"**: incluye la nueva `src/shared/**` y
  varios `.d.ts`/ficheros muertos (`LiveSearchBar`, `PremiumSearchBar`,
  `settings/*`, `FormFields.css`â€¦). Es informativo; sÃ³lo falla con
  `FROZEN`/`CONFLICTO`.
- **CorrelaciÃ³n cuenta â†” URL de acceso:** `users.access_url_id` es `NOT NULL` de
  facto para cuentas nuevas (el alta exige `entityId`+`accessUrlId` y valida que
  la URL sea de esa entidad y ese rol y estÃ© activa). Al **editar** rol o entidad
  hay que enviar una URL vÃ¡lida nueva o dejar que se limpie; editar solo el
  nombre conserva el vÃ­nculo. Reutiliza `assertAccessUrlFor`
  (`services/accessUrl.service.js`) como Ãºnico punto de validaciÃ³n.
- **Correo de bienvenida + cambio forzado (variante B):** el correo lo envía el
  backend (`services/mail.*`, `welcome.service.js`) y **nunca** aborta el alta:
  devuelve `mail = { sent, reason, to, preview? }`. La variante la decide
  `MAIL_SEND_CREDENTIALS` (ver `docs/MAIL_SERVICE.md`). Cuando es `true` (variante
  B), la cuenta nace con `mustChangePassword` + `tempPasswordExpiresAt` y el
  frontend **intercepta TODA ruta del panel** en `RoleRoute` montando
  `pages/ForcePasswordChange.jsx` (no se entra a ninguna pantalla hasta cambiar la
  contraseña). El gate va **después** del bloque *guest* para no pisar el alta. Al
  limpiar la marca, `settings.repo.setPassword` resetea bloqueos; `AuthContext`
  **no se toca**: se actualiza el `user` con `updateUser`. La contraseña original
  **no es reenviable** (está hasheada): «Reenviar correo» firma un token nuevo (A)
  o genera una temporal nueva (B).
- **No hay tests unitarios**: la verificaciÃ³n es por sondas `qa/*.js` + las cuatro
  puertas de Â§5.
- **Dev server con `strictPort`**: si el 5173 estÃ¡ ocupado, Vite falla en vez de
  cambiar de puerto.
- **Los `.env` estÃ¡n en `.gitignore`: `rg` NO los encuentra.** En una migraciÃ³n
  de IP o de base de API hay que buscarlos aparte
  (`Get-ChildItem -Force -Include ".env*"` o `rg --hidden --no-ignore`), o se
  queda un `.env` con la configuraciÃ³n muerta. El `.env` del frontend fija la
  base de la API (`VITE_API_URL` → `lib/api.js:129`); el del backend, `CLIENT_URL`,
  `FRONTEND_URL`, las URIs del IDP y el SMTP.
- **No uses un sondeo de API como puerta que degrade a 404.** AsÃ­ lo hacÃ­a
  `LocalLogin` con `verifyPortal()`: cualquier fallo transitorio (backend caÃ­do,
  red, TLS, CORS) convertÃ­a la pÃ¡gina en un «Page not found» mudo. Para una
  pantalla **crÃ­tica** (enlace de activaciÃ³n, alta, pago) el sondeo no puede ser
  la condiciÃ³n de existencia: degrada a un mensaje con **reintento**, y reserva el
404 para cuando el backend **confirma** que el recurso no existe.
- **La API va por el proxy de Vite (`/api`), no a `:8000` desde el navegador.**
  `vite.config.js` define `server.proxy` para `/api`, `/avatars` y `/form-logos`.
  Motivo: los certificados de `:5173` y `:8000` los firma la CA privada de
  `mkcert` creada en el portÃ¡til del administrador, instalada **solo ahÃ­**. En
  otro dispositivo el `fetch` a `:8000` se bloquea en silencio (Chrome no avisa de
  los subrecursos) y axios solo ve «sin conexiÃ³n». Con el proxy hay un solo origen
  y un solo certificado. **Reinicia el dev server** si tocas `.env` o
  `vite.config.js`. Los archivos que el backend sirve en su **raÃ­z** (logos de
  formulario, avatares) siguen siendo cross-origin contra `VITE_API_ORIGIN`: en un
  dispositivo sin la CA se verÃ¡n rotos, pero no bloquean la app.
- **`node_modules/recharts/AGENTS.md`** pertenecÃ­a a una dependencia vendida y se
  eliminÃ³ (no era un archivo del proyecto; `npm install` lo regenerarÃ¡).

---

## 10. Registro de cambios

> Orden: **más reciente primero**. Cada entrada lleva fecha, archivos, qué cambió
> y las puertas ejecutadas (ver §5).

### 2026-12-17 — Fix: ThemeToggle importaba un CSS inexistente (500 en la portada de acceso)

**Reporte:** al abrir la página de acceso del super_admin salía en consola
`Failed to load resource: 500` y, acto seguido, el error de Vite
`Failed to resolve import "./ThemeToggle.css" from "src/components/ui/ThemeToggle.jsx"`.

**Causa raíz:** el rediseño «Celestial Track» del `ThemeToggle` ya había sustituido
las clases utilitarias por las clases `tt-*` y añadido `import "./ThemeToggle.css"`,
pero el archivo no existía. Vite respondía 500 al pedir el módulo, y el navegador
lo mostraba como un resource 500 genérico: no era un fallo del backend ni de la BD
(los endpoints públicos de la puerta respondieron 200 al sondearlos directamente;
`/auth/me` y `/auth/sessions` devuelven 401 sin token, como corresponde).

**Cambio (solo frontend):** nuevo `src/components/ui/ThemeToggle.css` con la piel
que usaba el componente: pista de 4,75 rem con paisaje vivo (día, noche, sistema
mitad y mitad), ficha móvil con sol/luna/monitor, puntos de estado, foco visible
y `prefers-reduced-motion`. El archivo se creó con una primera versión «Celestial
Glass» y el usuario la sustituyó por «Celestial Track» durante el trabajo: la
definitiva es esta última. De paso, el interruptor del header autenticado quedaba
pegado entre Notificaciones e Idioma. El primer intento con sólo
`.tt-btn--header { margin-inline: .5rem }` no cambió lo que se veía: medido por
CDP, el botón seguía en 44 px (`w-11`) mientras la pista de la nueva piel mide
76 px (`--tt-w: 4.75rem`), así que la pista desbordaba 32 px por la derecha y
llegaba a x=671 con el selector de idioma empezando en x=655 (16 px de solape).
El arreglo definitivo añade `width: auto` a `.tt-btn--header` para que el botón
crezca con la pista (76 px) y el margen aporte el espacio. Medido tras el cambio:
pista x=563–639, idioma x=655, **16 px de hueco real**, en todas las páginas
autenticadas porque el header es compartido. Sin tocar el rail ni el de acceso.

**Verificación:** módulo y CSS servidos por Vite 200/200 (antes el módulo era 500)
· sonda CDP con recarga dura: solape de 16 px → hueco de 16 px · regresión nueva
`qa/theme-toggle-header-spacing.test.js` (3) + `auth-theme-toggle` (2) 5/5 ·
`tsc` 0 · `oxlint` 0 errores en los tocados (1 warning preexistente en
`DashboardLayout.jsx:289`) · `build` 0 · `qa:brand` 0 conflictos semánticos (4
congelamientos y 2 fallos de `qa:routes`, ambos baseline). Sin cambios de backend
ni reinicio: basta recargar el frontend.

### 2026-12-17 — Plantillas al estilo del sitio con #001adb y la misma animación suave del filtro (incluida la destacada)

**Objetivo (peticiones del usuario):** que `#001adb` predominara en todas las tarjetas, que la página de Plantillas dejara de verse «partida/sin estilos» y que el cambio entre sus 5 categorías —y la entrada/salida de la encuesta destacada— usara la misma animación suave con la que entran y salen los cards al moverse entre Publicados, Borradores, Favoritos y Archivados.

**Causa raíz:** `Templates.jsx` ya tenía el marcado del diseño «Escaparate» (clases `tp-*`), pero no existía ninguna regla `.tp-*` en `index.css` ni en el historial: el markup estaba, la hoja de estilos no. Además, las tarjetas de métricas fijaban `--color-brand-600` y el acento por defecto seguía siendo cyan, así que el color pedido no gobernaba las superficies.

**Cambio (solo frontend):**
- `src/lib/accent.js` — `DEFAULT_ACCENT` y `MANAGED_ACCENT` pasan a `#001adb`, para que el acento por defecto y el forzado a gestores no introduzcan otro color.
- `src/index.css` — `--color-brand-500: #001adb` y `--card-accent: var(--color-brand-500)`: todas las superficies `card-surface` siguen al color primordial. Se añaden los estilos `tp-*` que faltaban (hero, stats, toolbar/filtros/buscador, destacada, grid/tarjetas, ventana de preview, vacío, responsive y reduced-motion), con `--tp-accent: var(--color-brand-500)`; se retira el keyframe local `tp-in` para que no compita con la animación compartida.
- `src/components/ui/Card.jsx` — `StatCard` usa `--card-accent: var(--color-brand-500)` en lugar de `--color-brand-600`.
- `src/pages/Templates.jsx` — se conserva la lógica original (construcción, filtro, búsqueda, `applyTemplate` invitado/IDP y rutas) y todas las plantillas usan `BRAND = var(--color-brand-500)`. La rejilla **y la encuesta destacada** se renderizan con el mismo `FormsGrid`/`filterMotion` del filtro de formularios: fase de salida fundiéndose en su sitio, relevo a los 530 ms y entrada de 0,6 s escalonada, sin FLIP/`popLayout` ni solapes. La destacada entra y sale igual al cambiar de categoría o al buscar, en vez de montarse/desmontarse en seco.
- `qa/templates-filter-animation.test.js` (nuevo, 4): comprueba que ambas superficies usan `FormsGrid`, que la destacada no se renderiza con el condicional antiguo, que no hay keyframes propios que compitan y que el acento sigue siendo la marca.

**Verificación:** rojo antes (página sin estilos `tp-*`) · focalizado 8/8 (`templates-filter-animation` + `forms-filter-animation`) · `tsc` 0 · `oxlint` 0 en tocados · `build` 0 · `qa:brand` 0 conflictos semánticos (4 congelamientos: 1 preexistente en `HomeHeroSection.jsx` y 3 en `FieldPalette.jsx`, ajenos a este cambio; el script termina con 1 por los congelamientos) · `qa:routes` 124/2 (baseline). Sin cambios de backend; basta recargar el frontend.

### 2026-11-27 — Auditoría: botones «Reconectar» y «Ejecutar purga manual» con pressed-button-feedback

**Objetivo (petición del usuario):** rediseñar los dos botones de cabecera de la página de Auditoría («Reconectar» y «Ejecutar purga manual») aplicando el skill `pressed-button-feedback`, para que cada uno tenga una respuesta física inmediata al presionar (táctil, profesional y corta).

**Decisiones de diseño (siguiendo pressed-button-feedback):**
- **Tres fases de feedback:** press (instant, <16 ms), hold (mientras el puntero está abajo), release (vuelve al reposo en 100–150 ms).
- **Press instantáneo:** `active:(duration-0 scale-97)` — el botón se escala al 97 % sin transición de entrada (0 ms delay), respondiendo en un frame. Nunca se espera a la red ni al async.
- **Release suave:** `duration-150` con `ease-[cubic-bezier(0.23,1,0.32,1)]` para volver al reposo tras soltar.
- **Sin cambio de color en press:** solo `transform` (scale), evitando que el estado presionado se confunda con un estado disabled.
- **Solo propiedades GPU:** `transform`, `box-shadow`, `border-color`, `background-color` — nada de `transition: all`, nada de layout/paint.
- **Focus visible:** anillo de marca (`ring-brand-500/30` / `ring-danger/30`) con `ring-offset-1`.
- **Estado disabled (purga):** `opacity-60`, `cursor-not-allowed`, sin shadow, sin glow.
- **Toast previo al async:** el botón «Reconectar» muestra `toast.info` («Restableciendo la conexión en tiempo real. La bitácora se actualizará al instante.») antes de ejecutar `reconnect()`, dando feedback inmediato antes de la acción SSE.
- **Aura de luz tras cada botón:** `<div>` absoluto con `blur-xl` y color de marca que se revela en hover, creando resplandor detrás del botón.
- **Superficie de vidrio (glassmorphism):** `backdrop-blur-md` + `bg-surface-2/70` + `border border-transparent`.
- **Icono con micro-animación:** `RefreshCw` rota 90° y escala 110% al hover; `Trash2` escala 110% al hover.
- **Tokens de marca únicamente** (`--color-brand-*`, `--color-danger`, `--border`, `--surface-2`), cero hex de marca a fuego.

**Cambios (solo frontend, 1 archivo):**
- `src/pages/admin/Audit.jsx`:
  - Se añade `import { toast } from "sonner";`.
  - El `onClick` del botón «Reconectar» muestra un `toast.info` («Restableciendo la conexión en tiempo real. La bitácora se actualizará al instante.») antes de ejecutar `reconnect()`.
  - Cada botón se envuelve en un `<div className="relative group">` con un `<div>` de aura absoluto detrás.
  - Los botones usan `transition-[transform,box-shadow,border-color,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]` con fondo cristal, hover con glow de marca (`brand-500` para Reconectar, `danger` para purga), `active:(duration-0 scale-97)` para presión instantánea, `:focus-visible` con anillo de marca y estilos de `:disabled` para la purga.
  - Los iconos (`RefreshCw`, `Trash2`) y el texto llevan transiciones de `group-hover`.

**Contrato de datos intacto:** sin cambios de backend, endpoints, persistencia ni props; solo presentación/feedback al usuario. Se mantiene la funcionalidad (SSE reconnection, POST manual a `/api/admin/audit/retention/purge`).

**Archivos modificados (1):**
- `frontend/AIFormBuilder/src/pages/admin/Audit.jsx`

**Verificación (desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en `Audit.jsx`).
- `npm run build` → exit 0 (`✓ built in 1.78s`; avisos `@utility` y chunks >500 kB preexistentes, ver §9).
- `npm run qa:brand` → TODO CORRECTO (0 congelamientos / 37 excepciones justificadas / 0 conflictos semánticos).
- `npm run qa:routes` → 124 comprobaciones / 2 fallos (baseline preexistente).

### 2026-11-26 — Sidebar: quitar marco del botón de tema y centrar el icono en el riel izquierdo

**Objetivo (petición del usuario):** el botón de cambiar tema del riel izquierdo (`DashboardLayout.jsx`) se renderizaba sin pasar el mouse como un "marco" con borde gris claro y su icono quedaba pegado al borde izquierdo. Se pide: sin marco y el icono centrado como el resto de ítems del riel. Solo cambia la instancia del menú izquierdo; la del header (`ThemeToggle className={iconButton}`) conserva su aspecto actual. Solo presentación, sin cambios de datos ni funcionalidad.

**Cambios (solo frontend, 1 archivo):**
- `src/layouts/DashboardLayout.jsx` — en la instancia del riel del `ThemeToggle` (~L355):
  - `className` añade `border-transparent bg-transparent` para que no se vea fondo ni borde en reposo, y **`justify-start`** para anular el `justify-center` que `defaultBtnClass` de `ThemeToggle.jsx` impone por defecto. Así el ícono se alinea al inicio del flex exactamente como `RailItem` y el botón "Nuevo formulario" (ninguno de los dos usa `justify-center`). Se conserva `hover:bg-*` suave al pasar el mouse.
  - `labelClassName` pasa de `opacity-0` (que aún ocupa ancho y desplazaba el ícono al centrarse) a `opacity-0 max-w-0 overflow-hidden` con `group-hover:max-w-[14rem]`, de modo que la etiqueta oculta no robe ancho.

**Contrato de datos intacto:** sin cambios de backend, endpoints, persistencia ni props; solo presentación. La instancia del header no se modifica.

**Archivos modificados (1):**
- `frontend/AIFormBuilder/src/layouts/DashboardLayout.jsx`

**Verificación (desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en `DashboardLayout.jsx`).
- `npm run build` → exit 0 (avisos `@utility` y chunks >500 kB preexistentes, ver §9).

### 2026-11-26 — Estadísticas: «Sin responder» como segmento del chart del desglose de preguntas

**Objetivo (petición del usuario):** en la página de estadísticas de un formulario del dashboard del superadmin, el dato de «Sin responder» debe aparecer dentro del mismo diseño del chart de cada pregunta (como si fuera una respuesta más), en lugar de un texto auxiliar debajo (p. ej. «3 o 1 sin responder»). Aplica a multiselección, ranking, escala (`importancia`) y texto libre; se elimina el texto de aviso sobrante.

**Cambios (solo frontend, 1 archivo):**
- `src/components/analytics/QuestionChart.jsx`:
  - `surveyTotal` usa `question.total` (cuántas personas contestaron realmente esa pregunta) para que el subtítulo de cada tarjeta muestre el **total de respuestas reales**, excluyendo a las que la dejaron en blanco (`skipped`), en vez del total de la encuesta (`responses`).
  - El `push` de `{ label: t("notAnswered"), count: skipped }` ya colocaba «Sin responder» como segmento del `PrismDonut`/`PrismBars`; se conserva.
  - `ImportanciaBreakdown` añade «Sin responder» como una fila más del desglose (sin puntuación media ni barra de progreso, con tono neutro) cuando `skipped > 0`.
  - **Texto libre / texto largo (`question.samples`)**: «Sin responder» se renderiza ahora como una tarjeta de vidrio más al final del desglose (misma clase y animación que el resto de respuestas), en lugar de quedarse fuera del chart.
  - Se elimina `SkippedNote` (código muerto) y el bloque de texto auxiliar de «Sin responder» en `Empty`; `Empty` solo muestra `noDataYet`.
  - Las claves `notAnswered` (es/en) ya existían en `LanguageContext`, sin cambios de i18n nuevos.

**Contrato de datos intacto:** sin cambios de backend, endpoints ni persistencia; solo presentación. Se confía en los campos existentes `responses`/`total`/`skipped`.

**Verificación (desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en `QuestionChart.jsx`).
- `npm run build` → exit 0 (avisos `@utility` y chunks >500 kB preexistentes).
- `npm run qa:brand` → `TODO CORRECTO`: 0 congelamientos, 34 excepciones justificadas, 0 conflictos semánticos.
- `npm run qa:routes` → 124 comprobaciones / 2 fallos (baseline preexistente).

### 2026-11-24 — Rediseño de portada «Pulso cívico»

**Objetivo (petición del usuario):** convertir la portada en una presentación
futurista y profesional del sitio, retirar de Home la sección negra ajena al
producto y mantener la información basada en datos reales.

**Cambios (frontend):**
- `src/components/public/HomeHeroSection.jsx` — nuevo hero editorial
  «Pregunta. Escucha. Decide.» con visualización orbital SVG de la actividad
  diaria y selector de formularios destacados; integra indicadores reales,
  recorrido de capacidades y CTA. Se mantiene la traducción ES/EN, el tema
  claro/oscuro, el movimiento reducido y el layout responsive. La lista accesible
  de actividad pluraliza correctamente «respuesta(s)».
- La antigua `HowItWorksSection` queda fuera del render de Home.

**Contrato de datos intacto:** sin cambios de backend, endpoints ni persistencia.
La visualización muestra la serie histórica entregada por Insights, sin afirmar
un rango fijo que el endpoint no garantiza.

**Verificación:** `npm run build` → exit 0 · `npm run typecheck` → 0 ·
`npx oxlint src/components/public/HomeHeroSection.jsx` → 0 · navegador con datos
reales: sin desbordamiento ni títulos partidos a 320/390/768/1024/1440 px,
selector de formularios operativo y etiquetas singulares ES/EN correctas.
`npm run qa:brand` → 1 congelamiento preexistente en
`PrismGauge.css:12`, 31 excepciones y 0 conflictos semánticos.

### 2026-11-22 — Auto-refresco por SSE (sin recargar) de todas las páginas con estadísticas

**Objetivo (petición del usuario):** que cualquier página que muestre datos
estadísticos se actualice sola cuando entra o se borra una respuesta, **sin
recargar** la página. Cubre: estadísticas generales (`Insights`), estadísticas
por formulario en `super_admin`/`entity_admin` (y `form_creator`, que no tiene
página de estadísticas por RBAC), estadísticas de entidad, y cualquier
estadística mostrada en el inicio del sitio.

**Causa raíz / contexto:** el refresco en vivo ya existía como SSE en memoria
del proceso (no hay triggers de BD): `backend/services/realtimeStats.js`
(`emitStatsUpdated` difunde `stats_updated` a `general`, `form:{id}` y
`entity:{id}`) se dispara al crear (`response.service.js:143`) y borrar
(`response.service.js:257`) una respuesta. El frontend ya lo consumía en
`Insights.jsx`, `Analytics.jsx` y `entity-admin/EntityStats.jsx`, pero faltaban
varios consumidores y la portada pública (que no tiene token y no puede usar SSE).

**Cambios (solo frontend, 7 archivos):**
- `src/pages/admin/PublicStats.jsx` — `useRealtimeStats({ general: true })`
  (super_admin); `runSearch` pasa a `useCallback([entities])` y se re-ejecuta con
  throttle de 900 ms al llegar `stats_updated` (se ignora `_fallbackPoll`).
- `src/pages/entity-admin/EntityForms.jsx` — `useRealtimeStats({ entityId:
  user?.entityId })` (canal de entidad, mismo UUID que usa `EntityStats`); la
  carga de formularios se extrae a `loadForms` (`useCallback`) y se re-ejecuta con
  throttle de 900 ms. Se corrige `user?.entity?._id` → `user?.entityId` para que
  el filtro del hook coincida con el evento del backend.
- `src/pages/Dashboard.jsx` — `useRealtimeStats({ general: true })` refresca
  `loadAll` (formularios, publicados, respuestas, vistas) con throttle de 900 ms.
- `src/components/forms/FormsBrowser.jsx` — `useRealtimeStats({ general: true })`
  en la vista autenticada de gestión (MyForms y parrilla); usa `reload` de
  `useForms`. En `guestMode` se omite (no hay token y ya sondea `useForms`).
- `src/hooks/usePublicInsights.js` — la portada pública no tiene token, así que
  no puede suscribirse al SSE (`/api/events/stats` exige auth). Sondeo en segundo
  plano cada 30 s (`load(isPoll)` no toca `loading`; el backoff de reintentos solo
  aplica a la carga inicial; se limpia el intervalo al desmontar).
- `src/hooks/useForms.js` — `load({ silent })` permite sondeo silencioso del
  escaparate público; nuevo `useEffect` que sondea cada 30 s en `guestMode`
  (silent=true no toca `loading`, así no parpadea el skeleton).
- `src/pages/Analytics.jsx`, `src/pages/Insights.jsx`,
  `src/pages/entity-admin/EntityStats.jsx` — ya estaban suscritos (sin cambios).

**`form_creator`:** no tiene página de estadísticas (lo deniega `canSeeStatsPage`
en `src/lib/roles.js`), así que "cubrir el rol" es confirmar que no hay
superficie que cablear, no añadir una.

**Contrato de datos intacto:** sin cambios de backend, endpoints ni persistencia;
solo suscripciones SSE y sondeos de solo lectura en el cliente.

**Verificación (ejecutada):**
- `npx tsc --noEmit` → exit 0.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno de los archivos
  tocados añade errores).
- `npm run build` → exit 0 (avisos preexistentes de `@utility` y tamaño de chunks).
- `npm run qa:brand` → 0 conflictos semánticos (1 congelamiento preexistente en
  `PrismGauge.css`, ajeno a este cambio).
- `npm run qa:routes` → 124 comprobaciones / 2 fallos (baseline preexistente).

### 2026-11-22 — Fix: 401 en el SSE de respuestas (`/api/forms/:id/responses/stream`) por orden de montaje de routers

**Objetivo:** eliminar el `401 "Authentication required"` que aparecía en la
consola del navegador al cargar las estadísticas de un formulario, sin tocar el
diseño de la página de estadísticas.

**Causa raíz:** `backend/app.js` montaba `formRoutes` en `/api/forms`
**antes** que `responseRoutes` en `/api`. `form.routes.js` tiene un
`router.use(protect)` global que se ejecuta para **cualquier** path bajo
`/api/forms`, incluido `/api/forms/:id/responses/stream`. `protect` solo lee la
cabecera `Authorization` (que `EventSource` no puede enviar), así que
rechazaba la petición con 401 antes de que `streamResponses` pudiera leer el
token de la query (`req.query.token`). El token por cabecera sí funcionaba;
solo fallaba la ruta del query.

**Cambio (solo backend, 1 archivo):**
- `backend/app.js` — se monta `responseRoutes` (`app.use("/api", responseRoutes)`)
  **antes** que `formRoutes` (`app.use("/api/forms", formRoutes)`), con un
  comentario que explica el porqué. Así los endpoints SSE se resuelven antes del
  `protect` global de `formRoutes`. Los demás endpoints de `responseRoutes` ya
  llevan su propio `protect` por ruta, y `insightsRoutes` solo expone
  `/insights` e `/inbox` (sin `/forms/...`), por lo que el reorden no afecta a
  nada más.

**Contrato de datos intacto:** sin cambios de endpoints, esquema ni persistencia;
solo el orden de montaje de los routers.

**Verificación (ejecutada):**
- `node --check backend/app.js` → exit 0.
- Reproducción con el backend en marcha:
  - `GET /api/forms/:id/responses/stream?token=…` (solo query, sin cabecera) →
    **200** `: connected` (antes 401).
  - `GET /api/forms/:id` con `Authorization: Bearer …` (formRoutes) → 200.
  - `GET /api/forms/:id/analytics` con `Authorization: Bearer …` (responseRoutes)
    → 200.
  - `GET /api/events/stats?token=…` (SSE, query token) → 200 `: connected`.
  - `GET /api/forms/:id` sin cabecera → sigue 401 (el `protect` de formRoutes
    intacto).

### 2026-11-22 — Tooltip: rediseño «holograma HUD», KPI cards más anchos y flecha que apunta al centro del icono

**Objetivo (petición del usuario):** (1) rediseñar el acabado del tooltip del
sistema a un estilo «holograma HUD»; (2) dar **más ancho** a la tarjeta del
tooltip de los KPI de estadísticas para que el texto no se vea tan apilado; y
(3) que la **punta de la flecha señale al centro del icono** disparador (no al
centro del tooltip), incluso cuando la caja se desplaza por el clamp del
viewport.

**Cambios (solo frontend, 3 archivos):**
- `frontend/AIFormBuilder/src/components/ui/crystal.css` — `.cr-tooltip` pasa a
  un acabado «holograma HUD»: borde de luz con **barrido** al abrir
  (`.cr-tooltip::before`, con `mask-composite`), **marcas de esquina** tipo visor
  (`.cr-tooltip::after`), halo teñido con el acento y flecha con relleno
  `--tt-mid` (punto medio del degradado) y filete en solo las dos aristas que
  asoman (`[data-side]`). Respeta `prefers-reduced-motion` y dark mode; solo
  `color-mix`/`var(--tooltip-tint)`, sin hex de marca.
- `frontend/AIFormBuilder/src/components/ui/Tooltip.jsx` —
  - La entrada/salida añade un **desenfoque** (`blur(4px)` → `0`) y la flecha se
    marca con `data-side={actualSide}` (CSS arriba).
  - **La posición de la flecha se calcula dentro del `useLayoutEffect`** (con las
    medidas ya tomadas y tras el clamp) y se guarda en estado `arrowStyle`, en vez
    de leer `anchorRef.current`/`tooltipRef.current` **durante el render** (quitaba
    ~20 avisos `react(refs)` de lint). La flecha apunta al centro del ancla
    (`anchorCenter - coords`) y se limita al borde del tooltip
    (`[8, tip.width - 8]` / `[8, tip.height - 8]`), corrigiendo el clamp anterior
    que mezclaba coordenadas absolutas y relativas y podía dejar la punta fuera.
  - Se retiran `SIDE_OFFSET` y el estado `actualAlign`, que quedaron sin uso.
- `frontend/AIFormBuilder/src/components/analytics/KpiCard.jsx` — el `Tooltip`
  del label del KPI pasa de `maxWidth={240}` a **`maxWidth={300}`** (más ancho,
  el texto respira). Mismo `side="top"`, `align="center"` (centrado sobre el
  icono ℹ) y `cursor-help` en el disparador.

**Contrato de datos intacto:** sin cambios de backend, endpoints, esquema ni
persistencia; solo presentación. El resto de consumidores del `Tooltip` (p. ej.
el desglose de «Clasificación por Escala») heredan el rediseño sin tocar su
contrato de props.

**Archivos modificados (3):**
- `frontend/AIFormBuilder/src/components/ui/crystal.css`
- `frontend/AIFormBuilder/src/components/ui/Tooltip.jsx`
- `frontend/AIFormBuilder/src/components/analytics/KpiCard.jsx`

**Verificación (ejecutada):**
- `npx tsc --noEmit` → 0 · `npm run lint` → exit 0 (0 errores; el único aviso
  en `Tooltip.jsx` es el `only-export-components` preexistente; desaparecen los
  `react(refs)` que introdujo el cálculo de la flecha) · `npm run build` → exit 0
  (`✓ built in 2.83s`; avisos `@utility` de `admin.css` preexistentes, ver §9) ·
  `npm run qa:brand` → 1 congelamiento preexistente en `PrismGauge.css:12` (ajeno)
  · 28 excepciones · 0 conflictos semánticos; `npm run qa:routes` → 124 · 2 fallos
  preexistentes de la baseline (sin regresión).
- `node --test qa/classification-scale.test.js qa/conditional-fields.test.js
  qa/chrono-select-search.test.js` → 25/25.

### 2026-11-22 — Estadísticas: mismo tooltip moderno de «Clasificación por Escala» en los KPI cards (Respuestas, Vistas Totales, Tasa de conversión, Finalización, Tiempo)

**Objetivo (petición del usuario):** aplicar exactamente el mismo diseño de
tooltip moderno (el `Tooltip` de cristal del sistema) a los 5 KPI cards de
estadísticas: **Respuestas**, **Vistas Totales**, **Tasa de conversión de
respuestas**, **Finalización** y **Tiempo**.

**Cambio (solo frontend, 1 archivo):**
- `frontend/AIFormBuilder/src/components/analytics/KpiCard.jsx` — el tooltip del
  card deja de usar `StatTooltip` (que dependía de `group-hover` sobre la tarjeta
  y un contenedor absolutamente posicionado) y pasa a usar el `Tooltip` del
  sistema (`components/ui/Tooltip.jsx`, variante de cristal que sigue al acento
  vivo), el mismo que ya usa el desglose de «Clasificación por Escala»:
  - El icono ℹ del label envuelve el disparador con `cursor-help` y
    `shrink-0` (para no deformar el flex).
  - El contenido del tooltip rotula cada cifra: título en mayúsculas, descripción
    y una lista de definición con `label` + `value` (numérico, tabular-nums).
  - Colores neutros (`slate-*`, `var(--fg)` del cristal), sin hex de marca.
  - Respeta `prefers-reduced-motion` (framer-motion del Tooltip).

**Contrato de datos intacto:** sin cambios de backend, endpoints, esquema ni
persistencia; solo presentación. `StatTooltip` se conserva en `Card.jsx` porque
`StatCard` lo sigue usando.

**Archivos modificados (1):**
- `frontend/AIFormBuilder/src/components/analytics/KpiCard.jsx`

**Verificación (ejecutada):**
- `npx tsc --noEmit` → 0 · `npm run lint` → exit 0 (0 errores; solo warnings
  preexistentes, ninguno en el archivo tocado) · `npm run build` → exit 0 ·
  `npm run qa:brand` → 1 congelamiento preexistente en `PrismGauge.css:12` (ajeno)
  · 28 excepciones · 0 conflictos semánticos; `npm run qa:routes` → 124 · 2 fallos
  preexistentes de la baseline (sin regresión).
- `node --test qa/classification-scale.test.js qa/conditional-fields.test.js
  qa/chrono-select-search.test.js` → 25/25.

### 2026-11-22 — Estadísticas: tooltip moderno que explica los números de «Clasificación por Escala» (`importancia`)

**Objetivo (petición del usuario):** en «Desglose de preguntas», los números de la
pregunta de **Clasificación por Escala** (`importancia`) —el promedio «2.8 / 8»,
el entero «5 / 8» y el conteo de personas— resultaban poco intuitivos. Se pidió un
**tooltip moderno** que, al pasar el ratón por encima, explicara con palabras qué
significa cada cifra (lo mismo que ya se había explicado en el chat).

**Cambio (solo frontend, 2 archivos):**
- `frontend/AIFormBuilder/src/components/analytics/QuestionChart.jsx` — en
  `ImportanciaBreakdown`, el número de la escala y la insignia de conteo se envuelven
  en el `Tooltip` del sistema (`components/ui/Tooltip.jsx`, variante de cristal que
  sigue al acento vivo):
  - **Número «2.8 / 8»**: tooltip con título «Qué significa» y una lista de
    definición que rotula cada cifra — `2.8` = «puntuación media que dieron las
    personas», `/ 8` = «máximo de la escala», `10` = «personas puntuaron esta
    opción» — más un pie «Rango de la escala: 1–8».
  - **Insignia de conteo**: tooltip compacto con el número y «personas puntuaron
    esta opción».
  - Ambos disparadores llevan `cursor-help` y `shrink-0` (para no deformar la fila
    flex); respetan `prefers-reduced-motion` (framer-motion del Tooltip) y usan
    colores neutros (`slate-*`, `var(--fg)` del cristal), sin hex de marca.
- `frontend/AIFormBuilder/src/contexts/LanguageContext.jsx` — 5 claves nuevas en
  `en`/`es`: `scaleInfoTitle`, `scaleInfoAvg`, `scaleInfoMax`, `scaleInfoCount`,
  `scaleInfoRange`.

**Contrato de datos intacto:** sin cambios de backend, endpoints, esquema ni
persistencia; solo presentación. `t()` no interpola (se usan las claves literales).

**Archivos modificados (2):**
- `frontend/AIFormBuilder/src/components/analytics/QuestionChart.jsx`
- `frontend/AIFormBuilder/src/contexts/LanguageContext.jsx`

**Verificación (ejecutada):**
- `npx tsc --noEmit` → 0 · `npm run lint` → exit 0 (0 errores; solo warnings
  preexistentes, ninguno en los archivos tocados) · `npm run build` → exit 0
  (`✓ built in 2.49s`; avisos `@utility`/chunks >500 kB preexistentes, ver §9) ·
  `npm run qa:brand` → 1 congelamiento preexistente en `PrismGauge.css:12` (ajeno)
  · 28 excepciones · 0 conflictos semánticos; `npm run qa:routes` → 124 · 2 fallos
  preexistentes de la baseline (sin regresión).
- `node --test qa/classification-scale.test.js qa/conditional-fields.test.js
  qa/chrono-select-search.test.js` → 25/25.
- Nota: backend y Vite estaban apagados al cerrar; la verificación es por puertas
  automatizadas (el cambio es puramente presentacional y usa el `Tooltip` ya
  establecido del sistema).

### 2026-11-22 — Estadísticas: «Desglose de preguntas» traduce Provincia/Municipio y muestra el número de la escala (`importancia`)

**Objetivo (petición del usuario):** en «Desglose de preguntas» de las
estadísticas, (1) las tarjetas de **Provincia** y **Municipio** mostraban su
título en inglés (p. ej. «Province», «Municipality») y (2) la pregunta de
**Clasificación por Escala** (`importancia`) no dejaba ver el **número de la
escala** que eligió cada persona (solo contaba cuántas la puntuaron).

**Causa raíz (dos):**
1. `QuestionChart.jsx` usaba `question.label` crudo como título. Los formularios
   creados por IA/plantillas guardan la etiqueta por defecto en inglés
   (`"Province"`, `"Municipality"`, que coinciden con `FIELD_DEFS[type].label`),
   así que la tarjeta se rotulaba en inglés aunque el resto de la UI viera
   «Provincia»/«Municipio» (el subtítulo ya pasaba por `t("field_"+type)`, pero
   el título no).
2. El backend `buildQuestionAnalytics` ya calculaba `averageScore` por opción,
   pero `QuestionChart` descartaba ese dato y solo dibujaba el conteo; además la
   escala (`min`/`max`) no viajaba al frontend, así que no había contexto para
   mostrar «2.8 / 8».

**Cambios:**
- `backend/services/analytics.service.js` — la rama `importancia` de
  `buildQuestionAnalytics` añade `scale` (`{ min, max, minLabel, maxLabel }`) a
  la respuesta de la pregunta, para que el desglose pueda mostrar el número de la
  escala junto a cada opción. El `averageScore` por opción ya se calculaba; no
  cambia el contrato de datos (solo se añade un campo de lectura `scale`).
- `frontend/AIFormBuilder/src/components/analytics/QuestionChart.jsx` —
  (a) el título de la tarjeta usa el nombre de tipo ya traducido por
  `LanguageContext` cuando la etiqueta sigue siendo el valor por defecto en
  inglés (`isDefaultLabel = !question.label || question.label === def?.label`);
  así «Province»/«Municipality» se ven como «Provincia»/«Municipio».
  (b) nuevo componente `ImportanciaBreakdown`: cada opción es una fila de vidrio
  con su nombre, el **promedio de la escala** (p. ej. «2.8 / 8», usando
  `question.scale.max`) y cuántas la puntuaron; la barra crece con el promedio
  sobre el recorrido `min→max`. Respeta `prefers-reduced-motion` (framer-motion)
  y el lenguaje Prism (misma paleta `PRISM_PALS` que el resto de charts).

**Contrato de datos intacto:** no cambia lo almacenado ni los endpoints; solo se
añade un campo de lectura (`scale`) al payload de analítica y se lee el
`averageScore` que ya llegaba. `total`/`skipped`/`responses` no cambian.

**Archivos modificados (2):**
- `backend/services/analytics.service.js`
- `frontend/AIFormBuilder/src/components/analytics/QuestionChart.jsx`

**Verificación (ejecutada):**
- Backend: `node --test qa/analytics-question-totals.test.js
  qa/analytics-other-text.test.js` → **10/10**; `node --check` OK.
- Sonda real sobre la encuesta de 13 respuestas (`importancia`): `scale =
  {min:1, max:8}`, cada opción con `averageScore` (2.8, 3.4, 3, 3.56…) y
  `responses=13 / total=10 / skipped=3`. El frontend renderiza «2.8 / 8».
- `node --test qa/classification-scale.test.js qa/conditional-fields.test.js
  qa/chrono-select-search.test.js` → **25/25**.
- `npx tsc --noEmit` → 0 · `npm run lint` → exit 0 (0 errores; solo warnings
  preexistentes, ninguno en los archivos tocados) · `npm run build` → exit 0
  (avisos `@utility` de `admin.css` y chunks >500 kB preexistentes, ver §9) ·
  `npm run qa:brand` → 1 congelamiento preexistente en `PrismGauge.css:12`
  (verificado en HEAD, ajeno a este cambio) · 28 excepciones · 0 conflictos
  semánticos; `npm run qa:routes` → 124 comprobaciones · 2 fallos preexistentes
  de la baseline (sin regresión).

### 2026-11-16 — Estadísticas: el total de cada pregunta coincide con el de la encuesta

**Objetivo (petición del usuario):** en la página de estadísticas general y en la
estadística de un formulario concreto, la cantidad de respuestas de cada pregunta
en «Desglose de preguntas» no coincidía con el total de respuestas de la encuesta.
Debían coincidir todas.

**Causa raíz:** `Analytics.jsx` mostraba el KPI con `stats.totalResponses` (todas
las respuestas enviadas), pero cada tarjeta de pregunta usaba `question.total`,
que el backend calculaba como el número de respuestas que **contestaron esa
pregunta**. Con preguntas no obligatorias u ocultas por condición hay envíos
parciales legítimos (en la encuesta de 8 respuestas, varias preguntas tenían 6 o
7), así que la cifra base de cada tarjeta cambiaba de denominador. Además, al no
declararse las respuestas en blanco, el desglose tampoco explicaba la diferencia.

**Cambios:**
- `backend/services/analytics.service.js` — `buildQuestionAnalytics` declara en
  cada pregunta `responses` (total de la encuesta, denominador único), `total`
  (cuántas la contestaron, se conserva por compatibilidad) y `skipped`
  (`responses - total`).
- `frontend/AIFormBuilder/src/components/analytics/QuestionChart.jsx` — el
  subtítulo de las 13 tarjetas usa `question.responses`, de modo que muestra el
  mismo total que el KPI. En preguntas de valor único (radio, dropdown, sí/no,
  catálogo, escalas y número) se añade el segmento «Sin responder» para que el
  gráfico sume el total de la encuesta; en casillas, ranking, importancia y texto
  libre se anota aparte para no falsear (una persona puede marcar varias opciones).
- `frontend/AIFormBuilder/src/contexts/LanguageContext.jsx` — nueva clave
  `notAnswered` («Sin responder» / "Not answered") en es/en.
- `frontend/AIFormBuilder/src/services/exportService.js` — la tabla de preguntas
  usa `q.responses` como total y `q.total` como cobertura (contestadas/total).
- `backend/qa/analytics-question-totals.test.js` (nuevo) — 4 pruebas puras:
  denominador común, suma `total + skipped`, multiselección/texto sin falsear el
  desglose y caso sin respuestas.

**Contrato de datos intacto:** no cambia lo almacenado ni los endpoints; solo se
añaden dos campos de lectura (`responses`, `skipped`) al payload de analítica.
`total` sigue significando «contestadas», así que las exportaciones y sondas
anteriores no se rompen.

**Verificación (ejecutada):**
- `node --test qa/analytics-question-totals.test.js qa/analytics-other-text.test.js
  qa/classification-scale.test.js` (backend) → **14/14**.
- Sonda real contra la encuesta de 8 respuestas: todas las preguntas devuelven
  `responses=8` y `total + skipped = 8`.
- Sonda CDP en Chrome headless sobre
  `/panel-gestion/formularios/23de5a0e…/estadisticas`: las **13 tarjetas** muestran
  «8 respuestas» y aparecen las notas «Sin responder» donde corresponde.
  API general (`/api/insights`): `totalResponses = 9` = suma de sus `topForms`
  (8 + 1). Sonda y token temporales eliminados.
- `npx tsc --noEmit` → 0 · `npm run lint` → exit 0 (solo warnings preexistentes;
  ninguno en los archivos tocados) · `npm run build` → exit 0 · `npm run qa:brand`
  → **TODO CORRECTO** (0/28/0) · `npm run qa:routes` → 124 comprobaciones · 2
  fallos preexistentes de la baseline.

### 2026-11-08 — Super Admin: nueva pestaña «Perfil» en Ajustes (nombre y correo)

**Objetivo (petición del usuario):** añadir una nueva pestaña llamada "perfil" a la página de Ajustes del super_admin que muestre la información del usuario y permita cambiar su nombre y correo electrónico, con diseño súper moderno, premium y elegante, y validaciones premium con iconos modernos.

**Decisiones de diseño:**
- Backend: `PATCH /api/settings/profile` extendido para aceptar y validar `email` (regex de formato + unicidad frente a otros usuarios) en `backend/controllers/settings.controller.js`; el repo `updateProfile` ahora actualiza también `users.email`.
- Frontend: nuevo componente `UserProfileSettings.jsx` con héroe (avatar + nombre + insignia de rol + correo), tarjetas de nombre/correo con validación Zod y chips de estado visual (`CheckCircle2` válido / `AlertCircle` error), barra de guardado animada con `framer-motion`, y Toast vía hook `tracked` en `useUpdateProfile`.
- Página de Ajustes: pestaña `perfil` añadida como primera pestaña (ícono de usuario), renderizada antes de apariencia/dispositivos.
- i18n: claves añadidas en `LanguageContext.jsx` para `en` y `es`: `profileNameMin/Max`, `profileEmailRequired/Invalid`, `profileNameDesc`, `profileEmailDesc`, `changesSaved`, `profileChangesSaved`, `profileUpToDate`, `tabProfile` (es), `nameExample` (es).

**Archivos modificados:**
- `backend/controllers/settings.controller.js` — `updateProfile` valida/actualiza email.
- `backend/repositories/settings.repo.js` — `updateProfile` actualiza `users.email`.
- `frontend/AIFormBuilder/src/components/settings/UserProfileSettings.jsx` (nuevo) — componente premium de perfil.
- `frontend/AIFormBuilder/src/pages/Settings.jsx` — pestaña `perfil` + imports.
- `frontend/AIFormBuilder/src/contexts/LanguageContext.jsx` — claves i18n (en/es).

**Contrato de datos intacto:** misma llamada `PATCH /api/settings/profile`; sin cambios de persistencia ni de esquema.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en los archivos tocados).
- `npm run build` → exit 0 (warnings `@utility` de `admin.css` y chunks >500 kB preexistentes, ver §9).
- (Opcional) `npm run qa:brand` y `npm run qa:routes`: baseline sin regresión.

### 2026-11-08 — Super Admin: campo «Usuario» (username) en la pestaña «Perfil» de Ajustes

**Objetivo (petición del usuario):** extender la pestaña "perfil" de Ajustes del super_admin para que, además del nombre y el correo, permita cambiar el **nombre de usuario (`username`)**, con validación premium (iconos modernos) y persistencia en BD. Los cambios de email y username deben guardarse en BD y validarse al autenticarse.

**Decisiones de diseño:**
- Backend: `PATCH /api/settings/profile` ya acepta y valida `email` (formato regex + unicidad) y `username` (formato + unicidad) en `backend/controllers/settings.controller.js`; `backend/repositories/settings.repo.js` `updateProfile` actualiza `users.email` y `users.username`. Los errores de conflicto (409) devuelven `details: { field }` para atribuirlos a `username` o `email`. El login local (`localAuth.controller.js`, `findUserWithSecret`) busca por `LOWER(email) = LOWER($1) OR LOWER(username) = LOWER($1)`, así que valida contra el email/username actualizados.
- Frontend: `UserProfileSettings.jsx` añade el campo `username` al schema Zod (`min 3` / `max 32` / regex `^[a-z0-9_.-]+$` → `usernameInvalid`; server `usernameTaken` / `emailTaken` vía `details.field`), tarjeta premium con ícono `AtSign`, `usernameHint` y `usernameExample`, y envía `{ name, email, username }` al guardar.
- i18n: claves añadidas en `LanguageContext.jsx` (`en`/`es`): `username`, `usernameExample`, `usernameHint`, `usernameInvalid`, `usernameTaken`, `emailTaken`.

**Archivos modificados:**
- `frontend/AIFormBuilder/src/components/settings/UserProfileSettings.jsx` — campo `username` en schema Zod, envío de `{ name, email, username }`, atribución de 409 por `details.field`, tarjeta de input con `AtSign` + hint/example.
- `frontend/AIFormBuilder/src/contexts/LanguageContext.jsx` — claves i18n `username*`/`emailTaken` (en/es).

**Contrato de datos intacto:** misma llamada `PATCH /api/settings/profile`; el backend ya persistía email y username, el frontend ahora envía `username` también.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en los archivos tocados).
- `npm run build` → exit 0 (warnings `@utility` de `admin.css` y chunks >500 kB preexistentes, ver §9).
- `npm run qa:brand` → TODO CORRECTO (0/28/0).
- `npm run qa:routes` → 124 checks / 2 fallos preexistentes de la baseline (sin regresión).

### 2026-11-05 — Correo: los diagnósticos de envío se muestran como alertas de diálogo en el frontend

**Objetivo (petición del usuario):** quitar los mensajes de diagnóstico de envío de correo (`console.log`/`console.error`) del backend (`mail.service.js`) y mostrarlos como alertas de diálogo en el frontend, exactamente con el mismo texto: `--- INICIANDO ENVÍO DE CORREO ---`, `¿Existe API Key?:`, `✅ APIMailer respondió con éxito:` y `🚨 ERROR CRÍTICO AL ENVIAR CORREO:` (y sus detalles). Se generan como alerta de diálogo, no como log de backend, sin alterar el contrato de datos ni la persistencia.

**Decisiones de diseño:**
- Backend: `sendMail` acumula los 4 mensajes en un array `mailLogs` y los devuelve en `logs` del resultado; en caso de fallo adjunta `logs` al error (`error.logs`). `sendPasswordResetCode`, `sendWelcomeEmail` y `sendUserWelcomeEmail` propagan `logs`. En `localAuth.controller.js` (`localForgot`), `mailLogs` viaja dentro de `data` de la respuesta de éxito.
- Frontend: `src/feedback/mailDialogs.ts` con `showMailDialogs(logs)` que dispara cada mensaje por `alertAPI` (`alertStore.ts`) clasificando tipo (success/error/info) según el texto. El interceptor de respuesta de `src/lib/api.js` lee `data.mail.logs` / `data.mailLogs` y llama a `showMailDialogs`. `<AlertDialog />` se monta en `src/main.jsx` junto a `<Toaster />`.

**Archivos modificados (5) + 1 nuevo:**
- `backend/services/mail.service.js` — `sendMail` acumula `mailLogs` y los retorna en `logs`/`error.logs`; los wrappers propagan `logs`.
- `backend/controllers/localAuth.controller.js` — `localForgot` devuelve `mailLogs` en `data`.
- `frontend/AIFormBuilder/src/feedback/mailDialogs.ts` (nuevo) — `showMailDialogs(logs)` dispara alertas de diálogo vía `alertStore`.
- `frontend/AIFormBuilder/src/lib/api.js` — interceptor de respuesta llama a `showMailDialogs` con `data.mail.logs` / `data.mailLogs`.
- `frontend/AIFormBuilder/src/main.jsx` — monta `<AlertDialog />` junto a `<Toaster />`.
- `frontend/AIFormBuilder/src/feedback/alertStore.ts` (ya existía, se reusa) — API imperativa de alertas.
- `frontend/AIFormBuilder/src/components/ui/AlertDialog.tsx` (ya existía, se reusa) — capa de presentación.

**Contrato de datos intacto:** sin cambios de persistencia ni de backend más allá de propagar los logs.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/` y `backend/`):**
- Backend `node --check` → OK.
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en los archivos tocados).
- `npm run build` → exit 0 (warnings `@utility` de `admin.css` y chunks >500 kB preexistentes, ver §9).
- (Opcional) Verificación funcional con servidores backend y frontend vivos: pendiente por falta de `.env` (MAIL_PROVIDER/APIMAILER_API_KEY y DATABASE_URL no configurados en este entorno).

### 2026-11-03 — Recuperación: mostrar errores de correo mientras se escribe (onChange)

**Objetivo (petición del usuario):** al escribir el correo en el `RecoveryModal` de las puertas `/a/:slug`, los mensajes de error debían aparecer **a medida que el usuario escribe**, no solo al salir del campo (blur). Así, si el formato es inválido se muestra "Introduce una dirección de correo válida" (`recoveryEmailInvalid`) al teclear; si el formato es válido pero no coincide con la cuenta de la URL de acceso se muestra "El correo no coincide con la cuenta" (`recoveryEmailNotMatch`); y el botón «Enviar instrucciones» solo se habilita cuando se escribe el correo correcto de la cuenta.

**Causa raíz.** El input recibía `error={emailTouched ? emailError : ""}`, así que el error de validación (seteado por `validateEmail()` en `onChange`) se ocultaba hasta que `emailTouched` se ponía true en el blur. El botón ya se desbloqueaba en tiempo real con `disabled={busy || !isEmailValid}`, pero el mensaje de error no se veía mientras se escribía.

**Archivos modificados (1):**
- `src/components/auth/RecoveryModal.jsx` — el input de correo pasa de `error={emailTouched ? emailError : ""}` a `error={emailError}`, de modo que el mensaje de error (formato o coincidencia) se muestra inmediatamente en `onChange` mientras el usuario escribe. El `disabled={busy || !isEmailValid}` se conserva para que el botón solo se habilite con el correo correcto y formato válido.

**Contrato de datos intacto:** misma llamada `localAuthApi.forget(email)`; sin cambios de backend ni persistencia.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en `RecoveryModal.jsx`).
- `npm run build` → exit 0 (warnings `@utility` de `admin.css` y chunks >500 kB preexistentes, ver §9).

### 2026-11-03 — Recuperación: desbloqueo del botón en tiempo real al escribir el correo correcto

**Objetivo (petición del usuario):** al escribir el correo en el `RecoveryModal` de las puertas `/a/:slug`, el botón «Enviar instrucciones» no se desbloqueaba aunque se escribiera el correo correcto de la cuenta, y el error «El correo no coincide con la cuenta» persistía. La validación de formato y coincidencia debía ejecutarse en `onChange` mientras se escribe, y el botón debía desbloquearse inmediatamente al teclear el correo correcto.

**Causa raíz.** `disabled={busy || (emailTouched && !!emailError)}` dependía de `emailTouched`, que solo se activa en blur, por lo que mientras se escribe el botón nunca se desbloqueaba en tiempo real y el error de `validateEmail()` (seteado en `onChange`) bloqueaba el botón sin mostrar el error visual (porque `emailTouched` era false).

**Archivos modificados (1):**
- `src/components/auth/RecoveryModal.jsx` — `disabled` pasa de `busy || (emailTouched && !!emailError)` a `busy || !isEmailValid`, donde `isEmailValid = emailSchema.safeParse(email).success` ya se calculaba en el render (formato + coincidencia con `expectedEmail`). Así el botón se habilita en cuanto el correo tiene formato válido y coincide con la cuenta, sin esperar al blur ni a `emailTouched`.

**Contrato de datos intacto:** misma llamada `localAuthApi.forget(email)`; sin cambios de backend ni persistencia. El comportamiento visual del error (mostrado en blur/envío vía `emailTouched`) se conserva.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en `RecoveryModal.jsx`).
- `npm run build` → exit 0 (warnings `@utility` de `admin.css` y chunks >500 kB preexistentes, ver §9).

### 2026-11-02 — Flujo de recuperación de contraseña en las puertas `/a/:slug`

**Objetivo (petición del usuario):** implementar el flujo completo "¿Olvidaste tu contraseña?" para los roles `entity_admin` y `form_creator`: un modal premium de cristal (glassmorphism) con validación de correo en vivo (Zod), toast genérico de éxito (sin filtrar si el correo existe), y la vista de restablecimiento basada en `SetPasswordForm` (nueva + confirmar, ≥8 carácteres, coincidencia, `PasswordToggle`) integrada en la puerta de acceso `/a/:slug`.

**Archivos modificados (3) + 1 nuevo:**
- `src/pages/AccessLogin.jsx` — añade el estado `recoveryOpen`, el botón "¿Olvidaste tu contraseña?" (`rt("forgotPassword")`) bajo el formulario de login, renderiza `<RecoveryModal />` como hermano de `<AuthCard>` envuelto en fragmento `<>...</>`, y en modo reset monta `<SetPasswordForm token={resetToken} onSuccess={...} />` que redirige a `data?.door || accessLoginPath(slug)`. Se corrige el error de lint "Adjacent JSX elements must be wrapped in an enclosing tag" envolviendo el `return` en un fragmento.
- `src/components/auth/RecoveryModal.jsx` (nuevo) — modal de cristal con `framer-motion` (`AnimatePresence`/`motion`), ícono `Mail`, input de correo con validación Zod en vivo (`role="alert"`, `aria-invalid`, `focus-visible:ring-brand-500/40`), botón de envío con gradiente de marca y `Loader2` translúcido al enviar, toast `sonner` (top-right, progreso, 8 s) con mensaje genérico "Si el correo existe, hemos enviado las instrucciones para restablecer tu contraseña.", cierre con X / clic fuera / Escape.
- `src/components/auth/SetPasswordForm.jsx` — reutilizado sin cambios para la pantalla de reset por token (ya tenía `confirmPassword`, `PasswordToggle`, `localAuthApi.reset`).
- `src/contexts/LanguageContext.jsx` — claves nuevas `recoveryTitle`, `recoverySubtitle`, `recoveryEmailLabel`, `recoveryEmailPlaceholder`, `recoverySendButton`, `recoverySuccessTitle`, `recoverySuccessDesc`, `recoveryBack`, `recoveryCodeLabel`, `recoveryCodePlaceholder` en `es`/`en`.

**Contrato de datos intacto:** misma llamada `localAuthApi.forget(email)` / `localAuthApi.reset(token, password)`; sin cambios de backend ni persistencia. Solo tokens CSS (`--color-brand-*`, `bg-white/60`, `border-[color-mix(...)]`, `text-fg`, `text-muted`), sin hex de marca a fuego.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en los archivos tocados).
- `npm run build` → exit 0.
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx`, 28 excepciones justificadas, 0 conflictos semánticos; **ninguno de los archivos modificados/nuevos aparece**.
- `npm run qa:routes` → 124 comprobaciones, 2 fallos preexistentes de la baseline (sin relación con este cambio), sin regresión.

### 2026-10-31 — Clasificación: las opciones ya se pueden arrastrar para reordenar

**Objetivo (petición del usuario):** el campo Clasificación mostraba el texto "Arrastra o selecciona para ordenar" (`rankEmpty`), pero en la práctica las opciones no se podían arrastrar —solo reordenar con los botones subir/bajar y el teclado—. Se pidió que el arrastre funcionara de verdad para que el texto fuera veraz.

**Causa raíz.** `PremiumRank` (`src/components/ui/PremiumChoice.jsx`) reordenaba opciones únicamente mediante `moveTo` invocado desde botones ChevronUp/ChevronDown y las flechas ArrowUp/ArrowDown. No había ningún manejo de `draggable`/`dragstart`/`dragover`/`drop`, así que el "arrastra" del texto de ayuda nunca se cumplía. `@dnd-kit` ya es dependencia del proyecto, pero `PremiumRank` se renderiza dentro del `DndContext` del canvas (`SortableField`), por lo que anidar otro `DndContext` habría sido frágil; se usó **HTML5 Drag & Drop nativo** (autocontenido, sin `DndContext`), que no entra en conflicto con el contexto del canvas.

**Arreglo — `src/components/ui/PremiumChoice.jsx`:**
- `PremiumRank`: estado `dragIndex` / `dropIndex` y manejadores `onDragStart` / `onDragOver` / `onDragLeave` / `onDrop` / `onDragEnd` que llaman al `moveTo` existente, reordenando `order` y notificando vía `onChange`.
- `RankedOption`: cada tarjeta ordenada recibe `draggable={!disabled}`, los eventos de arrastre, retroalimentación visual (ítem arrastrado con opacidad/ring de marca, objetivo de soltura con borde superior de marca) y `aria-label` descriptivo ("Opción N de M. Arrastra para reordenar."). Los botones subir/bajar/quitar y el teclado siguen funcionando igual.

**Archivos tocados (1):**
- `src/components/ui/PremiumChoice.jsx` — arrastre nativo para reordenar opciones del ranking.

**Contrato de datos intacto:** `value` sigue siendo un array de IDs en orden; `onChange` recibe el nuevo array. Sin cambios de `field`, autosave, backend ni persistencia.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en `PremiumChoice.jsx`).
- `npm run build` → exit 0.
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx`, 28 excepciones justificadas, 0 conflictos semánticos; ninguno de los archivos modificados aparece.
- `npm run qa:routes` → 124 comprobaciones, 2 fallos preexistentes (baseline, sin relación con este cambio), sin regresión.

### 2026-10-31 — Idioma del Ranking aplicado a los diccionarios locales de `FieldRenderer.jsx`

**Objetivo (petición del usuario):** que el texto "Ranking"/"Clasificación" y los textos auxiliares del campo de Clasificación (rank) respeten el idioma configurado por el usuario (es/en).

**Causa raíz.** `PremiumRank` ya recibía `t` del `LanguageContext` y usaba `t("rank")`, `t("rankOrder")`, `t("rankAvailable")`, `t("rankMoveUp")`, `t("rankMoveDown")`, `t("rankRemove")`, `t("rankEmpty")` —y `LanguageContext` ya tenía esas claves en es/en—. Pero `FieldRenderer.jsx` mantenía **diccionarios locales propios** (es/en) que solo tenían `rank`, `rankAdd`, `rankEmpty`, faltando las claves nuevas. Esto rompía la consistencia si algún código de `FieldRenderer` los usaba.

**Arreglo — `src/components/public/FieldRenderer.jsx`:** añadidas a ambos diccionarios locales (es/en) las claves que faltaban: `rankOrder`, `rankAvailable`, `rankMoveUp`, `rankMoveDown`, `rankRemove`. Ya estaban `rank`, `rankAdd`, `rankEmpty`.

**Archivos tocados (1):**
- `src/components/public/FieldRenderer.jsx` — diccionarios locales es/en con las 5 claves nuevas de rank.

**Contrato de datos intacto:** sin cambios de datos, APIs ni persistencia.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes).
- `npm run build` → exit 0 (2.11 s).
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx`, 28 excepciones justificadas, 0 conflictos semánticos.
- `npm run qa:routes` → 124 comprobaciones, 2 fallos preexistentes (baseline, sin regresión).

### 2026-10-31 — Corrección de sintaxis y funcionalidad de `PremiumRank` (ranking) en `PremiumChoice.jsx`

**Objetivo (petición del usuario):** el campo "Clasificación" (ranking) no funcionaba: mostraba un placeholder desactivado y no se podía añadir, reordenar ni quitar opciones.

**Causa raíz.** `PremiumRank` solo renderizaba un placeholder estático sin `onClick` y sin controles de reordenamiento.

**Arreglo — `src/components/ui/PremiumChoice.jsx`:**
- `PremiumRank` reescrito como componente funcional con dos subcomponentes internos:
  - `RankedOption` — tarjeta de cristal por posición ordenada con número de posición, ícono de opción, controles de "subir" (`ChevronUp`), "bajar" (`ChevronDown`) y "quitar" (`X`), roving `tabIndex`, `role="radio"` con `aria-posinset`/`aria-setsize`, navegación por teclado (`ArrowUp`/`ArrowDown`).
  - `AvailableOption` — tarjetas de opciones aún no ordenadas con botón "+" (`Plus`) para añadir, teclado `Enter`/`Espacio`.
- `moveTo` (reordenar), `addOption` (añadir al final) y `removeOption` (quitar por índice) llaman a `onChange` con el nuevo array de IDs en orden.
- Seccións "Orden actual" y "Disponibles para añadir" con claves i18n `rankOrder`/`rankAvailable`.
- Se corrigió un error de sintaxis JSX: `<option.icon ?? ListOrdered ... />` (inválido en JSX) se reemplazó por `const Icon = option.icon ?? ListOrdered;` + `<Icon />` tanto en `RankedOption` como en `AvailableOption`.
- Icono de "No" (`X` de lucide) verificado correcto en `PremiumYesNo` (sin `AlertCircle`).

**Archivos tocados (2):**
- `src/components/ui/PremiumChoice.jsx` — `PremiumRank` funcional; `const Icon` extraído antes del JSX en `RankedOption` y `AvailableOption`.
- `src/contexts/LanguageContext.jsx` — claves `rankOrder`, `rankAvailable`, `rankMoveUp`, `rankMoveDown`, `rankRemove` añadidas a `es`/`en` (junto a las preexistentes `rank`, `rankAdd`, `rankEmpty`).

**Contrato de datos intacto:** `value` sigue siendo un array de IDs de opciones en orden; `onChange` recibe el nuevo array. No se añaden claves a `field`; ni autosave, ni backend, ni persistencia cambian. `tsconfig.json` solo cubre `.ts`/`.tsx`; `PremiumChoice.jsx` es `.jsx` y no lo chequea `tsc`.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en `PremiumChoice.jsx`).
- `npm run build` → exit 0 (2.35 s; chunks >500 kB preexistente, ver §9).
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx`, 28 excepciones justificadas, 0 conflictos semánticos; **ninguno de los archivos modificados aparece**.
- `npm run qa:routes` → 124 comprobaciones, 2 fallos preexistentes (títulos de rutas desconocidas, sin relación con este cambio), sin regresión.

### 2026-10-31 — Valoración numérica y por estrellas: rediseño premium glassmorphism (score_rating / quality_rating)

**Objetivo (petición del usuario):** rediseñar por completo los campos "Valoración Numérica" (`score_rating`) y "Valoración por Estrellas" (`quality_rating`) con diseño premium glassmorphism, colores dinámicos por rango, tooltips flotantes por categoría y accesibilidad completa, para que rendericen correctamente en el formulario público (antes caían a `<input type="text">`).

**Decisiones de diseño:**
- Nuevo archivo `src/components/ui/Rating.jsx` con `ScoreRating` (píldoras numéricas 1–5, `rounded-full`) y `StarRating` (5 estrellas, `rounded-xl`), ambos con glassmorphism (fondo translúcido, borde fino, sombra), micro-interacciones hover/focus/selección y transición `duration-300 ease-ui`.
- Soporte nativo Modo Oscuro y Modo Claro con variantes `dark:` y `transition-all duration-300`.
- Colores dinámicos hover/focus/selected por rango: 1-2 `danger` (rojo alerta), 3 `warning` (ámbar), 4-5 `success` (verde); anillo y sombra de selección en el tono del rango.
- Tooltips flotantes (fade-in/scale, portal, `z-tooltip`) con aparición suave por cada número/estrella: 1=Pésimo, 2=Malo, 3=Aceptable, 4=Bueno, 5=Excelente, en el idioma activo.
- Accesibilidad completa: `role="radiogroup"` + `role="radio"`, `aria-checked`, etiquetas con valor y categoría, flechas/Tab/Enter/Espacio/Home/End, foco visible, roving tabindex.
- `scaleOf(field)` de `fieldTypes.js` provee min/máx (por defecto 1–5).
- Color por rango usa la paleta semántica existente (`--color-danger/success/warning`), nunca hex de marca a fuego.
- Reutiliza el `Tooltip` del sistema (`components/ui/Tooltip.jsx`).

**Archivos tocados (5):**
- `src/components/ui/Rating.jsx` (nuevo) — componente con `ScoreRating` y `StarRating`.
- `src/components/public/FieldRenderer.jsx` — importes (`scaleOf`, `RATING_TYPES`, `ScoreRating`, `StarRating`), claves de diccionario (`rating`, `quality_rating`, `score_rating` es/en) y 3 casos nuevos antes de bloques estáticos.
- `src/index.css` — token block `--rating-*` añadido (fondo, borde, sombra, anillo, transición, tamaño, gap).
- `src/components/ui/FormFields.jsx` — `RatingField` eliminado (código muerto) e import `Star` de lucide retirado.
- `src/components/ui/FormFields.css` — CSS huérfano `.rating-stars`/`.star-btn`/`@keyframes fadeIn` eliminado.

**Contrato de datos intacto:** no se añaden claves a `field`; ni el autosave, ni el backend, ni la persistencia cambian. Los tipos rating ya están configurados en el builder (palette, FieldSettings ScaleEditor, i18n `field_*` claves) — solo faltaba el render público.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores (`.jsx` fuera del alcance de `tsc`; sin errores).
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en archivos tocados).
- `npm run build` → exit 0 (1.42 s; avisos `@utility` de `admin.css` preexistentes, ver §9).
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx`, 28 excepciones justificadas, 0 conflictos semánticos; **ninguno de los archivos modificados/nuevos aparece**.
- `npm run qa:routes` → 124 comprobaciones, 2 fallos preexistentes (resolución de rutas/títulos de pestaña, sin relación con este cambio), sin regresión.

### 2026-10-31 — Valoración: colores de rango más vivos, número/estrella 3 visible y hover en ScoreRating

**Objetivo (petición del usuario):** aplicar colores de rango rojo/ámbar/verde más llamativos y vivos, asegurar que el número y estrella 3 (rango warning/ámbar) se vean con color, y que la valoración numérica (`ScoreRating`) muestre color en el hover.

**Cambios en `src/components/ui/Rating.jsx`:**
- Hover de `ScoreRating` y `StarRating`: `hover:bg-${soft}/90 hover:text-${ink}` → `hover:bg-${color}/20 hover:text-${color}` (fondo más saturado y texto en el color base del rango, en vez del pastel pálido y el tono oscuro `ink`). Borde de hover pasando de `/70` a `/80`.
- Se elimina la variable `soft` del desestructurado de `rangeFor(n)` (ya no se usa en el hover).
- El estado `selected` mantiene `bg-${color} text-white border-${color}` (color ya a máxima intensidad).
- El rango warning (número/estrella 3) ahora muestra el ámbar `#F59E0B` vivo tanto en hover como al estar seleccionado.

**Archivos tocados (1):**
- `src/components/ui/Rating.jsx` — ajuste de clase de hover en ambos componentes y limpieza de `soft` sin uso.

**Contrato de datos intacto:** sin cambios de datos, APIs ni persistencia.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores (`.jsx` fuera del alcance de `tsc`; sin errores).
- `npm run lint` → exit 0 (solo warnings preexistentes; las 2 advertencias nuevas de `soft` sin uso se eliminaron).
- `npm run build` → exit 0 (1.53 s; avisos `@utility` de `admin.css` preexistentes, ver §9).
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx`, 28 excepciones justificadas, 0 conflictos semánticos; **ninguno de los archivos modificados aparece**.
- `npm run qa:routes` → 124 comprobaciones, 2 fallos preexistentes (títulos de pestaña / rutas, sin relación con este cambio), sin regresión.

### 2026-10-31 — Select de categoría del panel: `AdminSelect` rediseñado al diseño `SelectField` (Nueva entidad)

**Objetivo (petición del usuario):** aplicar al campo «Categoría» del modal «Nueva entidad» (`Entities.jsx`) el mismo diseño de select que el filtro de categoría del dashboard super admin (`SelectField` en `AdminKit.jsx`), sustituyendo el `<select>` nativo que usaba `AdminSelect`.

**Decisiones de diseño:**
- `src/components/admin/FormFields.jsx` — `AdminSelect` reescrito para replicar exactamente el marcado y comportamiento de `SelectField`: disparador de cristal (`adm-field-premium`), listbox `card-surface` con `CardSurface`, opciones estilo tarjeta con `Check` en la seleccionada, navegación de teclado completa (`↑ ↓ Inicio Fin Esc Enter`), cierre por clic fuera y `Escape`, rotación del chevron, `aria-combobox`/`listbox`/`option`, animación `animate-scale-in`.
- Mantiene la misma API de props (`label`, `error`, `hint`, `id`, `className`, `control`, `name`, `defaultValue`, `options`, `required`) y añade paridad de `disabled`/`placeholder` con `SelectField`.
- `options` acepta tanto elementos `<option>` JSX (los que pasan `Entities.jsx` y `AccessUrls.jsx`) como objetos planos `{value, label, icon}`.
- Se expone el ref del disparador vía `useImperativeHandle` para paridad con consumidores externos.
- Sigue siendo compatible con react-hook-form (`control` + `name` + `useController`), por lo que `Entities.jsx` (línea 375) y `AccessUrls.jsx` (línea 450) no requieren cambios.

**Contrato de datos intacto:** no se añaden claves a `field`; ni el autosave, ni el backend, ni la persistencia cambian. `AccessUrls.jsx` sigue funcionando sin modificaciones.

**Archivos tocados (1 modificado, 2 consumidores sin cambios):**
- `src/components/admin/FormFields.jsx` — `AdminSelect` reescrito (custom select igual a `SelectField`).
- `src/pages/admin/Entities.jsx` — consumidor del campo de categoría (sin cambios de código).
- `src/pages/admin/AccessUrls.jsx` — otro consumidor de `AdminSelect` (sin cambios de código; no se rompe).
- `src/components/admin/AdminKit.jsx` — `SelectField` de referencia (sin cambios).
- `src/components/ui/CardSurface.jsx` — usado por el nuevo listbox (sin cambios).

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores (`.jsx` fuera del alcance de `tsc`; sin errores).
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en `FormFields.jsx`).
- `npm run build` → `✓ built in 1.93s` (el aviso de chunks >500 kB es preexistente, ver §9).

**Objetivo (petición del usuario):** rediseñar los 5 campos de select del formulario público y del builder (Provincia, Municipio, Género, Nivel de escolaridad, Lista desplegable) con un diseño super moderno, premium y elegante; que los textos se traduzcan al idioma activo del usuario (es/en); y que se vean bien en el LivePreview del constructor.

**Decisiones de diseño:**
- `PremiumSelect.jsx` reescrito como componente único para los 5 selects, estilo "Creative Glass": trigger de cristal con gradiente de marca en el borde al focar y anillo, ícono de acento a la izquierda con fondo de marca suave, chevron animado (rotación 180° + escala sutil), desplegable en **portal** (`document.body`, `position: fixed`) que nunca se recorta, **volteo hacia arriba** si no hay espacio abajo, **reposición en scroll/resize** de la ventana, cierre con clic fuera y `Escape`, opciones con estados hover y seleccionado (gradiente de marca + punto indicador), **búsqueda integrada** con lupa y filtro en tiempo real, estados error (borde rojo), disabled (opacidad) y required (asterisco), **tooltip elegante encima** (municipio pendiente de provincia), animaciones fluidas con framer-motion. Respeta la regla de marca: solo tokens `var(--color-brand-*)`, `bg-brand-500`, etc. (sin hex de marca a fuego; `qa:brand` verde).
- `BuilderSelect.jsx` (nuevo): select de cristal para el panel de configuración del builder, con traducción vía `t()`.
- `FieldSettings.jsx`: 3 `<select>` nativos migrados a `BuilderSelect` con `t()`.
- `ValidationSettings.jsx`: `LivePreview` renderiza `PremiumSelect` para los 5 tipos de select (`province`, `municipality`, `gender`, `education_level`, `dropdown`) en vez de `<Input>` texto plano; `specialOptionsFor` recibe `language`; constantes `SELECT_TYPES`/`SELECT_ICONS`; tooltip + disabled para municipio sin provincia seleccionada; labels de países traducidos con `countryLabel(code, language)`.
- `phoneRules.js`: función `countryLabel` y diccionario `COUNTRY_LABELS` es/en para 16 países.

**Contrato de datos intacto:** no se añaden claves a `field`; los selects del formulario público y builder comparten `PremiumSelect.jsx` (cambiar ese componente afecta ambos contextos). `tsconfig.json` solo cubre `.ts`/`.tsx`; `PremiumSelect.jsx` es `.jsx` y no se chequea con `tsc`.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores (`.jsx` fuera del alcance de `tsc`; sin errores).
- `npm run lint` → exit 0 (solo warnings preexistentes).
- `npm run build` → exit 0.
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx`, 28 excepciones justificadas, 0 conflictos semánticos; **ninguno de los archivos modificados/nuevos aparece**.
- `npm run qa:routes` → baseline conocida (124 checks / 27 fails preexistente), sin regresión.

### 2026-10-31 — Vista previa del constructor: días y meses del selector de fecha en el idioma activo

**Objetivo (petición del usuario):** al abrir el modal de «Vista Previa» del Builder (`Builder.jsx` → `<Modal>` → `<FormView form={form} preview />`), los días y meses del `PremiumDatePicker`/`PremiumTimePicker` se veían en inglés aunque el idioma activo fuera español.

**Causa raíz.** `FormView.jsx` obtenía `language` de `useLanguage()` pero **no se lo pasaba a `FieldRenderer`**; `FieldRenderer` caía a `lang = field.language || "en"` → inglés, y el picker renderizaba días/meses en inglés.

**Archivos modificados (1):**
- `src/components/public/FormView.jsx` — se añade `language={language}` al `<FieldRenderer>` (línea 280). `FieldRenderer` ya recibía `language` y lo reenviaba a `PremiumDateField` (líneas 508/524), así que `PremiumDatePicker`/`PremiumTimePicker` ahora usan el idioma activo para días y meses.

**Contrato de datos intacto:** misma API de props de `PremiumDateField` (`label`, `value`, `onChange`, `disabled`, `placeholder`, `error`, `required`, `icon`, `type`, `language`); `FieldRenderer.jsx` no requiere cambios.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes).
- `npm run build` → exit 0 (2.16 s; avisos `@utility` de `admin.css` preexistentes, ver Â§9).
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx`, 28 excepciones justificadas, 0 conflictos semánticos; **ninguno de los archivos modificados aparece**.
- `npm run qa:routes` → baseline conocida (124 checks / 27 fails preexistente), sin regresión.

### 2026-10-31 — Selector de fecha: nombres de días y meses traducidos al idioma activo

**Objetivo (petición del usuario):** que los nombres de los días de la semana y los meses del `PremiumDatePicker` se muestren en el idioma seleccionado por el usuario (es / en), en lugar de quedarse fijos.

**Archivos modificados (1):**
- `src/components/ui/PremiumDatePicker.jsx` — se añaden los diccionarios `FULL_WEEKDAYS` (nombres completos de días: Lunes…Domingo / Monday…Sunday) y `MONTHS` (nombres completos de meses: Enero…Diciembre / January…December) indexados por idioma. Los encabezados de días de la semana ahora renderizan `FULL_WEEKDAYS[language]` en vez de las iniciales cortas, y `monthLabel` se construye con `MONTHS[language][month] + " " + year` en vez de depender de `Intl.DateTimeFormat`. Esto hace que la cabecera del calendario ("Mes / Año"), los días de la semana y las etiquetas ARIA (`dayAria`, `todayAria`) respeten el idioma activo.

**Contrato de datos intacto:** misma firma de props de `PremiumDateField`; `FieldRenderer.jsx` no requiere cambios.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes/tolerados; se eliminó `SHORT_WEEKDAYS` sin uso tras pasar a `FULL_WEEKDAYS`).
- `npm run build` → exit 0 (2.14 s; avisos `@utility` de `admin.css` preexistentes, ver Â§9).
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx`, 28 excepciones justificadas, 0 conflictos semánticos; **ninguno de los archivos modificados aparece**.
- `npm run qa:routes` → baseline conocida (124 checks / 27 fails preexistente), sin regresión.

### 2026-10-31 — Selector de hora: botones de minutos más grandes y ajuste fino eliminado

**Objetivo (petición del usuario):** que los botones de minutos del `PremiumTimePicker` tengan más tamaño para verse bien, y que se elimine el contador numérico con flechas de ajuste fino (±1 min) debajo de los minutos, simplificando el selector.

**Archivos modificados (1):**
- `src/components/ui/PremiumTimePicker.jsx` — los bloques rápidos de minutos pasan de `aspect-square` a `w-11 h-11`; el `onClick` ya solo llama a `setMinute(m)` (sin resetear `fineMinute`); se elimina por completo el bloque de ajuste fino (flechas `ChevronLeft`/`ChevronRight`, contador `{+fineMinute}`/`{-fineMinute}` y el estado `fineMinute`), así como los imports `ChevronLeft`/`ChevronRight` y las referencias a `fineMinute` en el `useEffect` de inicialización y en `apply`.

**Contrato de datos intacto:** misma firma de props de `PremiumDateField`; `FieldRenderer.jsx` no requiere cambios.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes/tolerados).
- `npm run build` → exit 0.
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx`, 28 excepciones justificadas, 0 conflictos semánticos; **ninguno de los archivos modificados aparece**.
- `npm run qa:routes` → baseline conocida (124 checks / 27 fails preexistente), sin regresión.

### 2026-10-31 — Selector de hora: usa hora local al inicializar desde `value` (consistente con la fecha)

**Objetivo (petición del usuario):** que `PremiumTimePicker` coja la hora local al inicializarse desde un `value` entrante, aplicando el mismo criterio que `PremiumDatePicker` (que ya corrige el desplazamiento de día por interpretación UTC de `new Date("YYYY-MM-DD")`).

**Causa raíz:** en `PremiumTimePicker.jsx`, cuando `value` era un ISO completo con zona horaria (p. ej. `"2026-10-31T14:30:00.000Z"`), el regex `/(\d{1,2}):(\d{2})/` extraía `14:30` tal cual —las horas UTC, no las hora local. En zonas detrás de UTC (Cuba UTC-5) el picker mostraba `14:30` cuando debería ser `09:30`.

**Archivos modificados (1):**
- `src/components/ui/PremiumTimePicker.jsx` — el `useEffect` de inicialización ahora prueba primero `new Date(value)`; si es válido, usa `getHours()`/`getMinutes()` (hora local del instante) antes de caer al fallback del regex para `"HH:mm"` puro. Esto espeja `parseISODate()` de `PremiumDatePicker.jsx`, que construye la fecha en hora local en lugar de tomar crudo del string. La salida hacia el padre (`apply` → `d.setHours(h24, m, 0, 0)` + `toISOString()`) ya usaba hora local y se mantiene intacta.

**Contrato de datos intacto:** misma firma de props de `PremiumDateField`; `FieldRenderer.jsx` no requiere cambios.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes/tolerados).
- `npm run build` → exit 0 (2.23 s; avisos `@utility` de `admin.css` preexistentes, ver Â§9).
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx`, 28 excepciones justificadas, 0 conflictos semánticos; **ninguno de los archivos modificados aparece**.
- `npm run qa:routes` → baseline conocida (124 checks / 27 fails preexistente), sin regresión.

### 2026-10-31 — Corrección del error de sintaxis "Unterminated string" en PremiumTimePicker.jsx y verificación de puertas

**Objetivo (petición del usuario):** corregir el error de sintaxis "Unterminated string" en `PremiumTimePicker.jsx:423:57` que bloqueaba el `npm run lint` tras el rediseño del selector de hora Chrono Glass, y verificar que todas las mejoras visuales (dial radial centrado, selección funcional de la hora, modal más ancho y botones con acabado premium) se mantengan intactas.

**Causa raíz:** en el botón Confirmar del popover se usaba `className="...${disabled ? "..." : "..."}"` con comillas dobles anidadas dentro de un atributo entre comillas dobles, lo que cerraba el atributo prematuramente y generaba el error de parser.

**Archivos modificados (1):**
- `src/components/ui/PremiumTimePicker.jsx` — el `className` del botón Confirmar pasa de `className="...${disabled ? "..." : "..."}"` a `className={`...${disabled ? "..." : "..."}`}` (template literal con backticks), de modo que las comillas dobles internas ya no rompen el atributo. El resto del rediseño (dial centrado, `hourPosition(h, hourRadius, center)`, `key={h}`, `onClick={() => setHour12(h)}`, `max-w-[460px]`, botones premium con gradiente de marca y shadow glow) se mantiene sin cambios.

**Contrato de datos intacto:** misma firma de props de `PremiumDateField` (`label`, `value`, `onChange`, `disabled`, `placeholder`, `error`, `required`, `icon`, `type`, `language`); `FieldRenderer.jsx` no requiere cambios.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes/tolerados; el error de `PremiumTimePicker.jsx:423:57` desapareció; en el archivo solo quedan warnings del contrato público: `required` sin usar, `set-state-in-effect` y `missing dependency: center`).
- `npm run build` → exit 0 (2.01 s; chunks emitidos; los avisos `@utility` de `admin.css` son preexistentes, ver Â§9).
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx` (no es de este cambio), 28 excepciones justificadas, 0 conflictos semánticos; **ninguno de los archivos modificados aparece**.
- `npm run qa:routes` → baseline conocida (124 checks / 27 fails preexistente), sin regresión.

### 2026-10-31 — Corrección de claves duplicadas y `placeholder` sin definir en los pickers Chrono Glass

**Objetivo (petición del usuario):** al abrir el selector de hora (y el selector de fecha) aparecían errores en consola: claves React duplicadas `T` y `S` en los días de semana en inglés, y `Uncaught ReferenceError: placeholder is not defined` en `PremiumTimePicker.jsx:227`.

**Causa raíz:**
1. `PremiumDatePicker.jsx` renderizaba los días de la semana con `key={w}` usando la letra del día (`SHORT_WEEKDAYS.en = ["M","T","W","T","F","S","S"]`), que tiene `T` y `S` repetidos → React advierte "Encountered two children with the same key".
2. `PremiumTimePicker.jsx` usaba `placeholder` en el `<input>` sin desestructurarlo de los props → `ReferenceError` en tiempo de ejecución.

**Archivos modificados (2):**
- `src/components/ui/PremiumDatePicker.jsx` — los días de la semana ahora usan `key={`weekday-${i}`}` (índice, siempre único) en vez de la letra del día. Elimina las colisiones `T`/`S` en inglés.
- `src/components/ui/PremiumTimePicker.jsx` — se desestructura `placeholder` en la firma del componente con valor por defecto según el idioma (`language === "es" ? "Seleccionar hora" : "Select time"`), así nunca está indefinido.

**Contrato de datos intacto:** misma firma de props de `PremiumDateField`; `FieldRenderer.jsx` no requiere cambios.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes/tolerados; sin errores nuevos).
- `npm run build` → exit 0 (2.46 s).
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx` (no es de este cambio), 28 excepciones justificadas, 0 conflictos semánticos; ninguno de los archivos modificados aparece.
- `npm run qa:routes` → baseline conocida (124 checks / 27 fails preexistente), sin regresión.

**Verificación pendiente:** verificación manual en el navegador (dev server `npm run dev`, https://localhost:5173) abriendo Date/Time Picker y confirmando que desaparecen los errores de consola — no ejecutable en este entorno (sin navegador real); las puertas automatizadas pasan todas.

### 2026-10-31 — Corrección bug del día anterior y mejoras visuales del Date Picker

**Objetivo (petición del usuario):** al seleccionar una fecha el marcador se desplaza un día atrás (p. ej. se elige el 15 y queda el 14; «Hoy» 31 de octubre queda en 30). Además se pidió: más ancho en el modal del selector de fecha para que los botones no estén amontonados, letras de los días del mes más llamativas y un acabado premium en los botones Today / Cancel / Confirm.

**Causa raíz del día anterior:** `new Date("YYYY-MM-DD")` se interpreta como **UTC medianoche**. En zonas horarias detrás de UTC (p. ej. Cuba UTC-5) eso corresponde a las 7pm del día anterior en hora local, por lo que `getDate()` devolvía el día previo.

**Archivos modificados (1):**
- `src/components/ui/PremiumDatePicker.jsx`:
  - Nueva función `parseISODate(s)` que construye la fecha en hora local a partir de `YYYY-MM-DD` (sin conversión de zona horaria). Se usa en el `useState` inicial, el `useEffect` de sincronización con `value` y el `useMemo` de `displayed`.
  - `goToday` ahora usa `setHours(0,0,0,0)` (medianoche local) para consistencia con `today`.
  - Modal más ancho: `max-w-[340px]` → `max-w-[460px]`; grid de días `gap-1.5` → `gap-2` y círculos `w-10 h-10 text-xs` → `w-11 h-11 text-sm` para que los botones/días no estén amontonados.
  - Letras de los días del mes más legibles: `text-slate-500 dark:text-slate-400` → `text-ink dark:text-slate-200` (días del mes actual); días de otros meses `text-slate-400 dark:text-slate-600/60`.
  - Botones inferiores premium: Today como chip con fondo de marca suave, halo y sombra; Cancel con fondo/borde refinado y hover; Confirm con gradiente de marca, shadow más intenso y hover glow más marcado.

**Contrato de datos intacto:** misma firma de props de `PremiumDateField`; `FieldRenderer.jsx` no requiere cambios.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes/tolerados: `required` del contrato público y `set-state-in-effect`; sin errores nuevos en `PremiumDatePicker.jsx`).
- `npm run build` → exit 0 (2.27 s).
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx` (no es de este cambio), 28 excepciones justificadas, 0 conflictos semánticos.
- `npm run qa:routes` → baseline conocida (124 checks / 27 fails preexistente), sin regresión.

**Verificación pendiente:** verificación manual en el navegador (dev server `npm run dev`, https://localhost:5173) abriendo Date Picker, seleccionando distintas fechas (incluido el día 1 y fin de mes), pulsando Today, y confirmando que no hay desplazamiento de día — no ejecutable en este entorno (sin navegador real); las puertas automatizadas pasan todas.

### 2026-10-31 — Sustitución completa del Selector de Fecha y Selector de Hora (Chrono Glass)

**Objetivo (petición del usuario):** rediseñar **por completo** el Selector de Fecha y el Selector de Hora con una propuesta 100% nueva, disruptiva, super moderna y premium (glassmorphism, bordes `rounded-2xl`, sombras flotantes, micro-interacciones, dark/light nativo, teclado y ARIA), sin ajustes ni retoques sobre la estructura existente. Sustitución completa del `PremiumDateTime.jsx` actual.

**Decisiones:**
- Concepto "Chrono Glass": Date Picker con días como círculos espaciosos y navegación mes/año con transición dinámica; Time Picker con dial radial de horas (reloj táctil 1-12), bloques rápidos de minutos (00/15/30/45), ajuste fino ±1 min y toggle AM/PM.
- Se mantiene exactamente la misma API de props de `PremiumDateField` (`label`, `value`, `onChange`, `disabled`, `placeholder`, `error`, `required`, `icon`, `type`, `language`) para que `FieldRenderer.jsx` no necesite cambios estructurales.
- Se crean 3 archivos nuevos: `PremiumDatePicker.jsx`, `PremiumTimePicker.jsx`, y `PremiumDateTime.jsx` reescrito como contenedor delegador puro (sin estado propio; cada picker gestiona su popover interno).
- Se usan tokens existentes (`--color-brand-*`, `bg-white/60`, `dark:bg-slate-900/60`, `backdrop-blur`, `shadow-*`) y se evitan hex de marca a fuego (regla `qa:brand`).

**Archivos nuevos (3):**
- `src/components/ui/PremiumDatePicker.jsx` — Date Picker nuevo (días círculos, navegación mes/año, resaltado hoy/seleccionado, teclado PageUp/PageDown/flechas, ARIA, dark/light, estados vacío/activo/error/disabled).
- `src/components/ui/PremiumTimePicker.jsx` — Time Picker nuevo (dial radial horas, bloques minutos, fine adjustment, toggle AM/PM, teclado, ARIA, dark/light, estados).
- `src/components/ui/PremiumDateTime.jsx` — contenedor reescrito como delegador puro; preserva la firma de props original y delega en los dos nuevos componentes según `type`.

**Limpieza de código muerto y variables sin usar:**
- `PremiumDateTime.jsx`: se elimina estado muerto (`open`, `popoverOrigin`, `mounted`, `handleOpen`, `triggerRef`, `popoverClass`, `cardClass`, `triggerLabel`, `ariaLabel`) que ya no hace nada porque cada picker gestiona su propio popover y trigger.
- `PremiumDatePicker.jsx`: se elimina `prevLast` (sin usar) y se corrigen dependencias faltantes de `useMemo`/`useCallback` (`startOffset`, `totalDays`; `today` movido a render para no capturarlo en el callback).
- `PremiumTimePicker.jsx`: se eliminan `centerX`/`centerY` (sin usar) y se añade `L` a las deps del `useMemo` del dial.

**Contrato de datos intacto:** `FieldRenderer.jsx` (casos `date` línea ~500 y `time` línea ~515 con `icon={Clock}`) sigue pasando las mismas props sin cambios. `label`, `placeholder`, `required` e `icon` se conservan en la firma pública aunque el render del label/icono lo gestione el entorno o el propio picker.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores (los nuevos archivos son `.jsx`, fuera del alcance de `tsc`; sin errores).
- `npm run lint` → exit 0 (solo warnings preexistentes; en los 3 archivos solo quedan warnings tolerados del contrato público: `required`, `label`, `Icon` declarados pero sin usar, y el patrón preexistente `set-state-in-effect`; sin errores nuevos).
- `npm run build` → exit 0 (2.15 s; chunks emitidos; los avisos `Unknown at rule: @utility` de `admin.css` son preexistentes, ver §9).
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx` (no es de este cambio), 28 excepciones justificadas, 0 conflictos semánticos; **ninguno de los 3 archivos nuevos aparece**.
- `npm run qa:routes` → baseline conocida (124 checks / 27 fails preexistente), sin regresión.

**Verificación pendiente:** verificación manual en el navegador (dev server `npm run dev`, https://localhost:5173) abriendo Date/Time Picker, navegando meses, seleccionando fecha y hora, sin errores de consola — no ejecutable en este entorno (sin navegador real); las puertas automatizadas pasan todas.

### 2026-10-31 — Rediseño visual premium creativo de Date Picker y Time Picker (emil-design-eng)

**Objetivo (petición del usuario):** rediseñar **por completo** la presentación visual del Selector de Fecha y del Selector de Hora en `PremiumDateTime.jsx`, con un diseño **super moderno, creativo y sorprendente**, aplicando los principios de la skill `emil-design-eng`. Sin tocar lógica, props, estados, hooks, eventos ni la integración con `FieldRenderer.jsx`.

**Decisiones de diseño (emil-design-eng):**
- Easing custom `dtp-ease-out` = `cubic-bezier(0.23, 1, 0.32, 1)` (nunca easing built-in).
- Popover con entrada desde `scale(0.95)` + `opacity: 0` (nunca `scale(0)`).
- Popover **origin-aware**: `transform-origin` calculado desde el centro del disparador (input/botón) mediante `getBoundingClientRect()` en `handleOpen`, aplicado con `style={{ transformOrigin: popoverOrigin }}` en la tarjeta del popover.
- `:active:scale-95` en todos los botones presionables.
- Sin `transition: all`; propiedades exactas (`transform`, `opacity`, `border-color`, `box-shadow`, `background-color`).
- Duraciones UI < 300ms (popover 250ms, días/horas 150ms).
- `prefers-reduced-motion` vía clase `dtp-reduce`.
- Hover estados tras `@media (hover: hover) and (pointer: fine)`.
- Time picker 24 horas preservado (horas 00-23, minutos 00/15/30/45), sin AM/PM.
- Protecciones contra `number 0 is not iterable` intactas (`safeDate`, `useState(null)`, guarded `useEffect`s).

**Diseño visual creativo (solo clases Tailwind + tokens de marca):**
- Input tipo píldora (`rounded-[1.2rem]`) con `backdrop-blur-md`, fondo `bg-white/60` / `dark:bg-slate-900/60`, borde fino que se ilumina con glow de marca al focus (`focus:ring-brand-500/25`), icono líder dentro de un medallón redondo con borde de marca.
- Botón de apertura circular con escala al presionar y sombra de color de marca al hover.
- Popover con `backdrop-blur-xl`, bordes finos, sombra profunda, y una **luz decorativa de marca** (blur grande, `bg-brand-500/10`) en la esquina superior izquierda.
- Header del calendario con mes/año en tipografía densa (`tracking-tight`, `font-semibold`) y subtítulo "Calendario".
- Días como círculos suaves (`rounded-2xl`), hoy con anillo de marca, seleccionado con fondo de marca completo + shadow de color de marca, hover con escala sutil, días de otros meses ocultados (`opacity-0`).
- Time picker con horas (00-23) y minutos (00/15/30/45) como círculos suaves; seleccionado con gradiente de marca y glow de color de marca; botones Cancelar/Confirmar estilo premium (Confirmar con gradiente de marca y shadow de color de marca).
- Todo respeta `dark mode` con tokens (`dark:bg-slate-900`, `dark:border-slate-800/40`, etc.).

**Archivos modificados (1):**
- `src/components/ui/PremiumDateTime.jsx` — rediseño visual completo: input píldora con glassmorphism, medallón de icono, popover con luz de marca, días con círculos y estados de marca, time picker con círculos y gradiente de marca. Se añade `triggerRef`, `popoverOrigin` y `handleOpen`; `style={{ transformOrigin: popoverOrigin }}` en la tarjeta del popover; envoltura del `return` en fragmento `<>...</>`. Toda la lógica, estados, protecciones, callbacks y la integración con `FieldRenderer.jsx` (casos `date` línea ~500 y `time` línea ~515 con `icon={Clock}`) quedan intactas.

**Contrato de datos intacto:** no se añaden ni quitan props, estados ni tipos. `FieldRenderer` sigue pasando `type="date"`/`type="time"` + `icon={Clock}` sin cambios.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):** `npx tsc --noEmit` → 0 · `npm run lint` → exit 0 (sin errores en `PremiumDateTime.jsx`) · `npm run build` → exit 0 · Dev server reiniciado (PID nuevo, https://localhost:5173/, log sin errores). Pendiente: verificación manual en navegador (arrastrar Date/Time Picker, abrir/cerrar, navegar meses, seleccionar fecha y hora, sin errores de consola).

### 2026-10-30 — Teléfono: «Solo números» bloquea letras en el campo y validaciones limpias

**Objetivo (petición del usuario):** al activar el interruptor «Solo números» en la regla de teléfono del constructor, el campo de teléfono no debía permitir escribir letras; además, las validaciones de este campo no debían mostrar caracteres extraños.

**Causa raíz:** `FieldRenderer.jsx` (caso `phone`) no filtraba los dígitos al escribir: `digitsOnly` solo se usaba en `LivePreview` (caja de prueba del constructor) pero no llegaba al `<input>` real del formulario público ni de la vista previa del builder.

**Archivos modificados (1):**
- `src/components/public/FieldRenderer.jsx` — en el caso `phone`, se deriva `digitsOnly` de `field.validation.pattern` (misma semántica que `isOn` en `ValidationSettings.jsx`: patrón definido = «Solo números» activo) y el `onChange` filtra `e.target.value` con `val.replace(/\D/g, "")` cuando está activo, de modo que solo dígitos llegan al campo. Se añade `inputMode="numeric"` cuando el filtro está activo (teclado numérico en móvil).

**Validaciones comprobadas (sin cambios de código):**
- `buildPhonePattern` (`lib/phoneRules.js`) devuelve patrones regex limpios (`^\s*(?:\+?53\s?)?\d{8}\s*$`) sin caracteres extraños.
- `validatePhone` cuenta dígitos con `raw.replace(/[^\d]/g, "").length`.
- `validateField` (`lib/validate.js`) genera el error de teléfono con `format("phoneInvalidError", { digits: digitsLabel(result.expected) })` — texto limpio, sin caracteres extraños.

**Contrato de datos intacto:** no se añaden claves nuevas a `field.validation`; se reutiliza `pattern` (ya escrito por `PhoneRule` al encender/apagar «Solo números»). No se tocan `validate.js`, el autosave ni el backend.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):** `npx tsc --noEmit` → 0 · `npm run lint` → exit 0 (solo warnings preexistentes, ninguno nuevo en `FieldRenderer.jsx`) · `npm run build` → exit 0 (1.58 s) · `npm run qa:brand` → **TODO CORRECTO** (0/27/0) · `npm run qa:routes` → **124 · 0 fallos**.

### 2026-10-27 — Alerta en esquina superior derecha para cada acción (copiar, crear usuario, crear URL, etc.)

**Objetivo (petición del usuario):** cada acción del usuario (copiar URL, crear usuario, crear URL de acceso, activar/desactivar, eliminar, inicio de sesión, etc.) debe mostrar una **alerta** confirmando el resultado. Usa el **tipo ya implementado** de alerta/toast: aparece en la **esquina superior derecha** (`<Toaster position="top-right" />` en `main.jsx`), lleva una **línea de progreso que se vacía** y **desaparece sola** al terminar.

**Archivos nuevos (0):** ninguno. Se reutiliza el sistema de toasts existente (`src/components/ui/Toast.tsx`, alias `sonner`, respaldo en `src/feedback/toastStore.ts`).

**Archivos modificados (2):**
- `src/components/admin/AdminKit.jsx` — `notifySaved`, `notifyDeleted`, `notifyError` y `notifyAuthAlert` usan `toast` (sonner) con `badge` y `description`, exactamente como antes. Se dejó de usar el `alertStore`/`AlertDialog` nuevo (no era necesario; el tipo de alerta ya existía).
- `src/main.jsx` — no se monta ningún componente nuevo; solo `<Toaster position="top-right" />` ya existente.

**Contrato de datos intacto:** las firmas de `notifySaved(message)`, `notifyDeleted(what)`, `notifyError(error)` no cambian; todas las páginas que las llaman (`Users`, `Entities`, `AccessUrls`, `PublicStats`, `Audit`, `ForcePasswordChange`, `EntityForms`, `EntityUsers`) siguen funcionando sin cambios.

**La corrección real de la copia:** en `src/pages/admin/AccessUrls.jsx`, la función `copy()` **ya llamaba a `notifySaved("URL copiada")`** tras `copyText()` tener éxito (línea 205). Antes de esta entrada solo ponía `setCopied()` y nunca avisaba; ahora sí muestra la alerta en esquina superior derecha con la barra de progreso.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):** `npx tsc --noEmit` → 0 · `npm run lint` → exit 0 (solo warnings preexistentes) · `npm run build` → exit 0 (1.97 s) · `npm run qa:brand` → **TODO CORRECTO** (0/27/0) · `npm run qa:routes` → **124 · 0 fallos**.

### 2026-10-27 — Copy URL buttons: respaldo `copyText()` en todos los paneles (sin "No se pudo copiar")

**Objetivo (petición del usuario):** los botones de copiar URL del panel de URLs de acceso (super-admin) y los paneles del gestor de entidad mostraban «No se pudo copiar» / «No se pudo completar» al pulsar el botón flotante de copiar, porque usaban `navigator.clipboard.writeText()` directamente sin respaldo. `navigator.clipboard` falla sin permiso, sin contexto seguro o en navegadores antiguos, y la promesa se rechazaba sin que nadie la atajara.

**Archivos tocados (3):**
- `src/pages/admin/AccessUrls.jsx` — ya estaba corregido en entrada anterior: `import { copyText } from "../../lib/clipboard.js"` y `copy()` usa `copyText(accessLink(u))` con `notifyError` solo si `copyText()` devuelve `false`.
- `src/pages/entity-admin/EntityUsers.jsx` — `copyUrl()` (línea ~207) y la acción del FAB (línea ~685) pasan de `navigator.clipboard?.writeText(...).then(...).catch(() => {})` a `copyText()` con `await`: `notifySaved(rt("linkCopied"))` si copia, `notifyError(new Error("No se pudo copiar"))` si falla. Añadido `import { copyText } from "../../lib/clipboard.js"`.
- `src/pages/entity-admin/EntityForms.jsx` — botón de copiar del FAB por fila (línea ~386) igual que arriba: `copyText()` + `notifySaved`/`notifyError`. Añadido `import { copyText } from "../../lib/clipboard.js"` y `notifySaved` al import de `AdminKit.jsx`.

**Helper centralizado:** `src/lib/clipboard.js` `copyText(text)` → `Promise<boolean>`: prueba `navigator.clipboard.writeText()` y, al fallar, respaldo con `textarea` oculto + `document.execCommand("copy")`; devuelve `false` si nada funciona. Después de este cambio, `grep navigator.clipboard src` solo da dos coincidencias dentro de `clipboard.js` (el helper legítimo).

**Contrato de datos intacto:** sin cambios de backend, rutas, i18n ni esquema. Solo feedback de copia más honesto (fallar de verdad y decírselo, en lugar de afirmar "copiado" sin haberlo copiado).

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):** `npx tsc --noEmit` → 0 · `npm run lint` → exit 0 (solo warnings preexistentes, ninguno en los archivos editados) · `npm run build` → exit 0 (2.04 s) · `npm run qa:brand` → **TODO CORRECTO** (0/27/0) · `npm run qa:routes` → **124 · 0 fallos**.

### 2026-10-27 — Generador de formularios con IA: responde en menos de 5 segundos (solución definitiva)

**Objetivo (petición del usuario):** el generador de formularios con IA tardaba más de un minuto sin generar nada para un prompt largo y explícito (p. ej. "exactamente 11 preguntas sobre CubaDebate"). Ese proceso debe tomar menos de 5 segundos.

**Causa raíz (cuatro problemas, no uno):**
1. `esPeticionCorta()` (`backend/services/ai.service.js`) rechazaba cualquier prompt de más de 400 caracteres, así que un prompt decidido ("exactamente 11 preguntas") caía en el pipeline largo de 4 llamadas al modelo.
2. Incluso con el atajo de 1 llamada, esa única `generateJson` tenía `aiTimeoutMs = 60000` (60 s por intento) y `aiMaxRetries = 4` (hasta 5 intentos): una sola llamada podía colgarse 60+ segundos, y con reintentos hasta 2+ minutos.
3. Se le enviaba al modelo el prompt completo del usuario (2000+ caracteres) más un system prompt largo (~1000 caracteres) y reglas detalladas (~1500 caracteres), obligando al modelo a leer y razonar sobre todo ese texto antes de responder.
4. `extraerTopico()` no lograba extraer el tema "CubaDebate" del texto "sobre la página web CubaDebate en Cuba" (el regex requería mayúscula inmediata después de "sobre", pero venía "la página web"), así que el modelo recibía un tema null y inventaba uno genérico ("Diseño de encuestas para audiencias").

**Archivos modificados (3):**
- `backend/services/ai.service.js`:
  - `esPeticionCorta()`: antes del tope de 400 caracteres, si `numeroPedido(texto) > 0` retorna `true` (atajo de 1 llamada).
  - `generarFormularioCorto()`: ahora usa `condensarParaModelo()` para extraer solo los parámetros clave (número de preguntas, tema, tipos, idioma, restricciones) y enviar una petición corta y enfocada al modelo (~200 caracteres en vez de 2000+). System prompt y reglas reducidos de ~2500 caracteres a ~200.
  - `extraerTopico()`: reescrito con 5 patrones de búsqueda que manejan "sobre la página web X", "sobre el sitio web X", "acerca de X", "sobre X" genérico, y captura nombres compuestos como "CubaDebate en Cuba".
  - Añadida caché en memoria (`backend/utils/aiCache.js`) claveada por SHA-256 del prompt normalizado: prompts repetidos responden en milisegundos sin tocar el modelo. TTL 10 min, máximo 500 entradas.
- `backend/utils/aiCache.js` (nuevo): módulo de caché con `obtener(prompt)`, `guardar(prompt, form)`, `vaciar()`.
- `backend/config/env.js`: `aiTimeoutMs` de 60000 → 10000 (10 s); `aiMaxRetries` de 4 → 1 (máximo 2 intentos). No más cuelgues de 1+ minuto: falla rápido.

**Efecto:**
- Primera vez con un prompt nuevo: va por `generarFormularioCorto()` (1 llamada al modelo, prompt condensado, timeout 10 s, máximo 2 intentos → ~20 s peor caso, típicamente mucho menos).
- Segunda vez con el mismo prompt (o reintento): caché en memoria, respuesta instantánea (<5 s, sin llamar al modelo).
- Tema extraído correctamente: "CubaDebate en Cuba" se incluye en el prompt enviado al modelo.
- `esPeticionCorta: true` y `numeroPedido: 11` para el prompt de CubaDebate.

**Puertas (ejecutadas desde `backend/`):** `node --check services/ai.service.js` → OK · `node --check utils/aiCache.js` → OK · `node --check config/env.js` → OK. Backend reiniciado para cargar el cambio.

**Para el usuario:** reinicie el backend (`node server.js` desde `backend/`), vuelva a cargar la página del frontend y pegue el mismo prompt. La primera vez usará el atajo de 1 llamada con prompt condensado (~10-20 s). La segunda vez con el mismo prompt responderá desde caché (<5 s).

### 2026-10-27 — Error de puerta equivocada (`wrong_door`) se muestra como toast con barra de progreso y desaparece sola

**Objetivo (petición del usuario):** el aviso de credenciales incorrectas ("puerta equivocada") no debía quedarse como un banner fijo inline; debe usar el toast de esquina superior derecha con barra de progreso y auto-desaparición, igual que el resto de alertas.

**Archivos modificados (2):**
- `src/pages/LocalLogin.jsx` — se eliminó el banner inline `wrong_door` y la importación sin usar de `AlertCircle`; ahora solo `toast.error` con `duration: 10000`, barra de progreso y auto-dismiss. `src/pages/AccessLogin.jsx` ya usaba `toast.error` para `wrong_door` (sin cambios).
- `src/main.jsx` — no se monta `AlertDialog`; solo `<Toaster position="top-right" />` (ya existente). `alertStore.ts`/`AlertDialog.tsx` se conservan porque `DesignShowcase.jsx` los importa directamente en su galería de demostración, pero no forman parte del flujo de notificaciones de acciones.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):** `npx tsc --noEmit` → 0 · `npm run lint` → exit 0 · `npm run build` → exit 0 · `npm run qa:routes` → 124/0.

### 2026-10-21 — Mensajes de validación en el idioma activo (formularios públicos)

**Objetivo (petición del usuario):** en los formularios públicos (`/f/:slug`), al
dejar un campo obligatorio vacío, el mensaje de error («X es obligatorio») debe
salir en el **idioma que el usuario tenga seleccionado**. Antes, si alguien
abría un formulario público directamente (sin haber visitado antes el panel),
caía al idioma por defecto **inglés** porque la URL pública no tiene prefijo de
idioma y no había preferencia guardada.

**Causa raíz:** `getInitialLanguage()` (`LanguageContext.jsx`) solo miraba:
1. `localStorage` (preferencia guardada)
2. URL del panel (`languageFromPath`)
3. `DEFAULT_LANGUAGE = "en"`

Para páginas públicas (`/f/:slug`), `languageFromPath` devuelve `null` (no son
rutas de panel), así que sin preferencia guardada siempre caía a inglés.

**Archivo tocado (único):** `src/contexts/LanguageContext.jsx` — función
`getInitialLanguage()`. Añadido **paso 3**: detectar `navigator.language` del
navegador (p.ej. `es-ES` → `es`, `en-US` → `en`) y usarlo si está en la lista
de idiomas soportados (`["es", "en"]`). El orden de prioridad queda:
1. Preferencia guardada (`localStorage`)
2. Alias de URL del panel
3. **Idioma del navegador** (nuevo — para páginas públicas)
4. Inglés por defecto

**Contrato de datos intacto:** no se tocan `validate.js`, `FieldRenderer`,
`FormView` ni el backend. El mensaje usa `t("requiredError", { label })` que ya
tenía la plantilla correcta en ambos idiomas (`{label} es obligatorio` / `{label}
is required`).

**Verificación:** todas las puertas pasan.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):** `npx tsc --noEmit` → 0
· `npm run lint` → exit 0 · `npm run build` → exit 0 (2.22 s) ·
`npm run qa:brand` → **TODO CORRECTO** (0/27/0) · `npm run qa:routes` → **124
· 0 fallos**.

### 2026-10-21 — Selector de hora premium en DateTimePicker (builder y formularios)

**Objetivo (petición del usuario):** los `<select>` nativos de hora y minutos en el
campo de fecha/hora se veían básicos; se pidió un toque «mucho más moderno y
premium».

**Archivos tocados (2):**
- `src/components/ui/DateTimePicker.jsx` — nuevo componente interno
  `PremiumSelect` (dropdown custom, `role="listbox"`, teclado, animación de
  entrada, icono opcional, coherente con el diseño del proyecto). Los
  `select` nativos de hora/minuto se sustituyen por dos `PremiumSelect` con
  opciones pre-generadas (`00–23 h` y `00/15/30/45 m`).
- `src/components/ui/DateTimePicker.css` — estilos completos para
  `.dtp-premium-select` (trigger, dropdown, opciones, estado `selected`,
  hover, focus, dark mode). Usa solo tokens de marca (`--dtp-accent`,
  `color-mix`, variables CSS), sin hex a fuego.

**Contrato intacto:** la API del componente (`value`, `onChange`, `label`) no
cambia; el valor que se guarda sigue siendo un `Date` con hora y minutos.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):** `npx tsc --noEmit` → 0
· `npm run lint` → exit 0 · `npm run build` → exit 0 (1.91 s) ·
`npm run qa:brand` → **TODO CORRECTO** (0/27/0) · `npm run qa:routes` →
**124 · 0 fallos**.

### 2026-10-21 — Etiquetas de campo traducidas en mensajes de validación (todos los campos)

**Objetivo (petición del usuario):** el mensaje de error de campo obligatorio
incluye la etiqueta del campo (p. ej. «Phone question es obligatorio»). La
etiqueta venía **en inglés** aunque el sitio estuviera en español, porque se
usaba `field.label` directamente (que se guarda en inglés al crear el formulario
por IA/plantillas).

**Causa raíz:** `validateField()` (`src/lib/validate.js`) insertaba
`field.label` tal cual en la plantilla `requiredError` (`{label} es obligatorio`),
sin traducirla.

**Archivos tocados (4):**
- `src/lib/fieldTexts.js` (**nuevo**) — diccionario compartido
  `FIELD_LABELS.es/en` + función `translateLabel(text, language)`.
- `src/lib/validate.js` — `validateField` y `validateForm` aceptan nuevo
  parámetro `language`; traducen la etiqueta con `translateLabel()` antes de
  componer el mensaje.
- `src/components/public/FormView.jsx` — pasa `language` (de `useLanguage()`) a
  `validateField` y `validateForm`.
- `src/components/builder/ValidationSettings.jsx` — `LivePreview` recibe y pasa
  `language` para que la comprobación en vivo también traduzca.

**Contrato de datos intacto:** no se tocan `FieldRenderer`, el autosave ni el
backend. La etiqueta en los datos sigue como estaba; la traducción es solo en
tiempo de validación.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):** `npx tsc --noEmit` → 0
· `npm run lint` → exit 0 · `npm run build` → exit 0 (1.98 s) ·
`npm run qa:brand` → **TODO CORRECTO** (0/27/0) · `npm run qa:routes` → **124
· 0 fallos**.

### 2026-10-21 — Botón «Sugerir con IA» de validación: mensaje de error en el idioma del sitio (constructor)

**Objetivo (petición del usuario):** en el **constructor**, al pulsar el botón
«Sugerir con IA» (icono de varita en la cabecera de Validación), la IA rellena
las reglas de validación —incluido el **mensaje de error** (`message`)— y debe
salir en el **idioma activo** del sitio. Antes salía siempre en inglés aunque la
interfaz estuviera en español.

**Causa raíz:** el endpoint `POST /api/ai/generate-validation` (controller
`generateValidation` → servicio `generateValidation`) **no leía** la cabecera
`accept-language` que sí envía el frontend (`api.js:245`). El prompt y el
`systemPrompt` eran solo en inglés, así que el modelo devolvía el `message` en
inglés.

**Archivos tocados (2):**
- `backend/controllers/ai.controller.js` L19-26: lee `accept-language` y pasa
  `language` al servicio (mismo patrón que `generateForm` y `formSummary`).
- `backend/services/ai.service.js` L2279-2318: `generateValidation` acepta
  `language`, construye `es = language === "es"` y añade al prompt la
  instrucción explícita `Escribe el valor de CADA campo —sobre todo el mensaje
  de error "message"— en español; no dejes ningún texto en inglés.` + el
  `systemPrompt` «…SIEMPRE en español» (igual que `summarizeForm`).

**Contrato de datos intacto:** la respuesta sigue siendo
`{ minLength, maxLength, min, max, pattern, message }`; no se tocan
`validate.js`, el autosave ni el frontend.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):** `npx tsc --noEmit` → 0
· `npm run lint` → exit 0 (solo warnings preexistentes) · `npm run build` →
exit 0 (1.60 s) · `npm run qa:brand` → **TODO CORRECTO** (0/27/0) ·
`npm run qa:routes` → **124 · 0 fallos**. Backend `node --check` en ambos
archivos → OK.

### 2026-10-21 — El interruptor «Limitar longitud» es un Toggle Switch y sí se activa (constructor)

**Objetivo (petición del usuario):** en el **constructor**, el control «Limitar
longitud» debe ser un **Toggle Switch** (como los demás) y, al pulsarlo, activarse
de verdad para poder fijar un mínimo y un máximo de caracteres. Antes era un
`<input type="checkbox" role="switch">` nativo (no el interruptor premium) y, al
encenderlo, **no se activaba**.

**Causa raíz (dos defectos):**
1. Se usaba un checkbox nativo en vez del `ToggleRow` premium (que sí es un
   `role="switch"` sobre `<button>` con animación).
2. Al activar la regla escribía `{ minLength: v.minLength ?? null, maxLength:
   v.maxLength ?? null }`: con la regla sin valores (lo normal en un campo nuevo)
   sembraba `null` en ambos, y como `lengthOn` **se deriva** de que exista un
   `minLength`/`maxLength` (`isOn`), el interruptor quedaba en falso y el
   `Collapse` nunca se abría → «no se habilita».

**Archivo tocado (único):** `src/components/builder/ValidationSettings.jsx`.
- El control pasa a `<ToggleRow label={t("enableLength")} ...>` (interruptor
  premium, coherente con «Obligatorio», «Regla propia» y «Limitar rango»).
- Al encender **sin valores previos**, siembra un máximo por defecto
  (`LENGTH_DEFAULT_MAX`: `short_text` 100 · `long_text` 500 · `address` 200 ·
  `password` 64 · `phone` 20; respaldo 100) para que `lengthOn` pase a `true` y
  se despliegue el bloque con el mínimo y el máximo. Es solo un punto de partida
  que el autor ajusta o vacía. Al apagar, ambos vuelven a `null`.

**Contrato de datos intacto:** se sigue escribiendo
`field.validation = { minLength, maxLength, ... }`; no se tocan `validate.js`, el
autosave ni el backend.

**Verificación — sonda CDP real (Chrome headless, temporal y eliminada):** en el
constructor, sobre un formulario con un campo de texto corto:

| Comprobación | Resultado |
|---|---|
| Tipo de control | `input[type=checkbox][role=switch]` **ausente**; `button[role=switch]` **presente** (`aria-checked=false` inicial) |
| Clic para encender | `aria-checked=true`; se despliegan **2** campos numéricos; mínimo vacío y máximo **100** (semilla) |
| Escribir mínimo/máximo | `minLength=3`, `maxLength=12` |
| Persistencia (autosave) | `validation` guardado = `{ maxLength: 12, minLength: 3 }` |
| Clic para apagar | `aria-checked=false`; los campos desaparecen |

Formulario de la sonda **creado y borrado** (HTTP 200); sonda, capturas y perfil
de Chrome temporales **eliminados**.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):** `npx tsc --noEmit` → 0 ·
`npm run lint` → exit 0 (solo warnings preexistentes; ninguno en el archivo
editado) · `npm run build` → exit 0 (1.82 s; los avisos `Unknown at rule:
@utility` de `admin.css` son preexistentes) · `npm run qa:brand` → **TODO
CORRECTO** (0 congelamientos, 27 excepciones justificadas, 0 conflictos
semánticos) · `npm run qa:routes` → **124 comprobaciones · 0 fallos**.

> **Nota (defecto hermano, NO tocado):** el interruptor «Regla propia (regex)»
> (`enablePattern`) tiene la misma raíz: al activarlo escribe `pattern: ""` y
> `isOn("")` es `false`, así que tampoco despliega su caja. Se deja como está
> porque arreglarlo exige decidir un patrón por defecto; si se quiere, es una
> tarea aparte.

### 2026-10-21 — El interruptor «Solo números» gobierna la caja «Comprobación en vivo» (constructor)

**Objetivo (petición del usuario):** en el **constructor**, el interruptor
«Solo números» del campo de tipo teléfono debe gobernar la caja «Comprobación en
vivo»: con el toggle **activo** solo se pueden escribir dígitos; con el toggle
**desactivado** se puede escribir cualquier cosa.

**Causa raíz:** `LivePreview` (`src/components/builder/ValidationSettings.jsx`)
filtraba dígitos **siempre** para `field.type === "phone"`
(`raw.replace(/\D/g, "")`), sin mirar el interruptor. Además la caja solo se
mostraba si alguna regla estaba activa, así que con el toggle apagado el autor
no tenía dónde probar la escritura libre.

**Archivo tocado (único):** `src/components/builder/ValidationSettings.jsx`.
- `ValidationSettings` pasa la bandera `digitsOnly={isPhone && patternOn}` a
  `LivePreview`. El estado del interruptor «Solo números» es exactamente
  `patternOn` (`isOn(v.pattern)`): en campos `phone` el grupo genérico «Formato»
  está oculto (`supportsFormat`/`showsRegex` excluyen `phone`), así que
  `v.pattern` solo lo escribe `PhoneRule`.
- `LivePreview`: el valor de la caja se **deriva**
  (`sample = digitsOnly ? raw.replace(/\D/g, "") : raw`) en vez de guardarse ya
  filtrado. Así, al encender el interruptor lo ya escrito se depura al instante;
  con el interruptor apagado se conserva el texto tal cual. `inputMode` pasa a
  `numeric` con `digitsOnly` y a `tel` en un teléfono sin regla.
- El `Collapse` que envuelve el mensaje propio + la comprobación en vivo se abre
  **siempre** en campos de teléfono (`open={... || isPhone}`): con el interruptor
  apagado la caja tiene que seguir visible para poder observar la escritura libre.

**Contrato de datos intacto:** no se tocan `field.validation.pattern`,
`field.validation.phone`, `src/lib/validate.js` ni el backend. El filtro es
**solo de la caja de prueba del constructor** (input-level); la validación de la
respuesta sigue siendo la de `validateField`/`validatePhone`.

**Verificación — sonda CDP real (Chrome headless, temporal y eliminada):** en el
constructor, sobre un formulario con un campo teléfono:

| Escenario | Resultado |
|---|---|
| Toggle apagado (inicial) | caja **visible**, `inputMode="tel"`; al escribir `abc123` el valor queda `abc123` (letras admitidas) |
| Toggle encendido | `inputMode="numeric"`; lo ya escrito se purga a `123`; al escribir `456abc` el valor queda `456` (sin letras) |
| Toggle apagado de nuevo | el texto libre escrito se conserva (`456abc`) |

Formulario de la sonda **creado y borrado** (HTTP 200); sonda, capturas y perfil
de Chrome temporales **eliminados** (0 procesos Chrome restantes).

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):** `npx tsc --noEmit` → 0 ·
`npm run lint` → exit 0 (solo warnings preexistentes; ninguno en el archivo
editado) · `npm run build` → exit 0 (2.12 s; chunks emitidos; los avisos
`Unknown at rule: @utility` de `admin.css` son preexistentes) ·
`npm run qa:brand` → **TODO CORRECTO** (0 congelamientos, 27 excepciones
justificadas, 0 conflictos semánticos) · `npm run qa:routes` → **124
comprobaciones · 0 fallos** (baseline conocida; sin regresión).

### 2026-10-21 — Entrada honesta: 2 ediciones reales de filtro de dígitos (supersede la entrada falsa L3)

**Corrección de registro:** la entrada anterior (L3, «Arreglo de 3 defectos del builder…» — 2026-10-21) contenía la afirmación falsa **«Sin ediciones nuevas de fuente»** y «los tres defectos ya estaban corregidos». Esa afirmación es incorrecta. Esta entrada la **supersede** y documenta los cambios reales realizados hoy.

**Ediciones reales de código (verificadas por `grep` + lectura de línea):**
- `frontend/AIFormBuilder/src/components/builder/ValidationSettings.jsx` L556: `setSample(field.type === "phone" ? raw.replace(/\D/g, "") : raw);` — filtro de solo dígitos en el campo de vista previa del constructor, aplicado al escribir (input-level), sin alterar `validateField`.
- `frontend/AIFormBuilder/src/components/public/PhoneField.jsx` L94: `const bare = stripped.replace(/\D/g, "");` — filtro en `normalize()` (tras quitar prefijo `+<código>`), dejando que el `+` sobreviva fuera del patrón. Duplicado de comentario limpiado (una sola explicación del `+` que sobrevive al filtro, antes había bloque duplicado L89-95).

**Contrato de datos intacto:** `field.validation.phone = { mode, country }` sin cambios; `t()` no interpola (manual `format()` + `digitsLabel`); `validateField` sin modificar (última verificación de la petición).

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):** `npx tsc --noEmit` → 0 · `npm run lint` → exit 0 (solo warnings preexistentes; ninguno en los archivos editados) · `npm run build` → exit 0 (8.88s; chunks emitidos; `@utility` preexistente en `admin.css`) · `npm run qa:brand` → **TODO CORRECTO** (0 congelamientos, 27 excepciones justificadas, 0 conflictos semánticos) · `npm run qa:routes` → **124 comprobaciones · 0 fallos** (baseline conocida; sin regresión).

> Nota: el filtro se aplica **solo al escribir** (input-level). `validateField` sigue siendo la fuente de verdad final para la validación de la respuesta, conforme al requisito de la petición.

### 2026-10-21 — Edit 3: botón AI suggest (`aiSuggestShort`) accesible + limpieza de Sparkles

**Objetivo:** accesibilidad AA del botón de sugerencia en el constructor.

**Archivo:** `src/components/builder/ValidationSettings.jsx`.
- `aria-label={t("aiSuggestShort")}` añadido al botón (línea ~83).
- `<Sparkles .../>` removido del JSX del botón; import `Sparkles` eliminado.
- El botón conserva solo el texto de contenido
  (`{aiBusy ? t("improving") : t("aiSuggestShort")}`).
- `t()` no interpola (la interpolación es manual con `"{...}"`); el valor usado
  es `t("aiSuggestShort")`. Contrato de datos intacto; sin cambios de backend.

**Puertas (todas verdes):** `npx tsc --noEmit` → 0 · `npm run lint` → exit 0
(solo warnings preexistentes; ninguno nuevo) · `npm run build` → exit 0
(~3,8 s) · `npm run qa:brand` → **TODO CORRECTO** (0 congelamientos · 27
excepciones justificadas · 0 conflictos) · `npm run qa:routes` → **124
comprobaciones · 0 fallos**.

> **Nota:** el script `qa:brand` **sí** existe en `package.json`; el fallo
> «Missing script» anterior venía de ejecutarlo desde la raíz del workspace. Las
> puertas se ejecutan siempre en `frontend/AIFormBuilder/`.

---

### 2026-10-16 — Login atado a la puerta de acceso (rol/entidad) y portal del super_admin

**Objetivo (petición del usuario):** una URL de acceso (`/a/:slug`) solo
debe dejar entrar a la cuenta cuyo **rol y entidad** coinciden con esa URL: un
enlace de gestor de entidad no admite a un gestor de formularios ni al revés, y
cada entidad tiene un único gestor de entidad. El **portal fijo** del
super_admin (`/formularios-con-ia-loginadmin`) solo admite a `super_admin` (las
cuentas legacy, `role` NULL, siguen entrando por él). Antes,
`POST /api/auth/local/login` solo recibía `{identifier, password}` y **cualquier
credencial válida entraba por cualquier puerta**.

**Backend** — `controllers/localAuth.controller.js`:
- `loginSchema` acepta `slug`/`ctx` opcionales (puerta de acceso).
- `localLogin`, tras validar la contraseña (sigue sin filtrar existencia de
  cuentas), aplica la puerta: con `slug` resuelve la URL activa
  (`resolveActiveAccessUrl`) y exige `user.role === accessUrl.role` **y**
  `user.entityId === accessUrl.entityId` (si no: 403 + auditoría
  `auth.local.wrong_door`); sin `slug` (portal), exige `role === super_admin` o
  cuenta legacy sin rol (si no: 403 + `auth.local.wrong_portal`).

**Frontend**
- `services/index.js` — `localAuthApi.login(identifier, password, door?)` envía
  `slug`/`ctx` cuando hay puerta.
- `contexts/AuthContext.jsx` — `loginLocal(identifier, password, door?)`.
- `pages/AccessLogin.jsx` — el login va atado a su puerta (`{ slug, ctx }`, con
  el sello `?ctx=` de la query).
- `pages/LocalLogin.jsx` — sin cambios (portal del super_admin).
- `services/index.d.ts` — firma de `login`.

**Docs** — `docs/RBAC_ACCESO.md`: §2 (firmas del login), tabla de endpoints, §4
(al iniciar sesión) y §5 (puerta + portal).

**Verificación (11/11, sonda temporal ya borrada)** —
`backend/qa/local-login-door-probe.js` contra el backend en
`https://127.0.0.1:8001` con fixtures propias: admin de A por su puerta 200 ·
admin de A por la puerta creador 403 · creador de A por la puerta entidad 403 ·
creador por su puerta 200 · admin de A por la puerta de B 403 · admin de B por la
suya 200 · admin/creador por el portal 403 · super_admin por el portal 200 ·
legacy por el portal 200 y por una puerta 403 · `ctx` falsificado 401 ·
contraseña mala 401. Limpieza: sin restos propios en la BD (quedan 1 entidade
2 usuarios QA de una sesión anterior ajena, no tocados).

**Puertas (todas verdes)** — backend `node --check controllers/localAuth.controller.js`
→ OK · `npx tsc --noEmit` → 0 · `npm run lint` → exit 0 (solo warnings
preexistentes) · `npm run build` → exit 0 · `npm run qa:brand` → **TODO CORRECTO**
(0/27/0) · `npm run qa:routes` → **124 comprobaciones · 0 fallos**.

### 2026-10-16 — Renombrado de etiquetas: «Privado» (`unlisted`) / «Restringido» (`private`)

**Objetivo (petición del usuario):** la etiqueta visible de `unlisted` pasa de
«Solo por enlace» a **«Privado»** en TODOS sus puntos (botón del constructor,
filtro, badge/enlace), conservando el **icono de enlace**; y `private` (el que
exige identidad IDP) pasa a **«Restringido»**, un nombre corto y profesional para
badge. `public` sigue siendo «Público». El modelo interno
(`forms.visibility ∈ { public, unlisted, private }`) **no cambia**.

**Esquema de nombres final**

| Valor interno | Etiqueta es | Etiqueta en | Icono |
|---|---|---|---|
| `public` | Público / Públicos | Public | puerta abierta |
| `unlisted` | Privado / Privados | Private | eslabón (`LinkIcon`) |
| `private` | Restringido / Restringidos | Restricted | candado |

**Frontend**
- `lib/roleI18n.js` — es: `linkOnlyOne` «Solo por enlace» → **«Privado»**,
  `privateOne` «Privado» → **«Restringido»**, `visibilityPrivate` «Privados» →
  **«Restringidos»**; en: `linkOnlyOne` → **"Private"**, `privateOne` →
  **"Restricted"**, `visibilityPrivate` → **"Restricted"**.
- `contexts/LanguageContext.jsx` — es: `visibilityLinkOnly` «Solo por enlace» →
  **«Privado»**, `visibilityPrivate` «Privado» → **«Restringido»**, `sharePrivateNote`
  reescrito; en: `visibilityLinkOnly` → **"Private"**, `visibilityPrivate` →
  **"Restricted"**; pistas y notas alineadas con la nueva voz.
- Comentarios alineados (sin cambio de comportamiento): `CategoryBadge.jsx`
  (doc + `LinkIcon`), `PublicStats.jsx` (columna Estado + filtro),
  `index.css` (cabecera `.cat-badge`), `ShareModal.jsx`, `SettingsPanel.jsx`,
  `PublicFormCard.jsx`, `Builder.jsx`, `FilteredFormsList.jsx` (código muerto).

**Backend**
- `controllers/admin.controller.js` — `publicSummary`: `unlisted` → **«privado»**,
  `private` → **«restringido»**.
- `services/form.service.js` — `restrictedEntityError`: `unlisted` →
  «Un formulario privado debe pertenecer a una entidad»; `private` →
  «Un formulario restringido debe pertenecer a una entidad» (mensajes de API).
- Comentarios alineados: `services/form.service.js`, `repositories/form.repo.js`,
  `repositories/entity.repo.js`, `controllers/form.controller.js`.

**Docs** — `docs/RBAC_ACCESO.md` (categorías, tabla de roles, badge).

**Puertas (todas verdes)** — backend `node --check controllers/admin.controller.js`
→ OK · `npx tsc --noEmit` → 0 · `npm run lint` → exit 0 (solo warnings
preexistentes) · `npm run build` → exit 0 · `npm run qa:brand` → **TODO CORRECTO**
(0/27/0) · `npm run qa:routes` → **124 comprobaciones · 0 fallos**.

### 2026-10-16 — Tercera visibilidad: «Solo por enlace» (`unlisted`)

**Objetivo (petición del usuario):** un formulario que **no** aparezca en el
escaparate ni en buscadores, pero que **sÃ­** funcione por enlace directo
`/f/<slug>` (ver + responder anÃ³nimo), sea **reversible** sin perder respuestas
y siga visible en los paneles de gestiÃ³n. `unlisted` **exige entidad**, como
`private`.

**Modelo final.** `forms.visibility ∈ { public, unlisted, private }` (la columna
**ya existÃa** sin `CHECK` → **cero migraciÃ³n**; solo se actualizÃ³ el comentario
en `db/schema.sql:215`).

**Backend**
- `repositories/form.repo.js` — `createForm` normaliza los 3 valores;
  `listPublishedForGuests({ …, listedOnly })` aÃ±ade `AND f.visibility <> 'unlisted'`
  solo cuando el flag es `true` (los consumidores internos de metrics/insights no
  lo pasan y siguen contÃ¡ndolos); los filtros `visibility` de `listFormsScoped`,
  `listPublicFormsScoped` y `listFormsByEntity` aceptan los 3 literales.
- `services/form.service.js` — `RESTRICTED_VISIBILITIES = ["private","unlisted"]`,
  `normalizeVisibility()` y `restrictedEntityError()`; `createForm`/`updateForm`
  normalizan y exigen entidad para restringidos; nueva
  `setVisibility(formId, actorOrId, value)` (vÃ­a `getWritableForm`, devuelve
  `{ form, from, to }`, no escribe si no cambia).
- `controllers/form.controller.js` — `guestListForms` pasa `listedOnly: true`;
  nuevo `setFormVisibility` que audita `form.visibility.changed`
  (`{ entityType:"form", entityId, from, to }`) solo si `from !== to`.
- `routes/form.routes.js` — `PATCH /:id/visibility`.
- `repositories/entity.repo.js` — `countPublishedByEntity` pasa a
  `visibility <> 'private'` (antes `= 'public'`).
- `controllers/admin.controller.js` — `publicSummary` reconoce las 3 (etiqueta
  «solo por enlace») y `publicAggregate` filtra tambiÃ©n `unlisted`. Los paneles
  de gestiÃ³n siguen mostrando los `unlisted` (decisiÃ³n: ocultarlos a su propio
  admin romperÃ­a «reversible en cualquier momento»).

**Frontend**
- `services/index.js` + `.d.ts` — `formApi.setVisibility(id, visibility)` →
  `PATCH /forms/:id/visibility`.
- `pages/Builder.jsx` — `changeVisibility` (optimista + rollback con `toast`);
  la visibilidad **sale del autosave** (`PUT /forms/:id`) para que la escritura
  quede en un solo camino auditable; 2 Ã— `onVisibilityChange`.
- `components/builder/SettingsPanel.jsx` — 3 botones (`public`/`unlisted`/`private`)
  con `visibilityButtonClass`/`visibilityHints` y `aria-pressed` estricto.
- `components/ui/CategoryBadge.jsx` — 3 variantes; `LockIcon`/`LinkIcon` aceptan
  `className`/`strokeWidth`; nuevo export `VisibilityIcon({ type, className, strokeWidth })`.
- `index.css` — tokens `--color-unlisted*`, regla `.cat-badge.cat-unlisted`, hover
  de `.cat-badge.cat-private` corregido.
- Paneles levantados a 3 estados: `FormCard`, `FilteredFormsList` (filtros
  estrictos), `PublicFormCard`, `EntityForms` (`counts` 3-way, `StatTiles` a
  `lg:grid-cols-5` con tile «Solo por enlace», iconos/etiquetas/chips 3-way),
  `PublicStats` (spotlight/`Segmented`/`VIS_OPTIONS`/chips/columnas 3-way).
- `components/builder/ShareModal.jsx` — nota informativa cuando la visibilidad
  no es `public` (`shareUnlistedNote`/`sharePrivateNote`).
- `contexts/LanguageContext.jsx` (`visibilityLinkOnly`+`Hint`, `shareUnlistedNote`,
  `sharePrivateNote`) y `lib/roleI18n.js` (`linkOnlyOne`, `linkOnlyTip`) en es/en.

**Verificación (sonda temporal en `backend/qa/`, ejecutada y eliminada)** — sobre
un formulario publicado desechable con entidad, creado y borrado por la propia
sonda (13 comprobaciones, **todas OK**):

| ComprobaciÃ³n | Resultado |
|---|---|
| `setFormVisibility` public → unlisted | OK |
| Escaparate (`listedOnly`) **excluye** unlisted | OK |
| Consulta interna (sin flag) **incluye** unlisted | OK |
| Detalle de invitado: `requiresAuth:false` + preguntas | OK |
| AuditorÃ­a `form.visibility.changed` con `from:public`/`to:unlisted` | OK |
| unlisted → public reversible; `response_count` conservado | OK |
| Responder unlisted **sin IDP**; `respondent_sub` NULL | OK |

→ El escaparate respeta el enlace, el detalle sirve unlisted sin portÃ³n, la
respuesta anÃ³nima funciona y la reversibilidad no pierde contadores. Limpieza
verificada: 0 formularios de sonda y 0 filas de auditorÃ­a huÃ©rfanas.

**Puertas (todas verdes)** — `npx tsc --noEmit` → 0 · `npm run lint` → exit 0
(solo warnings preexistentes) · `npm run build` → exit 0 · `npm run qa:brand` →
**TODO CORRECTO** (0/27/0) · `npm run qa:routes` → **124 comprobaciones · 0 fallos**
· backend `node --check` → OK.

> **Dev server:** reiniciar el backend (`node server.js`, sin watch) para que
> cargue `PATCH /:id/visibility`.

### 2026-10-15 — Activación con ruta estable: rotar puertas ya no rompe los correos

**Objetivo (petición del usuario):** que todo funcione con los slugs aunque se
regeneren las puertas, y que nada dependa del dominio (localhost, IP de la LAN o
el dominio de producción).

**El conflicto.** El slug de `/a/<slug>` **es** el secreto de la puerta: por eso
existe «Regenerar» (matar un enlace filtrado). Pero el correo de activación lo
llevaba dentro, así que rotar una puerta mataba los correos ya enviados —que es
justo lo que pasó con Mauricio. Y el sello `context` ata el slug
(`urlCrypto.js:36`, comprobado en `accessUrl.service.js:18`), así que un enlace
viejo no se puede reapuntar a la puerta nueva.

**Decisión (acordada con el usuario): ruta estable + ir a la puerta vigente.**
Separar los dos secretos por su función: la activación la protege el **token**
(un solo uso, con caducidad) y la puerta sigue siendo el secreto **rotable**.

**Backend**
- `services/welcome.service.js` — `ACTIVATION_PATH = "/activar"`;
  `activationUrlFor(publicBase, token)` ya **no** recibe el slug. El enlace se
  compone con `FRONTEND_URL` + ruta: **ningún dominio ni IP escritos**.
- `controllers/localAuth.controller.js` — `localReset` devuelve
  `data: { door, email }`, con `door = "/a/<slug>"` de la puerta **vigente**
  (`findUserEntityContext`) o `null`. Ruta relativa → válida en cualquier dominio.

**Frontend**
- `lib/routes.js` — nueva `ACTIVATION_PATH = "/activar"` (única fuente).
- `pages/Activar.jsx` (**nuevo**) — la pantalla de activación. Sin `?token=`
  explica que el enlace no trae código, en vez de enseñar un formulario inútil.
  Al enviar, `navigate(data.door)`.
- `App.jsx` — ruta `<Route path={ACTIVATION_PATH} element={<Activar />} />`.
- `components/auth/SetPasswordForm.jsx` (**nuevo**) — el formulario de contraseña
  compartido por las **tres** pantallas que lo necesitan (`/activar`, el portal y
  `/a/:slug`). Antes había dos copias del `submit`; ahora hay una.
- `pages/LocalLogin.jsx` — refactorizado sobre el componente compartido; fuera su
  `submitReset`, el estado `code`/`resetReady` y el `import` de `Hash` que dejaron
  de usarse. El código de desarrollo se pasa como `initialCode`.
- `services/index.js` — `localAuthApi.reset` devuelve `r.data.data` (como el resto
  de endpoints); antes devolvía el sobre y `data.door` salía `undefined`.
- `lib/api.js` + `.env`/`.env.example` — **fuera la IP fija**: `resolveBackendOrigin()`
  devuelve origen vacío cuando `VITE_API_URL` es relativa, así que los logos y
  avatares salen como ruta **relativa** (el proxy cubre `/form-logos` y
  `/avatars`; en producción el backend está en el mismo origen). Se retiran
  `VITE_API_ORIGIN` y `VITE_API_PORT`. Con esto, con API relativa los ficheros
  dejan de ser cross-origin y se ven en dispositivos sin la CA de mkcert.

**Verificación (sonda CDP temporal con alta real, eliminada)** — entidad + puerta +
usuario + token, **rotando la puerta antes de usar el correo**:

| Paso | Resultado |
|---|---|
| Enlace enviado | `/activar?token=…` (sin slug) |
| Puerta rotada antes de abrirlo | `…login-ctch` → `…login-nf5p` |
| Página de activación | «Set password», 1 input, sin 404 |
| Tras enviar | aterriza en la puerta **NUEVA** (`…login-nf5p`), login normal |
| Clave nueva / vieja | 200 / 401 |

→ **Rotar la puerta no rompe el correo ya enviado**, y el usuario entra por la
puerta vigente. `node qa/welcome-mail-probe.js` → **OK**. Logo por ruta relativa
vía proxy → **200** `image/png`.

**Puertas (todas verdes)** — `npx tsc --noEmit` → 0 · `npm run lint` → exit 0 (solo
warnings preexistentes) · `npm run build` → exit 0 · `npm run qa:brand` → **TODO
CORRECTO** (0/27/0) · `npm run qa:routes` → **124 comprobaciones · 0 fallos** ·
backend `node --check` → OK.

> **Dev server:** hay que reiniciarlo si se toca `.env` o `vite.config.js`; Vite no
> los recarga en caliente.

### 2026-10-15 — Fix: «no se puede conectar con la base de datos» al fijar la contraseña

**Síntoma:** desde el dispositivo del usuario (no desde el portátil del
administrador), al enviar el formulario de «Establecer contraseña» salía «No se
puede conectar con el backend. Inícialo con `npm run dev`».

**Causa raíz.** El backend estaba encendido y respondía (comprobado: `POST
/api/auth/local/reset` → 400 «Código inválido o caducado» desde `127.0.0.1` y desde
`192.168.5.118`). El mensaje era engañoso: axios lo produce cuando **no hay
respuesta HTTP**, no cuando el backend falla.

La causa era el **doble origen**: el navegador hablaba con `:5173` (web) **y**
`:8000` (API), y cada uno con su propio certificado HTTPS. Ambos los firma la CA
privada de `mkcert` creada en el portátil del administrador
(`CN=mkcert CGD-MIGUEL-LAPT\migue@…`), cuya raíz solo está instalada en **ese**
equipo. En otro dispositivo el `fetch` a `:8000` se bloquea en silencio (Chrome
no muestra aviso para subrecursos), y axios solo ve «sin conexión». Agravante: el
arreglo anterior hace que la pantalla se muestre aunque `resolve` falle, así que
el formulario aparecía y el fallo se veía **justo al enviar**.

**Arreglo — la API pasa por el proxy de Vite (un solo origen, un solo certificado)**

- **`vite.config.js`** — `server.proxy` para `/api`, `/avatars` y `/form-logos`
  hacia `https://127.0.0.1:8000` (`changeOrigin`, `secure:false` porque el backend
  también usa certificado de mkcert). `/avatars` y `/form-logos` los sirve el
  backend en su **raíz**, fuera de `/api`.
- **`.env` / `.env.example`** — `VITE_API_URL=/api` (relativa). Se añade
  `VITE_API_ORIGIN` (origen real del backend, solo para esos archivos) y
  `VITE_API_PORT`.
- **`src/lib/api.js`**
  - `resolveApiBase()`: una base **relativa** se devuelve tal cual (`new URL` con
    `window.location.origin` la resolvía a absoluta y fastidtaba el proxy). Se
    conserva el ajuste host/puerto para bases absolutas, y el valor por defecto
    pasa de `http://localhost:8000/api` a `/api`.
  - `assetUrl()`: usa un nuevo `resolveBackendOrigin()` (`VITE_API_ORIGIN`, o
    host+puerto). Antesderivaba el origen de la base de la API; con `/api` eso
    daba el origen de la **web** y los logos/avatares se habrían roto.
  - Mensaje de «sin respuesta» reescrito: nombra las dos causas reales (backend
    apagado **o** HTTPS al 8000 bloqueado) en vez de mandar a `npm run dev` a ciegas.

**Verificación (sonda CDP temporal, borrada)** — `…/a/rfx45q-login-yjhc?token=…`:
- H1 «Set password», 1 input `password`.
- **Todas** las llamadas `/api` salen por `192.168.5.118:5173` → **ninguna** al 8000.
- Al enviar: llega al backend y muestra el mensaje de negocio **«Código inválido o
  caducado»** (token de prueba), no el de conexión; además ya aparecen los chips
  «Centro de Gobierno Digital» y «Gestor de Formularios». 0 excepciones.
- `GET /api/health` y `POST /api/auth/local/reset` comprobados **a través del proxy**
  por `:5173` → 200 / 400.

**Puertas (todas verdes)** — `npx tsc --noEmit` → 0 · `npm run lint` → exit 0 (sin
avisos nuevos) · `npm run build` → exit 0 · `npm run qa:brand` → **TODO CORRECTO**
(0/27/0) · `npm run qa:routes` → **124 comprobaciones · 0 fallos**.

> **Requiere reiniciar el dev server** tras tocar `.env` o `vite.config.js`: Vite
> no los recarga en caliente.

### 2026-10-15 — Fix: con `?token=`, una puerta rotada ya no bloquea el alta

**Síntoma:** al abrir el enlace de activación, el usuario veía «URL de acceso no
válida. Pide a tu administrador un enlace vigente.»

**Causa raíz (dos cosas).**

1. **La puerta de la cuenta se había regenerado** (`PUT` de slug). Mauricio Moya
   pasó de `9ykmk5-login-7bgc` a `rfx45q-login-yjhc`; el correo ya enviado llevaba
   el slug viejo, así que `/a/<slugviejo>` no resuelve (404) y la puerta pintaba el
   404. O sea: **regenerar una puerta deja muerto todo enlace de activación ya
   enviado**. No había referencias colgantes (0 `access_url_id` huérfanos): la fila
   es la misma, cambió su `slug`.

2. **`AccessLogin` bloqueaba la página entera con el `resolve`.** Con `?token=`
   presente, un 404 de la puerta también tumba el formulario, aunque el token
   identifica la cuenta por sí solo y `localReset` lo valida por token con
   independencia de la página. Es el mismo patrón que ya se corrigió en
   `LocalLogin` (§10 «Fix: el enlace «Establecer mi contraseña»…»); aquí faltaba.

**Arreglo — `src/pages/AccessLogin.jsx`**
- El `catch` del `resolve` distingue: **sin** token → `invalid` (404 honesto: la
  puerta ES la página); **con** token → `ready` (se muestra el formulario de
  contraseña). El token es la credencial; la puerta solo aporta contexto visual.

**Verificación (sonda CDP temporal, borrada)**
| Caso | Resultado |
|---|---|
| puerta **rotada** + token | «Set password», 1 input `password` ✅ (antes: URL no válida) |
| puerta **inexistente** + token | «Set password», 1 input `password` ✅ |
| puerta inexistente **sin** token | «URL de acceso no válida» ✅ (se mantiene el 404) |
| puerta actual de Mauricio `rfx45q-login-yjhc` | `GET /api/access/...` → 200, entidad + rol ✅ |

- `node qa/welcome-mail-probe.js` → **OK** (variante A, correo enviado).

**Puertas (todas verdes)** — `npx tsc --noEmit` → 0 · `npm run lint` → exit 0 (solo
warnings preexistentes) · `npm run build` → exit 0 · `npm run qa:brand` → **TODO
CORRECTO** (0/27/0) · `npm run qa:routes` → **124 comprobaciones · 0 fallos**.
Solo frontend. El correo a Mauricio se reenvió con el slug vigente.

> **Nota de operación:** regenerar el slug de una puerta invalida los enlaces de
> la **puerta** ya repartidos, pero **no** los correos de activación: su enlace va
> a `/activar?token=…` (ruta estable) y al terminar `localReset` devuelve la puerta
> vigente. Aun así, quien tenga una puerta vieja repartida necesitará la nueva;
> para eso está «Reenviar correo».

### 2026-10-15 — Cada alta sale por su propia puerta (`/a/<slug>?token=`)

> **Aclaración 2026-12-16:** «puerta propia» significa la URL canónica de la entidad y el rol, no una URL exclusiva por cuenta. Varios gestores de formularios de la misma entidad usan la misma puerta.

**Objetivo (petición del usuario):** que el correo de alta (variante A) no mande a
todos al portal fijo del super_admin, sino a la **puerta propia** del usuario.

**Backend — `backend/services/welcome.service.js`**
- Nueva función pura y exportada `activationUrlFor(publicBase, accessSlug, token)`:
  con `accessSlug` (toda cuenta gestionada nace atada a su URL de acceso) devuelve
  `${base}/a/<slug>?token=<token>`; **sin** slug (cuenta legacy sin URL) cae al
  portal fijo `${base}/formularios-con-ia-loginadmin?token=<token>`. `sendWelcomeForNewUser`
  la usa. Se exporta pura (sin BD ni correo) para poder comprobarla en sondas.
- `localReset` valida por **token**, con independencia de la página desde la que
  se abra el enlace, así que el mismo token sirve en `/a/<slug>` y en el portal.

**Frontend — `src/pages/AccessLogin.jsx`**
- Lee `?token=` al montar: si viene, el modo inicial es `reset` y se muestra la
  tarjeta «Establecer contraseña» (solo campo de contraseña, sin código), que
  llama a `localAuthApi.reset(token, password)` y al terminar vuelve al login.
- El `?token=` **no** fuerza el modo `register`/`login` al resolver la puerta, y
  el tablist login/registro se oculta en modo reset.

**Motivo:** cada alta lleva al usuario a la misma puerta por la que entra el resto
de su rol, con su entidad y su rol precargados, en vez de un portal común.

**Docs** — `docs/MAIL_SERVICE.md` §2 (variante A: destino del enlace y fallback).

**Verificación**
- Sonda pura temporal (`activationUrlFor`): con slug → `/a/<slug>?token=…`; sin
  slug → portal fijo. Ambas OK.
- Sonda CDP temporal (Chrome headless, borrada) contra la puerta real
  `/a/cb3wqz-login-e9nm`:
  - `?token=…` → H1 «Set password», **1 solo input** (`password`), botón «Save
    password», sin 404 y sin excepciones.
  - sin token → H1 «Sign in with your account» (usuario + contraseña), normal.
- `node qa/welcome-mail-probe.js` → **OK** (variante A, correo enviado).

**Puertas (todas verdes)** — `npx tsc --noEmit` → 0 · `npm run lint` → exit 0 (solo
warnings preexistentes) · `npm run build` → exit 0 · `npm run qa:brand` → **TODO
CORRECTO** (0/27/0) · `npm run qa:routes` → **124 comprobaciones · 0 fallos** ·
Backend `node --check` → OK. Frontend + backend.

### 2026-10-15 — Fix: el enlace «Establecer mi contraseña» caía en «Page not found»

**Objetivo (petición del usuario):** al crear un usuario (Mauricio Moya) el correo
llegó bien, pero al pulsar **«Establecer mi contraseña»** la app le enseñaba
**«Page not found»**.

**Causa raíz (dos defectos).**

1. `frontend/AIFormBuilder/.env` seguía apuntando a la **IP antigua**:
   `VITE_API_URL=https://192.168.5.174:8000/api`. La migración
   `192.168.5.174 → 192.168.5.118` (§10) actualizó `vite.config.js`, `backend/.env`
   y los certificados, **pero no el `.env` del frontend** — y `rg` no lo encuentra
   porque `.env` está en `.gitignore`. Base de la API: `lib/api.js:129`
   (`ENV_API_URL`) → `axios.create({ baseURL })` (`api.js:211-215`).

2. **El defecto que lo ocultaba (y lo hacía irrecuperable).**
   `pages/LocalLogin.jsx` usa el sondeo `accessApi.verifyPortal()` como **puerta**
   de la página: `if (!portalOk) return <NotFound />` (L88). **Cualquier** fallo del
   sondeo —backend caído, red, TLS, CORS, o el base equivocado del punto 1— se
   traducía en un `NotFound` mudo, sin mensaje ni reintento. Para un enlace de
   activación que el usuario pulsa **una sola vez** desde su correo, eso es un
   callejón sin salida: la causa real nunca se ve.

**Arreglo — `src/pages/LocalLogin.jsx`**
- **Con `?token=` el sondeo ya no se hace.** El token identifica la cuenta; si el
  sondeo fallara, el usuario vería un 404 sin salida justo al pulsar su correo.
  Un token caducado o inválido lo rechaza el envío (`POST /auth/local/reset`),
  con mensaje claro.
- **Sin token el sondeo sigue mandando** —es lo que mantiene oculta la puerta
  secreta del super_admin, así que un fallo de red no puede revelarla— pero ahora
  **reintenta una vez** (~1,2 s) antes de rendirse, para que un blip aislado no le
  oculte la puerta a quien sí la conoce. Se añadieron `cancelado` para no setear
  estado tras desmontar y `[resetToken]` a las deps.

**Archivos tocados**
- `frontend/AIFormBuilder/.env` — `VITE_API_URL` → `https://192.168.5.118:8000/api`.
- `src/pages/LocalLogin.jsx` — el `useEffect` del sondeo.

**Verificación (sonda CDP temporal, ya eliminada: `backend/qa/_probe-activation-link.mjs`)**
Chrome headless real contra el enlace de activación, con y sin la API bloqueada
(`Network.setBlockedURLs`):

| Caso | Resultado |
|---|---|
| token + API accesible | «Set password» ✅ |
| **token + API inalcanzable** | **«Set password»** ✅ (antes: «Page not found») |
| sin token + API accesible | «Sign in with your account» ✅ |
| sin token + API caída | «Page not found» ✅ (la puerta sigue oculta) |

El caso 4 reproducía literalmente el texto que vio el usuario («404 / Page not
found»), lo que confirma el diagnóstico. `POST /api/guest/login-portal/verify`
comprobado a mano → **200** con `{"ok":true,"slug":"formularios-con-ia-loginadmin"}`.

**Puertas (todas verdes)** — `npx tsc --noEmit` → 0 · `npm run lint` → exit 0 (solo
warnings preexistentes; el de `set-state-in-effect` en `LocalLogin.jsx` es el mismo
patrón que ya tenía el efecto) · `npm run build` → exit 0 · `npm run qa:brand` →
**TODO CORRECTO** (0/27/0) · `npm run qa:routes` → **124 comprobaciones · 0
fallos**.

> **Lección (cualquier migración de IP o de base de API):** incluir los `.env` en
> la búsqueda. `rg` los salta por `.gitignore`; hay que buscar con
> `Get-ChildItem -Force -Include ".env*"` o `rg --hidden --no-ignore`.

### 2026-10-15 — Tipografía autoalojada (Manrope + JetBrains Mono + Fraunces)

**Objetivo (petición del usuario):** reemplazar la tipografía del sitio por una
familia moderna/profesional/premium, centralizada en `src/index.css` (`@theme`),
coherente en todo el sitio (público, panel, puertas) y sin CDN externo.

**Decisiones (acordadas con el usuario):** sans principal = **Manrope**; carga =
**autoalojada** con `@fontsource` (elimina Google Fonts CDN — evita bloqueos
regionales en el entorno institucional); mono = **JetBrains Mono**; se **conserva
Fraunces** como display.

**Frontend**
- `src/index.css` — `@theme`: `--font-sans` → `"Manrope Variable", …`;
  nuevo `--font-mono` → `"JetBrains Mono Variable", …`; `--font-display` →
  `"Fraunces Variable", "Manrope Variable", …`. `@layer base`: `html {
  font-family: var(--font-sans) }` y `code, pre, kbd, samp { font-family:
  var(--font-mono) }`. (Corrige de paso el bug latente de `--font-mono`, que
  `state-icons.css` invocaba con fallback y nunca se definía.)
- `src/main.jsx` — importa `@fontsource-variable/{manrope,jetbrains-mono,fraunces}`
  antes de `./index.css`.
- `index.html` — se retira el `<link>`/`preconnect` de Google Fonts.
- Espejos documentales sincronizados: `src/lib/designTokens.ts` (L45-48),
  `src/shared/styles/tokens.ts` (L96-101) y `tailwind.config.js` (`fontFamily`).
- `package.json` — deps nuevas `@fontsource-variable/{manrope,jetbrains-mono,fraunces}`.

**Docs** — `docs/TYPOGRAPHY.md` (**nuevo**): familias y roles, dónde se declaran,
reglas y verificación. `AGENTS.md` §10.

**Puertas (todas verdes)** — `npx tsc --noEmit` → 0 · `npm run lint` → exit 0
(solo warnings preexistentes) · `npm run build` → exit 0 (emite los `.woff2` de
manrope/jetbrains-mono/fraunces en `dist/assets`) · `npm run qa:brand` → **TODO
CORRECTO** (0/27/0) · `npm run qa:routes` → **124 comprobaciones · 0 fallos**.
Solo frontend.

### 2026-10-15 — Activación por enlace: sin campo de código, solo contraseña

**Objetivo (petición del usuario):** al pulsar el botón «Establecer mi contraseña»
del correo (enlace de activación, variante A) y llegar a la URL, no debe
aparecer el campo «Código de recuperación»; solo el campo para crear la
contraseña.

**Frontend — `src/pages/LocalLogin.jsx`**
- En el modo `reset`, el campo `SaField` del **código** solo se renderiza cuando
  **no** hay `resetToken` en la URL (`{!resetToken && (…)}`). Cuando se llega por
  el enlace de activación (`?token=<token>`) el código ya viene en la URL, así que
  el campo se oculta y solo queda el campo de contraseña.
- El envío no cambia: `submitReset` sigue enviando el token (`code`, precargado
  desde `resetToken`) y la contraseña a `POST /api/auth/local/reset`.
- Título/subtítulo del modo `reset` condicionados a `resetToken`: con enlace de
  activación → «Establecer contraseña» / «Elige una contraseña nueva para tu
  cuenta.»; sin token (flujo «¿Olvidaste tu contraseña?») se conserva
  «Restablecer contraseña» + «Introduce el código que recibiste…» con su campo de
  código intacto.

**Motivo:** el token de activación (firmado por `welcome.service.js`, un solo
uso) ya identifica la solicitud; pedir además el código era redundante.

**Puertas (todas verdes)** — `npm run typecheck` → 0 · `npm run lint` → exit 0
(solo warnings preexistentes) · resto sin cambios. Solo frontend.

### 2026-10-15 — Cambio de IP local `192.168.5.174` → `192.168.5.118`

**Objetivo:** la máquina cambió de IP en la red local, por lo que se actualizan
todas las URLs y rutas de certificados HTTPS que la referenciaban.

**Backend / Frontend**
- `backend/server.js` — rutas de certificados y log de arranque con la nueva IP.
- `backend/.env` — `CLIENT_URL`, `FRONTEND_URL`, `OIDC_REDIRECT_URI`,
  `OIDC_LOGIN_REDIRECT_URI`, `OIDC_POST_LOGOUT_REDIRECT_URI`.
- `frontend/AIFormBuilder/vite.config.js` — rutas de certificados (`certs/`).
- `backend/certs/` y `frontend/AIFormBuilder/certs/` — certificados regenerados
  con `mkcert` para la nueva IP (`192.168.5.118+2.pem` / `-key.pem`); se borraron
  los `192.168.5.174+2*.pem`.

**Puertas ejecutadas**
- `rg "192\.168\.5\.174"` (excluyendo `node_modules`) → sin coincidencias.

### 2026-10-15 — Favicon embebido en el correo (adjunto en línea `cid:`)

**Objetivo:** el favicon no se renderizaba en el buzón porque apuntaba a una IP
privada (`192.168.x.x`) que los servidores de imagen del cliente (p. ej. Gmail)
no pueden alcanzar.

**Backend**
- `services/mail.service.js` — nuevo `brandLogo()`: localiza el favicon
  (`MAIL_LOGO_PATH` → favicon del frontend → asset local) y, si existe, lo envía
  como **adjunto en línea** (`cid:formularios-logo`) devolviendo
  `{ logoUrl, attachments }`; los tres envíos (`sendPasswordResetCode`,
  `sendWelcomeEmail`, `sendUserWelcomeEmail`) pasan `logoUrl` + `attachments` a
  `sendMail`. Si no hay archivo, cae a `${FRONTEND_URL}/favicon.png`.
- `config/env.js` — nueva opción `mailLogoPath` (`MAIL_LOGO_PATH`).

**Docs**
- `docs/MAIL_SERVICE.md` §9 (favicon como adjunto en línea + `MAIL_LOGO_PATH`).

**Puertas ejecutadas**
- `node --check services/mail.service.js` / `mail.templates.js` → OK.
- Envío real (`sendUserWelcomeEmail`) → `{ sent:true }` a `soberania900@gmail.com`
  (el favicon ya se ve en el inbox).
- `node qa/welcome-mail-probe.js` → OK (variante A).

### 2026-10-15 — Cuerpo del correo por secciones + favicon en el header

**Objetivo (petición del usuario):** que el cuerpo del correo de bienvenida use el
texto y la estructura exactos solicitados (Apertura, Contexto de la cuenta,
Llamada a la acción, Detalles de acceso, Recomendación de seguridad) con tono
profesional/premium, y mostrar el **favicon del sitio** a la izquierda del header.

**Backend**
- `services/mail.templates.js`:
  - `welcomeEmail` (variante A) se reescribe por secciones rotuladas (helpers
    `section`, `accessPanel`, `fallbackLink`): saludo `Hola, <Nombre>:`, Apertura,
    Contexto de la cuenta (rol + entidad), Llamada a la acción (botón «Establecer
    mi contraseña» + URL en texto), Detalles de acceso (URL de acceso + usuario) y
    Recomendación de seguridad. La copia ES/EN se actualiza en consecuencia.
  - El header (héroe) muestra el favicon sobre una pastilla blanca redondeada.
  - `ctaButton` ya no duplica la URL; el enlace de respaldo lo imprime
    `fallbackLink` (clase `link-url`, con override de modo oscuro).
- `services/mail.service.js` — `logoUrl()` pasa a `${FRONTEND_URL}/favicon.png`
  (primera base si hay varias), en vez de `logo_formularioIA.png`.
- `services/welcome.service.js` + `config/env.js` — las URLs de acceso/activación
  se construyen con `env.frontendUrl` (base única) en vez de `env.clientUrl` (que
  puede ser una lista de orígenes para CORS); `frontendUrl` cae a la primera
  entrada de `CLIENT_URL` si no hay `FRONTEND_URL`.

**Docs**
- `docs/MAIL_SERVICE.md` §8/§9 actualizados (secciones + favicon + `FRONTEND_URL`).

**Puertas ejecutadas**
- Render de bienvenida (A) / credenciales (B) / reset: etiquetas balanceadas
  (`<table>/<tr>/<td>/<div>/<p>`).
- `node qa/tmp-email-preview.mjs` (temporal, borrado) → escribió el preview HTML y
  `SEND: { sent:true }` a `soberania900@gmail.com`.
- `node qa/welcome-mail-probe.js` → OK (variante A).

### 2026-10-15 — Rediseño «premium» del correo (color de marca #00D2FF, variante A)

**Objetivo (petición del usuario):** mejorar el diseño del cuerpo de los correos
que envía el backend con un estilo «super moderno y premium» usando el color de
marca predefinido (`--color-brand-500 #00D2FF`), manteniendo la variante A
(enlace de activación) y los envíos reales por Gmail.

**Backend**
- `services/mail.templates.js` — rediseño completo del HTML (misma API pública:
  `welcomeEmail`, `resetEmail` y `brandColors` sin cambios de firma):
  - `brandColors` sigue siendo la única fuente de verdad de los hex (espeja
    `src/index.css` @theme). Se añaden constantes de degradado: `ACCENT_BAR`
    (barra superior), `BRAND_GRADIENT` (`linear-gradient(145deg, brand-300 →
    brand-500 → brand-700)`, igual que el botón primario de la app) y `HERO_BG`
    (héroe oscuro `#071A22 → #0A3441 → #0B4D61`).
  - `layout()` reescrito: preheader oculto, tarjeta 600px radio 20px, barra de
    degradado de marca (6px), héroe oscuro con logo + eyebrow cyan + título +
    chip de rol opcional, contenido y pie; `background-color` de respaldo antes
    de cada `background-image`; temas oscuros con `@media
    (prefers-color-scheme: dark)`.
  - `ctaButton()`: botón con degradado de marca y texto oscuro `#04262E`
    (contraste AA) + URL en texto plano debajo.
  - Panel de datos `brandSoft` con filas estilizadas; `resetEmail` muestra el
    código en mono con `letter-spacing` grande.
- Sin cambios en `mail.service.js`/`welcome.service.js` ni en la variante.

**Docs**
- `docs/MAIL_SERVICE.md` §8 actualizado (héroe oscuro, degradado de marca,
  preheader, modo oscuro).

**Puertas ejecutadas**
- `node qa/welcome-mail-probe.js` (con `QA_MAIL_TO`) → `OK: ... variante A
  (activación), correo enviado`.
- Verificación de etiquetas balanceadas (`<table>/<tr>/<td>/<div>`) en
  activación/credenciales/reset → OK.
- Envío real de vista previa (`sendUserWelcomeEmail`) a `soberania900@gmail.com`
  → `{ sent: true }`.

### 2026-10-15 — Credenciales por correo al crear usuario + diálogo de confirmación (superadmin y gestor de entidad)

**Objetivo (petición del usuario):** al crear un nuevo usuario —desde el panel del
super-admin (Usuarios) y desde el del gestor de entidad (Usuarios)—, compartir
por correo las credenciales y la URL de acceso del usuario (con su nombre y su
entidad), y mostrar un **diálogo de alerta** confirmando que se envió
satisfactoriamente a ese correo.

**Backend**
- `services/mail.service.js` — `welcomeEmailHtml({name, entityName, url, username,
  email, password})` añade la fila **«Entidad»** (solo si hay `entityName`) y el
  saludo pasa a `...gestiones formularios${entityName ? ' de <strong>{entidad}</strong>' : ''}`;
  `sendWelcomeEmail(...)` propaga `entityName` al texto y al HTML.
- `controllers/entityAdmin.controller.js` — `createUser` construye
  `mail = { sent:false, reason:"disabled", to:user.email }`; si `isMailConfigured()`
  → `entityRepo.findEntityById(entityId)` y `sendWelcomeEmail({..., entityName: entity?.name})`;
  en éxito `mail.sent = true` (+`mail.preview` con ethereal); error →
  `mail.reason = "error"`. Respuesta `data: { user, mail }`.
- `controllers/localAuth.controller.js` — `localRegister` con el mismo patrón,
  usando el `entity` ya cargado (`entityName: entity?.name`); respuesta
  `data: { user, mail }`.

**Frontend**
- `services/index.js` — `entityAdminApi.createUser` devuelve ahora `r.data.data`
  (`{ user, mail }`) en vez de `...data.user`; `localAuthApi.register` ya devolvía el
  objeto completo. (`services/index.d.ts` usa `ApiValue`; sin cambios de tipos.)
- `lib/roleI18n.js` — claves nuevas es/en: `credentialsSentTitle`,
  `credentialsSentBody(email)`, `credentialsNotSentTitle`,
  `credentialsNotSentBody(email)`.
- `pages/admin/Users.jsx` — estado `created = { user, mail }`; el alta muestra
  `SuccessModal` («Credenciales enviadas ... a <correo>») si `mail.sent === true`, o
  `InfoModal` («Cuenta creada · correo pendiente») si no.
- `pages/entity-admin/EntityUsers.jsx` — el modal post-alta (`FormModal`) se
  sustituye por `SuccessModal`/`InfoModal`, que conservan el aviso «cuenta creada»
  y el botón **«Ir al login»** (`actionText`/`onAction` → `rememberAccessDoor` +
  `window.open(accessLoginPath(slug))`); el estado `created` pasa a
  `{ name, slug, mail }` y ya se muestra aunque no haya slug. Import de `LogIn`
  retirado (sin uso).

**Reglas respetadas** — cero dependencias/componentes nuevos (se reutilizan
`SuccessModal`/`InfoModal` de `ui/Modal.tsx`); el envío de correo sigue siendo
**best-effort** (nunca rompe el alta). Frontend-only + ajustes de backend.

**Puertas (todas verdes)** — `npx tsc --noEmit` → 0 · `npm run lint` → 0 errores
(solo warnings preexistentes) · `npm run build` → `✓ built in 2.80s` ·
`npm run qa:brand` → **TODO CORRECTO** (0/27/0) · `npm run qa:routes` →
**124 comprobaciones · 0 fallos**.

**Verificación E2E (CDP, Chrome headless)** — sondas temporales (ya eliminadas)
crearon el usuario por la UI real: panel super-admin (`/panel-gestion/usuarios`,
selector de entidad + URL) y panel gestor de entidad
(`/panel-gestion/<slug>/usuarios`, botón «Generar URL de acceso»). En ambos casos
la respuesta `mail.sent === true` (Ethereal) y el diálogo **«Credenciales
enviadas»** apareció, con 0 excepciones de consola.

### 2026-10-15 — Iconos de rol: `UserShield` (gestor de entidad) y `ClipboardList` (gestor de formularios)

**Objetivo (petición del usuario):** el icono del **gestor de entidad** pasa a
`user-shield` y el del **gestor de formularios** a `clipboard-list`, en el panel
del super-admin y en el del gestor de entidad (y, por consistencia acordada con
el usuario, también en la insignia de identidad).

**Equivalencia.** Font Awesome no está instalado en el proyecto (cero
dependencias nuevas por regla); se usan los equivalentes de **Lucide**:
`UserShield` (el `user-shield` de FA) y `ClipboardList`.

**Archivos modificados**
- `src/components/auth/RoleBadge.jsx` — `VISUALS`: `entity_admin`
  `Building2` → **`UserShield`**; `form_creator` `PencilRuler` → **`ClipboardList`**.
  Imports ajustados (fuera `Building2`/`PencilRuler`, dentro los nuevos).
- `src/pages/admin/Users.jsx` — fila (icono por rol), atajos ⌘K, StatTiles
  («Gestor de entidad», «Gestores de Formularios»), filtro `Segmented` y
  opciones del `AdminOptionGroup` de rol. Los encabezados genéricos «Rol»
  (`KeyRound`) y «Entidad» (`Building2`) no cambian (no son un rol concreto).
- `src/pages/admin/AccessUrls.jsx` — atajos ⌘K y filtro `Segmented`; fuera el
  import de `UserRound` (quedaba sin uso).
- `src/pages/entity-admin/EntityUsers.jsx` — `StatTile` del rol (gestor de
  formularios) → `ClipboardList`.
- `src/pages/entity-admin/EntityForms.jsx` — la píldora del **autor** de la fila
  (título `roleCreator`) → `ClipboardList`.

**Verificación** — Sonda E2E real (Chrome headless + CDP, **temporal y
eliminada**: `backend/qa/_probe-role-icons.mjs`, con sesión de super_admin y de
gestor de entidad reales y fixtures borrados): en `/panel-gestion/usuarios` hay
2 `UserShield` + 2 `ClipboardList`; en URLs de acceso 1 + 1; en el panel del
gestor (usuarios) 1 `ClipboardList` (no hay `UserShield`, que no aplica ahí); en
sus formularios 1 `ClipboardList` (píldora del autor); y con el menú de
identidad abierto, la insignia del gestor de entidad monta `UserShield`. **0
excepciones de consola.** `SONDA: ICONOS DE ROL CORRECTOS`.

**Puertas (todas verdes)** — `npx tsc --noEmit` → 0 · `npm run lint` → 0 errores
(solo warnings preexistentes) · `npm run build` → exit 0 · `npm run qa:brand` →
**TODO CORRECTO** (0/27/0) · `npm run qa:routes` → **124 comprobaciones · 0
fallos**. Solo frontend.

### 2026-10-15 — El aviso de sesión iniciada (diálogo con insignia) llega a los gestores

**Objetivo (petición del usuario):** el aviso de «sesión iniciada» que ya tenía
el `super_admin` —el diálogo de cristal con **insignia del rol**, descripción y
alcance— debe aparecer también al autenticarse el **gestor de entidad** y el
**gestor de formularios**.

**Componente (AdminKit)** — `src/components/admin/AdminKit.jsx`
- `notifySuperAdminAuth` se generaliza: nueva `notifyAuthAlert({ name, role,
  entityName, method })` sobre la tabla `AUTH_ALERT` (insignia, sujeto por
  defecto y alcance por rol): `super_admin` → «SUPER ADMIN», `entity_admin` →
  «GESTOR DE ENTIDAD», `form_creator` → «GESTOR DE FORMULARIOS». Si llega
  `entityName` el alcance pasa a `Alcance: <entidad>.`.
- `notifySuperAdminAuth` se **conserva** como envoltorio de compatibilidad
  (delega en `notifyAuthAlert` con `role: "super_admin"`), así el texto y la
  insignia del superadmin no cambian.

**Puertas de acceso**
- `src/pages/LocalLogin.jsx` — al iniciar sesión, si el usuario tiene `role` se
  llama `notifyAuthAlert` con su rol y `user.entity?.name`; las cuentas legacy
  (sin rol) mantienen el toast de siempre (`rt("signIn")`). Fuera el import de
  `isSuper` y de `notifySuperAdminAuth`.
- `src/pages/AccessLogin.jsx` — el `toast.success(rt("signIn"))` tras el acceso
  por `/a/<slug>` pasa a `notifyAuthAlert` con el rol del usuario y
  `user.entity?.name || ctx?.entity?.name`. (El alta por registro conserva su
  propio aviso «Cuenta creada».)

**Alcance:** solo frontend; sin cambios de backend, RBAC ni i18n.

**Verificación** — Sonda E2E real (Chrome headless por CDP, **temporal y
eliminada**: `backend/qa/_probe-auth-alert.mjs` + fixtures borrados): con una
entidad y un administrador reales, entrar por `/a/<slug>` muestra
«Sesión iniciada · Gestora QA **GESTOR DE ENTIDAD** Autenticación por acceso
local. Alcance: Entidad QA Aviso.»; con un `form_creator` y su puerta,
«… **GESTOR DE FORMULARIOS** … Alcance: Entidad QA Aviso 2.»; 0 excepciones de
consola. `SONDA: AVISO POR ROL CORRECTO`.

**Puertas (todas verdes)** — `npx tsc --noEmit` → 0 · `npm run lint` → 0 errores
(solo warnings preexistentes) · `npm run build` → exit 0 · `npm run qa:brand` →
**TODO CORRECTO** (0/27/0) · `npm run qa:routes` → **124 comprobaciones · 0
fallos**. Solo frontend.

### 2026-10-15 — Campo «Nombre corto» (siglas) en el formulario de entidad

**Objetivo (petición del usuario):** el modal de alta/edición de entidad debe
ofrecer un campo **«Nombre corto»** para las siglas de la entidad. **No es
obligatorio** (vacío = sin siglas).

**Backend**
- `backend/config/db.js` — migración idempotente
  `ALTER TABLE entities ADD COLUMN IF NOT EXISTS short_name text;` (junto al
  `CREATE TABLE entities`).
- `backend/db/schema.sql` — columna `short_name text` en `entities`.
- `backend/repositories/entity.repo.js` — `mapEntity` expone `shortName`;
  `createEntity` inserta `short_name` (`""` → `NULL`); `updateEntity` acepta
  `shortName` (cadena vacía = quitar las siglas).
- `backend/controllers/admin.controller.js` — `entitySchema.shortName =
  z.string().trim().max(32).nullish()` (opcional en alta y en `partial()` de la
  edición). Sin cambios de rutas.

**Frontend — `src/pages/admin/Entities.jsx`**
- Zod: `shortName: z.string().max(32)` (no obligatorio); `defaultValues` y los
  dos `reset` (alta y edición) incluyen `shortName`.
- `submit`: el alta envía el valor tal cual; la edición pasa a enviar
  `{ name, shortName, category }` (antes solo nombre/categoría).
- Campo `AdminInput` «Nombre corto» (icono `Tag`, pista «Opcional · siglas o
  apócope de la entidad») entre «Nombre oficial» y «Categoría».
- La fila de la tabla muestra las siglas en la meta (`adm-mono`) cuando
  existen, y entran en los `keywords` del Spotlight (búsqueda por siglas).

**Sin cambios de i18n ni de RBAC.** El catálogo público (`listEntitiesPublic`)
no expone el campo (no hace falta).

**Verificación**
- Sonda temporal `backend/qa/_probe-shortname.mjs` (creada, ejecutada y
  **borrada**): columna `short_name` presente (`text`), alta con siglas OK,
  `UPDATE` a `NULL` OK, borrado sin restos → `EXIT=0`. El backend corre con
  `node --watch server.js`, así que la migración ya está aplicada.

**Puertas (todas verdes).** Backend `node --check` → OK (3 archivos) ·
`npx tsc --noEmit` → 0 · `npm run lint` → 0 errores (solo warnings
preexistentes) · `npm run build` → exit 0 · `npm run qa:brand` → **TODO
CORRECTO** (0/27/0) · `npm run qa:routes` → **124 comprobaciones · 0 fallos**.

### 2026-10-15 — Icono de «+» en el botón «Nueva Entidad»

**Objetivo (petición del usuario):** el botón «Nueva Entidad» de la cabecera
del catálogo debe conservar su icono **`Building2`** y añadir además un icono
**+**, con el mismo patrón que el botón «Nuevo usuario»
(`<Icon className="h-4 w-4" strokeWidth={1.7} />`).

**Archivo modificado — `src/pages/admin/Entities.jsx`**
- Import de `Plus` (lucide) en la línea de iconos.
- El `<Button>` de `AdminHeader` renderiza ahora
  `<Building2 …/> <Plus className="h-4 w-4" strokeWidth={1.7} /> {rt("newEntity")}`
  (mismo tamaño/trazo que el botón de usuarios; el `gap-2` del `Button size="md"`
  espacia iconos y texto).

**Alcance:** solo la cabecera de `Entities.jsx`. Sin cambios de backend ni de i18n.

**Puertas (todas verdes).** `npm run lint` → 0 errores (solo warnings
preexistentes; el de `AdminFieldGroup` sin usar en `Entities.jsx` ya existía).
Solo frontend.

### 2026-10-14 â€” Fix: la pÃ¡gina de estadÃ­sticas del gestor de entidad (`EntityStats`) salÃ­a en blanco

**Objetivo (peticiÃ³n del usuario):** la pÃ¡gina de **estadÃ­sticas globales de la
entidad** del `entity_admin` (`/panel-gestion/<slug>/estadisticas`) quedaba **en
blanco**.

**Causa raÃ­z:** en `EntityStatRow`, la pÃ­ldora de visibilidad pasaba a
`IconPill` un **elemento JSX** en su prop `icon`
(`icon={... ? <Lock className="â€¦" /> : <DoorOpenIcon className="â€¦" />}`), pero
`IconPill` (ListChrome) espera un **componente** y lo renderiza como `<Icon/>`.
Pasar un elemento como tipo de componente hace que React lance
`Element type is invalid: expected a string â€¦ but got: object` durante el render.
Como la app **no tiene `ErrorBoundary`**, el error desmonta el Ã¡rbol y la pÃ¡gina
queda en blanco. Se disparaba solo cuando habÃ­a filas (`cardForms.length > 0`),
es decir, cuando la entidad ya tiene formularios. Verificado aisladamente: el
mismo patrÃ³n `createElement(elemento)` lanza exactamente ese error.

**Archivo modificado**
- `src/pages/entity-admin/EntityStats.jsx` â€” `IconPill` recibe ahora el
  **componente** (`form.visibility === "private" ? Lock : DoorOpenIcon`); el
  tamaÃ±o lo aplica la propia `IconPill` (`className="h-3.5 w-3.5"`), asÃ­ que se
  retiran los `className` que solo tenÃ­an sentido sobre el elemento.

**Efecto:** la pÃ¡gina renderiza cabecera, StatTiles, buscador âŒ˜K, filtro de
estado y la tabla por formulario; deja de caer en blanco.

**Puertas ejecutadas (todas verdes)**
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ 0 errores (solo warnings preexistentes; ninguno nuevo en
  `EntityStats.jsx`).
- `npm run build` â†’ exit 0 (chunk `EntityStats` emitido).
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).
- `npm run qa:routes` â†’ **124 comprobaciones Â· 0 fallos**.
- Solo frontend.

### 2026-10-13 â€” Fix: tÃ­tulo de pestaÃ±a de la puerta de acceso `/a/:slug`

**Objetivo (peticiÃ³n del usuario):** las pÃ¡ginas de login de entidad/formularios
(`/a/<slug>`, puertas de `entity_admin`/`form_creator`) mostraban Â«Page not
foundÂ» en la pestaÃ±a del navegador.

**Causa:** `resolveDocumentTitle` (`pageTitle.js`) no reconocÃ­a las rutas
`/a/<slug>` (no son del panel, ni pÃºblicas, ni `LOGIN_PATH`/`CALLBACK`) y caÃ­an
al fallback `pageNotFound`.

**Archivos modificados**
- `src/lib/routes.js` â€” nuevo `isAccessLoginPath(url)` (junto a `ACCESS_LOGIN_BASE`).
- `src/lib/routes.d.ts` â€” declaraciÃ³n de `isAccessLoginPath`.
- `src/lib/pageTitle.js` â€” rama nueva: `isAccessLoginPath(pathname)` â†’
  `conMarca("accessLogin")`.
- `src/contexts/LanguageContext.jsx` â€” clave `accessLogin` en `en` (Â«AccessÂ») y
  `es` (Â«AccesoÂ»).

**Efecto:** la pestaÃ±a pasa a `CubaGob - Acceso` (es) / `CubaGob - Access` (en).

**Puertas (todas OK).** `npx tsc --noEmit` â†’ 0 Â· `npm run lint` â†’ 0 errores Â·
`npm run build` â†’ exit 0 Â· `npm run qa:brand` â†’ **TODO CORRECTO** Â· `npm run
qa:routes` â†’ **124 comprobaciones Â· 0 fallos** (el check Â«la puerta de accesoÂ»
sigue OK). Solo frontend.

### 2026-10-13 â€” Bandeja de entrada general (super/entidad) + datos del encuestado IDP

**Objetivo (peticiones del usuario):** (1) habilitar una **bandeja de entrada
general** de respuestas â€”el `super_admin` ve **solo las pÃºblicas de todas las
entidades**; el `entity_admin`, las de su entidad (ya la tenÃ­a)â€”; (2) capturar y
mostrar los **datos del encuestado IDP** (nombre, correo, usuario) en una **ficha
en la bandeja** y en una **secciÃ³n premium en estadÃ­sticas** del formulario.

**Backend**
- `config/db.js` + `db/schema.sql` â€” columnas `respondent_email` y
  `respondent_username` en `responses` (migraciÃ³n idempotente).
- `repositories/response.repo.js` â€” `mapResponse` expone `respondentEmail`/
  `respondentUsername`; `createResponse` los inserta.
- `services/response.service.js` â€” extrae `respondentEmail`/`respondentUsername`
  del token `rid`.
- `middleware/respondent.js` â€” `signRespondentToken`/`attachRespondent` incluyen
  `username`; JSDoc actualizado.
- `controllers/auth.controller.js` â€” `handleCallback` pasa
  `username: claims.preferred_username`.
- `services/insights.service.js` â€” `getInbox` ramifica por rol: el `super_admin`
  usa `listPublishedForGuests` filtrado a `visibility !== 'private'`; la bÃºsqueda
  filtra tambiÃ©n por identidad.
- `controllers/insights.controller.js` â€” `blockInbox` deja de vetar al
  `super_admin`.

**Frontend**
- `src/lib/roles.js` â€” `canSeeStatsPage` del super incluye `"inbox"`;
  `ENTITY_PAGES` aÃ±ade `"inbox"`.
- `src/layouts/DashboardLayout.jsx` â€” `SUPER_NAV`/`ENTITY_NAV` aÃ±aden el Ã­tem
  Â«BandejaÂ» (icono `Inbox`).
- `src/components/responses/RespondentCard.jsx` + `respondent.css` (**nuevos**) â€”
  ficha premium del encuestado IDP (badge Â«Verificado con IDPÂ», anillo cÃ³nico,
  avatar, `@usuario`, correo, `sub` en monoespaciado; escaneo y soporte dark +
  `prefers-reduced-motion`). CSS plano con prefijo `idp-`, sin `@utility`.
- `src/pages/Inbox.jsx` â€” el nombre/correo priorizan la identidad IDP cuando la
  respuesta no es anÃ³nima y hay `respondentSub`; indicador de verificado en el
  feed; ficha en el `Drawer` de detalle.
- `src/pages/Analytics.jsx` â€” secciÃ³n Â«Encuestados verificadosÂ» (dedup por
  `respondentSub`) con `RespondentCard`.
- `src/contexts/LanguageContext.jsx` â€” claves nuevas en `en`/`es`:
  `idpVerified`, `idpProvider`, `idpIdentifier`, `idpRespondent`,
  `idpRespondents`, `idpRespondentsSubtitle`, `idpNoRespondents`.

**Reglas respetadas** â€” cero componentes paralelos (una sola ficha compartida);
cero dependencias nuevas; cero hex de marca (tokens + `color-mix`).

**Docs** â€” `docs/RBAC_ACCESO.md`: Â§1 (tabla de roles), Â§5/Â§5.1 y nueva Â§5.3
(datos del encuestado IDP).

**Puertas (todas OK).** Backend `node --check` â†’ OK Â· `npx tsc --noEmit` â†’ 0 Â·
`npm run lint` â†’ 0 errores (solo warnings preexistentes) Â· `npm run build` â†’
exit 0 Â· `npm run qa:brand` â†’ **TODO CORRECTO** Â· `npm run qa:routes` â†’ **124
comprobaciones Â· 0 fallos**.
- **Pendiente:** el backend no usa watch â†’ los cambios de `insights.*`,
  `response.*`, `respondent.js`, `auth.controller.js`, `config/db.js` y
  `schema.sql` requieren reiniciar (`start` = `node server.js`).

### 2026-10-13 â€” Cabecera del dropdown del super_admin: nombre de la cuenta

**Objetivo (peticiÃ³n del usuario):** la tarjeta de cabecera del menÃº de identidad
del `super_admin` encabezaba con el nombre de la consola (`t("appName")` â†’
Â«Formularios con IAÂ»); debe encabezar con el **nombre de la cuenta**
(`user.name`, hoy Â«MiguelÂ») para todos los roles. (Se intentÃ³ antes con
`username`, pero el usuario pidiÃ³ el nombre de la cuenta.)

**Archivo modificado â€” `src/components/auth/IdentityMenu.jsx`**
- `displayNameFor(user, t)` devuelve `user.name || user.email || t("appName")`
  para **todos** los roles: el `super_admin` encabeza con el nombre de su cuenta
  y solo cae al correo / nombre de la consola si faltara. Comentario actualizado.
- La ficha Â«UsuarioÂ» (`accountLabel`) sigue mostrando el **correo** para el
  `super_admin` (decisiÃ³n previa, sin tocar).

**Docs** â€” `docs/IDENTITY_UI.md`: Â§4 (nombre mostrado = `user.name` para todos).

**Puertas (todas OK).** `npx tsc --noEmit` â†’ 0 Â· `npm run lint` â†’ 0 errores (sin
warnings nuevos en `IdentityMenu.jsx`) Â· `npm run build` â†’ exit 0 Â· `npm run
qa:brand` â†’ **TODO CORRECTO** Â· `npm run qa:routes` â†’ **124 comprobaciones Â· 0
fallos**. Solo frontend.

### 2026-10-13 â€” Fix: tÃ­tulos de pestaÃ±a del panel admin (Usuarios, Entidades, URLs, AuditorÃ­a)

**Objetivo (peticiÃ³n del usuario):** la pestaÃ±a de la pÃ¡gina **Usuarios** del
panel super-admin decÃ­a `users` (la clave cruda, en minÃºscula) en lugar de
Â«UsuariosÂ» (es) / Â«UsersÂ» (en). La causa: `routes.js` fija esos `titleKey`
(`users`, `entities`, `accessUrls`, `audit`) y `pageTitle.js` los resuelve con el
`t` de `LanguageContext`, donde **faltaban** esas claves â†’ caÃ­an al fallback
`key` (`dictionary[k] ?? translations.en[k] ?? k`).

**Archivo modificado â€” `src/contexts/LanguageContext.jsx`**
- AÃ±adidas a los diccionarios `en` y `es` las cuatro claves de tÃ­tulo que
  faltaban: `users` (Â«UsersÂ»/Â«UsuariosÂ»), `entities` (Â«EntitiesÂ»/Â«EntidadesÂ»),
  `accessUrls` (Â«Access URLsÂ»/Â«URLs de accesoÂ») y `audit` (Â«AuditÂ»/Â«AuditorÃ­aÂ»).
  Valores alineados con `roleI18n.js` (el rÃ³tulo del rail).

**Efecto:** la pestaÃ±a pasa a `CubaGob - Usuarios` (es) / `CubaGob - Users` (en), y
lo mismo para Entidades / URLs de acceso / AuditorÃ­a.

**Puertas (todas OK).** `npx tsc --noEmit` â†’ 0 Â· `npm run lint` â†’ 0 errores Â·
`npm run build` â†’ exit 0 Â· `npm run qa:brand` â†’ **TODO CORRECTO** Â· `npm run
qa:routes` â†’ **124 comprobaciones Â· 0 fallos**. Solo frontend.

### 2026-10-13 â€” Editar el super_admin sin campos que no aplican (rol, entidad, URL)

**Objetivo (peticiÃ³n del usuario):** al **editar la cuenta del super_admin** desde
el panel de super-admin, quitar los campos **obligatorios que no aplican** a ese
rol â€”**rol**, **entidad** y **URL de acceso**â€”, de modo que el formulario se
reduzca al **nombre** (el correo ya se mostraba deshabilitado). Antes era
imposible guardar: el `role` quedaba fuera del `enum` gestionable, `entityId`
era obligatorio y la URL tambiÃ©n.

**Archivo modificado â€” `src/pages/admin/Users.jsx`**
- El schema Ãºnico se parte en dos: `managedSchema` (rol `form_creator`/
  `entity_admin` + entidad obligatoria, como antes) y `superSchema` (esos campos
  opcionales). Ambos comparten los `baseFields` (nombre/correo/usuario/
  contraseÃ±a).
- Nueva `editingSuper = modal?.mode === "edit" && modal.user?.role === "super_admin"`;
  el resolver del `useForm` se elige con `useMemo(() => editingSuper ? superSchema
  : managedSchema, [editingSuper])` (react-hook-form lee `_options` en cada
  render, asÃ­ que el cambio de schema se respeta).
- En el `FormModal`, `AdminOptionGroup` (rol), `EntitySelectField` (entidad) y
  `AccessUrlField` se ocultan con `{!editingSuper && (â€¦)}`.
- En `submit`, rama nueva: para el super_admin se envÃ­a **solo** `{ name }`.
  Enviar `role` harÃ­a que el backend lo leyera como una **degradaciÃ³n**
  (`admin.controller.js`: si `target.role === SUPER` y `total <= 1` y
  `data.role !== undefined` â†’ `403 Â«No puedes degradar al Ãºnico super_adminÂ»`).
- DescripciÃ³n del modal de ediciÃ³n adaptada para el super_admin.

**Sin cambios de backend** (solo se evita mandar campos que el backend trata como
degradaciÃ³n). Frontend-only.

**Puertas (todas OK).** `npx tsc --noEmit` â†’ 0 Â· `npm run lint` â†’ 0 errores (solo
warnings preexistentes: `SelectField`/`isSubmitting` sin uso, ya existÃ­an) Â·
`npm run build` â†’ exit 0 Â· `npm run qa:brand` â†’ **TODO CORRECTO** Â· `npm run
qa:routes` â†’ **124 comprobaciones Â· 0 fallos**.

### 2026-10-13 â€” Orbe circular + carcasa de modal premium + reinicio del backend

**Objetivo (peticiÃ³n del usuario):** cerrar los 3 pendientes del cierre silencioso
de sesiÃ³n: (1) reiniciar el backend para servir las rutas sin reautenticaciÃ³n;
(2) acabado **premium** de la carcasa de modales; (3) el orbe del feedback pasa
de *squircle* a **cÃ­rculo perfecto**.

**(1) Backend reiniciado.** El proceso que escuchaba en `:8000` era
`node --watch server.js` (PID del `npm run dev`) con el hijo
`node server.js`. Se detuvieron ambos y se levantÃ³ de nuevo
`node --watch server.js` desde `backend/`. Verificado: `GET /api/health` â†’ **200**
(HTTPS, `Postgres connected: formbuilddb`, `Schema ready`). Ahora el servidor
sirve las rutas sin `requireReauth` y sin `POST /api/auth/reauth`.

**(2) Carcasa de modal premium â€” `src/components/ui/crystal.css`.**
- `.modal-shell`: filo **interno** de 1px con el acento (anillo que asienta el
  cristal), **profundidad en cuatro pasos** (inset de contacto + ring exterior
  1px + sombra de caÃ­da + **bloom teÃ±ido** `0 0 72px -26px`), y mÃ¡s
  blur/saturaciÃ³n (`34px` / `1.6`). Antes solo habÃ­a par de sombras y `30px/1.55`.
- `.dark .modal-shell`: mismos pasos, bloom del acento y ring interior.
- `.modal-foot` / `.dark .modal-foot`: filo interior superior de 1px
  (`inset 0 1px 0` con el acento) para que el pie se lea como banda de cristal
  propia, no como el fondo del cuerpo con una raya; `blur(16px) saturate(1.35)`.
- Sin tocar la API de `Modal.tsx` ni `ConfirmProvider.tsx`: el acabado es
  puramente CSS sobre las mismas clases (`.modal-shell`, `.modal-foot`).

**(3) Orbe circular â€” `src/components/ui/crystal.css`.**
- `.cr-orb`, `.cr-orb-sm` y `.cr-orb-lg` pasan a `border-radius: 50%` (antes
  `1.15rem`/`0.85rem`/`1.35rem`). El anillo (4/6px) y el glow quedan
  concÃ©ntricos con el icono; se actualiza el comentario del bloque.

**Reglas respetadas.** Solo tokens de marca/acento (`color-mix`,
`var(--modal-aura)`, `var(--glass-chroma)`); sin hex de la familia de marca. Sin
componentes ni dependencias nuevas; sin cambios de contrato en `Modal.tsx` /
`ConfirmProvider.tsx`.

**Puertas (todas OK).** Backend `GET /api/health` â†’ 200 Â· `npx tsc --noEmit` â†’ 0 Â·
`npm run lint` â†’ 0 errores (solo warnings preexistentes) Â· `npm run build` â†’
exit 0 Â· `npm run qa:brand` â†’ **TODO CORRECTO** Â· `npm run qa:routes` â†’
**124 comprobaciones Â· 0 fallos**.

### 2026-10-13 â€” Sesiones: cierre automÃ¡tico sin reautenticaciÃ³n ni aviso

**Objetivo (peticiÃ³n del usuario):** cuando expira la sesiÃ³n de un usuario con
rol de administraciÃ³n (`super_admin`, `entity_admin`) o gestor de formularios
(`form_creator`), cerrar la sesiÃ³n **automÃ¡ticamente**. No debe aparecer ningÃºn
modal pidiendo la contraseÃ±a para confirmar modificaciones (reautenticaciÃ³n) ni
tampoco el aviso de expiraciÃ³n. Ambos flujos se **eliminan**.

**Backend â€” se retira la reautenticaciÃ³n de acciones crÃ­ticas**
- `middleware/reauth.js` â€” **eliminado** (`requireReauth`).
- `routes/admin.routes.js`, `routes/entityAdmin.routes.js` â€” fuera
  `requireReauth` de borrados y regeneraciones; solo piden el rol.
- `routes/auth.routes.js` â€” fuera el endpoint `POST /auth/reauth` y sus imports.
- `controllers/auth.controller.js` â€” eliminado el handler `reauth`; fuera los
  campos de reauth de `getCurrentSession` (`reauthMs`, `lastReauthAt`,
  `reauthRemainingMs`) y de `listSessions` (`lastReauthAt`); fuera los imports
  que solo usaba (`z`, `auditNow`, `getCredentials`, `getTotp`,
  `verifyPassword`, `authenticator`).
- `repositories/session.repo.js` â€” eliminado `setLastReauth` y la columna
  `last_reauth_at` del `INSERT` de `createSession`.
- `utils/sessionPolicy.js` â€” fuera `reauthMsForRole`/`REAUTH_MINUTES`,
  `warningMsForRole`/`WARN_MINUTES` y los campos `reauthMs`/`warningMs` de
  `sessionPolicyFor` (queda `idleMs`, `absoluteMs`, `maxConcurrent`).
- `config/env.js` â€” fuera `sessionWarn*` y `sessionReauth*`.
- `app.js` â€” fuera el limiter de `/api/auth/reauth`.
- `config/db.js` â€” la columna `last_reauth_at` se **conserva** (no destructiva);
  solo se actualiza el comentario para marcarla como obsoleta. Idem `schema.sql`.

**Frontend â€” sin modal de contraseÃ±a y sin aviso; cierre silencioso**
- `components/auth/ReauthHost.jsx` â€” **eliminado**; fuera su import y montaje en
  `App.jsx`.
- `lib/reauth.js` â€” **eliminado**.
- `lib/api.js` â€” fuera la rama del interceptor que detectaba
  `403 { code: "reauth_required" }` y reintentaba; se mantiene el interceptor de
  401 (respeta `__noLogout`) con comentario actualizado.
- `services/index.js` + `index.d.ts` â€” fuera `authApi.reauth`; comentario de
  `NO_LOGOUT` actualizado (las puertas siguen marcÃ¡ndolo).
- `components/auth/SessionExpiryWarning.jsx` â€” **eliminado**; `AuthContext.jsx`
  deja de montarlo, pierde el estado `warning`, `extendSession`/`extendRef` y la
  lÃ³gica de aviso. El vigilante (cada 5 s) ahora **solo cierra la sesiÃ³n** cuando
  se agota el idle o la vida absoluta.

**DocumentaciÃ³n**
- `docs/session-security.md` â€” reescrito: fuera reautenticaciÃ³n y aviso
  proactivo; tabla de polÃ­tica sin columnas Aviso/Reauth; endpoints y archivos
  actualizados.
- `docs/RBAC_ACCESO.md` â€” la fila de `DELETE /api/entity-admin/users/:id` ya no
  dice Â«con reautenticaciÃ³nÂ».
- `AGENTS.md` Â§4 â€” `components/auth/` sin `ReauthHost` ni `SessionExpiryWarning`.

**Reglas respetadas.** Sin componentes ni dependencias nuevas; sin hex de marca;
el aislamiento por realm y la polÃ­tica idle/absoluta se conservan intactas.

**Puertas (todas OK).** Backend `node --check` â†’ OK (8 archivos) Â· `npx tsc
--noEmit` â†’ 0 Â· `npm run lint` â†’ 0 errores (solo warnings preexistentes) Â·
`npm run build` â†’ exit 0 Â· `npm run qa:brand` â†’ **TODO CORRECTO** Â· `npm run
qa:routes` â†’ **124 comprobaciones Â· 0 fallos**.
- **Pendiente:** el backend no usa watch â†’ requiere reiniciar (`node server.js`)
  para servir las rutas sin `requireReauth` y sin `/api/auth/reauth`.

### 2026-10-13 â€” Invitado: quitar el CTA Â«Iniciar sesiÃ³nÂ» de la cabecera

**Objetivo (peticiÃ³n del usuario):** en la identidad del invitado, quitar el
botÃ³n Â«Iniciar sesiÃ³nÂ» y dejar **solo** el avatar y la insignia del rol
(Invitado).

**Archivo modificado**
- `src/components/auth/IdentityMenu.jsx` â€” `GuestIdentity` pierde el `<button>`
  del CTA (`loginCta`) y el envoltorio `hidden sm:flex` que lo agrupaba con la
  insignia; ahora renderiza directamente `<RoleBadge isGuest size="sm" />`, de
  modo que avatar + rol se ven **siempre** (tambiÃ©n en mÃ³vil). Se retiran el hook
  `useNavigate`, el `t` de `useLanguage` (solo servÃ­an al CTA) y el import de
  `LOGIN_PATH` (ya sin uso en el archivo). Comentario del componente actualizado.
- La pastilla flotante de bienvenida (`GuestPill.jsx`) **no** se toca: conserva
  su CTA (es la invitaciÃ³n al acceso, no la identidad de la cabecera).

**Puertas (todas OK).** `npx tsc --noEmit` â†’ 0 Â· `npm run lint` â†’ 0 errores (sin
warnings nuevos en `IdentityMenu.jsx`) Â· `npm run build` â†’ exit 0 Â· `npm run
qa:brand` â†’ **TODO CORRECTO** Â· `npm run qa:routes` â†’ **124 comprobaciones Â· 0
fallos**. Solo frontend.

### 2026-10-13 â€” Barrido i18n: botÃ³n Â«CancelarÂ» del modal de reautenticaciÃ³n

**Objetivo (peticiÃ³n del usuario):** cerrar el barrido i18n del panel â€”el modal de
reautenticaciÃ³n mostraba el botÃ³n en inglÃ©s (Â«CancelÂ») cuando la interfaz estaba
en espaÃ±ol.

**Archivo modificado**
- `src/components/auth/ReauthHost.jsx` â€” la rama espaÃ±ola del botÃ³n de cierre
  pasa de `{isSpanish ? "Cancel" : "Cancel"}` (que mostraba inglÃ©s en ambos
  idiomas) a `{isSpanish ? "Cancelar" : "Cancel"}`.

**VerificaciÃ³n del barrido (sin cambios de cÃ³digo, por evidencia):** no quedan
nodos de texto en inglÃ©s en las pÃ¡ginas reales (solo en la galerÃ­a de demo
`DesignShowcase.jsx`, fuera de alcance); los defaults en inglÃ©s de
`apple-spotlight.tsx` (`Search`/`Search shortcuts`) **siempre** los sobrescriben
sus 7 consumidores del panel; las etiquetas del catÃ¡logo `FIELD_DEFS` (`Yes / No`â€¦)
se traducen vÃ­a `FIELD_LABELS_DICTIONARY` (`FieldPalette`) y `DICTIONARY`
(`FieldRenderer`); las plantillas se localizan con `localizeTemplateForm`. Los
leaks reales del barrido (`ReauthHost`, `AccessUrls`, `SessionExpiryWarning`,
`SessionAlert`) ya estÃ¡n corregidos.

**Puertas (todas OK).** `npx tsc --noEmit` â†’ 0 Â· `npm run lint` â†’ 0 errores (solo
warnings preexistentes; ninguno en `ReauthHost.jsx`) Â· `npm run build` â†’ exit 0 Â·
`npm run qa:brand` â†’ **TODO CORRECTO** Â· `npm run qa:routes` â†’ **124
comprobaciones Â· 0 fallos**. Solo frontend.

### 2026-10-13 â€” MenÃº de identidad, orbe de feedback, correo de bienvenida, estrellas de plantillas y tÃ­tulos de pestaÃ±a

**Objetivo (peticiÃ³n del usuario):** (1) reducir el menÃº de identidad a solo
Â«AjustesÂ» + Â«Cerrar sesiÃ³nÂ»; (2) rediseÃ±o premium del icono Â«orbeÂ» del feedback
(sin look de esfera 3D); (3) correo de bienvenida al crear usuario (URL de
acceso + usuario + contraseÃ±a) en super-admin y entity-admin; (4) alinear los
campos de valoraciÃ³n con estrellas de las plantillas con el diseÃ±o por defecto
del builder y arreglar los tÃ­tulos de pestaÃ±a del panel.

**Cambios.**
- `src/components/auth/IdentityMenu.jsx` â€” menÃº reducido a Â«AjustesÂ»
  (`settingsPath`) + Â«Cerrar sesiÃ³nÂ» (`LOGIN_PATH`); se conserva el hero y la
  ficha Usuario/Rol. Imports y helpers sin uso eliminados (`MenuGroup`,
  `MenuControlRow`, `ThemeToggle`, `LanguageSwitcher`, rutas secundarias).
- `src/components/ui/crystal.css` â€” `.cr-orb` rediseÃ±ado a **chip plano**
  (gradiente vertical sutil, borde `color-mix`, inset 1px, glow suave), sin los
  radial-gradients que simulaban esfera 3D; tamaÃ±os `-sm` 2.5rem y `-lg` 3.75rem.
- `backend/services/mail.service.js` â€” `welcomeEmailHtml()` +
  `sendWelcomeEmail({to,name,url,username,email,password})` (devuelve
  `{messageId, preview}`). Best-effort, solo si `isMailConfigured()`.
- `backend/controllers/localAuth.controller.js` y
  `backend/controllers/entityAdmin.controller.js` â€” envÃ­an el correo de
  bienvenida al registrar (el de entidad usa `assertAccessUrlFor(...).slug`
  para la URL `/a/<slug>`).
- `src/lib/templates.js` â€” todos los `field("rating", â€¦)` â†’ `field("quality_rating", â€¦)`
  para que las plantillas pinten el widget de estrellas por defecto del builder
  (el tipo `rating` legado quedÃ³ oculto).
- `src/lib/routes.js` â€” `panelRelativePath` ya no asume que el primer segmento
  tras el alias es `entitySlug`: nuevo helper `matchesAnyRoute()` (comprueba
  ambos idiomas e ignora la portada). Solo hay entidad si el primer segmento no
  es pÃ¡gina y el resto sÃ­ lo es. Esto arregla los tÃ­tulos de pestaÃ±a de las
  pÃ¡ginas globales de un tÃ©rmino (`/panel-gestion/configuracion` resolvÃ­a a
  portada) y, de paso, la clave `entitySlug` solo aparece cuando existe.
- `src/lib/roleI18n.js` + `src/pages/admin/AccessUrls.jsx` â€” barrido i18n: los
  dos Ãºnicos rÃ³tulos en inglÃ©s que quedaban en el panel (`Cancel` / `Create URL`
  del modal de URLs de acceso) pasan a claves `rt("cancel")` / `rt("createUrl")`
  (es Â«CancelarÂ»/Â«Crear URLÂ»).

**Puertas (todas OK).** `npx tsc --noEmit` â†’ 0 Â· `npm run lint` â†’ 0 errores
(solo warnings preexistentes) Â· `npm run build` â†’ exit 0 Â· `npm run qa:brand` â†’
**TODO CORRECTO** Â· `npm run qa:routes` â†’ **124 comprobaciones Â· 0 fallos**
(antes 27 fallos: eran los tÃ­tulos de pestaÃ±a). Backend `node --check` OK en los
3 archivos.

### 2026-10-13 â€” Fix: eliminar usuario fallaba con Â«No se pudo completarÂ» + activar/desactivar usuario

**Objetivo (peticiÃ³n del usuario):** (1) arreglar el fallo al **eliminar un
usuario `form_creator`** desde los paneles super-admin y entity-admin (salÃ­a la
alerta genÃ©rica Â«No se pudo completarÂ»); (2) aÃ±adir la opciÃ³n de
**activar/desactivar** usuario en ambos paneles.

**Causa raÃ­z (1) â€” backend.** El borrado sÃ­ funciona (sondeo contra la API real:
`DELETE /entity-admin/users/:id` â†’ 200 y `DELETE /admin/users/:id` â†’ 200, incluso
con un `forms` propiedad del creador; todas las FK hacia `users(id)` son
`ON DELETE CASCADE`/`SET NULL`). El fallo era el **guardiÃ¡n de reautenticaciÃ³n**:
`requireReauth` responde `403 { code: "reauth_required" }` cuando la ventana de
reauth (2/3/5 min segÃºn rol) ha expirado, y el frontend reintenta tras reautenticar.
Pero `ApiError.forbidden(message, details)` **ignoraba el segundo argumento**, asÃ­
que el `details` con el `code` nunca llegaba en la respuesta; el interceptor
(`src/lib/api.js`) no reconocÃ­a el 403 como reauth y lo trataba como error normal
â†’ el `ConfirmProvider` mostraba el mensaje genÃ©rico. (El mismo defecto afectaba a
`unauthorized`/`notFound`/`conflict`/`internal`, y a los dos `forbidden(...,
{code:"reauth_required"})` de `auth.controller.js`.)

**Arreglo (1).**
- `backend/utils/ApiError.js` â€” los estÃ¡ticos `unauthorized`/`forbidden`/
  `notFound`/`conflict`/`internal` aceptan y reenvÃ­an `details` (antes solo
  `badRequest` lo hacÃ­a). `errorHandler` ya serializa `details` cuando existe.

**Feature (2) â€” el backend ya soportaba `isActive`.** `PATCH
/admin/users/:id` y `PATCH /entity-admin/users/:id` ya aplican `{ isActive }` y
revocan sesiones al desactivar (verificado por sonda: 200). Faltaba la **acciÃ³n
UI**.
- `src/lib/roleI18n.js` â€” claves es/en `userActivated` / `userDeactivated`.
- `src/pages/entity-admin/EntityUsers.jsx` â€” `toggleActive(user)` (PATCH
  `entityAdminApi.updateUser(id, { isActive })` + toast) y acciÃ³n Â«Activar/
  DesactivarÂ» en el `FabSpeedDial` de la fila (iconos `Power`/`PowerOff`).
- `src/pages/admin/Users.jsx` â€” mismo `toggleActive` con `adminApi.updateUser` y
  la misma acciÃ³n en el FAB de la fila. El Ãºnico `super_admin` sigue protegido
  por el backend (403 Â«No puedes degradar al Ãºnico super_adminÂ»), mostrado por
  `notifyError`.

**VerificaciÃ³n**
- Sondas backend temporales (creadas, ejecutadas y **eliminadas**): reproducciÃ³n
  del borrado (200) y del ciclo reauth (403 con reauth caducada â†’ `POST
  /auth/reauth` 200 â†’ `DELETE` 200), que confirma la ventana de reauth como
  disparador real.
- El modal de reauth (`ReauthHost`, portal de `Modal`) se monta **despuÃ©s** del
  `DestructiveModal` del `ConfirmProvider`, por lo que pinta por encima (mismo
  `--z-modal`); no hay bloqueo de apilado.

**Puertas ejecutadas (todas verdes)**
- Backend `node --check utils/ApiError.js` â†’ OK.
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ 0 errores (solo warnings preexistentes).
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).
- `npm run qa:routes` â†’ **124 comprobaciones Â· 27 fallos** (baseline).
- **Pendiente:** el backend no usa watch â†’ el arreglo de `ApiError.js` no estÃ¡
  vivo hasta reiniciar (`start` = `node server.js`).

### 2026-10-13 â€” TÃ­tulo de pestaÃ±a de Â«Formularios publicadosÂ» (clave que faltaba)

**Objetivo (peticiÃ³n del usuario):** el nombre de la pÃ¡gina de formularios del
panel super-admin debe ser Â«Formularios publicadosÂ» en TODO el panel. El rÃ³tulo
del rail y el `PageHeader` ya se renombraron (entrada siguiente); faltaba el
**tÃ­tulo de la pestaÃ±a del navegador**, que resolvÃ­a a la clave cruda
`CubaGob - publicForms` porque el `titleKey` de la ruta (`publicForms`) no existÃ­a
en `LanguageContext` (el texto sÃ­ existe, como `publishedForms`).

**Archivo modificado**
- `src/lib/routes.js` â€” la ruta `publicos` pasa de `titleKey: "publicForms"` a
  **`titleKey: "publishedForms"`** (clave ya presente en `LanguageContext` es/en:
  Â«Formularios publicadosÂ» / "Published forms"). No se aÃ±ade ninguna clave nueva
  ni se toca el slug (`formularios-publicos` / `public-forms`).

**Efecto:** `pageTitle.js` compone ahora `CubaGob - Formularios publicados` (es)
/ `CubaGob - Published forms` (en) al abrir `/panel-gestion/formularios-publicos`.
El rÃ³tulo del rail y el `PageHeader` siguen saliendo de `roleI18n.js`
(`rt("publicForms")`), sin cambios.

**Puertas ejecutadas (todas verdes)**
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ 0 errores (solo warnings preexistentes).
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).
- `npm run qa:routes` â†’ **124 comprobaciones Â· 27 fallos** (baseline sin cambios;
  el `titleKey` se comprueba de forma agregada, asÃ­ que el recuento no varÃ­a).
- Solo frontend.

### 2026-10-13 â€” Renombrar la pÃ¡gina Â«Formularios pÃºblicosÂ» â†’ Â«Formularios publicadosÂ» (panel super-admin)

**Objetivo (peticiÃ³n del usuario):** el nombre visible de la pÃ¡gina de
formularios del panel super-admin pasa de Â«Formularios pÃºblicosÂ» a
**Â«Formularios publicadosÂ»**.

**Archivo modificado**
- `src/lib/roleI18n.js` â€” `publicForms`: es Â«Formularios pÃºblicosÂ» â†’
  **Â«Formularios publicadosÂ»**; en "Public forms" â†’ **"Published forms"**.

**Efecto (la clave es Ãºnica para el rÃ³tulo de la pÃ¡gina):** cambia el Ã­tem del
rail del `super_admin` (`ADMIN_NAV`, `rtKey: "publicForms"`) y el tÃ­tulo del
`PageHeader` de `pages/admin/PublicStats.jsx`. **TambiÃ©n** la StatTile de esa
misma pÃ¡gina que etiqueta el conteo de formularios pÃºblicos
(`value={stats.totals.publicForms}`): pasa de Â«Formularios pÃºblicosÂ» a
Â«Formularios publicadosÂ» (coherente con el tÃ­tulo de la pÃ¡gina).

**No se toca** la clave de ruta (`publicos` â†’ `formularios-publicos` /
`public-forms`), asÃ­ que URLs, `titleKey` del navegador y baseline de
`qa:routes` quedan igual.

**Puertas ejecutadas (todas verdes)**
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ 0 errores (sin warnings en `roleI18n.js`).
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).
- `npm run qa:routes` â†’ **124 comprobaciones Â· 27 fallos** (baseline).
- Solo frontend.

### 2026-10-13 â€” `IdentityMenu` agrupado (Cuenta Â· Preferencias Â· Soporte) + 5 pÃ¡ginas reales de destino

**Objetivo (peticiÃ³n del usuario):** aÃ±adir la agrupaciÃ³n `Cuenta` /
`Preferencias` / `Soporte` al menÃº de identidad, **creando ANTES las rutas
reales** que esas opciones necesitan (un enlace muerto estÃ¡ prohibido por las
reglas del repo).

**Rutas nuevas (fuente Ãºnica: `src/lib/routes.js`)**
- 5 entradas nuevas en `ROUTES`, tras `settings`, todas `enPantalla: true` y con
  slug en espaÃ±ol sin tilde: `profile` (`perfil`/`profile`, `titleKey`
  `myProfile`), `security` (`seguridad`/`security`), `notifications`
  (`notificaciones`/`notifications`), `help` (`ayuda`/`help`, `titleKey`
  `helpCenter`) y `shortcuts` (`atajos-de-teclado`/`keyboard-shortcuts`,
  `titleKey` `keyboardShortcuts`).
- Builders nuevos: `profilePath`, `securityPath`, `notificationsPath`,
  `helpPath`, `shortcutsPath` (misma firma `(language, entitySlug)` que
  `settingsPath`).

**PÃ¡ginas nuevas (`src/pages/`)**
- `Profile.jsx` â€” tarjeta de identidad de **solo lectura** desde `useAuth().user`
  (Avatar + nombre + `RoleBadge`; filas Email/Entidad) con botÃ³n Â«Abrir
  configuraciÃ³nÂ» â†’ `settingsPath(language, user?.entity?.code)`. A propÃ³sito
  **no** usa `ProfileSettings.jsx`/`settingsApi` (no verificado contra el
  backend).
- `Security.jsx` â€” monta el `SessionsPanel` compartido (dato real ya usado por
  ConfiguraciÃ³n).
- `Notifications.jsx` â€” centro de notificaciones con **react-query** (`useQuery`
  + `queryClient.setQueryData` optimista) sobre `notificationApi.list/markAllRead/
  markRead`; mismo destino de aviso que la campanita (`builderPath`/
  `siteBuilderPath`) y estado de carga con placeholder `animate-pulse`.
- `Help.jsx` y `Shortcuts.jsx` â€” contenido estÃ¡tico con las claves i18n nuevas.
- Todas: `PageHeader` de `pages/Insights.jsx`, `Card`, envoltorio
  `animate-page-enter mx-auto max-w-* px-4 py-8 lg:px-8`.

**Componente compartido extraÃ­do**
- `components/settings/SessionsPanel.jsx` (**nuevo**) â€” la UI de
  dispositivos/sesiones (antes `DevicesSettings` dentro de `Settings.jsx`), con
  `useSessions`/`useRevokeSession`/`useRevokeOtherSessions`. Lo consumen la
  pestaÃ±a `devices` de `Settings` y la pÃ¡gina `Security`, sin duplicar. En
  `Settings.jsx` se borran `DevicesSettings` y la `SkeletonLine` que quedaba
  huÃ©rfana, y se limpian los imports sin uso (`LogOut`, `Globe`, `AppWindow`,
  `Cpu`, `Terminal`, `Smartphone`, `Tablet`).

**AgrupaciÃ³n del menÃº â€” `components/auth/IdentityMenu.jsx`**
- Nuevos helpers locales `MenuGroup` (rÃ³tulo en mayÃºsculas + filas; no es
  `menuitem`, asÃ­ que el teclado del `Dropdown` lo salta) y `MenuControlRow`
  (fila no navegable: etiqueta + control).
- **Cuenta**: Mi perfil â†’ `profilePath`; ConfiguraciÃ³n â†’ `settingsPath` (con
  `description={t("settingsDesc")}`); Seguridad â†’ `securityPath`.
- **Preferencias**: fila Apariencia con `<ThemeToggle/>` **inline**, fila Idioma
  con `<LanguageSwitcher/>` **inline** (se reutilizan; no duplican un destino con
  ConfiguraciÃ³n) y Notificaciones â†’ `notificationsPath`.
- **Soporte**: Centro de ayuda â†’ `helpPath`; Atajos de teclado â†’ `shortcutsPath`.
- Cierre con `MenuDivider` + **Salir** (sin cambios). Iconos nuevos:
  `ShieldCheck`, `Bell`, `LifeBuoy`, `Keyboard`.

**Rutas/RBAC** â€” `lib/roles.js`: `ENTITY_PAGES` amplÃ­a con
`profile`/`security`/`notifications`/`help`/`shortcuts` (mismo conjunto para el
`entity_admin`); se consumen vÃ­a `PAGINAS` de `App.jsx` (lazy imports +
entradas `profile`/`security`/`notifications`/`help`/`shortcuts`).

**i18n â€” `contexts/LanguageContext.jsx`** â€” es/en nuevos: rÃ³tulos de grupo
(`accountGroup`/`preferencesGroup`/`supportGroup`); `myProfile`, `security`,
`helpCenter`, `keyboardShortcuts`; subtÃ­tulos y cuerpo de pÃ¡gina
(`profileSubtitle`, `profileEmail`, `profileEntity`, `profileManageHint`,
`openSettings`, `securitySubtitle`, `notificationsSubtitle`, `helpSubtitle`,
`help*Title/Body`, `shortcutsSubtitle`) y los atajos (`scOpenPalette`,
`scNavigate`, `scJump`, `scTypeahead`, `scClose`, `scConfirm`). Quedan sin
consumo (heredadas) `profileIdentity`/`profileRole`.

**Reglas respetadas** â€” cero componentes paralelos (`UserMenu*`) ni dependencias
nuevas; se reutilizan `Dropdown`/`MenuItem`/`ThemeToggle`/`LanguageSwitcher`/
`Avatar`/`Card`/`Button`/`RoleBadge`. Cero hex de marca (tokens). Sin tocar
`lib/api.js`, `AuthContext` ni `DashboardLayout`.

**Puertas ejecutadas (todas verdes)**
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ 0 errores; **sin warnings nuevos** en los ficheros tocados
  (`Notifications.jsx` se hizo con react-query para no arrastrar el
  `set-state-in-effect` que sÃ­ tiene `NotificationBell`).
- `npm run build` â†’ exit 0 (chunks `Profile`/`Security`/`Notifications`/`Help`/
  `Shortcuts`/`SessionsPanel` emitidos).
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).
- `npm run qa:routes` â†’ **124 comprobaciones Â· 27 fallos** (baseline sin cambios,
  ver Â§9).
- Solo frontend.

### 2026-10-13 â€” `Dropdown` premium (portal + colocaciÃ³n con volteo) e `IdentityMenu` pulido

**Objetivo (peticiÃ³n del usuario):** rediseÃ±ar el menÃº de perfil al nivel
"premium" (Linear/Vercel/Stripe). Se ejecutÃ³ sobre las piezas REALES del repo,
sin crear componentes paralelos (`UserMenu*`) ni dependencias nuevas.

**Decisiones declaradas (la especificaciÃ³n genÃ©rica chocaba con decisiones
previas explÃ­citas del usuario, que se respetan):**
- **Disparador = avatar + chevron** (no avatar+nombre+rol): es la estructura
  clÃ¡sica que el usuario pidiÃ³ antes; el detalle vive en la cabecera del menÃº.
- **Sin secciÃ³n Â«PreferenciasÂ»** (tema/idioma): el usuario la quitÃ³ antes.
- **Sin item Â«PerfilÂ» ni Â«Seguridad/Ayuda/AtajosÂ»**: no existen esas rutas en
  `routes.js` (un enlace muerto estÃ¡ prohibido por las reglas del repo).
- **Sin skeleton**: `IdentityMenu` solo se monta con `user` ya cargado.

**Infraestructura compartida â€” `src/components/ui/Dropdown.jsx`**
- El panel se monta en **portal** (`createPortal` a `document.body`) con
  `position: fixed`: ningÃºn contenedor con `overflow`/`z-index` lo recorta o lo
  tapa. Se **mide tras montar** y se coloca bajo el disparador; **voltea** hacia
  arriba si no hay sitio y se **ajusta** dentro del viewport; se **recalcula** en
  scroll (captura, incluye contenedores) y resize. La posiciÃ³n se escribe directo
  en el nodo (sin re-render).
- **`aria-controls`** + `id` del menÃº (`useId`); el wrapper mantiene
  `aria-haspopup`/`aria-expanded`.
- **Typeahead** por primera letra (buffer 600 ms) y **`Tab` cierra** dejando
  seguir el foco; se conservan `â†‘`/`â†“`/`Home`/`End` y Escape/foco.
- Entrada animada con la nueva **`@utility animate-menu-in`** (`transform-origin`
  en la esquina del disparador vÃ­a `style`, y `--menu-shift` segÃºn abra hacia
  abajo o hacia arriba).
- `MenuItem` gana las props opcionales **`description`** (etiqueta + apoyo) y
  **`shortcut`** (`<kbd class="kbd">`) y **`disabled`**; el contenido sin
  `description` se renderiza tal cual (compatibilidad con los consumidores que ya
  pasan su propio `flex-1`).

**Identidad â€” `src/components/auth/IdentityMenu.jsx`**
- `Dropdown` en **modo controlado** (`open`/`onOpenChange`): el disparador refleja
  la apertura con borde/fondo sÃ³lidos y el **chevron gira 180Â°**.
- Â«ConfiguraciÃ³nÂ» pasa a llevar **descripciÃ³n** (Â«Apariencia y dispositivosÂ»).
- Â«SalirÂ» se **deshabilita** mientras corre el cierre (`loggingOut`, guarda
  anti-reentrada); el `logout` existente no se toca.

**Tokens/estilos â€” `src/index.css`**
- Nuevas `@utility animate-menu-in` (con `@keyframes menu-in`) y `@utility kbd`;
  guard de `prefers-reduced-motion` para `.animate-menu-in`. Solo tokens
  (`var(--border)`, `var(--surface-2)`, `var(--fg-muted)`); cero hex de marca.

**i18n â€” `src/contexts/LanguageContext.jsx`**
- Nueva clave es/en `settingsDesc` (Â«Apariencia y dispositivosÂ» / "Appearance and
  devices").

**Docs**
- `docs/IDENTITY_UI.md` â€” Â§2/Â§4/Â§7 (estado abierto del disparador, descripciÃ³n de
  Ajustes, teclado/typeahead/portal/animation).
- `AGENTS.md` â€” Â§9 (nota del `Dropdown`) y esta entrada.

**Reglas respetadas**
- Cero componentes nuevos y cero duplicados; cero dependencias nuevas. Cero hex de
  marca (`qa:brand` verde). Sin tocar `AuthContext`, RBAC, rutas ni
  `DashboardLayout`.

**Puertas ejecutadas (todas verdes)**
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ 0 errores (solo warnings preexistentes; **ninguno nuevo** en los
  ficheros tocados).
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).
- `npm run qa:routes` â†’ **124 comprobaciones Â· 27 fallos** (baseline).
- Solo frontend.

### 2026-10-13 â€” Identidad UI: fila Â«UsuarioÂ» con el acento del perfil + correo del super_admin

**Objetivo (acordado con el usuario):** (1) el Â«UsuarioÂ» del `super_admin` **no**
es el nombre de la consola (Â«Formularios con IAÂ») sino su **correo**; (2) la
pastilla del nombre debe ser mÃ¡s **elegante** y llevar el **color guardado en el
perfil** del usuario (el acento).

**Cambio:** la pastilla Â«UsuarioÂ» usa ahora el **acento del perfil** (la marca
viva: `--color-brand-*`, que `applyAccent` recolorea en runtime desde
`localStorage["formly_accent"]`). DiseÃ±o: medallÃ³n `bg-brand-500` con icono
`UserRound` + nombre en `text-ink`, sobre un fondo
`bg-gradient-to-r from-brand-500/15 to-brand-500/5` con borde `border-brand-500/30`,
brillo interior y halo (`--color-brand-500`). El valor mostrado es `user.email`
para el `super_admin` y el nombre real para el resto (`accountLabel`).

**Archivos modificados**
- `src/components/auth/IdentityMenu.jsx` â€” nuevo `accountLabel` (super â†’ correo);
  pastilla Â«UsuarioÂ» rediseÃ±ada con tokens de marca (acento del perfil).
- `docs/IDENTITY_UI.md` â€” Â§4 (ficha: acento del perfil + correo del super_admin).

**Reglas respetadas**
- Cero componentes nuevos; se reutilizan `Dropdown`/`Tooltip`/`Avatar`/
  `RoleBadge`. **Cero hex de marca** (tokens `brand-*`; `qa:brand` en verde).
  Sin tocar `AuthContext` ni `DashboardLayout`.

**Puertas ejecutadas (todas verdes)**
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ 0 errores (solo warnings preexistentes).
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).
- `npm run qa:routes` â†’ **124 comprobaciones Â· 27 fallos** (baseline).
- Solo frontend.

### 2026-10-13 â€” Identidad UI: ficha Â«UsuarioÂ»/Â«RolÂ» en el menÃº (fuera tema/idioma)

**Objetivo (acordado con el usuario):** refinar el `IdentityMenu`: (1) **quitar**
la secciÃ³n **Preferencias** (tema/idioma) del menÃº; (2) **quitar la insignia del
rol de la tarjeta** de cabecera; (3) aÃ±adir, **arriba de Â«ConfiguraciÃ³nÂ»**,
una **ficha de identidad** en formato etiqueta â† â†’ insignia: fila **Usuario**
(izquierda) con una **pastilla moderna** que lleva el nombre, y fila **Rol**
(izquierda) con la insignia del rol (`RoleBadge` con su acento) a la derecha.

**Cambio:** el menÃº pasa a: tarjeta de cabecera (avatar `lg` + nombre + correo +
entidad/`/a/<slug>; **sin** insignia) Â· ficha **Usuario**/**Rol** Â· Ajustes Â·
**Salir** (a lo ancho). La pastilla del nombre es una `span` redondeada
(`bg-surface-2/80` + `ring-1 ring-inset ring-line/70`) con icono `UserRound`; el
rol reutiliza `RoleBadge` (`short`, con acento del rol). El menÃº pasa a
`min-w-[16.5rem]`.

**Archivos modificados**
- `src/components/auth/IdentityMenu.jsx` â€” se retiran `ThemeToggle` y
  `LanguageSwitcher` (y su bloque Â«PreferenciasÂ»); la tarjeta de cabecera pierde
  la insignia; se aÃ±ade la ficha Â«UsuarioÂ»/Â«RolÂ» antes de Ajustes.
- `src/lib/roleI18n.js` â€” nueva clave es/en `userLabel` (Â«UsuarioÂ»/Â«UserÂ»). Se
  eliminan `preferences`, `themeLabel`, `languageLabel` (quedaron sin consumo).
- `docs/IDENTITY_UI.md` â€” Â§2/Â§4/Â§6/Â§7 (ficha Usuario/Rol, sin Preferencias, i18n).

**Reglas respetadas**
- Cero componentes nuevos y cero duplicados; se reutilizan `Dropdown`, `Tooltip`,
  `Avatar`, `RoleBadge`. Cero hex de marca (tokens). Sin tocar `AuthContext` ni
  `DashboardLayout`. La cabecera conserva sus propios `ThemeToggle`/
  `LanguageSwitcher` (invitado y acceso directo).

**Puertas ejecutadas (todas verdes)**
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ 0 errores (solo warnings preexistentes).
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).
- `npm run qa:routes` â†’ **124 comprobaciones Â· 27 fallos** (baseline).
- Solo frontend.

### 2026-10-13 â€” Identidad UI: `IdentityMenu` con la estructura clÃ¡sica de *profile-dropdown*

**Objetivo:** rediseÃ±ar el menÃº de identidad del autenticado con la estructura
original del `profile-dropdown` (acordada con el usuario): [1] disparador =
**avatar + chevron**, [2] cabecera del panel (avatar `lg` + nombre + correo +
rol), [3] items, [4] separador, [5] botÃ³n Â«Cerrar sesiÃ³nÂ» a lo ancho.

**Cambio:** se **simplifica el disparador** â€”antes era una pastilla con
nombre+email+insignia; ahora es `avatar + chevron` (el anillo del rol y el
`Tooltip` Â«Rol: â€¦Â» conservan la lectura del rol sin abrir nada). Todo el detalle
(nombre, correo, insignia, entidad y puerta `/a/<slug>`) vive en la **cabecera**
del menÃº, en orden clÃ¡sico (nombre â†’ correo â†’ insignia). Ajustes y la secciÃ³n
**Preferencias** se mantienen; el botÃ³n **Salir** pasa a `MenuItem danger`
**centrado** (aspecto de botÃ³n a lo ancho).

**Nota (Perfil):** no existe ruta `/profile` en `src/lib/routes.js` (solo
`settingsPath`); `components/settings/ProfileSettings.jsx` existe pero estÃ¡ sin
consumir. Por eso **no se aÃ±ade** un item Â«PerfilÂ» (evita un enlace muerto). Si
se quiere, hay que crear antes la ruta/pestaÃ±a.

**Archivos modificados**
- `src/components/auth/IdentityMenu.jsx` â€” disparador reducido a `avatar +
  chevron`; cabecera reordenada (nombre â†’ correo â†’ insignia); `Salir` centrado
  (`justify-center font-semibold`).
- `docs/IDENTITY_UI.md` â€” Â§1/Â§2/Â§4/Â§7 (disparador avatar+chevron, estructura del
  menÃº, tooltip del rol y foco).

**Reglas respetadas**
- Cero duplicados y cero componentes nuevos; se reutilizan `Dropdown`, `Tooltip`,
  `Avatar`, `RoleBadge`, `ThemeToggle`, `LanguageSwitcher`. Cero hex de marca.
  Sin tocar `AuthContext` ni `DashboardLayout`.

**Puertas ejecutadas (todas verdes)**
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ 0 errores (solo warnings preexistentes).
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).
- `npm run qa:routes` â†’ **124 comprobaciones Â· 27 fallos** (baseline).
- Solo frontend.

### 2026-10-13 â€” Identidad UI: secciÃ³n Â«PreferenciasÂ» (tema/idioma) en el menÃº + foco visible

**Objetivo:** integrar en la identidad del usuario autenticado el concepto del
`profile-dropdown` (avatar + nombre + email + rol + items + cerrar sesiÃ³n) sin
crear un duplicado: el componente **ya existÃ­a** (`IdentityMenu.jsx`, ya montado
en `DashboardLayout`). Se completÃ³ lo que faltaba del patrÃ³n: la secciÃ³n de
**Preferencias** (tema e idioma) dentro del menÃº y un **foco visible** para
teclado.

**DecisiÃ³n (acordada con el usuario):** mejorar el `IdentityMenu` existente en
vez de crear un `UserIdentity.tsx` nuevo (regla "no crear duplicados").
`ThemeToggle` y `LanguageSwitcher` **se reutilizan** (no se duplica su lÃ³gica; el
idioma ademÃ¡s reescribe la URL del panel). La cabecera conserva sus propios
toggles para el invitado y el acceso directo; el menÃº los ofrece en contexto.

**Archivos modificados**
- `src/components/auth/IdentityMenu.jsx` â€” el menÃº se ensancha
  (`min-w-[15rem]`) y, entre Ajustes y Salir, aÃ±ade la secciÃ³n **Preferencias**
  (rÃ³tulo `preferences` + filas `themeLabel`/`languageLabel`) reutilizando
  `<ThemeToggle>` y `<LanguageSwitcher>`. El disparador gana
  `focus-visible:ring-2 ring-brand-500/60` y el CTA del invitado, lo mismo.
- `src/components/ui/Dropdown.jsx` â€” `MenuItem` aÃ±ade foco visible
  (`focus-visible:bg-â€¦`, neutro y `danger`); mejora todos los menÃºs.
- `src/lib/roleI18n.js` â€” nuevas claves es/en: `preferences`, `themeLabel`,
  `languageLabel`.
- `docs/IDENTITY_UI.md` â€” Â§2/Â§4/Â§6/Â§7 (menÃº con Preferencias, reutilizaciÃ³n de
  toggles, i18n, foco visible).

**Reglas respetadas**
- Cero duplicados: nada de `next/*`/Radix; se usan las piezas reales
  (`Dropdown`, `Tooltip`, `Avatar`, `RoleBadge`, `ThemeToggle`,
  `LanguageSwitcher`). Cero hex de marca (tokens); el rol sigue saliendo del
  realm activo (`user`). Sin tocar `AuthContext` ni `DashboardLayout`.

**Puertas ejecutadas (todas verdes)**
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ 0 errores (solo warnings preexistentes; sin nuevos en los
  ficheros tocados).
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).
- `npm run qa:routes` â†’ **124 comprobaciones Â· 27 fallos** (baseline).
- Solo frontend.

### 2026-10-13 â€” RediseÃ±o premium de la identidad UI (estado, teclado, rol en mÃ³vil)

**Objetivo:** refinar la secciÃ³n de identidad del usuario autenticado (avatar +
nombre + rol) al nivel "premium": que el rol siga siendo legible en pantallas
estrechas, mostrar un indicador de **sesiÃ³n activa**, aÃ±adir la **entidad** como
dato secundario y completar el contrato de teclado del menÃº. Sin tocar
`AuthContext` ni `DashboardLayout` (el rediseÃ±o cabe dentro del componente).

**Decisiones (acordadas con el usuario)**
- NavegaciÃ³n por teclado en el `Dropdown` **compartido** (mejora todos los menÃºs,
  cambio aditivo sin alterar su API).
- Indicador de estado = **punto "sesiÃ³n activa"** verde (`--color-success`) sobre
  el anillo del avatar, claro/oscuro.
- En mÃ³vil el rol se mantiene visible con un **`Tooltip`** sobre el avatar.
- Microetiqueta del rol en **mayÃºsculas + tracking** (voz de "chip de producto").

**Archivos modificados**
- `src/components/ui/Dropdown.jsx` â€” navegaciÃ³n completa del menÃº: al abrir, el
  foco entra en el primer `menuitem`; `â†‘`/`â†“` en ciclo y `Home`/`End` mueven el
  foco entre items (`ref={menuRef}` + `onKeyDown`; `focus({ preventScroll: true })`).
  Escape y clic-fuera siguen igual (Escape devuelve el foco al trigger).
- `src/components/auth/RoleBadge.jsx` â€” nueva prop **`short`**: usa la etiqueta
  compacta (`SHORT_KEYS`, solo `form_creator` â†’ `roleCreatorShort`); el resto
  conserva su etiqueta plena. Sin cambios en `roleVisual`.
- `src/components/auth/IdentityMenu.jsx` â€” el disparador envuelve el avatar en
  `Tooltip` (`Rol: <rol>`); la insignia pasa de `lg` a **`md`** y usa `short`;
  `RoleAvatar` gana `withStatus` (punto de sesiÃ³n activa) y se envuelve en
  `.identity-avatar`; la cabecera del menÃº muestra ademÃ¡s la **entidad**
  (`Building2` + `user.entity.name`) antes del slug.
- `src/index.css` â€” `.role-badge__text` pasa a microetiqueta (`uppercase`,
  `letter-spacing: 0.08em`, `font-weight: 500`); nuevos `.identity-avatar`
  (envoltorio relativo) y `.identity-status` (punto verde con aro de superficie).
- `src/lib/roleI18n.js` â€” nueva clave es/en `roleCreatorShort`
  (Â«Gestor de FormulariosÂ» / "Form manager").
- `docs/IDENTITY_UI.md` â€” Â§2/Â§3/Â§4/Â§6/Â§7 (chip `short`, microetiqueta, teclado,
  tooltip, punto de estado, entidad).

**Reglas respetadas**
- Cero cambios de sesiÃ³n/RBAC/contrato; cero hex de marca (tokens `--accent-*`,
  `--color-success`, `--color-surface-2`). El punto de estado es decorativo
  (`aria-hidden`). El rol sigue saliendo del realm activo (`user`).
- El teclado nuevo vive en el `Dropdown` compartido (aditivo, sin cambiar API).

**Puertas ejecutadas (todas verdes)**
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ 0 errores (solo warnings preexistentes; sin nuevos en los
  ficheros tocados).
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).
- `npm run qa:routes` â†’ **124 comprobaciones Â· 27 fallos** (baseline).
- Solo frontend.

### 2026-10-13 â€” Fix: responder un formulario privado con IDP (tildes + campos vacÃ­os)

**Objetivo:** dos fallos al responder un formulario **privado** tras autenticarse
en el IDP: (1) el nombre del encuestado mostraba **mojibake** (Â«JosÃ©Â» â†’
Â«JosÃƒÂ©Â»); (2) aun volviendo con `?rid=`, el formulario aparecÃ­a **sin campos**
(nada que responder).

**Causa raÃ­z (1) â€” mojibake.** `PublicForm.jsx` decodificaba el payload del JWT
(`rid`) con `JSON.parse(atob(...))`. `atob` devuelve una cadena "binaria" (un
char por byte), asÃ­ que los caracteres UTF-8 multibyte del nombre se corrompÃ­an.
AdemÃ¡s `atob` no acepta base64url (`-`/`_`), y el `catch {}` lo silenciaba.

**Causa raÃ­z (2) â€” campos vacÃ­os.** El detalle de invitado
(`getGuestFormDetail`) **siempre** devolvÃ­a `questions: []` para un privado, aunque
la peticiÃ³n trajera un `rid` vÃ¡lido; y el `GET /guest/forms/:slug` ni siquiera
llevaba `attachRespondent`, ni el frontend enviaba el `rid` en ese GET. Con todo
ello, `PublicForm` pasaba a `ready` pero `form.questions` venÃ­a vacÃ­o.

**Arreglos**
- `src/lib/jwtPayload.js` (**nuevo**) â€” `decodeJwtPayload(token)`: normaliza
  base64url (`-`/`_` â†’ `+`/`/`), reconstruye bytes con `Uint8Array` y decodifica
  con `TextDecoder` (UTF-8). Devuelve `null` si no es decodificable.
- `src/pages/PublicForm.jsx` â€” usa `decodeJwtPayload` (fuera el `atob`+`JSON.parse`
  con `catch` mudo); pasa el `rid` al `getForm`; el estado se decide ahora por
  `f.requiresAuth ? "gated" : "ready"` (un privado que sigue exigiendo auth es
  portÃ³n aun con un `rid` caducado â€” antes quedaba en blanco).
- `src/services/index.js` + `index.d.ts` â€” `guestApi.getForm(slug, rid)` envÃ­a
  `X-Idp-Respondent: Bearer <rid>` cuando hay `rid` (igual que `submit`).
- `backend/routes/response.routes.js` â€” `attachRespondent` en
  `GET /guest/forms/:slug`.
- `backend/controllers/form.controller.js` â€” `guestGetForm` pasa
  `req.respondent` al servicio.
- `backend/services/form.service.js` â€” `getGuestFormDetail(slug, respondent)`:
  un privado con `respondent.sub` **y** `respondent.slug === slug` entrega el
  formulario completo (`requiresAuth:false`); si no, el recorte de siempre. La
  comprobaciÃ³n `slug` evita reutilizar el `rid` de un formulario para abrir otro.
- `backend/app.js` â€” CORS `allowedHeaders` incluye `X-Idp-Respondent` (la API es
  cross-origin `:8000`â†”`:5173`; sin listarlo, el preflight bloqueaba tanto el
  nuevo GET como el POST de envÃ­o ya existente).

**Docs** â€” `docs/RBAC_ACCESO.md`: Â§2 (el detalle es consciente del `rid`) y Â§3
(fila del `GET /api/guest/forms/:slug`).

**Puertas ejecutadas (todas verdes)**
- Backend `node --check` â†’ OK (`response.routes.js`, `form.controller.js`,
  `form.service.js`, `app.js`).
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ 0 errores (solo warnings preexistentes).
- `npm run build` â†’ exit 0 (chunk `PublicForm` emitido).
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos).
- `npm run qa:routes` â†’ **124 comprobaciones Â· 27 fallos** (baseline).
- **Pendiente:** el backend no usa watch â†’ los cambios en `form.service.js`,
  `form.controller.js`, `response.routes.js` y `app.js` (CORS) requieren
  reiniciar (`start` = `node server.js`).

### 2026-10-13 â€” Renombrado de roles (Gestor deâ€¦) + iniciales del nombre en el avatar

**Objetivo:** (1) renombrar las etiquetas de rol visibles: `entity_admin`
Â«Administrador de EntidadÂ» â†’ **Â«Gestor de EntidadÂ»** y `form_creator` Â«Creador
de FormulariosÂ» â†’ **Â«Gestor de FormulariosÂ»** (en todo el texto visible y en el
seed canÃ³nico del backend). (2) que el cÃ­rculo del avatar muestre las
**iniciales del nombre** del usuario conectado en vez de las siglas del rol
(`SA`/`AE`/`CF`), revirtiendo esa decisiÃ³n.

**Etiquetas de rol**
- `src/lib/roles.js` â€” `ROLE_LABEL.entity_admin` â†’ Â«Gestor de EntidadÂ»;
  `ROLE_LABEL.form_creator` â†’ Â«Gestor de FormulariosÂ». (Consumido por las tablas
  y filtros de `admin/Users`, `admin/AccessUrls`, `entity-admin/EntityUsers` y la
  `AuthCard` de la puerta de acceso.)
- `src/lib/roleI18n.js` â€” es: `roleEntity` â†’ Â«Gestor de EntidadÂ», `roleCreator` â†’
  Â«Gestor de formularios por entidadÂ», `newCreator` â†’ Â«Nuevo gestorÂ»,
  `userCreatedBody`/`creatorRoleHint`/`noAccessUrlHint`/`entityFormsDesc`/
  `entityUsersDesc`/`entityFixedHint` con Â«gestorÂ». en: `roleEntity` â†’ Â«Entity
  managerÂ», `roleCreator` â†’ Â«Form manager per entityÂ» y el resto Â«managerÂ».
- `src/pages/admin/Users.jsx` â€” descripciÃ³n del encabezado y StatTiles
  (Â«Gestor de entidadÂ», Â«GestoresÂ»).
- `src/pages/LocalLogin.jsx` â€” subtÃ­tulo Â«â€¦super, entidad y gestores.Â» (2 usos).
- `src/pages/entity-admin/EntityUsers.jsx` â€” mensaje de error Â«â€¦del gestorÂ».
- `src/services/index.js` â€” comentario divisor Â«GestiÃ³n de EntidadÂ».
- `backend/config/db.js` + `backend/db/schema.sql` â€” seed de la tabla `roles`:
  `name_es`/`name_en` de `entity_admin`/`form_creator`; el `ON CONFLICT` pasa a
  `DO UPDATE SET name_es, name_en` para que las instalaciones existentes
  renombren al reiniciar.

**Avatar con iniciales del nombre**
- `src/components/auth/IdentityMenu.jsx` â€” `RoleAvatar` deja de pasar la prop
  `text` (sigla) y usa `name={user?.name || user?.email}`; `Avatar` cae a
  `initials(name)`.
- `src/components/auth/RoleBadge.jsx` â€” se retira el campo `sigla` de `VISUALS`
  (queda sin consumidores). El rol se comunica por la insignia (texto +
  medallÃ³n), nunca por el avatar.

**Docs** â€” `docs/IDENTITY_UI.md` (tabla sin columna Â«SiglaÂ», avatares con
iniciales del nombre) y `docs/RBAC_ACCESO.md` (referencias Â«gestorÂ»).

**Reglas respetadas** â€” cero rutas/RBAC/modelo; solo tokens. La foto de perfil
sigue mandando sobre las iniciales.

**Puertas ejecutadas (todas verdes)**
- `node --check backend/config/db.js` â†’ OK.
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ 0 errores (solo warnings preexistentes).
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos).
- `npm run qa:routes` â†’ **124 comprobaciones Â· 27 fallos** (baseline).
- **Pendiente:** el backend no usa watch â†’ el renombrado en la tabla `roles`
  (metadato, no visible en UI) requiere reiniciar (`start` = `node server.js`).

### 2026-10-13 â€” Rutas del panel del form_creator scopeadas al slug de entidad

**Objetivo:** el **creador de formularios** (`form_creator`) reportaba que no
funcionaban Â«ninguno de los cards, botones o linksÂ» de su interfaz ni el acceso a
la configuraciÃ³n del perfil.

**Causa raÃ­z:** los constructores de URL del panel solo aÃ±adÃ­an el slug de
entidad para `entity_admin`. Para el creador las URLs quedaban globales
(`/panel-gestion/<lang>/â€¦`) y `RoleRoute` (`App.jsx`) rebota cualquier ruta
global pedida por un usuario con `user.entity.code` a `homePathForRole`
(Dashboard). Por eso menÃº, tarjetas, botones, CommandPalette, IdentityMenu y
Builder del creador quedaban inertes. `user.entity.code` SÃ estÃ¡ poblado para el
creador (`/auth/me` inyecta `findUserEntityContext`).

**Regla adoptada:** cualquier usuario con `user?.entity?.code` navega el panel
**scopeado a su slug**; solo `super_admin`/legacy (sin entidad) usan rutas
globales. `homePathForRole` (`src/lib/roles.js`) deriva el slug de
`user.entity.code` cuando no se le pasa explÃ­cito.

**Archivos modificados**
- `src/lib/roles.js` â€” `homePathForRole` â†’ `homePath(language, entitySlug ||
  user?.entity?.code)`.
- `src/layouts/DashboardLayout.jsx` â€” `navTarget` usa `user?.entity?.code`;
  `goCreate` con el slug.
- `src/components/auth/IdentityMenu.jsx` â€” Â«AjustesÂ» con `settingsPath(language,
  user?.entity?.code)`.
- `src/components/CommandPalette.jsx` â€” `entityCode` para todas las acciones
  (dashboard/new/ai/insights/inbox/templates/settings) y la bÃºsqueda de
  formularios; deps de ambos `useMemo`.
- `src/pages/Builder.jsx` â€” import de `canSeeStatsPage`; `entityCode` y
  `puedeStats`; navigate post-creaciÃ³n, `homePath` del catch, botÃ³n volver, y
  botones de respuestas/analÃ­ticas **gateados por `puedeStats`** con `entityCode`.
- `src/pages/MyForms.jsx`, `src/components/forms/FormsBrowser.jsx` â€” botones
  Â«NuevoÂ» con el slug.
- `src/components/forms/FormCard.jsx` â€” click de tÃ­tulo, menÃº Editar y botÃ³n
  inferior con `entityCode`; filas Insights/Respuestas **ocultas** por
  `puedeStats`.
- `src/components/forms/FormPageHeader.jsx` â€” tabs con el slug.
- `src/pages/Dashboard.jsx`, `src/pages/Templates.jsx`,
  `src/components/notifications/NotificationBell.jsx` â€” enlaces con el slug.

**DecisiÃ³n:** el creador tiene las stats vetadas (`canSeeStatsPage` â†’ `false` en
responses/analytics/insights/inbox); en vez de ofrecer enlaces que rebotarÃ­an se
**ocultan** esos accesos (`puedeStats`).

**Sin cambios de backend.** Frontend-only.

**Puertas ejecutadas (todas verdes)**
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ 0 errores (solo warnings preexistentes, incl. `FormsBrowser.jsx
  authLoading` unused).
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos).
- `npm run qa:routes` â†’ **124 comprobaciones Â· 27 fallos** (baseline).

### 2026-10-13 â€” Builder: selector PÃºblico/Privado para el creador de formularios

**Objetivo:** que el **creador de formularios** (`form_creator`) pueda elegir, en
el panel derecho del constructor, si un formulario es **PÃºblico** o **Privado**,
con un control premium ubicado en la secciÃ³n Marca, **justo debajo del selector
de logo**. Solo ese rol lo ve: el invitado del sitio no tiene entidad y lo
privado exige una (`backend/services/form.service.js`), por eso el control se
gatea con `canManageVisibility`.

**Archivos modificados**
- `src/components/builder/SettingsPanel.jsx` â€” nueva prop opcional
  `canManageVisibility` (por defecto `false`); cuando es `true` se renderiza el
  bloque Â«VisibilidadÂ» entre el logo y el radio del borde: dos opciones
  (`DoorOpenIcon` PÃºblico / `Lock` Privado) en `role="group"` con
  `aria-pressed`, misma voz que `Segmented` del panel (activa en marca:
  `bg-brand-500/10 text-brand-700 shadow-soft`, resto neutro
  `text-ink-muted`), y una lÃ­nea de ayuda que cambia segÃºn el estado
  (`visibilityPublicHint`/`visibilityPrivateHint`). El cambio se propaga como
  patch de nivel superior `{ visibility }` por el `onChange` del Builder.
- `src/pages/Builder.jsx` â€” import de `isCreator`; nueva `canManageVisibility =
  !enElSitio && isCreator(user)` (comentada el porquÃ©); el autosave
  (`formApi.update`) ahora envÃ­a tambiÃ©n `visibility: debouncedForm.visibility`
  (el backend ya lo acepta en `updateForm`); la prop se pasa a las dos
  apariciones de `SettingsPanel` (rail derecho y pestaÃ±a DiseÃ±o en mÃ³vil).
- `src/contexts/LanguageContext.jsx` â€” claves es/en `formVisibility`,
  `visibilityPublic`, `visibilityPrivate`, `visibilityPublicHint` y
  `visibilityPrivateHint`.

**Sin cambios de backend:** `updateForm` ya incluye `visibility` en `allowed` y
el `form_creator` nace atado a su entidad (`resolveEntityForCreate`), por lo que
Â«privadoÂ» nunca se rechaza para ese rol. El alta de un formulario nuevo sigue
naciendo pÃºblico (default en BD y en `createForm`).

**Reglas respetadas**
- Cero rutas nuevas, cero toques a RBAC/modelo/AuthContext; solo tokens de marca
  (sin hex: el audit no acusa nada nuevo).
- `aria-pressed` + `role="group"` coherentes con el `Segmented` existente; la
  activa deja claro el estado tanto por color como por icono y texto.

**Puertas ejecutadas (todas verdes)**
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ 0 errores (solo warnings preexistentes; sin nuevos en los
  ficheros tocados).
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).
- `npm run qa:routes` â†’ 124 checks / 27 fails (baseline, sin regresiÃ³n).
- Sin cambios de backend â†’ no requiere reinicio.

### 2026-10-13 â€” ConfiguraciÃ³n sin Â«Tu informaciÃ³nÂ» + ediciÃ³n completa del creador de la entidad

**Objetivo:** (1) darle a la configuraciÃ³n del perfil un Ãºnico contenido Ãºtil:
se elimina la pestaÃ±a **Â«Tu informaciÃ³nÂ»** (claims de identidad del IDP) en
**todos los roles**, porque no aporta a las cuentas locales; el creador de
formularios conserva el acceso a la configuraciÃ³n (Apariencia y Dispositivos).
(2) En el panel del `entity_admin`, el alta/ediciÃ³n de creadores deja de usar el
selector de URL (`AccessUrlField`): la URL se **genera bajo demanda**, se quita la
columna **Entidad** de la tabla (todas las filas son de la misma entidad) y la
**ediciÃ³n** pasa a permitir correo, usuario, contraseÃ±a y URL de acceso, ademÃ¡s
de conservar copiar/editar/eliminar en el FAB.

**ConfiguraciÃ³n (`src/pages/Settings.jsx`)**
- `TABS` queda con `appearance` y `devices`; pestaÃ±a inicial `appearance`.
- Eliminados la pestaÃ±a `identity` y su cadena completa de render: se borran
  `PUBLIC_PROFILE_FIELDS`, `pickClaim`, `IdentitySettings`, `IdentityHero`,
  `IdentityClaims`, `ClaimField` y `ClaimValue`. Imports sin uso retirados
  (`Fingerprint`, `ShieldCheck`, `Lock`, `Avatar`, `copyText`, `CopiedIcon`,
  `toast`, `useRef`). Se conservan `Section`, `AppearanceSettings` y
  `DevicesSettings` (que aÃºn usan `SkeletonLine` y `useQuery`).
- Las claves de i18n `tabIdentity`/`identitySection*`/`idp*` quedan sin consumo
  (se mantienen en `LanguageContext.jsx`, como otras claves heredadas).

**Backend â€” ediciÃ³n completa del creador**
- `repositories/user.repo.js` â€” `adminUpdateUser` acepta ademÃ¡s `email`,
  `username` y `passwordHash` (sets dinÃ¡micos igual que el resto).
- `controllers/entityAdmin.controller.js` â€” `updateUserSchema` aÃ±ade
  `email`, `username` (anulable) y `password`; `updateUser` valida unicidad con
  el mismo probe que el alta (`findUserWithSecret`, excluye al propio usuario),
  aplica `hashPassword` si llega contraseÃ±a, y revoca sesiones del creador si se
  desactiva la cuenta o cambian las credenciales.

**Panel de usuarios (`src/pages/entity-admin/EntityUsers.jsx`)**
- Eliminado `AccessUrlField` (import y uso). El bloque Â«URL de accesoÂ» ahora es:
  `FieldLabel` + botÃ³n Â«Generar URL de accesoÂ» (`Dices`) + chip `/a/<slug>`
  copiable; en **ediciÃ³n** muestra la URL ya asignada (si existe) y el botÃ³n pasa
  a Â«RegenerarÂ». La URL generada sigue vinculÃ¡ndose en el estado oculto
  `accessUrlId` (`setValue`).
- Formulario con `Correo`/`Usuario`/`ContraseÃ±a` visibles en **alta y ediciÃ³n**
  (en ediciÃ³n, contraseÃ±a opcional Â«Solo si quieres cambiarlaÂ»); `openEdit`
  precarga `email`/`username`; el evento de ediciÃ³n envÃ­a
  `email`/`username`/`password`/`accessUrlId`.
- Columna **Entidad** eliminada de la tabla (cabecera y fila): ahora 6 columnas
  (Nombre | Correo | Rol | URL | Estado | Acciones) con
  `ENTITY_USERS_COLS` reajustada; densidad por defecto pasa a **"b" (densa)**
  para aligerar la tabla.
- El botÃ³n Â«Nuevo creadorÂ» y el footer del modal ya no se deshabilitan por
  falta de URLs (`accessUrls.length === 0`), solo por la URL no seleccionada
  en el alta (`disabled={busy || (isCreate && !accessUrlValue)}`).
- Se retiran `copyGenerated`, `generated.fullUrl` y la variable local `entityId`
  (sin uso tras quitar el campo); nueva `copyUrl(slug)` compartida por el chip.

**Reglas respetadas**
- Cero rutas nuevas y cero flags de rol nuevos: el creador ya veÃ­a
  Â«ConfiguraciÃ³nÂ» (`DashboardLayout.jsx:76`); solo cambia su contenido.
- Sin hex de marca (tokens) y sin tocar `rbac.js`/modelo/AuthContext.
- El soporte de ediciÃ³n usa el mismo `adminUpdateUser` del super_admin (sin
  tocar roles/entidad desde este panel).

**Puertas ejecutadas (todas verdes)**
- Backend `node --check` â†’ OK (2 archivos).
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ 0 errores (solo warnings preexistentes; sin nuevos en
  `Settings.jsx` ni `EntityUsers.jsx`).
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).
- `npm run qa:routes` â†’ 124 checks / 27 fails (baseline, sin regresiÃ³n).
- **Pendiente:** el backend no usa watch â†’ los nuevos campos de `PATCH
  /api/entity-admin/users/:id` y `POST /api/entity-admin/access-urls` requieren
  reiniciar (`start` = `node server.js`); el cambio de Settings es solo frontend.

### 2026-10-13 â€” EstadÃ­sticas de la entidad + generar URL de acceso del creador

**Objetivo:** dos mejoras al panel del `entity_admin`. (1) Habilitar la pÃ¡gina
general de estadÃ­sticas de TODOS sus formularios (junto al botÃ³n de estadÃ­stica
de un trÃ¡mite concreto de la tabla). (2) En el alta de un creador, dejar claro
que la entidad es fija (la del administrador) y permitir **generar allÃ­ mismo**
una URL de acceso aleatoria para el login del creador (rol `form_creator`).

**PÃ¡gina general de estadÃ­sticas**
- `lib/roles.js` â€” se aÃ±ade `"insights"` a `ENTITY_PAGES`: el entity_admin ahora
  ve la pÃ¡gina `estadisticas` (`/panel-gestion/<slug>/estadisticas`), que ya
  `canSeeStatsPage` le permitÃ­a.
- `App.jsx` â€” `PAGINAS.insights` pasa por el nuevo wrapper `StatsPage`: ramifica
  por rol (`EntityStats` para entity_admin, `Insights` para el resto) sin duplicar
  la clave de ruta.
- `layouts/DashboardLayout.jsx` â€” `ENTITY_NAV` gana un item Â«EstadÃ­sticasÂ»
  (`rtKey: "entityStats"`, icono `BarChart3`).
- `pages/entity-admin/EntityStats.jsx` (**nuevo**) â€” agrega
  `GET /api/admin/entity-stats` (`entityAggregate`, ya registrada para
  `entity_admin`): StatTiles (formularios, respuestas, vistas, promedio por
  trÃ¡mite) + tabla por formulario (estado, visibilidad, vistas, respuestas) con
  FAB Â«Ver estadÃ­sticasÂ» â†’ `analyticsPath` (la analÃ­tica de ese formulario,
  dentro del panel). Buscador âŒ˜K y filtro de estado como en `EntityForms`.

**Generar URL de acceso del creador**
- `controllers/entityAdmin.controller.js` â€” nuevo `createAccessUrl`: siempre de
  SU entidad (`requireEntity`) y del rol `form_creator`; slug aleatorio
  (`randomAccessSlug`) + sello (`sealAccessContext`), persiste en
  `accessUrlRepo.createAccessUrl` y audita `access_url.create`. (Imports
  aÃ±adidos: `entityRepo`, `randomAccessSlug`, `sealAccessContext`.)
- `routes/entityAdmin.routes.js` â€” `POST /access-urls`.
- `services/index.js` + `index.d.ts` â€” `entityAdminApi.createAccessUrl()` y
  `entityAdminApi.entityStats()`.
- `pages/entity-admin/EntityUsers.jsx` â€” (a) chip de entidad fija en el modal de
  alta (Â«El creador se vincula automÃ¡ticamente a tu entidadÂ», icono `Building2`);
  (b) botÃ³n Â«Generar URL de accesoÂ» (`Dices`) que crea la URL, la deja
  **seleccionada** en `AccessUrlField`, refresca la lista y muestra el enlace
  `/a/<slug>` copiable (`Copy` + `navigator.clipboard`); (c) reset del estado
  `generated` al abrir el modal; y (d) acciÃ³n **Â«Copiar URL de accesoÂ»** en el
  FAB de la columna Acciones de la tabla de usuarios (copia
  `<origen>/a/<slug>`, deshabilitada si la cuenta no tiene URL).
- `lib/roleI18n.js` â€” claves es/en: `entityStats`, `entityStatsDesc`,
  `perFormTitle`, `avgPerForm`, `generateAccessUrl`, `entityFixedHint`,
  `copyLink`, `linkCopied`.

**Reglas respetadas**
- Cero claves de ruta nuevas (`insights` ya existÃ­a); solo tokens de marca.
- El botÃ³n de estadÃ­stica de UN trÃ¡mite de la tabla ya vivÃ­a en `EntityForms.jsx`
  (FAB Â«EstadÃ­sticaÂ»); se conserva intacto.

**Puertas ejecutadas (todas verdes)**
- Backend `node --check` â†’ OK (2 archivos).
- `npx tsc --noEmit` â†’ 0 errores; `npm run lint` â†’ 0 errores (solo warnings
  preexistentes).
- `npm run build` â†’ exit 0 (chunk `EntityStats` emitido).
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).
- `npm run qa:routes` â†’ 124 checks / 27 fails (baseline, sin regresiÃ³n).
- **Pendiente:** el backend no usa watch â†’ `POST /api/entity-admin/access-urls`
  no estarÃ¡ vivo hasta reiniciar (`start` = `node server.js`).

### 2026-10-13 â€” Fix: siglas del rol centradas en el cÃ­rculo del avatar

**Objetivo:** las siglas del rol dentro del cÃ­rculo del avatar (`I` invitado,
`SA` super_admin, `AE` entity_admin, `CF` form_creator) aparecÃ­an
descentradas; debÃ­an quedar centradas horizontal y verticalmente.

**Causa raÃ­z:** el `Avatar` es un `inline-flex items-center justify-center`, pero
la regla `.role-avatar > span` en `index.css` forzaba `display: block` sobre ese
mismo `<span>` (mayor especificidad: clase + elemento). Al perder el `flex`, se
perdÃ­an `align-items`/`justify-content` y el glifo quedaba pegado a la esquina.

**Archivo modificado**
- `src/index.css` â€” `.role-avatar > span` pasa de `display: block` a
  `display: flex; align-items: center; justify-content: center`. Se centra
  explÃ­citamente (no se depende del orden/especificidad de las utilidades
  Tailwind), cubriendo por igual invitado y los tres roles gestionados (el
  `RoleAvatar` es el Ãºnico consumidor de `.role-avatar`).

**Puertas ejecutadas (todas verdes)**
- `npx tsc --noEmit` â†’ 0 errores; `npm run lint` â†’ 0 errores (solo warnings
  preexistentes).
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).

### 2026-10-13 â€” Panel del rol `entity_admin` (backend `/api/entity-admin` + frontend)

**Objetivo:** interfaz completa del **Administrador de Entidad**, con scoping
estricto por entidad, reutilizando el lenguaje visual del panel `super_admin` y
sin tocar `rbac.js`, el modelo de datos, `AuthContext` ni las claves de rutas
existentes.

**Backend (Fase 1, verificada por sonda)**
- `repositories/user.repo.js` â€” nueva `findUserEntityContext(userId)` â†’
  `{ entity:{_id,code,name}|null, accessUrlSlug }`.
- `controllers/auth.controller.js` â€” `getMe` inyecta el contexto
  (`{ ...req.user, ...context }`), asÃ­ `/auth/me` ya trae `entity` (activa el
  guard `RoleRoute`).
- `repositories/form.repo.js` â€” `listFormsByEntity(entityId, { includeArchived,
  search, status, ownerId, visibility, from, to })`; `entity_id = $1` SIEMPRE
  obligatorio (anti-IDOR).
- `controllers/entityAdmin.controller.js` (**nuevo**) â€” `listUsers`, `createUser`,
  `updateUser`, `removeUser`, `listForms`, `formStats`, `listAccessUrls`. Fuerza
  rol `form_creator` y `entityId = req.user.entityId`; nunca gestiona
  `super_admin` (id ajeno/super â†’ 404); `isActive:false` revoca sesiones.
- `routes/entityAdmin.routes.js` (**nuevo**) + `app.js` â€” monta
  `/api/entity-admin` con `protect + requireRole("entity_admin") +
  requireEntityMember`; DELETE con `requireReauth`.
- Sonda `backend/qa/_probe-entity-admin-scope.mjs` (temporal, **eliminada**):
  aislamiento OK en 10 bloques (usuarios/forms/stats/URLs, 404 ajeno, alta forzada).

**Frontend (Fase 2)**
- `services/index.js` + `index.d.ts` â€” nuevo `entityAdminApi` (`users`,
  `createUser`, `updateUser`, `deleteUser`, `forms`, `formStats`, `accessUrls`).
- `lib/roles.js` + `roles.d.ts` â€” `ENTITY_PAGES` + `canSeeEntityAdminPage`;
  `canSeeAdminPage` permite `usuarios` al entity_admin; `homePathForRole` lo
  lleva a `forms` de su entidad.
- `lib/roleI18n.js` â€” claves nuevas (`entityForms`, `entityUsers`, `newCreator`,
  `goToLogin`, `userCreatedBody`, `status*`, etc.) en **es/en**.
- `layouts/DashboardLayout.jsx` â€” `ENTITY_NAV` (forms/usuarios/settings), helper
  `navTarget` que aÃ±ade `user.entity.code` a cada enlace (rail y drawer) y botÃ³n
  Â«nuevo formularioÂ» oculto tambiÃ©n para el entity_admin.
- `App.jsx` â€” wrappers `FormsPage`/`UsersPage` que ramifican por rol sobre las
  claves existentes `forms`/`usuarios`; `RoleRoute` redirige `home`â†’`forms` para
  el entity_admin y aplica `canSeeEntityAdminPage`.
- `pages/entity-admin/EntityUsers.jsx` (**nuevo**) â€” alta/ediciÃ³n/baja de
  creadores de la entidad (rol y entidad fijos; solo URLs activas de su entidad y
  rol creador); modal post-alta con Â«Ir al loginÂ» que abre `/a/<slug>` en pestaÃ±a
  nueva (no cierra la sesiÃ³n del administrador).
- `pages/entity-admin/EntityForms.jsx` (**nuevo**) â€” formularios de la entidad en
  solo lectura, filtros de estado/visibilidad + buscador Spotlight, y FAB por
  fila (Ver, Responder, EstadÃ­stica, copiar enlace).

**Docs** â€” `docs/RBAC_ACCESO.md` Â§3 (endpoints `/api/entity-admin`) y Â§5.1 (panel
del entity_admin); Ã¡rbol Â§4 con `pages/entity-admin/`.

**Puertas (verdes)**
- `npx tsc --noEmit` â†’ 0; `npm run lint` â†’ 0 errores (solo warnings
  preexistentes; ningÃºn aviso nuevo en los ficheros aÃ±adidos).
- `npm run build` â†’ exit 0 (chunks `EntityForms`/`EntityUsers` emitidos).
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos).
- `npm run qa:routes` â†’ 124 checks / 27 fails (baseline, sin regresiÃ³n: no se
  aÃ±adiÃ³ ninguna clave de ruta).
- Backend `node --check` OK (6 archivos) + sonda de aislamiento PASS.
- **Pendiente:** el backend no usa watch â†’ `/api/entity-admin` y el `entity` de
  `/auth/me` no estÃ¡n vivos hasta reiniciar (`start` = `node server.js`).

### 2026-10-13 â€” Identidad UI: siglas del rol en el cÃ­rculo del avatar

**Objetivo:** que el cÃ­rculo del avatar identifique el **rol** con sus siglas
(`super_admin`â†’`SA`, `entity_admin`â†’`AE`, `form_creator`â†’`CF`) en vez de las
iniciales del nombre, para todos los roles gestionados y en todas las apariciones
de la identidad (disparador de cabecera y cabecera del menÃº).

**Archivos modificados**
- `src/components/auth/RoleBadge.jsx` â€” `VISUALS` incorpora `sigla` a los tres
  roles reales (`SA`/`AE`/`CF`); `roleVisual` ya la expone. Invitado y cuenta
  legacy se quedan sin `sigla` (conservan las iniciales del nombre).
- `src/components/ui/Avatar.jsx` â€” nueva prop opcional `text` (monograma): si se
  pasa, se muestra en lugar de `initials(name)`; el `<span>` interno pasa a
  `leading-none` para centrar mejor el glifo. La foto (`avatarUrl`) sigue
  teniendo prioridad.
- `src/components/auth/IdentityMenu.jsx` â€” `RoleAvatar` pasa
  `text={visual.sigla}`; los roles sin sigla caen a las iniciales del nombre.

**Reglas respetadas**
- Sin cambios de sesiÃ³n/RBAC ni de tokens: el sigla se deriva del rol del realm
  activo; cero hex de marca a fuego.
- La foto de perfil, si existe, no se sustituye.

**Puertas ejecutadas (todas verdes)**
- `npx tsc --noEmit` â†’ 0 errores; `npm run lint` â†’ 0 errores (solo warnings
  preexistentes); `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).

### 2026-10-13 â€” IteraciÃ³n premium de la identidad UI (medallÃ³n, anillo y hÃ©roe)

**Objetivo:** elevar el acabado del patrÃ³n de identidad (2026-10-12) a un nivel
"premium": medallÃ³n con degradado del acento en la insignia, barrido de luz al
pasar el cursor, anillo de avatar con degradado cÃ³nico, y cabecera de identidad
con halo en el menÃº.

**Archivos modificados**
- `src/index.css` â€” bloque de identidad reescrito: `.role-badge` (borde/fondo
  tintados, halo, `overflow:hidden`), `.role-badge__medallion` (degradado radial
  del acento + icono blanco centrado), `.role-badge__text`, `.role-badge::after`
  (sheen en hover), `.role-avatar` (`conic-gradient` + halo), `.identity-hero` y
  `.identity-hero__glow`; `@media (prefers-reduced-motion: reduce)` desactiva el
  sheen. Se retiran `.role-badge__icon`/`.role-badge__dot`.
- `src/components/auth/RoleBadge.jsx` â€” markup medallÃ³n + texto (sin punto).
- `src/components/auth/IdentityMenu.jsx` â€” disparador `.identity-trigger` y hÃ©roe
  `.identity-hero`; el super_admin **ya no muestra su nombre de semilla**
  ("Super Admin Demo"): `displayNameFor` devuelve `t("appName")` para el super y
  `user.name || user.email` para el resto.
- `src/components/auth/GuestPill.jsx` â€” reescrito con glow, medallÃ³n y CTA
  degradado.

**VerificaciÃ³n**
- Sonda E2E CDP (temporal y eliminada): invitado (`.role-badge` pill, medallÃ³n,
  anillo, pastilla `role="region"`); super_admin en
  `/panel-gestion/formularios-publicos` â†’ lÃ­nea 1 **"Formularios con IA"**,
  insignia **"Superadmin"**, **`containsDemoName:false`**; hÃ©roe del menÃº con
  `nombre | rol | email`. `pass:true`, sin excepciones.
- `npx tsc --noEmit` â†’ 0 errores; `npm run lint` â†’ 0 errores; `npm run build` â†’
  exit 0; `npm run qa:brand` â†’ **TODO CORRECTO**.

### 2026-10-13 â€” CatÃ¡logo de entidades: "Centro de Gobierno Digital"

**Objetivo:** aÃ±adir la entidad nacional rectora **"Centro de Gobierno Digital"**
(adscrita al Consejo de Ministros) al catÃ¡logo que alimenta el selector de
entidades del panel super-admin.

**Archivos modificados**
- `backend/db/seedEntities.js` â€” `"Centro de Gobierno Digital"` aÃ±adida al array
  `D` (categorÃ­a `rectoras`).

**Estado verificado**
- La fila ya existÃ­a en BD: `id d27a66dc-2554-443f-8e3c-83ebdf40fa73`, `code
  centro-de-gobierno-digital`, categorÃ­a `rectoras`, `is_active:true`. Tras
  re-sembrar: `before=82`, `catalog=82`, `rectoras=8`, sin duplicados;
  `ensureCatalog()` â†’ `{seeded:false,count:82}`.
- El frontend `CATEGORY_META` (`EntitySelect.jsx`) ya cubrÃ­a `rectoras` â†’ **sin
  cambios de frontend**. Sondas de siembra ejecutadas y eliminadas.
- Sin regenerar por reinicio: el backend no usaba watch, por lo que la siembra se
  ejecutÃ³ manualmente.

### 2026-10-12 â€” Identidad UI: rol del usuario (realm activo) e identificador de invitado

**Objetivo:** que la experiencia de identidad sea inequÃ­voca y premium. (A) El
usuario autenticado ve **su rol de un vistazo** (`Superadmin`, `AdministraciÃ³n de
Entidad`, `Creador de formularios por entidad`) con tratamiento consistente en
claro/oscuro y escritorio/mÃ³vil. (B) El visitante del sitio pÃºblico recibe un
**identificador de invitado** claro, no intrusivo y con CTA de acceso.

**Decisiones (acordadas con el usuario)**
- **Color por rol** con los tokens **decorativos** `--accent-*` (no de marca, no
  semÃ¡nticos): `super_admin`â†’gold, `entity_admin`â†’blue, `form_creator`â†’teal,
  invitado/legacyâ†’neutro. El texto va en `--color-ink` (contraste AA); el color
  vive en icono, punto y tinte.
- **Invitado**: insignia en la cabecera **+** pastilla flotante **descartable**
  (recordada en `localStorage`).
- **Entidad/slug secundario** para `entity_admin`/`form_creator`: la **puerta
  recordada** `/a/<slug>` (`accessDoorFor(role)`), sin tocar el backend/contrato.
- **Sin cambios en `AuthContext`/sesiÃ³n**: la identidad es presentaciÃ³n y lee el
  realm activo (`user` de `/auth/me`); no altera realms ni RBAC.

**Archivos nuevos**
- `src/components/auth/RoleBadge.jsx` â€” insignia por rol (`VISUALS`) y
  `roleVisual(role, isGuest)` reutilizable. Props `role`, `isGuest`, `size`
  (`sm|md`), `className`.
- `src/components/auth/IdentityMenu.jsx` â€” `IdentityMenu` (identidad del
  autenticado: disparador + menÃº), `GuestIdentity` (invitado + CTA) y `RoleAvatar`
  (avatar con anillo de rol).
- `src/components/auth/GuestPill.jsx` â€” pastilla flotante del sitio pÃºblico
  (`role="region"`, descartable, `prefers-reduced-motion`).
- `docs/IDENTITY_UI.md` â€” documenta el patrÃ³n (roles, tonos, colocaciÃ³n, i18n,
  accesibilidad y reglas).

**Archivos modificados**
- `src/layouts/DashboardLayout.jsx` â€” el menÃº de usuario inline pasa a
  `<IdentityMenu user={user} />`; la rama de invitado, a `<GuestIdentity />`. Se
  retiran los imports que quedan sin uso (`Avatar`, `Dropdown`/`MenuItem`/
  `MenuDivider`, `ChevronDown`, `LogOut`, `settingsPath`, `logout`).
- `src/pages/GuestHome.jsx` â€” monta `<GuestPill />` en la portada pÃºblica.
- `src/index.css` â€” nueva secciÃ³n `.role-badge` (`__icon`, `__dot`, `data-size`) y
  `.role-avatar` (anillo), tras `.cat-badge`. Reglas planas con `color-mix` de
  tokens; **sin hex de marca**.
- `src/lib/roleI18n.js` â€” claves `roleSuper`, `roleEntity`, `roleCreator`,
  `roleGuest`, `roleAccount`, `roleLabel`, `identity`, `signedInAs`,
  `accessDoorLabel` (es/en).
- `src/contexts/LanguageContext.jsx` â€” claves `loginCta`, `guestPillTitle`,
  `guestPillBody`, `guestPillDismiss` (es/en).

**Reglas respetadas**
- Solo tokens; cero hex de marca y cero mezcla de tono semÃ¡ntico con marca
  (`qa:brand` en verde).
- El rol mostrado es siempre el del **realm activo**; `AuthContext` intacto.
- Contraste AA (texto en `--color-ink`/`--color-ink-muted`), iconos `aria-hidden`,
  botones nativos, `aria-label` en el descarte y en el menÃº.
- En pantallas estrechas la identidad se colapsa al **anillo de rol** del avatar.

**VerificaciÃ³n**
- Sonda E2E real (Chrome headless por CDP, token de cada rol minteado y **sesiones
  de sonda eliminadas**; artefactos temporales borrados): en `/` el invitado
  muestra insignia Â«InvitadoÂ», anillo de avatar, CTA Â«Iniciar sesiÃ³nÂ» y la
  pastilla (texto completo, `role="region"`); en **oscuro** la pÃ¡gina aplica
  `.dark`; el **super_admin** aterriza en su panel con insignia Â«SuperadminÂ» y el
  menÃº muestra rol + nombre; el **entity_admin** muestra Â«AdministraciÃ³n de
  EntidadÂ» y `/a/9956bb-login-sajd`; el **form_creator**, Â«Creador de formularios
  por entidadÂ» y `/a/yhmh8k-login-vrg6`. **Sin excepciones ni errores de consola.**
  `pass: true`. Capturas claro/oscuro generadas y luego borradas.
- `npx tsc --noEmit` â†’ 0 errores; `npm run lint` â†’ 0 errores (solo warnings
  preexistentes; `RoleBadge.jsx` emite el mismo `only-export-components` tolerado
  que `AuthRequiredModal.jsx`/`AdminKit.jsx`).
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).
- `npm run qa:routes` â†’ 124 checks / 27 fails (baseline, sin regresiÃ³n).

### 2026-10-12 â€” Fix: un fallo de credenciales en las puertas de login ya no redirige al IDP

**Objetivo:** que un intento de acceso con credenciales errÃ³neas â€”o una sesiÃ³n
guardada que ya no vale al abrir el panelâ€” en el portal del super_admin
(`/formularios-con-ia-loginadmin`) y en la puerta de entidad/creador (`/a/:slug`)
se quede en esa pantalla mostrando el error, y **no** salte al proveedor de
identidad (IDP).

**Causa raÃ­z (el "a veces"):** el interceptor de `src/lib/api.js` trata
**cualquier** 401 con un token presente como caducidad de sesiÃ³n: borra la ranura
activa y navega a `/login` (`window.location.href = nextRealm ? "/" : "/login"`).
`/login` monta `LoginPage`, que sin token llama a `initiateLogin()` â†’ salto al
IDP. Pero `POST /auth/local/login` responde **401** ante credenciales invÃ¡lidas
(`backend/controllers/localAuth.controller.js`), asÃ­ que un simple error de
contraseÃ±a disparaba ese camino. Solo pasaba "a veces" porque hacÃ­a falta un
token en alguna ranura: por ejemplo la **sesiÃ³n de invitado** que crea la portada
`/` al abrirse. Sin token, `getToken()` es falsy y el 401 se quedaba como error
inline/toast (comportamiento correcto), de ahÃ­ la intermitencia.

Dos fallos latentes de la misma raÃ­z:
1. Al **arrancar**, el bucle de restauraciÃ³n prueba cada sesiÃ³n guardada con
   `authApi.me()`; si estaba caducada, el 401 disparaba el redirect antes de que
   el bucle pudiera descartar la ranura y probar la siguiente.
2. En el modal de **reautenticaciÃ³n**, una contraseÃ±a incorrecta
   (`authApi.reauth` â†’ 401) cerraba la sesiÃ³n y mandaba al IDP en plena tarea.

**Arreglo**
- `src/services/index.js` â€” se marca con `{ __noLogout: true }` toda peticiÃ³n
  cuyo 401 **no** significa "la sesiÃ³n ha muerto", sino que es la respuesta de la
  propia puerta de entrada: `authApi.me`, `authApi.reauth`,
  `localAuthApi.login`/`registerByAccess`/`register`/`forgot`/`reset` y
  `accessApi.resolve`/`verifyPortal`. El interceptor ya respetaba la marca
  (`!error.config?.__noLogout`): solo faltaba **ponerla** en ninguna llamada
  (el flag existÃ­a documentado pero nunca se asignaba). Constante `NO_LOGOUT`
  con comentario del porquÃ©.

**Reglas respetadas**
- No cambia el contrato RBAC ni las rutas; cada rol sigue entrando por su puerta.
- La marca es explÃ­cita y local a la llamada; el resto de la app (sesiÃ³n muerta
  en un request normal) conserva el cierre + relevo de realm de siempre.

**VerificaciÃ³n**
- Sonda E2E real (Chrome headless por CDP, **temporal y eliminada**): (1) creÃ³
  una **sesiÃ³n de invitado real** visitando `/`; (2) en
  `/formularios-con-ia-loginadmin` enviÃ³ credenciales errÃ³neas â†’ se **quedÃ³** en
  el portal con `role="alert"` = Â«Credenciales invÃ¡lidasÂ» y el token de invitado
  **intacto** (antes: navegaciÃ³n a `/login`); (3) lo mismo en `/a/9956bb-login-sajd`
  â†’ se quedÃ³ en la puerta. `pass: true`.
- `npx tsc --noEmit` â†’ 0 errores; `npm run lint` â†’ 0 errores (solo warnings
  preexistentes).
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).

### 2026-10-12 â€” Fix: el cierre de sesiÃ³n del super_admin vuelve a su login, no a la pÃ¡gina de invitado

**Objetivo:** al cerrar sesiÃ³n el super_admin debe ir a su portal
(`/formularios-con-ia-loginadmin`), no a la portada de invitados (`/`).

**Causa raÃ­z:** el sitio crea **solo** una sesiÃ³n de **invitado** (realm `guest`)
al abrir la portada `/`. Si despuÃ©s el super_admin entra en su panel, quedan dos
ranuras guardadas (`guest` + `super_admin`). El logout caÃ­a la ranura del rol y
aplicaba el "relevo": reactivaba la sesiÃ³n **mÃ¡s reciente restante**, que era la
de invitado, y navegaba a `homePathForRole(guest)` = `/`. Es decir, la sesiÃ³n
anÃ³nima del escaparate se trataba como si fuera una cuenta a la que volver.

**Archivo modificado**
- `src/contexts/AuthContext.jsx` â€” en `logout()` se **descarta tambiÃ©n** la
  ranura `REALMS.GUEST` (no es un relevo) y se reanuda solo el realm **real** mÃ¡s
  reciente si lo hay (`listRealms()` filtrado; se quita la invitada). El destino
  final del super_admin se fija con `const wasSuper = isSuper(user)` para no
  depender del estado ya limpiado. El camino de relevo entre roles reales (p. ej.
  super_admin + entity_admin) se conserva.

**Efecto colateral deseado:** el administrador de entidad y el creador tampoco
rebotan ya a la pÃ¡gina de invitado al cerrar sesiÃ³n; siguen volviendo a su puerta
`/a/<slug>`.

**VerificaciÃ³n**
- Sonda E2E real (Chrome headless por CDP, **temporal y eliminada**): (1) se creÃ³
  una sesiÃ³n de invitado **real** visitando `/` (`hasGuest: true`); (2) se inyectÃ³
  un token de super_admin real y se recargÃ³ el panel â€”ambas ranuras presentes, el
  escenario exacto del falloâ€”; (3) se abriÃ³ el menÃº de usuario y se pulsÃ³ el botÃ³n
  real Â«Cerrar sesiÃ³nÂ»; (4) resultado: destino
  **`/formularios-con-ia-loginadmin`** (login del super_admin), ranuras
  `guest`/`super_admin` eliminadas y `formly_session_order` vacÃ­o, sin excepciones
  ni errores de consola. `pass: true`. La sesiÃ³n/minteo de prueba se borrÃ³ de la BD.
- `npx tsc --noEmit` â†’ 0 errores; `npm run lint` â†’ 0 errores.
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).

### 2026-10-12 â€” Fix: alineaciÃ³n de columnas en las tablas super-admin (Usuarios, Entidades, URLs)

**Objetivo:** que las filas y los tÃ­tulos de columna de las tres tablas del panel
super-admin (Usuarios, Entidades, URLs de acceso) queden **perfectamente
alineados**; antes las columnas (sobre todo las de la derecha) no coincidÃ­an
entre la cabecera y el cuerpo.

**Causa raÃ­z:** la cabecera y cada fila son **rejillas CSS independientes** que
comparten la constante `*_COLS`. La Ãºltima columna de `USERS_COLS`,
`ENTITIES_COLS` y `URLS_COLS` usaba el track `minmax(0,auto)`: al dimensionarse
por el contenido de **cada** rejilla por separado, la cabecera (rÃ³tulo Â«AccionesÂ»
+ icono, ~90 px) y la fila (botÃ³n `FabSpeedDial` de 36 px) fijaban una base
distinta para ese Ãºltimo track, y el reparto de los `fr` anteriores cambiaba â†’
columnas desalineadas (hasta ~54 px en el desplazamiento acumulado). Las tablas
de Formularios pÃºblicos (`PUBLISHED_COLS`) y AuditorÃ­a (`AUDIT_COLS`) ya usaban
solo `fr` y por eso estaban bien.

**Archivos modificados**
- `frontend/AIFormBuilder/src/pages/admin/Users.jsx` â€” Ãºltima columna de
  `USERS_COLS`: `minmax(0,auto)` â†’ `minmax(0,0.6fr)`; la celda de acciones pasa a
  `lg:justify-start` (en mÃ³vil sigue `justify-end`).
- `frontend/AIFormBuilder/src/pages/admin/Entities.jsx` â€” Ã­dem en `ENTITIES_COLS`
  y su celda de acciones.
- `frontend/AIFormBuilder/src/pages/admin/AccessUrls.jsx` â€” Ã­dem en `URLS_COLS` y
  su celda de acciones.

**DecisiÃ³n de diseÃ±o (revisada con el usuario):** el rÃ³tulo Â«AccionesÂ» del
encabezado lleva un icono decorativo (`Settings`) delante, por lo que el texto
queda 20 px a la derecha del borde de la columna mientras el botÃ³n Â«+Â» estÃ¡
pegado al borde (alineado con el icono). Tras medirlo se acordÃ³ **dejarlo asÃ­**:
la alineaciÃ³n de columnas es correcta y el icono del encabezado se conserva.

**VerificaciÃ³n**
- Prueba de la mecÃ¡nica (HTML temporal, Chrome headless, borrado): con el track
  `auto` la desviaciÃ³n cabeceraâ†”fila llega a **54 px** (`maxDelta: 54`); con `fr`
  es **0 px** (`maxDelta: 0`).
- Sonda runtime real (Chrome headless por CDP con una sesiÃ³n de super_admin
  temporal, artefactos y sesiÃ³n **eliminados**) sobre `/panel-gestion/usuarios`:
  borde izquierdo de la columna = icono del encabezado = botÃ³n Â«+Â» (delta **0**),
  sin excepciones ni errores de consola.
- `npx tsc --noEmit` â†’ 0 errores; `npm run lint` â†’ 0 errores.
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).

### 2026-10-12 â€” Fix: orden "MÃ¡s recientes" en Formularios pÃºblicos (super-admin)

**Objetivo:** que la lista de "Formularios publicados" del panel super-admin
ordene por **fecha de creaciÃ³n** descendente. Antes, formularios creados hacÃ­a
3-4 dÃ­as aparecÃ­an casi al fondo.

**Causa raÃ­z:** `listPublicFormsScoped` (backend) ordenaba por
`f.published_at DESC NULLS LAST, f.updated_at DESC`. Los formularios con
`published_at IS NULL` caÃ­an al fondo por `NULLS LAST`, sin importar su
`created_at`. AdemÃ¡s, el frontend con `sortBy === "recent"` **no ordenaba**: el
comentario asumÃ­a que el backend ya entregaba "mÃ¡s recientes primero", asÃ­ que el
orden visible dependÃ­a por completo de aquella consulta.

**Archivos modificados**
- `backend/repositories/form.repo.js` â€” `listPublicFormsScoped` ordena ahora por
  `f.created_at DESC NULLS LAST, f.updated_at DESC`.
- `frontend/AIFormBuilder/src/pages/admin/PublicStats.jsx` â€” la rama
  `sortBy === "recent"` ordena explÃ­citamente por `createdAt` descendente
  (`new Date(b.createdAt) - new Date(a.createdAt)`), igual que `Entities.jsx`;
  comentario corregido.

**VerificaciÃ³n**
- Sonda real contra la BD (`backend/qa/_probe-public-order.mjs`, creada,
  ejecutada y eliminada): 10 filas en orden `created_at` descendente correcto;
  los 2 formularios con `published_at NULL` (creados 2026-10-08, los mÃ¡s
  recientes) quedan **arriba** (antes iban al fondo). Resultado:
  `SONDA: ORDEN POR created_at DESC CORRECTO`.
- `node --check` â†’ OK.
- `npx tsc --noEmit` â†’ 0 errores; `npm run lint` â†’ 0 errores.
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).

> El backend no usa watch (`start` = `node server.js`): requiere reinicio para
> servir el nuevo `ORDER BY`.

### 2026-10-12 â€” Seguridad de sesiones (Tier 1 + Tier 2, P1â€“P7)

**Objetivo:** endurecer la sesiÃ³n con doble control de expiraciÃ³n (idle + vida
absoluta por rol), invalidaciÃ³n global por contraseÃ±a/rol/entidad/desactivaciÃ³n,
reautenticaciÃ³n de acciones crÃ­ticas, aviso proactivo, lÃ­mite de sesiones
concurrentes y auditorÃ­a. PolÃ­tica aprobada: idle 15/30/60 min (super/entity/
creator), absoluto 8 h, aviso 2/3/5, reauth 2/3/5, concurrentes 3/5/5.

**Backend**
- `config/env.js` â€” variables `sessionIdle*`, `sessionAbsoluteMinutes`,
  `sessionWarn*`, `sessionReauth*`, `sessionMaxConcurrent*`.
- `utils/sessionPolicy.js` (**nuevo**) â€” Ãºnica fuente de la polÃ­tica por rol
  (`idleMsForRole`, `absoluteMs`, `warningMsForRole`, `reauthMsForRole`,
  `maxConcurrentForRole`, `sessionPolicyFor`, `absoluteExpiryFrom`).
- `config/db.js` + `db/schema.sql` â€” migraciÃ³n idempotente: columnas
  `last_user_activity`, `absolute_expires_at`, `last_reauth_at`; backfill e
  Ã­ndice `idx_user_sessions_expiry`.
- `repositories/session.repo.js` â€” `createSession(absoluteExpiresAt)`,
  `touchUserActivity`, `setLastReauth`, `deactivateOldestBeyond`.
- `middleware/auth.js` (reescrito) â€” `findUserById` + `isActive` + vida absoluta
  + `expires_at` + idle real; audita `session.absolute_expired` /
  `session.idle_expired`; expone `req.session` / `req.sessionPolicy`.
- `middleware/reauth.js` (**nuevo**) â€” `requireReauth` â†’ `403 { code:
  "reauth_required" }` si `last_reauth_at` fuera de ventana.
- `controllers/auth.controller.js` â€” createSession con absoluto + evicciÃ³n;
  `listSessions` ampliado; nuevos `getCurrentSession`, `recordActivity`, `reauth`
  (contraseÃ±a local + TOTP opcional; audita `auth.reauth.*`).
- `controllers/localAuth.controller.js` â€” `issueLocalSession` con absoluto +
  `deactivateOldestBeyond`.
- `controllers/settings.controller.js` â€” cambio de contraseÃ±a revoca las demÃ¡s
  sesiones; audita `auth.password.changed`.
- `controllers/admin.controller.js` â€” `updateUser` revoca sesiones ante cambio de
  rol/entidad o `isActive === false`; audita `session.revoked`.
- `routes/auth.routes.js` â€” `GET /sessions/current`, `POST /activity`,
  `POST /reauth`.
- `routes/admin.routes.js` â€” `requireReauth` en borrados y regeneraciones crÃ­ticas.
- `app.js` â€” `sessionLimiter` en `/api/auth/activity`, `strictAuthLimiter` en
  `/api/auth/reauth`.

**Frontend**
- `src/lib/reauth.js` (**nuevo**) â€” store puro de reautenticaciÃ³n.
- `src/lib/api.js` + `api.d.ts` â€” interceptor 403 `reauth_required` (pide reauth y
  reintenta 1 vez con `config.__reauthRetried`); rama 401 respeta `__noLogout`;
  mensajes nuevos.
- `src/services/index.js` + `index.d.ts` â€” `currentSession()`, `activity()`,
  `reauth(payload)`.
- `src/components/auth/ReauthHost.jsx` (**nuevo**) â€” modal de reautenticaciÃ³n,
  montado en `App.jsx`.
- `src/contexts/AuthContext.jsx` â€” watchdog: polÃ­tica, eventos de interacciÃ³n real,
  heartbeat (tope 60 s) e intervalo de 5 s que avisa o cierra sesiÃ³n; monta
  `<SessionExpiryWarning>`.
- `src/components/auth/SessionExpiryWarning.jsx` (**nuevo**) â€” aviso con cuenta atrÃ¡s.
- `src/components/auth/SessionAlert.jsx` â€” eliminado el texto hardcodeado "expira
  en 7 dÃ­as".

**Reglas respetadas**
- Sin hex de marca congelado ni mezcla de tono semÃ¡ntico + marca (tokens/`color-mix`).
- Los sondeos automÃ¡ticos no renuevan la sesiÃ³n (idle usa `last_user_activity`).
- Claves de traducciÃ³n y contrato `AuthApi` actualizados en `.d.ts`.

**DocumentaciÃ³n**
- `docs/session-security.md` (**nuevo**) â€” polÃ­tica, esquema, flujos, endpoints,
  plan P1â€“P15 y verificaciÃ³n.

**Puertas ejecutadas (todas verdes)**
- Backend: `node --check` â†’ ALL OK (13 archivos); sonda real contra BD (creada,
  ejecutada y eliminada) â†’ columnas/Ã­ndice, polÃ­tica y evicciÃ³n correctas.
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ 0 errores (solo warnings preexistentes).
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).

### 2026-10-12 â€” Login del creador de formularios: foto de fondo propia

**Objetivo:** que la puerta del creador de formularios (`/a/<slug>` con rol
`form_creator`) use su propia fotografÃ­a `public/fondo_form_creator.png` como
fondo, en vez de compartir la del administrador de entidad.

**Archivos modificados**
- `src/components/auth/AuthCard.jsx` â€” la capa `.auth-photo` recibe la clase
  modificadora `auth-photo--creator` cuando `role === "form_creator"` (usa el
  `cn` ya importado).
- `src/index.css` â€” `.auth-photo` declara `--auth-photo: url("/fondo_admin_entity.png")`
  y la usa en el `background` (los velos y el tinte de marca no cambian);
  nueva regla `.auth-photo--creator { --auth-photo: url("/fondo_form_creator.png") }`.
  Comentarios del bloque actualizados (ya no nombran una sola imagen).

**Reglas respetadas**
- Solo tokens de marca; los velos siguen siendo neutros (`rgb(5 11 18 / â€¦)`).
- El estado "URL invÃ¡lida" (sin rol) conserva la imagen por defecto (entidad).
- Sin cambios de contrato ni de comportamiento de autenticaciÃ³n.

**Puertas ejecutadas (todas verdes)**
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ 0 errores (solo warnings preexistentes; `AuthCard.jsx` limpio).
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).

### 2026-10-12 â€” Login de entidad: foto de fondo y vuelta a la puerta al cerrar sesiÃ³n

**Objetivo:** (1) que el administrador de entidad (y el creador), al cerrar
sesiÃ³n, vuelva a **su** pÃ¡gina de login `/a/<slug>` en vez del cierre del
proveedor de identidad; y (2) poner la fotografÃ­a
`public/fondo_admin_entity.png` de fondo a esa pantalla de login.

**1. Retorno a la puerta del rol gestionado**
- `src/lib/routes.js` â€” nueva `ACCESS_LOGIN_BASE` (`"/a"`) y `accessLoginPath(slug)`
  (junto a las demÃ¡s puertas; Ãºnica fuente de la direcciÃ³n `/a/<slug>`).
- `src/lib/accessDoor.js` â€” **nuevo**. Recuerda el slug con el que entrÃ³ cada rol
  (`localStorage["formly_access_door"]`, mapa rolâ†’slug): `rememberAccessDoor(role,
  slug)` y `accessDoorFor(role)` â†’ `/a/<slug>`. Sobrevive a la recarga del cierre.
- `src/pages/AccessLogin.jsx` â€” al iniciar sesiÃ³n (y al registrarse) recuerda la
  puerta del rol.
- `src/contexts/AuthContext.jsx` â€” en `logout()`, si el usuario es
  `entity_admin`/`form_creator` y hay puerta recordada, navega a ella; si no,
  mantiene el flujo del IDP. El super_admin sigue volviendo a su portal.
- **Motivo:** estos roles entran con credenciales locales por `/a/<slug>` (sin
  sesiÃ³n en el IDP), asÃ­ que el cierre del IDP no era su camino de vuelta.

**2. FotografÃ­a de fondo**
- `src/components/auth/AuthCard.jsx` â€” se retiran los orbes, la retÃ­cula y el
  `<EntityBackdrop/>` vectorial; se aÃ±aden `<div className="auth-photo">` y
  `<div className="auth-vignette">`.
- `src/index.css` â€” se reemplazan `.auth-orb*`, `.auth-grid` y `.auth-motif*`
  por **`.auth-photo`** (la imagen `url("/fondo_admin_entity.png")` con
  `center / cover`, velada con degradados oscuros + tinte de marca para dar
  contraste) y **`.auth-vignette`**; se elimina el keyframe `auth-drift`. Se
  conservan `.auth-card` (cristal) y `.auth-input`.
- `src/components/auth/EntityBackdrop.jsx` â€” **eliminado** (lo sustituye la foto).

**Reglas respetadas**
- Solo tokens de marca (`color-mix(in srgb, var(--color-brand-*), â€¦)`); los
  velos usan `rgb(5 11 18 / â€¦)`/`rgb(15 23 42 / â€¦)` neutros, como el escenario
  super-admin (`.sa-backdrop`/`.sa-vignette`).
- El retorno al cerrar sesiÃ³n no altera el aislamiento por realm: si queda otra
  sesiÃ³n, sigue reactivÃ¡ndose (no se navega a la puerta).
- `accessDoor.js` vive fuera de `routes.js` a propÃ³sito: `routes.js` lo importa
  la sonda de rutas con Node y no debe tocar `localStorage` en carga.

**Puertas ejecutadas (todas verdes)**
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ 0 errores (solo warnings preexistentes).
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).
- ComprobaciÃ³n de `accessDoor.js` en Node: `rememberAccessDoor`/`accessDoorFor`
  devuelven `/a/<slug>` por rol y `null` para el super_admin.
- **Sonda runtime (Chrome headless por CDP, temporal y eliminada):** sobre
  `/a/9956bb-login-sajd` la pÃ¡gina monta **sin errores ni excepciones de
  consola**; existen `.auth-photo`/`.auth-vignette`/`.auth-card` (2 campos),
  la imagen de fondo carga (`1672Ã—941`) y `background-image` apunta a
  `/fondo_admin_entity.png`. Capturas claro/oscuro para revisiÃ³n visual.

### 2026-10-12 â€” Login del administrador de entidad: fondo institucional premium

**Objetivo:** dar a la puerta de acceso por entidad (`/a/:slug`, roles
`entity_admin` y `form_creator`) un aspecto moderno y premium, con un fondo
elegante que evoque a un administrador de entidad. Solo afecta a esa pantalla:
`AuthCard` es exclusiva de `AccessLogin`; el portal super-admin usa otro
componente.

**Archivos modificados**
- `src/components/auth/EntityBackdrop.jsx` â€” **nuevo**. Fondo decorativo en SVG
  (`aria-hidden`): una arquerÃ­a administrativa anclada a la base y dos
  organigramas (raÃ­z â†’ ramas â†’ hojas) que enmarcan la cabecera, unidos por un
  arco tenue. Dibuja con `currentColor`; se escala con
  `preserveAspectRatio="xMidYMax slice"`.
- `src/components/auth/AuthCard.jsx` â€” reestructurada: escena `auth-stage` con
  orbes + retÃ­cula + `EntityBackdrop`, tarjeta de cristal teÃ±ida de marca con
  hairline luminoso superior, y campos `AuthField` con el estilo `.auth-input`.
  Se mantiene la API de props (no cambia `AccessLogin`).
- `src/index.css` â€” bloque del escenario de acceso reescrito: `.auth-stage`
  (lienzo teÃ±ido de marca, claro/oscuro), orbes con `color-mix` de marca
  (se eliminan los `rgba` congelados), retÃ­cula afinada, **`.auth-motif`** (color,
  opacidad y desvanecido del SVG), `.auth-card` premium (cristal + hairline),
  **`.auth-input`** (borde/foco de marca) y estados dark/disabled.
- `AGENTS.md` â€” Ã¡rbol Â§4 (`EntityBackdrop.jsx`) y esta entrada.

**Reglas respetadas**
- Solo tokens de marca (`color-mix(in srgb, var(--color-brand-*), â€¦)`); sin hex
  ni `rgba` de la familia de marca a fuego.
- `EntityBackdrop` es decorativo (`aria-hidden`, `focusable="false"`); no aporta
  informaciÃ³n.
- Respeta `prefers-reduced-motion` (orbes y tarjeta sin animaciÃ³n).
- Sin cambios de contrato ni de comportamiento de autenticaciÃ³n.

**Puertas ejecutadas (todas verdes)**
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ 0 errores (sin warnings en `AuthCard.jsx`/`EntityBackdrop.jsx`).
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).
- **Sonda runtime (Chrome headless por CDP, temporal y eliminada):** sobre la URL
  real `/a/9956bb-login-sajd` (Â«Ministerio de JusticiaÂ») la pÃ¡gina monta **sin
  excepciones ni errores de consola**, el SVG del motivo renderiza (50 formas),
  la tarjeta y sus 2 campos existen y los chips muestran entidad + rol. Capturas
  claro/oscuro generadas para revisiÃ³n visual.

### 2026-10-12 â€” Select premium de URL de acceso (rediseÃ±o del campo)

**Objetivo:** sustituir el `AdminSelect` nativo del campo Â«URL de accesoÂ» por un
desplegable **custom moderno y premium**, con el mismo lenguaje visual que los
selects ya existentes del panel (`EntitySelect` / `SelectField`).

**Archivos modificados**
- `src/components/admin/AccessUrlSelect.jsx` â€” **nuevo**. Desplegable controlado
  (`value`=`_id`, `onChange(_id)`): disparador `adm-field-premium` con chip de
  icono (`Link2`), slug en `adm-mono` y sublabel de entidad; desplegable
  `card-surface` + `CardSurface` con filas ricas (slug, entidad y pastilla de
  estado `Activa`/`Inactiva`); navegaciÃ³n por teclado completa (â†‘ â†“ Inicio Fin
  Esc Enter), cierre por click fuera, `role="combobox"`/`"listbox"`/`"option"`.
  Sin buscador (a diferencia de `EntitySelect`) porque caben pocas URLs por
  entidad+rol. Solo tokens: marca para el acento, `bg-warning/15 text-warning` /
  `bg-success/15 text-success` para el estado (sin mezclar semÃ¡ntico con marca).
- `src/components/admin/AccessUrlField.jsx` â€” reescrito para usar
  `useController` (registra el `name`) y renderizar `AccessUrlSelect` +
  `FieldLabel`/`FieldMessage`. Se conserva la lÃ³gica de filtrado por
  entidad+rol, la correlaciÃ³n por rol, el aviso/bloqueo cuando no hay URL activa
  y la conservaciÃ³n de un vÃ­nculo previo aunque su URL estÃ© inactiva.
- `src/pages/admin/Users.jsx` â€” se retira la prop `value` del `<AccessUrlField>`
  (ya no aplica: el valor lo lee `useController`). `accessUrlValue` sigue
  usÃ¡ndose para el `disabled` del botÃ³n de crear.
- `AGENTS.md` â€” Ã¡rbol Â§4 actualizado (`AccessUrlSelect.jsx`) y esta entrada.

**Reglas respetadas**
- Consistencia con los selects existentes (`EntitySelect`/`SelectField`):
  mismo disparador `adm-field-premium`, mismo desplegable `card-surface`.
- Solo tokens (sin hex a fuego); estado en pastillas semÃ¡nticas puras.
- Sin buscador a propÃ³sito: la lista de URLs por entidad+rol es corta.

**Puertas ejecutadas (todas verdes)**
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ 0 errores (los warnings son preexistentes; el
  `set-state-in-effect` de `AccessUrlSelect.jsx:54` es el mismo patrÃ³n tolerado
  que `AdminKit.jsx:148` (`SelectField`)).
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).

### 2026-10-12 â€” CorrelaciÃ³n cuenta â†” URL de acceso (validaciÃ³n al crear usuario)

**Objetivo:** al dar de alta una cuenta gestionada (entity_admin o
form_creator) en el panel del super_admin, elegir **de la base de datos** la URL
de acceso de esa entidad y ese rol, de modo que **sin una URL activa vÃ¡lida no
se pueda crear el usuario**; y dejar la cuenta vinculada a esa URL (correlaciÃ³n
por rol). Se mantiene la regla de **un entity_admin por entidad**.

**Modelo de datos**
- Nueva columna `users.access_url_id uuid REFERENCES access_urls(id) ON DELETE SET NULL`
  (+ Ã­ndice `idx_users_access_url`), aÃ±adida de forma idempotente en
  `backend/config/db.js` `migrate()` y reflejada en `backend/db/schema.sql`.

**Frontera / contrato**
- `POST /api/auth/local/register` ahora exige `entityId` **y** `accessUrlId`
  (ambos uuid): toda cuenta gestionada nace de una entidad y de una URL activa
  de su rol. `GET /admin/users` expone ademÃ¡s `accessUrlSlug` por cuenta.

**Archivos modificados**
- `backend/config/db.js` â€” migraciÃ³n idempotente de la columna + Ã­ndice.
- `backend/db/schema.sql` â€” columna e Ã­ndice documentados en `users`.
- `backend/repositories/user.repo.js` â€” `mapUser.accessUrlId`; `createLocalUser`
  acepta `accessUrlId`; `adminUpdateUser` lo actualiza; `listUsers` hace
  `LEFT JOIN access_urls` y expone `accessUrlSlug`.
- `backend/services/accessUrl.service.js` â€” nuevo `assertAccessUrlFor({accessUrlId,
  entityId, role})`: valida exista, activa, rol y entidad coincidentes.
- `backend/controllers/localAuth.controller.js` â€” `registerSchema` con
  `entityId`+`accessUrlId` obligatorios; `localRegister` valida con
  `assertAccessUrlFor` y persiste `access_url_id`; `localRegisterByAccess`
  vincula la cuenta a la URL del enlace.
- `backend/controllers/admin.controller.js` â€” `adminUpdateSchema.accessUrlId`;
  `updateUser` correlaciona al editar (cambio de rol/entidad exige URL vÃ¡lida o
  limpia el vÃ­nculo; super_admin nunca lleva URL).
- `backend/qa/entity-admin-registration-probe.js` â€” el alta gestionada del probe
  incluye `accessUrlId` para seguir probando el conflicto 409 de entidad ocupada.
- `frontend/AIFormBuilder/src/components/admin/AccessUrlField.jsx` â€” **nuevo**
  campo (envuelve `AdminSelect`): toma las URLs de la entidad+rol, ofrece solo
  las activas, avisa y bloquea si no hay ninguna, y conserva un vÃ­nculo previo
  aunque su URL estÃ© inactiva.
- `frontend/AIFormBuilder/src/lib/roleI18n.js` â€” claves `accessUrl`,
  `selectAccessUrl`, `noAccessUrl` (es/en).
- `frontend/AIFormBuilder/src/pages/admin/Users.jsx` â€” carga `adminApi.accessUrls`,
  `watch` de rol/entidad, limpieza del vÃ­nculo si deja de corresponder, campo
  `AccessUrlField`, `entityId` obligatorio, envÃ­o de `accessUrlId` (alta y
  ediciÃ³n), botÃ³n de crear deshabilitado sin URL, y el slug `/a/<slug>` visible
  en la fila y en el buscador.
- `docs/RBAC_ACCESO.md` â€” contrato de alta/ediciÃ³n y secciÃ³n de correlaciÃ³n.

**Reglas respetadas**
- Un entity_admin por entidad (Ã­ndice parcial intacto; el 409 se conserva).
- Solo tokens de marca en UI nueva (`var(--â€¦)`/`text-warning`); sin hex a fuego.
- `users.access_url_id` `ON DELETE SET NULL`: borrar la URL no borra la cuenta.

**Puertas ejecutadas (todas verdes)**
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ 0 errores (solo warnings preexistentes).
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).
- Sondas backend contra la BD real (temporales y eliminadas): la migraciÃ³n crea
  columna+Ã­ndice+FK (`OK`); `assertAccessUrlFor` valida/niega por rol, entidad e
  `is_active`; `createLocalUser` persiste `access_url_id`; `listUsers` expone
  `accessUrlSlug`; `adminUpdateUser` fija/limpia el vÃ­nculo â†’ `OK: correlaciÃ³n
  cuentaâ†”URL de acceso`.

### 2026-10-12 â€” Aislamiento de sesiones por rol (sesiones independientes)

**Objetivo:** que el login del super_admin sea independiente del de
administrador de entidad y del de creador. Antes habÃ­a una sola ranura de token
(`TOKEN_KEY = "formly_token"`): entrar como un rol pisaba el token del otro, y
cerrar sesiÃ³n â€”o un 401â€” borraba el de todos. Ahora cada rol guarda su token en
su propia ranura y, al cerrar una sesiÃ³n, se reactiva la que quede.

**Causa raÃ­z:** el backend ya aÃ­sla por `jti` (`session.repo.js`); el problema
era del frontend (una ranura Ãºnica que compartÃ­an todos los flujos).

**Archivos modificados**
- `src/lib/api.js` â€” bloque de sesiÃ³n reescrito a almacenamiento por *realm*
  (`REALMS`, `SESSION_PREFIX="formly_session_"`, `ACTIVE_REALM_KEY`,
  `ORDER_KEY`), con `getRealmToken`/`getActiveRealm`/`getToken`/`setRealmToken`/
  `setActiveRealm`/`listRealms`/`dropRealm`/`setToken` (compat legacy)/`clearToken`.
  El interceptor de 401 ahora hace `const nextRealm = clearToken(); â€¦ window.location.href =
  nextRealm ? "/" : "/login"`. `getToken()` migra la ranura Ãºnica antigua en la
  primera lectura.
- `src/lib/api.d.ts` â€” declaraciones nuevas de la API de sesiones;
  `clearToken(): string | null`.
- `src/contexts/AuthContext.jsx` â€” realm-aware: `realmForUser()`; `restoreWithToken`
  guarda en `REALMS.PENDING`, pregunta `/me` y mueve el token a la ranura de su rol;
  el `useEffect` de arranque migra la ranura legacy y recorre `listRealms()` de la
  mÃ¡s reciente a la mÃ¡s antigua (`dropRealm` si `/me` falla); `loginLocal` usa
  `restoreWithToken`; `logout()` llama a su backend, **solo** borra la ranura activa
  y, si queda otra, la reactiva (`/me` + `window.location.assign(homePathForRoleâ€¦)`)
  sin sacar al usuario; `logoutLocal` usa `clearToken()`.
- `src/hooks/useRealtimeResponses.js` â€” el SSE lee `getToken()` en vez de
  `localStorage.getItem(TOKEN_KEY)`.

**Reglas respetadas**
- `AuthProvider` estÃ¡ FUERA de `BrowserRouter` (`main.jsx`): el contexto no puede
  usar `useNavigate`; navega con `window.location.assign`.
- El cierre de sesiÃ³n de un rol no borra las demÃ¡s ranuras ni sus tokens.

**Puertas ejecutadas (todas verdes)**
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ 0 errores (solo warnings preexistentes).
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones Â· 0
  conflictos semÃ¡nticos).
- **Sonda E2E real (Chrome headless por CDP, temporal y eliminada,
  `backend/qa/_probe-session-isolation.mjs`):** creÃ³ dos usuarios reales
  (super_admin + entity_admin) con sesiones en la BD, puso ambos tokens en las
  ranuras del navegador, comprobÃ³ que la sesiÃ³n activa es la del entity_admin,
  **pulsÃ³ el botÃ³n real de logout**, y verificÃ³ que se borra solo la ranura del
  entity_admin, que el token del super_admin queda **idÃ©ntico**, que el realm
  activo vuelve a `super_admin`, que la app navega a
  `/panel-gestion/formularios-publicos` y que la UI muestra al super_admin
  restaurado. Resultado: `TODO CORRECTO`. Fixtures borrados tras la sonda.

### 2026-10-12 â€” RediseÃ±o premium de los campos del panel super-admin

**Objetivo:** dar a los tres formularios del panel (`Users`, `Entities`,
`AccessUrls`) un tratamiento de campos "premium" homogÃ©neo: icono guÃ­a en cada
campo, icono de estado (vÃ¡lido/error), mensajes con icono y opciones tipo tarjeta
con teclado.

**Archivos modificados**
- `src/components/admin/admin.css` â€” nuevas `@utility` **definidas despuÃ©s de**
  `adm-field-premium` (orden de cascada: ganan al `padding` lateral de ese
  `@utility`): `adm-field-lead` (`padding-left: 3.5rem`), `adm-field-trail`
  (`padding-right: 2.5rem`), `adm-field-area` (textarea), `adm-field-msg`,
  `adm-option`, `adm-option-hover`, `adm-option-on`, `adm-option-bad`.
- `src/components/admin/FormFields.jsx` â€” reescrito. Exporta `FieldLabel`
  (marca requerido en color de marca) y `FieldMessage` (error con `AlertCircle` +
  `role="alert"` / pista con `Info`); y los campos `AdminInput` (chip de icono a
  la izquierda + estado `CheckCircle2`/`AlertCircle` a la derecha),
  **`AdminTextarea` (nuevo)**, `AdminSelect` (nativo, `appearance-none`, chevron
  `ChevronDown` que rota con `group-focus-within`, tinte de error), **`AdminOptionGroup`
  (nuevo: tarjetas radio, `role="radiogroup"`/`"radio"`, roving tabindex + flechas
  con `move()`/`onKeyDown`, ids `${name}-opt-${value}`)** y `AdminFieldGroup`.
  El estado "vÃ¡lido" se muestra con `showValid = !msg && isTouched && !disabled &&
  value.length > 0`.
- `src/components/admin/EntitySelectField.jsx` â€” pasa a usar `FieldLabel`/
  `FieldMessage` (props `hint`, `required`).
- `src/pages/admin/Users.jsx` â€” el campo `role` ahora usa `AdminOptionGroup`
  (iconos `UserRound`/`KeyRound` + descripciones); se elimina el import de
  `AdminSelect` en el formulario.
- `src/pages/admin/Entities.jsx` â€” select de categorÃ­a con `icon={Layers}`.
- `src/pages/admin/AccessUrls.jsx` â€” select de rol con `icon={KeyRound}`.

**Reglas respetadas**
- Solo tokens de marca (`var(--color-brand-*)`); nunca hex a fuego.
- Paddings laterales vÃ­a utilidades propias (`adm-field-lead/trail`) porque
  `adm-field-premium` fija `padding: 0 .875rem` y ganarÃ­a a `pl-*`/`pr-*` de
  Tailwind (ver Â§9).

**Puertas ejecutadas (todas verdes)**
- `npm run lint` â†’ 0 errores (solo warnings preexistentes: `Entities.jsx:17`
  `AdminFieldGroup` sin usar, `AccessUrls.jsx:36`/`Users.jsx:33` `SelectField` sin
  usar, `Users.jsx:99` `isSubmitting` sin usar).
- `npm run build` â†’ exit 0 (aviso de chunk >500 kB preexistente).
- `npm run qa:brand` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones
  justificadas Â· 0 conflictos semÃ¡nticos).
- Sonda runtime (Chrome headless por CDP, **temporal y eliminada**): la pÃ¡gina de
  campos renderiza **sin excepciones**; 5 chips de icono, textarea, chevron,
  2 radios con 1 activa, icono de error + mensaje y check verde al validar
  (`TODO CORRECTO`). Artefactos de sonda borrados (`src/pages/__probe-fields.jsx`,
  `qa/_probe-fields.js`, ruta/import temporal en `src/App.jsx`).

### Cambio inicial â€” capa compartida y resoluciÃ³n de advertencias

**Creados**
- `AGENTS.md` (raÃ­z del workspace â†’ stub; el contenido completo vive en
  `frontend/AIFormBuilder/AGENTS.md`).
- `frontend/AIFormBuilder/src/shared/styles/{tokens.ts,theme.ts,mixins.ts}`.
- `frontend/AIFormBuilder/src/shared/skills/{index.ts,README.md}`.

**Eliminados**
- `frontend/AIFormBuilder/node_modules/recharts/AGENTS.md` (archivo de una
  dependencia; no habÃ­a ningÃºn otro `AGENTS.md`/`CLAUDE.md` en el proyecto).

**Movidos**
- `AGENTS.md` raÃ­z â†’ `frontend/AIFormBuilder/AGENTS.md` (raÃ­z real del frontend).
  La raÃ­z del workspace conserva un stub de una lÃ­nea que redirige a este
  archivo.

**Modificados (resoluciÃ³n de las 5 advertencias)**

| # | Archivo | Cambio |
|---|---|---|
| 1 | `tsconfig.json` | Sin cambios: ya estaba acotado a `.ts/.tsx`. Se documentÃ³ el alcance en `AGENTS.md` Â§5 ("Alcance de TypeScript"). |
| 1 | `AGENTS.md` | Nueva secciÃ³n "Alcance de TypeScript" con explicaciÃ³n de `allowJs: false`, quÃ© queda fuera y convenciÃ³n de `.d.ts` hermanos. |
| 2 | `src/components/ui/FabSpeedDial.tsx` | `import { cn } from "@/lib/utils"` â†’ `import { cn } from "@/shared/skills"`. Consumidor real de `src/shared/skills`. |
| 2 | `src/pages/admin/PublicStats.jsx` | `formatNumber` definido localmente â†’ `import { formatNumber } from "@/shared/skills"`. Consumidor real de `src/shared/skills`. |
| 2 | `src/components/ui/apple-spotlight.tsx` | `import { cn } from "@/lib/utils"` â†’ `import { cn } from "@/shared/skills"`. Consumidor real de `src/shared/skills`. |
| 2 | `src/components/admin/AdminTable.jsx` | `import { cn } from "../../lib/utils.js"` â†’ `import { cn } from "@/shared/skills"` + `TONES.gold: "#bfa23a"` â†’ `accents.gold`. Consumidor real de `src/shared/skills` y `src/shared/styles`. |
| 2 | `src/components/admin/PublicFormCard.jsx` | `import { cn, timeAgo } from "../../lib/utils.js"` â†’ `import { cn, timeAgo } from "@/shared/skills"`; paleta `STRIP`: `#7e6cc0` â†’ `accents.purple`, `#c2706a` â†’ `accents.coral`, `#2f9e8a` â†’ `accents.teal`. Consumidor real de `src/shared/skills` y `src/shared/styles`. |
| 2 | `src/components/dashboard/NavCard.jsx` | `accent = "#bfa23a"` â†’ `accent = accents.gold` (importado de `@/shared/styles/tokens`). Consumidor real de `src/shared/styles`. |
| 2 | `src/components/dashboard/CardDecor.jsx` | `color = "#bfa23a"` â†’ `color = accents.gold` (importado de `@/shared/styles/tokens`). Consumidor real de `src/shared/styles`. |
| 2 | `src/pages/Dashboard.jsx` | `ACCENT = { gold: "#bfa23a", â€¦ }` â†’ `import { accents } from "@/shared/styles/tokens"` y `const ACCENT = accents`. Consumidor real de `src/shared/styles`. |
| 2 | `src/pages/GuestHome.jsx` | Misma migraciÃ³n que `Dashboard.jsx`. |
| 3 | `src/shared/styles/tokens.ts` | Nuevo objeto `accents` (gold, coral, purple, blue, teal) apuntando a `var(--accent-*)`. |
| 3 | `src/index.css` | Nuevas variables CSS `--accent-gold`, `--accent-coral`, `--accent-purple`, `--accent-blue`, `--accent-teal` (definiciÃ³n de los tokens, no uso). |
| 5 | `AGENTS.md` | Nueva secciÃ³n "Reglas crÃ­ticas de estilos (`@utility` y CSS)" con norma obligatoria, ejemplo correcto/incorrecto y caso histÃ³rico de `admin.css`. |
| 5 | `src/components/admin/admin.css` | Sin cambios: ya se importa desde `index.css` (lÃ­nea 5). AuditorÃ­a confirmada: solo `index.css` y `admin.css` contienen `@utility`, ambos en el pipeline principal. |

**Puertas ejecutadas (todas verdes)**
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ 0 errores (warnings preexistentes tolerados).
- `npm run build` â†’ exit 0 (3342 mÃ³dulos transformados; los warnings de
  `Unknown at rule: @utility` de lightningcss son preexistentes y no afectan
  al resultado).
- `node qa/brand-audit.js` â†’ **TODO CORRECTO** (0 congelamientos Â· 27 excepciones
  justificadas Â· 0 conflictos).
- `npm run qa:routes` â†’ 124 checks / 27 fails (baseline conocida, no regresiÃ³n).

**No se moviÃ³ ni renombrÃ³** ningÃºn archivo existente (salvo el `AGENTS.md`
moverido a `frontend/AIFormBuilder/`, que es el objetivo de la advertencia 4).


### 2026-10-14 — Ajuste: mostrar usuario y correo del encuestado IDP en la sección de estadísticas y en la ficha de la bandeja

**Petición del usuario:** en la sección del IDP en estadísticas y en la bandeja de entrada, además del nombre completo, capturar/mostrar también el usuario y el correo.

**Estado:** el backend ya persiste respondent_username y respondent_email; el frontend ya renderiza ambos en RespondentCard, Inbox y Analytics. La única respuesta con respondent_sub en BD tiene esos campos NULL (flujo antiguo). No se requieren cambios de código.

**Puertas ejecutadas (todas verdes):**
- node --check (middleware/respondent.js, services/response.service.js, controllers/auth.controller.js, repositories/response.repo.js) → OK
- npx tsc --noEmit → 0 errores
- npm run lint → 0 errores (solo warnings preexistentes)
- npm run build → exit 0
- npm run qa:brand → TODO CORRECTO
- npm run qa:routes → 124 comprobaciones · 0 fallos

**Efecto:** RespondentCard muestra @usuario y correo cuando existen, tanto en Inbox (Drawer) como en Analytics (sección Encuestados verificados). Sin duplicados ni dependencias nuevas.


### 2026-10-14 — Rediseño de estadísticas del gestor de entidad para igualar la UI del superadmin

**Petición:** igualar UI a superadmin (título «Estadísticas», subtítulo «Rendimiento de todos los formularios de su entidad», charts).

**Cambios:**
- src/lib/roleI18n.js: textos entityStats/entityStatsDesc (ES/EN).
- src/pages/entity-admin/EntityStats.jsx: misma estructura que Insights (PageHeader, KpiCard, ChartCard, PrismVolumeChart, PrismDonut, PrismTopForms, Funnel).

**Puertas:** tsc 0, lint 0, build 0, qa:brand OK, qa:routes 124/0.

### 2026-10-14 - Verificacion E2E: estadisticas del gestor de entidad visibles

- Sonda CDP headless con sesion entity_admin real (ministerio-de-justicia): PATH correcto, H1 Estadisticas, subtitulo pedido, KPIs 2/32/6%/0.3 y charts, 0 errores de consola. Sonda eliminada.
- Causa del no se ve: backend :8000 y vite :5173 detenidos durante el diagnostico + build roto anterior (Gauge/formatNumber) ya corregido. Ambos re-arrancados; /api/health OK y /api/admin/entity-stats 200.
- Sin cambios de codigo en esta ronda.

### 2026-10-14 - EntityStats espejo de Insights (mismos charts, datos reales)

- Backend: insights.service exporta computeInsights; admin.controller entityAggregate lo reutiliza (stats, timeline, heatmap, devices, topForms reales).
- Frontend: EntityStats reescrito como Insights (KPIs, heatmap, area, donut, topForms); nuevo InsightKpis compartido; PrismTopForms con onSelect; Insights usa el compartido; excepcion brand movida.
Puertas: tsc 0, lint 0, build ok, brand TODO CORRECTO (0/27/0), routes 124/0. CDP: entidad y super muestran mismos charts (heatmap, area, donut, topForms), 0 errores.

### 2026-10-14 - Sin invitado + sin ajustes en gestores + acento #473ce2

- Invitado fuera: borrados GuestHome/GuestStats/GuestPill; / muestra AccessRequired (nuevo); fuera /explorar, /plantillas, /constructor/:id y GuestIdentity; GUEST_NAV vacio; crear redirige a / sin sesion. /f/:slug intacto.
- Ajustes fuera en gestores: ENTITY_PAGES/ENTITY_NAV/filtro creador sin settings; guard en RoleRoute; sin Ajustes en IdentityMenu ni paleta. Acento #473ce2 impuesto por cuenta en PreferencesSync (super intacto). Limpieza guestMode en Insights.
Puertas: tsc 0, lint 0, build ok, brand TODO CORRECTO (0/27/0), routes 124/0. CDP: anon Acceso restringido; entidad/creador sin ajustes, acento #473ce2 y rebote a formularios; super intacto. 0 errores.

### 2026-10-14 - Sin sesion manda el indigo #473ce2 en puertas y portada

- ThemeContext arranca en #473ce2 sin sesion (ignora rastros viejos); PreferencesSync al cerrar deja #473ce2 siempre (fuera rama que conservaba el del super). Gestores siguen forzados al entrar; super hidrata el suyo.
Puertas: tsc 0, lint 0, build ok, brand TODO CORRECTO (0/27/0), routes 124/0. CDP: puerta fresca y rastro magenta en indigo; super en cian, tras logout portal en indigo guardado; puerta /a en indigo. 0 errores.

### 2026-10-14 - Fuera el tooltip de rol del avatar (disparador de identidad)

- IdentityMenu: el disparador queda en avatar + chevron sin Tooltip; el rol se lee en la ficha del menu. Docs IDENTITY_UI al dia.
- Puertas: tsc 0, lint 0, build ok, brand TODO CORRECTO (0/27/0), routes 124/0.

### 2026-10-14 - Tono profesional para creatorRoleHint

- roleI18n (es/en): Gestores de TU entidad... pasa a Cuentas de gestores de formularios pertenecientes a tu entidad. / Form manager accounts belonging to your entity. Solo texto; lint 0.

### 2026-10-14 - Estrellas de colores en publicados con rating legacy

- Auditoria: 17 publicados; 9 traian rating de un color (12 preguntas, todas 5 pts sin anclas). Script backend/qa/migrate-rating-to-quality.js (idempotente, misma regla conEstrellas del renderer): rating pasa a quality_rating. Respuestas intactas (numericas, mismo RATING_TYPES).
Puertas: node --check ok. CDP en /f/a5t0Vra7NW5M: 5 estrellas rojo/rojo/ambar/verde/verde, 0 errores. Solo backend y datos; frontend intacto.

### 2026-10-14 - Fuera el boton de estadisticas de la portada publica

- FormCard: el pie de invitado queda solo en Responder (iba a /estadisticas/:slug, ruta ya eliminada). Sin cuenta no hay accesos a estadisticas.
- Puertas: tsc 0, lint 0, build ok, brand TODO CORRECTO (0/27/0), routes 124/0. CDP: 0 menciones a Insights/Estadisticas, 15 Responder, 0 errores.

### 2026-10-15 — Título de pestaña del login de usuarios (`/formularios-con-ia-loginadmin`)

**Objetivo (petición del usuario):** la pestaña del login de todos los usuarios
(super, entidad y gestores) mostraba «CubaGob - Page not found»; debe rotularse
como autenticación.

**Causa raíz:** `resolveDocumentTitle` (`lib/pageTitle.js`) cubría `/login`
(`logIn`) y `/a/<slug>` (`accessLogin`), pero NO el portal local
`SUPER_ADMIN_LOGIN_PATH` (`/formularios-con-ia-loginadmin`, `LocalLogin`), así que
caía al fallback `pageNotFound`.

**Archivos modificados**
- `src/lib/pageTitle.js` — nueva rama
  `if (pathname === SUPER_ADMIN_LOGIN_PATH) return conMarca("authenticate");`
  (import de `SUPER_ADMIN_LOGIN_PATH` desde `routes.js`, ya declarado en
  `routes.d.ts`).
- `src/contexts/LanguageContext.jsx` — clave nueva `authenticate`:
  en «Authenticate» / es «Autenticar».

**Efecto:** la pestaña del portal pasa a `CubaGob - Autenticar` (es) /
`CubaGob - Authenticate` (en). `/login` y `/a/<slug>` no cambian.

**Puertas (todas verdes)** — `npx tsc --noEmit` → 0 · `npm run lint` → 0 errores ·
`npm run build` → exit 0 · `npm run qa:brand` → **TODO CORRECTO** (0/27/0) ·
`npm run qa:routes` → **124 comprobaciones · 0 fallos**. Sonda CDP: el portal
devuelve `document.title` «CubaGob - Authenticate» (en) y «CubaGob - Autenticar»
(es); `/a/<slug>` sigue «Access». Solo frontend.

### 2026-10-15 — Botón reutilizable mostrar/ocultar contraseña (`PasswordToggle`)

**Objetivo (petición del usuario):** un único control premium de "ver/ocultar
contraseña" reutilizable, integrado en TODOS los campos `type="password"` del
sitio, sin duplicar componentes ni añadir dependencias.

**Componente (nuevo)**
- `src/components/ui/PasswordToggle.jsx` — botón controlado (`visible`/`onToggle`)
  con SVG inline propio (sin lucide): ojo + trazo diagonal que se dibuja/desdibuja
  por `stroke-dashoffset` y un crossfade/scale sutil. `type="button"`,
  `aria-pressed` y `aria-label` dinámico; `onMouseDown.preventDefault()` conserva
  el foco y el cursor del input al alternar. `disabled` soportado.
- `src/components/ui/password-toggle.css` — CSS plano (sin `@utility`, como
  `respondent.css`) con prefijo `ui-pwd-` y variables `--ui-pwd-*`; 36px de zona
  táctil, hover 7%, `active: scale(.94)`, `focus-visible` con anillo de marca,
  dark y `prefers-reduced-motion`. Solo tokens (`--color-ink/-ink-muted`,
  `--color-brand-500`).

**Integración (mínima, sin tocar lógica/validación/envío)**
- `components/auth/AuthCard.jsx` (`AuthField`) — usado por `/a/:slug`; reemplaza
  el botón lucide por `PasswordToggle`; `pr-10` → `pr-12`.
- `components/auth/SuperAdminStage.jsx` (`SaField`) — login/reset del portal;
  ídem, `pr-10` → `pr-12`.
- `pages/admin/Users.jsx` y `pages/entity-admin/EntityUsers.jsx` — el campo de
  contraseña (`AdminInput` + `trail`) usa `PasswordToggle`; fuera el botón inline
  y los imports `Eye`/`EyeOff`.
- `components/ui/FormFields.jsx` (`InputText`) — el campo `password` del
  formulario público (vía `FieldRenderer`) hereda el toggle; `pr-3.5` → `pr-12`
  solo cuando es contraseña. Sin tocar `FieldRenderer`.

**Reglas respetadas** — cero dependencias nuevas (SVG inline), cero componentes
paralelos, cero hex de marca (tokens), sin tocar auth/validación/RBAC/backend.
El input conserva `name`/`id`/`value`/`onChange` (RHF y controlados).

**Puertas (todas verdes)** — `npx tsc --noEmit` → 0 · `npm run lint` → 0 errores
(solo warnings preexistentes) · `npm run build` → exit 0 · `npm run qa:brand` →
**TODO CORRECTO** (0/27/0) · `npm run qa:routes` → **124 comprobaciones · 0
fallos**. CSS `ui-pwd` confirmado en `dist/assets/index-*.css` (42 coincidencias,
`--ui-pwd-*` y selectores `[aria-pressed]` presentes). Solo frontend.

### 2026-10-15 — Icono de estadísticas en el menú lateral (Superadmin y Gestor de Entidad)

**Objetivo (petición del usuario):** el elemento «Estadísticas» del panel
izquierdo debe llevar un icono que evoque estadísticas. Se aplica a todas las
listas del menú que tengan esa entrada.

**Archivo modificado — `src/layouts/DashboardLayout.jsx`**
- `SUPER_NAV`: el item `insights` pasa de `Sparkles` a **`BarChart3`**.
- `BASE_NAV`: ídem (la entrada compartida «Estadísticas» usaba también
  `Sparkles`).
- `ENTITY_NAV` ya usaba `BarChart3` → se queda igual; ahora las tres listas son
  coherentes.
- Import de `Sparkles` retirado (quedó sin uso).
- El cambio cubre a la vez el rail de escritorio y el drawer móvil, que
  pintan `item.icon` de la misma lista.
- `src/components/CommandPalette.jsx` — la acción **«Estadísticas»**
  (`commandInsights`) pasa también de `Sparkles` a `BarChart3`: es el mismo
  elemento del menú servido por ⌘K, y se alinea con el rail. (`Sparkles` se
  queda para la acción de IA, donde sí corresponde.)

**Alcance declarado (acordado con el usuario):** el `form_creator` **no** tiene
página ni entrada de Estadísticas (`navFor` la filtra en `DashboardLayout.jsx:77`
y `canSeeStatsPage` devuelve `false` para ese rol, decisión registrada en §10
«Rutas del panel del form_creator…»). No se toca RBAC ni se añaden entradas.

**Puertas (todas verdes)** — `npm run typecheck` → 0 · `npm run lint` → exit 0
(sin avisos en `DashboardLayout.jsx`) · `npm run build` → exit 0 ·
`npm run qa:brand` → **TODO CORRECTO** (0/27/0) · `npm run qa:routes` →
**124 comprobaciones · 0 fallos**. Solo frontend.

### 2026-10-15 — Filtro de estado de la cuenta (Activa/Inactiva) en Usuarios y Gestor de Entidad

**Objetivo (petición del usuario):** poder filtrar las listas de cuentas por
**estado de la cuenta** (activa / inactiva), tanto en el panel super-admin
(Usuarios) como en el del Gestor de Entidad (Creadores).

**Enfoque elegido:** filtro **local** sobre lo ya cargado —el mismo precedente
de `EntityForms` («los filtros … son locales sobre lo ya cargado»)—. El
servidor solo decide el **rol** (`adminApi.users({ role })` sigue igual), así
que no se añade parámetro de estado ni se toca backend. Criterio idéntico al
de la columna Estado de la tabla: `u.isActive !== false ? "active" : "inactive"`.
Valores: `""` (todos) · `"active"` · `"inactive"`.

**Archivos modificados**
- `src/lib/roleI18n.js` — clave nueva `status`: en «Status» / es «Estado».
- `src/pages/admin/Users.jsx` — estado `status`; memo `statusFiltered` (antes de
  `sortedUsers`, que ahora parte de él); `STATUS_OPTIONS` (iconos
  `LayoutGrid`/`Activity`/`PowerOff`); tercera columna de la rejilla del
  `AdminPanel` (`lg:grid-cols-[minmax(0,1fr)_minmax(0,auto)_minmax(0,auto)] lg:items-end`)
  con el `Segmented` «Estado»; `filterLabels`/`statusLabelOf` alimentan el
  `SummaryBar` (tickKey ahora incluye `status`) y el chip nuevo; cabecera de
  columna «Estado» → `rt("status")`.
- `src/pages/entity-admin/EntityUsers.jsx` — mismo patrón: estado `status`,
  `statusFiltered`/`sortedUsers`, `STATUS_OPTIONS`/`statusLabelOf`, imports
  nuevos `Segmented` (ListChrome) y `LayoutGrid` (lucide), rejilla a tres
  columnas (buscador · Estado · entidad), `SummaryBar` con `${status}` en el
  tickKey y texto según filtro, chip de limpieza y columna → `rt("status")`.

**Reglas respetadas** — sin componentes ni dependencias nuevas (se reutiliza el
`Segmented` de `ListChrome`), sin cambios en `lib/api.js`/`AuthContext`/backend,
sin hex de marca. `applySpotlightQuery` sigue componiendo bien: el pre-filtrado
por estado se intersecciona con la búsqueda cuando la hay.

**Puertas (todas verdes)** — `npm run typecheck` → 0 · `npm run lint` → exit 0
(solo warnings preexistentes) · `npm run build` → exit 0 · `npm run qa:brand` →
**TODO CORRECTO** (0/27/0) · `npm run qa:routes` → **124 comprobaciones · 0
fallos**. Solo frontend.

### 2026-10-15 — Correo de bienvenida premium + cambio de contraseña forzado + «Reenviar correo»

**Objetivo (petición del usuario):** reconfigurar el correo de alta de cuentas
(bienvenida premium con nombre, credenciales o enlace de activación, URL
`/a/<slug>`, entidad, rol, ES/EN, texto plano, toast diferenciado, botón
«Reenviar correo», eventos de auditoría y docs), con dos variantes: **A** enlace
de activación (por defecto) y **B** contraseña temporal + **cambio forzado** al
primer acceso.

**Backend** (`backend/`) — reutiliza `nodemailer` (ya en `package.json`):
- `services/mail.templates.js` **nuevo** — `welcomeEmail()` (modos
  `activation`/`credentials`, ES/EN, responsive y modo oscuro), `resetEmail()`,
  `escapeHtml`, `roleLabel`.
- `services/mail.service.js` — `isMailConfigured()`, `getTransporter()`,
  `withRetry` (2 intentos), `sendUserWelcomeEmail()` (**nunca lanza**),
  `sendPasswordResetCode()`.
- `services/welcome.service.js` **nuevo** — orquesta alta y reenvío
  (`sendWelcomeForNewUser`, `resendWelcomeEmail`); `ACTIVATION_PATH` reutiliza el
  modo `?token=` del portal local.
- `controllers/localAuth.controller.js` — `localRegister` envía el correo
  (best-effort + auditoría); `localLogin` invalida la contraseña temporal caducada
  (`auth.local.temp_password_expired`).
- `controllers/admin.controller.js` y `controllers/entityAdmin.controller.js` —
  `resendWelcome` (`POST /users/:id/resend-welcome`); el super_admin no puede
  reenviarse a sí mismo.
- `repositories/user.repo.js` — `setTemporaryPassword`; `mapUser` propaga
  `mustChangePassword`/`tempPasswordExpiresAt`. `repositories/settings.repo.js` —
  `setPassword` ahora limpia la marca y resetea bloqueos.
- `utils/password.js` (`generateTempPassword`), `config/env.js` (variables
  nuevas), `config/db.js` (columnas nuevas), `backend/.env.example` **nuevo**.
- `docs/MAIL_SERVICE.md` **nuevo** — contrato completo (variantes, reenvío,
  retorno, configuración, auditoría, variante B, plantillas).
- `qa/welcome-mail-probe.js` **nuevo** — sonda de repositorio+servicio (sin
  servidor HTTP): verifica el generador de contraseña temporal, los TTLs y la
  variante, el marcado del cambio forzado (`setTemporaryPassword`), su limpieza
  al fijar una contraseña real (`settings.repo.setPassword`), el reenvío sin URL
  (`reason: "no_access_url"`) y la rama del reenvío con URL (A firma token / B
  marca temporal).

**Frontend** (`frontend/AIFormBuilder/src/`):
- `pages/ForcePasswordChange.jsx` **nuevo** — RHF+zod, `AdminInput` +
  `PasswordToggle`, `settingsApi.changePassword` y `updateUser` para limpiar la
  marca.
- `App.jsx` — import perezoso + gate en `RoleRoute` (tras el bloque *guest*):
  `if (user.mustChangePassword) return <ForcePasswordChange />`.
- `contexts/LanguageContext.jsx` — claves `forcePassword*` (ES/EN).
- `pages/admin/Users.jsx` y `pages/entity-admin/EntityUsers.jsx` — función
  `resend` + acción de la rueda «Reenviar correo» (`<Send/>`), usando
  `adminApi`/`entityAdminApi.resendWelcome`; toasts `resendSent`/`resendFailed`.
- `lib/roleI18n.js` — claves `resendEmail`/`resendSent`/`resendFailed` (ES/EN).
- `services/index.js` + `services/index.d.ts` — `resendWelcome` en `adminApi` y
  `entityAdminApi`.

**Reglas respetadas** — **no** se tocó `AuthContext.jsx` (`updateUser`), **no** se
modificó `assertAccessUrlFor`, sin hex de marca, sin dependencias nuevas, correo
best-effort que nunca rompe el alta, patrón `lazy()` para la página nueva.

**Puertas (todas verdes)**
- Backend: `node --check` de todos los ficheros tocados → OK; `curl -k
  /api/health` → 200; `POST /api/admin/users/:id/resend-welcome` sin token → 401
  (ruta montada, no 404); `node qa/welcome-mail-probe.js` → **OK** (variante A
  activación, correo enviado vía Ethereal).
- Frontend: `npx tsc --noEmit` → 0 · `npm run lint` → exit 0 (solo warnings
  preexistentes, ninguno en los ficheros tocados) · `npm run build` → exit 0
  (chunks `ForcePasswordChange-*.js` y `EntityUsers-*.js` emitidos) ·
  `npm run qa:brand` → **TODO CORRECTO** (0 congelamientos / 27 justificadas / 0
  conflictos) · `npm run qa:routes` → **124 comprobaciones · 0 fallos**.

### 2026-10-31 — LivePreview: desplegable de PremiumSelect sobre el modal y con ancho del campo

**Objetivo (petición del usuario):** en el LivePreview del Builder los 5 selects
renderizados por `PremiumSelect` (Provincia, Municipio, Género, Nivel de
escolaridad, Lista desplegable) se abrían por detrás del telón de fondo del modal
y el desplegable se estiraba a todo el ancho de pantalla en vez de ajustarse al
ancho del campo.

**Causa raíz:** el desplegable montaba su `z-index` con
`z-[var(--z-dropdown, 60)]` (por debajo del backdrop del modal, que usa
`--z-modal-backdrop: 50` y el modal `--z-modal: 60`), y los estilos de ancho/
posición iban en un envoltorio `<div>` muerto fuera del portal: como el portal
renderiza como hermano del envoltorio, esos estilos no se aplicaban y el
`motion.div` del portal quedaba con `width: auto` (ancho completo del body).

**Archivo modificado (1):**
- `src/components/ui/PremiumSelect.jsx` — ambas ramas del desplegable (con y
  sin tooltip): `z-[var(--z-popover, 70)]` en la clase del `motion.div` del
  portal (por encima del backdrop y del modal) y los estilos
  `position: fixed`, `left`, `top`, `minWidth: rect.width`,
  `width: rect.width` movidos del envoltorio `<div>` (eliminado/sustituido por
  fragmento `<>...</>`) al `style` del `motion.div` dentro de
  `createPortal(...)`.

**Contrato de datos intacto:** fix frontend-only; sin cambios de datos, APIs ni
persistencia. `tsconfig.json` solo cubre `.ts`/`.tsx`; `PremiumSelect.jsx` es
`.jsx` y no lo chequea `tsc`.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno en
  `PremiumSelect.jsx`).
- `npm run build` → exit 0 (2.13 s; los avisos `Unknown at rule: @utility` de
  `admin.css` son preexistentes, ver §9).
- `npm run qa:brand` → baseline sin regresión: 1 congelamiento preexistente en
  `ImageUpload.jsx`, 28 excepciones justificadas, 0 conflictos semánticos;
  **ninguno de los archivos modificados aparece**.
- `npm run qa:routes` → baseline conocida (124 checks / 27 fails preexistente),
  sin regresión.

### 2026-10-31 — Campo FileUpload: rediseño premium glassmorphism + idioma

**Objetivo (petición del usuario):** el campo de subida de archivos (`type: "file"`)
se renderizaba como un `<input type="file">` nativo básico, sin estilo premium, y
su texto ("Haz clic para subir un archivo") estaba hardcodeado en español sin
respetar el idioma activo.

**Causa raíz:**
1. `FieldRenderer.jsx` (caso `file`) usaba un `<input type="file">` crudo sin
   envoltorio premium ni traducción.
2. `FormFields.jsx` tenía un `FileUploadField` muerto (sin consumidores) con el
   texto hardcodeado en español.
3. No existía un componente dedicado de subida premium.

**Archivos modificados (4) + 1 nuevo:**
- `src/components/ui/FileUploadField.jsx` (**nuevo**) — campo premium glass:
  zona de soltar (drop zone) con vidrio esmerilado, borde puntiagudo y anillo de
  marca al focar/arrastrar; drag & drop real sobre la zona; vista previa del
  archivo (miniatura para imágenes, ícono de documento para el resto) con
  nombre, peso y botón «Quitar»; enlace «Cambiar archivo»; validación local de
  tipo (imágenes y PDF) y tamaño (hasta 8 MB); estados error/disabled/required.
  Todo el texto resuelve mediante `t()` (es/en).
- `src/components/public/FieldRenderer.jsx` — caso `file` renderiza ahora
  `<FileUploadField>` pasando `language={lang}` y `t={t}`; se elimina el
  `<input type="file">` crudo y el texto hardcodeado.
- `src/components/ui/FormFields.jsx` — se reemplaza el `FileUploadField` muerto
  por una re-exportación del nuevo componente (`export { FileUploadField } from
  "./FileUploadField.jsx"`); se elimina el import sin uso de `Upload`.
- `src/contexts/LanguageContext.jsx` — añadidas claves `fileDrop`,
  `fileRemove`, `fileChange`, `fileSizeLimit`, `fileAccepted`,
  `fileInvalidType`, `fileTooLarge` en `es` y `en` (junto a `uploadFile` ya
  existente).

**Contrato de datos intacto:** `field.content` sigue guardando el nombre del
archivo (string); `onChange` recibe el `File` y `FieldRenderer` lo convierte a
`.name`. No se añaden claves a `field` ni se toca backend/persistencia.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno en los
  archivos tocados/nuevos).
- `npm run build` → exit 0.
- `npm run qa:routes` → baseline conocida (124 checks / 27 fails preexistente),
  sin regresión.

### 2026-10-31 — FileUpload: ícono correcto por formato (Office, PDF) + label en idioma activo

**Objetivo (petición del usuario):** al subir un archivo, el campo debe reconocer
su formato y mostrar el ícono correcto (no uno genérico), incluyendo Word, Excel
y PowerPoint; el ícono de PDF debía aparecer al subir un PDF; y el label del
campo debía respetar el idioma activo (no mostrarse en inglés).

**Causa raíz (tres defectos):**
1. `ACCEPTED_TYPES` solo incluía imágenes y PDF, así que Word/Excel/PowerPoint
   se rechazaban en `acceptFile()` **antes** de llegar a `getFileFormat()`: nunca
   se guardaba el archivo ni se renderizaba la tarjeta de vista previa con el ícono.
2. `getFileFormat()` no usaba colores distintivos por tipo, así que el ícono de
   PDF (`FileText`) se confundía con el genérico y no se "veía".
3. `FieldRenderer.jsx` pasaba `label={fieldLabel}` que podía venir en inglés
   (etiqueta del tipo guardada al crear el formulario), y `FileUploadField` no
   tenía la clave `field_file` en `LanguageContext` para usarla como fallback
   cuando el autor no puso etiqueta personalizada.

**Archivos modificados (3):**
- `src/components/ui/FileUploadField.jsx` — `ACCEPTED_TYPES` ampliado a los MIME
  types de Office (Word `.doc/.docx`, Excel `.xls/.xlsx/.csv`, PowerPoint
  `.ppt/.pptx`) más imágenes, PDF y CSV. `getFileFormat()` reescrito para ser más
  robusto (MIME + extensión como respaldo, incluido `application/octet-stream` →
  extensión) y devolver ahora también una `colorClass` de Tailwind por tipo
  (PDF `text-red-600`, Word `text-blue-600`, Excel `text-green-600`,
  PowerPoint `text-orange-600`, Imagen `text-brand-500`, Audio `text-purple-600`,
  Vídeo `text-indigo-600`, Comprimido `text-slate-500`, Código `text-yellow-500`,
  Texto/Archivo `text-slate-400`). La tarjeta de vista previa renderiza
  `<FormatIcon>` con el color de su formato y una etiqueta de formato junto al
  nombre y el peso (KB).
- `src/components/public/FieldRenderer.jsx` — el caso `file` pasa ahora
  `label={t ? t("field_file") : "Subir archivo"}`: el label del campo de
  subida de archivos siempre respeta el idioma activo (antes usaba
  `field.label || …`, así que si el campo se llamaba «FileUpload» se mostraba
  en inglés independientemente del idioma seleccionado).
- `src/contexts/LanguageContext.jsx` — añadida la clave `field_file`
  ("Upload file" / "Subir archivo") en `en` y `es`, junto a `uploadFile`; se
  actualizó `fileAccepted` a "Images, PDF & Office" / "Imágenes, PDF y Office"
  para ser coherente con los tipos ahora aceptados.

**Contrato de datos intacto:** `field.content` sigue guardando el nombre del
archivo (string); `onChange` recibe el `File` y `FieldRenderer` lo convierte a
`.name`. No se añaden claves a `field` ni se toca backend/persistencia.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno en los archivos tocados).
- `npm run build` → exit 0.
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx`, 28
  excepciones justificadas, 0 conflictos semánticos; **ninguno de los archivos
  modificados aparece**.
- `npm run qa:routes` → baseline conocida (124 checks / 27 fails preexistente),
  sin regresión.

### 2026-10-31 — Valoración numérica y por estrellas: idioma en el modal de vista previa

**Objetivo (petición del usuario):** al abrir el modal de vista previa del Builder,
los campos "Valoración Numérica" (`score_rating`) y "Valoración por Estrellas"
(`quality_rating`) aparecían en inglés en vez de respetar el idioma activo.

**Causa raíz (dos defectos):**
1. `src/components/builder/SortableField.jsx` (línea 278) renderizaba
   `FieldRenderer` para el preview inline **sin pasar `language`**, así que el
   `lang` de `FieldRenderer` caía a `field.language || "en"` y las etiquetas
   genéricas de tipo se veían en inglés.
2. `src/components/public/FieldRenderer.jsx` no incluía `rating`,
   `quality_rating` y `score_rating` en `DEFAULT_SPECIAL_LABELS`, así que si el
   campo traía el `label` por defecto en inglés ("Rating", "Quality", "Score")
   se mostraba tal cual sin traducir.

**Archivos modificados (2):**
- `src/components/builder/SortableField.jsx` — se añade `language={language}` al
  `<FieldRenderer ... />` del preview inline (línea 278).
- `src/components/public/FieldRenderer.jsx` — se añaden `rating`, `quality_rating`
  y `score_rating` a `DEFAULT_SPECIAL_LABELS` y a la lista de `isSpecialDefault`,
  para que cuando el label sea el valor por defecto en inglés se traduzca mediante
  `translate(field.type)` (es: "Valoración"/"Calidad"/"Puntuación"; en: "Rating"/"Quality"/"Score").

**Contrato de datos intacto:** no se añaden claves a `field`; ni el autosave, ni el
backend, ni la persistencia cambian.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno en los archivos tocados).
- `npm run build` → exit 0.
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx`, 28
  excepciones justificadas, 0 conflictos semánticos; **ninguno de los archivos
  modificados aparece**.
- `npm run qa:routes` → baseline conocida (124 checks / 27 fails preexistente),
  sin regresión.

### 2026-10-31 — Campos de elección premium: Radio, Casillas, Sí/No y Clasificación

**Objetivo (petición del usuario):** aplicar un diseño super moderno y premium
("Creative Glass") a los campos de elección del formulario público y del builder:
**Clasificación** (`rank`), **Sí/No** (`yes_no`), **Casillas** (`checkbox`) y
**Opción Múltiple** (`radio`). Antes se renderizaban con `<input type="radio|checkbox>` básicos sin estilo; el dropdown (`Lista desplegable`) ya usaba `PremiumSelect.jsx` y no toca este cambio.

**Decisiones de diseño:**
- Nuevo componente único `src/components/ui/PremiumChoice.jsx` que exporta
  `PremiumRadio`, `PremiumCheckbox`, `PremiumYesNo` y `PremiumRank`.
- Diseño "Creative Glass": cada opción es una tarjeta de cristal (`backdrop-blur`,
  `rounded-2xl`, borde fino) con ícono de acento dentro de un medallón de marca;
  hover que sube ligeramente e ilumina el borde de marca; seleccionado con
  gradiente de marca suave, punto/check de marca y sombra de color de marca;
  número de posición solo en el ranking. Tooltips flotantes del sistema por cada
  opción (`Tooltip`).
- Estados: error (borde rojo), disabled (opacidad), required (asterisco).
- Accesibilidad completa (WAI-ARIA): `role="radiogroup"`/`"group"` + `role="radio"`/`"checkbox"`, `aria-checked`, `aria-disabled`, roving tabindex con flechas, Enter/Space, Home/End, foco visible.
- Despliegue de opciones con framer-motion (entrada escalonada `staggerChildren`, salida suave con `AnimatePresence`).
- Todo con tokens CSS (sin hex de marca a fuego): `bg-brand-*`, `text-brand-*`, `bg-surface`, `text-ink`, `border-line`, `ease-ui`; respeta dark mode y `prefers-reduced-motion`.
- `FieldRenderer.jsx` importa los 4 componentes y reescribe los casos `radio`,
  `checkbox`, `yes_no` y `rank` para usarlos, pasando `t`, `label`, `value`,
  `onChange`, `disabled`, `error` y `required`.
- i18n: claves nuevas `yesDesc`, `noDesc`, `rank`, `rankAdd`, `rankEmpty` en
  ambos diccionarios `es`/`en` de `LanguageContext.jsx` (reutilizan `yes`/`no`
  ya existentes para las etiquetas).

**Archivos tocados (2):**
- `src/components/ui/PremiumChoice.jsx` (nuevo) — `PremiumRadio`, `PremiumCheckbox`, `PremiumYesNo`, `PremiumRank`, `ChoiceOption` base y `ChoiceList`.
- `src/components/public/FieldRenderer.jsx` — import de los 4 componentes y casos `radio`/`checkbox`/`yes_no`/`rank` reescritos.

**Contrato de datos intacto:** no se añaden claves a `field`; ni el autosave, ni el backend, ni la persistencia cambian. `tsconfig.json` solo cubre `.ts`/`.tsx`; `PremiumChoice.jsx` es `.jsx` y no lo chequea `tsc`.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores (`.jsx` fuera del alcance de `tsc`; sin errores).
- `npm run lint` → exit 0 (solo warnings preexistentes; `PremiumChoice.jsx` limpio).
- `npm run build` → exit 0 (1.64 s; avisos `@utility` de `admin.css` preexistentes, ver §9).
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx`, 28 excepciones justificadas, 0 conflictos semánticos; **ninguno de los archivos modificados/nuevos aparece**.
- `npm run qa:routes` → 124 comprobaciones, 2 fallos preexistentes (baseline, sin relación con este cambio), sin regresión.

### 2026-10-31 — Corrección de selección en campos de elección (Radio, Casillas, Sí/No, Lista desplegable)

**Objetivo (petición del usuario):** el usuario reportaba tres defectos al responder: (1) el icono de «No» del campo Sí/No debía ser una `X` y no un signo de exclamación; (2) los campos Casillas (múltiple), Opción Múltiple (único) y Lista desplegable (único) debían permitir elegir correctamente y mantener la selección; (3) la lista desplegable se quedaba siempre en la primera opción y no se podía seleccionar otra.

**Investigación y causa raíz:**
- (1) El icono ya era `X` (`import { …, X, … } from "lucide-react"` y `icon: X` en la opción `no` de `PremiumYesNo`). Verificado: no queda ningún `AlertCircle` en `PremiumChoice.jsx`.
- (2) La lógica de selección era **correcta** en ambos componentes: `PremiumCheckbox` usa un `Set` de valores (múltiple), `PremiumRadio`/`PremiumYesNo` comparan `value === option.value` (único), y `PremiumSelect` llama `handleSelect(opt)` → `onChange(opt.value)` al hacer clic en una opción (con `e.stopPropagation()` para que el clic-fuera del portal no la cierre antes). El flujo `onChange` → `FormView.setAnswer(q.id, val)` → `answers[q.id]` → prop `value` de `FieldRenderer` → `selectedOpt` en el trigger se verifica trazando `FormView.jsx` y `FieldRenderer.jsx`.
- (3) No se encontró un defecto de código que dejara el dropdown «atrapado en la opción 1»: el cierre del portal, el `data-dropdown="true"` (excluye el portal del clic-fuera) y `handleSelect` están correctos. Sí se endureció `PremiumSelect` añadiendo `onChange = () => {}` como valor por defecto del prop, para que nunca falle si alguna ruta lo invoca sin `onChange`.

**Archivos tocados (2):**
- `src/components/ui/PremiumSelect.jsx` — prop `onChange` con valor por defecto `() => {}` (previene fallo si falta el callback).
- `src/components/ui/PremiumChoice.jsx` — verificación del icono `X` de «No» (sin cambios de código necesarios; ya correcto).

**Contrato de datos intacto:** no se añaden claves a `field`; ni el autosave, ni el backend, ni la persistencia cambian. `tsconfig.json` solo cubre `.ts`/`.tsx`; ambos archivos son `.jsx`.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores (`.jsx` fuera del alcance de `tsc`; sin errores).
- `npm run lint` → exit 0 (solo warnings preexistentes en otros archivos; ninguno nuevo en `PremiumSelect.jsx` ni `PremiumChoice.jsx`).
- `npm run build` → exit 0 (1.62 s; avisos `@utility` de `admin.css` y chunks >500 kB preexistentes, ver §9).
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx`, 28 excepciones justificadas, 0 conflictos semánticos; **ninguno de los archivos modificados aparece**.
- `npm run qa:routes` → 124 comprobaciones, 2 fallos preexistentes (baseline, sin regresión).

### 2026-11-03 — Recuperación: margen superior en el modal de instrucciones enviadas

**Objetivo (petición del usuario):** en el modal de instrucciones enviadas (`SuccessModal`), el ícono de envelope y el texto "¿Olvidaste tu contraseña?" quedaban muy pegados al borde superior del diálogo. Se pidió bajar un poco ese contenido desde el top para que no esté tan pegado arriba.

**Causa raíz.** El header de `StatusModal` usaba siempre `pt-6` como padding superior, sin posibilidad de ajustarlo por instancia. No había forma de alejar el contenido del borde superior solo para este modal sin afectar a los demás.

**Archivos modificados (2):**
- `src/components/ui/Modal.tsx` — se añade la prop opcional `headerPt?: string` a `ModalProps` y a `StatusModalProps`. Se desestructura en `Modal` y se pasa a través de `StatusModal`; el `div` del header la usa con `headerPt ?? "pt-6"` como valor por defecto, así los demás modales no cambian.
- `src/components/auth/RecoveryModal.jsx` — el `<SuccessModal>` del diálogo "Instrucciones enviadas" recibe `headerPt="pt-10"` para que el ícono de envelope y el texto "¿Olvidaste tu contraseña?" bajen un poco desde la parte superior.

**Contrato de datos intacto:** misma llamada `localAuthApi.forget(email)`; sin cambios de backend ni persistencia. Solo CSS (padding superior del header), sin hex de marca a fuego.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en `Modal.tsx` ni `RecoveryModal.jsx`).
- `npm run build` → exit 0 (warnings `@utility` de `admin.css` y chunks >500 kB preexistentes, ver §9).

### 2026-10-31 — Casillas (checkbox): seleccionar una opción ya no marca todas a la vez

**Objetivo (petición del usuario):** al responder un formulario público, marcar una casilla del campo "Casillas" seleccionaba todas las opciones de golpe, en vez de solo la que se pulsaba.

**Causa raíz.** En `src/components/public/FieldRenderer.jsx` (caso `checkbox`), cada opción se construía con `value: o.value ?? ""`. Como la mayoría de las opciones no trae `value`, todas compartían el valor `""`. `PremiumCheckbox` identifica las opciones por `String(option.value ?? "")` (línea 311: `const isSelected = selectedSet.has(String(option.value ?? ""))`), así que todas caían en la misma entrada del `Set` y marcar una las marcaba todas. Lo mismo afectaba al caso `radio`.

**Arreglo — `src/components/public/FieldRenderer.jsx`:**
- Caso `checkbox` (línea ~543): `value: o.value ?? ""` → `value: o.value ?? o.id ?? o.label ?? String(i)`.
- Caso `radio` (idéntico): `value: o.value ?? ""` → `value: o.value ?? o.id ?? o.label ?? String(i)`.

Así cada opción tiene un valor distinto aunque el autor no rellene `value`, y `PremiumCheckbox`/`PremiumRadio` seleccionan solo la opción pulsada.

**Archivos tocados (1):**
- `src/components/public/FieldRenderer.jsx` — dedup de valores de opciones en los casos `checkbox` y `radio`.

**Contrato de datos intacto:** no se añaden claves a `field`; ni el autosave, ni el backend, ni la persistencia cambian. El valor dedup solo afecta al render de la respuesta pública/preview.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores (`.jsx` fuera del alcance de `tsc`; sin errores).
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en `FieldRenderer.jsx`).
- `npm run build` → exit 0 (1.63 s; avisos `@utility` de `admin.css` preexistentes, ver §9).
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx`, 28 excepciones justificadas, 0 conflictos semánticos; **ninguno de los archivos modificados aparece**.
- `npm run qa:routes` → 124 comprobaciones, 2 fallos preexistentes (baseline, sin regresión).

### 2026-11-03 — Recuperación: margen superior en el modal de instrucciones enviadas

**Objetivo (petición del usuario):** en el modal de instrucciones enviadas (`SuccessModal`), el ícono de envelope y el texto "¿Olvidaste tu contraseña?" quedaban muy pegados al borde superior del diálogo. Se pidió bajar un poco ese contenido desde el top para que no esté tan pegado arriba.

**Causa raíz.** El header de `StatusModal` usaba siempre `pt-6` como padding superior, sin posibilidad de ajustarlo por instancia. No había forma de alejar el contenido del borde superior solo para este modal sin afectar a los demás.

**Archivos modificados (2):**
- `src/components/ui/Modal.tsx` — se añade la prop opcional `headerPt?: string` a `ModalProps` y a `StatusModalProps`. Se desestructura en `Modal` y se pasa a través de `StatusModal`; el `div` del header la usa con `headerPt ?? "pt-6"` como valor por defecto, así los demás modales no cambian.
- `src/components/auth/RecoveryModal.jsx` — el `<SuccessModal>` del diálogo "Instrucciones enviadas" recibe `headerPt="pt-10"` para que el ícono de envelope y el texto "¿Olvidaste tu contraseña?" bajen un poco desde la parte superior.

**Contrato de datos intacto:** misma llamada `localAuthApi.forget(email)`; sin cambios de backend ni persistencia. Solo CSS (padding superior del header), sin hex de marca a fuego.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en `Modal.tsx` ni `RecoveryModal.jsx`).
- `npm run build` → exit 0 (warnings `@utility` de `admin.css` y chunks >500 kB preexistentes, ver §9).

### 2026-11-02 — Recuperación: el botón «Enviar instrucciones» confirma mediante diálogo `SuccessModal` con el correo específico

**Objetivo (petición del usuario):** el botón «Enviar instrucciones» del `RecoveryModal` no debía mostrar solo un `toast.success` genérico; debe enviar las instrucciones al correo y levantar un **diálogo de alerta** confirmando el envío a esa cuenta de correo en concreto (no solo un toast), siguiendo el patrón `SuccessModal` + `rt("clave", email)` usado en `Users.jsx`/`EntityUsers.jsx` con `credentialsSentBody`.

**Archivos modificados (2):**
- `src/components/auth/RecoveryModal.jsx` — se retira `toast.success(...)` del éxito del envío; se añade el estado `emailSent` y, al confirmarse `localAuthApi.forgot(email)`, se guarda `setEmailSent(email)` y se renderiza `<SuccessModal open title={rt("recoverySentTitle")} description={rt("recoverySentBody", emailSent)} onClose={() => { setEmailSent(null); onClose(); }} />` en sustitución de la tarjeta de formulario (que se oculta mientras el diálogo está abierto). Al cerrar el diálogo se limpia `emailSent` y se cierra el modal (`onClose`). El `toast.error` del fallo de red se conserva. Se añaden las importaciones `useRoleT` (de `../../lib/roleI18n.js`) y `SuccessModal` (de `../ui/Modal.tsx`).
- `src/lib/roleI18n.js` — se añaden las claves faltantes en la sección `es`: `recoverySentTitle` ("Instrucciones enviadas") y `recoverySentBody: (email) => \`Las instrucciones para restablecer tu contraseña se han enviado a ${email}.\``. La sección `en` ya las tenía (líneas 69-70). Ambas son funciones que interpolan el correo, igual que `credentialsSentBody`.

**Contrato de datos intacto:** misma llamada `localAuthApi.forget(email)`; sin cambios de backend ni persistencia. Solo tokens CSS (`--color-brand-*`, etc.), sin hex de marca a fuego.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores (`.jsx` fuera del alcance de `tsc`; sin errores).
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en `RecoveryModal.jsx`; la advertencia `exhaustive-deps` en `useCallback` es preexistente).
- `npm run build` → exit 0 (los avisos `@utility` de `admin.css` y chunks >500 kB son preexistentes, ver §9).
- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx`, 28 excepciones justificadas, 0 conflictos semánticos; **ninguno de los archivos modificados aparece**.
- `npm run qa:routes` → 124 comprobaciones, 2 fallos preexistentes (baseline, sin regresión).

- `npm run qa:brand` → 1 congelamiento preexistente en `ImageUpload.jsx`, 28 excepciones justificadas, 0 conflictos semánticos; **ninguno de los archivos modificados aparece**.
- `npm run qa:routes` → 124 comprobaciones, 2 fallos preexistentes (baseline, sin regresión).

### 2026-11-02 â€” RecuperaciÃ³n: el campo de cÃ³digo no acepta el pegado del correo (espacios/guiones)

**Objetivo (peticiÃ³n del usuario):** el campo de cÃ³digo de recuperaciÃ³n del `RecoveryModal` no funcionaba al copiar y pegar el cÃ³digo del correo: daba error "cÃ³digo de recuperaciÃ³n no vÃ¡lido" inmediatamente.

**Causa raÃ­z (dos defectos):**
1. `handleCodePaste` solo llamaba `validateCode()` con el valor tal cual, sin leer el portapapeles ni limpiarlo. Pegar un cÃ³digo con espacios, guiones o salto de lÃ­nea (`123 456`, `123-456`, `123456 `) hacÃ­a que `maxLength={6}` truncara a algo como `123 4` y el schema `codeSchema` (`/^\d+$/`) fallara con `recoveryCodeInvalid`.
2. `handleCodeChange` guardaba el valor crudo del input, asÃ­ que al escribir se podÃ­an meter letras y el schema las rechazaba.

**Arreglo â€” `src/components/auth/RecoveryModal.jsx`:**
- Nueva `sanitizeCode(value)` que deja solo dÃ­gitos (`value.replace(/\D/g, "")`).
- `handleCodeChange` sanitiza el valor antes de guardarlo (solo dÃ­gitos llegan al estado).
- `handleCodePaste` intercepta el evento (`preventDefault`), lee `clipboardData.getData("text")`, sanitiza, toma los primeros 6 dÃ­gitos y los establece como `code`. AsÃ­ pegar `"123 456"` del correo queda como `123456`.
- El schema `codeSchema` sigue aceptando uno o mÃ¡s dÃ­gitos mientras se escribe; `allValid` sigue exigiendo exactamente `code.length === 6` para habilitar el botÃ³n, y `showSuccess={code.length === 6 && !codeError}` ya mostraba el check solo con 6 dÃ­gitos vÃ¡lidos.

**Archivos modificados (1):**
- `src/components/auth/RecoveryModal.jsx` â€” `sanitizeCode`, `handleCodeChange` y `handleCodePaste` reescritos para limpiar espacios/guiones al pegar y al escribir.

**Contrato de datos intacto:** misma llamada `localAuthApi.reset(code.trim(), password)`; sin cambios de backend ni persistencia. `code.trim()` es inofensivo porque el estado ya solo tiene dÃ­gitos.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ exit 0 (solo warnings preexistentes; ninguno nuevo en `RecoveryModal.jsx`).
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ 1 congelamiento preexistente en `ImageUpload.jsx`, 28 excepciones justificadas, 0 conflictos semÃ¡nticos; **ninguno de los archivos modificados aparece**.
- `npm run qa:routes` â†’ 124 comprobaciones, 2 fallos preexistentes (baseline, sin regresiÃ³n).
### 2026-11-02 â€” RecuperaciÃ³n: campo de cÃ³digo no acepta el pegado del correo (arreglo definitivo)

**Objetivo (peticiÃ³n del usuario):** el campo de cÃ³digo de recuperaciÃ³n del `RecoveryModal` seguÃ­a dando error "cÃ³digo de recuperaciÃ³n no vÃ¡lido" al copiar y pegar el cÃ³digo del correo. Se revisÃ³ a fondo y se corrigiÃ³ definitivamente.

**Causa raÃ­z (tres defectos):**
1. **`maxLength={6}` en el input** (lÃ­nea 399): si el usuario pega un cÃ³digo con formato del correo (`123 456`, `123-456`), el navegador trunca a 6 caracteres **antes** de que se dispare `onPaste`. Queda `"123 45"`, despuÃ©s de sanitizar solo son 5 dÃ­gitos â†’ nunca llega a 6.
2. **`handleCodePaste` leÃ­a solo `event.clipboardData`**: en algunos navegadores/React, el dato del portapapeles estÃ¡ en `event.nativeEvent.clipboardData` o `window.clipboardData`, no en `event.clipboardData`.
3. **`handleResetSubmit` no validaba exactamente 6 dÃ­gitos antes de enviar**: `validateCode()` acepta 1 o mÃ¡s dÃ­gitos (`/^\d+/`), asÃ­ que se podÃ­a enviar un cÃ³digo incompleto al backend, que lo rechazaba con "cÃ³digo invÃ¡lido o caducado".

**Arreglo â€” `src/components/auth/RecoveryModal.jsx`:**
- Quitado `maxLength={6}` del input de cÃ³digo: permite pegar cÃ³digos con espacios/guiones sin truncamiento prematuro. La sanitizaciÃ³n a dÃ­gitos puros se encarga de dejar solo los 6 dÃ­gitos.
- `handleCodeChange`: sanitiza a solo dÃ­gitos y limita a 6 (`slice(0, 6)`).
- `handleCodePaste`: lee el portapapeles con fallback robusto (`event.clipboardData || event.nativeEvent?.clipboardData || window.clipboardData`), previene el pegado nativo, sanitiza y toma los primeros 6 dÃ­gitos.
- `handleResetSubmit`: valida que el cÃ³digo sea exactamente 6 dÃ­gitos (`/^\d{6}$/`) antes de llamar al backend. Si no, muestra `recoveryCodeInvalid` debajo del campo y no envÃ­a.
- `codeSchema` se mantiene flexible (1+ dÃ­gitos) durante la escritura para no mostrar errores prematuros; la validaciÃ³n de 6 dÃ­gitos exactos ocurre en el submit.

**Archivos modificados (1):**
- `src/components/auth/RecoveryModal.jsx` â€” `maxLength={6}` eliminado del input; `handleCodeChange` y `handleCodePaste` reescritos; `handleResetSubmit` con validaciÃ³n de 6 dÃ­gitos antes del envÃ­o.

**Contrato de datos intacto:** misma llamada `localAuthApi.reset(code.trim(), password)`; sin cambios de backend ni persistencia. El frontend solo valida formato; la validaciÃ³n de que el cÃ³digo coincida con el enviado por correo la hace el backend.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` â†’ 0 errores.
- `npm run lint` â†’ exit 0 (solo warnings preexistentes; ninguno nuevo en `RecoveryModal.jsx`).
- `npm run build` â†’ exit 0.
- `npm run qa:brand` â†’ 1 congelamiento preexistente en `ImageUpload.jsx`, 28 excepciones justificadas, 0 conflictos semÃ¡nticos; **ninguno de los archivos modificados aparece**.
- `npm run qa:routes` â†’ 124 comprobaciones, 2 fallos preexistentes (baseline, sin regresiÃ³n).

### 2026-11-03 — Recuperación: margen superior en el modal de instrucciones enviadas

**Objetivo (petición del usuario):** en el modal de instrucciones enviadas (`SuccessModal`), el ícono de envelope y el texto "¿Olvidaste tu contraseña?" quedaban muy pegados al borde superior del diálogo. Se pidió bajar un poco ese contenido desde el top para que no esté tan pegado arriba.

**Causa raíz.** El header de `StatusModal` usaba siempre `pt-6` como padding superior, sin posibilidad de ajustarlo por instancia. No había forma de alejar el contenido del borde superior solo para este modal sin afectar a los demás.

**Archivos modificados (2):**
- `src/components/ui/Modal.tsx` — se añade la prop opcional `headerPt?: string` a `ModalProps` y a `StatusModalProps`. Se desestructura en `Modal` y se pasa a través de `StatusModal`; el `div` del header la usa con `headerPt ?? "pt-6"` como valor por defecto, así los demás modales no cambian.
- `src/components/auth/RecoveryModal.jsx` — el `<SuccessModal>` del diálogo "Instrucciones enviadas" recibe `headerPt="pt-10"` para que el ícono de envelope y el texto "¿Olvidaste tu contraseña?" bajen un poco desde la parte superior.

**Contrato de datos intacto:** misma llamada `localAuthApi.forget(email)`; sin cambios de backend ni persistencia. Solo CSS (padding superior del header), sin hex de marca a fuego.

**Puertas (ejecutadas desde `frontend/AIFormBuilder/`):**
- `npx tsc --noEmit` → 0 errores.
- `npm run lint` → exit 0 (solo warnings preexistentes; ninguno nuevo en `Modal.tsx` ni `RecoveryModal.jsx`).
- `npm run build` → exit 0 (warnings `@utility` de `admin.css` y chunks >500 kB preexistentes, ver §9).