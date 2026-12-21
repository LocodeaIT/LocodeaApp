/**
 * Apartados plegables del menú lateral. Cada apartado (Equipo, CRM, Finanzas…)
 * se abre y se cierra pulsando su título; lo que cada uno deja plegado se
 * recuerda en este navegador. Si la pantalla abierta está dentro de un
 * apartado plegado, ese botón se sigue viendo para no perder el sitio.
 * Con el menú estrecho (solo iconos) no hay títulos: se ve todo.
 */
import { useSyncExternalStore, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

const CLAVE = 'locodea.menu.plegados'
const EVENTO = 'locodea-menu-plegados'

function leer(): string {
  try { return localStorage.getItem(CLAVE) ?? '[]' } catch { return '[]' }
}

function suscribir(aviso: () => void) {
  window.addEventListener(EVENTO, aviso)
  window.addEventListener('storage', aviso)
  return () => { window.removeEventListener(EVENTO, aviso); window.removeEventListener('storage', aviso) }
}

export function usePlegados(): [Set<string>, (seccion: string) => void] {
  const crudo = useSyncExternalStore(suscribir, leer, () => '[]')
  let lista: string[] = []
  try { lista = JSON.parse(crudo) } catch { lista = [] }
  const plegados = new Set(lista)
  const alternar = (seccion: string) => {
    const s = new Set(plegados)
    if (s.has(seccion)) s.delete(seccion); else s.add(seccion)
    try { localStorage.setItem(CLAVE, JSON.stringify([...s])) } catch { /* sin almacenamiento: solo dura la sesión */ }
    window.dispatchEvent(new Event(EVENTO))
  }
  return [plegados, alternar]
}

/** Parte una lista del menú en apartados según su campo `seccion` (el primero lo abre). */
export function agruparPorSeccion<T extends { seccion?: string }>(items: T[], porDefecto = ''): { seccion: string; items: T[] }[] {
  const grupos: { seccion: string; items: T[] }[] = []
  for (const it of items) {
    if (it.seccion || !grupos.length) grupos.push({ seccion: it.seccion ?? porDefecto, items: [] })
    grupos[grupos.length - 1].items.push(it)
  }
  return grupos
}

/**
 * Un apartado del menú con sus botones (cada menú pinta los suyos: contadores,
 * candado…). Plegado, el CSS deja a la vista solo el botón activo.
 */
export function SeccionNav({ nombre, etiqueta, children, plegable = true }: {
  nombre: string
  /** Texto visible si no es igual al nombre (p. ej. «Gestoría · lectura»). */
  etiqueta?: string
  children: ReactNode
  plegable?: boolean
}) {
  const [plegados, alternar] = usePlegados()
  if (!nombre || !plegable) return <>{nombre && <div className="nav-seccion">{etiqueta ?? nombre}</div>}{children}</>
  const plegado = plegados.has(nombre)
  return (
    <div className={`nav-grupo ${plegado ? 'plegado' : ''}`}>
      <button className="nav-seccion nav-seccion-boton" onClick={() => alternar(nombre)} aria-expanded={!plegado} title={plegado ? `Abrir ${nombre}` : `Plegar ${nombre}`}>
        <span>{etiqueta ?? nombre}</span>
        <ChevronDown size={13} className="nav-seccion-chev" />
      </button>
      {children}
    </div>
  )
}
