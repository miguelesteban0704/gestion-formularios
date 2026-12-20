# Recuperación de contraseña por puerta con cola durable

**Estado:** diseño aprobado en conversación; especificación pendiente de revisión del usuario.  
**Alcance:** puertas de `entity_admin`/`form_creator`, portal `super_admin`, API de recuperación, cola de correo y worker.

## Contexto y objetivo

El modal de recuperación se abre desde una URL de acceso concreta, pero el cliente no envía esa puerta y `localForgot` busca el correo globalmente. Por eso una cuenta de otro rol puede activar el flujo desde una puerta ajena. Además, el modal hace un GET a `/health` antes del POST; el handler espera la auditoría y al proveedor de correo, cuyo envío puede incluir un segundo intento y una espera de 500 ms.

La inspección del código confirma esos viajes seriales y esperas, pero no mide la latencia real del proveedor ni el tiempo de llegada a la bandeja. No se enviaron correos de prueba ni se consultó una base de datos de aplicación.

El cambio debe:

1. Enviar el código únicamente si la cuenta está vinculada a la URL canónica exacta desde la que se pidió la recuperación.
2. No revelar si un correo existe ni si pertenece a otro rol/entidad.
3. Hacer que la petición y la interfaz no esperen la latencia del proveedor, sin perder el trabajo ante un reinicio.
4. Conservar el portal de recuperación del super_admin, acotándolo en el servidor.

## Decisiones

- La puerta se determina en el backend desde `slug` y su contexto validado; no se confía en un rol enviado por el cliente.
- La coincidencia de puerta requiere `users.access_url_id` igual al ID de la URL activa, además de rol y entidad coincidentes. Esto permite que varios `form_creator` de una entidad compartan su URL canónica, pero no permite recuperar desde otra puerta.
- Una solicitud elegible y una no elegible reciben el mismo estado y cuerpo públicos. Un correo no elegible no crea un código, no crea trabajo de correo y no dispara el proveedor. No se devuelve un error diferenciado de “correo de otro rol”.
- El endpoint responde después de confirmar la transacción de recuperación y cola, antes de contactar al proveedor.
- El correo se entrega mediante una cola durable en PostgreSQL, sin añadir Redis, BullMQ ni un servicio externo.
- El payload de correo, incluido el código y el destinatario, se cifra con AES-256-GCM usando una clave dedicada de 32 bytes proporcionada por `RECOVERY_OUTBOX_ENCRYPTION_KEY`. La clave nunca se incluye en el repositorio ni en logs.
- El GET `/health` previo se retira de `RecoveryModal`; el POST real es la comprobación de conectividad. El portal super_admin no forma parte de este ajuste de preflight.
- El tiempo hasta la aceptación por el proveedor y la entrega a la bandeja siguen dependiendo de la red y del proveedor. El cambio reduce la espera de la interfaz y elimina el gran diferencial de tiempo causado por esperar ese proveedor.

## Opciones consideradas

1. **Alcance exacto + cola durable (elegido):** bloquea envíos fuera de la URL, preserva la respuesta neutra, responde tras persistir el trabajo y permite reintentos tras reinicios.
2. **Validación solo en frontend o por rol enviado por el cliente:** se descarta porque es evadible llamando directamente a la API y no evita envíos fuera de la puerta.
3. **Mantener el envío síncrono:** se descarta porque la duración del proveedor permitiría inferir desde el tiempo de respuesta si el correo pertenece al rol/puerta y mantendría al usuario esperando.

## Flujo y límites de API

### Puerta de entidad

1. `AccessLogin` entrega el `slug` y el contexto de la URL a `RecoveryModal`.
2. El cliente envía `email`, `slug` y `ctx` a la operación de recuperación existente.
3. El servidor resuelve la URL activa mediante el servicio de URLs de acceso. Rechaza contextos/URLs inválidos; no acepta un rol del cliente.
4. La consulta de usuario se limita al correo y `access_url_id` de esa fila canónica; valida también `role` y `entity_id`. Solo se considera elegible una cuenta con contraseña local.
5. Si es elegible, el servidor crea el hash del código y la fila outbox en una única transacción. Después de persistir, escribe la auditoría de solicitud y responde sin esperar al proveedor.
6. Si no es elegible, no escribe un reset ni una fila outbox y no envía correo. Devuelve la misma respuesta pública que el caso elegible.

### Portal super_admin

El portal continúa llamando a la misma operación sin `slug`, pero ese caso deja de ser una búsqueda global:

- Solo se permite una cuenta `super_admin`.
- Si `SUPER_ADMIN_EMAIL` está configurado, el correo debe coincidir con esa dirección. Una cuenta legacy sin rol solo puede aceptarse cuando coincide exactamente con ese correo configurado.
- Sin `SUPER_ADMIN_EMAIL`, solo se considera elegible una cuenta con rol `super_admin`.
- Cualquier cuenta de entidad/formularios recibe la respuesta neutra, sin reset ni correo.

