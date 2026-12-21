/**
 * Reparto de los gastos entre los socios. Por defecto cada gasto se paga
 * 51 % Jesús, 24,5 % Alejandro y 24,5 % Marco. Un gasto puede llevar una parte
 * «a cargo de» un miembro, que la paga él solo: la licencia de Juan Ángel
 * (7,28 € al mes) dentro de la factura de Microsoft 365. Sin importe, es todo
 * el gasto. Lo que queda se reparte entre los socios.
 *
 * Los socios se reconocen por el nombre o por el correo, para que sirva con
 * los datos reales y con los de la demostración.
 */
import type { Miembro } from '../domain/types'
import type { Gasto } from './types'

export const REPARTO_SOCIOS: { clave: string; nombre: string; porcentaje: number }[] = [
  { clave: 'jesus', nombre: 'Jesús', porcentaje: 51 },
  { clave: 'alejandro', nombre: 'Alejandro', porcentaje: 24.5 },
  { clave: 'marco', nombre: 'Marco', porcentaje: 24.5 },
]

const limpio = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Miembro que corresponde a cada socio del reparto (null si no está dado de alta). */
export function sociosDelReparto(miembros: Miembro[]): { miembroId: string | null; nombre: string; porcentaje: number }[] {
  return REPARTO_SOCIOS.map(s => {
    const m = miembros.find(x => limpio(x.nombre).split(/\s+/)[0] === s.clave)
      ?? miembros.find(x => limpio(x.email).split(/[@.]/)[0] === s.clave)
    return { miembroId: m?.id ?? null, nombre: m?.nombre ?? s.nombre, porcentaje: s.porcentaje }
  })
}

const redondear = (n: number) => Math.round(n * 100) / 100

/**
 * Cuánto le toca a cada uno de un gasto. Los céntimos que sobran del redondeo
 * van al primero (Jesús), para que la suma dé siempre el total.
 */
export function repartirGasto(g: Pick<Gasto, 'total' | 'aCargoDeId' | 'importeACargo'>, miembros: Miembro[]): { miembroId: string | null; nombre: string; importe: number; porcentaje: number }[] {
  const partes: { miembroId: string | null; nombre: string; importe: number; porcentaje: number }[] = []
  let resto = redondear(g.total)
  if (g.aCargoDeId) {
    const m = miembros.find(x => x.id === g.aCargoDeId)
    const suyo = redondear(Math.min(g.total, g.importeACargo && g.importeACargo > 0 ? g.importeACargo : g.total))
    partes.push({ miembroId: g.aCargoDeId, nombre: m?.nombre ?? 'Miembro', importe: suyo, porcentaje: g.total ? redondear(suyo / g.total * 100) : 100 })
    resto = redondear(g.total - suyo)
  }
  if (resto === 0 && partes.length) return partes
  const socios = sociosDelReparto(miembros).map(s => ({ ...s, importe: redondear(resto * s.porcentaje / 100) }))
  const sobra = redondear(resto - socios.reduce((s, p) => s + p.importe, 0))
  if (sobra && socios.length) socios[0].importe = redondear(socios[0].importe + sobra)
  // si quien tiene su parte es además socio, se suma en su fila
  for (const s of socios) {
    const ya = partes.find(p => p.miembroId && p.miembroId === s.miembroId)
    if (ya) ya.importe = redondear(ya.importe + s.importe)
    else partes.push(s)
  }
  return partes
}

/** Suma por persona de una lista de gastos, de mayor a menor. */
export function repartoTotal(gastos: Pick<Gasto, 'total' | 'aCargoDeId' | 'importeACargo'>[], miembros: Miembro[]): { miembroId: string | null; nombre: string; importe: number }[] {
  const suma = new Map<string, { miembroId: string | null; nombre: string; importe: number }>()
  for (const s of sociosDelReparto(miembros)) suma.set(s.miembroId ?? s.nombre, { miembroId: s.miembroId, nombre: s.nombre, importe: 0 })
  for (const g of gastos) {
    for (const p of repartirGasto(g, miembros)) {
      const clave = p.miembroId ?? p.nombre
      const actual = suma.get(clave) ?? { miembroId: p.miembroId, nombre: p.nombre, importe: 0 }
      actual.importe = redondear(actual.importe + p.importe)
      suma.set(clave, actual)
    }
  }
  return [...suma.values()].sort((a, b) => b.importe - a.importe)
}
