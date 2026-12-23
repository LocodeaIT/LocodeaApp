import { describe, expect, it } from 'vitest'
import { leerCorreo } from './dataverse'

describe('lectura de correos', () => {
  it('la pregunta sigue siendo el paso 0', () => {
    expect(leerCorreo({ loc_campanacorreoid: 'a', loc_paso: 0 }).paso).toBe(0)
    expect(leerCorreo({ loc_campanacorreoid: 'a', loc_paso: 3 }).paso).toBe(3)
    expect(leerCorreo({ loc_campanacorreoid: 'a' }).paso).toBe(1)
  })
})
