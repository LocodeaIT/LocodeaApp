/**
 * Datos del Radar de contenido: la tabla loc_radar de Dataverse (esquema en
 * scripts/radar-esquema.mjs) o, con VITE_DEMO=1, unos de ejemplo guardados en
 * el navegador.
 *
 * Dos tipos de fila: «lectura» (una sola, la escribe scripts/radar-cargar.mjs
 * con todo el JSON) y «marca» (una por publicación o idea que toca el equipo;
 * loc_nombre es su clave, «post:…» o «idea:…»).
 */
import { nuevoId } from '../data/repo'
import { servicioTabla } from '../data/servicioTabla'
import type { Lectura, Marca, Marcas } from './types'
import { lecturaDemo } from './demo'

export interface RadarRepositorio {
  /** `lectura` es null si la tabla existe pero aún no se ha subido ninguna. */
  cargar(): Promise<{ lectura: Lectura | null; marcas: Marcas }>
  /** Devuelve la marca con su fila. */
  marcar(clave: string, m: Marca): Promise<Marca>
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

let servicio: ReturnType<typeof servicioTabla> | null = null
const tabla = () => (servicio ??= servicioTabla('loc_radars', 'loc_radarid'))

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
}

// ─────────────────────────────────────────────── demostración

const CLAVE_LECTURA = 'locodea.radar.demo.lectura'
const CLAVE_MARCAS = 'locodea.radar.demo.marcas'
const leerLocal = <T,>(clave: string, defecto: T): T => { try { return leerJson(localStorage.getItem(clave), defecto) } catch { return defecto } }

const radarRepoDemo: RadarRepositorio = {
  async cargar() { return { lectura: leerLocal<Lectura>(CLAVE_LECTURA, lecturaDemo()), marcas: leerLocal<Marcas>(CLAVE_MARCAS, {}) } },
  async marcar(clave, m) {
    const con = { ...m, filaId: m.filaId || nuevoId() }
    try { localStorage.setItem(CLAVE_MARCAS, JSON.stringify({ ...leerLocal<Marcas>(CLAVE_MARCAS, {}), [clave]: con })) } catch { /* sin almacenamiento */ }
    return con
  },
}

export const radarRepo: RadarRepositorio = import.meta.env.VITE_DEMO === '1' ? radarRepoDemo : radarRepoDataverse
