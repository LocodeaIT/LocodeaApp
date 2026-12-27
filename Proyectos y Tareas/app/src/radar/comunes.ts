/** Formatos de números y fechas del Radar. */
export const num = (n: number | null | undefined, decimales = 0) =>
  (n === null || n === undefined || Number.isNaN(n) ? '–' : n.toLocaleString('es-ES', { maximumFractionDigits: decimales, useGrouping: 'always' }))

export const compacto = (n: number | null | undefined) =>
  (n === null || n === undefined ? '–' : n >= 1e6 ? `${num(n / 1e6, 1)} M` : n >= 1e4 ? `${num(n / 1e3)} k` : n >= 1e3 ? `${num(n / 1e3, 1)} k` : num(n))

export function haceDias(fecha: string, ahora = Date.now()): string {
  const d = (ahora - new Date(fecha).getTime()) / 864e5
  if (d < 1 / 24) return 'hace un momento'
  if (d < 1) return `hace ${Math.round(d * 24)} h`
  return Math.round(d) <= 1 ? 'hace 1 día' : `hace ${Math.round(d)} días`
}
