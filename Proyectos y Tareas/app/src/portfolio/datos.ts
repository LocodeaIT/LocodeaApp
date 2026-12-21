/**
 * Datos del Portfolio: la tabla loc_portfolio de Dataverse (esquema en
 * scripts/listas-portfolio-esquema.mjs) o, con VITE_DEMO=1, unos de ejemplo
 * guardados en el navegador. La lista se carga sin las portadas (hasta 1 MB
 * cada una) y luego se piden de una en una.
 */
import { servicioTabla } from '../data/servicioTabla'
import type { EnlacePortfolio, ProyectoPortfolio } from './types'
import { proyectoPortfolioVacio } from './types'

export interface PortfolioRepositorio {
  cargar(): Promise<ProyectoPortfolio[]>
  portada(id: string): Promise<string>
  guardar(p: ProyectoPortfolio, nuevo: boolean): Promise<void>
  borrar(id: string): Promise<void>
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

const txt = (v: unknown): string => (v === undefined || v === null ? '' : String(v))
function leerJson<T>(v: unknown, defecto: T): T {
  if (!v) return defecto
  try { return JSON.parse(String(v)) as T } catch { return defecto }
}

const COLUMNAS = ['loc_portfolioid', 'loc_titulo', 'loc_cliente', 'loc_sector', 'loc_tecnologias', 'loc_resumen', 'loc_enlaces', 'loc_fecha', 'loc_destacado', 'loc_orden', '_loc_proyecto_value', 'createdon']

const leer = (f: Fila, conPortada: Set<string>): ProyectoPortfolio => ({
  id: f.loc_portfolioid,
  titulo: txt(f.loc_titulo),
  cliente: txt(f.loc_cliente),
  sector: txt(f.loc_sector),
  tecnologias: txt(f.loc_tecnologias).split(',').map(s => s.trim()).filter(Boolean),
  resumen: txt(f.loc_resumen),
  enlaces: leerJson<EnlacePortfolio[]>(f.loc_enlaces, []),
  portada: conPortada.has(f.loc_portfolioid) ? '…' : '',
  fecha: f.loc_fecha ? String(f.loc_fecha).slice(0, 10) : null,
  proyectoId: f._loc_proyecto_value ?? null,
  destacado: f.loc_destacado === true,
  orden: Number(f.loc_orden) || 0,
  creadoEl: txt(f.createdon),
})

const ref = (conjunto: string, id: string | null) => (id ? `/${conjunto}(${id})` : null)

const escribir = (p: ProyectoPortfolio) => ({
  loc_titulo: p.titulo.slice(0, 200), loc_cliente: p.cliente.slice(0, 200), loc_sector: p.sector.slice(0, 200),
  loc_tecnologias: p.tecnologias.join(', ').slice(0, 400), loc_resumen: p.resumen, loc_enlaces: JSON.stringify(p.enlaces),
  loc_fecha: p.fecha, loc_destacado: p.destacado, loc_orden: p.orden,
  // «…» = tiene portada pero no se ha descargado: no se toca
  ...(p.portada === '…' ? {} : { loc_portada: p.portada || null }),
  'loc_Proyecto@odata.bind': ref('loc_proyectos', p.proyectoId),
})

let servicio: ReturnType<typeof servicioTabla> | null = null
const tabla = () => (servicio ??= servicioTabla('loc_portfolios', 'loc_portfolioid'))

export const portfolioRepoDataverse: PortfolioRepositorio = {
  async cargar() {
    const con = comprobar(await tabla().getAll({ top: 2000, select: ['loc_portfolioid'], filter: 'loc_portada ne null' }), 'leer las portadas')
    const conPortada = new Set((Array.isArray(con.data) ? con.data : []).map((f: Fila) => f.loc_portfolioid as string))
    const r = comprobar(await tabla().getAll({ top: 2000, select: COLUMNAS }), 'leer el portfolio')
    return (Array.isArray(r.data) ? r.data : []).map((f: Fila) => leer(f, conPortada))
  },
  async portada(id) {
    const r = comprobar(await tabla().get(id, { select: ['loc_portada'] }), 'leer la portada')
    return txt((r.data as Fila)?.loc_portada)
  },
  async guardar(p, nuevo) {
    if (nuevo) comprobar(await tabla().create({ ...escribir(p), loc_portfolioid: p.id, statecode: 0 }), 'crear el proyecto del portfolio')
    else comprobar(await tabla().update(p.id, escribir(p)), 'guardar el proyecto del portfolio')
  },
  async borrar(id) { await tabla().delete(id) },
}

// ─────────────────────────────────────────────── demostración

const CLAVE = 'locodea.portfolio.demo.v1'

function semilla(): ProyectoPortfolio[] {
  const e = (n: number, tipo: EnlacePortfolio['tipo'], titulo: string, url: string): EnlacePortfolio => ({ id: `demo-en-${n}`, tipo, titulo, url })
  return [
    { ...proyectoPortfolioVacio(), id: 'demo-pf-1', titulo: 'Portal de pedidos para distribuidores', cliente: 'Ortoalresa', sector: 'Fabricación', tecnologias: ['Power Pages', 'Dataverse', 'Business Central'], resumen: 'Los distribuidores hacen sus pedidos y ven en qué estado están sin llamar a la oficina. Los pedidos entran directos en el ERP.', enlaces: [e(1, 'documento', 'Memoria del proyecto (PDF)', 'https://locodea.sharepoint.com/memoria-portal.pdf'), e(2, 'video', 'Vídeo de uso (2 min)', 'https://www.youtube.com/watch?v=demo')], fecha: '2026-10-15', destacado: true, orden: 1, creadoEl: '2026-10-20T10:00:00Z' },
    { ...proyectoPortfolioVacio(), id: 'demo-pf-2', titulo: 'Cuadro de mando de producción', cliente: 'Aislapol', sector: 'Industria', tecnologias: ['Power BI', 'Dataverse'], resumen: 'Paradas, rendimiento y mermas por línea, a partir de los partes de las máquinas, actualizado cada 15 minutos.', enlaces: [e(3, 'demo', 'Informe de muestra', 'https://jesuslocodea.github.io/muestras/'), e(4, 'presentacion', 'Presentación al cliente', 'https://locodea.sharepoint.com/aislapol.pptx')], fecha: '2026-11-30', orden: 2, creadoEl: '2026-12-01T10:00:00Z' },
    { ...proyectoPortfolioVacio(), id: 'demo-pf-3', titulo: 'Automatizar facturas de proveedor', cliente: 'Grupo de la Vega', sector: 'Distribución', tecnologias: ['Power Automate', 'IA'], resumen: 'Las facturas en PDF que llegan al buzón se leen solas y se apuntan en el ERP; solo se revisan las dudosas.', enlaces: [e(5, 'video', 'Demo grabada', 'https://locodea.sharepoint.com/demo-facturas.mp4')], fecha: '2026-09-10', orden: 3, creadoEl: '2026-09-12T10:00:00Z' },
  ]
}

function leerDemo(): ProyectoPortfolio[] {
  try { const s = localStorage.getItem(CLAVE); if (s) return JSON.parse(s) } catch { /* sin almacenamiento */ }
  return semilla()
}
function guardarDemo(l: ProyectoPortfolio[]) { try { localStorage.setItem(CLAVE, JSON.stringify(l)) } catch { /* sin almacenamiento */ } }

export const portfolioRepoDemo: PortfolioRepositorio = {
  async cargar() { return leerDemo() },
  async portada(id) { return leerDemo().find(p => p.id === id)?.portada ?? '' },
  async guardar(p, nuevo) {
    const l = leerDemo()
    guardarDemo(nuevo ? [...l, p] : l.map(x => (x.id === p.id ? { ...p, portada: p.portada === '…' ? x.portada : p.portada } : x)))
  },
  async borrar(id) { guardarDemo(leerDemo().filter(p => p.id !== id)) },
}

export const portfolioRepo: PortfolioRepositorio = import.meta.env.VITE_DEMO === '1' ? portfolioRepoDemo : portfolioRepoDataverse
