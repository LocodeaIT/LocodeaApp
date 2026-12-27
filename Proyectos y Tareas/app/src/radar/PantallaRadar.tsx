/**
 * Radar de contenido: una sola entrada del menú con todo dentro, en pestañas:
 * publicaciones que destacan, ideas de post, patrones y creadores. De una
 * publicación o una idea se pasa a Contenido con un botón, sin copiar nada.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Bookmark, BookmarkCheck, CalendarPlus, Copy, ExternalLink, Info, Radar, RefreshCw, Search } from 'lucide-react'
import { useApp } from '../store'
import { Modal, Progreso, Segmentado, Vacio } from '../ui/basicos'
import { Select } from '../ui/Select'
import { fechaHora, iniciales } from '../crm/formato'
import type { Contenido } from '../domain/types'
import { radarRepo } from './datos'
import { FILTROS, contar, enlaceLinkedin, enPeriodo, filtrar, piezaDePublicacion, type Filtros, type Orden } from './analisis'
import type { Actualizacion, Lectura, Marca, Marcas, Publicacion } from './types'
import { vistaActualizacion } from './actualizacion'
import { IDIOMAS, clavePost } from './types'
import { Ideas } from './Ideas'
import { Creadores, Patrones } from './Patrones'
import { compacto, haceDias, num } from './comunes'
import './radar.css'

type Pestana = 'publicaciones' | 'ideas' | 'patrones' | 'creadores'
const POR_PAGINA = 24
/** Cada cuánto se mira cómo va una actualización pedida. */
const MIRAR_CADA = import.meta.env.VITE_DEMO === '1' ? 1500 : 10_000
const ORDENES: { valor: Orden; etiqueta: string }[] = [
  { valor: 'puntos', etiqueta: 'Puntuación' }, { valor: 'reacciones', etiqueta: 'Reacciones' }, { valor: 'comentarios', etiqueta: 'Comentarios' },
  { valor: 'multiplo', etiqueta: 'Veces sobre su media' }, { valor: 'velocidad', etiqueta: 'Velocidad' }, { valor: 'fecha', etiqueta: 'Más recientes' },
]

