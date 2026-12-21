#!/usr/bin/env node
/**
 * Carga una lista de Marketing › LinkedIn en Dataverse desde un JSON (los
 * mensajes que Jesús manda a mano desde LinkedIn).
 *
 *   node scripts/linkedin-cargar.mjs <fichero.json> [--simular]
 *
 * El JSON: { lista, descripcion, personas: [{ contacto, cargo, empresa, municipio, linkedin,
 *   tipo (li-cliente|li-canal|li-tecnico), puntuacion, cuando, ofrecer, porque, mensaje, seguimiento }] }
 *
 * Crea (o reutiliza por nombre) una campaña con loc_config {"canal":"linkedin"}, que
 * la app enseña solo en Marketing › LinkedIn, y una fila de loc_campanaempresa por
 * persona en fase «propuesta» (por mandar). No crea correos (loc_campanacorreo):
 * el envío automático y los flujos de Power Automate no la tocan nunca.
 * Se puede repetir: no duplica a quien ya está (mismo perfil de LinkedIn) ni pisa
 * lo que ya se haya mandado.
 */
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'

const args = process.argv.slice(2)
const opcion = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined }
const SIMULAR = args.includes('--simular')
const FICHERO = args.find(a => !a.startsWith('--') && a !== opcion('--entorno'))
const ENTORNO = (opcion('--entorno') ?? 'https://locodea.crm4.dynamics.com').replace(/\/$/, '')
const INQUILINO = opcion('--inquilino') ?? '406c94c5-51ea-41d0-85db-630c9083922e'
const API = `${ENTORNO}/api/data/v9.2/`
if (!FICHERO) { console.error('Uso: node scripts/linkedin-cargar.mjs <fichero.json> [--simular]'); process.exit(1) }

// mismos valores que app/src/marketing/dataverse.ts
const FASE_PROPUESTA = 412000732
const CAMPANA_ACTIVA = 412000700
const MODO_BORRADORES = 412000720
const TIPOS = ['li-cliente', 'li-canal', 'li-tecnico']

const datos = JSON.parse(readFileSync(FICHERO, 'utf8'))
for (const p of datos.personas) {
  if (!p.contacto || !p.mensaje || !p.linkedin) throw new Error(`Falta contacto, mensaje o perfil en ${JSON.stringify(p).slice(0, 80)}`)
  if (!TIPOS.includes(p.tipo)) throw new Error(`Tipo desconocido «${p.tipo}» en ${p.contacto}`)
}

const token = execFileSync(process.platform === 'win32' ? 'az.cmd' : 'az',
  ['account', 'get-access-token', '--subscription', INQUILINO, '--resource', ENTORNO, '--query', 'accessToken', '-o', 'tsv'],
  { encoding: 'utf8', shell: process.platform === 'win32' }).trim()

async function peticion(ruta, { metodo = 'GET', cuerpo } = {}) {
  const r = await fetch(API + ruta, {
    method: metodo,
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', 'Content-Type': 'application/json; charset=utf-8', 'OData-MaxVersion': '4.0', 'OData-Version': '4.0' },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  })
  const texto = await r.text()
  if (!r.ok) throw new Error(`${metodo} ${ruta} → ${r.status} ${texto}`)
  return texto ? JSON.parse(texto) : null
}
const comillas = t => t.replace(/'/g, "''")

const yaCampana = (await peticion(`loc_campanas?$select=loc_campanaid,loc_nombre,loc_config&$filter=loc_nombre eq '${comillas(datos.lista)}'`)).value[0]
let campanaId = yaCampana?.loc_campanaid
if (yaCampana && !String(yaCampana.loc_config ?? '').includes('"canal":"linkedin"')) throw new Error(`Ya hay una campaña «${datos.lista}» que no es de LinkedIn: usa otro nombre.`)
if (!campanaId) {
  campanaId = randomUUID()
  console.log(`${SIMULAR ? '[simular] ' : ''}Crear la lista «${datos.lista}»`)
  if (!SIMULAR) await peticion('loc_campanas', { metodo: 'POST', cuerpo: {
    loc_campanaid: campanaId, loc_nombre: datos.lista.slice(0, 200), loc_descripcion: datos.descripcion ?? '', loc_enmarcha: false,
    loc_modo: MODO_BORRADORES, loc_remitente: 'info@locodea.com', loc_config: JSON.stringify({ canal: 'linkedin' }), loc_estado: CAMPANA_ACTIVA, statecode: 0,
  } })
} else console.log(`La lista «${datos.lista}» ya existe (${campanaId}).`)

const ya = yaCampana
  ? (await peticion(`loc_campanaempresas?$select=loc_linkedin,loc_contacto&$filter=_loc_campana_value eq ${campanaId}`)).value
  : []
const perfiles = new Set(ya.map(f => String(f.loc_linkedin ?? '').toLowerCase()))

let creadas = 0
for (const p of datos.personas) {
  if (perfiles.has(p.linkedin.toLowerCase())) { console.log(`  = ${p.contacto} (ya estaba)`); continue }
  console.log(`  ${SIMULAR ? '[simular] ' : ''}+ ${p.contacto} · ${p.empresa} · ${p.tipo} · ${[...p.mensaje].length} caracteres`)
  if (!SIMULAR) await peticion('loc_campanaempresas', { metodo: 'POST', cuerpo: {
    loc_campanaempresaid: randomUUID(), 'loc_Campana@odata.bind': `/loc_campanas(${campanaId})`, statecode: 0,
    loc_empresa: (p.empresa ?? '').slice(0, 200), loc_contacto: p.contacto.slice(0, 200), loc_cargo: (p.cargo ?? '').slice(0, 200),
    loc_municipio: (p.municipio ?? '').slice(0, 100), loc_linkedin: p.linkedin.slice(0, 300), loc_fase: FASE_PROPUESTA,
    loc_puntuacion: p.puntuacion ?? null, loc_tipopropuesta: p.tipo, loc_titulopropuesta: (p.ofrecer ?? '').slice(0, 300),
    loc_investigacion: p.porque ?? '', loc_senales: p.cuando ?? '', loc_mensajepermiso: p.mensaje, loc_guion: p.seguimiento ?? '',
  } })
  creadas++
}
console.log(`\n${SIMULAR ? 'Simulación: se crearían' : 'Hecho:'} ${creadas} persona(s) en «${datos.lista}».`)
