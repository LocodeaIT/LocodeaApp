/**
 * Lo que ya está escrito y a la espera de que se pulse «Poner en marcha»:
 * a qué hora saldría cada correo si se pulsara ahora y cómo le llegará a la
 * empresa, con la firma y el pie. Puro (sin Dataverse), con pruebas en
 * preparados.test.ts.
 */
import type { Campana, CorreoCampana, EmpresaCampana } from './types'
import { CANAL_EN_FRASE, FASES_CERRADAS, PIE_LEGAL, PIE_PREGUNTA } from './types'
import { enMadrid, faltaPara, planificar, textoPermiso } from './calendario'

/** Cuerpo final de la pregunta: el texto, la firma y quién escribe con cómo no recibir más. */
export function conPiePregunta(cuerpo: string, firma = ''): string {
  if (cuerpo.includes('contestad «baja»')) return cuerpo
  return `${cuerpo.trimEnd()}${firma.trim() ? `\n\n${firma.trim()}` : ''}\n\n--\n${PIE_PREGUNTA}`
}

/** Cuerpo final del correo: el texto más el pie legal con el permiso, una sola vez. */
export function conPie(cuerpo: string, e: EmpresaCampana, firma = '', permiso = textoPermiso(e, CANAL_EN_FRASE)): string {
  if (/Comunicación comercial de locodea\./.test(cuerpo)) return cuerpo
  if (!permiso) return cuerpo
  return `${cuerpo.trimEnd()}${firma.trim() ? `\n\n${firma.trim()}` : ''}\n\n--\n${PIE_LEGAL.replace('{permiso}', permiso)}`
}

/** El correo tal como le llega. Los que van tras el «sí» llevan en el pie el día en que contestó: aquí, sin fecha todavía. */
export function comoLlega(c: CorreoCampana, e: EmpresaCampana, firma: string): string {
  if (c.paso === 0) return conPiePregunta(c.cuerpo, firma)
  return conPie(c.cuerpo, e, firma, textoPermiso(e, CANAL_EN_FRASE) || 'nos contestaste que querías verla')
}

export interface Salida {
  /** correoId → instante UTC (ISO) al que saldría. */
  horas: Map<string, string>
  total: number
  primera: string | null
  ultima: string | null
  /** Cuántos salen el primer día. */
  primerDia: number
}

/** Qué pasaría si se pulsara «Poner en marcha» en este momento. No guarda nada. */
export function siSePulsa(campana: Campana, empresas: EmpresaCampana[], correos: CorreoCampana[], ahora: Date): Salida {
  const enMarcha: Campana = { ...campana, enMarcha: true, reglas: { ...campana.reglas, inicio: campana.reglas.inicio ?? enMadrid(ahora).fecha } }
  const { horas } = planificar(enMarcha, empresas, correos, ahora)
  const orden = [...horas.values()].sort()
  const dia = (iso: string) => enMadrid(new Date(iso)).fecha
  return {
    horas, total: orden.length, primera: orden[0] ?? null, ultima: orden[orden.length - 1] ?? null,
    primerDia: orden.length ? orden.filter(h => dia(h) === dia(orden[0])).length : 0,
  }
}

export type Grupo = 'listos' | 'faltan' | 'salieron'

/** En qué lista va una empresa: lista para salir, le falta algo o ya se le escribió. */
export function grupoDe(e: EmpresaCampana, correos: CorreoCampana[]): Grupo | null {
  const suyos = correos.filter(c => c.empresaId === e.id)
  if (suyos.some(c => c.enviadoEl || c.estado === 'enviado' || c.estado === 'borrador')) return 'salieron'
  if (FASES_CERRADAS.includes(e.fase) || e.fase === 'cargada' || e.fase === 'investigada') return null
  return faltaPara(e, correos).length ? 'faltan' : 'listos'
}
