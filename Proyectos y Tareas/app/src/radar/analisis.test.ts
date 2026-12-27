import { describe, expect, it } from 'vitest'
import { FILTROS, creadores, enlaceLinkedin, filtrar, formatoContenido, mediana, patrones, piezaDeIdea } from './analisis'
import { haceDias } from './comunes'
import { lecturaDemo } from './demo'

const l = lecturaDemo()

describe('filtros del radar', () => {
  it('ordena por puntuación y cuenta el periodo desde la lectura, no desde hoy', () => {
    const vieja = { ...l, fecha: '2026-01-15T10:00:00Z', publicaciones: [{ ...l.publicaciones[0], fecha: '2026-01-10T10:00:00Z' }, { ...l.publicaciones[1], fecha: '2026-01-02T10:00:00Z' }] }
    expect(filtrar(vieja, { ...FILTROS, dias: 7 }, {}).map(p => p.id)).toEqual(['demo-1'])
    expect(filtrar(vieja, FILTROS, {})).toHaveLength(2)
    const puntos = filtrar(l, FILTROS, {}).map(p => p.puntos)
    expect(puntos).toEqual([...puntos].sort((a, b) => b - a))
  })
  it('busca sin tildes y filtra las guardadas', () => {
    expect(filtrar(l, { ...FILTROS, texto: 'demostracion' }, {}).length).toBe(l.publicaciones.length)
    expect(filtrar(l, { ...FILTROS, guardadas: true }, { 'post:demo-3': { filaId: 'x', guardada: true } }).map(p => p.id)).toEqual(['demo-3'])
  })
  it('sin múltiplo va al final al ordenar por múltiplo', () => {
    expect(filtrar(l, { ...FILTROS, orden: 'multiplo' }, {}).at(-1)?.multiplo).toBeNull()
  })
})

describe('patrones y creadores', () => {
  it('no saca conclusiones de grupos con menos de cinco publicaciones', () => {
    const r = patrones({ ...l, publicaciones: l.publicaciones.slice(0, 4) })
    expect(r.graficos.every(g => g.grupos.length === 0)).toBe(true)
  })
  it('ordena cada gráfico de mayor a menor', () => {
    for (const g of patrones(l).graficos) expect(g.grupos.map(x => x.valor)).toEqual(g.grupos.map(x => x.valor).sort((a, b) => b - a))
  })
  it('junta las publicaciones de cada autor', () => {
    const c = creadores(l.publicaciones)
    expect(c.reduce((s, x) => s + x.n, 0)).toBe(l.publicaciones.length)
    expect(c[0].mejor.id).toBe('demo-1')
  })
  it('mediana', () => { expect(mediana([3, 1, 2])).toBe(2); expect(mediana([1, 2, 3, 4])).toBe(2.5); expect(mediana([])).toBe(0) })
})

describe('paso a Contenido', () => {
  it('reconoce el formato por lo primero que se nombra', () => {
    expect(formatoContenido('Vídeo vertical animado (30 s) o carrusel')).toBe('corto')
    expect(formatoContenido('Carrusel antes y después (5 páginas)')).toBe('carrusel')
    expect(formatoContenido('Imagen única')).toBe('post')
  })
  it('lleva gancho, estructura, nota y referencias', () => {
    const p = piezaDeIdea(l.ideas[0], ' Grabar en enero ')
    expect(p.notas).toContain(`GANCHO: ${l.ideas[0].gancho}`)
    expect(p.estado).toBe('idea')
    expect(piezaDeIdea(l.ideas[0], '', 'borrador').estado).toBe('guion')
    expect(p.notas).toContain('1. Gancho')
    expect(p.notas).toContain('NOTA: Grabar en enero')
    expect(p.notas).toContain('https://www.linkedin.com/')
  })
  it('solo abre enlaces de LinkedIn', () => {
    expect(enlaceLinkedin('https://es.linkedin.com/in/x')).toBeTruthy()
    expect(enlaceLinkedin('javascript:alert(1)')).toBeUndefined()
    expect(enlaceLinkedin('https://linkedin.com.malo.com/')).toBeUndefined()
  })
  it('fecha relativa', () => {
    const t = Date.parse('2026-12-27T10:00:00Z')
    expect(haceDias('2026-12-19T09:55:00Z', t)).toBe('hace 8 días')
    expect(haceDias('2026-12-27T07:00:00Z', t)).toBe('hace 3 h')
  })
})
