/**
 * Portfolio (Catálogo › Portfolio): fichas de los proyectos hechos, con su
 * documentación y sus vídeos a mano para enseñarlos en una reunión o pasarlos
 * en una propuesta. Se filtra por tecnología y se busca por cliente o texto.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, Camera, ExternalLink, FileText, Globe, Image as ImagenIco, MonitorPlay, Plus, Presentation, Search, Star, Trash2, Video, X, type LucideIcon } from 'lucide-react'
import { useApp } from '../store'
import { nuevoId } from '../data/repo'
import { Campo, Modal, SelectProyecto, Vacio, confirmar } from '../ui/basicos'
import { Select } from '../ui/Select'
import { normalizar } from '../crm/formato'
import { portfolioRepo } from './datos'
import type { EnlacePortfolio, ProyectoPortfolio, TipoEnlace } from './types'
import { TECNOLOGIAS_PORTFOLIO, TIPO_ENLACE, proyectoPortfolioVacio, tipoDeUrl } from './types'
import './portfolio.css'

const ICONO_ENLACE: Record<TipoEnlace, LucideIcon> = { documento: FileText, video: Video, demo: MonitorPlay, presentacion: Presentation, web: Globe }

export default function PantallaPortfolio() {
  const { avisar } = useApp()
  const [lista, setLista] = useState<ProyectoPortfolio[]>([])
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'sin-tabla'>('cargando')
  const [texto, setTexto] = useState('')
  const [tecnologia, setTecnologia] = useState('')
  const [abierto, setAbierto] = useState<ProyectoPortfolio | null>(null)
  const portadas = useRef(new Map<string, string>())
  const [, refrescar] = useState(0)

  useEffect(() => {
    let vivo = true
    portfolioRepo.cargar()
      .then(l => { if (vivo) { setLista(l); setEstado('listo') } })
      .catch(() => { if (vivo) setEstado('sin-tabla') })
    return () => { vivo = false }
  }, [])

  // portadas de una en una, sin frenar la lista
  useEffect(() => {
    let vivo = true
    for (const p of lista) {
      if (p.portada !== '…' || portadas.current.has(p.id)) continue
      portadas.current.set(p.id, '')
      void portfolioRepo.portada(p.id).then(url => { if (vivo) { portadas.current.set(p.id, url); refrescar(n => n + 1) } }).catch(() => undefined)
    }
    return () => { vivo = false }
  }, [lista])
  const portadaDe = (p: ProyectoPortfolio) => (p.portada === '…' ? portadas.current.get(p.id) ?? '' : p.portada)

  const tecnologias = useMemo(() => [...new Set(lista.flatMap(p => p.tecnologias))].sort((a, b) => a.localeCompare(b, 'es')), [lista])
  const visibles = useMemo(() => {
    const q = normalizar(texto.trim())
    return lista
      .filter(p => !tecnologia || p.tecnologias.includes(tecnologia))
      .filter(p => !q || normalizar(`${p.titulo} ${p.cliente} ${p.sector} ${p.resumen} ${p.tecnologias.join(' ')} ${p.enlaces.map(e => e.titulo).join(' ')}`).includes(q))
      .sort((a, b) => Number(b.destacado) - Number(a.destacado) || (b.fecha ?? '').localeCompare(a.fecha ?? '') || a.orden - b.orden)
  }, [lista, texto, tecnologia])

  const guardar = async (p: ProyectoPortfolio) => {
    const nuevo = !p.id
    const listo = nuevo ? { ...p, id: nuevoId(), creadoEl: new Date().toISOString(), orden: lista.length + 1 } : p
    await portfolioRepo.guardar(listo, nuevo)
    if (listo.portada && listo.portada !== '…') portadas.current.set(listo.id, listo.portada)
    const enLista = listo.portada && listo.portada !== '…' ? { ...listo, portada: '…' } : listo
    setLista(l => (nuevo ? [...l, enLista] : l.map(x => (x.id === listo.id ? enLista : x))))
    avisar(nuevo ? 'Proyecto añadido al portfolio' : 'Cambios guardados')
    setAbierto(null)
  }

  const borrar = async (p: ProyectoPortfolio) => {
    if (!(await confirmar(`¿Quitar «${p.titulo}» del portfolio?`, { texto: 'Se borra la ficha. Los documentos y vídeos enlazados no se tocan.', aceptar: 'Quitar', peligro: true }))) return
    await portfolioRepo.borrar(p.id)
    setLista(l => l.filter(x => x.id !== p.id))
    setAbierto(null)
  }

  const nVideos = lista.reduce((s, p) => s + p.enlaces.filter(e => e.tipo === 'video').length, 0)
  const nDocs = lista.reduce((s, p) => s + p.enlaces.filter(e => e.tipo !== 'video').length, 0)

  return (
    <div className="pagina">
      <div className="titulo-pagina">
        <div>
          <h1>Portfolio.</h1>
          <div className="sub">Los proyectos que ya hemos hecho, con su documentación y sus vídeos, listos para enseñar a un cliente.</div>
        </div>
        <div className="acciones">
          <button className="btn acento" onClick={() => setAbierto(proyectoPortfolioVacio())} disabled={estado !== 'listo'}><Plus size={16} /> Añadir proyecto</button>
        </div>
      </div>

      {estado === 'sin-tabla' ? (
        <div className="tarjeta"><Vacio icono={<BookOpen size={36} />} titulo="El Portfolio aún no está en el entorno" texto="Falta crear su tabla en Dataverse (scripts/listas-portfolio-esquema.mjs) y añadirla como fuente de datos de la app. El resto de la app funciona igual." /></div>
      ) : estado === 'cargando' ? (
        <div className="tarjeta pf-cargando"><div className="spinner" /> Cargando el portfolio…</div>
      ) : (
        <>
          <div className="ges-herramientas pf-herramientas">
            <label className="buscar"><Search size={15} /><input placeholder="Buscar proyecto, cliente, sector…" value={texto} onChange={e => setTexto(e.target.value)} /></label>
            <div className="pf-chips">
              <button className={`chip ${!tecnologia ? 'activo' : ''}`} onClick={() => setTecnologia('')}>Todas</button>
              {tecnologias.map(t => <button key={t} className={`chip ${tecnologia === t ? 'activo' : ''}`} onClick={() => setTecnologia(x => (x === t ? '' : t))}>{t}</button>)}
            </div>
            <span className="pf-cuenta">{lista.length} proyectos · {nDocs} documentos · {nVideos} vídeos</span>
          </div>

          {visibles.length === 0 ? (
            <div className="tarjeta"><Vacio icono={<BookOpen size={36} />} titulo={lista.length ? 'Ningún proyecto con estos filtros' : 'Todavía no hay proyectos en el portfolio'} texto={lista.length ? undefined : 'Añade el primero con su resumen, la portada y los enlaces a la documentación y los vídeos.'} /></div>
          ) : (
            <div className="pf-rejilla">
              {visibles.map((p, i) => {
                const portada = portadaDe(p)
                return (
                  <article key={p.id} className={`tarjeta pf-tarjeta anim-aparecer retraso-${Math.min(4, i + 1)}`} onClick={() => setAbierto(p.portada === '…' ? { ...p, portada: portada || '…' } : p)}>
                    <div className="pf-portada">
                      {portada ? <img src={portada} alt="" /> : <span className="pf-iniciales">{(p.cliente || p.titulo).slice(0, 2).toUpperCase()}</span>}
                      {p.destacado && <span className="pf-destacado" title="Destacado"><Star size={13} /></span>}
                    </div>
                    <div className="pf-cuerpo">
                      <small>{[p.cliente, p.sector].filter(Boolean).join(' · ') || 'Sin cliente'}</small>
                      <h3>{p.titulo}</h3>
                      <p>{p.resumen}</p>
                      <div className="pf-tecnologias">{p.tecnologias.map(t => <span key={t} className="chip pequeno">{t}</span>)}</div>
                    </div>
                    {p.enlaces.length > 0 && (
                      <div className="pf-enlaces" onClick={e => e.stopPropagation()}>
                        {p.enlaces.map(e => {
                          const Ico = ICONO_ENLACE[e.tipo]
                          return <a key={e.id} href={e.url} target="_blank" rel="noreferrer" title={e.url}><Ico size={14} /><span>{e.titulo || TIPO_ENLACE[e.tipo]}</span><ExternalLink size={12} /></a>
                        })}
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          )}
        </>
      )}

      {abierto && <ModalPortfolio inicial={abierto} sugerencias={[...new Set([...TECNOLOGIAS_PORTFOLIO, ...tecnologias])]} onCerrar={() => setAbierto(null)} onGuardar={guardar} onBorrar={borrar} cargarPortada={id => portfolioRepo.portada(id)} />}
    </div>
  )
}

// ─────────────────────────────────────────────── ficha

const OPC_TIPO = (Object.keys(TIPO_ENLACE) as TipoEnlace[]).map(t => ({ valor: t, etiqueta: TIPO_ENLACE[t] }))
const MAX_PORTADA = 900_000

/** Reduce la imagen a ≤1400 px y JPEG hasta que quepa en la columna. */
async function comprimir(archivo: File): Promise<string> {
  const bitmap = await createImageBitmap(archivo)
  const escala = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height))
  const lienzo = document.createElement('canvas')
  lienzo.width = Math.round(bitmap.width * escala); lienzo.height = Math.round(bitmap.height * escala)
  lienzo.getContext('2d')!.drawImage(bitmap, 0, 0, lienzo.width, lienzo.height)
  for (const q of [0.82, 0.7, 0.55, 0.4]) {
    const url = lienzo.toDataURL('image/jpeg', q)
    if (url.length <= MAX_PORTADA) return url
  }
  throw new Error('La imagen es demasiado grande')
}

