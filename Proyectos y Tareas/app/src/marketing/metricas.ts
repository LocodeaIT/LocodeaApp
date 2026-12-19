/**
 * Métricas de Marketing: el embudo de cada campaña y el porcentaje de acierto
 * por tipo de desarrollo gratuito, por sector y por canal del permiso. Es puro
 * y tiene pruebas en calendario.test.ts.
 *
 * Qué se cuenta (sin píxel de apertura: solo hechos):
 *  - preparadas: tienen el desarrollo gratuito elegido o ya pasaron de esa fase.
 *  - con permiso: tienen permiso registrado.
 *  - contactadas: al menos un correo enviado (o un borrador creado, en modo borradores).
 *  - respondieron, reunión, cliente: según la fase o la fecha de respuesta.
 */
import type { CorreoCampana, EmpresaCampana } from './types'

export interface Embudo {
  cargadas: number
  preparadas: number
  conPermiso: number
  contactadas: number
  respondieron: number
  reuniones: number
  clientes: number
  bajas: number
  /** % sobre la etapa de referencia; null si no hay base. */
  tasaPermiso: number | null
  tasaRespuesta: number | null
  tasaReunion: number | null
  tasaCliente: number | null
}

const pct = (a: number, b: number): number | null => (b ? Math.round((a / b) * 1000) / 10 : null)

export const respondio = (e: EmpresaCampana) => !!e.fechaRespuesta || ['respondio', 'reunion', 'cliente'].includes(e.fase)
export const preparada = (e: EmpresaCampana) => !!e.tipoPropuesta || !['cargada', 'investigada'].includes(e.fase)

export function embudo(empresas: EmpresaCampana[], correos: CorreoCampana[]): Embudo {
  const contactadasIds = new Set(correos.filter(c => c.estado === 'enviado' || c.estado === 'borrador').map(c => c.empresaId))
  const cargadas = empresas.length
  const preparadas = empresas.filter(preparada).length
  const conPermiso = empresas.filter(e => !!e.permisoFecha).length
  const contactadas = empresas.filter(e => contactadasIds.has(e.id)).length
  const respondieron = empresas.filter(e => contactadasIds.has(e.id) && respondio(e)).length
  const reuniones = empresas.filter(e => e.fase === 'reunion' || e.fase === 'cliente').length
  const clientes = empresas.filter(e => e.fase === 'cliente').length
  const bajas = empresas.filter(e => e.fase === 'noContactar').length
  return {
    cargadas, preparadas, conPermiso, contactadas, respondieron, reuniones, clientes, bajas,
    tasaPermiso: pct(conPermiso, preparadas), tasaRespuesta: pct(respondieron, contactadas),
    tasaReunion: pct(reuniones, contactadas), tasaCliente: pct(clientes, contactadas),
  }
}

export interface FilaAcierto { clave: string; empresas: number; embudo: Embudo }

/** Porcentajes de acierto agrupados (por tipo de desarrollo, sector o canal), de más a menos empresas. */
export function porGrupo(empresas: EmpresaCampana[], correos: CorreoCampana[], clave: (e: EmpresaCampana) => string): FilaAcierto[] {
  const grupos = new Map<string, EmpresaCampana[]>()
  for (const e of empresas) {
    const k = clave(e) || 'Sin dato'
    grupos.set(k, [...(grupos.get(k) ?? []), e])
  }
  return [...grupos.entries()]
    .map(([k, es]) => {
      const ids = new Set(es.map(e => e.id))
      return { clave: k, empresas: es.length, embudo: embudo(es, correos.filter(c => ids.has(c.empresaId))) }
    })
    .sort((a, b) => b.empresas - a.empresas || a.clave.localeCompare(b.clave))
}
