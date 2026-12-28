import { describe, expect, it } from 'vitest'
import { COLUMNAS_CORREO, COLUMNAS_EMPRESA, leerCorreo, leerEmpresa } from './dataverse'

describe('lectura de correos', () => {
  it('la pregunta sigue siendo el paso 0', () => {
    expect(leerCorreo({ loc_campanacorreoid: 'a', loc_paso: 0 }).paso).toBe(0)
    expect(leerCorreo({ loc_campanacorreoid: 'a', loc_paso: 3 }).paso).toBe(3)
    expect(leerCorreo({ loc_campanacorreoid: 'a' }).paso).toBe(1)
  })
})

describe('columnas que se piden', () => {
  /** Apunta qué columnas mira cada lector: si se añade un campo y no se pide, llegaría vacío sin avisar. */
  const miradas = (leer: (f: unknown) => unknown) => {
    const r = new Set<string>()
    leer(new Proxy({}, { get: (_o, k) => { r.add(String(k)); return undefined } }))
    return [...r].sort()
  }
  it('son justo las que se leen', () => {
    expect([...COLUMNAS_EMPRESA].sort()).toEqual(miradas(leerEmpresa))
    expect([...COLUMNAS_CORREO].sort()).toEqual(miradas(leerCorreo))
  })
})
