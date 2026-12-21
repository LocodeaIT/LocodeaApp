#!/usr/bin/env node
/**
 * Esquema de las listas del To Do, el reparto de gastos y el Portfolio, dentro
 * de la solución LocodeaObjetivos:
 *   - loc_listatodo: listas propias del To Do (Mi día) con su dueño y con qué
 *     miembros se comparten (JSON de ids en loc_compartidacon). Las tareas
 *     enlazan su lista con loc_tarea.loc_lista.
 *   - loc_gasto.loc_acargode + loc_importeacargo: miembro que paga una parte del
 *     gasto él solo (la licencia de Juan Ángel dentro de la factura de
 *     Microsoft 365) y cuánto; vacío el importe = todo. El resto se reparte
 *     entre los socios (51 / 24,5 / 24,5).
 *   - loc_portfolio: proyectos hechos para enseñar (menú Catálogo › Portfolio),
 *     con resumen, tecnologías, portada y enlaces a documentación y vídeos
 *     (JSON en loc_enlaces).
 *
 * Idempotente, como propuestas-esquema.mjs (token de Azure CLI del inquilino de locodea.).
 *
 * Uso (desde esta carpeta):
 *   node listas-portfolio-esquema.mjs              # entorno Locodea PROD
 *   node listas-portfolio-esquema.mjs --simular    # solo lista lo que falta
 *
 * Después, desde app/:
 *   npx pa app add data-source --connector dataverse --table loc_listatodo --non-interactive
 *   npx pa app add data-source --connector dataverse --table loc_portfolio --non-interactive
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

const booleano = (esquema, nombre) => ({
  '@odata.type': 'Microsoft.Dynamics.CRM.BooleanAttributeMetadata', SchemaName: esquema, DisplayName: etiqueta(nombre),
  RequiredLevel: nivel(false), DefaultValue: false,
  OptionSet: {
    '@odata.type': 'Microsoft.Dynamics.CRM.BooleanOptionSetMetadata',
    TrueOption: { Value: 1, Label: etiqueta('Sí') }, FalseOption: { Value: 0, Label: etiqueta('No') },
  },
})

// ─────────────────────────────────────────────── tablas nuevas

const TABLAS = [
  {
    esquema: 'loc_ListaTodo', nombre: 'Lista de To Do', plural: 'Listas de To Do', descripcion: 'Listas propias del To Do de cada miembro, que se pueden compartir con otros',
    primaria: texto('loc_Nombre', 'Nombre', 200, true),
    columnas: [texto('loc_Color', 'Color', 20), memo('loc_CompartidaCon', 'Compartida con (JSON de ids de miembro)', 4000), entero('loc_Orden', 'Orden')],
  },
  {
    esquema: 'loc_Portfolio', nombre: 'Proyecto del portfolio', plural: 'Portfolio', descripcion: 'Proyectos hechos para enseñar a clientes: resumen, tecnologías, documentación y vídeos',
    primaria: texto('loc_Titulo', 'Título', 200, true),
    columnas: [
      texto('loc_Cliente', 'Cliente', 200), texto('loc_Sector', 'Sector', 200), texto('loc_Tecnologias', 'Tecnologías', 400),
      memo('loc_Resumen', 'Resumen', 8000), memo('loc_Enlaces', 'Documentación y vídeos (JSON)', 100000),
      memo('loc_Portada', 'Portada (data URL)', 1048576), fecha('loc_Fecha', 'Fecha del proyecto'),
      booleano('loc_Destacado', 'Destacado'), entero('loc_Orden', 'Orden'),
    ],
  },
]

/** Columnas nuevas en tablas que ya existen: [esquema de la tabla, columna]. */
const COLUMNAS_EXISTENTES = [['loc_gasto', decimal('loc_ImporteACargo', 'Importe a cargo de')]]