La comprobación cliente actual del correo esperado se conserva como ayuda de interfaz, pero no es un control de autorización.

### Respuesta y errores

- Correos inexistentes, de otra puerta o de otro rol: mismo `200` y mismo cuerpo que una cuenta elegible; sin código ni trabajo.
- Solicitud elegible: mensaje neutral equivalente a “Si el correo está asociado a una cuenta con acceso a esta página, recibirás instrucciones en breve”. El título indica “Solicitud recibida”; no afirma que el proveedor ya aceptó ni entregó el mensaje. La misma frase sirve para puerta y portal.
- Si no se puede persistir la recuperación/cola o cifrar el payload, se devuelve un error de servicio explícito (`recovery_queue_unavailable`) que el frontend localiza; no se informa el correo o rol. Este error operativo excepcional no se oculta.
- Una URL/contexto inválido sigue el manejo existente de URL de acceso inválida; no se intenta buscar ni enviar el correo.
- Se mantiene el limiter actual de recuperación.

En producción, el mismo estado y cuerpo evitan un oráculo explícito. No se promete tiempo de respuesta criptográficamente constante: la consulta y las escrituras locales pueden diferir unos milisegundos. La eliminación de la espera del proveedor quita el diferencial remoto grande; el rate limit existente permanece activo. Se conserva el mecanismo actual que permite obtener el código solo en modo `development`, actualizado para devolver `queued` en vez del estado de entrega del proveedor; no se devuelve código ni estado del proveedor en producción.

## Outbox y cifrado

### Persistencia

El bootstrap idempotente del esquema crea una tabla `password_reset_mail_outbox` con:

- `id` UUID.
- `password_reset_id` único, FK a `password_resets` con borrado en cascada.
- Payload cifrado (ciphertext, nonce y tag); nunca email ni código en claro.
- Estado (`pending`, `processing`, `sent`, `failed`, `expired`, `cancelled`).
- Intentos, próxima ejecución, vencimiento, lease (`locked_until`), último código de error seguro y marcas de tiempo.

La fila de reset y el trabajo de correo se insertan dentro de la misma transacción. El vencimiento del trabajo coincide con el de `password_resets`; un trabajo vencido no se envía. El worker comprueba que el reset siga sin usar y vigente antes de enviar. Tras éxito, cancelación o agotamiento, se elimina el payload cifrado; el registro restante no contiene PII ni el secreto.

### Clave

`RECOVERY_OUTBOX_ENCRYPTION_KEY` será una clave independiente, codificada en Base64 y de exactamente 32 bytes. El backend valida su presencia y formato antes de iniciar el worker; una configuración incorrecta se reporta explícitamente y no se aceptan nuevas solicitudes de recuperación como si hubieran sido encoladas. La clave se configura por el operador en el gestor de secretos del entorno y nunca se copia a archivos versionados. Si falta o es inválida, el backend sigue atendiendo el resto de la API, pero deshabilita el worker y rechaza toda solicitud de recuperación con el mismo `503 recovery_queue_unavailable` antes de buscar cuentas. Así se mantiene disponible el login sin revelar si una dirección es elegible. Los trabajos pendientes permanecen cifrados e intactos hasta restaurar la clave.

La rotación requiere dejar que los trabajos pendientes terminen o caduquen antes de reemplazar la clave. No se implementa una interfaz de rotación de claves en este alcance.

### Worker

- Se inicia después de conectar y preparar el esquema y se detiene durante el apagado del backend.
- Consulta la cola cada segundo, con lotes de hasta 10 trabajos, y reclama en transacciones breves con `FOR UPDATE SKIP LOCKED` y lease, para que varias instancias no procesen el mismo trabajo simultáneamente.
- Realiza el envío fuera de la transacción de reclamo; no mantiene locks de base de datos durante una llamada de red.
- Reutiliza `sendPasswordResetCode` y sus dos intentos internos. Si falla, persiste un código de error saneado y programa hasta cinco intentos de trabajo con backoff de 2, 4, 8 y 16 segundos, siempre antes de la caducidad. Un lease de 2 minutos se renueva cada 30 segundos mientras un envío está en vuelo.
- El procesamiento es al menos una vez: un reinicio entre la aceptación del proveedor y la confirmación local puede producir un duplicado del mismo código, no un código distinto.
- Los logs registran ID del trabajo, estado y código de error seguro; no registran email, código, payload ni respuesta cruda del proveedor. El flujo de recuperación deja de escribir email/código en logs, incluso en desarrollo; el código local de desarrollo sigue disponible solo en la respuesta de desarrollo.

## Interfaz

- `RecoveryModal` pasa `slug` y `ctx` al servicio API.
- Se elimina el ping `/health` previo solo de este modal. El POST es la comprobación efectiva; si falla por red o servicio, se conserva el error explícito y no se avanza al paso del código.
- Al confirmarse la cola, el modal avanza al paso de código como hoy y usa copy localizado en `LanguageContext`: título “Solicitud recibida” y cuerpo “Si el correo está asociado a una cuenta con acceso a esta página, recibirás instrucciones en breve” (equivalente ES/EN). El portal super_admin usa copy equivalente; ninguno dice que el correo ya fue enviado.
- Se conserva el mismo copy neutro para una cuenta inexistente/no elegible. No se añade el texto solicitado originalmente que afirmaría que la cuenta pertenece a otro rol.
- El formato y consumo del código, `POST /auth/local/reset` y el TTL actual no cambian.

