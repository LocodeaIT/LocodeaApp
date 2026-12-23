import { describe, expect, it } from 'vitest'
import { cupoDelDia, desdeMadrid, enMadrid, enVentana, esperaDe, planificar, sumarDiasHabiles, textoPermiso } from './calendario'
import { embudo, porGrupo } from './metricas'
import { revisar } from './revisor'
import type { Campana, CorreoCampana, EmpresaCampana } from './types'
import { CANAL_EN_FRASE, REGLAS_DEFECTO, campanaVacia, empresaVacia } from './types'

const campana = (parcial: Partial<Campana> = {}): Campana => ({ ...campanaVacia(), id: 'c1', nombre: 'Prueba', enMarcha: true, ...parcial, reglas: { ...REGLAS_DEFECTO, inicio: '2027-01-11', ...(parcial.reglas ?? {}) } })
const empresa = (id: string, parcial: Partial<EmpresaCampana> = {}): EmpresaCampana => ({
  ...empresaVacia(), id, campanaId: 'c1', empresa: `Empresa ${id}`, correo: `ana@${id}.es`, creadoEl: '2027-01-01',
  fase: 'permiso', permisoCanal: 'linkedin', permisoFecha: '2027-01-08', ...parcial,
})
const correo = (id: string, empresaId: string, paso: number, parcial: Partial<CorreoCampana> = {}): CorreoCampana => ({
  id, empresaId, campanaId: 'c1', paso, diasTras: paso === 1 ? 0 : paso === 2 ? 3 : 5, asunto: 'a', cuerpo: 'b', para: '', nombrePara: '',
  estado: 'esperando', programadoPara: null, enviadoEl: null, conversacionId: '', error: '', ...parcial,
})
// lunes 11/01/2027, 9:00 en Madrid (8:00 UTC en invierno)
const LUNES = new Date('2027-01-11T08:00:00Z')

describe('hora de Madrid', () => {
  it('convierte en invierno y en verano', () => {
    expect(enMadrid(new Date('2027-01-11T08:00:00Z'))).toEqual({ fecha: '2027-01-11', minutos: 9 * 60 })
    expect(enMadrid(new Date('2027-07-05T08:00:00Z'))).toEqual({ fecha: '2027-07-05', minutos: 10 * 60 })
    expect(desdeMadrid('2027-07-05', 10 * 60).toISOString()).toBe('2027-07-05T08:00:00.000Z')
    expect(desdeMadrid('2027-01-11', 8 * 60 + 30).toISOString()).toBe('2027-01-11T07:30:00.000Z')
  })
  it('solo envía de lunes a viernes de 7:00 a 20:00', () => {
    expect(enVentana(new Date('2027-01-11T08:00:00Z'), REGLAS_DEFECTO)).toBe(true)
    expect(enVentana(new Date('2027-01-11T05:30:00Z'), REGLAS_DEFECTO)).toBe(false) // 6:30
    expect(enVentana(new Date('2027-01-11T19:00:00Z'), REGLAS_DEFECTO)).toBe(false) // 20:00
    expect(enVentana(new Date('2027-01-15T08:00:00Z'), REGLAS_DEFECTO)).toBe(true) // viernes
    expect(enVentana(new Date('2027-01-16T08:00:00Z'), REGLAS_DEFECTO)).toBe(false) // sábado
  })
})

describe('reglas de ritmo', () => {
  it('días hábiles saltan el fin de semana y los festivos', () => {
    expect(sumarDiasHabiles('2027-01-15', 1, REGLAS_DEFECTO)).toBe('2027-01-18')
    expect(sumarDiasHabiles('2027-03-22', 3, REGLAS_DEFECTO)).toBe('2027-03-29') // 25 y 26 festivos
  })
  it('la rampa sube por semanas', () => {
    expect(cupoDelDia('2027-01-11', '2027-01-11', REGLAS_DEFECTO)).toBe(10)
    expect(cupoDelDia('2027-01-18', '2027-01-11', REGLAS_DEFECTO)).toBe(20)
    expect(cupoDelDia('2027-03-01', '2027-01-11', REGLAS_DEFECTO)).toBe(40)
    expect(cupoDelDia('2027-01-04', '2027-01-11', REGLAS_DEFECTO)).toBe(0)
  })
  it('la espera es estable y está dentro del rango', () => {
    const e = esperaDe('abc', REGLAS_DEFECTO)
    expect(e).toBe(esperaDe('abc', REGLAS_DEFECTO))
    expect(e).toBeGreaterThanOrEqual(6)
    expect(e).toBeLessThanOrEqual(12)
  })
})