function ModalPortfolio({ inicial, sugerencias, onCerrar, onGuardar, onBorrar, cargarPortada }: {
  inicial: ProyectoPortfolio
  sugerencias: string[]
  onCerrar: () => void
  onGuardar: (p: ProyectoPortfolio) => Promise<void>
  onBorrar: (p: ProyectoPortfolio) => Promise<void>
  cargarPortada: (id: string) => Promise<string>
}) {
  const { datos } = useApp()
  const [p, setP] = useState<ProyectoPortfolio>(inicial)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [nuevaUrl, setNuevaUrl] = useState('')
  const [nuevaTec, setNuevaTec] = useState('')
  const archivo = useRef<HTMLInputElement>(null)
  const nuevo = !p.id
  const set = (c: Partial<ProyectoPortfolio>) => setP(x => ({ ...x, ...c }))

  useEffect(() => {
    if (p.portada !== '…' || !p.id) return
    let vivo = true
    void cargarPortada(p.id).then(url => { if (vivo) setP(x => (x.portada === '…' ? { ...x, portada: url || '…' } : x)) })
    return () => { vivo = false }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.id])

  const desdeProyecto = (id: string | null) => {
    const pr = datos.proyectos.find(x => x.id === id)
    set({ proyectoId: id, ...(pr ? { titulo: p.titulo || pr.nombre, cliente: p.cliente || pr.cliente, resumen: p.resumen || pr.descripcion, fecha: p.fecha ?? pr.fechaFin } : {}) })
  }

  const anadirEnlace = () => {
    const url = nuevaUrl.trim()
    if (!url) return
    const conProtocolo = /^https?:\/\//i.test(url) ? url : `https://${url}`
    const tipo = tipoDeUrl(conProtocolo)
    set({ enlaces: [...p.enlaces, { id: nuevoId(), tipo, titulo: TIPO_ENLACE[tipo], url: conProtocolo }] })
    setNuevaUrl('')
  }
  const cambiarEnlace = (id: string, c: Partial<EnlacePortfolio>) => set({ enlaces: p.enlaces.map(e => (e.id === id ? { ...e, ...c } : e)) })
  const alternarTec = (t: string) => set({ tecnologias: p.tecnologias.includes(t) ? p.tecnologias.filter(x => x !== t) : [...p.tecnologias, t] })

  const guardar = async () => {
    if (!p.titulo.trim()) { setError('Ponle un título al proyecto.'); return }
    setError(null); setGuardando(true)
    try { await onGuardar({ ...p, titulo: p.titulo.trim(), enlaces: p.enlaces.filter(e => e.url.trim()) }) }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo guardar.') }
    finally { setGuardando(false) }
  }

  const pie = (
    <>
      {!nuevo && <button className="btn sutil peligro" onClick={() => void onBorrar(p)} disabled={guardando}><Trash2 size={15} /> Quitar</button>}
      <span style={{ flex: 1 }} />
      <button className="btn sutil" onClick={onCerrar} disabled={guardando}>Cancelar</button>
      <button className="btn acento" onClick={() => void guardar()} disabled={guardando}>{guardando ? 'Guardando…' : nuevo ? 'Añadir' : 'Guardar'}</button>
    </>
  )

  return (
    <Modal titulo={nuevo ? 'Añadir al portfolio' : p.titulo} onCerrar={onCerrar} pie={pie} ancho>
      <div className="formulario">
        <div className="pf-ficha-portada">
          {p.portada && p.portada !== '…' ? <img src={p.portada} alt="Portada" /> : <div className="marco"><ImagenIco size={26} /></div>}
          <div className="acciones">
            <input ref={archivo} type="file" accept="image/*" hidden onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { set({ portada: await comprimir(f) }) } catch { setError('No se pudo leer la imagen.') } }} />
            <button className="btn pequeno" onClick={() => archivo.current?.click()}><Camera size={14} /> {p.portada ? 'Cambiar portada' : 'Poner portada'}</button>
            {p.portada && <button className="btn sutil pequeno" onClick={() => set({ portada: '' })}>Quitar portada</button>}
            <label className="ges-check"><input type="checkbox" checked={p.destacado} onChange={e => set({ destacado: e.target.checked })} /> Destacado (sale el primero)</label>
          </div>
        </div>

        <Campo label="Proyecto de la cartera"><SelectProyecto valor={p.proyectoId} onCambio={desdeProyecto} textoNinguno="Ninguno" /></Campo>
        <Campo label="Título"><input autoFocus value={p.titulo} onChange={e => set({ titulo: e.target.value })} placeholder="Portal de pedidos para distribuidores" /></Campo>
        <div className="fila-campos">
          <Campo label="Cliente"><input value={p.cliente} onChange={e => set({ cliente: e.target.value })} placeholder="Nombre del cliente" /></Campo>
          <Campo label="Sector"><input value={p.sector} onChange={e => set({ sector: e.target.value })} placeholder="Fabricación, distribución…" /></Campo>
          <Campo label="Fecha"><input type="date" value={p.fecha ?? ''} onChange={e => set({ fecha: e.target.value || null })} /></Campo>
        </div>
        <Campo label="Resumen"><textarea rows={4} value={p.resumen} onChange={e => set({ resumen: e.target.value })} placeholder="Qué problema tenía el cliente y qué le hemos hecho, en palabras que entienda cualquiera." /></Campo>

        <Campo label="Tecnologías">
          <div className="pf-chips">
            {sugerencias.map(t => <button key={t} type="button" className={`chip ${p.tecnologias.includes(t) ? 'activo' : ''}`} onClick={() => alternarTec(t)}>{t}</button>)}
            {p.tecnologias.filter(t => !sugerencias.includes(t)).map(t => <button key={t} type="button" className="chip activo" onClick={() => alternarTec(t)}>{t}</button>)}
            <input className="pf-tec-nueva" value={nuevaTec} onChange={e => setNuevaTec(e.target.value)} placeholder="Otra…" onKeyDown={e => { if (e.key === 'Enter' && nuevaTec.trim()) { e.preventDefault(); alternarTec(nuevaTec.trim()); setNuevaTec('') } }} />
          </div>
        </Campo>

        <Campo label="Documentación y vídeos">
          <div className="pf-lista-enlaces">
            {p.enlaces.map(e => {
              const Ico = ICONO_ENLACE[e.tipo]
              return (
                <div key={e.id} className="pf-enlace-fila">
                  <Ico size={16} />
                  <Select valor={e.tipo} opciones={OPC_TIPO} onCambio={v => cambiarEnlace(e.id, { tipo: v as TipoEnlace })} pequeno ancho={150} />
                  <input value={e.titulo} onChange={x => cambiarEnlace(e.id, { titulo: x.target.value })} placeholder="Título" />
                  <a className="btn sutil pequeno" href={e.url} target="_blank" rel="noreferrer" title={e.url}><ExternalLink size={14} /></a>
                  <button className="btn sutil pequeno" onClick={() => set({ enlaces: p.enlaces.filter(x => x.id !== e.id) })} title="Quitar el enlace"><X size={14} /></button>
                </div>
              )
            })}
            <div className="pf-enlace-fila nueva">
              <Plus size={16} />
              <input value={nuevaUrl} onChange={e => setNuevaUrl(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); anadirEnlace() } }} placeholder="Pega el enlace de SharePoint, OneDrive, YouTube… y pulsa Intro" />
              <button className="btn pequeno" onClick={anadirEnlace} disabled={!nuevaUrl.trim()}>Añadir</button>
            </div>
            <small className="pf-ayuda">Los archivos se quedan donde están (SharePoint, OneDrive, YouTube): aquí se guarda el enlace. Para que lo abra todo el equipo, compártelo con la organización.</small>
          </div>
        </Campo>

        {error && <div className="error-formulario">{error}</div>}
      </div>
    </Modal>
  )
}
