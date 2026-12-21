/**
 * Mi día / To Do personal, al estilo Microsoft To Do: las listas viven en una
 * banda a la izquierda y el contenido ocupa el resto del panel.
 *
 * Cada tarea se puede posponer a mañana desde la propia fila, sin abrirla.
 *
 * Debajo de las listas fijas van las propias de cada uno (todo/listas.ts), que
 * se pueden compartir: las tareas de una lista compartida las ven y las
 * marcan todos sus miembros.
 *
 * El arrastre no usa DragOverlay: el propio elemento se desplaza, que en una
 * lista vertical es lo más estable.
 */
import { useEffect, useMemo, useState } from 'react'
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Calendar, Check, ChevronDown, ChevronsRight, ClipboardList, List, ListPlus, Pencil, Plus, Share2, Star, Sun, Trash2, User, Users, X } from 'lucide-react'
import { useApp } from '../store'
import { Avatar, ChipProyecto, COLORES, SelectProyecto, Vacio, confirmar } from '../ui/basicos'
import { borrarLista, cargarListas, guardarLista, miembrosDe, puedeVer, useListas, type ListaTodo } from '../todo/listas'
import type { Tarea } from '../domain/types'
import { fechaLarga, hoy, relativoVencimiento, sumarDias } from '../domain/fechas'

type ListaFija = 'midia' | 'importante' | 'planificado' | 'asignadas' | 'personales'
/** Una lista fija o una propia («l:<id>»). */
type Lista = ListaFija | `l:${string}`
const LISTAS: { id: ListaFija; nombre: string; icono: typeof Sun }[] = [
  { id: 'midia', nombre: 'Mi día', icono: Sun },
  { id: 'importante', nombre: 'Importante', icono: Star },
  { id: 'planificado', nombre: 'Planificado', icono: Calendar },
  { id: 'asignadas', nombre: 'Mis tareas', icono: User },
  { id: 'personales', nombre: 'Personales', icono: ClipboardList },
]

function enLista(t: Tarea, lista: ListaFija): boolean {
  switch (lista) {
    case 'midia': return t.miDia || (!!t.vence && t.vence <= hoy() && t.estado !== 'hecha')
    case 'importante': return t.importante
    case 'planificado': return !!t.vence
    case 'asignadas': return !t.personal
    case 'personales': return t.personal && !t.listaId
  }
}

/** Número de tareas abiertas en «Mi día» del usuario, para el globo del botón flotante. */
export function contarMiDia(tareas: Tarea[], yoId: string): number {
  return tareas.filter(t => t.asignadoId === yoId && t.estado !== 'hecha' && enLista(t, 'midia')).length
}

