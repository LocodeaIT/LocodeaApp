# Locodea App · instrucciones para Claude

Aplicación interna de Locodea: **Power Apps Code App** (React + Vite) sobre
**Dataverse**, publicada en el entorno de producción **Locodea**
(`4be63787-32b5-e497-a7e3-d6761a189d5c`, `locodea.crm4.dynamics.com`, tipo
Production, región Europa), dentro de la solución no gestionada
`LocodeaObjetivos` (`7cc78c5e-43f8-47b8-bd4c-c96be596616c`). App: `9b802cb5-020c-4ab4-baa4-b4e52b63852a`.

El entorno antiguo «Locodea PROD» (`d5102352-…`, `org1d0382e8.crm17.dynamics.com`,
tipo Developer, Suiza) queda como entorno de pruebas. La migración del 29/11/2026
está en `migracion-produccion/` (soluciones exportadas y `migrar-datos.py`, que
copia las tablas `loc_*` conservando identificadores y se puede repetir).
El código vive en `Proyectos y Tareas/app`; los scripts de Dataverse en
`Proyectos y Tareas/scripts`.

## Regla fija: publicar en PROD = commit y push a GitHub

**Siempre que se publique la app en PROD (`pa app push`), en la misma operación se
hace `git commit` y `git push` a GitHub (`origin`, rama `main`).** Nunca se deja
PROD por delante del repositorio: si un día alguien clona el repo, tiene que
tener exactamente lo que está publicado.

La forma de cumplirlo sin acordarse es usar siempre el script de publicación,
que hace las tres cosas seguidas y se detiene si algo falla:

```bash
cd "Proyectos y Tareas/app"
npm run publicar -- --mensaje "Qué cambia en esta publicación"
```

Equivale a: `npm run build` → `pa app push --non-interactive --solution-id fad88cef-…`
→ `git add -A && git commit && git push`. Si no hay nada que commitear, solo
publica y hace push de lo que hubiera pendiente.

Si por lo que sea se publica a mano con `pa app push`, hay que commitear y
pushear a continuación, antes de dar la tarea por terminada.

## Cómo se trabaja

- Rama de trabajo: `main`, al día con `origin/main`. `modulo-crm` ya está
  integrada y no se usa.
- Desarrollo local con datos de ejemplo (sin tocar Dataverse):
  `$env:VITE_DEMO='1'; npx vite --port 3000` en `Proyectos y Tareas/app`.
- Los datos reales están en las tablas `loc_*` de Dataverse. El esquema del CRM
  se crea o completa con `node scripts/crm-esquema.mjs` (idempotente). Los datos
  de prueba del CRM se insertan con `node scripts/crm-ejemplos.mjs` y se quitan
  con `--borrar`.
- Clientes potenciales: siguen el recorrido Entrada → Auditoría → Propuesta →
  Proyecto en marcha (`crm/recorrido.ts`, con pruebas). El seguimiento de la
  entrada outbound (`loc_seguimiento`, `loc_proximorecordatorio`…) lo escribe la
  automatización de Power Automate de Outlook. Las propuestas son ofertas con
  `loc_potencial`; las reuniones con el cliente son las de `loc_reunion` con
  `loc_potencial` / `loc_cuenta` y su tipo. «Arrancar proyecto» crea cuenta,
  contacto y proyecto y enlaza la historia a la cuenta; ya no crea oportunidad.
  Convive con Propuestas de clientes y el calendario de reuniones sin tocar sus
  tablas: la ficha del cliente potencial enseña sus propuestas de `loc_propuesta`
  (casadas por cuenta o por nombre de empresa) y las citas de Outlook que no son
  ya una de sus reuniones (mismo día y hora). Al arrancar, si su propuesta ya
  creó el proyecto se usa ese, y la propuesta abierta pasa a Aceptado con él.
  **Antes de publicar estos cambios hay que pasar `node scripts/crm-esquema.mjs`**
  en el entorno: sin esas columnas fallan los guardados de clientes potenciales
  y ofertas (las reuniones internas sí se siguen guardando).
- Finanzas del CRM (`app/src/gestion`, sección «Finanzas» del menú): gastos con
  foto (`loc_gasto`; la lista no descarga las fotos), caja a 90 días y documentos
  de clientes y proveedores (`loc_documento` con cuenta). Esquema con
  `node scripts/gestion-esquema.mjs`; ejemplos con `node scripts/gestion-ejemplos.mjs`
  (y `--borrar`). Añadió a las facturas `loc_importecobrado` / `loc_importepagado`
  y a la cuenta `loc_regimeniva`.
