/**
 * Marketing › LinkedIn: mensajes a contactos con los que Jesús ya está
 * conectado. Los manda él a mano desde LinkedIn (copiar, abrir el perfil,
 * pegar y enviar); la app solo los prepara, los revisa y apunta qué pasó.
 *
 * Va en una campaña con `reglas.canal = 'linkedin'`, sin correos: el envío
 * automático y los flujos de Power Automate trabajan sobre loc_campanacorreo,
 * así que nunca le escriben a nadie de aquí.
 *
 * Cada persona es una fila de loc_campanaempresa:
 *  - mensajePermiso: el primer mensaje · guion: el seguimiento si no contesta
 *  - tipoPropuesta: li-cliente | li-canal | li-tecnico
 *  - investigacion: por qué · tituloPropuesta: qué ofrecerle · senales: cuándo mandarlo
 *  - fase: propuesta = por mandar · secuencia = mandado (permisoFecha = el día) ·
 *    respondio, reunion, cliente, noInteresa
 */
import type { EmpresaCampana, Fase } from './types'

export type TipoLinkedin = 'li-cliente' | 'li-canal' | 'li-tecnico'

export const TIPOS_LINKEDIN: { codigo: TipoLinkedin; nombre: string; ayuda: string }[] = [
  { codigo: 'li-cliente', nombre: 'Cliente', ayuda: 'Empresa que podría contratar: auditoría gratuita o apoyo a su equipo.' },
  { codigo: 'li-canal', nombre: 'Canal', ayuda: 'Asesores, consultoras e implantadores que pueden traer clientes.' },
  { codigo: 'li-tecnico', nombre: 'Técnico', ayuda: 'Perfiles técnicos: colaborar en proyectos, no vender.' },
]
export const nombreTipoLinkedin = (c: string): string => TIPOS_LINKEDIN.find(t => t.codigo === c)?.nombre ?? 'Sin tipo'

export type EstadoLinkedin = 'porMandar' | 'mandado' | 'respondio' | 'cerrado'

export function estadoLinkedin(f: Fase): EstadoLinkedin {
  if (f === 'secuencia' || f === 'permiso') return 'mandado'
  if (f === 'respondio' || f === 'reunion' || f === 'cliente') return 'respondio'
  if (f === 'noInteresa' || f === 'noContactar') return 'cerrado'
  return 'porMandar'
}

export const ETIQUETA_ESTADO_LINKEDIN: Record<EstadoLinkedin, string> = {
  porMandar: 'Por mandar', mandado: 'Mandado', respondio: 'Respondió', cerrado: 'Cerrado',
}

/** Días laborables desde que se mandó (para proponer el seguimiento a la semana). */
export function diasDesde(fecha: string | null, hoy: string): number | null {
  if (!fecha) return null
  const a = new Date(`${fecha.slice(0, 10)}T12:00:00Z`).getTime()
  const b = new Date(`${hoy}T12:00:00Z`).getTime()
  return Math.round((b - a) / 86_400_000)
}

/** ¿Toca el seguimiento? A los 7 días naturales de mandarlo, si no ha contestado. */
export const tocaSeguimiento = (e: EmpresaCampana, hoy: string): boolean =>
  estadoLinkedin(e.fase) === 'mandado' && !!e.guion.trim() && (diasDesde(e.permisoFecha, hoy) ?? 0) >= 7

/** Frenos de la cuenta (skill prospeccion-locodea, linkedin_guard.py). */
export const FRENOS_LINKEDIN = { porDia: 4, ventanas: ['09:00-14:00', '16:00-19:00'], dias: [1, 2, 3, 4, 5] }

/** ¿Es buen momento para mandar? Lunes a viernes, de 9 a 14 o de 16 a 19 (hora de Madrid). */
export function enHorario(ahora: Date): boolean {
  const partes = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(ahora)
  const dia = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(partes.find(p => p.type === 'weekday')?.value ?? '') + 1
  const min = Number(partes.find(p => p.type === 'hour')?.value) * 60 + Number(partes.find(p => p.type === 'minute')?.value)
  if (!FRENOS_LINKEDIN.dias.includes(dia)) return false
  return FRENOS_LINKEDIN.ventanas.some(v => {
    const [a, b] = v.split('-').map(h => { const [hh, mm] = h.split(':').map(Number); return hh * 60 + mm })
    return min >= a && min < b
  })
}