describe('planificar', () => {
  it('no programa nada si la campaña está en pausa o la empresa no tiene permiso', () => {
    const es = [empresa('a'), empresa('b', { permisoCanal: null, permisoFecha: null, fase: 'propuesta' })]
    const cs = [correo('a1', 'a', 1), correo('b1', 'b', 1)]
    expect(planificar(campana({ enMarcha: false }), es, cs, LUNES).horas.size).toBe(0)
    const p = planificar(campana(), es, cs, LUNES)
    expect(p.horas.has('a1')).toBe(true)
    expect(p.horas.has('b1')).toBe(false)
  })
  it('respeta la rampa: 10 primeros correos el primer día', () => {
    const es = Array.from({ length: 14 }, (_, i) => empresa(`e${i}`))
    const cs = es.map(e => correo(`${e.id}-1`, e.id, 1))
    const p = planificar(campana(), es, cs, LUNES)
    const porDia = new Map<string, number>()
    for (const h of p.horas.values()) { const f = enMadrid(new Date(h)).fecha; porDia.set(f, (porDia.get(f) ?? 0) + 1) }
    expect(porDia.get('2027-01-11')).toBe(10)
    expect(porDia.get('2027-01-12')).toBe(4)
  })
  it('espacia los correos y no sale de las franjas', () => {
    const es = Array.from({ length: 5 }, (_, i) => empresa(`e${i}`))
    const cs = es.map(e => correo(`${e.id}-1`, e.id, 1))
    const horas = [...planificar(campana(), es, cs, LUNES).horas.values()].map(h => new Date(h).getTime()).sort()
    for (let i = 1; i < horas.length; i++) expect((horas[i] - horas[i - 1]) / 60000).toBeGreaterThanOrEqual(6)
    for (const h of horas) expect(enVentana(new Date(h), REGLAS_DEFECTO)).toBe(true)
  })
  it('un solo primer correo al día por dominio', () => {
    const es = [empresa('x', { correo: 'ana@misma.es' }), empresa('y', { correo: 'luis@misma.es' })]
    const cs = [correo('x1', 'x', 1), correo('y1', 'y', 1)]
    const p = planificar(campana(), es, cs, LUNES)
    expect(enMadrid(new Date(p.horas.get('x1')!)).fecha).not.toBe(enMadrid(new Date(p.horas.get('y1')!)).fecha)
  })
  it('los seguimientos salen N días hábiles después', () => {
    const es = [empresa('a')]
    const cs = [correo('a1', 'a', 1), correo('a2', 'a', 2), correo('a3', 'a', 3)]
    const p = planificar(campana(), es, cs, LUNES)
    expect(enMadrid(new Date(p.horas.get('a1')!)).fecha).toBe('2027-01-11')
    expect(enMadrid(new Date(p.horas.get('a2')!)).fecha).toBe('2027-01-14')
    expect(enMadrid(new Date(p.horas.get('a3')!)).fecha).toBe('2027-01-21')
  })
  it('quien ya respondió no recibe nada', () => {
    const p = planificar(campana(), [empresa('a', { fase: 'respondio' })], [correo('a2', 'a', 2)], LUNES)
    expect(p.horas.size).toBe(0)
  })
})

describe('la pregunta (correo 0)', () => {
  const sinPermiso = (id: string, parcial: Partial<EmpresaCampana> = {}) =>
    empresa(id, { permisoCanal: null, permisoFecha: null, fase: 'propuesta', propuestaUrl: `https://locodea.com/p/${id}`, ...parcial })

  it('sale sin permiso si la propuesta está publicada, y nada más', () => {
    const es = [sinPermiso('a')]
    const cs = [correo('a0', 'a', 0), correo('a1', 'a', 1), correo('a2', 'a', 2)]
    const p = planificar(campana(), es, cs, LUNES)
    expect([...p.horas.keys()]).toEqual(['a0'])
  })
  it('con la propuesta en PDF también sale, aunque no haya enlace', () => {
    const p = planificar(campana(), [sinPermiso('a', { propuestaUrl: '', tienePdf: true })], [correo('a0', 'a', 0)], LUNES)
    expect(p.horas.has('a0')).toBe(true)
  })
  it('sin propuesta publicada o sin correo, no sale', () => {
    const es = [sinPermiso('a', { propuestaUrl: '' }), sinPermiso('b', { correo: '' })]
    const p = planificar(campana(), es, [correo('a0', 'a', 0), correo('b0', 'b', 0)], LUNES)
    expect(p.horas.size).toBe(0)
  })
  it('a quien ya dio permiso no se le pregunta: recibe la propuesta', () => {
    const p = planificar(campana(), [empresa('a')], [correo('a0', 'a', 0), correo('a1', 'a', 1)], LUNES)
    expect(p.cancelar).toEqual(['a0'])
    expect(p.horas.has('a1')).toBe(true)
  })
  it('va por tandas y para en el tope de la campaña', () => {
    const es = Array.from({ length: 14 }, (_, i) => sinPermiso(`e${i}`, { puntuacion: i }))
    const cs = es.map(e => correo(`${e.id}-0`, e.id, 0))
    const p = planificar(campana({ reglas: { ...REGLAS_DEFECTO, inicio: '2027-01-11', topePreguntas: 12 } }), es, cs, LUNES)
    expect(p.horas.size).toBe(12)
    const lunes = [...p.horas.entries()].filter(([, h]) => enMadrid(new Date(h)).fecha === '2027-01-11').map(([id]) => id)
    expect(lunes).toHaveLength(10)
    expect(lunes).toContain('e13-0') // primero, las de más puntuación
  })
  it('el revisor no deja enlaces ni huecos en la pregunta', () => {
    const r = revisar({ asunto: 'calidad en Quiadsa', cuerpo: 'Hola,\n\nOs he preparado algo: https://locodea.com/p/x ¿Lo veis?\n\nSi no os interesa, contestad baja.', paso: 0, empresa: 'Quiadsa' })
    expect(r.errores.some(e => e.includes('sin enlaces'))).toBe(true)
    const r1 = revisar({ asunto: 'la propuesta para Quiadsa', cuerpo: 'Hola,\n\nAquí la tenéis: https://locodea.com/p/x ¿Os encaja verla juntos?\n\nSi no, contesta baja.', paso: 1, empresa: 'Quiadsa' })
    expect(r1.errores.some(e => e.includes('enlace'))).toBe(false)
  })
})