- Gestoría (`app/src/gestoria`): la gestoría fiscal y mercantil de Locodea SL.
  **El CRM registra; la Gestoría declara**: no da de alta facturas ni gastos, los
  lee. Motores puros con pruebas en `gestoria/fiscal` (apuntes, plazos, modelos,
  libros, revisión), `gestoria/contabilidad` (asientos automáticos, informes,
  Impuesto sobre Sociedades, cierre) y `gestoria/verifactu` (registro, huella,
  QR, XML). Solo la ven los socios; el rol «Asesor» (412000002) la ve en lectura.
  Esquema (6 tablas `loc_perfilfiscal`, `loc_presentacion`, `loc_asiento`,
  `loc_verifactuconfig`, `loc_registrofacturacion`, `loc_envioverifactu`, más las
  columnas fiscales de cuentas, facturas y gastos) con
  `node scripts/gestoria-esquema.mjs`; después, cada tabla nueva se añade como
  fuente de datos de la app. Si falta alguna, la Gestoría lo dice en vez de
  romperse. Valores de las opciones: 4120004xx–4120005xx.
- Verifactu: al registrar o anular una factura de venta, el CRM avisa
  (`crm/eventos.ts`) y la Gestoría crea su registro encadenado, de uno en uno.
  Las facturas en borrador no tienen número: lo reciben al registrarse (FV-, y
  FR- para rectificativas). En modo preparación no se envía nada; el envío lo
  hará `verifactu-servicio/` (Azure Functions) con el certificado en Key Vault.
  **El certificado nunca se guarda en la app, en Dataverse ni en el repositorio.**
- Pruebas: `npm test` (vitest) en `Proyectos y Tareas/app`. Los cálculos
  fiscales y contables no se tocan sin sus pruebas.
- Módulo Bóveda (`app/src/boveda`): contraseñas, claves API y notas seguras
  cifradas en el navegador (PBKDF2-SHA256 600 000 + AES-256-GCM, Web Crypto).
  `loc_boveda` guarda solo sal y clave envuelta; `loc_secreto.loc_datos`, el
  elemento cifrado. Nunca se escribe un secreto en claro en Dataverse, en
  localStorage ni en la consola. Esquema con `node scripts/boveda-esquema.mjs`.
  Si se cambia el formato, se sube la versión (`ALGORITMO` / `v1.` en
  `boveda/cripto.ts`) y se sigue sabiendo leer la anterior.
- Propuestas (`app/src/propuestas`, menú «Propuestas de clientes»): apuntes y
  posibles proyectos de clientes en un tablero por estados (Apunte → En
  conversación → Planificación → Propuesta enviada → Aceptado, y Descartado),
  con importe, probabilidad, fecha de decisión, tecnologías y un hilo de apuntes
  (JSON en `loc_apuntes`; los cambios de estado se apuntan solos) y adjuntos
  (`loc_adjuntopropuesta`, un archivo por fila como data URL en `loc_datos`,
  máx. 1 MB: las imágenes se comprimen en el navegador; la lista se carga sin
  los datos). Al aceptar una se ofrece pasarla a proyecto: se crea en la cartera
  con sus tecnologías como apartados y sus adjuntos enlazados (`loc_proyecto`),
  y la ficha del proyecto enseña de qué propuesta viene, sus apuntes y adjuntos.
  Tablas con `node scripts/propuestas-esquema.mjs` (token de Azure CLI, como
  `contenido-esquema.mjs`), ya creadas en PROD y añadidas como fuentes de datos.
  Si falta la tabla, la pantalla lo dice en vez de romperse. Opciones: 4120006xx.
- Calculadora de precios (`app/src/tarifas`, menú Catálogo → «Tarifas», que
  sustituye a Productos en el menú; la tabla de productos sigue y las líneas la
  usan). Motor puro con pruebas en `tarifas/motor.ts`: alcance por apartados
  (desarrollo Power Platform con integración, migración y formación por horas,
  con complejidad baja/media/alta), tamaño (trabajadores y facturación), país,
  plazo, relación (Grupo 1 / Grupo 2 / Externo), mínimo, redondeo y
  mantenimiento aparte. Tarifas en `loc_tarifaprecio` (JSON; una fila por
  guardado, se usa la última; solo los socios guardan). En ofertas y pedidos de
  venta la pestaña «Calculadora y líneas» es el carrito: cada cambio regenera
  las líneas y guarda el cálculo en `loc_calculoprecio` (también en documentos
  nuevos; los antiguos con líneas a mano las conservan hasta «Pasar a la
  calculadora»). Las líneas ya no eligen producto. Esquema con `node scripts/tarifas-esquema.mjs` y después
  `npx pa app add data-source --connector dataverse --table loc_tarifaprecio`.
  **Pasar el esquema antes de publicar**: sin la columna falla el guardado de
  los documentos con cálculo. Las tarifas de la calculadora web se importan
  desde la pantalla Tarifas («Importar de la calculadora web»).
  En la ficha se elige cuál de los tres precios del rango va al documento
  (mínimo negociable, recomendado o techo; `opcion` en el cálculo guardado).
