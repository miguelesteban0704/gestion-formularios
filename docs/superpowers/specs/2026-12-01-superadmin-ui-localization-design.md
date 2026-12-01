# Localización exhaustiva de la interfaz de superadministración

## Contexto y objetivo

El panel ya ofrece español e inglés mediante `LanguageContext`, pero algunas
pantallas mezclan claves traducidas con textos escritos directamente en JSX,
etiquetas de estado y valores conocidos de catálogos. El objetivo es que todo
texto fijo presentado en las pantallas de superadministración cambie con el
idioma activo.

La ruta de inicio del `super_admin` redirige a la página de formularios
publicados (`PublicStats`), no a `Dashboard.jsx`. Por eso la auditoría empieza
por esa portada real y sigue el orden acordado con el usuario:

1. Formularios publicados.
2. Estadísticas generales.
3. Bandeja de entrada.
4. Usuarios.
5. Entidades.
6. Auditoría.
7. Configuración.

## Alcance

Auditar y localizar el contenido fijo visible en las páginas anteriores y en
los componentes que estas renderizan exclusivamente para completar su
experiencia:

- Títulos, subtítulos, nombres de secciones y encabezados de tarjetas.
- Texto de botones, acciones, formularios, filtros, opciones y placeholders.
- Encabezados y etiquetas de tablas, badges, estados, roles y valores estáticos
  conocidos de nomencladores.
- Mensajes de carga, estados vacíos, errores, confirmaciones, modales y drawers.
- Contenido de tooltips y atributos con significado para usuarios, incluidos
  `aria-label`, `title` y nombres accesibles.

Los valores estáticos conocidos tendrán traducciones explícitas ES/EN. No se
traducirán valores arbitrarios de registros o datos escritos por usuarios, como
nombres de personas o entidades, títulos de formularios, respuestas, códigos ni
texto libre.

## Fuera de alcance

- Cambios de backend, API, persistencia, rutas, permisos o formato de datos.
- Rediseño visual o cambio del comportamiento de las páginas.
- Localización de páginas fuera de la lista acordada.
- Traducción automática de contenido dinámico o de datos libres.

## Enfoque técnico

Se reutilizará la infraestructura existente:

- `useLanguage()` y `t()` de `src/contexts/LanguageContext.jsx` para el
  vocabulario general de interfaz.
- `useRoleT()` y `rt()` de `src/lib/roleI18n.js` para el vocabulario propio de
  administración y roles.

Cada cadena fija que hoy esté literal o condicionada manualmente por idioma se
reemplazará con una clave ES/EN en el diccionario apropiado. Los estados y roles
conocidos se resolverán mediante mapeos explícitos; el contenido libre que llega
de los datos no se alterará. Se evitarán duplicar diccionarios, introducir una
nueva biblioteca o automatizar sustituciones de texto sin contexto.

La inspección será incremental, comenzando por `PublicStats` y siguiendo el
orden de pantallas establecido. Se revisarán tanto los archivos de página como
sus componentes de presentación específicos cuando sean el origen de una
cadena fija.

## Criterios de aceptación

1. En cada pantalla del alcance, las cadenas fijas visibles usan `t()` o `rt()`;
   no quedan textos de interfaz codificados directamente, incluyendo los
   atributos accesibles y textos de componentes de apoyo revisados.
2. Cada clave utilizada existe en ambos diccionarios (español e inglés), sin
   diferencias accidentales de claves ni claves que aparezcan como texto en la
   interfaz.
3. Los roles, estados y valores estáticos conocidos se muestran en el idioma
   activo; los datos dinámicos se mantienen exactamente como fueron guardados.
4. No cambian las rutas, permisos, contratos de datos ni el comportamiento de
   las acciones.
5. Las verificaciones enfocadas y las puertas existentes terminan sin
   regresiones nuevas.

## Verificación

- Revisar cada pantalla y los componentes específicos que renderiza, buscando
  texto fijo en JSX, atributos, encabezados, tablas, badges, estados y
  nomencladores.
- Confirmar que las claves añadidas están presentes en español e inglés y que
  las cadenas se obtienen del contexto de idioma, no de ternarios locales.
- Ejecutar `npm run typecheck`, `npm run lint`, `npm run build` y las
  comprobaciones QA existentes pertinentes. Comparar cualquier resultado de QA
  con el baseline documentado antes de atribuir fallos preexistentes a este
  cambio.
- Si se requiere una verificación automatizada adicional para cubrir el
  contrato ES/EN, mantenerla focalizada y sin añadir dependencias.

## Riesgos y mitigaciones

- **Cadenas repartidas entre páginas y componentes:** revisar los componentes
  específicos importados por cada página, no solo el archivo de ruta.
- **Datos dinámicos confundidos con etiquetas:** localizar únicamente valores
  conocidos de enumeraciones/catálogos y preservar texto de usuario.
- **Vocabularios duplicados entre diccionarios:** escoger `t()` o `rt()` según
  las convenciones del proyecto y verificar ambos idiomas para cada clave.
- **Claves ya existentes o duplicadas:** buscar en los diccionarios antes de
  agregar claves y conservar una sola definición efectiva por idioma.
