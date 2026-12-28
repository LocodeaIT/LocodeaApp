import { describe, expect, it } from 'vitest'
import { leerTodas } from './leerTodas'

/** Imita a Dataverse: páginas de 500 y un token para pedir la siguiente. */
const tabla = (total: number, pedidas: unknown[] = []) => async (o: { skipToken?: string }) => {
  pedidas.push(o)
  const desde = Number(o.skipToken ?? 0), hasta = Math.min(desde + 500, total)
  return { success: true, data: Array.from({ length: hasta - desde }, (_, i) => ({ id: desde + i })), skipToken: hasta < total ? String(hasta) : undefined }
}

describe('leer una tabla entera', () => {
  it('sigue pidiendo páginas hasta el final, sin perder ni repetir filas', async () => {
    const pedidas: unknown[] = []
    const filas = await leerTodas(tabla(2439, pedidas), 'leer los correos')
    expect(filas).toHaveLength(2439)
    expect(new Set(filas.map(f => f.id)).size).toBe(2439)
    expect(pedidas).toHaveLength(5)
  })
  it('con una sola página, una sola petición; y vacía si no hay nada', async () => {
    const pedidas: unknown[] = []
    expect(await leerTodas(tabla(500, pedidas), 'leer')).toHaveLength(500)
    expect(pedidas).toHaveLength(1)
    expect(await leerTodas(tabla(0), 'leer')).toEqual([])
  })
  it('pide solo las columnas indicadas en todas las páginas', async () => {
    const pedidas: any[] = [] // eslint-disable-line @typescript-eslint/no-explicit-any
    await leerTodas(tabla(700, pedidas), 'leer', ['loc_a'])
    expect(pedidas.map(p => p.select)).toEqual([['loc_a'], ['loc_a']])
  })
  it('si falla una página no devuelve la lista a medias', async () => {
    let n = 0
    const falla = async () => (++n === 1 ? { success: true, data: [{}], skipToken: 'x' } : { success: false })
    await expect(leerTodas(falla, 'leer los correos')).rejects.toThrow('leer los correos')
    await expect(leerTodas(async () => ({ success: true, data: [{}], skipToken: 'igual' }), 'leer')).rejects.toThrow('más filas')
  })
})
