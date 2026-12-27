import { describe, expect, it } from 'vitest'
import { comoLlega, conPie, conPiePregunta, grupoDe, siSePulsa } from './preparados'
import { enMadrid } from './calendario'
import type { Campana, CorreoCampana, EmpresaCampana } from './types'
import { REGLAS_DEFECTO, campanaVacia, empresaVacia } from './types'

const campana: Campana = { ...campanaVacia(), id: 'c1', nombre: 'Prueba', enMarcha: false, reglas: { ...REGLAS_DEFECTO, topePreguntas: 400 } }
const empresa = (id: string, p: Partial<EmpresaCampana> = {}): EmpresaCampana => ({ ...empresaVacia(), id, campanaId: 'c1', empresa: `Empresa ${id}`, correo: `info@${id}.es`, fase: 'propuesta', tienePdf: true, creadoEl: '2026-12-23', ...p })
const correo = (id: string, empresaId: string, paso: number, p: Partial<CorreoCampana> = {}): CorreoCampana => ({
  id, empresaId, campanaId: 'c1', paso, diasTras: 0, asunto: 'Propuesta', cuerpo: 'Hola:\n\nSomos locodea.', para: '', nombrePara: '', estado: 'esperando', programadoPara: null, enviadoEl: null, conversacionId: '', error: '', ...p,
})
// domingo 27/12/2026, 19:00 en Madrid
const DOMINGO = new Date('2026-12-27T18:00:00Z')

describe('si se pulsa «Poner en marcha»', () => {
  const es = Array.from({ length: 142 }, (_, i) => empresa(`e${i}`))
  const cs = es.flatMap(e => [0, 1, 2, 3].map(p => correo(`${e.id}-${p}`, e.id, p)))
  const s = siSePulsa(campana, es, cs, DOMINGO)

  it('cuenta solo la pregunta de cada empresa, aunque la campaña esté en pausa', () => {
    expect(s.total).toBe(142)
    expect([...s.horas.keys()].every(id => id.endsWith('-0'))).toBe(true)
    expect(campana.enMarcha).toBe(false)
  })
  it('empieza el siguiente día de envío, con la tanda pequeña de la primera semana', () => {
    expect(enMadrid(new Date(s.primera!))).toEqual({ fecha: '2026-12-28', minutos: 7 * 60 })
    expect(s.primerDia).toBe(10)
  })
  it('no cae en fin de semana ni en festivo', () => {
    for (const h of s.horas.values()) {
      const { fecha } = enMadrid(new Date(h))
      expect(REGLAS_DEFECTO.festivos).not.toContain(fecha)
      expect([0, 6]).not.toContain(new Date(`${fecha}T12:00:00Z`).getUTCDay())
    }
  })
  it('sin nada listo no hay fechas', () => {
    expect(siSePulsa(campana, [empresa('a', { correo: '' })], [correo('a0', 'a', 0)], DOMINGO)).toMatchObject({ total: 0, primera: null, ultima: null, primerDia: 0 })
  })
})

describe('cómo le llega', () => {
  it('la pregunta lleva la firma y cómo darse de baja, una sola vez', () => {
    const t = comoLlega(correo('a0', 'a', 0), empresa('a'), 'Jesús Alonso')
    expect(t).toContain('Jesús Alonso')
    expect(t.match(/contestad «baja»/g)).toHaveLength(1)
    expect(conPiePregunta(t, 'Jesús Alonso')).toBe(t)
  })
  it('la propuesta enseña el pie legal aunque aún no haya contestado, y al guardarla sin permiso no se añade', () => {
    expect(comoLlega(correo('a1', 'a', 1), empresa('a'), '')).toContain('porque nos contestaste que querías verla')
    expect(conPie('Texto', empresa('a'))).toBe('Texto')
    expect(conPie('Texto', empresa('a', { permisoCanal: 'linkedin', permisoFecha: '2026-12-03' }))).toContain('me dijiste el 3 de diciembre por LinkedIn')
  })
})

describe('en qué lista va cada empresa', () => {
  it('separa las listas, las que les falta algo y las que ya salieron', () => {
    expect(grupoDe(empresa('a'), [correo('a0', 'a', 0)])).toBe('listos')
    expect(grupoDe(empresa('a', { correo: '' }), [correo('a0', 'a', 0)])).toBe('faltan')
    expect(grupoDe(empresa('a'), [correo('a0', 'a', 0, { estado: 'borrador', enviadoEl: '2026-12-28T08:00:00Z' })])).toBe('salieron')
    expect(grupoDe(empresa('a', { fase: 'noContactar' }), [correo('a0', 'a', 0)])).toBeNull()
    expect(grupoDe(empresa('a', { fase: 'cargada' }), [])).toBeNull()
  })
})
