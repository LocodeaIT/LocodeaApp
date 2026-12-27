/**
 * Radar de contenido: las publicaciones de LinkedIn sobre Power Platform e IA
 * que más destacan y las ideas de post que salen de ellas.
 *
 * La lectura de LinkedIn la hace el programa C:\Locodea\radar-contenido (páginas
 * públicas, sin sesión) y `scripts/radar-cargar.mjs` la sube a loc_radar en una
 * sola fila. Aquí solo se consulta; lo que el equipo escribe (guardadas, estado
 * y notas de las ideas) va en filas aparte, para que una lectura nueva no lo pise.
 */

export interface ComentarioDestacado { autor: string; texto: string }

/** Cómo llevar una publicación a locodea.: se copia la estructura, nunca el texto. */
export interface Calco { titulo: string; gancho: string; formato: string; estructura: string[] }

export interface Publicacion {
  id: string
  url: string
  texto: string
  gancho: string
  fecha: string
  autor: string
  slugAutor: string
  autorUrl: string | null
  titularAutor: string
  seguidores: number | null
  reacciones: number
  comentarios: number
  interacciones: number
  /** Veces que supera lo habitual de su autor. */
  multiplo: number | null
  velocidad: number
  /** Interacciones por cada cien seguidores. */
  tasa: number | null
  puntos: number
  formato: string
  patron: string
  tema: string
  temas: string[]
  idioma: string
  palabras: number
  comentariosDestacados: ComentarioDestacado[]
  motivos: string[]
  calco: Calco
}

export interface ReferenciaIdea { id: string; url: string; autor: string; reacciones: number; comentarios: number }

export interface IdeaRadar {
  id: string
  /** Escrita a mano a partir de la lectura, o borrador automático. */
  origen: 'seleccion' | 'auto'
  tema: string
  temaNombre: string
  titulo: string
  gancho: string
  formato: string
  destino: string
  desarrollo: string
  estructura: string[]
  porQue: string
  referencias: ReferenciaIdea[]
}

export interface EjecucionRadar { fecha: string; duracionSeg: number; rapido: boolean; perfilesLeidos: number; publicaciones: number; avisos: string[] }

export interface Lectura {
  /** Cuándo se leyó LinkedIn. Los periodos se cuentan desde aquí, no desde hoy. */
  fecha: string
  ventanaDias: number
  ideasFecha: string | null
  semillas: number
  temas: { id: string; nombre: string }[]
  formatos: Record<string, string>
  patrones: Record<string, string>
  ejecuciones: EjecucionRadar[]
  publicaciones: Publicacion[]
  ideas: IdeaRadar[]
}

export type EstadoIdea = 'pendiente' | 'borrador' | 'programada' | 'publicada' | 'descartada'
export const ESTADO_IDEA: Record<EstadoIdea, string> = {
  pendiente: 'Por hacer', borrador: 'En borrador', programada: 'Programada', publicada: 'Publicada', descartada: 'Descartada',
}
export const ESTADOS_IDEA = Object.keys(ESTADO_IDEA) as EstadoIdea[]

/** Petición de lectura nueva: la escribe el botón y la atiende scripts/radar-vigilante.mjs. */
export interface Actualizacion {
  estado: 'pedida' | 'leyendo' | 'hecha' | 'error'
  pedidaEl?: string
  pedidaPor?: string
  cambiadoEl?: string
  terminadaEl?: string
  fase?: string
  hecho?: number
  total?: number
  error?: string
}

/** Lo que el equipo apunta sobre una publicación o una idea. */
export interface Marca {
  /** Fila de loc_radar; vacío si todavía no se ha guardado. */
  filaId: string
  guardada?: boolean
  estado?: EstadoIdea
  nota?: string
  /** Pieza de Contenido que se creó a partir de ella. */
  contenidoId?: string
}
/** Por clave «post:<id>» o «idea:<id>». */
export type Marcas = Record<string, Marca>
export const clavePost = (id: string) => `post:${id}`
export const claveIdea = (id: string) => `idea:${id}`

export const IDIOMAS: Record<string, string> = { es: 'Español', en: 'Inglés', pt: 'Portugués', de: 'Alemán', fr: 'Francés', otro: 'Otro' }
