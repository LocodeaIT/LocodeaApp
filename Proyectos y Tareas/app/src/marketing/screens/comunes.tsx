import type { ReactNode } from 'react'
import type { EstadoCorreo, Fase } from '../types'
import { AYUDA_FASE, ETIQUETA_ESTADO_CORREO, ETIQUETA_FASE } from '../types'

const TONO_FASE: Record<Fase, string> = {
  cargada: 'contorno', investigada: 'contorno', propuesta: 'acento', permiso: 'morado', secuencia: 'aviso',
  respondio: 'ok', reunion: 'ok', cliente: 'ok', noInteresa: '', noContactar: 'error',
}

export function ChipFase({ fase }: { fase: Fase }) {
  return <span className={`chip pequeno punto ${TONO_FASE[fase]}`} title={AYUDA_FASE[fase]}>{ETIQUETA_FASE[fase]}</span>
}

const TONO_CORREO: Record<EstadoCorreo, string> = { esperando: 'contorno', programado: 'aviso', borrador: 'acento', enviado: 'ok', cancelado: '', error: 'error' }

export function ChipCorreo({ estado }: { estado: EstadoCorreo }) {
  return <span className={`chip pequeno ${TONO_CORREO[estado]}`}>{ETIQUETA_ESTADO_CORREO[estado]}</span>
}

export function Kpi({ icono, etiqueta, valor, pie, destacado }: { icono: ReactNode; etiqueta: string; valor: string; pie: string; destacado?: boolean }) {
  return (
    <div className={`tarjeta mk-kpi ${destacado ? 'destacado' : ''}`}>
      <span className="mk-kpi-etiqueta"><i>{icono}</i>{etiqueta}</span>
      <span className="mk-kpi-valor">{valor}</span>
      <span className="mk-kpi-pie">{pie}</span>
    </div>
  )
}

export const porcentaje = (v: number | null) => (v === null ? '—' : `${String(v).replace('.', ',')} %`)

export function fechaHoraCorta(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

/** Copiar al portapapeles con aviso; en Power Apps el portapapeles puede no estar permitido. */
export async function copiar(texto: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(texto); return true } catch { return false }
}
