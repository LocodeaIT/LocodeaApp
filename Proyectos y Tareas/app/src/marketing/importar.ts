/**
 * Importar empresas a una campaña desde un CSV (Excel «CSV UTF-8», con «;» o
 * «,»). Reconoce las cabeceras habituales en español o inglés; las columnas
 * que no reconoce se ignoran. Las filas sin nombre de empresa se saltan, y las
 * que ya están en la campaña (mismo nombre o mismo correo) también.
 */
import type { EmpresaCampana } from './types'

type Campo = 'empresa' | 'web' | 'sector' | 'municipio' | 'empleados' | 'contacto' | 'cargo' | 'correo' | 'telefono' | 'linkedin' | 'notas'

const CABECERAS: Record<Campo, string[]> = {
  empresa: ['empresa', 'nombre', 'company', 'razon social', 'razón social', 'cuenta', 'organization'],
  web: ['web', 'website', 'sitio web', 'dominio', 'url', 'company website'],
  sector: ['sector', 'industria', 'industry', 'actividad'],
  municipio: ['municipio', 'ciudad', 'localidad', 'city', 'poblacion', 'población'],
  empleados: ['empleados', 'trabajadores', 'employees', '# employees', 'plantilla'],
  contacto: ['contacto', 'persona', 'nombre contacto', 'full name', 'name'],
  cargo: ['cargo', 'puesto', 'title', 'job title'],
  correo: ['correo', 'email', 'e-mail', 'mail', 'correo electronico', 'correo electrónico'],
  telefono: ['telefono', 'teléfono', 'phone', 'movil', 'móvil'],
  linkedin: ['linkedin', 'linkedin url', 'person linkedin url', 'perfil linkedin'],
  notas: ['notas', 'comentarios', 'notes', 'observaciones'],
}

const normal = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ')

/** Parte un CSV respetando las comillas. Detecta «;» o «,» por la primera línea. */
export function leerCsv(texto: string): string[][] {
  const limpio = texto.replace(/^\uFEFF/, '')
  const primera = limpio.split(/\r?\n/, 1)[0] ?? ''
  const sep = (primera.match(/;/g)?.length ?? 0) >= (primera.match(/,/g)?.length ?? 0) ? ';' : ','
  const filas: string[][] = []
  let fila: string[] = []
  let celda = ''
  let comillas = false
  for (let i = 0; i < limpio.length; i++) {
    const c = limpio[i]
    if (comillas) {
      if (c === '"' && limpio[i + 1] === '"') { celda += '"'; i++ }
      else if (c === '"') comillas = false
      else celda += c
    } else if (c === '"') comillas = true
    else if (c === sep) { fila.push(celda); celda = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && limpio[i + 1] === '\n') i++
      fila.push(celda); filas.push(fila); fila = []; celda = ''
    } else celda += c
  }
  if (celda || fila.length) { fila.push(celda); filas.push(fila) }
  return filas.filter(f => f.some(x => x.trim()))
}

export interface ResultadoImportacion {
  nuevas: Partial<EmpresaCampana>[]
  repetidas: number
  sinNombre: number
  columnas: string[]
}

export function importarEmpresas(texto: string, existentes: Pick<EmpresaCampana, 'empresa' | 'correo'>[]): ResultadoImportacion {
  const [cab, ...filas] = leerCsv(texto)
  if (!cab) return { nuevas: [], repetidas: 0, sinNombre: 0, columnas: [] }
  const indice = new Map<Campo, number>()
  cab.forEach((h, i) => {
    const n = normal(h)
    for (const [campo, nombres] of Object.entries(CABECERAS) as [Campo, string[]][]) {
      if (!indice.has(campo) && nombres.some(x => normal(x) === n)) indice.set(campo, i)
    }
  })
  const vistos = new Set(existentes.flatMap(e => [normal(e.empresa), e.correo ? normal(e.correo) : '']).filter(Boolean))
  const nuevas: Partial<EmpresaCampana>[] = []
  let repetidas = 0
  let sinNombre = 0
  for (const f of filas) {
    const v = (c: Campo) => (indice.has(c) ? (f[indice.get(c)!] ?? '').trim() : '')
    const nombre = v('empresa')
    if (!nombre) { sinNombre++; continue }
    const correo = v('correo').toLowerCase()
    if (vistos.has(normal(nombre)) || (correo && vistos.has(correo))) { repetidas++; continue }
    vistos.add(normal(nombre))
    if (correo) vistos.add(correo)
    const empleados = Number(v('empleados').replace(/[^\d]/g, ''))
    nuevas.push({
      empresa: nombre, web: v('web'), sector: v('sector'), municipio: v('municipio'), empleados: empleados || null,
      contacto: v('contacto'), cargo: v('cargo'), correo, telefono: v('telefono'), linkedin: v('linkedin'), notas: v('notas'),
    })
  }
  return { nuevas, repetidas, sinNombre, columnas: [...indice.keys()] }
}
