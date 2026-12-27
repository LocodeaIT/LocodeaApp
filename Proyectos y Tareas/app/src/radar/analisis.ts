/** Cálculos del Radar de contenido, sin pantalla: filtros, patrones, creadores y paso a Contenido. */
import type { Contenido, EstadoContenido, FormatoContenido } from '../domain/types'
import { normalizar } from '../crm/formato'
import type { EstadoIdea, IdeaRadar, Lectura, Marcas, Publicacion } from './types'
import { IDIOMAS, clavePost } from './types'

const DIA = 864e5

export type Orden = 'puntos' | 'reacciones' | 'comentarios' | 'multiplo' | 'velocidad' | 'fecha'
export interface Filtros { dias: number; tema: string; formato: string; patron: string; idioma: string; orden: Orden; texto: string; guardadas: boolean }
export const FILTROS: Filtros = { dias: 14, tema: '', formato: '', patron: '', idioma: '', orden: 'puntos', texto: '', guardadas: false }

export function mediana(v: number[]): number {
  const a = v.filter(Number.isFinite).sort((x, y) => x - y)
  if (!a.length) return 0
  const m = a.length >> 1
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2
}

/** Días contados hacia atrás desde la lectura: una lectura de hace una semana no se queda vacía. */
export const enPeriodo = (p: Publicacion, l: Pick<Lectura, 'fecha'>, dias: number) =>
  new Date(l.fecha).getTime() - new Date(p.fecha).getTime() <= dias * DIA

export function filtrar(l: Lectura, f: Filtros, marcas: Marcas): Publicacion[] {
  const q = normalizar(f.texto.trim())
  const valor = (p: Publicacion) => (f.orden === 'fecha' ? new Date(p.fecha).getTime() : p[f.orden] ?? -1)
  return l.publicaciones
    .filter(p => enPeriodo(p, l, f.dias)
      && (!f.tema || p.temas.includes(f.tema))
      && (!f.formato || p.formato === f.formato)
      && (!f.patron || p.patron === f.patron)
      && (!f.idioma || p.idioma === f.idioma)
      && (!f.guardadas || !!marcas[clavePost(p.id)]?.guardada)
      && (!q || normalizar(`${p.autor} ${p.texto}`).includes(q)))
    .sort((a, b) => valor(b) - valor(a) || b.puntos - a.puntos)
}

/** Cuántas publicaciones hay de cada valor, de más a menos. */
export function contar(claves: string[]): [string, number][] {
  const m = new Map<string, number>()
  for (const k of claves) m.set(k, (m.get(k) ?? 0) + 1)
  return [...m.entries()].sort((a, b) => b[1] - a[1])
}

// ─────────────────────────────────────────────── patrones

export interface Grupo { nombre: string; n: number; valor: number }
export interface Grafico { titulo: string; grupos: Grupo[] }

/** Con menos de cinco publicaciones la mediana no dice nada. */
const MINIMO = 5
function agrupar(posts: Publicacion[], nombre: (p: Publicacion) => string): Grupo[] {
  const m = new Map<string, number[]>()
  for (const p of posts) { const k = nombre(p); m.set(k, [...(m.get(k) ?? []), p.interacciones]) }
  return [...m.entries()].filter(([, v]) => v.length >= MINIMO)
    .map(([k, v]) => ({ nombre: k, n: v.length, valor: mediana(v) }))
    .sort((a, b) => b.valor - a.valor)
}

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const largo = (p: Publicacion) => (p.palabras < 60 ? 'Menos de 60 palabras' : p.palabras < 150 ? 'De 60 a 150 palabras' : p.palabras < 300 ? 'De 150 a 300 palabras' : 'Más de 300 palabras')

/** Solo la primera letra: «Carrusel (PDF)» conserva las siglas. */
const minuscula = (t: string) => t.charAt(0).toLowerCase() + t.slice(1)

export function patrones(l: Lectura): { graficos: Grafico[]; conclusiones: string[] } {
  const posts = l.publicaciones
  const tema = (id: string) => l.temas.find(t => t.id === id)?.nombre ?? id
  const gancho = agrupar(posts, p => l.patrones[p.patron] ?? p.patron)
  const formato = agrupar(posts.filter(p => p.formato !== 'desconocido'), p => l.formatos[p.formato] ?? p.formato)
  const temas = agrupar(posts, p => tema(p.tema))
  const largos = agrupar(posts, largo)
  const dias = agrupar(posts, p => DIAS[new Date(p.fecha).getDay()])
  const idiomas = agrupar(posts, p => IDIOMAS[p.idioma] ?? p.idioma)

  // **negrita** en el texto: la pinta la pantalla
  const general = mediana(posts.map(p => p.interacciones)) || 1
  const n0 = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 0 })
  const n1 = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 })
  const c: string[] = []
  if (gancho[0]) c.push(`El gancho que mejor responde es **${minuscula(gancho[0].nombre)}**: ${n0(gancho[0].valor)} interacciones de mediana, ${n1(gancho[0].valor / general)} veces la del conjunto.`)
  if (formato[0]) c.push(`El formato que más rinde es **${minuscula(formato[0].nombre)}**${formato[1] ? `, por delante de ${minuscula(formato[1].nombre)}` : ''}.`)
  if (temas[0]) {
    const mas = [...temas].sort((a, b) => b.n - a.n)[0]
    c.push(`El tema con mejor respuesta es **${temas[0].nombre}**. Del que más se publica es ${mas.nombre} (${mas.n} publicaciones).`)
  }
  if (largos[0]) c.push(`Los textos que mejor funcionan tienen **${minuscula(largos[0].nombre)}**.`)
  const triplican = posts.filter(p => (p.multiplo ?? 0) >= 3).length
  if (triplican === 1) c.push('**Una publicación** triplica lo habitual de su autor: es la mejor para copiar la estructura.')
  else if (triplican) c.push(`**${triplican} publicaciones** triplican lo habitual de su autor: son las mejores para copiar la estructura.`)

  return {
    conclusiones: c,
    graficos: [
      { titulo: 'Por tipo de gancho', grupos: gancho }, { titulo: 'Por formato', grupos: formato },
      { titulo: 'Por tema', grupos: temas }, { titulo: 'Por longitud del texto', grupos: largos },
      { titulo: 'Por día de publicación', grupos: dias }, { titulo: 'Por idioma', grupos: idiomas },
    ],
  }
}