export function MiDia({ abrirTarea, onCerrar }: { abrirTarea: (id: string) => void; onCerrar: () => void }) {
  const { datos, yo, guardarTarea, alternarHecha, reordenarTodo, tareaBase, avisar } = useApp()
  const [lista, setLista] = useState<Lista>('midia')
  const { listas: todasListas, disponible: hayListas } = useListas()
  const misListas = useMemo(() => todasListas.filter(l => puedeVer(l, yo!.id)).sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es')), [todasListas, yo])
  const propia = lista.startsWith('l:') ? misListas.find(l => `l:${l.id}` === lista) ?? null : null
  // si borran la lista abierta (o dejan de compartirla), se vuelve a Mi día
  useEffect(() => { if (lista.startsWith('l:') && !propia) setLista('midia') }, [lista, propia])
  const [creandoLista, setCreandoLista] = useState(false)
  const [nombreLista, setNombreLista] = useState('')
  const [compartiendo, setCompartiendo] = useState(false)
  const [renombrando, setRenombrando] = useState(false)
  const [titulo, setTitulo] = useState('')
  const [proyectoNuevo, setProyectoNuevo] = useState<string | null>(null)
  const [verHechas, setVerHechas] = useState(false)

  const mias = useMemo(() => datos.tareas.filter(t => t.asignadoId === yo!.id), [datos.tareas, yo])
  const orden = (a: Tarea, b: Tarea) => lista === 'planificado' ? (a.vence ?? '').localeCompare(b.vence ?? '') || a.ordenTodo - b.ordenTodo : a.ordenTodo - b.ordenTodo
  // en una lista propia salen las tareas de todos sus miembros; en las fijas, solo las mías
  const deLaVista = propia ? datos.tareas.filter(t => t.listaId === propia.id && !t.padreId) : mias.filter(t => !lista.startsWith('l:') && enLista(t, lista as ListaFija))
  const abiertas = deLaVista.filter(t => t.estado !== 'hecha').sort(orden)
  const hechas = deLaVista.filter(t => t.estado === 'hecha').sort((a, b) => (b.completadoEl ?? '').localeCompare(a.completadoEl ?? ''))
  const cuenta = (l: ListaFija) => mias.filter(t => t.estado !== 'hecha' && enLista(t, l)).length
  const cuentaPropia = (l: ListaTodo) => datos.tareas.filter(t => t.listaId === l.id && !t.padreId && t.estado !== 'hecha').length

  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e
    if (!over || active.id === over.id) return
    const ids = abiertas.map(t => t.id)
    void reordenarTodo(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))))
  }

  const crear = async () => {
    if (!titulo.trim() || !yo) return
    if (propia) {
      await guardarTarea(tareaBase({ titulo: titulo.trim(), proyectoId: null, asignadoId: yo.id, ordenTodo: -1, personal: true, listaId: propia.id }))
      setTitulo('')
      return
    }
    await guardarTarea(tareaBase({
      titulo: titulo.trim(), proyectoId: lista === 'personales' ? null : proyectoNuevo, asignadoId: yo.id,
      vence: lista === 'planificado' ? hoy() : null, ordenTodo: -1, miDia: lista === 'midia', importante: lista === 'importante',
      personal: lista === 'personales' || (!proyectoNuevo && lista !== 'asignadas'),
    }))
    setTitulo('')
  }

  /** Pasa la tarea a mañana: sale de «Mi día» y vence al día siguiente. */
  const posponer = (t: Tarea) => guardarTarea({ ...t, vence: sumarDias(t.vence ?? hoy(), 1), miDia: false })

  const nuevaLista = async () => {
    const nombre = nombreLista.trim()
    if (!nombre || !yo) return
    if (!hayListas) { avisar('Las listas aún no están en el entorno: falta crear su tabla en Dataverse.', 'error'); return }
    try {
      const l = await guardarLista({ nombre, color: COLORES[misListas.length % COLORES.length], propietarioId: yo.id, compartidaCon: [], orden: misListas.length + 1 })
      setLista(`l:${l.id}`)
      setNombreLista(''); setCreandoLista(false)
    } catch { avisar('No se pudo crear la lista', 'error') }
  }

  const cambiarLista = async (c: Partial<ListaTodo>) => {
    if (!propia) return
    try { await guardarLista({ ...propia, ...c }) } catch { avisar('No se pudo guardar la lista', 'error') }
  }

  const quitarLista = async () => {
    if (!propia) return
    const n = datos.tareas.filter(t => t.listaId === propia.id).length
    if (!(await confirmar(`¿Borrar la lista «${propia.nombre}»?`, { texto: n ? `Sus ${n} tareas no se borran: pasan a Personales de quien las tenga asignadas.` : 'La lista está vacía.', aceptar: 'Borrar', peligro: true }))) return
    try {
      await borrarLista(propia.id)
      // en Dataverse la búsqueda se vacía sola; aquí se refleja al momento
      await Promise.all(datos.tareas.filter(t => t.listaId === propia.id).map(t => guardarTarea({ ...t, listaId: null })))
      setLista('personales')
    } catch { avisar('No se pudo borrar la lista', 'error') }
  }

  const fija = LISTAS.find(l => l.id === lista)
  const actual = fija ?? { id: lista, nombre: propia?.nombre ?? '', icono: propia && propia.compartidaCon.length ? Users : List }
  const soyDueno = !!propia && propia.propietarioId === yo!.id
  const miembrosLista = propia ? miembrosDe(propia).map(id => datos.miembros.find(m => m.id === id)).filter(Boolean) : []

  return (
    <div className="todo-popup">
      <aside className="todo-rail">
        <div className="todo-rail-cabecera"><Sun size={16} /> Mi día</div>
        {LISTAS.map(l => (
          <button key={l.id} className={`todo-lista-btn ${lista === l.id ? 'activo' : ''}`} onClick={() => setLista(l.id)} title={l.nombre}>
            <l.icono size={16} /><span>{l.nombre}</span>{cuenta(l.id) > 0 && <span className="n">{cuenta(l.id)}</span>}
          </button>
        ))}
        <div className="todo-rail-separador" />
        {misListas.map(l => {
          const Ico = l.compartidaCon.length ? Users : List
          return (
            <button key={l.id} className={`todo-lista-btn ${lista === `l:${l.id}` ? 'activo' : ''}`} onClick={() => setLista(`l:${l.id}`)} title={l.compartidaCon.length ? `${l.nombre} · compartida` : l.nombre}>
              <Ico size={16} style={{ color: l.color || undefined }} /><span>{l.nombre}</span>{cuentaPropia(l) > 0 && <span className="n">{cuentaPropia(l)}</span>}
            </button>
          )
        })}
        {creandoLista ? (
          <div className="todo-lista-nueva">
            <input autoFocus value={nombreLista} onChange={e => setNombreLista(e.target.value)} placeholder="Nombre de la lista"
              onKeyDown={e => { if (e.key === 'Enter') void nuevaLista(); if (e.key === 'Escape') { setCreandoLista(false); setNombreLista('') } }}
              onBlur={() => { if (!nombreLista.trim()) setCreandoLista(false) }} />
          </div>
        ) : (
          <button className="todo-lista-btn todo-lista-anadir" onClick={() => setCreandoLista(true)} title="Nueva lista"><ListPlus size={16} /><span>Nueva lista</span></button>
        )}
      </aside>

      <div className="todo-panel">
        <div className="todo-popup-cabecera">
          <div style={{ minWidth: 0, flex: 1 }}>
            {propia && renombrando ? (
              <input className="todo-renombrar" autoFocus defaultValue={propia.nombre}
                onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setRenombrando(false) }}
                onBlur={e => { const v = e.target.value.trim(); setRenombrando(false); if (v && v !== propia.nombre) void cambiarLista({ nombre: v }) }} />
            ) : (
              <h2><actual.icono size={18} style={{ color: propia?.color || 'var(--acento)' }} />{actual.nombre}</h2>
            )}
            <div className="fecha">{lista === 'midia' ? fechaLarga(hoy()) : `${abiertas.length} pendientes`}</div>
          </div>
          {propia && (
            <div className="todo-lista-acciones">
              <div className="todo-avatares" title={miembrosLista.map(m => m!.nombre).join(', ')}>{miembrosLista.map(m => <Avatar key={m!.id} miembro={m} tamano="pequeno" />)}</div>
              <button className={`btn sutil pequeno ${compartiendo ? 'activo' : ''}`} onClick={() => setCompartiendo(c => !c)} title="Compartir la lista"><Share2 size={14} /> Compartir</button>
              {soyDueno && <button className="btn sutil icono pequeno" onClick={() => setRenombrando(true)} title="Cambiar el nombre"><Pencil size={14} /></button>}
              {soyDueno && <button className="btn sutil icono pequeno" onClick={() => void quitarLista()} title="Borrar la lista"><Trash2 size={14} /></button>}
            </div>
          )}
          <button className="btn sutil icono" onClick={onCerrar} aria-label="Cerrar"><X size={18} /></button>
        </div>

        {propia && compartiendo && (
          <div className="todo-compartir">
            <div className="titulo">{soyDueno ? 'Compartir con' : 'Compartida por ' + (datos.miembros.find(m => m.id === propia.propietarioId)?.nombre ?? 'otro miembro')}</div>
            {soyDueno ? (
              <div className="personas">
                {datos.miembros.filter(m => m.activo && m.id !== yo!.id).map(m => {
                  const dentro = propia.compartidaCon.includes(m.id)
                  return (
                    <button key={m.id} className={`chip ${dentro ? 'activo' : ''}`} onClick={() => void cambiarLista({ compartidaCon: dentro ? propia.compartidaCon.filter(x => x !== m.id) : [...propia.compartidaCon, m.id] })}>
                      <Avatar miembro={m} tamano="pequeno" />{m.nombre.split(' ')[0]}{dentro && <Check size={12} />}
                    </button>
                  )
                })}
              </div>
            ) : (
              <button className="btn sutil pequeno" onClick={() => void cambiarLista({ compartidaCon: propia.compartidaCon.filter(x => x !== yo!.id) })}>Salir de la lista</button>
            )}
            <small>Todos los de la lista ven sus tareas, las añaden y las marcan como hechas.</small>
          </div>
        )}

        <div className="todo-nueva">
          <Plus size={16} />
          <input placeholder={propia ? `Añadir a ${propia.nombre}` : lista === 'personales' ? 'Añadir una tarea personal' : 'Añadir una tarea'} value={titulo} onChange={e => setTitulo(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') void crear() }} />
          {lista !== 'personales' && !propia && <SelectProyecto valor={proyectoNuevo} onCambio={setProyectoNuevo} textoNinguno="Personal" sutil pequeno ancho={130} />}
          <button className="btn primario pequeno icono" onClick={() => void crear()} disabled={!titulo.trim()} title="Añadir"><Check size={14} /></button>
        </div>

        <div className="todo-items">
          {abiertas.length === 0 && hechas.length === 0 && <Vacio icono={<actual.icono size={32} />} titulo={lista === 'midia' ? 'Tu día está despejado' : 'Nada por aquí'} texto={lista === 'midia' ? 'Añade tareas a Mi día desde el tablero o escribe una arriba.' : undefined} />}
          <DndContext sensors={sensores} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={abiertas.map(t => t.id)} strategy={verticalListSortingStrategy}>
              {abiertas.map(t => (
                <ItemSortable key={t.id} tarea={t} enLista={!!propia} onAbrir={() => abrirTarea(t.id)} onHecha={() => void alternarHecha(t.id)}
                  onEstrella={() => void guardarTarea({ ...t, importante: !t.importante })}
                  onMiDia={() => void guardarTarea({ ...t, miDia: !t.miDia })}
                  onPosponer={() => void posponer(t)} />
              ))}
            </SortableContext>
          </DndContext>
          {hechas.length > 0 && (
            <>
              <div className={`todo-grupo ${verHechas ? '' : 'cerrado'}`} onClick={() => setVerHechas(v => !v)}><ChevronDown size={14} /> Completadas · {hechas.length}</div>
              {verHechas && hechas.map(t => <Item key={t.id} tarea={t} enLista={!!propia} onAbrir={() => abrirTarea(t.id)} onHecha={() => void alternarHecha(t.id)} onEstrella={() => void guardarTarea({ ...t, importante: !t.importante })} />)}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function ItemSortable(props: { tarea: Tarea; enLista?: boolean; onAbrir: () => void; onHecha: () => void; onEstrella: () => void; onMiDia: () => void; onPosponer: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: props.tarea.id })
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition, position: 'relative', zIndex: isDragging ? 5 : undefined }} {...attributes} {...listeners}>
      <Item {...props} arrastrando={isDragging} />
    </div>
  )
}

