import { describe, expect, it } from 'vitest'
import { enHorario, estadoLinkedin, revisarLinkedin, tocaSeguimiento } from './linkedin'
import { empresaVacia } from './types'

const bueno = 'Hola Pablo, gracias por aceptar. He visto que en Controlar trabajáis en sistemas de prueba para aeroespacial y defensa, donde el registro de ensayos y la trazabilidad pesan mucho. En locodea. digitalizamos los sistemas de empresas industriales con Microsoft 365: programas vuestros, hechos a vuestra manera y que podéis cambiar cuando queráis. ¿Te parece si hacemos una auditoría gratuita de una hora, sin compromiso, para ver qué procesos encajarían?'

describe('revisarLinkedin', () => {
  it('da por bueno un mensaje que cumple las reglas', () => {
    const r = revisarLinkedin(bueno, { nombre: 'Pablo Vejarano' })
    expect(r.errores).toEqual([])
    expect(r.avisos).toEqual([])
  })
  it('marca precios, papel, marca mal escrita y exclamaciones', () => {
    const r = revisarLinkedin('Hola Ana, en Locodea quitamos el papel a un coste asequible. ¡Hablamos!', { nombre: 'Ana' })
    expect(r.errores.join(' ')).toMatch(/precio/)
    expect(r.errores.join(' ')).toMatch(/papel/)
    expect(r.errores.join(' ')).toMatch(/locodea\./)
    expect(r.errores.join(' ')).toMatch(/exclamaciones/)
  })
  it('una respuesta no necesita pregunta', () => {
    const r = revisarLinkedin(bueno.replace(/¿.*\?$/, 'Hablamos.'), { nombre: 'Pablo', respuesta: true })
    expect(r.avisos.some(a => /pregunta/.test(a))).toBe(false)
  })
})

describe('estado y seguimiento', () => {
  const e = { ...empresaVacia(), id: 'x', creadoEl: '', fase: 'secuencia' as const, permisoFecha: '2026-12-14', guion: 'Hola, ¿lo vemos?' }
  it('traduce las fases', () => {
    expect(estadoLinkedin('propuesta')).toBe('porMandar')
    expect(estadoLinkedin('secuencia')).toBe('mandado')
    expect(estadoLinkedin('reunion')).toBe('respondio')
    expect(estadoLinkedin('noInteresa')).toBe('cerrado')
  })
  it('propone el seguimiento a los 7 días', () => {
    expect(tocaSeguimiento(e, '2026-12-20')).toBe(false)
    expect(tocaSeguimiento(e, '2026-12-21')).toBe(true)
  })
  it('horario de la cuenta en hora de Madrid', () => {
    expect(enHorario(new Date('2026-12-22T10:00:00+01:00'))).toBe(true)   // martes 10:00
    expect(enHorario(new Date('2026-12-22T15:00:00+01:00'))).toBe(false)  // martes 15:00
    expect(enHorario(new Date('2026-12-26T10:00:00+01:00'))).toBe(false)  // sábado
  })
})