/** [tabla que referencia, columna, tabla referenciada, nombre visible]. Sin borrado en cascada. */
const BUSQUEDAS = [
  ['loc_listatodo', 'loc_Propietario', 'loc_miembro', 'Propietario'],
  ['loc_tarea', 'loc_Lista', 'loc_listatodo', 'Lista del To Do'],
  ['loc_gasto', 'loc_ACargoDe', 'loc_miembro', 'A cargo de'],
  ['loc_portfolio', 'loc_Proyecto', 'loc_proyecto', 'Proyecto'],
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

/** Profundidad del privilegio en roleprivileges → nombre que espera AddPrivilegesRole. */
const PROFUNDIDAD = { 1: 'Basic', 2: 'Local', 4: 'Deep', 8: 'Global' }

/**
 * Como en gestoria-esquema.mjs: copia a las tablas nuevas los privilegios que
 * cada rol propio tiene sobre loc_tarea, con la misma profundidad, para que el
 * equipo vea las listas compartidas y el portfolio de los demás. Los
 * administradores del sistema ya lo tienen todo.
 */
async function copiarPrivilegios(nuevas, sufijo = 'loc_tarea') {
  const modelo = (await peticion(`privileges?$select=privilegeid,name&$filter=endswith(name,%27${sufijo}%27)`))?.value ?? []
  if (!modelo.length) { log(`(sin privilegios de ${sufijo}: nada que copiar)`); return }
  const verbo = p => p.name.slice(3, p.name.length - sufijo.length)
  const porRol = new Map()
  for (const p of modelo) {
    const filas = (await peticion(`roleprivilegescollection?$select=roleid,privilegedepthmask&$filter=privilegeid%20eq%20${p.privilegeid}`))?.value ?? []
    for (const f of filas) {
      const l = porRol.get(f.roleid) ?? []
      l.push({ verbo: verbo(p), profundidad: PROFUNDIDAD[f.privilegedepthmask] ?? 'Global' })
      porRol.set(f.roleid, l)
    }
  }
  for (const [rol, privilegios] of porRol) {
    const r = await peticion(`roles(${rol})?$select=name,ismanaged`)
    if (r.ismanaged || /administrador del sistema|system administrator|personalizador|system customizer/i.test(r.name)) continue
    const anadir = []
    for (const tabla of nuevas) {
      for (const { verbo: v, profundidad } of privilegios) {
        const pr = (await peticion(`privileges?$select=privilegeid&$filter=name%20eq%20%27prv${v}${tabla}%27`))?.value?.[0]
        if (pr) anadir.push({ PrivilegeId: pr.privilegeid, Depth: profundidad })
      }
    }
    if (!anadir.length) continue
    faltan.push(`privilegios del rol «${r.name}» (${anadir.length})`)
    if (SIMULAR) continue
    try {
      await peticion(`roles(${rol})/Microsoft.Dynamics.CRM.AddPrivilegesRole`, {
        metodo: 'POST',
        cuerpo: { Privileges: anadir.map(x => ({ '@odata.type': 'Microsoft.Dynamics.CRM.RolePrivilege', PrivilegeId: x.PrivilegeId, Depth: x.Depth })) },
      })
      log(`+ privilegios del rol «${r.name}» sobre ${nuevas.length} tablas`)
    } catch (e) {
      log(`! no se pudieron dar privilegios al rol «${r.name}»: ${e.message.slice(0, 200)}`)
    }
  }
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
    for (const [t, c] of COLUMNAS_EXISTENTES) await asegurarColumna(t, c)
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
    const entidades = [...TABLAS.map(t => t.esquema), 'loc_tarea', 'loc_gasto'].map(e => `<entity>${e.toLowerCase()}</entity>`).join('')
    await peticion('PublishXml', { metodo: 'POST', cuerpo: { ParameterXml: `<importexportxml><entities>${entidades}</entities></importexportxml>` } })
    log('Personalizaciones publicadas.')
  }
  if (!SIMULAR || !tablasFaltan) await copiarPrivilegios(TABLAS.map(t => t.esquema.toLowerCase()))
  log(faltan.length ? `${SIMULAR ? 'Faltan' : 'Creados'}: ${faltan.length} elementos.` : 'Todo estaba ya creado.')
} catch (e) {
  console.error('\nERROR:', e.message)
  process.exitCode = 1
}