describe('textos y métricas', () => {
  it('cuenta el permiso para el pie legal', () => {
    expect(textoPermiso(empresa('a', { permisoFecha: '2026-12-03', permisoCanal: 'linkedin' }), CANAL_EN_FRASE)).toBe('me dijiste el 3 de diciembre por LinkedIn que te lo enviara')
  })
  it('el embudo cuenta hechos, no aperturas', () => {
    const es = [empresa('a', { tipoPropuesta: 'semaforo', fechaRespuesta: '2027-01-12T10:00:00Z', fase: 'respondio' }), empresa('b', { tipoPropuesta: 'semaforo' }), empresa('c', { permisoFecha: null, permisoCanal: null, fase: 'propuesta', tipoPropuesta: 'pedidos-ia' })]
    const cs = [correo('a1', 'a', 1, { estado: 'enviado' }), correo('b1', 'b', 1, { estado: 'enviado' })]
    const e = embudo(es, cs)
    expect(e.contactadas).toBe(2)
    expect(e.tasaRespuesta).toBe(50)
    expect(e.tasaPermiso).toBeCloseTo(66.7)
    expect(porGrupo(es, cs, x => x.tipoPropuesta).at(0)?.clave).toBe('semaforo')
  })
  it('el revisor bloquea precios y pide la baja', () => {
    const r = revisar({ asunto: 'partes en Tramasa', cuerpo: 'Hola Lucía,\n\nPor 500 € os lo hacemos.', paso: 1, empresa: 'Tramasa' })
    expect(r.errores.some(e => e.includes('precio'))).toBe(true)
    expect(r.errores.some(e => e.includes('baja'))).toBe(true)
  })
})

describe('importar CSV', () => {
  it('reconoce cabeceras, separador y comillas, y salta repetidas', async () => {
    const { importarEmpresas } = await import('./importar')
    const csv = '\uFEFFEmpresa;Correo electrónico;Municipio;Empleados\n"Talleres ""Uno""";ana@uno.es;Meco;35 \nDos SL;;Daganzo;\n;sin@nombre.es;;\nYa Está;x@ya.es;;\n'
    const r = importarEmpresas(csv, [{ empresa: 'Ya está', correo: '' }])
    expect(r.nuevas.map(n => n.empresa)).toEqual(['Talleres "Uno"', 'Dos SL'])
    expect(r.nuevas[0].empleados).toBe(35)
    expect(r.repetidas).toBe(1)
    expect(r.sinNombre).toBe(1)
  })
})

describe('correos sin terminar', () => {
  it('no programa un correo con un hueco por rellenar ni los que van detrás', () => {
    const cs = [correo('a1', 'a', 1, { cuerpo: 'Te dejo la propuesta: {{propuesta}}' }), correo('a2', 'a', 2)]
    const p = planificar(campana(), [empresa('a')], cs, LUNES)
    expect(p.horas.size).toBe(0)
    expect(p.sinHueco).toEqual(['a1'])
  })
})

describe('revisor: falsos avisos', () => {
  const cuerpo = 'Hola,\n\nHe visto que fabricáis cajas de engranajes desde 1914 en Getafe. Os he preparado una propuesta con programas a vuestra medida para el montaje y las entregas.\n\n¿Os la mando?'
  it('el nombre de la empresa en mayúsculas y un año no son errores; un precio sí', () => {
    const r = revisar({ asunto: 'montaje y entregas en CICAR', cuerpo, paso: 0, empresa: 'CICAR' })
    expect(r.errores.join(' ')).not.toMatch(/mayúsculas|precio/)
    expect(revisar({ asunto: 'OFERTA para CICAR', cuerpo, paso: 0, empresa: 'CICAR' }).errores.join(' ')).toMatch(/mayúsculas/)
    expect(revisar({ asunto: 'montaje', cuerpo: cuerpo.replace('desde 1914', 'desde 1.914'), paso: 0, empresa: 'CICAR' }).errores.join(' ')).toMatch(/precio/)
  })
})
