# Notificaciones de cambios confirmados del gestor de entidad

## Objetivo

Cuando un `entity_admin` confirma un cambio de datos en formularios, usuarios o
URLs de acceso, el sistema debe guardar el cambio en Auditoría y crear una
notificación para cada superadmin activo. Al abrirla, el superadmin llega a
Auditoría con el detalle de ese registro abierto directamente.

Los cambios no deben persistirse ni auditarse por editar controles antes de
confirmarlos. Se excluyen inicios de sesión, revocaciones de sesión y eventos
automáticos de correo.

## Comportamiento confirmado

### Límites de confirmación

- El builder deja de guardar automáticamente. Los cambios del formulario se
  mantienen en el estado local hasta pulsar **Guardar**; el indicador distingue
  cambios pendientes, guardado en curso y guardado correcto.
- Al salir del builder con cambios pendientes, se ofrece guardar o descartar.
- El botón existente que inicia la creación de un formulario sigue creando el
  borrador inicial. Sus ediciones posteriores requieren **Guardar**.
- **Publicar** con cambios pendientes guarda primero el borrador y después
  publica. Si ambas operaciones tienen éxito, ambas acciones quedan auditadas y
  notificadas.
- Cambiar la visibilidad, activar/desactivar o eliminar un usuario, y regenerar
  una URL son acciones explícitas independientes; se auditan y notifican al
  completarse correctamente.
- En «Nuevo gestor», generar una URL no realiza una escritura. La URL nueva se
  crea/asigna al enviar **Crear**; el enlace se muestra tras el éxito. Seleccionar
  una URL canónica existente es solo una selección hasta crear la cuenta.
- Si **Crear** necesita tanto una URL canónica nueva como una cuenta, ambas se
  guardan en la misma transacción y producen sus registros/notificaciones
  correspondientes (`access_url.create` y `user.create`).
- La edición de un usuario se confirma al enviar el formulario. El correo de
  bienvenida u otras automatizaciones posteriores no generan notificaciones de
  cambios.

### Alcance de las notificaciones

- Solo las acciones de datos confirmadas por actores `entity_admin` generan
  estas notificaciones.
- Los destinatarios son todos los superadmins activos.
- Cada log elegible produce una notificación por destinatario. La pareja
  `(user_id, audit_log_id)` es idempotente.
- El conjunto elegible cubre las mutaciones confirmadas de formularios, usuarios
  y URLs de acceso. No se notifican acciones de autenticación, sesiones ni
  automatizaciones de correo, aunque tengan registros de Auditoría.
- Las notificaciones se presentan en el idioma actual del superadmin y nombran
  la acción y el elemento afectado, reutilizando los formatos localizados de
  Auditoría.

## Arquitectura recomendada

### Persistencia y flujo de datos

Se amplía la tabla `notifications` con un `audit_log_id` nullable que referencia
`audit_logs(id)` y una restricción única `(user_id, audit_log_id)`. Las
notificaciones nuevas de Auditoría dejan `form_id` en `NULL`; esto preserva la
unicidad heredada de `form_id` usada por las notificaciones actuales de
formularios. La referencia se elimina en cascada si el log se purga por
retención, evitando notificaciones que ya no puedan abrir su detalle.

La escritura de un cambio confirmado, su log y las notificaciones dirigidas a
superadmins se realiza en una transacción PostgreSQL. Una validación o fallo de
base de datos revierte el conjunto y no crea una notificación. Las tareas
externas, como el correo de bienvenida, se ejecutan después del commit y no
participan en la política de notificaciones.

La generación de notificaciones usa una lista explícita de acciones de datos,
no una regla abierta para cualquier evento producido por el rol. El `audit_log_id`
retornado al insertar el registro identifica la notificación; los datos de
acción y objetivo se derivan del log, no de texto arbitrario enviado por el
cliente. Se conservan los snapshots y la sanitización actuales de Auditoría;
ninguna notificación ni detalle puede incluir contraseñas, hashes u otros
secretos.

### Navegación al detalle

- La API de notificaciones devuelve `auditLogId` para estos elementos. Las
  notificaciones actuales basadas en `formId` conservan su contrato y destino.
- La API administrativa añade una lectura protegida de un log individual por
  ID, independiente de los filtros y el límite de la lista.
- Al abrir una notificación de Auditoría, la campana la marca como leída y
  navega a la ruta localizada de Auditoría con `?logId=<id>`.
- Auditoría recupera ese registro y abre el modal de detalle existente. Cerrar
  el modal limpia `logId` de la URL. Si el log ya no existe, la página conserva
  la tabla y comunica que el detalle no está disponible.

## Límites de implementación

- El flujo de alta de gestor debe crear o resolver la URL canónica y crear la
  cuenta solo al confirmar **Crear**; no debe dejar una URL nueva huérfana si la
  creación de la cuenta falla.
- El guardado manual del builder debe preservar validaciones, undo/redo,
  indicador de estado, creación desde plantillas, vista previa, publicación y
  compatibilidad con formularios existentes.
- Las operaciones de publicación y guardado son dos commits explícitos cuando
  ambos ocurren; una notificación representa cada log elegible.
- No se cambia el comportamiento ni los destinos de las notificaciones de
  formularios ya existentes o de seguridad.

## Verificación prevista

- Backend: regresiones de transacción (éxito y rollback), alta de usuario con
  URL nueva/existente, mutaciones elegibles/excluidas, destinatarios activos y
  duplicados idempotentes; endpoint de log individual con control de rol.
- Frontend: builder no escribe antes de **Guardar**, conserva cambios ante
  errores y confirma al salir; URL no se crea antes de **Crear**; la campana
  distingue notificaciones de Auditoría de las existentes y abre el ID exacto;
  Auditoría abre/cierra el modal con `logId`, también cuando el log no está en
  la página actual.
- Ejecutar pruebas focalizadas, typecheck/lint y build según los scripts del
  proyecto.
