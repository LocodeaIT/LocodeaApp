/**
 * Botón «Actualizar» del Radar. La app no puede leer LinkedIn: deja una petición
 * en la fila «estado» de loc_radar y `scripts/radar-vigilante.mjs`, que corre en
 * el ordenador de Jesús, la recoge, hace la lectura y va apuntando el progreso.
 */
import type { Actualizacion } from './types'

const MIN = 60_000
/** LinkedIn deja de enseñar perfiles durante horas si se le pide mucho seguido. Mismo valor que en radar-vigilante.mjs. */
export const HORAS_ENTRE_LECTURAS = 12
/** El vigilante mira cada minuto: si pasa este tiempo, es que el ordenador no está. */
const SIN_RESPUESTA = 3 * MIN
/** El progreso se apunta cada pocos segundos: si se para tanto, la lectura se ha cortado. */
const CORTADA = 5 * MIN

export interface VistaActualizacion {
  /** Hay una petición viva: la pantalla sigue mirando cómo va. */
  activa: boolean
  puedePedir: boolean
  /** Por qué no se puede pedir. */
  motivo: string
  texto: string
  tono: 'normal' | 'aviso'
  /** De 0 a 100; null si aún no se sabe. */
  pct: number | null
}

const nada: VistaActualizacion = { activa: false, puedePedir: true, motivo: '', texto: '', tono: 'normal', pct: null }

export function vistaActualizacion(a: Actualizacion | null, fechaLectura: string | null, ahora = Date.now()): VistaActualizacion {
  const desde = (f: string | undefined) => (f ? ahora - new Date(f).getTime() : Infinity)
  if (a?.estado === 'pedida') {
    const tarda = desde(a.pedidaEl) > SIN_RESPUESTA
    return {
      activa: true, puedePedir: false, motivo: 'Ya hay una actualización pedida', pct: null, tono: tarda ? 'aviso' : 'normal',
      texto: tarda ? 'El ordenador de Jesús no responde. La actualización empezará sola en cuanto esté encendido y con la sesión iniciada.' : 'Actualización pedida. Empieza en menos de un minuto.',
    }
  }
  if (a?.estado === 'leyendo' && desde(a.cambiadoEl) <= CORTADA) {
    return {
      activa: true, puedePedir: false, motivo: 'Ya hay una actualización en marcha', tono: 'normal',
      texto: `${a.fase || 'Preparando'}${a.total ? `: ${a.hecho ?? 0} de ${a.total}` : ''}. Tarda unos 15 minutos; puedes seguir usando la app.`,
      pct: a.total ? Math.min(100, Math.round(((a.hecho ?? 0) / a.total) * 100)) : null,
    }
  }
  const fallo = a?.estado === 'leyendo' ? 'La última actualización se cortó a medias. Puedes volver a pedirla.'
    : a?.estado === 'error' ? `La última actualización falló: ${a.error || 'error desconocido'}. Siguen los datos anteriores.` : ''
  const espera = HORAS_ENTRE_LECTURAS * 60 * MIN - desde(fechaLectura ?? undefined)
  if (espera > 0) {
    const h = Math.ceil(espera / (60 * MIN))
    return { ...nada, puedePedir: false, motivo: `Acaba de actualizarse. Se podrá repetir en ${h === 1 ? '1 hora' : `${h} horas`}, para que LinkedIn no bloquee la lectura.` }
  }
  return fallo ? { ...nada, texto: fallo, tono: 'aviso' } : nada
}
