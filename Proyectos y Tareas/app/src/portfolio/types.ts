/**
 * Portfolio (menú Catálogo › Portfolio): los proyectos que ya hemos hecho,
 * para enseñarlos a clientes. Cada uno lleva su resumen, tecnologías, una
 * portada y los enlaces a su documentación y sus vídeos (SharePoint, OneDrive,
 * YouTube, la web de muestras…). Los archivos no se suben aquí: se enlazan.
 */

export type TipoEnlace = 'documento' | 'video' | 'demo' | 'presentacion' | 'web'

export interface EnlacePortfolio {
  id: string
  tipo: TipoEnlace
  titulo: string
  url: string
}

export interface ProyectoPortfolio {
  id: string
  titulo: string
  cliente: string
  sector: string
  tecnologias: string[]
  resumen: string
  enlaces: EnlacePortfolio[]
  /** Imagen de portada comprimida, como data URL (jpeg). Vacía si no hay. */
  portada: string
  fecha: string | null
  /** Proyecto de la cartera del que sale, si lo hay. */
  proyectoId: string | null
  destacado: boolean
  orden: number
  creadoEl: string
}

export const TIPO_ENLACE: Record<TipoEnlace, string> = {
  documento: 'Documentación', video: 'Vídeo', demo: 'Demo', presentacion: 'Presentación', web: 'Web',
}

export const TECNOLOGIAS_PORTFOLIO = ['Power Apps', 'Power Automate', 'Power BI', 'Power Pages', 'Copilot Studio', 'Dataverse', 'Business Central', 'Dynamics 365 Sales', 'SharePoint', 'IA']

export function proyectoPortfolioVacio(): ProyectoPortfolio {
  return { id: '', titulo: '', cliente: '', sector: '', tecnologias: [], resumen: '', enlaces: [], portada: '', fecha: null, proyectoId: null, destacado: false, orden: 0, creadoEl: '' }
}

/** Adivina el tipo de un enlace por su dirección, para no tener que elegirlo siempre. */
export function tipoDeUrl(url: string): TipoEnlace {
  const u = url.toLowerCase()
  if (/youtu\.?be|vimeo|stream\.|\.mp4|\.mov|\.webm|loom\.com/.test(u)) return 'video'
  if (/\.pptx?|sway|presentation/.test(u)) return 'presentacion'
  if (/\.pdf|\.docx?|sharepoint|onedrive|1drv\.ms|\.xlsx?/.test(u)) return 'documento'
  if (/apps\.powerapps|github\.io|localhost/.test(u)) return 'demo'
  return 'web'
}
