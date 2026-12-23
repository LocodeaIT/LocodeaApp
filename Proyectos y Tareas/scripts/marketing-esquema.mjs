#!/usr/bin/env node
/**
 * Esquema de Marketing en Dataverse, dentro de la solución LocodeaObjetivos.
 *
 * Amplía las dos tablas de campañas que ya existen (no borra ni renombra nada):
 *   - loc_campana: el «play» (loc_enmarcha), el modo de salida (borradores o
 *     envío real), quién firma y las reglas de envío en JSON (loc_config).
 *   - loc_campanaempresa: la fase de cada empresa en el recorrido, la
 *     investigación, el desarrollo gratuito propuesto, el permiso (canal,
 *     fecha y nota: sin permiso no se programa ningún correo) y la respuesta.
 * Y crea una tabla nueva:
 *   - loc_campanacorreo: cada correo de la secuencia (paso 0, la pregunta, y 1 a 3), con su
 *     estado, la hora programada y los identificadores de Outlook que usa
 *     Power Automate para enlazar las respuestas.
 *
 * Es idempotente: comprueba cada pieza antes de crearla. Se autentica con la
 * sesión de Azure CLI en el inquilino de locodea. (ver contenido-esquema.mjs).
 *
 * Uso (desde esta carpeta):
 *   node marketing-esquema.mjs                      # entorno Locodea (producción)
 *   node marketing-esquema.mjs --simular            # solo lista lo que falta
 *
 * Después, las tablas se añaden como fuentes de datos de la app (desde app/):
 *   npx pa app add data-source --connector dataverse --table loc_campana --non-interactive
 *   npx pa app add data-source --connector dataverse --table loc_campanaempresa --non-interactive
 *   npx pa app add data-source --connector dataverse --table loc_campanacorreo --non-interactive
 *
 * Los valores de las opciones (4120007xx) deben coincidir con app/src/marketing/dataverse.ts.
 */
import { execFileSync } from 'node:child_process'

const args = process.argv.slice(2)
const opcion = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined }
const SIMULAR = args.includes('--simular')
const ENTORNO = (opcion('--entorno') ?? 'https://locodea.crm4.dynamics.com').replace(/\/$/, '')
const SOLUCION = opcion('--solucion') ?? 'LocodeaObjetivos'
const INQUILINO = opcion('--inquilino') ?? '406c94c5-51ea-41d0-85db-630c9083922e'
const IDIOMA = 3082
const API = `${ENTORNO}/api/data/v9.2/`

// ─────────────────────────────────────────────── acceso a la API con el token de Azure CLI (como contenido-esquema.mjs)

const token = execFileSync(process.platform === 'win32' ? 'az.cmd' : 'az',
  ['account', 'get-access-token', '--subscription', INQUILINO, '--resource', ENTORNO, '--query', 'accessToken', '-o', 'tsv'],
  { encoding: 'utf8', shell: process.platform === 'win32' }).trim()

class ErrorHttp extends Error {
  constructor(mensaje, estado) { super(mensaje); this.estado = estado }
}