export default function PantallaRadar() {
  const { avisar, yo, datos, guardarContenido, contenidoBase, setPantalla } = useApp()
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'error'>('cargando')
  const [lectura, setLectura] = useState<Lectura | null>(null)
  const [marcas, setMarcas] = useState<Marcas>({})
  const [pestana, setPestana] = useState<Pestana>('publicaciones')
  const [abierta, setAbierta] = useState<Publicacion | null>(null)
  const [ayuda, setAyuda] = useState(false)
  const [actualizacion, setActualizacion] = useState<Actualizacion | null>(null)
  const [pidiendo, setPidiendo] = useState(false)

  useEffect(() => {
    let vivo = true
    radarRepo.cargar()
      .then(r => { if (vivo) { setLectura(r.lectura); setMarcas(r.marcas); setEstado('listo') } })
      .catch(() => { if (vivo) setEstado('error') })
    return () => { vivo = false }
  }, [])

  // al entrar se mira si hay una en marcha (la pudo pedir otra persona); si falla, el radar se ve igual
  useEffect(() => {
    let vivo = true
    radarRepo.actualizacion().then(a => { if (vivo) setActualizacion(a) }).catch(() => undefined)
    return () => { vivo = false }
  }, [])

  const vista = vistaActualizacion(actualizacion, lectura?.fecha ?? null)
  const activa = vista.activa
  useEffect(() => {
    if (!activa) return
    let vivo = true
    const mirar = async () => {
      try {
        const a = await radarRepo.actualizacion()
        if (!vivo) return
        if (a?.estado === 'hecha') {
          const r = await radarRepo.cargar()
          if (!vivo) return
          setLectura(r.lectura); setMarcas(r.marcas)
          avisar('Radar actualizado')
        }
        setActualizacion(a)
      } catch { /* un corte de red: se vuelve a mirar en la siguiente vuelta */ }
    }
    const t = setInterval(() => void mirar(), MIRAR_CADA)
    return () => { vivo = false; clearInterval(t) }
  }, [activa, avisar])

  const actualizar = async () => {
    setPidiendo(true)
    try { setActualizacion(await radarRepo.pedirActualizacion(yo?.nombre ?? '')) }
    catch { avisar('No se ha podido pedir la actualización', 'error') }
    finally { setPidiendo(false) }
  }

  /** Guarda un cambio; si Dataverse falla, la pantalla vuelve a como estaba. */
  const marcar = useCallback(async (clave: string, cambios: Partial<Marca>): Promise<boolean> => {
    const antes = marcas[clave]
    const nueva: Marca = { ...(antes ?? { filaId: '' }), ...cambios }
    setMarcas(m => ({ ...m, [clave]: nueva }))
    try {
      const guardada = await radarRepo.marcar(clave, nueva)
      setMarcas(m => ({ ...m, [clave]: { ...m[clave], filaId: guardada.filaId } }))
      return true
    } catch {
      setMarcas(m => { const r = { ...m }; if (antes) r[clave] = antes; else delete r[clave]; return r })
      avisar('No se ha podido guardar el cambio', 'error')
      return false
    }
  }, [marcas, avisar])

  const piezaDe = useCallback((clave: string): Contenido | undefined => {
    const id = marcas[clave]?.contenidoId
    return id ? datos.contenidos.find(c => c.id === id) : undefined
  }, [marcas, datos.contenidos])

  const llevar = useCallback(async (clave: string, pieza: Partial<Contenido>) => {
    try {
      const c = await guardarContenido(contenidoBase(pieza))
      if (await marcar(clave, { contenidoId: c.id })) avisar('Añadida al banco de ideas de Contenido')
    } catch { /* guardarContenido ya avisa */ }
  }, [guardarContenido, contenidoBase, marcar, avisar])

  const copiar = useCallback(async (texto: string) => {
    try { await navigator.clipboard.writeText(texto); avisar('Gancho copiado') } catch { avisar('No se ha podido copiar', 'error') }
  }, [avisar])

  const irAContenido = () => setPantalla('contenido')

  return (
    <div className="pagina">
      <div className="titulo-pagina">
        <div>
          <h1>Radar de contenido.</h1>
          <div className="sub">Las publicaciones de LinkedIn sobre Power Platform e IA que más destacan, y cómo llevarlas a un post de locodea.</div>
        </div>
        {estado === 'listo' && (
          <div className="acciones">
            {lectura && <span className="rad-lectura">Leído {haceDias(lectura.fecha)}</span>}
            {lectura && <button className="btn" onClick={() => setAyuda(true)}><Info size={16} /> Cómo funciona</button>}
            <button className="btn acento" disabled={!vista.puedePedir || pidiendo} title={vista.motivo || 'Leer LinkedIn otra vez (unos 15 minutos)'} onClick={() => void actualizar()}>
              <RefreshCw size={16} className={activa ? 'rad-gira' : ''} /> {activa ? 'Actualizando' : 'Actualizar'}
            </button>
          </div>
        )}
      </div>
      {estado === 'listo' && !vista.puedePedir && !activa && <p className="rad-tenue rad-motivo">{vista.motivo}</p>}
      {vista.texto && (
        <div className={`tarjeta rad-actualizacion ${vista.tono}`} role="status">
          <span>{vista.texto}</span>
          {vista.pct !== null && <Progreso pct={vista.pct} />}
        </div>
      )}

      {estado === 'cargando' ? <div className="tarjeta padded rad-cargando"><div className="spinner" /> Cargando el radar…</div>
        : estado === 'error' ? <div className="tarjeta"><Vacio icono={<Radar size={36} />} titulo="No se ha podido abrir el radar" texto="Puede que falte su tabla en el entorno (scripts/radar-esquema.mjs) o que haya fallado la conexión. El resto de la app funciona igual." /></div>
        : !lectura ? <div className="tarjeta"><Vacio icono={<Radar size={36} />} titulo="Todavía no hay ninguna lectura" texto="Pulsa «Actualizar» para hacer la primera. Tarda unos 15 minutos." /></div>
        : (
          <>
            <div className="pestanas rad-pestanas" role="tablist">
              {([['publicaciones', 'Publicaciones', lectura.publicaciones.length], ['ideas', 'Ideas', lectura.ideas.length], ['patrones', 'Patrones', null], ['creadores', 'Creadores', null]] as const).map(([id, nombre, n]) => (
                <button key={id} role="tab" aria-selected={pestana === id} className={`pestana ${pestana === id ? 'activa' : ''}`} onClick={() => setPestana(id)}>{nombre}{n !== null && <span className="n">{n}</span>}</button>
              ))}
            </div>
            {pestana === 'publicaciones' && <Publicaciones lectura={lectura} marcas={marcas} abrir={setAbierta} marcar={marcar} />}
            {pestana === 'ideas' && <Ideas lectura={lectura} marcas={marcas} marcar={marcar} piezaDe={piezaDe} llevar={llevar} copiar={copiar} irAContenido={irAContenido} />}
            {pestana === 'patrones' && <Patrones lectura={lectura} />}
            {pestana === 'creadores' && <Creadores lectura={lectura} abrir={setAbierta} />}
          </>
        )}

      {abierta && lectura && (
        <Detalle p={abierta} lectura={lectura} guardada={!!marcas[clavePost(abierta.id)]?.guardada} enContenido={!!piezaDe(clavePost(abierta.id))}
          onCerrar={() => setAbierta(null)} marcar={marcar} llevar={llevar} copiar={copiar} irAContenido={irAContenido} />
      )}
      {ayuda && lectura && <Ayuda lectura={lectura} onCerrar={() => setAyuda(false)} />}
    </div>
  )
}