export interface RevisionLinkedin { caracteres: number; errores: string[]; avisos: string[] }

/** Límites del mensaje de LinkedIn de locodea.: un párrafo que se lea sin desplegar. */
export const LIMITES_LINKEDIN = { min: 300, ideal: [380, 470] as [number, number], max: 600 }

/**
 * Revisa un mensaje de LinkedIn con las reglas de locodea. (references/mensaje.md
 * de la skill propuestas-locodea y la memoria de mensajes de LinkedIn):
 * sin precios, sin «papel», marca «locodea.», sin exclamaciones ni emojis, sin
 * enlaces, una sola pregunta al final y entre 380 y 470 caracteres.
 * `respuesta`: es una contestación a alguien que ya escribió (no hace falta pregunta).
 */
export function revisarLinkedin(texto: string, { nombre = '', respuesta = false }: { nombre?: string; respuesta?: boolean } = {}): RevisionLinkedin {
  const t = texto.trim()
  const errores: string[] = []
  const avisos: string[] = []
  const n = [...t].length
  if (!t) return { caracteres: 0, errores: ['Falta el mensaje.'], avisos }

  if (/\{[a-z_]+\}|\{\{\w+\}\}/i.test(t)) errores.push('Quedan huecos sin rellenar ({…}).')
  if (n > LIMITES_LINKEDIN.max) errores.push(`Demasiado largo: ${n} caracteres. Déjalo en un párrafo de ${LIMITES_LINKEDIN.ideal[0]} a ${LIMITES_LINKEDIN.ideal[1]}.`)
  else if (n > LIMITES_LINKEDIN.ideal[1]) avisos.push(`${n} caracteres: lo ideal es de ${LIMITES_LINKEDIN.ideal[0]} a ${LIMITES_LINKEDIN.ideal[1]}.`)
  else if (n < LIMITES_LINKEDIN.min && !respuesta) avisos.push(`${n} caracteres: puede quedarse corto (ideal ${LIMITES_LINKEDIN.ideal[0]}-${LIMITES_LINKEDIN.ideal[1]}).`)

  if (/€|\beuros?\b|\bdesde \d|precio|tarifa|presupuesto cerrado|coste asequible|barato/i.test(t)) errores.push('Habla de precio o de coste: en la prospección no se habla de importes.')
  if (/\bpapel(es|eo)?\b|sin papeles?|a limpio/i.test(t)) errores.push('Habla de papel: el mensaje de locodea. es digitalizar sus sistemas con Microsoft, con programas suyos y a su medida.')
  if (/\bexcel\b/i.test(t)) avisos.push('Nombra Excel: mejor «hojas de cálculo», y solo si sabes que lo usan.')
  if (/\bLocodea\b|\bLOCODEA\b|\blocodea(?!\.)\b/.test(t.replace(/locodea\.com/gi, ''))) errores.push('La marca se escribe «locodea.» (minúscula y punto).')
  if (/[!¡]/.test(t)) errores.push('Sin exclamaciones.')
  if (/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(t)) errores.push('Sin emojis.')
  if (/https?:\/\/|www\./i.test(t)) avisos.push('Lleva un enlace: en el primer mensaje mejor sin enlaces; mándalo cuando te conteste.')
  if (/—/.test(t)) avisos.push('Guiones largos (—): delatan texto de IA. Usa comas o puntos.')
  if (/\n\s*\n/.test(t)) avisos.push('Varios párrafos: en LinkedIn rinde más un solo párrafo.')
  if (/soluciones integrales|transformación digital|sinergia|disruptiv|revolucion|end-to-end|low-code|no-code/i.test(t)) avisos.push('Jerga de consultor: dilo como lo diría el cliente.')

  const preguntas = (t.match(/\?/g) || []).length
  if (!respuesta) {
    if (preguntas === 0) avisos.push('No hay pregunta: termina con una sola pregunta fácil de contestar.')
    else if (preguntas > 1) avisos.push(`${preguntas} preguntas: deja una sola, la del final.`)
    if (nombre && !t.toLowerCase().includes(nombre.toLowerCase().split(' ')[0])) avisos.push(`No saluda a ${nombre.split(' ')[0]} por su nombre.`)
  }
  return { caracteres: n, errores, avisos }
}