## Archivos esperados

- `backend/config/db.js` — tabla e índices idempotentes del outbox.
- `backend/controllers/localAuth.controller.js` — resolución de alcance, creación transaccional, auditoría y respuesta neutra.
- `backend/repositories/user.repo.js` — búsquedas de recuperación por correo + puerta/rol, sin lookup global para puertas.
- Repositorio/servicio nuevo del outbox y utilería de cifrado AES-GCM.
- Worker de correo de recuperación y su integración de inicio/parada en `backend/server.js`.
- `backend/config/env.js` y documentación de configuración — lectura/validación del secreto, sin incluir su valor.
- `backend/utils/recoveryPolicy.js` — conservar el código de respuesta solo en desarrollo y eliminar el código/email de logs de recuperación.
- `backend/services/mail.service.js` — envío reutilizable sin logs de destinatario ni respuesta cruda para recuperación.
- `backend/routes/localAuth.routes.js` / `app.js` — solo si se requiere ajustar contrato/ruta o limiter; mantener una sola política de limitación.
- `frontend/AIFormBuilder/src/pages/AccessLogin.jsx`, `src/components/auth/RecoveryModal.jsx`, `src/pages/LocalLogin.jsx`, `src/services/index.js` y `src/contexts/LanguageContext.jsx` — enviar contexto desde la puerta, mantener la pantalla de código y reemplazar “enviado” por confirmación neutral/localizada.
- Pruebas focalizadas en `backend/qa` y `frontend/AIFormBuilder/qa`.
- Actualizar `frontend/AIFormBuilder/AGENTS.md` con el comportamiento final y despliegue.

## Pruebas y verificación

### Backend

- Cuenta `form_creator` vinculada a la URL canónica correcta: crea hash + outbox atómicamente y no espera al proveedor.
- Cuenta de otra entidad, otro rol, sin vínculo a la URL, sin contraseña local o inexistente: no crea reset/outbox ni invoca el proveedor.
- Respuesta pública idéntica (estado y cuerpo) para cuenta elegible y no elegible.
- La rama sin slug solo admite super_admin conforme a `SUPER_ADMIN_EMAIL` y rol; nunca permite recuperación global de entity_admin/form_creator.
- Cifrado: round-trip correcto, nonce/tag aleatorios y rechazo de payload alterado o clave inválida.
- Atomicidad: fallo al insertar el outbox revierte también el reset.
- Worker: claim concurrente sin doble claim, recuperación de leases tras reinicio, reintentos/backoff, no envío de trabajo vencido/usado, limpieza del payload y fallo terminal saneado.
- Pruebas con mailer falso/diferible para demostrar que la respuesta del endpoint no espera la resolución del proveedor. Ningún correo real.

### Frontend

- La puerta pasa `slug`/`ctx` en el POST; no hay llamada previa a `/health`.
- El portal super_admin continúa enviando solo el correo y conserva su validación visual.
- El flujo solo avanza tras respuesta de cola aceptada; error HTTP/red mantiene al usuario en el paso de correo.
- Mensajes neutrales existen en español e inglés, el título/cuerpo no afirman entrega confirmada, y el error `recovery_queue_unavailable` se traduce en ambas lenguas.
- La respuesta de producción omite código/estado del proveedor; la respuesta de desarrollo conserva únicamente el código local de prueba y usa `queued`, no `mailed`.

### Puertas generales

Ejecutar pruebas focalizadas backend/frontend, `node --check` de JavaScript tocado, `tsc`, lint del frontend y build. Los tests de integración de base de datos usarán una base aislada cuyo nombre termine en `_test`, distinta de `DATABASE_URL`; los proveedores de correo serán simulados. No se conectará a la base de datos de la aplicación ni a un proveedor real.

## Despliegue y límites

- Configurar `RECOVERY_OUTBOX_ENCRYPTION_KEY` en los secretos del entorno antes del reinicio del backend para habilitar la recuperación.
- Sin clave válida, el reinicio mantiene la API disponible, registra la configuración faltante/inválida y deja el worker deshabilitado; las recuperaciones responden `503` de forma neutra.
- Con clave válida, el reinicio ejecuta el bootstrap idempotente de esquema y arranca el worker.
- No se requiere modificar la forma guardada de usuarios, URL canónicas ni códigos de recuperación.
- No se garantiza reducir la latencia del proveedor ni el tiempo de llegada a la bandeja; sí se reduce la espera bloqueante de la interfaz y se evita esperar al proveedor en la petición.
- El rollout a cualquier entorno requiere autorización explícita y queda fuera de esta especificación.
