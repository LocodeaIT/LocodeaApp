/**
 * Flujos de Power Automate de Marketing (sección Marketing de la Locodea App).
 *
 *  A · «Marketing · enviar correos»: cada 10 minutos coge el correo programado
 *      más antiguo cuya hora ya ha llegado y, si la campaña está en marcha y la
 *      empresa sigue abierta, lo crea en el buzón de la conexión de Outlook:
 *      como borrador (modo Borradores) o enviado (modo Envío real). Guarda los
 *      ids de Outlook para reconocer la respuesta. Uno por pasada: el ritmo lo
 *      marca la hora que puso la app. El correo 2 y el 3 solo salen si el
 *      anterior ya salió.
 *  B · «Marketing · leer respuestas»: con cada correo que entra en la bandeja,
 *      busca su conversación entre los correos de campaña. Si es una respuesta,
 *      apunta la respuesta y pasa la empresa a «Respondió»; si pide la baja o
 *      es un rebote, a «No contactar». En los dos casos cancela lo pendiente.
 *      Las respuestas automáticas (fuera de la oficina) no cuentan.
 *
 * Uso:
 *   node scripts/marketing-flujos.mjs                → escribe los JSON en scripts/flujos-marketing/
 *   node scripts/marketing-flujos.mjs --publicar     → los crea (apagados) en el entorno
 *   node scripts/marketing-flujos.mjs --activar      → los enciende
 *
 * Necesita `az login` con una cuenta del tenant de locodea. Y dos conexiones de
 * la cuenta que envía (admin@locodea.com): Office 365 Outlook y Dataverse.
 */
import { execSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ENTORNO = process.env.ENTORNO_FLOW ?? '4be63787-32b5-e497-a7e3-d6761a189d5c'
const TENANT = '406c94c5-51ea-41d0-85db-630c9083922e'
const DATAVERSE = 'https://locodea.crm4.dynamics.com'
const CONEXION_OUTLOOK = process.env.CONEXION_OUTLOOK ?? 'fce9f0421144461683ec8a67b21ddb03' // admin@locodea.com
const CONEXION_DATAVERSE = process.env.CONEXION_DATAVERSE ?? 'a26470d3775f451c8557a6924a22343c' // «Dataverse marketing (admin@locodea.com)»

// opciones (scripts/marketing-esquema.mjs)
const MODO_REAL = 412000721
const REMITENTE = 'admin@locodea.com' // si la campaña no dice otro
const BUZON_RESPUESTAS = process.env.BUZON_RESPUESTAS ?? 'info@locodea.com' // buzón compartido donde llegan las respuestas
const FASE = { permiso: 412000733, secuencia: 412000734, respondio: 412000735, reunion: 412000736, cliente: 412000737, noContactar: 412000739 }
const ESTADO = { esperando: 412000750, programado: 412000751, borrador: 412000752, enviado: 412000753, cancelado: 412000754, error: 412000755 }

// ─────────────────────────────────────────────── piezas

const auth = "@parameters('$authentication')"
const dv = (op, parameters, runAfter = {}) => ({
  type: 'OpenApiConnection', runAfter,
  inputs: { host: { apiId: '/providers/Microsoft.PowerApps/apis/shared_commondataserviceforapps', connectionName: 'shared_commondataserviceforapps', operationId: op }, parameters, authentication: auth },
})
const graph = (method, uri, body, runAfter = {}) => ({
  type: 'OpenApiConnection', runAfter,
  inputs: {
    host: { apiId: '/providers/Microsoft.PowerApps/apis/shared_office365', connectionName: 'shared_office365', operationId: 'HttpRequest' },
    parameters: { Uri: uri, Method: method, ContentType: 'application/json', CustomHeader1: 'Prefer: IdType="ImmutableId"', ...(body ? { Body: body } : {}) },
    authentication: auth,
  },
})
const listar = (tabla, filtro, extra = {}, runAfter = {}) => dv('ListRecords', { entityName: tabla, $filter: filtro, ...extra }, runAfter)
const actualizar = (tabla, id, campos, runAfter = {}) => dv('UpdateRecord', { entityName: tabla, recordId: id, ...Object.fromEntries(Object.entries(campos).map(([k, v]) => [`item/${k}`, v])) }, runAfter)
const si = (expresion, siAcciones, noAcciones = {}, runAfter = {}) => ({ type: 'If', expression: expresion, actions: siAcciones, else: { actions: noAcciones }, runAfter })
const ok = n => ({ [n]: ['Succeeded'] })
const compose = (inputs, runAfter = {}) => ({ type: 'Compose', inputs, runAfter })

/** Encadena acciones en orden: cada una corre tras la anterior. */
function cadena(acciones) {
  let previa = null
  const r = {}
  for (const [n, a] of Object.entries(acciones)) {
    r[n] = previa && !Object.keys(a.runAfter ?? {}).length ? { ...a, runAfter: ok(previa) } : a
    previa = n
  }
  return r
}

const definicion = (triggers, acciones) => ({
  $schema: 'https://schema.management.azure.com/providers/Microsoft.Logic/schemas/2016-06-01/workflowdefinition.json#',
  contentVersion: '1.0.0.0',
  parameters: { $connections: { defaultValue: {}, type: 'Object' }, $authentication: { defaultValue: {}, type: 'SecureObject' } },
  triggers, actions: cadena(acciones),
})

// ─────────────────────────────────────────────── A · enviar

const MADRID = "convertFromUtc(utcNow(),'Romance Standard Time')"
const it = c => `items('Cada_correo')?['${c}']`
const campanaDe = c => `items('Cada_correo')?['loc_Campana']?['${c}']`
const empresaDe = c => `items('Cada_correo')?['loc_CampanaEmpresa']?['${c}']`
const volverAEsperar = { loc_estadocorreo: ESTADO.esperando, loc_programadopara: null }

const enviar = definicion(
  { Cada_10_minutos: { type: 'Recurrence', recurrence: { frequency: 'Minute', interval: 10, timeZone: 'Romance Standard Time' } } },
  {
    // red de seguridad: nunca fuera de lunes a viernes de 8:00 a 19:00 (la app ya da horas dentro de las franjas)
    En_horario: si(
      { and: [
        { greaterOrEquals: [`@dayOfWeek(${MADRID})`, 1] }, { lessOrEquals: [`@dayOfWeek(${MADRID})`, 5] },
        { greaterOrEquals: [`@int(formatDateTime(${MADRID},'HHmm'))`, 800] }, { less: [`@int(formatDateTime(${MADRID},'HHmm'))`, 1900] },
      ] },
      cadena({
        Correos_debidos: listar('loc_campanacorreos', `loc_estadocorreo eq ${ESTADO.programado} and loc_programadopara le @{utcNow()}`, {
          $orderby: 'loc_programadopara asc', $top: 1,
          $expand: 'loc_Campana($select=loc_enmarcha,loc_modo,loc_remitente),loc_CampanaEmpresa($select=loc_fase,loc_correo)',
        }),
        Cada_correo: {
          type: 'Foreach', foreach: "@outputs('Correos_debidos')?['body/value']",
          actions: cadena({
              Empresa_abierta: si({ or: [{ equals: [`@${empresaDe('loc_fase')}`, FASE.permiso] }, { equals: [`@${empresaDe('loc_fase')}`, FASE.secuencia] }] },
                  {
                    Campana_en_marcha: si({ equals: [`@${campanaDe('loc_enmarcha')}`, true] },
                      cadena({
                        Anterior_salio: listar('loc_campanacorreos',
                          `_loc_campanaempresa_value eq @{${it('_loc_campanaempresa_value')}} and loc_paso eq @{sub(${it('loc_paso')},1)} and (loc_estadocorreo eq ${ESTADO.enviado} or loc_estadocorreo eq ${ESTADO.borrador}) and loc_enviadoel le @{addDays(utcNow(),mul(-1,coalesce(${it('loc_diastras')},0)))}`,
                          { $select: 'loc_campanacorreoid', $top: 1 }),
                        Puede_salir: si({ or: [{ lessOrEquals: [`@${it('loc_paso')}`, 1] }, { greater: [`@length(outputs('Anterior_salio')?['body/value'])`, 0] }] },
                          cadena({
                            Mensaje: compose({
                              // sale como el remitente de la campaña (info@): admin@ tiene «Enviar como» en ese buzón
                              from: { emailAddress: { address: `@coalesce(${campanaDe('loc_remitente')},'${REMITENTE}')` } },
                              subject: `@${it('loc_asunto')}`,
                              body: { contentType: 'Text', content: `@${it('loc_cuerpo')}` },
                              toRecipients: [{ emailAddress: { address: `@${it('loc_para')}`, name: `@coalesce(${it('loc_nombrepara')},'')` } }],
                            }),
                            Crear_en_Outlook: graph('POST', 'https://graph.microsoft.com/v1.0/me/messages', "@{string(outputs('Mensaje'))}"),
                            Envio_real: si({ equals: [`@${campanaDe('loc_modo')}`, MODO_REAL] },
                              { Enviar: graph('POST', "https://graph.microsoft.com/v1.0/me/messages/@{body('Crear_en_Outlook')?['id']}/send", null) }),
                            Apuntar_salida: actualizar('loc_campanacorreos', `@${it('loc_campanacorreoid')}`, {
                              loc_estadocorreo: `@if(equals(${campanaDe('loc_modo')},${MODO_REAL}),${ESTADO.enviado},${ESTADO.borrador})`,
                              loc_enviadoel: '@utcNow()',
                              loc_mensajeid: "@body('Crear_en_Outlook')?['id']",
                              loc_conversacionid: "@body('Crear_en_Outlook')?['conversationId']",
                              loc_internetid: "@body('Crear_en_Outlook')?['internetMessageId']",
                              loc_error: '',
                            }),
                            Empresa_en_secuencia: si({ equals: [`@${empresaDe('loc_fase')}`, FASE.permiso] },
                              { Pasar_a_secuencia: actualizar('loc_campanaempresas', `@${it('_loc_campanaempresa_value')}`, { loc_fase: FASE.secuencia }) }),
                            Apuntar_error: {
                              ...actualizar('loc_campanacorreos', `@${it('loc_campanacorreoid')}`, {
                                loc_estadocorreo: ESTADO.error,
                                loc_error: "@{take(concat('Outlook no lo aceptó: ', string(coalesce(body('Crear_en_Outlook'), body('Enviar'), ''))), 3900)}",
                              }),
                              // corre si falla Crear (Envio_real queda «Skipped») o Enviar (Envio_real «Failed»)
                              runAfter: { Envio_real: ['Failed', 'TimedOut', 'Skipped'] },
                            },
                          }),
                          // el anterior aún no salió (o salió hace poco): lo vuelve a mirar mañana, sin pasar por la app
                          cadena({
                            Anterior_fallido: listar('loc_campanacorreos',
                              `_loc_campanaempresa_value eq @{${it('_loc_campanaempresa_value')}} and loc_paso eq @{sub(${it('loc_paso')},1)} and (loc_estadocorreo eq ${ESTADO.error} or loc_estadocorreo eq ${ESTADO.cancelado})`,
                              { $select: 'loc_campanacorreoid', $top: 1 }),
                            Anterior_no_salio: si({ greater: [`@length(outputs('Anterior_fallido')?['body/value'])`, 0] },
                              { Cancelar_por_el_anterior: actualizar('loc_campanacorreos', `@${it('loc_campanacorreoid')}`, { loc_estadocorreo: ESTADO.cancelado, loc_error: 'No salió el correo anterior de la secuencia.' }) },
                              { Esperar_al_anterior: actualizar('loc_campanacorreos', `@${it('loc_campanacorreoid')}`, { loc_programadopara: '@addDays(utcNow(),1)' }) }),
                          })),
                      }),
                      { Campana_parada: actualizar('loc_campanacorreos', `@${it('loc_campanacorreoid')}`, volverAEsperar) }),
                  },
                  // respondió, no interesa o baja: este correo ya no sale
                  { Cancelar: actualizar('loc_campanacorreos', `@${it('loc_campanacorreoid')}`, { loc_estadocorreo: ESTADO.cancelado }) }),
          }),
        },
      })),
  },
)
// ─────────────────────────────────────────────── B · respuestas

const t = c => `triggerOutputs()?['body/${c}']`
const primero = c => `first(outputs('Correo_de_campana')?['body/value'])?['${c}']`
const asunto = `toLower(coalesce(${t('subject')},''))`
const remite = `toLower(coalesce(${t('from')},''))`
const texto = `toLower(coalesce(${t('bodyPreview')},''))`

const respuestasDe = disparador => definicion(
  { Al_llegar_un_correo: { type: 'OpenApiConnectionNotification', splitOn: "@triggerOutputs()?['body/value']", inputs: { ...disparador, authentication: auth } } },
  {
    // por la conversación; si no, por quien escribe: alguien a quien ya le salió un correo de campaña
    Correo_de_campana: listar('loc_campanacorreos', `loc_conversacionid eq '@{replace(coalesce(${t('conversationId')},'-'),'''','''''')}' or (loc_para eq '@{replace(coalesce(${t('from')},'-'),'''','''''')}' and loc_estadocorreo eq ${ESTADO.enviado})`, {
      $select: 'loc_campanacorreoid,_loc_campanaempresa_value', $top: 1, $orderby: 'loc_enviadoel desc', $expand: 'loc_CampanaEmpresa($select=loc_fase)',
    }),
    Es_de_campana: si({ greater: ["@length(outputs('Correo_de_campana')?['body/value'])", 0] },
      cadena({
        Tipo: compose({
          automatica: `@or(contains(${asunto},'respuesta automática'),contains(${asunto},'automatic reply'),contains(${asunto},'fuera de la oficina'),contains(${asunto},'out of office'),startsWith(${asunto},'autoreply'))`,
          rebote: `@or(contains(${remite},'mailer-daemon'),contains(${remite},'postmaster'),startsWith(${asunto},'undeliverable'),startsWith(${asunto},'no se puede entregar'),startsWith(${asunto},'no entregado'))`,
          baja: `@or(startsWith(trim(${texto}),'baja'),contains(${texto},' baja'),contains(${texto},'darme de baja'),contains(${texto},'no me escrib'))`,
        }),
        No_es_automatica: si({ equals: ["@outputs('Tipo')?['automatica']", false] },
          cadena({
            Apuntar_respuesta: actualizar('loc_campanaempresas', `@${primero('_loc_campanaempresa_value')}`, {
              // en reunión o ya cliente no se le baja de fase; si pide la baja o rebota, sí
              loc_fase: `@if(or(outputs('Tipo')?['rebote'],outputs('Tipo')?['baja']),${FASE.noContactar},if(or(equals(${primero('loc_CampanaEmpresa')}?['loc_fase'],${FASE.reunion}),equals(${primero('loc_CampanaEmpresa')}?['loc_fase'],${FASE.cliente})),${primero('loc_CampanaEmpresa')}?['loc_fase'],${FASE.respondio}))`,
              loc_fecharespuesta: '@utcNow()',
              loc_respuesta: `@{take(concat(if(outputs('Tipo')?['rebote'],'[Rebote] ',if(outputs('Tipo')?['baja'],'[Baja] ','')),coalesce(${t('bodyPreview')},'')),3900)}`,
            }),
            Pendientes: listar('loc_campanacorreos', `_loc_campanaempresa_value eq @{${primero('_loc_campanaempresa_value')}} and (loc_estadocorreo eq ${ESTADO.esperando} or loc_estadocorreo eq ${ESTADO.programado})`, { $select: 'loc_campanacorreoid' }),
            Cancelar_pendientes: {
              type: 'Foreach', foreach: "@outputs('Pendientes')?['body/value']",
              actions: { Cancelar: actualizar('loc_campanacorreos', "@items('Cancelar_pendientes')?['loc_campanacorreoid']", { loc_estadocorreo: ESTADO.cancelado }) },
            },
          })),
      })),
  },
)

const respuestasAdmin = respuestasDe({
  host: { apiId: '/providers/Microsoft.PowerApps/apis/shared_office365', connectionName: 'shared_office365', operationId: 'OnNewEmailV3' },
  parameters: { folderPath: 'Inbox', importance: 'Any', fetchOnlyWithAttachment: false, includeAttachments: false },
})
const respuestasInfo = respuestasDe({
  host: { apiId: '/providers/Microsoft.PowerApps/apis/shared_office365', connectionName: 'shared_office365', operationId: 'SharedMailboxOnNewEmailV2' },
  parameters: { mailboxAddress: BUZON_RESPUESTAS, folderId: 'Inbox', importance: 'Any', hasAttachments: false, includeAttachments: false },
})

const FLUJOS = [
  ['Marketing · enviar correos', enviar],
  ['Marketing · leer respuestas', respuestasAdmin],
  ['Marketing · leer respuestas de info', respuestasInfo],
]

// ─────────────────────────────────────────────── publicar

const aqui = dirname(fileURLToPath(import.meta.url))
const salida = join(aqui, 'flujos-marketing')
mkdirSync(salida, { recursive: true })
for (const [nombre, d] of FLUJOS) writeFileSync(join(salida, `${nombre.split(' · ')[1].replace(/ /g, '-')}.json`), JSON.stringify(d, null, 2))

const publicar = process.argv.includes('--publicar')
const activar = process.argv.includes('--activar')
if (!publicar && !activar) { console.log('Escritos en', salida, '(añade --publicar para crearlos)'); process.exit(0) }

const token = execSync(`az account get-access-token --subscription ${TENANT} --resource https://service.flow.microsoft.com/ --query accessToken -o tsv`, { encoding: 'utf8' }).trim()
const base = `https://api.flow.microsoft.com/providers/Microsoft.ProcessSimple/environments/${ENTORNO}/flows`
async function http(method, url, body) {
  const r = await fetch(url, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  const t = await r.text()
  let j = t
  try { j = t ? JSON.parse(t) : {} } catch { /* texto */ }
  return { status: r.status, j }
}

const existentes = await http('GET', `${base}?api-version=2016-11-01`)
const ids = Object.fromEntries((existentes.j.value ?? []).map(f => [f.properties.displayName, f.name]))

if (publicar) {
  const refs = {
    shared_commondataserviceforapps: { connectionName: CONEXION_DATAVERSE, source: 'Embedded', id: '/providers/Microsoft.PowerApps/apis/shared_commondataserviceforapps', tier: 'NotSpecified' },
    shared_office365: { connectionName: CONEXION_OUTLOOK, source: 'Embedded', id: '/providers/Microsoft.PowerApps/apis/shared_office365', tier: 'NotSpecified' },
  }
  for (const [nombre, d] of FLUJOS) {
    if (ids[nombre]) console.log('  borrado el anterior', (await http('DELETE', `${base}/${ids[nombre]}?api-version=2016-11-01`)).status) // el PATCH no guarda la definición
    const r = await http('POST', `${base}?api-version=2016-11-01`, { properties: { displayName: nombre, definition: d, connectionReferences: refs, state: 'Stopped' } })
    console.log(nombre, r.status, r.status < 300 ? r.j.name : JSON.stringify(r.j).slice(0, 1500))
    if (r.status < 300) ids[nombre] = r.j.name
  }
}
if (activar) {
  for (const [nombre] of FLUJOS) {
    if (!ids[nombre]) { console.log(nombre, 'no existe'); continue }
    const avisos = await http('POST', `${base}/${ids[nombre]}/checkFlowErrors?api-version=2016-11-01`)
    if ((avisos.j.value ?? []).length) console.log(nombre, 'errores:', JSON.stringify(avisos.j.value).slice(0, 800))
    let r = await http('POST', `${base}/${ids[nombre]}/start?api-version=2016-11-01`)
    // Los flujos creados por API quedan como «unpublished solution flow»: se encienden activando su fila en Dataverse
    if (r.status === 409) {
      const dv = execSync(`az account get-access-token --subscription ${TENANT} --resource ${DATAVERSE} --query accessToken -o tsv`, { encoding: 'utf8' }).trim()
      const x = await fetch(`${DATAVERSE}/api/data/v9.2/workflows(${ids[nombre]})`, { method: 'PATCH', headers: { Authorization: `Bearer ${dv}`, 'Content-Type': 'application/json', 'If-Match': '*' }, body: JSON.stringify({ statecode: 1, statuscode: 2 }) })
      r = { status: x.status, j: x.ok ? {} : await x.text() }
    }
    console.log(nombre, 'encender', r.status, r.status < 300 ? 'ok' : JSON.stringify(r.j).slice(0, 800))
  }
}