async function peticion(ruta, { metodo = 'GET', cuerpo, cabeceras = {} } = {}) {
  const r = await fetch(API + ruta, {
    method: metodo,
    headers: {
      Authorization: `Bearer ${token}`, Accept: 'application/json', 'Content-Type': 'application/json; charset=utf-8',
      'OData-MaxVersion': '4.0', 'OData-Version': '4.0', ...cabeceras,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  })
  const texto = await r.text()
  if (!r.ok) throw new ErrorHttp(`${metodo} ${ruta} → ${r.status} ${texto}`, r.status)
  return texto ? JSON.parse(texto) : null
}

async function existe(ruta) {
  try { return await peticion(ruta) } catch (e) { if (e.estado === 404) return null; throw e }
}

const enSolucion = { 'MSCRM.SolutionUniqueName': SOLUCION }

// ─────────────────────────────────────────────── piezas de metadatos

const etiqueta = texto => ({
  '@odata.type': 'Microsoft.Dynamics.CRM.Label',
  LocalizedLabels: [{ '@odata.type': 'Microsoft.Dynamics.CRM.LocalizedLabel', Label: texto, LanguageCode: IDIOMA }],
})
const nivel = obligatorio => ({ Value: obligatorio ? 'ApplicationRequired' : 'None', CanBeChanged: true, ManagedPropertyLogicalName: 'canmodifyrequirementlevelsettings' })
const texto = (esquema, nombre, max = 200, obligatorio = false) => ({
  '@odata.type': 'Microsoft.Dynamics.CRM.StringAttributeMetadata', SchemaName: esquema, DisplayName: etiqueta(nombre),
  RequiredLevel: nivel(obligatorio), MaxLength: max, FormatName: { Value: 'Text' },
})
const memo = (esquema, nombre, max = 8000) => ({
  '@odata.type': 'Microsoft.Dynamics.CRM.MemoAttributeMetadata', SchemaName: esquema, DisplayName: etiqueta(nombre),
  RequiredLevel: nivel(false), MaxLength: max, Format: 'TextArea',
})
const entero = (esquema, nombre, min = -2147483648, max = 2147483647) => ({
  '@odata.type': 'Microsoft.Dynamics.CRM.IntegerAttributeMetadata', SchemaName: esquema, DisplayName: etiqueta(nombre),
  RequiredLevel: nivel(false), Format: 'None', MinValue: min, MaxValue: max,
})
const decimal = (esquema, nombre) => ({
  '@odata.type': 'Microsoft.Dynamics.CRM.DecimalAttributeMetadata', SchemaName: esquema, DisplayName: etiqueta(nombre),
  RequiredLevel: nivel(false), Precision: 2, MinValue: 0, MaxValue: 100000000000,
})
const fecha = (esquema, nombre) => ({
  '@odata.type': 'Microsoft.Dynamics.CRM.DateTimeAttributeMetadata', SchemaName: esquema, DisplayName: etiqueta(nombre),
  RequiredLevel: nivel(false), Format: 'DateOnly', DateTimeBehavior: { Value: 'DateOnly' },
})
const opciones = (esquema, nombre, valores) => ({
  '@odata.type': 'Microsoft.Dynamics.CRM.PicklistAttributeMetadata', SchemaName: esquema, DisplayName: etiqueta(nombre),
  RequiredLevel: nivel(false),
  OptionSet: {
    '@odata.type': 'Microsoft.Dynamics.CRM.OptionSetMetadata', IsGlobal: false, OptionSetType: 'Picklist',
    Options: valores.map(([Value, l]) => ({ Value, Label: etiqueta(l) })),
  },
})

const archivo = (esquema, nombre, kb = 10240) => ({
  '@odata.type': 'Microsoft.Dynamics.CRM.FileAttributeMetadata', SchemaName: esquema, DisplayName: etiqueta(nombre),
  RequiredLevel: nivel(false), MaxSizeInKB: kb,
})

const siNo = (esquema, nombre) => ({
  '@odata.type': 'Microsoft.Dynamics.CRM.BooleanAttributeMetadata', SchemaName: esquema, DisplayName: etiqueta(nombre),
  RequiredLevel: nivel(false), DefaultValue: false,
  OptionSet: {
    '@odata.type': 'Microsoft.Dynamics.CRM.BooleanOptionSetMetadata',
    TrueOption: { Value: 1, Label: etiqueta('Sí') }, FalseOption: { Value: 0, Label: etiqueta('No') },
  },
})
const momento = (esquema, nombre) => ({
  '@odata.type': 'Microsoft.Dynamics.CRM.DateTimeAttributeMetadata', SchemaName: esquema, DisplayName: etiqueta(nombre),
  RequiredLevel: nivel(false), Format: 'DateAndTime', DateTimeBehavior: { Value: 'UserLocal' },
})

// ─────────────────────────────────────────────── catálogos (mismos valores en la app)

const O = {
  modo: [[412000720, 'Borradores en Outlook'], [412000721, 'Envío real']],
  fase: [
    [412000730, 'Cargada'], [412000731, 'Investigada'], [412000732, 'Propuesta lista'], [412000733, 'Con permiso'],
    [412000734, 'En secuencia'], [412000735, 'Respondió'], [412000736, 'Reunión'], [412000737, 'Cliente'],
    [412000738, 'No interesa'], [412000739, 'No contactar'],
  ],
  canal: [
    [412000740, 'LinkedIn'], [412000741, 'Llamada'], [412000742, 'Visita'], [412000743, 'Nos escribió'],
    [412000744, 'Evento'], [412000745, 'Ya es cliente'],
  ],
  estadoCorreo: [
    [412000750, 'Esperando permiso'], [412000751, 'Programado'], [412000752, 'Borrador creado'], [412000753, 'Enviado'],
    [412000754, 'Cancelado'], [412000755, 'Error'],
  ],
}

// ─────────────────────────────────────────────── tablas (las dos primeras ya existen: solo se añaden columnas)

const TABLAS = [
  {
    esquema: 'loc_Campana', nombre: 'Campaña', plural: 'Campañas', descripcion: 'Campañas comerciales de locodea.',
    primaria: texto('loc_Nombre', 'Nombre', 200, true),
    columnas: [
      siNo('loc_EnMarcha', 'En marcha (play)'), opciones('loc_Modo', 'Modo de salida', O.modo),
      texto('loc_Remitente', 'Correo que firma', 200), memo('loc_Config', 'Reglas de envío (JSON)', 20000),
    ],
  },
  {
    esquema: 'loc_CampanaEmpresa', nombre: 'Empresa de campaña', plural: 'Empresas de campaña', descripcion: 'Empresas de una campaña. No son cuentas ni clientes potenciales del CRM.',
    primaria: texto('loc_Empresa', 'Empresa', 200, true),
    columnas: [
      opciones('loc_Fase', 'Fase', O.fase), entero('loc_Puntuacion', 'Puntuación (0-100)', 0, 100),
      texto('loc_Municipio', 'Municipio', 100), entero('loc_Empleados', 'Empleados', 0, 1000000),
      texto('loc_Telefono', 'Teléfono', 50), texto('loc_Linkedin', 'LinkedIn de la persona', 300),
      memo('loc_Senales', 'Señales detectadas', 4000), memo('loc_Investigacion', 'Investigación (markdown)', 100000),
      texto('loc_TipoPropuesta', 'Desarrollo gratuito propuesto', 100), texto('loc_TituloPropuesta', 'Título de la propuesta', 300),
      archivo('loc_PropuestaPdf', 'Propuesta en PDF (se adjunta al primer correo con permiso)'),
      texto('loc_PropuestaUrl', 'Enlace a la propuesta', 500), texto('loc_MaquetaUrl', 'Enlace a la maqueta', 500),
      memo('loc_MensajePermiso', 'Mensaje para pedir permiso', 4000), memo('loc_Guion', 'Guion de llamada o visita', 4000),
      opciones('loc_PermisoCanal', 'Permiso: canal', O.canal), fecha('loc_PermisoFecha', 'Permiso: fecha'),
      memo('loc_PermisoNota', 'Permiso: lo que dijo', 2000),
      momento('loc_FechaRespuesta', 'Fecha de respuesta'), memo('loc_Respuesta', 'Respuesta (extracto)', 4000),
    ],
  },
  {
    esquema: 'loc_CampanaCorreo', nombre: 'Correo de campaña', plural: 'Correos de campaña', descripcion: 'Cada correo de la secuencia de una empresa de campaña (paso 0, la pregunta, y 1 a 3). Lo envía Power Automate.',
    primaria: texto('loc_Asunto', 'Asunto', 300, true),
    columnas: [
      entero('loc_Paso', 'Paso (0 = la pregunta, 1-3 = la propuesta y seguimientos)', 0, 3), entero('loc_DiasTras', 'Días hábiles tras el anterior', 0, 60),
      memo('loc_Cuerpo', 'Cuerpo', 20000), texto('loc_Para', 'Para', 200), texto('loc_NombrePara', 'Nombre del destinatario', 200),
      opciones('loc_EstadoCorreo', 'Estado', O.estadoCorreo), momento('loc_ProgramadoPara', 'Programado para'),
      momento('loc_EnviadoEl', 'Enviado el'), texto('loc_MensajeId', 'Id del mensaje (Outlook)', 400),
      texto('loc_ConversacionId', 'Id de la conversación (Outlook)', 400), texto('loc_InternetId', 'Internet Message-Id', 400),
      memo('loc_Error', 'Error', 4000),
    ],
  },
]

/** [tabla que referencia, columna, tabla referenciada, nombre visible]. Sin borrado en cascada. */
const BUSQUEDAS = [
  ['loc_campanacorreo', 'loc_CampanaEmpresa', 'loc_campanaempresa', 'Empresa de campaña'],
  ['loc_campanacorreo', 'loc_Campana', 'loc_campana', 'Campaña'],
]

// ─────────────────────────────────────────────── ejecución

const log = (...m) => console.log(...m)
const faltan = []

async function asegurarTabla(t) {
  const ln = t.esquema.toLowerCase()
  if (await existe(`EntityDefinitions(LogicalName='${ln}')?$select=LogicalName`)) { log(`= tabla ${ln}`); return }
  faltan.push(`tabla ${ln}`)
  if (SIMULAR) return
  await peticion('EntityDefinitions', {
    metodo: 'POST', cabeceras: enSolucion,
    cuerpo: {
      '@odata.type': 'Microsoft.Dynamics.CRM.EntityMetadata',
      SchemaName: t.esquema, DisplayName: etiqueta(t.nombre), DisplayCollectionName: etiqueta(t.plural), Description: etiqueta(t.descripcion),
      OwnershipType: 'UserOwned', IsActivity: false, HasNotes: false, HasActivities: false,
      PrimaryNameAttribute: t.primaria.SchemaName.toLowerCase(),
      Attributes: [{ ...t.primaria, IsPrimaryName: true }],
    },
  })
  log(`+ tabla ${ln}`)
}

async function asegurarColumna(esquemaTabla, c) {
  const ln = esquemaTabla.toLowerCase(), col = c.SchemaName.toLowerCase()
  if (await existe(`EntityDefinitions(LogicalName='${ln}')/Attributes(LogicalName='${col}')?$select=LogicalName`)) return
  faltan.push(`columna ${ln}.${col}`)
  if (SIMULAR) return
  await peticion(`EntityDefinitions(LogicalName='${ln}')/Attributes`, { metodo: 'POST', cabeceras: enSolucion, cuerpo: c })
  log(`+ columna ${ln}.${col}`)
}

async function asegurarBusqueda([origen, esquema, destino, nombre]) {
  const relacion = `${destino}_${origen.replace(/^loc_/, '')}_${esquema.replace(/^loc_/, '').toLowerCase()}`
  if (await existe(`RelationshipDefinitions(SchemaName='${relacion}')`)) return
  faltan.push(`relación ${relacion}`)
  if (SIMULAR) return
  await peticion('RelationshipDefinitions', {
    metodo: 'POST', cabeceras: enSolucion,
    cuerpo: {
      '@odata.type': 'Microsoft.Dynamics.CRM.OneToManyRelationshipMetadata',
      SchemaName: relacion, ReferencedEntity: destino, ReferencingEntity: origen, ReferencedAttribute: `${destino}id`,
      CascadeConfiguration: {
        Assign: 'NoCascade', Delete: 'RemoveLink', Merge: 'NoCascade', Reparent: 'NoCascade',
        Share: 'NoCascade', Unshare: 'NoCascade', RollupView: 'NoCascade',
      },
      Lookup: { '@odata.type': 'Microsoft.Dynamics.CRM.LookupAttributeMetadata', SchemaName: esquema, DisplayName: etiqueta(nombre), RequiredLevel: nivel(false) },
    },
  })
  log(`+ relación ${relacion}`)
}

try {
  log(`Solución: ${SOLUCION}${ENTORNO ? ` · entorno ${ENTORNO}` : ''}${SIMULAR ? ' · SIMULACIÓN' : ''}`)
  // sin «&» ni espacios en la ruta: en Windows, si la petición pasa por el shell, los rompe
  const sol = await peticion(`solutions?$filter=uniquename%20eq%20%27${SOLUCION}%27`)
  if (!sol?.value?.length) throw new Error(`No existe la solución ${SOLUCION} en el entorno`)

  for (const t of TABLAS) await asegurarTabla(t)
  const tablasFaltan = faltan.length > 0
  if (!SIMULAR || !tablasFaltan) {
    for (const t of TABLAS) for (const c of t.columnas) await asegurarColumna(t.esquema, c)
    for (const b of BUSQUEDAS) await asegurarBusqueda(b)
  }

  if (!SIMULAR) {
    for (const t of TABLAS) {
      const meta = await peticion(`EntityDefinitions(LogicalName='${t.esquema.toLowerCase()}')?$select=MetadataId`)
      await peticion('AddSolutionComponent', {
        metodo: 'POST',
        cuerpo: { ComponentId: meta.MetadataId, ComponentType: 1, SolutionUniqueName: SOLUCION, AddRequiredComponents: false, DoNotIncludeSubcomponents: false },
      })
    }
    const entidades = TABLAS.map(t => `<entity>${t.esquema.toLowerCase()}</entity>`).join('')
    await peticion('PublishXml', { metodo: 'POST', cuerpo: { ParameterXml: `<importexportxml><entities>${entidades}</entities></importexportxml>` } })
    log('Personalizaciones publicadas.')
  }
  log(faltan.length ? `${SIMULAR ? 'Faltan' : 'Creados'}: ${faltan.length} elementos.` : 'Todo estaba ya creado.')
} catch (e) {
  console.error('\nERROR:', e.message)
  process.exitCode = 1
}
