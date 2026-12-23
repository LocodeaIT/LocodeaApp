/**
 * Flujos de Power Automate de Marketing (sección Marketing de la Locodea App).
 *
 *  A · «Marketing · enviar correos»: cada 5 minutos, de lunes a viernes de 7:00 a 20:00 (las
 *      franjas de envío), coge el correo programado más antiguo cuya hora ya ha
 *      llegado y, si la campaña está en marcha, lo crea en Outlook como
 *      borrador (modo Borradores) o lo envía (modo Envío real). Uno por pasada.
 *      La pregunta (paso 0) sale sin permiso si hay propuesta (PDF guardado o enlace);
 *      la propuesta, con su PDF adjunto, y los seguimientos (1 a 3), solo con permiso y si el anterior
 *      salió hace los días que tocan. Frenos: si en 7 días hay 3 empresas en
 *      «No contactar» (rebotes o bajas) o en un día 3 errores, pausa la campaña
 *      y deja el motivo en su configuración.
 *  B · «Marketing · leer respuestas» (admin@, con cada correo que entra) y «… de info»
 *      (info@, repasa todo el buzón cada 3 minutos, también lo borrado): busca su conversación entre los correos de campaña.
 *      Si contestan a la pregunta con interés, apunta el permiso y programa la
 *      propuesta y sus seguimientos. Si dicen que no, «No interesa»; si piden la
 *      baja o rebota, «No contactar»; cualquier otra respuesta, «Respondió». En
 *      esos casos cancela lo pendiente. Las respuestas automáticas y los acuses de
 *      recibo no cuentan. Si contesta otra persona de la empresa, también vale.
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
const FASE = { propuesta: 412000732, permiso: 412000733, secuencia: 412000734, respondio: 412000735, reunion: 412000736, cliente: 412000737, noInteresa: 412000738, noContactar: 412000739 }
const CANAL_NOS_ESCRIBIO = 412000743
// mismas reglas que REGLAS_DEFECTO de la app (app/src/marketing/types.ts)
const FESTIVOS = ['2026-12-24', '2026-12-25', '2026-12-31', '2027-01-01', '2027-01-06', '2027-03-25', '2027-03-26', '2027-05-03', '2027-05-15', '2027-10-12', '2027-11-01', '2027-12-06', '2027-12-08', '2027-12-24', '2027-12-31']
const FIRMA = "concat('Jesús Alonso',decodeUriComponent('%0A'),'locodea. · consultora de Power Platform para pymes')"
const NL = "decodeUriComponent('%0A')"
const MESES = "createArray('enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre')"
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
const CONFIG = `json(coalesce(${campanaDe('loc_config')},'{}'))`
const LLEVA_PDF = { and: [{ equals: [`@${it('loc_paso')}`, 1] }, { or: [{ not: { equals: [`@coalesce(${empresaDe('loc_propuestapdf')},'')`, ''] } }, { contains: [`@toLower(coalesce(${it('loc_cuerpo')},''))`, 'adjunt'] }] }] }
// la app apunta cuándo se volvió a poner en marcha: los frenos solo cuentan lo de después
const REANUDADA = `coalesce(${CONFIG}?['reanudadaEl'],'2000-01-01T00:00:00Z')`

const enviar = definicion(
  { Cada_5_minutos: { type: 'Recurrence', recurrence: { frequency: 'Minute', interval: 5, timeZone: 'Romance Standard Time' } } },
  {
    // solo de lunes a viernes, de 7:00 a 20:00 en Madrid, sin festivos (las franjas de la app);
    // así lo que programa este flujo tras un «sí» también sale en horario de oficina
    En_horario: si(
      { and: [
        { greaterOrEquals: [`@dayOfWeek(${MADRID})`, 1] }, { lessOrEquals: [`@dayOfWeek(${MADRID})`, 5] },
        { not: { contains: [`@createArray(${FESTIVOS.map(f => `'${f}'`).join(',')})`, `@formatDateTime(${MADRID},'yyyy-MM-dd')`] } },
        { greaterOrEquals: [`@int(formatDateTime(${MADRID},'HHmm'))`, 700] }, { less: [`@int(formatDateTime(${MADRID},'HHmm'))`, 2000] },
      ] },
      cadena({
        Correos_debidos: listar('loc_campanacorreos', `loc_estadocorreo eq ${ESTADO.programado} and loc_programadopara le @{utcNow()}`, {
          $orderby: 'loc_programadopara asc', $top: 1,
          $expand: 'loc_Campana($select=loc_enmarcha,loc_modo,loc_remitente,loc_config),loc_CampanaEmpresa($select=loc_empresa,loc_fase,loc_correo,loc_propuestaurl,loc_propuestapdf)',
        }),
        Cada_correo: {
          type: 'Foreach', foreach: "@outputs('Correos_debidos')?['body/value']",
          actions: cadena({
              Empresa_abierta: si({ or: [
                  { and: [{ equals: [`@${it('loc_paso')}`, 0] }, { equals: [`@${empresaDe('loc_fase')}`, FASE.propuesta] }, { not: { equals: [`@trim(concat(coalesce(${empresaDe('loc_propuestaurl')},''),coalesce(${empresaDe('loc_propuestapdf')},'')))`, ''] } }] },
                  { and: [{ greaterOrEquals: [`@${it('loc_paso')}`, 1] }, { or: [{ equals: [`@${empresaDe('loc_fase')}`, FASE.permiso] }, { equals: [`@${empresaDe('loc_fase')}`, FASE.secuencia] }] }] },
                ] },
                  {
                    Campana_en_marcha: si({ equals: [`@${campanaDe('loc_enmarcha')}`, true] },
                      cadena({
                        // frenos: desde que se puso en marcha por última vez, 3 rebotes o bajas en 7 días, o 3 errores en un día
                        Bajas_y_rebotes: listar('loc_campanaempresas', `_loc_campana_value eq @{${it('_loc_campana_value')}} and loc_fase eq ${FASE.noContactar} and loc_fecharespuesta ge @{addDays(utcNow(),-7)} and loc_fecharespuesta ge @{${REANUDADA}}`, { $select: 'loc_campanaempresaid', $top: 3 }),
                        Errores_del_dia: listar('loc_campanacorreos', `_loc_campana_value eq @{${it('_loc_campana_value')}} and loc_estadocorreo eq ${ESTADO.error} and modifiedon ge @{addDays(utcNow(),-1)} and modifiedon ge @{${REANUDADA}}`, { $select: 'loc_campanacorreoid', $top: 3 }),
                        Frenar: si({ or: [{ greaterOrEquals: ["@length(outputs('Bajas_y_rebotes')?['body/value'])", 3] }, { greaterOrEquals: ["@length(outputs('Errores_del_dia')?['body/value'])", 3] }] },
                          cadena({
                            Pausar_campana: actualizar('loc_campanas', `@${it('_loc_campana_value')}`, {
                              loc_enmarcha: false,
                              loc_config: `@{string(setProperty(${CONFIG}, 'pausa', concat('el ', formatDateTime(${MADRID},'dd/MM/yyyy HH:mm'), if(greaterOrEquals(length(outputs('Bajas_y_rebotes')?['body/value']),3), ', 3 rebotes o bajas en una semana', ', 3 errores de envío en un día'))))}`,
                            }),
                            Devolver_a_la_cola: actualizar('loc_campanacorreos', `@${it('loc_campanacorreoid')}`, volverAEsperar),
                          }),
                          cadena({
                        Anterior_salio: listar('loc_campanacorreos',
                          `_loc_campanaempresa_value eq @{${it('_loc_campanaempresa_value')}} and loc_paso eq @{sub(${it('loc_paso')},1)} and (loc_estadocorreo eq ${ESTADO.enviado} or loc_estadocorreo eq ${ESTADO.borrador}) and loc_enviadoel le @{addDays(utcNow(),mul(-1,coalesce(${it('loc_diastras')},0)))}`,
                          { $select: 'loc_campanacorreoid', $top: 1 }),
                        Puede_salir: si({ or: [{ lessOrEquals: [`@${it('loc_paso')}`, 1] }, { greater: [`@length(outputs('Anterior_salio')?['body/value'])`, 0] }] },
                          cadena({
                            // la propuesta (paso 1) lleva el PDF guardado en la empresa. Si el texto habla de un adjunto y no hay PDF,
                            // la descarga falla y el correo queda en error: nunca sale sin él
                            Con_pdf: si(LLEVA_PDF, { Descargar_pdf: dv('GetEntityFileImageFieldContent', { entityName: 'loc_campanaempresas', recordId: `@${it('_loc_campanaempresa_value')}`, fileImageFieldName: 'loc_propuestapdf' }) }),
                            Mensaje: compose({
                              // sale como el remitente de la campaña (info@): admin@ tiene «Enviar como» en ese buzón
                              from: { emailAddress: { address: `@coalesce(${campanaDe('loc_remitente')},'${REMITENTE}')` } },
                              subject: `@${it('loc_asunto')}`,
                              body: { contentType: 'Text', content: `@${it('loc_cuerpo')}` },
                              toRecipients: [{ emailAddress: { address: `@${it('loc_para')}`, name: `@coalesce(${it('loc_nombrepara')},'')` } }],
                            }),
                            Crear_en_Outlook: graph('POST', 'https://graph.microsoft.com/v1.0/me/messages', "@{string(outputs('Mensaje'))}"),
                            Con_adjunto: si(LLEVA_PDF, {
                              Adjunto: compose({
                                '@@odata.type': '#microsoft.graph.fileAttachment', contentType: 'application/pdf',
                                name: `@{concat('Propuesta de locodea. para ', replace(replace(coalesce(${empresaDe('loc_empresa')},'vuestra empresa'),'/','-'),':',' '), '.pdf')}`,
                                contentBytes: "@if(contains(string(body('Descargar_pdf')),'$content'), body('Descargar_pdf')?['$content'], base64(body('Descargar_pdf')))",
                              }),
                              Adjuntar: graph('POST', "https://graph.microsoft.com/v1.0/me/messages/@{body('Crear_en_Outlook')?['id']}/attachments", "@{string(outputs('Adjunto'))}", ok('Adjunto')),
                            }),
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
                                loc_error: "@{if(equals(actions('Con_pdf')?['status'],'Failed'),'No se pudo preparar el PDF de la propuesta: no hay ninguno guardado en la empresa o no se pudo descargar.',if(equals(actions('Con_adjunto')?['status'],'Failed'),take(concat('No se pudo adjuntar el PDF: ', string(body('Adjuntar'))),3900),take(concat('Outlook no lo aceptó: ', string(coalesce(body('Enviar'), body('Crear_en_Outlook'), ''))), 3900)))}",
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
                          })),
                      }),
                      { Campana_parada: actualizar('loc_campanacorreos', `@${it('loc_campanacorreoid')}`, volverAEsperar) }),
                  },
                  {
                    // pregunta de una empresa cuya propuesta aún no está publicada: espera; lo demás (respondió, no interesa, baja,
                    // o una pregunta a quien ya dio permiso) ya no sale
                    Aun_sin_propuesta: si({ and: [{ equals: [`@${it('loc_paso')}`, 0] }, { equals: [`@${empresaDe('loc_fase')}`, FASE.propuesta] }] },
                      { Esperar_la_propuesta: actualizar('loc_campanacorreos', `@${it('loc_campanacorreoid')}`, volverAEsperar) },
                      { Cancelar: actualizar('loc_campanacorreos', `@${it('loc_campanacorreoid')}`, { loc_estadocorreo: ESTADO.cancelado }) }),
                  }),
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

const quote = s => `replace(${s},'''','''''')`
// a veces preguntamos en info@empresa y contesta otra persona: vale si es del mismo dominio y sobre el mismo asunto
const DOMINIOS_COMUNES = ['gmail.com', 'hotmail.com', 'hotmail.es', 'outlook.com', 'outlook.es', 'yahoo.es', 'yahoo.com', 'telefonica.net', 'movistar.es', 'icloud.com', 'live.com', 'locodea.com']
const dominio = `last(split(${remite},'@'))`
const asuntoLimpio = `trim(${["'re:'", "'rv:'", "'fw:'", "'fwd:'", "'res:'"].reduce((s, p) => `replace(${s},${p},'')`, asunto)})`
const DEL_MISMO_DOMINIO = `if(or(contains(createArray(${DOMINIOS_COMUNES.map(d => `'${d}'`).join(',')}),${dominio}),less(length(${asuntoLimpio}),6)),'',concat(' or (endswith(loc_para,''@',${quote(dominio)},''') and endswith(loc_asunto,''',${quote(asuntoLimpio)},''') and loc_estadocorreo eq ${ESTADO.enviado})'))`
// El id de conversación empieza por el buzón, así que el mismo hilo es distinto en admin@ (que envía) y en info@ (que recibe): se compara el final
const HILO = `if(greater(length(coalesce(${t('conversationId')},'')),60),substring(${t('conversationId')},sub(length(${t('conversationId')}),24)),'sin-conversacion')`
// acuses de recibo y ausencias: no son un sí
const AUTOMATICAS = ['respuesta automática', 'mensaje automático', 'correo automático', 'automatic reply', 'automatically generated', 'generado automáticamente', 'no responda a este', 'no respondas a este', 'no conteste a este', 'do not reply', 'hemos recibido su', 'hemos recibido tu', 'hemos recibido correctamente', 'acuse de recibo', 'su mensaje ha sido recibido', 'gracias por contactar', 'gracias por ponerse en contacto', 'gracias por ponerte en contacto', 'nos pondremos en contacto', 'fuera de la oficina', 'out of office', 'estaré ausente', 'estoy de vacaciones', 'cerrado por vacaciones', 'cerrados por vacaciones', 'permaneceremos cerrad', 'permanecerá cerrad', 'ya no trabaja en', 'esta dirección de correo ya no', 'este correo ya no está']

// lo que escribió, sin el correo citado debajo
const respuesta = `first(split(first(split(first(split(first(split(first(split(first(split(${texto},'de:')),'from:')),'escribió:')),'wrote:')),'-----')),'_____'))`
const NEGATIVAS = ['no nos interesa', 'no me interesa', 'no estamos interesad', 'no estoy interesad', 'no gracias', 'no, gracias', 'ahora no', 'no es el momento', 'no necesitamos', 'no queremos', 'no hace falta', 'no estamos buscando', 'ya tenemos proveedor', 'ya trabajamos con', 'no procede', 'no es de nuestro interés', 'no es necesario']
const faseEmpresa = `${primero('loc_CampanaEmpresa')}?['loc_fase']`
const configCampana = `json(coalesce(${primero('loc_Campana')}?['loc_config'],'{}'))`
const hoyMadrid = "convertFromUtc(utcNow(),'Romance Standard Time')"
const PIE_SI = `concat('Comunicación comercial de locodea. Te escribo porque nos contestaste el ', formatDateTime(${hoyMadrid},'%d'), ' de ', ${MESES}[sub(int(formatDateTime(${hoyMadrid},'MM')),1)], ' que querías verla. Usamos tu correo solo para esta conversación. Si prefieres que no te vuelva a escribir, contesta «baja» y no recibirás más correos. Privacidad: https://locodea.com/privacidad.html')`
const conPieSi = cuerpo => `@{if(contains(coalesce(${cuerpo},''),'Comunicación comercial de locodea.'), ${cuerpo}, concat(trim(coalesce(${cuerpo},'')), ${NL}, ${NL}, coalesce(${configCampana}?['firma'], ${FIRMA}), ${NL}, ${NL}, '--', ${NL}, ${PIE_SI}))}`

const respuestasDe = disparador => definicion(
  { Al_llegar_un_correo: { type: 'OpenApiConnectionNotification', splitOn: "@triggerOutputs()?['body/value']", inputs: { ...disparador, authentication: auth } } },
  {
    // primero, por la conversación (conteste quien conteste); si no, por quien escribe: alguien a quien ya le salió un correo de campaña
    Por_hilo: listar('loc_campanacorreos', `endswith(loc_conversacionid,'@{${HILO}}')`, { $select: 'loc_campanacorreoid', $top: 1, $orderby: 'loc_enviadoel desc' }),
    Correo_de_campana: listar('loc_campanacorreos', `@{if(greater(length(outputs('Por_hilo')?['body/value']),0),concat('loc_campanacorreoid eq ',first(outputs('Por_hilo')?['body/value'])?['loc_campanacorreoid']),concat('(loc_para eq ''',${quote(`coalesce(${t('from')},'-')`)},''' and loc_estadocorreo eq ${ESTADO.enviado})',${DEL_MISMO_DOMINIO}))}`, {
      $select: 'loc_campanacorreoid,loc_paso,_loc_campanaempresa_value', $top: 1, $orderby: 'loc_enviadoel desc',
      $expand: 'loc_CampanaEmpresa($select=loc_fase),loc_Campana($select=loc_config,loc_remitente)',
    }),
    Es_de_campana: si({ greater: ["@length(outputs('Correo_de_campana')?['body/value'])", 0] },
      cadena({
        Escrito: compose(`@${respuesta}`),
        Tipo: compose({
          automatica: `@or(contains(${asunto},'respuesta automática'),contains(${asunto},'automatic reply'),contains(${asunto},'fuera de la oficina'),contains(${asunto},'out of office'),startsWith(${asunto},'autoreply'),contains(${remite},'noreply'),contains(${remite},'no-reply'),equals(${remite},toLower(coalesce(${primero('loc_Campana')}?['loc_remitente'],'-'))),${AUTOMATICAS.map(a => `contains(outputs('Escrito'),'${a}')`).join(',')})`,
          rebote: `@or(contains(${remite},'mailer-daemon'),contains(${remite},'postmaster'),startsWith(${asunto},'undeliverable'),startsWith(${asunto},'no se puede entregar'),startsWith(${asunto},'no entregado'))`,
          baja: `@or(startsWith(trim(outputs('Escrito')),'baja'),contains(outputs('Escrito'),' baja'),contains(outputs('Escrito'),'darme de baja'),contains(outputs('Escrito'),'no me escrib'),contains(outputs('Escrito'),'no nos escrib'))`,
          negativa: `@or(${NEGATIVAS.map(n => `contains(outputs('Escrito'),'${n}')`).join(',')})`,
        }),
        No_es_automatica: si({ equals: ["@outputs('Tipo')?['automatica']", false] },
          cadena({
            // contestan a la pregunta y no es un no, una baja ni un rebote: eso es el permiso
            Si_a_la_pregunta: si({ and: [
                { equals: [`@${primero('loc_paso')}`, 0] }, { equals: [`@${faseEmpresa}`, FASE.propuesta] },
                { equals: ["@outputs('Tipo')?['rebote']", false] }, { equals: ["@outputs('Tipo')?['baja']", false] }, { equals: ["@outputs('Tipo')?['negativa']", false] },
              ] },
              cadena({
                Apuntar_permiso: actualizar('loc_campanaempresas', `@${primero('_loc_campanaempresa_value')}`, {
                  loc_fase: FASE.permiso,
                  loc_permisocanal: CANAL_NOS_ESCRIBIO,
                  loc_permisofecha: `@{formatDateTime(${hoyMadrid},'yyyy-MM-dd')}`,
                  loc_permisonota: `@{take(concat('Contestó a la pregunta: «', trim(coalesce(${t('bodyPreview')},'')), '»'),3900)}`,
                  loc_fecharespuesta: '@utcNow()',
                  loc_respuesta: `@{take(coalesce(${t('bodyPreview')},''),3900)}`,
                }),
                Secuencia: listar('loc_campanacorreos', `_loc_campanaempresa_value eq @{${primero('_loc_campanaempresa_value')}} and loc_paso ge 1 and loc_estadocorreo eq ${ESTADO.esperando}`, { $select: 'loc_campanacorreoid,loc_cuerpo,loc_paso' }),
                // todos «ya»: el de envío respeta las franjas, uno cada 5 minutos y los días entre uno y otro
                Programar_secuencia: {
                  type: 'Foreach', foreach: "@outputs('Secuencia')?['body/value']",
                  actions: { Programar: actualizar('loc_campanacorreos', "@items('Programar_secuencia')?['loc_campanacorreoid']", {
                    loc_estadocorreo: ESTADO.programado,
                    loc_programadopara: '@utcNow()',
                    loc_cuerpo: conPieSi("items('Programar_secuencia')?['loc_cuerpo']"),
                  }) },
                },
              }),
              cadena({
                Apuntar_respuesta: actualizar('loc_campanaempresas', `@${primero('_loc_campanaempresa_value')}`, {
                  // en reunión o ya cliente no se le baja de fase; si pide la baja o rebota, sí
                  loc_fase: `@if(or(outputs('Tipo')?['rebote'],outputs('Tipo')?['baja']),${FASE.noContactar},if(or(equals(${faseEmpresa},${FASE.reunion}),equals(${faseEmpresa},${FASE.cliente})),${faseEmpresa},if(outputs('Tipo')?['negativa'],${FASE.noInteresa},${FASE.respondio})))`,
                  loc_fecharespuesta: '@utcNow()',
                  loc_respuesta: `@{take(concat(if(outputs('Tipo')?['rebote'],'[Rebote] ',if(outputs('Tipo')?['baja'],'[Baja] ',if(outputs('Tipo')?['negativa'],'[No] ',''))),coalesce(${t('bodyPreview')},'')),3900)}`,
                }),
                Pendientes: listar('loc_campanacorreos', `_loc_campanaempresa_value eq @{${primero('_loc_campanaempresa_value')}} and (loc_estadocorreo eq ${ESTADO.esperando} or loc_estadocorreo eq ${ESTADO.programado})`, { $select: 'loc_campanacorreoid' }),
                Cancelar_pendientes: {
                  type: 'Foreach', foreach: "@outputs('Pendientes')?['body/value']",
                  actions: { Cancelar: actualizar('loc_campanacorreos', "@items('Cancelar_pendientes')?['loc_campanacorreoid']", { loc_estadocorreo: ESTADO.cancelado }) },
                },
              })),
          })),
      })),
  },
)

const respuestasAdmin = respuestasDe({
  host: { apiId: '/providers/Microsoft.PowerApps/apis/shared_office365', connectionName: 'shared_office365', operationId: 'OnNewEmailV3' },
  parameters: { folderPath: 'Inbox', importance: 'Any', fetchOnlyWithAttachment: false, includeAttachments: false },
})

/**
 * info@ es un buzón compartido que también mira una persona: no admite avisos (la suscripción falla) y, si alguien mueve
 * o borra la respuesta enseguida, mirando solo la bandeja se perdería. Por eso cada 3 minutos se repasan los correos de las
 * dos últimas horas de TODO el buzón y se marca con una categoría cada respuesta de campaña antes de tratarla.
 */