// ─────────────────────────────────────────────── publicaciones

function Publicaciones({ lectura, marcas, abrir, marcar }: { lectura: Lectura; marcas: Marcas; abrir: (p: Publicacion) => void; marcar: (clave: string, c: Partial<Marca>) => Promise<boolean> }) {
  const [f, setF] = useState<Filtros>(FILTROS)
  const [paginas, setPaginas] = useState(1)
  const set = (c: Partial<Filtros>) => { setF(x => ({ ...x, ...c })); setPaginas(1) }
  const tema = (id: string) => lectura.temas.find(t => t.id === id)?.nombre ?? id

  const opciones = useMemo(() => {
    const posts = lectura.publicaciones
    const lista = (todas: string, claves: string[], nombre: (id: string) => string) =>
      [{ valor: '', etiqueta: todas }, ...contar(claves).map(([id, n]) => ({ valor: id, etiqueta: nombre(id), detalle: String(n) }))]
    return {
      tema: lista('Todos los temas', posts.flatMap(p => p.temas), id => lectura.temas.find(t => t.id === id)?.nombre ?? id),
      formato: lista('Todos los formatos', posts.map(p => p.formato), id => lectura.formatos[id] ?? id),
      patron: lista('Todos los ganchos', posts.map(p => p.patron), id => lectura.patrones[id] ?? id),
      idioma: lista('Todos los idiomas', posts.map(p => p.idioma), id => IDIOMAS[id] ?? id),
    }
  }, [lectura])
  const lista = useMemo(() => filtrar(lectura, f, marcas), [lectura, f, marcas])
  const semana = useMemo(() => lectura.publicaciones.filter(p => enPeriodo(p, lectura, 7)).length, [lectura])
  const visibles = lista.slice(0, paginas * POR_PAGINA)

  return (
    <>
      <div className="ges-herramientas rad-herramientas">
        <label className="buscar"><Search size={15} /><input placeholder="Buscar palabra o autor" value={f.texto} onChange={e => set({ texto: e.target.value })} /></label>
        <Segmentado etiqueta="Periodo" valor={String(f.dias)} opciones={[{ valor: '7', etiqueta: `Última semana (${semana})` }, { valor: String(lectura.ventanaDias), etiqueta: 'Todo' }]} onCambio={v => set({ dias: Number(v) })} />
        <Select pequeno valor={f.tema} opciones={opciones.tema} onCambio={v => set({ tema: v })} />
        <Select pequeno valor={f.formato} opciones={opciones.formato} onCambio={v => set({ formato: v })} />
        <Select pequeno valor={f.patron} opciones={opciones.patron} onCambio={v => set({ patron: v })} />
        <Select pequeno valor={f.idioma} opciones={opciones.idioma} onCambio={v => set({ idioma: v })} />
        <button className={`chip rad-chip ${f.guardadas ? 'activo' : ''}`} aria-pressed={f.guardadas} onClick={() => set({ guardadas: !f.guardadas })}><Bookmark size={13} /> Guardadas</button>
        <div className="rad-orden"><span>Ordenar por</span><Select pequeno alineacion="derecha" valor={f.orden} opciones={ORDENES} onCambio={v => set({ orden: v })} /></div>
      </div>
      <p className="rad-recuento">{lista.length === 1 ? '1 publicación' : `${num(lista.length)} publicaciones`}</p>

      {!lista.length ? <div className="tarjeta"><Vacio icono={<Radar size={36} />} titulo="Nada con estos filtros" texto="Quita algún filtro o amplía el periodo." /></div> : (
        <div className="rad-rejilla">
          {visibles.map(p => {
            const guardada = !!marcas[clavePost(p.id)]?.guardada
            return (
              <article key={p.id} className="tarjeta rad-post">
                <div className="rad-post-cab">
                  <span className="avatar">{iniciales(p.autor)}</span>
                  <div className="rad-autor"><b>{p.autor}</b><small>{p.seguidores ? `${compacto(p.seguidores)} seguidores · ` : ''}{haceDias(p.fecha)}</small></div>
                  <div className="rad-puntos" title="Puntuación de 0 a 100"><b>{p.puntos}</b><small>puntos</small></div>
                </div>
                <button className="rad-gancho" onClick={() => abrir(p)}>{p.gancho}</button>
                <Metricas p={p} />
                <div className="rad-etiquetas">
                  <span className="chip pequeno acento">{tema(p.tema)}</span>
                  <span className="chip pequeno">{lectura.formatos[p.formato] ?? p.formato}</span>
                  <span className="chip pequeno">{lectura.patrones[p.patron] ?? p.patron}</span>
                </div>
                <div className="rad-pie">
                  <button className="btn suave pequeno" onClick={() => abrir(p)}>Cómo calcarlo</button>
                  <button className="btn sutil pequeno" aria-pressed={guardada} onClick={() => void marcar(clavePost(p.id), { guardada: !guardada })}>{guardada ? <><BookmarkCheck size={14} /> Guardada</> : <><Bookmark size={14} /> Guardar</>}</button>
                </div>
              </article>
            )
          })}
        </div>
      )}
      {visibles.length < lista.length && <div className="rad-mas"><button className="btn" onClick={() => setPaginas(n => n + 1)}>Ver más publicaciones</button></div>}
    </>
  )
}