// ─────────────────────────────────────────────── creadores

export interface Creador { slug: string; nombre: string; titular: string; url: string | null; seguidores: number | null; n: number; total: number; mejor: Publicacion; tema: string }

export function creadores(posts: Publicacion[]): Creador[] {
  const m = new Map<string, Publicacion[]>()
  for (const p of posts) m.set(p.slugAutor, [...(m.get(p.slugAutor) ?? []), p])
  return [...m.entries()].map(([slug, l]) => {
    const mejor = l.reduce((a, b) => (b.interacciones > a.interacciones ? b : a))
    return {
      slug, nombre: mejor.autor, titular: mejor.titularAutor, url: mejor.autorUrl, seguidores: l.find(p => p.seguidores)?.seguidores ?? null,
      n: l.length, total: l.reduce((s, p) => s + p.interacciones, 0), mejor, tema: contar(l.map(p => p.tema))[0][0],
    }
  }).sort((a, b) => b.total - a.total)
}

// ─────────────────────────────────────────────── paso a Contenido

/** «Vídeo a pantalla partida (60 s)» → vídeo corto. Manda lo primero que se nombra. */
export function formatoContenido(texto: string): FormatoContenido {
  const t = normalizar(texto)
  const video = t.search(/video/), carrusel = t.search(/carrusel/)
  if (carrusel >= 0 && (video < 0 || carrusel < video)) return 'carrusel'
  return video >= 0 ? 'corto' : 'post'
}

/** El estado de una idea que ya está en Contenido lo lleva Contenido. */
export const ESTADO_DESDE_CONTENIDO: Record<EstadoContenido, EstadoIdea> = {
  idea: 'pendiente', guion: 'borrador', produccion: 'borrador', listo: 'programada', publicado: 'publicada',
}

/** Y al revés: una idea que ya iba en borrador no vuelve a empezar al pasarla. */
const ESTADO_EN_CONTENIDO: Record<EstadoIdea, EstadoContenido> = {
  pendiente: 'idea', descartada: 'idea', borrador: 'guion', programada: 'listo', publicada: 'publicado',
}

const pasos = (l: string[]) => l.map((e, i) => `${i + 1}. ${e}`)

export function piezaDeIdea(i: IdeaRadar, nota = '', estado: EstadoIdea = 'pendiente'): Partial<Contenido> {
  return {
    estado: ESTADO_EN_CONTENIDO[estado],
    titulo: i.titulo, formato: formatoContenido(i.formato), serie: 'Radar de contenido', tecnologias: i.temaNombre,
    notas: [
      `GANCHO: ${i.gancho}`, '',
      ...(i.desarrollo ? [`QUÉ SE HACE: ${i.desarrollo}`, ''] : []),
      'ESTRUCTURA:', ...pasos(i.estructura), '',
      `FORMATO: ${i.formato}`,
      ...(i.porQue ? [`POR QUÉ PUEDE FUNCIONAR: ${i.porQue}`] : []),
      ...(nota.trim() ? [`NOTA: ${nota.trim()}`] : []),
      ...(i.referencias.length ? ['', 'REFERENCIAS (copiar la estructura, no el texto):', ...i.referencias.map(r => `- ${r.autor}: ${r.url}`)] : []),
    ].join('\n'),
  }
}

export function piezaDePublicacion(p: Publicacion, temaNombre: string): Partial<Contenido> {
  return {
    titulo: p.calco.titulo, formato: formatoContenido(p.calco.formato), serie: 'Radar de contenido', tecnologias: temaNombre,
    notas: [
      `GANCHO: ${p.calco.gancho}`, '',
      'ESTRUCTURA:', ...pasos(p.calco.estructura), '',
      `FORMATO: ${p.calco.formato}`,
      `POR QUÉ PUEDE FUNCIONAR: ${p.motivos.join(' · ')}`, '',
      'REFERENCIA (copiar la estructura, no el texto):', `- ${p.autor}: ${p.url}`,
    ].join('\n'),
  }
}

/** Solo se abren enlaces de LinkedIn: los datos vienen de fuera. */
export const enlaceLinkedin = (u: string | null | undefined): string | undefined =>
  (/^https:\/\/([a-z]{2,3}\.)?linkedin\.com\//.test(String(u ?? '')) ? String(u) : undefined)
