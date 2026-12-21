import { describe, expect, it } from 'vitest'
import { repartirGasto, repartoTotal } from './reparto'
import type { Miembro } from '../domain/types'

const m = (id: string, nombre: string, email: string): Miembro => ({ id, nombre, email, iniciales: '', color: '', rol: 'socio', activo: true })
const MIEMBROS = [m('j', 'Jesús Alonso', 'jesus.alonso@locodea.com'), m('a', 'Alejandro', 'alejandro@locodea.com'), m('mr', 'Marco', 'marco@locodea.com'), m('ja', 'Juan Ángel', 'juanangel@locodea.com')]

describe('reparto de gastos', () => {
  it('reparte 51 / 24,5 / 24,5 entre los socios', () => {
    const r = repartirGasto({ total: 100, aCargoDeId: null }, MIEMBROS)
    expect(r.map(p => [p.miembroId, p.importe])).toEqual([['j', 51], ['a', 24.5], ['mr', 24.5]])
  })

  it('los céntimos del redondeo van a Jesús y la suma cuadra', () => {
    const r = repartirGasto({ total: 10.01, aCargoDeId: null }, MIEMBROS)
    expect(r.reduce((s, p) => s + p.importe, 0)).toBeCloseTo(10.01, 2)
    expect(r[1].importe).toBe(2.45)
  })

  it('un gasto a cargo de alguien lo paga él entero', () => {
    const r = repartirGasto({ total: 7.28, aCargoDeId: 'ja' }, MIEMBROS)
    expect(r).toEqual([{ miembroId: 'ja', nombre: 'Juan Ángel', importe: 7.28, porcentaje: 100 }])
  })

  it('una parte a cargo de Juan Ángel y el resto entre los socios', () => {
    const r = repartirGasto({ total: 60.35, aCargoDeId: 'ja', importeACargo: 7.28 }, MIEMBROS)
    expect(r.map(p => [p.miembroId, p.importe])).toEqual([['ja', 7.28], ['j', 27.07], ['a', 13], ['mr', 13]])
    expect(r.reduce((s, p) => s + p.importe, 0)).toBeCloseTo(60.35, 2)
  })

  it('suma por persona', () => {
    const r = repartoTotal([{ total: 200, aCargoDeId: null }, { total: 7.28, aCargoDeId: 'ja' }], MIEMBROS)
    expect(Object.fromEntries(r.map(p => [p.miembroId, p.importe]))).toEqual({ j: 102, a: 49, mr: 49, ja: 7.28 })
  })
})