- Presupuesto de ofertas y pedidos de venta: la pestaña «Conceptos del
  presupuesto» guarda cómo se desglosa (por fases, solo el concepto o por
  líneas), el concepto, las filas editables de cada modo con su importe (las
  fases con semanas y pago), forma de pago, condiciones y qué apartados se
  imprimen (`crm/presupuesto.ts`, con pruebas), en el mismo JSON de
  `loc_calculoprecio`, clave `presupuesto`: sin columna nueva. Pasa de la oferta
  al pedido. «Presupuesto en PDF» imprime `PresupuestoImpreso` (la plantilla
  LOC-AIS de Locodea) sin enseñar descuentos (precios netos); se guarda como
  PDF desde el diálogo de impresión. El soporte y mantenimiento no es una
  línea ni suma al total: si en la calculadora se marca «Incluir», el
  presupuesto lo ofrece como opcional con «Sí / No» para firmar.
- Menú lateral: cada apartado (Equipo, CRM, Finanzas…) se pliega pulsando su
  título (`ui/SeccionNav.tsx`, se recuerda en localStorage).
- Listas del To Do (`todo/listas.ts`, Mi día): listas propias que se comparten
  con otros miembros (`loc_listatodo`, ids en `loc_compartidacon`); la tarea
  enlaza su lista con `loc_tarea.loc_lista`. Reparto de gastos
  (`gestion/reparto.ts`, con pruebas): 51 % Jesús, 24,5 % Alejandro, 24,5 % Marco,
  salvo la parte «a cargo de» un miembro (`loc_gasto.loc_acargode` +
  `loc_importeacargo`; la licencia de Juan Ángel en la factura de Microsoft 365).
  Portfolio (`portfolio/`, Catálogo › Portfolio): `loc_portfolio` con enlaces a
  documentación y vídeos. Esquema con `node scripts/listas-portfolio-esquema.mjs`
  y después `npx pa app add data-source` de `loc_listatodo` y `loc_portfolio`.
  Mientras no estén, la app sigue funcionando: las columnas nuevas no se mandan
  y las pantallas lo dicen.
- Radar de contenido (`app/src/radar`, una sola entrada del menú con pestañas):
  publicaciones de LinkedIn que destacan, ideas de post, patrones y creadores;
  «Llevar a Contenido» crea la pieza en `loc_contenido` (serie «Radar de
  contenido»). La app no lee LinkedIn: lo hace `C:\Locodea\radar-contenido` y
  `node scripts/radar-cargar.mjs [--leer]` sube la lectura. Tabla `loc_radar`
  (`node scripts/radar-esquema.mjs`): una fila «lectura» con todo el JSON, que
  se sustituye en cada carga, y una fila «marca» por publicación o idea con lo
  que apunta el equipo, que la carga no toca. Si falta la tabla, la pantalla lo dice.
  El botón «Actualizar» escribe una petición en la fila «estado»;
  `scripts/radar-vigilante.mjs`, en el PC de Jesús, la recoge cada minuto, lee y
  apunta el progreso (`radar-vigilante-instalar.ps1` lo deja en el arranque,
  `-Quitar` lo quita). Mínimo 12 h entre lecturas: el valor está en el vigilante
  y en `app/src/radar/actualizacion.ts`, y va igual en los dos.
- Los scripts de Dataverse llaman al CLI con `npx -y @microsoft/dataverse`; en
  Windows conviene `$env:DATAVERSE_CLI=<ruta a bin/dataverse.js>` para que
  los `&` de las consultas OData no pasen por cmd.
- Todo en español: nombres de archivos, funciones, comentarios, mensajes de
  commit y textos de la interfaz.
- Antes de publicar: `npm run build` sin errores de TypeScript, `npm run lint` y `npm test`.

## Lo que no se toca sin preguntar

- `power.config.json` (appId, environmentId, fuentes de datos) y `.power/schemas`.
- Las tablas de Dataverse existentes: no se borran ni se renombran columnas.
- La Code App antigua «Locodea CRM» (`09024ae0-…`) está pendiente de borrar; no
  publicar nada ahí.