function Metricas({ p, todas }: { p: Publicacion; todas?: boolean }) {
  return (
    <div className="rad-metricas">
      <span><b>{num(p.reacciones)}</b> reacciones</span>
      <span><b>{num(p.comentarios)}</b> comentarios</span>
      {!!p.multiplo && <span><b>× {num(p.multiplo, 1)}</b> su media</span>}
      {todas && <span><b>{num(p.velocidad)}</b> interacciones al día</span>}
      {todas && p.tasa !== null && <span><b>{num(p.tasa, 2)} %</b> de sus seguidores</span>}
    </div>
  )
}

function Detalle({ p, lectura, guardada, enContenido, onCerrar, marcar, llevar, copiar, irAContenido }: {
  p: Publicacion; lectura: Lectura; guardada: boolean; enContenido: boolean; onCerrar: () => void
  marcar: (clave: string, c: Partial<Marca>) => Promise<boolean>; llevar: (clave: string, pieza: Partial<Contenido>) => Promise<void>
  copiar: (t: string) => Promise<void>; irAContenido: () => void
}) {
  const [ocupado, setOcupado] = useState(false)
  const clave = clavePost(p.id)
  const tema = lectura.temas.find(t => t.id === p.tema)?.nombre ?? p.tema
  const url = enlaceLinkedin(p.url)
  const pasar = async () => { setOcupado(true); await llevar(clave, piezaDePublicacion(p, tema)); setOcupado(false) }
  return (
    <Modal ancho titulo={p.autor} onCerrar={onCerrar} pie={
      <>
        <button className="btn sutil" aria-pressed={guardada} onClick={() => void marcar(clave, { guardada: !guardada })}>{guardada ? <><BookmarkCheck size={15} /> Guardada</> : <><Bookmark size={15} /> Guardar</>}</button>
        {url && <a className="btn rad-enlace" href={url} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /> Ver en LinkedIn</a>}
        {enContenido ? <button className="btn primario" onClick={irAContenido}>Ver en Contenido</button>
          : <button className="btn primario" disabled={ocupado} onClick={() => void pasar()}><CalendarPlus size={15} /> Llevar a Contenido</button>}
      </>
    }>
      <p className="rad-tenue">{[p.titularAutor, p.seguidores ? `${compacto(p.seguidores)} seguidores` : '', fechaHora(p.fecha)].filter(Boolean).join(' · ')}</p>
      <Metricas p={p} todas />
      <div className="rad-etiquetas">
        <span className="chip pequeno acento">{tema}</span>
        <span className="chip pequeno">{lectura.formatos[p.formato] ?? p.formato}</span>
        <span className="chip pequeno">{lectura.patrones[p.patron] ?? p.patron}</span>
        <span className="chip pequeno">{IDIOMAS[p.idioma] ?? p.idioma}</span>
        <span className="chip pequeno">{num(p.palabras)} palabras</span>
      </div>
      <div className="rad-calco">
        <h3>Cómo calcarlo en locodea.</h3>
        <p className="rad-tenue">{p.calco.titulo} · {p.calco.formato}</p>
        <div className="rad-cita"><span>{p.calco.gancho}</span><button className="btn sutil icono pequeno" title="Copiar gancho" aria-label="Copiar gancho" onClick={() => void copiar(p.calco.gancho)}><Copy size={14} /></button></div>
        <ol>{p.calco.estructura.map(e => <li key={e}>{e}</li>)}</ol>
      </div>
      <h3 className="rad-sub">Por qué destaca</h3>
      <ul className="rad-lista">{p.motivos.map(m => <li key={m}>{m[0].toUpperCase() + m.slice(1)}</li>)}</ul>
      <h3 className="rad-sub">La publicación</h3>
      <div className="rad-texto">{p.texto}</div>
      {p.comentariosDestacados.length > 0 && <>
        <h3 className="rad-sub">Qué le responden</h3>
        {p.comentariosDestacados.map((c, i) => <p key={i} className="rad-comentario"><b>{c.autor}:</b> {c.texto}</p>)}
      </>}
    </Modal>
  )
}

