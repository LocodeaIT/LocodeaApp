import { describe, expect, it } from 'vitest'
import { vistaActualizacion } from './actualizacion'

const ahora = Date.parse('2026-12-27T20:00:00Z')
const hace = (min: number) => new Date(ahora - min * 60_000).toISOString()
const vieja = hace(8 * 24 * 60)

describe('botón Actualizar del radar', () => {
  it('se puede pedir si la lectura es vieja o no hay ninguna', () => {
    expect(vistaActualizacion(null, vieja, ahora)).toMatchObject({ puedePedir: true, activa: false, texto: '' })
    expect(vistaActualizacion(null, null, ahora).puedePedir).toBe(true)
  })
  it('no deja pedir dos seguidas y dice cuánto falta', () => {
    const v = vistaActualizacion({ estado: 'hecha' }, hace(60), ahora)
    expect(v.puedePedir).toBe(false)
    expect(v.motivo).toContain('11 horas')
  })
  it('pedida: avisa si el ordenador no responde', () => {
    expect(vistaActualizacion({ estado: 'pedida', pedidaEl: hace(1) }, vieja, ahora)).toMatchObject({ activa: true, puedePedir: false, tono: 'normal' })
    expect(vistaActualizacion({ estado: 'pedida', pedidaEl: hace(10) }, vieja, ahora)).toMatchObject({ activa: true, tono: 'aviso' })
  })
  it('leyendo: enseña el progreso, y si se para deja pedirla otra vez', () => {
    const v = vistaActualizacion({ estado: 'leyendo', cambiadoEl: hace(0.2), fase: 'Leyendo publicaciones', hecho: 50, total: 200 }, vieja, ahora)
    expect(v).toMatchObject({ activa: true, pct: 25 })
    expect(v.texto).toContain('50 de 200')
    expect(vistaActualizacion({ estado: 'leyendo', cambiadoEl: hace(9) }, vieja, ahora)).toMatchObject({ activa: false, puedePedir: true, tono: 'aviso' })
  })
  it('error: lo cuenta y deja repetir', () => {
    expect(vistaActualizacion({ estado: 'error', error: 'sin conexión' }, vieja, ahora)).toMatchObject({ puedePedir: true, tono: 'aviso' })
  })
})
