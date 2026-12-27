#!/usr/bin/env node
/**
 * Sube la última lectura del Radar de contenido (C:\Locodea\radar-contenido) a
 * la app: la fila «lectura» de loc_radar. Lo que el equipo ha marcado va en
 * otras filas y no se toca.
 *
 *   node scripts/radar-cargar.mjs                    # sube lo ya leído
 *   node scripts/radar-cargar.mjs --leer             # lee LinkedIn antes (unos 15 minutos) y sube
 *   node scripts/radar-cargar.mjs --simular          # enseña qué subiría
 *   node scripts/radar-cargar.mjs --salida f.json    # lo escribe en un fichero, sin tocar Dataverse
 *   --radar <carpeta>                                # si el programa está en otro sitio
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const args = process.argv.slice(2)
const opcion = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined }
const SIMULAR = args.includes('--simular')
const SALIDA = opcion('--salida')
const RADAR = opcion('--radar') ?? 'C:/Locodea/radar-contenido'
const ENTORNO = (opcion('--entorno') ?? 'https://locodea.crm4.dynamics.com').replace(/\/$/, '')
const INQUILINO = opcion('--inquilino') ?? '406c94c5-51ea-41d0-85db-630c9083922e'
const API = `${ENTORNO}/api/data/v9.2/`
/** La columna admite 1.048.576 caracteres; si no cabe, se quitan las de menos puntos. */
const TOPE = 1_000_000

if (args.includes('--leer')) {
  const r = spawnSync(process.execPath, [join(RADAR, 'scraper', 'run.mjs')], { cwd: RADAR, stdio: 'inherit' })
  if (r.status !== 0) { console.error('✖ La lectura ha fallado: no se sube nada.'); process.exit(1) }
}

// ─────────────────────────────────────────────── lo leído, con la forma que espera la app (src/radar/types.ts)

const leer = (ruta, defecto) => {
  const f = join(RADAR, ruta)
  if (!existsSync(f)) { if (defecto !== undefined) return defecto; throw new Error(`No existe ${f}`) }
  return JSON.parse(readFileSync(f, 'utf8'))
}
const { calcoDe, motivosDe } = await import(pathToFileURL(join(RADAR, 'scraper', 'ideas.mjs')).href)
const { ETIQUETAS_FORMATO, ETIQUETAS_PATRON } = await import(pathToFileURL(join(RADAR, 'scraper', 'analizar.mjs')).href)

const cfg = leer('config/fuentes.json')
const { ejecucion, posts } = leer('data/posts.json')
const seleccion = leer('data/ideas.json', { ideas: [] })
const auto = leer('data/ideas-auto.json', { ideas: [] })
if (args.includes('--leer') && !ejecucion?.perfilesLeidos) { console.error('✖ LinkedIn no ha respondido: no se sube nada.'); process.exit(1) }
if (!ejecucion || !posts?.length) throw new Error('El radar no tiene ninguna lectura con publicaciones.')

// LinkedIn tapa con asteriscos el titular de algunos perfiles
const titular = t => (/\*{3,}/.test(t ?? '') ? '' : (t ?? '').trim())
const publicacion = p => ({
  id: p.id, url: p.url, texto: p.texto, gancho: p.gancho, fecha: p.fecha, autor: p.autor, slugAutor: p.slugAutor ?? p.autor, autorUrl: p.autorUrl ?? null,
  titularAutor: titular(p.titularAutor), seguidores: p.seguidores ?? null, reacciones: p.reacciones, comentarios: p.comentarios, interacciones: p.interacciones,
  multiplo: p.multiplo ?? null, velocidad: p.velocidad, tasa: p.tasa ?? null, puntos: p.puntos, formato: p.formato, patron: p.patron, tema: p.tema, temas: p.temas,
  idioma: p.idioma, palabras: p.palabras, comentariosDestacados: p.comentariosDestacados ?? [], motivos: motivosDe(p), calco: calcoDe(p),
})
// Los ids de la selección («dev-01») se repiten de una selección a otra: con el título dentro,
// una idea nueva no hereda el estado ni las notas de la vieja.
const huella = t => createHash('sha1').update(t).digest('hex').slice(0, 8)
const idea = origen => i => ({
  id: origen === 'seleccion' ? `${i.id}-${huella(i.titulo)}` : i.id, origen, tema: i.tema, temaNombre: i.temaNombre ?? i.tema, titulo: i.titulo, gancho: i.gancho,
  formato: i.formato, destino: i.destino ?? '', desarrollo: i.desarrollo ?? '', estructura: i.estructura ?? [], porQue: i.porQue ?? '',
  referencias: (i.referencias ?? []).filter(Boolean).map(r => ({ id: r.id, url: r.url, autor: r.autor, reacciones: r.reacciones, comentarios: r.comentarios })),
})

const lectura = {
  fecha: ejecucion.fecha, ventanaDias: cfg.ventanaDias, ideasFecha: seleccion.generado ?? null, semillas: cfg.semillas.length,
  temas: cfg.temas.map(t => ({ id: t.id, nombre: t.nombre })), formatos: ETIQUETAS_FORMATO, patrones: ETIQUETAS_PATRON,
  ejecuciones: leer('data/ejecuciones.json', []).slice(-8).reverse().map(e => ({ fecha: e.fecha, duracionSeg: e.duracionSeg, rapido: !!e.rapido, perfilesLeidos: e.perfilesLeidos, publicaciones: e.publicaciones, avisos: e.avisos ?? [] })),
  publicaciones: posts.map(publicacion).sort((a, b) => b.puntos - a.puntos),
  ideas: [...seleccion.ideas.map(idea('seleccion')), ...auto.ideas.map(idea('auto'))],
}
let json = JSON.stringify(lectura)
let quitadas = 0
while (json.length > TOPE) { lectura.publicaciones.pop(); quitadas++; json = JSON.stringify(lectura) }

console.log(`Lectura del ${new Date(lectura.fecha).toLocaleString('es-ES')}: ${lectura.publicaciones.length} publicaciones y ${lectura.ideas.length} ideas (${Math.round(json.length / 1000)} mil caracteres).`)
if (quitadas) console.log(`  Se han dejado fuera las ${quitadas} de menos puntos para que quepa.`)
if (SALIDA) { writeFileSync(SALIDA, json, 'utf8'); console.log(`Escrito en ${SALIDA}.`); process.exit(0) }
if (SIMULAR) { console.log('[simular] No se ha subido nada.'); process.exit(0) }

// ─────────────────────────────────────────────── Dataverse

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
  if (!r.ok) throw new Error(`${metodo} ${ruta} → ${r.status} ${texto.slice(0, 500)}`)
  return texto ? JSON.parse(texto) : null
}

const ya = (await peticion("loc_radars?$select=loc_radarid&$filter=loc_tipo eq 'lectura'&$orderby=modifiedon desc&$top=1")).value[0]
const cuerpo = { loc_nombre: `Lectura del ${lectura.fecha.slice(0, 10)}`, loc_tipo: 'lectura', loc_datos: json }
if (ya) await peticion(`loc_radars(${ya.loc_radarid})`, { metodo: 'PATCH', cuerpo })
else await peticion('loc_radars', { metodo: 'POST', cuerpo: { ...cuerpo, loc_radarid: randomUUID() } })
console.log(`✔ Subida${ya ? ' (sustituye a la anterior)' : ''}. En la app: Radar de contenido.`)
