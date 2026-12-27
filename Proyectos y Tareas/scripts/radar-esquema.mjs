#!/usr/bin/env node
/**
 * Esquema del Radar de contenido (menú «Radar de contenido»), dentro de la
 * solución LocodeaObjetivos. Una sola tabla, loc_radar, con dos tipos de fila:
 *   - «lectura»: una, con todo el JSON que sube scripts/radar-cargar.mjs.
 *   - «marca»: una por publicación o idea que toca el equipo (guardada, estado,
 *     notas); loc_nombre es su clave («post:…» o «idea:…»).
 *
 * Idempotente, como listas-portfolio-esquema.mjs (token de Azure CLI del inquilino de locodea.).
 *
 * Uso (desde esta carpeta):
 *   node radar-esquema.mjs              # entorno Locodea PROD
 *   node radar-esquema.mjs --simular    # solo lista lo que falta
 *
 * Después, desde app/:
 *   npx pa app add data-source --connector dataverse --table loc_radar --non-interactive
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
// ─────────────────────────────────────────────── tablas nuevas

const TABLAS = [
  {
    esquema: 'loc_Radar', nombre: 'Radar de contenido', plural: 'Radar de contenido', descripcion: 'Última lectura de publicaciones de LinkedIn y lo que el equipo marca sobre ellas',
    primaria: texto('loc_Nombre', 'Nombre', 200, true),
    columnas: [texto('loc_Tipo', 'Tipo (lectura o marca)', 20), memo('loc_Datos', 'Datos (JSON)', 1048576)],
  },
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

/** Profundidad del privilegio en roleprivileges → nombre que espera AddPrivilegesRole. */
const PROFUNDIDAD = { 1: 'Basic', 2: 'Local', 4: 'Deep', 8: 'Global' }

/**
 * Como en gestoria-esquema.mjs: copia a las tablas nuevas los privilegios que
 * cada rol propio tiene sobre loc_tarea, con la misma profundidad, para que el
 * equipo vea y marque el radar. Los administradores del sistema ya lo tienen todo.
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
  }

  if (!SIMULAR) {
    for (const t of TABLAS) {
      const meta = await peticion(`EntityDefinitions(LogicalName='${t.esquema.toLowerCase()}')?$select=MetadataId`)
      await peticion('AddSolutionComponent', {
        metodo: 'POST',
        cuerpo: { ComponentId: meta.MetadataId, ComponentType: 1, SolutionUniqueName: SOLUCION, AddRequiredComponents: false, DoNotIncludeSubcomponents: false },
      })
    }
    const entidades = TABLAS.map(t => t.esquema).map(e => `<entity>${e.toLowerCase()}</entity>`).join('')
    await peticion('PublishXml', { metodo: 'POST', cuerpo: { ParameterXml: `<importexportxml><entities>${entidades}</entities></importexportxml>` } })
    log('Personalizaciones publicadas.')
  }
  if (!SIMULAR || !tablasFaltan) await copiarPrivilegios(TABLAS.map(t => t.esquema.toLowerCase()))
  log(faltan.length ? `${SIMULAR ? 'Faltan' : 'Creados'}: ${faltan.length} elementos.` : 'Todo estaba ya creado.')
} catch (e) {
  console.error('\nERROR:', e.message)
  process.exitCode = 1
}
