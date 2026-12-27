#!/usr/bin/env node
/**
 * Atiende el botón «Actualizar» del Radar de contenido. Corre en el ordenador
 * de Jesús: cada minuto mira la fila «estado» de loc_radar y, si alguien ha
 * pulsado el botón, lanza radar-cargar.mjs --leer y apunta el progreso.
 *
 *   node scripts/radar-vigilante.mjs               # se queda vigilando
 *   node scripts/radar-vigilante.mjs --una-vez     # mira una vez, atiende si toca y sale
 *   node scripts/radar-vigilante.mjs --sin-leer    # prueba: sube lo ya leído, sin ir a LinkedIn
 *
 * No recibe nada de fuera salvo «hay una petición»: el contenido de la fila no
 * se ejecuta ni se usa como parámetro. Registro: radar-contenido/data/vigilante.log
 */
import { execFile, spawn } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const args = process.argv.slice(2)
const opcion = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined }
const UNA_VEZ = args.includes('--una-vez')
const SIN_LEER = args.includes('--sin-leer')
const RADAR = opcion('--radar') ?? 'C:/Locodea/radar-contenido'
const ENTORNO = (opcion('--entorno') ?? 'https://locodea.crm4.dynamics.com').replace(/\/$/, '')
const INQUILINO = opcion('--inquilino') ?? '406c94c5-51ea-41d0-85db-630c9083922e'
const API = `${ENTORNO}/api/data/v9.2/`
const CADA = 60_000
const PROGRESO_CADA = 10_000
/** Mismo valor que en app/src/radar/actualizacion.ts. */
const HORAS_ENTRE_LECTURAS = 12
const TOPE_LECTURA = 60 * 60_000
const AQUI = dirname(fileURLToPath(import.meta.url))
const REGISTRO = join(RADAR, 'data', 'vigilante.log')

const esperar = ms => new Promise(r => setTimeout(r, ms))
function log(m) {
  const linea = `${new Date().toLocaleString('es-ES')}  ${m}`
  console.log(linea)
  try {
    if (existsSync(REGISTRO) && statSync(REGISTRO).size > 500_000) writeFileSync(REGISTRO, '')
    appendFileSync(REGISTRO, linea + '\n')
  } catch { /* sin registro se sigue igual */ }
}

// ─────────────────────────────────────────────── Dataverse

let ficha = { token: '', caduca: 0 }
async function token() {
  if (ficha.caduca - Date.now() > 5 * 60_000) return ficha.token
  const win = process.platform === 'win32'
  const { stdout } = await promisify(execFile)(win ? 'az.cmd' : 'az', ['account', 'get-access-token', '--subscription', INQUILINO, '--resource', ENTORNO, '-o', 'json'], { shell: win, windowsHide: true })
  const t = JSON.parse(stdout)
  ficha = { token: t.accessToken, caduca: Number(t.expires_on) * 1000 }
  return ficha.token
}
async function peticion(ruta, { metodo = 'GET', cuerpo, etag } = {}) {
  const r = await fetch(API + ruta, {
    method: metodo, signal: AbortSignal.timeout(30_000),
    headers: { Authorization: `Bearer ${await token()}`, Accept: 'application/json', 'Content-Type': 'application/json; charset=utf-8', 'OData-MaxVersion': '4.0', 'OData-Version': '4.0', ...(etag ? { 'If-Match': etag } : {}) },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  })
  const texto = await r.text()
  if (r.status === 401) ficha = { token: '', caduca: 0 }
  if (!r.ok) throw new Error(`${metodo} ${ruta.split('?')[0]} → ${r.status} ${texto.slice(0, 200)}`)
  return texto ? JSON.parse(texto) : null
}
async function leerEstado() {
  const f = (await peticion("loc_radars?$select=loc_radarid,loc_datos&$filter=loc_tipo eq 'estado'&$orderby=modifiedon desc&$top=1")).value[0]
  if (!f) return null
  try { return { id: f.loc_radarid, etag: f['@odata.etag'], datos: JSON.parse(f.loc_datos) } } catch { return null }
}
const escribir = (e, cambios, etag) => {
  e.datos = { ...e.datos, ...cambios, cambiadoEl: new Date().toISOString() }
  return peticion(`loc_radars(${e.id})`, { metodo: 'PATCH', cuerpo: { loc_datos: JSON.stringify(e.datos) }, etag })
}

// ─────────────────────────────────────────────── lectura

const leerJson = f => { try { return JSON.parse(readFileSync(join(RADAR, 'data', f), 'utf8')) } catch { return null } }

