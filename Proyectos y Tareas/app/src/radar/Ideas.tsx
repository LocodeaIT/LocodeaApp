/** Pestaña «Ideas»: propuestas de post con su estado y notas, y el paso a Contenido. */
import { useMemo, useState } from 'react'
import { CalendarPlus, Copy, ExternalLink, Lightbulb } from 'lucide-react'
import { Segmentado, Vacio } from '../ui/basicos'
import { Select } from '../ui/Select'
import type { Contenido } from '../domain/types'
import { ESTADO_DESDE_CONTENIDO, contar, enlaceLinkedin, piezaDeIdea } from './analisis'
import type { EstadoIdea, IdeaRadar, Lectura, Marca, Marcas } from './types'
import { ESTADOS_IDEA, ESTADO_IDEA, claveIdea } from './types'
import { num } from './comunes'

const OPC_ESTADO = ESTADOS_IDEA.map(e => ({ valor: e, etiqueta: ESTADO_IDEA[e] }))

interface Props {
  lectura: Lectura
  marcas: Marcas
  marcar: (clave: string, c: Partial<Marca>) => Promise<boolean>
  piezaDe: (clave: string) => Contenido | undefined
  llevar: (clave: string, pieza: Partial<Contenido>) => Promise<void>
  copiar: (t: string) => Promise<void>
  irAContenido: () => void
}

export function Ideas({ lectura, marcas, marcar, piezaDe, llevar, copiar, irAContenido }: Props) {
  // por defecto, lo que queda por mirar: las descartadas no estorban
  const [estado, setEstado] = useState<'' | EstadoIdea>('')
  const [tema, setTema] = useState('')
  const [origen, setOrigen] = useState<'' | IdeaRadar['origen']>('')
  const estadoDe = (i: IdeaRadar): EstadoIdea => {
    const pieza = piezaDe(claveIdea(i.id))
    return pieza ? ESTADO_DESDE_CONTENIDO[pieza.estado] : marcas[claveIdea(i.id)]?.estado ?? 'pendiente'
  }
  const temas = useMemo(() => [{ valor: '', etiqueta: 'Todos los temas' }, ...contar(lectura.ideas.map(i => i.tema)).map(([id, n]) => ({ valor: id, etiqueta: lectura.temas.find(t => t.id === id)?.nombre ?? id, detalle: String(n) }))], [lectura])
  const cuenta = new Map(contar(lectura.ideas.map(estadoDe)))
  const lista = lectura.ideas.filter(i => (estado ? estadoDe(i) === estado : estadoDe(i) !== 'descartada') && (!tema || i.tema === tema) && (!origen || i.origen === origen))

  return (
    <>
      <div className="ges-herramientas rad-herramientas">
        <Segmentado etiqueta="Origen" valor={origen} opciones={[{ valor: '', etiqueta: 'Todas' }, { valor: 'seleccion', etiqueta: 'Selección' }, { valor: 'auto', etiqueta: 'Automáticas' }]} onCambio={setOrigen} />
        <Select pequeno valor={tema} opciones={temas} onCambio={setTema} />
        <Select pequeno valor={estado} opciones={[{ valor: '' as const, etiqueta: 'Todos los estados' }, ...OPC_ESTADO.map(o => ({ ...o, detalle: String(cuenta.get(o.valor) ?? 0) }))]} onCambio={setEstado} />
        <span className="rad-tenue">{lista.length === 1 ? '1 idea' : `${num(lista.length)} ideas`}</span>
      </div>
      {!lista.length ? <div className="tarjeta"><Vacio icono={<Lightbulb size={36} />} titulo="Ninguna idea con estos filtros" texto="Cambia el estado, el tema o el origen." /></div> : (
        <div className="rad-ideas">
          {lista.map(i => <Idea key={i.id} i={i} estado={estadoDe(i)} marca={marcas[claveIdea(i.id)]} enContenido={!!piezaDe(claveIdea(i.id))} marcar={marcar} llevar={llevar} copiar={copiar} irAContenido={irAContenido} />)}
        </div>
      )}
    </>
  )
}

function Idea({ i, estado, marca, enContenido, marcar, llevar, copiar, irAContenido }: {
  i: IdeaRadar; estado: EstadoIdea; marca?: Marca; enContenido: boolean
} & Pick<Props, 'marcar' | 'llevar' | 'copiar' | 'irAContenido'>) {
  const clave = claveIdea(i.id)
  const [nota, setNota] = useState(marca?.nota ?? '')
  const [ocupado, setOcupado] = useState(false)
  const pasar = async () => { setOcupado(true); await llevar(clave, piezaDeIdea(i, nota, estado)); setOcupado(false) }
  return (
    <article className={`tarjeta padded rad-idea ${estado === 'descartada' ? 'descartada' : ''}`}>
      <div className="rad-idea-cuerpo">
        <div className="rad-etiquetas">
          <span className="chip pequeno acento">{i.origen === 'seleccion' ? 'Selección' : 'Automática'}</span>
          <span className="chip pequeno">{i.temaNombre}</span>
          <span className="chip pequeno">{i.formato}</span>
          {i.destino && <span className="chip pequeno contorno">{i.destino}</span>}
        </div>
        <h3>{i.titulo}</h3>
        <div className="rad-cita"><span>{i.gancho}</span><button className="btn sutil icono pequeno" title="Copiar gancho" aria-label="Copiar gancho" onClick={() => void copiar(i.gancho)}><Copy size={14} /></button></div>
        {i.desarrollo && <p className="rad-parrafo">{i.desarrollo}</p>}
        <ol>{i.estructura.map(e => <li key={e}>{e}</li>)}</ol>
        {i.porQue && <p className="rad-tenue"><b>Por qué:</b> {i.porQue}</p>}
        <div className="rad-refs">
          {i.referencias.map((r, n) => {
            const url = enlaceLinkedin(r.url)
            return url && <a key={n} href={url} target="_blank" rel="noopener noreferrer"><ExternalLink size={13} /> {r.autor} · {num(r.reacciones)} reacciones, {num(r.comentarios)} comentarios</a>
          })}
        </div>
      </div>
      <div className="rad-idea-lado">
        <div className="campo"><label>Estado</label>
          {enContenido ? <span className="chip">{ESTADO_IDEA[estado]} (según Contenido)</span> : <Select valor={estado} opciones={OPC_ESTADO} onCambio={e => void marcar(clave, { estado: e })} />}
        </div>
        <div className="campo"><label htmlFor={`nota-${i.id}`}>Notas</label>
          <textarea id={`nota-${i.id}`} value={nota} placeholder="Fecha, cliente, enfoque" onChange={e => setNota(e.target.value)} onBlur={() => { if (nota !== (marca?.nota ?? '')) void marcar(clave, { nota }) }} />
        </div>
        {enContenido ? <button className="btn" onClick={irAContenido}>Ver en Contenido</button>
          : <button className="btn primario" disabled={ocupado} onClick={() => void pasar()}><CalendarPlus size={15} /> Llevar a Contenido</button>}
      </div>
    </article>
  )
}
