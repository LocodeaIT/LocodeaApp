/**
 * Datos del Radar de contenido: la tabla loc_radar de Dataverse (esquema en
 * scripts/radar-esquema.mjs) o, con VITE_DEMO=1, unos de ejemplo guardados en
 * el navegador.
 *
 * Tres tipos de fila: «lectura» (una sola, la escribe scripts/radar-cargar.mjs
 * con todo el JSON), «estado» (una sola, la petición del botón Actualizar y su
 * progreso) y «marca» (una por publicación o idea que toca el equipo;
 * loc_nombre es su clave, «post:…» o «idea:…»).
 */
import { nuevoId } from '../data/repo'
import { servicioTabla } from '../data/servicioTabla'
import type { Actualizacion, Lectura, Marca, Marcas } from './types'
import { lecturaDemo } from './demo'
import { vistaActualizacion } from './actualizacion'

export interface RadarRepositorio {
  /** `lectura` es null si la tabla existe pero aún no se ha subido ninguna. */
  cargar(): Promise<{ lectura: Lectura | null; marcas: Marcas }>
  /** Devuelve la marca con su fila. */
  marcar(clave: string, m: Marca): Promise<Marca>
  /** Cómo va la última actualización pedida; null si nunca se ha pedido ninguna. */
  actualizacion(): Promise<Actualizacion | null>
  pedirActualizacion(quien: string): Promise<Actualizacion>
}

/* eslint-disable @typescript-eslint/no-explicit-any */
type Fila = any
interface Resultado { success?: boolean; data?: unknown; error?: unknown }

function comprobar<T extends Resultado>(r: T, donde: string): T {
  if (r && r.success === false) {
    const e = r.error
    throw e instanceof Error ? e : new Error(`Dataverse falló al ${donde}`)
  }
  return r
}
const filas = (r: Resultado): Fila[] => (Array.isArray(r?.data) ? r.data : [])
function leerJson<T>(v: unknown, defecto: T): T {
  if (!v) return defecto
  try { return JSON.parse(String(v)) as T } catch { return defecto }
}

const peticionNueva = (quien: string): Actualizacion => ({ estado: 'pedida', pedidaEl: new Date().toISOString(), pedidaPor: quien })

let servicio: ReturnType<typeof servicioTabla> | null = null
const tabla = () => (servicio ??= servicioTabla('loc_radars', 'loc_radarid'))

const filaEstado = async (): Promise<Fila | undefined> =>
  filas(comprobar(await tabla().getAll({ top: 1, select: ['loc_radarid', 'loc_datos'], filter: "loc_tipo eq 'estado'", orderBy: ['modifiedon desc'] }), 'ver cómo va la actualización'))[0]

const radarRepoDataverse: RadarRepositorio = {
  async cargar() {
    const [rl, rm] = await Promise.all([
      tabla().getAll({ top: 1, select: ['loc_radarid', 'loc_datos'], filter: "loc_tipo eq 'lectura'", orderBy: ['modifiedon desc'] }),
      tabla().getAll({ top: 5000, select: ['loc_radarid', 'loc_nombre', 'loc_datos'], filter: "loc_tipo eq 'marca'" }),
    ])
    const lectura = leerJson<Lectura | null>(filas(comprobar(rl, 'leer el radar'))[0]?.loc_datos, null)
    const marcas: Marcas = {}
    for (const f of filas(comprobar(rm, 'leer las marcas del radar'))) marcas[String(f.loc_nombre)] = { ...leerJson<Partial<Marca>>(f.loc_datos, {}), filaId: f.loc_radarid }
    return { lectura, marcas }
  },
  async marcar(clave, m) {
    const { filaId, ...datos } = m
    const loc_datos = JSON.stringify(datos)
    if (filaId) { comprobar(await tabla().update(filaId, { loc_datos }), 'guardar el cambio'); return m }
    const id = nuevoId()
    comprobar(await tabla().create({ loc_radarid: id, loc_nombre: clave, loc_tipo: 'marca', loc_datos, statecode: 0 }), 'guardar el cambio')
    return { ...m, filaId: id }
  },
  async actualizacion() { return leerJson<Actualizacion | null>((await filaEstado())?.loc_datos, null) },
  async pedirActualizacion(quien) {
    const fila = await filaEstado()
    const actual = leerJson<Actualizacion | null>(fila?.loc_datos, null)
    // otra persona la ha pedido mientras tanto: vale la suya
    if (vistaActualizacion(actual, null).activa) return actual!
    const nueva = peticionNueva(quien)
    const loc_datos = JSON.stringify(nueva)
    if (fila) comprobar(await tabla().update(fila.loc_radarid, { loc_datos }), 'pedir la actualización')
    else comprobar(await tabla().create({ loc_radarid: nuevoId(), loc_nombre: 'Actualización', loc_tipo: 'estado', loc_datos, statecode: 0 }), 'pedir la actualización')
    return nueva
  },
}

// ─────────────────────────────────────────────── demostración

const CLAVE_LECTURA = 'locodea.radar.demo.lectura'
const CLAVE_MARCAS = 'locodea.radar.demo.marcas'
const CLAVE_ESTADO = 'locodea.radar.demo.estado'
const leerLocal = <T,>(clave: string, defecto: T): T => { try { return leerJson(localStorage.getItem(clave), defecto) } catch { return defecto } }

const radarRepoDemo: RadarRepositorio = {
  async cargar() { return { lectura: leerLocal<Lectura>(CLAVE_LECTURA, lecturaDemo()), marcas: leerLocal<Marcas>(CLAVE_MARCAS, {}) } },
  async marcar(clave, m) {
    const con = { ...m, filaId: m.filaId || nuevoId() }
    try { localStorage.setItem(CLAVE_MARCAS, JSON.stringify({ ...leerLocal<Marcas>(CLAVE_MARCAS, {}), [clave]: con })) } catch { /* sin almacenamiento */ }
    return con
  },
  // hace como que lee: 3 s en cola, 9 s leyendo y termina
  async actualizacion() {
    const a = leerLocal<Actualizacion | null>(CLAVE_ESTADO, null)
    if (a?.estado !== 'pedida') return a
    const s = (Date.now() - new Date(a.pedidaEl ?? 0).getTime()) / 1000
    if (s < 3) return a
    if (s < 12) return { ...a, estado: 'leyendo', cambiadoEl: new Date().toISOString(), fase: 'Leyendo publicaciones', hecho: Math.round((s - 3) * 20), total: 180 }
    const lectura = { ...leerLocal<Lectura>(CLAVE_LECTURA, lecturaDemo()), fecha: new Date().toISOString() }
    const hecha: Actualizacion = { ...a, estado: 'hecha', terminadaEl: lectura.fecha }
    try { localStorage.setItem(CLAVE_LECTURA, JSON.stringify(lectura)); localStorage.setItem(CLAVE_ESTADO, JSON.stringify(hecha)) } catch { /* sin almacenamiento */ }
    return hecha
  },
  async pedirActualizacion(quien) {
    const a = peticionNueva(quien)
    try { localStorage.setItem(CLAVE_ESTADO, JSON.stringify(a)) } catch { /* sin almacenamiento */ }
    return a
  },
}

export const radarRepo: RadarRepositorio = import.meta.env.VITE_DEMO === '1' ? radarRepoDemo : radarRepoDataverse
