/**
 * Calendario de envío de Marketing: decide a qué hora sale cada correo para
 * que el buzón no parezca un robot y no nos bloqueen. Es puro (sin Dataverse)
 * y tiene pruebas en calendario.test.ts. Son las reglas de cartero:
 *
 *  - Solo días y franjas de la campaña (por defecto lunes a viernes de 7:00 a
 *    20:00, hora de Madrid), nunca en festivos.
 *  - Rampa: 5 correos al día la primera semana, 10, 20 y luego el tope.
 *  - Entre dos correos, de 8 a 15 minutos (el reparto sale del id del correo,
 *    así que el mismo cálculo da siempre lo mismo).
 *  - Un solo primer correo al día por dominio (dos personas de la misma
 *    empresa nunca reciben el primero el mismo día).
 *  - El correo 2 sale N días hábiles después del 1, y el 3 después del 2.
 *  - Tope de preguntas por campaña (50 por defecto).
 *
 * En una campaña en marcha programa dos cosas: la pregunta (correo 0) de las
 * empresas con la propuesta publicada y sin permiso, y la secuencia (1 a 3) de
 * las que ya tienen permiso. Primero van las que tienen permiso; luego las
 * preguntas, de más a menos puntuación. A quien ya dio permiso no se le
 * pregunta: su pregunta se cancela. Lo que ya está programado o enviado ocupa
 * su hueco. Tras un «sí» a la pregunta, la secuencia la programa Power
 * Automate (scripts/marketing-flujos.mjs).
 */
import type { Campana, CorreoCampana, EmpresaCampana, ReglasEnvio } from './types'
import { FASES_CERRADAS } from './types'

const ZONA = 'Europe/Madrid'
const MIN_DIA = 24 * 60

// ─────────────────────────────────────────────── hora de Madrid

const formato = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

/** Fecha (YYYY-MM-DD) y minuto del día en Madrid de un instante. */
export function enMadrid(d: Date): { fecha: string; minutos: number } {
  const p = Object.fromEntries(formato.formatToParts(d).map(x => [x.type, x.value]))
  return { fecha: `${p.year}-${p.month}-${p.day}`, minutos: Number(p.hour) * 60 + Number(p.minute) }
}

/** Instante UTC de una fecha y minuto de Madrid (tiene en cuenta el horario de verano). */
export function desdeMadrid(fecha: string, minutos: number): Date {
  const base = Date.UTC(Number(fecha.slice(0, 4)), Number(fecha.slice(5, 7)) - 1, Number(fecha.slice(8, 10)), 0, minutos)
  let t = base
  for (let i = 0; i < 3; i++) {
    const m = enMadrid(new Date(t))
    const vista = Date.UTC(Number(m.fecha.slice(0, 4)), Number(m.fecha.slice(5, 7)) - 1, Number(m.fecha.slice(8, 10)), 0, m.minutos)
    t += base - vista
  }
  return new Date(t)
}