function Ayuda({ lectura, onCerrar }: { lectura: Lectura; onCerrar: () => void }) {
  const ultima = lectura.ejecuciones[0]
  return (
    <Modal ancho titulo="Cómo funciona el radar" onCerrar={onCerrar}>
      <p className="rad-parrafo">Un programa en el ordenador de Jesús lee {lectura.semillas} perfiles y páginas públicas de LinkedIn, sin iniciar sesión, y llega desde ellos a otros creadores. Lo que encuentra en {lectura.ventanaDias} días se sube aquí. «Actualizar» le pide una lectura nueva: tarda unos 15 minutos y ese ordenador tiene que estar encendido. Lo guardado y las notas no se pierden.</p>
      <h3 className="rad-sub">La puntuación, de 0 a 100</h3>
      <ul className="rad-lista">
        <li><b>55 %, volumen:</b> reacciones más dos veces los comentarios.</li>
        <li><b>25 %, comparación:</b> cuántas veces supera lo habitual de su autor.</li>
        <li><b>20 %, velocidad:</b> interacciones por día desde que se publicó.</li>
      </ul>
      <h3 className="rad-sub">Lo que no ve</h3>
      <ul className="rad-lista">
        <li>Impresiones y veces compartido: LinkedIn solo se las enseña al autor.</li>
        <li>Perfiles privados o que LinkedIn no muestra sin entrar.</li>
      </ul>
      <h3 className="rad-sub">Últimas lecturas</h3>
      <ul className="rad-lista">{lectura.ejecuciones.map(e => <li key={e.fecha}>{fechaHora(e.fecha)}{e.rapido ? ' (prueba corta)' : ''}: {num(e.publicaciones)} publicaciones de {num(e.perfilesLeidos)} perfiles</li>)}</ul>
      {ultima?.avisos.map(a => <p key={a} className="rad-tenue">{a}</p>)}
    </Modal>
  )
}