function Item({ tarea: t, enLista, onAbrir, onHecha, onEstrella, onMiDia, onPosponer, arrastrando }: {
  tarea: Tarea; enLista?: boolean; onAbrir?: () => void; onHecha?: () => void; onEstrella?: () => void; onMiDia?: () => void; onPosponer?: () => void; arrastrando?: boolean
}) {
  const { proyecto, miembro, yo } = useApp()
  const { listas } = useListas()
  const hecha = t.estado === 'hecha'
  const suLista = !enLista && t.listaId ? listas.find(l => l.id === t.listaId) : undefined
  const otro = t.asignadoId && t.asignadoId !== yo?.id ? miembro(t.asignadoId) : undefined
  const v = t.vence && !hecha ? relativoVencimiento(t.vence) : null
  const pasos = t.checklist.length ? `${t.checklist.filter(c => c.hecho).length}/${t.checklist.length}` : null
  return (
    <div className={`todo-item ${hecha ? 'hecha' : ''} ${arrastrando ? 'arrastrando' : ''}`} onClick={onAbrir}>
      <span className={`check ${hecha ? 'hecho' : ''}`} onClick={e => { e.stopPropagation(); onHecha?.() }}><Check size={11} strokeWidth={3} /></span>
      <div className="texto">
        <div className="titulo">{t.titulo}</div>
        <div className="sub">
          {enLista ? null : suLista ? <span className="chip pequeno"><List size={10} style={{ color: suLista.color || undefined }} />{suLista.nombre}</span> : t.personal ? <span className="chip pequeno morado">Personal</span> : <ChipProyecto proyecto={proyecto(t.proyectoId)} />}
          {enLista && otro && <span className="todo-de" title={`Asignada a ${otro.nombre}`}><Avatar miembro={otro} tamano="pequeno" />{otro.nombre.split(' ')[0]}</span>}
          {t.miDia && !hecha && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><Sun size={11} /> Mi día</span>}
          {v && <span className={`vence ${v.tono}`}><Calendar size={11} />{v.texto}</span>}
          {pasos && <span>{pasos} pasos</span>}
          {t.estado === 'en_curso' && <span className="chip pequeno acento">En curso</span>}
          {t.estado === 'bloqueada' && <span className="chip pequeno error">Bloqueada</span>}
        </div>
      </div>
      {onPosponer && !hecha && (
        <button className="btn sutil icono pequeno estrella" title="Pasar a mañana"
          onClick={e => { e.stopPropagation(); onPosponer() }}><ChevronsRight size={16} /></button>
      )}
      {onMiDia && !hecha && !t.miDia && <button className="btn sutil icono pequeno estrella" title="Añadir a Mi día" onClick={e => { e.stopPropagation(); onMiDia() }}><Sun size={15} /></button>}
      <button className={`btn sutil icono pequeno estrella ${t.importante ? 'activa' : ''}`} title="Importante" onClick={e => { e.stopPropagation(); onEstrella?.() }}><Star size={16} fill={t.importante ? 'currentColor' : 'none'} /></button>
    </div>
  )
}

/** Botón flotante abajo a la derecha que abre Mi día como pop-up. */
export function MiDiaFlotante({ abrirTarea }: { abrirTarea: (id: string) => void }) {
  const { datos, yo } = useApp()
  const [abierto, setAbierto] = useState(false)
  const n = yo ? contarMiDia(datos.tareas, yo.id) : 0
  useEffect(() => { if (yo) void cargarListas() }, [yo])
  return (
    <>
      {abierto && <MiDia abrirTarea={abrirTarea} onCerrar={() => setAbierto(false)} />}
      <button className={`fab ${abierto ? 'abierto' : ''}`} onClick={() => setAbierto(a => !a)} title="Mi día">
        {abierto ? <X size={22} /> : <Sun size={22} />}
        {!abierto && n > 0 && <span className="fab-globo">{n}</span>}
      </button>
    </>
  )
}