export function sumarDiasNaturales(fecha: string, n: number): string {
  const d = new Date(`${fecha}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** 1 = lunes … 7 = domingo. */
export function diaSemana(fecha: string): number {
  const d = new Date(`${fecha}T12:00:00Z`).getUTCDay()
  return d === 0 ? 7 : d
}

const aMinutos = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))

export function ventanasEnMinutos(reglas: ReglasEnvio): [number, number][] {
  return reglas.ventanas
    .map(v => v.split('-').map(s => s.trim()))
    .filter(v => v.length === 2 && /^\d\d:\d\d$/.test(v[0]) && /^\d\d:\d\d$/.test(v[1]))
    .map(([a, b]) => [aMinutos(a), aMinutos(b)] as [number, number])
    .sort((x, y) => x[0] - y[0])
}

export function esDiaDeEnvio(fecha: string, reglas: ReglasEnvio): boolean {
  return reglas.dias.includes(diaSemana(fecha)) && !reglas.festivos.includes(fecha)
}

/** Avanza n días de envío (días hábiles de la campaña) desde una fecha. */
export function sumarDiasHabiles(fecha: string, n: number, reglas: ReglasEnvio): string {
  let f = fecha
  let quedan = n
  for (let guarda = 0; quedan > 0 && guarda < 400; guarda++) {
    f = sumarDiasNaturales(f, 1)
    if (esDiaDeEnvio(f, reglas)) quedan--
  }
  return f
}

/** Correos que caben ese día según la rampa semanal. */
export function cupoDelDia(fecha: string, inicio: string, reglas: ReglasEnvio): number {
  if (fecha < inicio) return 0
  const semanas = Math.floor((Date.parse(fecha) - Date.parse(inicio)) / (7 * 864e5))
  const rampa = reglas.rampa.length ? reglas.rampa : [reglas.porDia]
  return Math.min(reglas.porDia, rampa[Math.min(semanas, rampa.length - 1)] ?? reglas.porDia)
}

/** Minutos de espera estables para un correo, entre el mínimo y el máximo. */
export function esperaDe(id: string, reglas: ReglasEnvio): number {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  const rango = Math.max(0, reglas.esperaMax - reglas.esperaMin)
  return reglas.esperaMin + (rango ? h % (rango + 1) : 0)
}

export function dominioDe(correo: string): string {
  return correo.split('@')[1]?.trim().toLowerCase() ?? ''
}

/** ¿Está este instante dentro de una franja de envío? (lo comprueba también Power Automate). */
export function enVentana(d: Date, reglas: ReglasEnvio): boolean {
  const m = enMadrid(d)
  return esDiaDeEnvio(m.fecha, reglas) && ventanasEnMinutos(reglas).some(([a, b]) => m.minutos >= a && m.minutos < b)
}

// ─────────────────────────────────────────────── planificación

interface Dia { usados: number; ultimo: number | null; dominios: Set<string> }

export interface Planificacion {
  /** correoId → instante UTC (ISO) */
  horas: Map<string, string>
  /** Correos que no han encontrado hueco en el horizonte (por ejemplo, sin franjas). */
  sinHueco: string[]
  /** Preguntas que ya no hacen falta: la empresa dio permiso por otro canal. */
  cancelar: string[]
}

/** Un correo con un hueco por rellenar ({{propuesta}}, {{maqueta}}…) no está listo para salir. */
export const correoListo = (c: Pick<CorreoCampana, 'asunto' | 'cuerpo'>): boolean => !!c.asunto.trim() && !!c.cuerpo.trim() && !/\{\{?\w+\}?\}/.test(c.asunto + c.cuerpo)

export function puedeRecibir(e: EmpresaCampana): boolean {
  return !!e.permisoCanal && !!e.permisoFecha && !!e.correo && !FASES_CERRADAS.includes(e.fase)
}

/** La propuesta está lista si hay un PDF guardado (se adjunta) o un enlace publicado. */
export const tienePropuesta = (e: Pick<EmpresaCampana, 'propuestaUrl' | 'tienePdf'>): boolean => e.tienePdf || !!e.propuestaUrl.trim()

/** Lo que le falta a una empresa para que salga la pregunta (vacío = lista). */
export function faltaPara(e: EmpresaCampana, correos: CorreoCampana[]): string[] {
  const f: string[] = []
  if (!tienePropuesta(e)) f.push('la propuesta')
  if (!e.correo.trim()) f.push('el correo de la persona')
  if (!e.permisoFecha && !correos.some(c => c.empresaId === e.id && c.paso === 0)) f.push('la pregunta escrita')
  return f
}

/** A quien se le puede mandar la pregunta: propuesta lista (PDF o enlace), correo y sin permiso todavía. */
export function puedePreguntar(e: EmpresaCampana): boolean {
  return e.fase === 'propuesta' && !e.permisoFecha && !!e.correo && tienePropuesta(e)
}

/**
 * Da hora a los correos «esperando permiso» de las empresas que ya tienen
 * permiso, en una campaña en marcha. No toca los que ya tienen hora.
 */
export function planificar(campana: Campana, empresas: EmpresaCampana[], correos: CorreoCampana[], ahora: Date, horizonteDias = 120): Planificacion {
  const reglas = campana.reglas
  const horas = new Map<string, string>()
  const sinHueco: string[] = []
  const cancelar: string[] = []
  if (!campana.enMarcha) return { horas, sinHueco, cancelar }

  const hoyMadrid = enMadrid(ahora)
  const inicio = reglas.inicio ?? hoyMadrid.fecha
  const ventanas = ventanasEnMinutos(reglas)
  const dias = new Map<string, Dia>()
  const dia = (f: string): Dia => {
    let d = dias.get(f)
    if (!d) { d = { usados: 0, ultimo: null, dominios: new Set() }; dias.set(f, d) }
    return d
  }
  const ocupar = (instante: Date, primero: boolean, dominio: string) => {
    const m = enMadrid(instante)
    const d = dia(m.fecha)
    d.usados++
    d.ultimo = Math.max(d.ultimo ?? 0, m.minutos)
    if (primero && dominio) d.dominios.add(dominio)
  }

  const deCampana = correos.filter(c => c.campanaId === campana.id || (!c.campanaId && empresas.some(e => e.id === c.empresaId && e.campanaId === campana.id)))
  const porEmpresa = new Map<string, CorreoCampana[]>()
  for (const c of deCampana) porEmpresa.set(c.empresaId, [...(porEmpresa.get(c.empresaId) ?? []), c])
  const empresaDe = new Map(empresas.map(e => [e.id, e]))

  // lo que ya tiene hora ocupa su hueco
  for (const c of deCampana) {
    const cuando = c.enviadoEl ?? c.programadoPara
    if (!cuando || c.estado === 'cancelado' || c.estado === 'esperando') continue
    ocupar(new Date(cuando), c.paso <= 1, dominioDe(c.para || empresaDe.get(c.empresaId)?.correo || ''))
  }
  let preguntas = deCampana.filter(c => c.paso === 0 && c.estado !== 'cancelado' && c.estado !== 'esperando').length

  /** Primer hueco libre a partir de una fecha (y, si es hoy, de ahora). */
  const hueco = (desde: string, id: string, primero: boolean, dominio: string): Date | null => {
    let f = desde < hoyMadrid.fecha ? hoyMadrid.fecha : desde
    for (let i = 0; i < horizonteDias; i++, f = sumarDiasNaturales(f, 1)) {
      if (!esDiaDeEnvio(f, reglas)) continue
      const d = dia(f)
      if (d.usados >= cupoDelDia(f, inicio, reglas)) continue
      if (primero && dominio && d.dominios.has(dominio)) continue
      let minimo = d.ultimo === null ? 0 : d.ultimo + esperaDe(id, reglas)
      if (f === hoyMadrid.fecha) minimo = Math.max(minimo, hoyMadrid.minutos + 5)
      const franja = ventanas.find(([, b]) => b > minimo)
      if (!franja) continue
      const minuto = Math.max(minimo, franja[0])
      if (minuto >= MIN_DIA) continue
      return desdeMadrid(f, minuto)
    }
    return null
  }

  const conPermiso = empresas
    .filter(e => e.campanaId === campana.id && puedeRecibir(e))
    .sort((a, b) => (a.permisoFecha ?? '').localeCompare(b.permisoFecha ?? '') || a.empresa.localeCompare(b.empresa))

  for (const e of conPermiso) {
    // ya dijo que sí: la pregunta sobra
    for (const c of porEmpresa.get(e.id) ?? []) if (c.paso === 0 && c.estado === 'esperando') cancelar.push(c.id)
    const secuencia = (porEmpresa.get(e.id) ?? []).filter(c => c.estado !== 'cancelado' && c.paso >= 1).sort((a, b) => a.paso - b.paso)
    let anterior: string | null = null // fecha de Madrid del correo anterior
    for (const c of secuencia) {
      const yaTiene = c.enviadoEl ?? c.programadoPara ?? horas.get(c.id) ?? null
      if (c.estado !== 'esperando' || yaTiene) {
        if (yaTiene) anterior = enMadrid(new Date(yaTiene)).fecha
        continue
      }
      if (!correoListo(c)) { sinHueco.push(c.id); break }
      const dominio = dominioDe(c.para || e.correo)
      const desde = anterior ? sumarDiasHabiles(anterior, Math.max(1, c.diasTras), reglas) : hoyMadrid.fecha
      const instante = hueco(desde, c.id, c.paso === 1, dominio)
      if (!instante) { sinHueco.push(c.id); break }
      horas.set(c.id, instante.toISOString())
      ocupar(instante, c.paso === 1, dominio)
      anterior = enMadrid(instante).fecha
    }
  }

  // la pregunta, por tandas: lo que deja libre la rampa, hasta el tope de la campaña
  const aPreguntar = empresas
    .filter(e => e.campanaId === campana.id && puedePreguntar(e))
    .sort((a, b) => (b.puntuacion ?? 0) - (a.puntuacion ?? 0) || a.empresa.localeCompare(b.empresa))
  for (const e of aPreguntar) {
    const c = (porEmpresa.get(e.id) ?? []).find(x => x.paso === 0 && x.estado === 'esperando' && !x.programadoPara)
    if (!c) continue
    if (preguntas >= (reglas.topePreguntas ?? 200)) break
    if (!correoListo(c)) { sinHueco.push(c.id); continue }
    const dominio = dominioDe(c.para || e.correo)
    const instante = hueco(hoyMadrid.fecha, c.id, true, dominio)
    if (!instante) { sinHueco.push(c.id); continue }
    horas.set(c.id, instante.toISOString())
    ocupar(instante, true, dominio)
    preguntas++
  }
  return { horas, sinHueco, cancelar }
}

/** Texto del permiso para el pie legal: «me dijiste el 3 de diciembre por LinkedIn que te lo enviara». */
export function textoPermiso(e: EmpresaCampana, canalEnFrase: Record<string, string>): string {
  if (!e.permisoFecha || !e.permisoCanal) return ''
  const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
  const f = e.permisoFecha
  if (e.permisoCanal === 'cliente') return 'trabajamos juntos y es un servicio parecido a lo que ya hacemos para vosotros'
  if (e.permisoCanal === 'nosEscribio') return `nos escribiste el ${Number(f.slice(8, 10))} de ${meses.at(Number(f.slice(5, 7)) - 1)}`
  return `me dijiste el ${Number(f.slice(8, 10))} de ${meses.at(Number(f.slice(5, 7)) - 1)} ${canalEnFrase[e.permisoCanal]} que te lo enviara`
}