/** Lanza la lectura y la subida; devuelve el texto del error, o '' si ha ido bien. */
async function actualizar(e) {
  const anterior = leerJson('estado.json')
  const viva = existsSync(join(RADAR, 'data', 'estado.json')) && Date.now() - statSync(join(RADAR, 'data', 'estado.json')).mtimeMs < 120_000
  if (anterior?.enCurso && viva) return 'ya había otra lectura en marcha en el ordenador'
  const ultima = leerJson('posts.json')?.ejecucion
  if (!SIN_LEER && ultima && !ultima.rapido && Date.now() - new Date(ultima.fecha).getTime() < HORAS_ENTRE_LECTURAS * 3600_000) {
    log('Hay una lectura reciente en el ordenador: se sube esa sin volver a LinkedIn.')
    return lanzar(e, [])
  }
  return lanzar(e, SIN_LEER ? [] : ['--leer'])
}

async function lanzar(e, parametros) {
  const inicio = Date.now()
  let salida = ''
  const hijo = spawn(process.execPath, [join(AQUI, 'radar-cargar.mjs'), '--radar', RADAR, '--entorno', ENTORNO, '--inquilino', INQUILINO, ...parametros], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
  for (const s of [hijo.stdout, hijo.stderr]) s.on('data', d => { salida = (salida + d).slice(-4000) })
  let codigo = null
  const fin = new Promise(r => { hijo.on('exit', c => { codigo = c ?? 1; r() }); hijo.on('error', x => { salida += x.message; codigo = 1; r() }) })
  while (codigo === null) {
    await Promise.race([fin, esperar(PROGRESO_CADA)])
    if (codigo !== null) break
    if (Date.now() - inicio > TOPE_LECTURA) { hijo.kill(); await fin; return 'la lectura llevaba más de una hora y se ha parado' }
    const p = leerJson('estado.json')
    // el progreso es informativo: si una escritura falla, la lectura sigue
    if (p && new Date(p.inicio).getTime() >= inicio - 5000) await escribir(e, p.enCurso ? { fase: p.fase, hecho: p.hecho, total: p.total } : { fase: 'Subiendo los datos', hecho: 0, total: 0 }).catch(x => log(`(progreso sin apuntar: ${x.message})`))
  }
  log(salida.trim().split('\n').slice(-3).join(' / '))
  if (codigo === 0) return ''
  return /✖ (.+?)(?:: no se sube nada)?\.?$/m.exec(salida)?.[1] ?? 'la lectura o la subida no ha terminado bien (detalle en data/vigilante.log)'
}

async function mirar() {
  const e = await leerEstado()
  if (!e) return
  if (e.datos.estado === 'leyendo') {
    // este proceso no está leyendo nada: es de una vez anterior que se cortó
    if (Date.now() - new Date(e.datos.cambiadoEl ?? 0).getTime() > 5 * 60_000) await escribir(e, { estado: 'error', error: 'se cortó a medias' }, e.etag)
    return
  }
  if (e.datos.estado !== 'pedida') return
  log(`Petición de ${e.datos.pedidaPor || 'alguien'}: empieza la actualización.`)
  // con el etag, si otro la coge antes esta escritura falla y no se lee dos veces
  await escribir(e, { estado: 'leyendo', fase: 'Preparando', hecho: 0, total: 0, error: '' }, e.etag)
  const error = await actualizar(e).catch(x => x.message)
  for (let i = 1; ; i++) {
    try { await escribir(e, error ? { estado: 'error', error } : { estado: 'hecha', error: '', terminadaEl: new Date().toISOString() }); break }
    catch (x) { if (i === 5) throw x; await esperar(i * 5000) }
  }
  log(error ? `✖ ${error}` : '✔ Actualización terminada.')
}

// Una sola copia a la vez: la segunda no puede abrir el puerto y sale.
const cerrojo = createServer()
cerrojo.on('error', () => { console.log('Ya hay un vigilante en marcha.'); process.exit(0) })
cerrojo.listen(5411, '127.0.0.1', async () => {
  if (UNA_VEZ) {
    try { await mirar() } catch (x) { log(`✖ ${x.message}`); process.exitCode = 1 }
    cerrojo.close(); return
  }
  log('Vigilante en marcha.')
  let ultimoError = ''
  for (;;) {
    try { await mirar(); if (ultimoError) log('Vuelve a haber conexión.'); ultimoError = '' }
    catch (x) { const m = String(x.message).split('\n')[0]; if (m !== ultimoError) log(`✖ ${m}`); ultimoError = m }
    await esperar(CADA)
  }
})