const MARCA = 'Marketing · leído'
const BUZON = `https://graph.microsoft.com/v1.0/users/${BUZON_RESPUESTAS}/messages`
const respuestasInfo = (() => {
  const deAdmin = JSON.parse(JSON.stringify(respuestasAdmin.actions).replaceAll("triggerOutputs()?['body/", "items('Cada_respuesta')?['"))
  const { Por_hilo, Correo_de_campana, Es_de_campana } = deAdmin
  return definicion(
    { Cada_3_minutos: { type: 'Recurrence', recurrence: { frequency: 'Minute', interval: 3 } } },
    {
      Correos_recientes: graph('GET', `${BUZON}?$filter=receivedDateTime ge @{formatDateTime(addHours(utcNow(),-2),'yyyy-MM-ddTHH:mm:ssZ')} and isDraft eq false&$select=id,subject,from,bodyPreview,conversationId,categories&$orderby=receivedDateTime asc&$top=100`, null),
      Sin_tratar: { type: 'Query', runAfter: {}, inputs: { from: "@coalesce(body('Correos_recientes')?['value'],createArray())",
        where: `@and(not(equals(toLower(coalesce(item()?['from']?['emailAddress']?['address'],'${BUZON_RESPUESTAS}')),'${BUZON_RESPUESTAS}')),not(contains(string(coalesce(item()?['categories'],'')),'${MARCA}')))` } },
      Respuestas: { type: 'Select', runAfter: {}, inputs: { from: "@body('Sin_tratar')", select: {
        id: "@item()?['id']", subject: "@item()?['subject']", from: "@item()?['from']?['emailAddress']?['address']", bodyPreview: "@item()?['bodyPreview']", conversationId: "@item()?['conversationId']", categories: "@item()?['categories']" } } },
      Cada_respuesta: {
        type: 'Foreach', foreach: "@body('Respuestas')", runtimeConfiguration: { concurrency: { repetitions: 1 } },
        actions: cadena({
          Por_hilo: { ...Por_hilo, runAfter: {} },
          Correo_de_campana: { ...Correo_de_campana, runAfter: {} },
          // si no se puede marcar, no se trata: tratarla dos veces cancelaría la propuesta recién programada
          Es_de_campana: { ...Es_de_campana, runAfter: {}, actions: cadena({
            Marcar: graph('PATCH', `${BUZON}/@{items('Cada_respuesta')?['id']}`, `@{string(json(concat('{"categories":',string(union(coalesce(items('Cada_respuesta')?['categories'],createArray()),createArray('${MARCA}'))),'}')))}`),
            ...Object.fromEntries(Object.entries(Es_de_campana.actions).map(([k, v], n) => [k, n ? v : { ...v, runAfter: {} }])),
          }) },
        }),
      },
    },
  )
})()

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
