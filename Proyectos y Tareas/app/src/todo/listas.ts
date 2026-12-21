/**
 * Listas propias del To Do (Mi día), como en Microsoft To Do: cada miembro
 * crea las suyas («Compras de la oficina», «Ideas para LinkedIn»…) y puede
 * compartirlas con otros. Una lista compartida la ven y la usan todos sus
 * miembros: sus tareas salen a todos, las haya creado quien las haya creado.
 *
 * Las listas viven en loc_listatodo (scripts/listas-portfolio-esquema.mjs) y
 * cada tarea apunta a la suya con loc_tarea.loc_lista. Si la tabla aún no
 * está en el entorno, el To Do funciona como antes y lo dice al crear una.
 * Con VITE_DEMO=1 se guardan en el navegador.
 */
import { useSyncExternalStore } from 'react'
import { servicioTabla } from '../data/servicioTabla'
import { nuevoId } from '../data/repo'

export interface ListaTodo {
  id: string
  nombre: string
  color: string
  propietarioId: string | null
  /** Ids de los miembros con los que se comparte (además del dueño). */
  compartidaCon: string[]
  orden: number
}

export const puedeVer = (l: ListaTodo, yoId: string) => l.propietarioId === yoId || l.compartidaCon.includes(yoId)
export const miembrosDe = (l: ListaTodo) => [...new Set([l.propietarioId, ...l.compartidaCon].filter((x): x is string => !!x))]

// ─────────────────────────────────────────────── repositorio

interface RepoListas {
  cargar(): Promise<ListaTodo[]>
  guardar(l: ListaTodo, nueva: boolean): Promise<void>
  borrar(id: string): Promise<void>
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function comprobar<T extends { success?: boolean; error?: unknown }>(r: T, donde: string): T {
  if (r && r.success === false) throw r.error instanceof Error ? r.error : new Error(`Dataverse falló al ${donde}`)
  return r
}
function leerIds(v: unknown): string[] {
  try { const x = JSON.parse(String(v ?? '[]')); return Array.isArray(x) ? x.map(String) : [] } catch { return [] }
}

let servicio: ReturnType<typeof servicioTabla> | null = null
const tabla = () => (servicio ??= servicioTabla('loc_listatodos', 'loc_listatodoid'))

const repoDataverse: RepoListas = {
  async cargar() {
    const r = comprobar(await tabla().getAll({ top: 2000 }), 'leer las listas del To Do')
    return (Array.isArray(r.data) ? r.data : []).map((f: any): ListaTodo => ({
      id: f.loc_listatodoid, nombre: String(f.loc_nombre ?? ''), color: String(f.loc_color ?? ''),
      propietarioId: f._loc_propietario_value ?? null, compartidaCon: leerIds(f.loc_compartidacon), orden: Number(f.loc_orden) || 0,
    }))
  },
  async guardar(l, nueva) {
    const cuerpo = {
      loc_nombre: l.nombre.slice(0, 200), loc_color: l.color.slice(0, 20), loc_compartidacon: JSON.stringify(l.compartidaCon), loc_orden: l.orden,
      'loc_Propietario@odata.bind': l.propietarioId ? `/loc_miembros(${l.propietarioId})` : null,
    }
    if (nueva) comprobar(await tabla().create({ ...cuerpo, loc_listatodoid: l.id, statecode: 0 }), 'crear la lista')
    else comprobar(await tabla().update(l.id, cuerpo), 'guardar la lista')
  },
  async borrar(id) { await tabla().delete(id) },
}

const CLAVE_DEMO = 'locodea.listas.demo.v1'
const leerDemo = (): ListaTodo[] => { try { return JSON.parse(localStorage.getItem(CLAVE_DEMO) ?? '[]') } catch { return [] } }
const guardarDemo = (l: ListaTodo[]) => { try { localStorage.setItem(CLAVE_DEMO, JSON.stringify(l)) } catch { /* sin almacenamiento */ } }
const repoDemo: RepoListas = {
  async cargar() { return leerDemo() },
  async guardar(l, nueva) { const x = leerDemo(); guardarDemo(nueva ? [...x, l] : x.map(y => (y.id === l.id ? l : y))) },
  async borrar(id) { guardarDemo(leerDemo().filter(l => l.id !== id)) },
}

const repo: RepoListas = import.meta.env.VITE_DEMO === '1' ? repoDemo : repoDataverse

// ─────────────────────────────────────────────── estado compartido

interface EstadoListas { listas: ListaTodo[]; disponible: boolean; cargado: boolean }
let estado: EstadoListas = { listas: [], disponible: false, cargado: false }
const oyentes = new Set<() => void>()
const emitir = (e: EstadoListas) => { estado = e; for (const o of oyentes) o() }
let cargando: Promise<void> | null = null

/**
 * Si el entorno tiene la columna loc_tarea.loc_lista. Lo lee data/dataverse.ts
 * para mandarla al guardar tareas solo cuando existe.
 */
export const columnaListaDisponible = () => estado.disponible

export function cargarListas(forzar = false): Promise<void> {
  if (cargando && !forzar) return cargando
  cargando = repo.cargar()
    .then(listas => emitir({ listas, disponible: true, cargado: true }))
    .catch(() => emitir({ listas: [], disponible: false, cargado: true }))
  return cargando
}

export function useListas(): EstadoListas {
  return useSyncExternalStore(o => { oyentes.add(o); return () => { oyentes.delete(o) } }, () => estado)
}

export async function guardarLista(l: Omit<ListaTodo, 'id'> & { id?: string }): Promise<ListaTodo> {
  const nueva = !l.id
  const lista: ListaTodo = { ...l, id: l.id || nuevoId() }
  const antes = estado
  emitir({ ...estado, listas: nueva ? [...estado.listas, lista] : estado.listas.map(x => (x.id === lista.id ? lista : x)) })
  try { await repo.guardar(lista, nueva) } catch (e) { emitir(antes); throw e }
  return lista
}

export async function borrarLista(id: string): Promise<void> {
  const antes = estado
  emitir({ ...estado, listas: estado.listas.filter(l => l.id !== id) })
  try { await repo.borrar(id) } catch (e) { emitir(antes); throw e }
}
