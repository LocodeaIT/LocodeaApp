/**
 * Correos preparados: la bandeja de lo que está escrito y a la espera del
 * botón. A la izquierda, una línea por empresa; a la derecha, sus cuatro
 * correos tal como le llegan, con la propuesta en PDF que lleva el segundo.
 */
import { useMemo, useState } from 'react'
import { ArrowLeft, Copy, ExternalLink, FileText, MailCheck, Pencil, Search, ShieldCheck } from 'lucide-react'
import { useApp } from '../../store'
import { Vacio } from '../../ui/basicos'
import { useMarketing } from '../store'
import type { Campana, CorreoCampana, EmpresaCampana } from '../types'
import { enlacePdf } from '../types'
import { faltaPara } from '../calendario'
import type { Grupo } from '../preparados'
import { comoLlega, grupoDe, siSePulsa } from '../preparados'
import { ChipCorreo, copiar, fechaHoraCorta } from './comunes'
import { ModalPermiso } from './PantallaMarketing'

const GRUPOS: { valor: Grupo; nombre: string }[] = [
  { valor: 'listos', nombre: 'Listos para salir' }, { valor: 'faltan', nombre: 'Les falta algo' }, { valor: 'salieron', nombre: 'Ya salieron' },
]
const CORTO = ['1 · La pregunta', '2 · La propuesta', '3 · Recordatorio', '4 · Último aviso']
const CUANDO = [
  'Es el primero que recibe.',
  'Sale solo si contesta que sí, con su propuesta adjunta.',
  'Sale unos días después de la propuesta, si no dice nada.',
  'Es el último. Sale si tampoco contesta al anterior.',
]

export function CorreosPreparados({ campana, empresas, correos, onAbrir }: { campana: Campana; empresas: EmpresaCampana[]; correos: CorreoCampana[]; onAbrir: (id: string) => void }) {
  const [grupo, setGrupo] = useState<Grupo | null>(null)
  const [texto, setTexto] = useState('')
  const [elegida, setElegida] = useState<string | null>(null)

  const porEmpresa = useMemo(() => {
    const r = new Map<string, CorreoCampana[]>()
    for (const c of correos) r.set(c.empresaId, [...(r.get(c.empresaId) ?? []), c])
    for (const l of r.values()) l.sort((a, b) => a.paso - b.paso)
    return r
  }, [correos])
  const horas = useMemo(() => siSePulsa(campana, empresas, correos, new Date()).horas, [campana, empresas, correos])
  const grupos = useMemo(() => {
    const r: Record<Grupo, EmpresaCampana[]> = { listos: [], faltan: [], salieron: [] }
    for (const e of empresas) { const g = grupoDe(e, porEmpresa.get(e.id) ?? []); if (g) r[g].push(e) }
    return r
  }, [empresas, porEmpresa])

  /** Hora de su próximo correo: la que ya tiene o la que tendría si se pulsara ahora. */
  const horaDe = (e: EmpresaCampana): string | null => {
    for (const c of porEmpresa.get(e.id) ?? []) { const h = c.programadoPara && c.estado === 'programado' ? c.programadoPara : horas.get(c.id); if (h) return h }
    return null
  }
  const activo: Grupo = grupo ?? (grupos.listos.length ? 'listos' : grupos.faltan.length ? 'faltan' : 'salieron')
  const q = texto.trim().toLowerCase()
  const visibles = grupos[activo]
    .filter(e => !q || `${e.empresa} ${e.contacto} ${e.correo} ${e.sector} ${e.municipio}`.toLowerCase().includes(q))
    .sort((a, b) => (horaDe(a) ?? '9').localeCompare(horaDe(b) ?? '9') || a.empresa.localeCompare(b.empresa))
  const vista = visibles.find(e => e.id === elegida) ?? visibles[0] ?? null

  if (!grupos.listos.length && !grupos.faltan.length && !grupos.salieron.length) {
    return <Vacio icono={<MailCheck size={32} />} titulo="No hay correos preparados" texto="Aquí salen los correos de las empresas que ya tienen su propuesta hecha. Primero pasa la skill propuestas-locodea por las empresas cargadas." />
  }
  return (
    <>
      <div className="herramientas mk-herramientas">
        <div className="mk-fases">
          {GRUPOS.filter(g => grupos[g.valor].length).map(g => (
            <button key={g.valor} className={`chip ${activo === g.valor ? 'activo' : ''}`} onClick={() => { setGrupo(g.valor); setElegida(null) }}>{g.nombre} · {grupos[g.valor].length}</button>
          ))}
        </div>
        <label className="buscar-ia"><Search size={16} /><input value={texto} onChange={ev => setTexto(ev.target.value)} placeholder="Buscar empresa o correo…" /></label>
      </div>
      <div className={`mk-bandeja ${elegida ? 'leyendo' : ''}`}>
        <div className="tarjeta mk-bandeja-lista">
          {visibles.map(e => {
            const suyos = porEmpresa.get(e.id) ?? []
            const falta = activo === 'faltan' ? faltaPara(e, suyos) : []
            const ultimo = activo === 'salieron' ? [...suyos].reverse().find(c => c.enviadoEl) : undefined
            const hora = horaDe(e)
            return (
              <button key={e.id} className={`mk-linea ${vista?.id === e.id ? 'activa' : ''}`} onClick={() => setElegida(e.id)}>
                <span className="mk-linea-alto"><b>{e.empresa}</b><span className="mk-tenue">{fechaHoraCorta(ultimo?.enviadoEl ?? hora).replace('—', '')}</span></span>
                <span className="mk-linea-correo">{e.correo || 'Sin correo'}</span>
                {falta.length ? <span className="mk-linea-falta">Le falta {falta.join(' y ')}</span> : <span className="mk-tenue mk-linea-asunto">{suyos[0]?.asunto}</span>}
              </button>
            )
          })}
          {!visibles.length && <p className="mk-nota mk-bandeja-nada">Ninguna empresa con ese texto.</p>}
        </div>
        {vista && <Lectura key={vista.id} campana={campana} empresa={vista} correos={porEmpresa.get(vista.id) ?? []} horas={horas} onAbrir={() => onAbrir(vista.id)} onVolver={() => setElegida(null)} />}
      </div>
    </>
  )
}

function Lectura({ campana, empresa: e, correos, horas, onAbrir, onVolver }: { campana: Campana; empresa: EmpresaCampana; correos: CorreoCampana[]; horas: Map<string, string>; onAbrir: () => void; onVolver: () => void }) {
  const m = useMarketing()
  const { avisar } = useApp()
  const [paso, setPaso] = useState(correos[0]?.paso ?? 0)
  const [editando, setEditando] = useState(!e.correo)
  const [correo, setCorreo] = useState(e.correo)
  const [registrando, setRegistrando] = useState(false)
  const c = correos.find(x => x.paso === paso) ?? correos[0]
  const nuevo = correo.trim().toLowerCase()
  const valido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nuevo)
  const para = c?.para || e.correo
  const guardar = async () => {
    await m.guardarEmpresa({ ...e, correo: nuevo })
    setEditando(false)
    avisar('Correo guardado: los mensajes de esta empresa irán a esa dirección.', 'ok')
  }
  const cuando = c ? (c.enviadoEl ? `Salió ${fechaHoraCorta(c.enviadoEl)}` : c.estado === 'programado' && c.programadoPara ? `Sale ${fechaHoraCorta(c.programadoPara)}`
    : horas.has(c.id) ? `Si lo pones en marcha ahora, sale ${fechaHoraCorta(horas.get(c.id)!)}` : '') : ''

  return (
    <div className="tarjeta padded mk-lectura">
      <button className="btn sutil pequeno mk-lectura-volver" onClick={onVolver}><ArrowLeft size={14} /> Todos los correos</button>
      <div className="mk-tp-cabecera">
        <div>
          <h3>{e.empresa}</h3>
          <div className="mk-tenue">{[e.sector, e.municipio].filter(Boolean).join(' · ')}</div>
        </div>
        <button className="btn pequeno" onClick={onAbrir}><Pencil size={13} /> Cambiar el texto</button>
      </div>
      <div className="btn-grupo mk-lectura-pasos" role="tablist" aria-label="Correos de la empresa">
        {correos.map(x => <button key={x.id} type="button" role="tab" aria-selected={x.paso === c?.paso} className={x.paso === c?.paso ? 'activo' : ''} onClick={() => setPaso(x.paso)}>{CORTO[x.paso] ?? `Correo ${x.paso}`}</button>)}
      </div>
      {c && <>
        <p className="mk-nota mk-lectura-cuando"><ChipCorreo estado={c.estado} /> {CUANDO[c.paso]} {cuando && <b>{cuando}.</b>}</p>
        <dl className="mk-sobre">
          <dt>De</dt><dd>locodea. &lt;{campana.remitente}&gt;</dd>
          <dt>Para</dt>
          <dd>{editando ? (
            <span className="mk-correo-rapido">
              <input type="email" autoFocus={!!e.correo} aria-label="Correo de la empresa" placeholder="correo@empresa.com" value={correo} onChange={ev => setCorreo(ev.target.value)} onKeyDown={ev => { if (ev.key === 'Enter' && valido) void guardar() }} />
              <button className="btn primario pequeno" disabled={!valido || nuevo === e.correo} onClick={() => void guardar()}>Guardar correo</button>
              {e.correo && <button className="btn pequeno" onClick={() => { setCorreo(e.correo); setEditando(false) }}>Cancelar</button>}
            </span>
          ) : <>{e.contacto ? `${e.contacto} <${para}>` : para} {!c.enviadoEl && <button className="mk-enlace mk-cambiar" onClick={() => setEditando(true)}>Cambiar</button>}</>}</dd>
          <dt>Asunto</dt><dd><b>{c.asunto || 'Sin asunto'}</b></dd>
          {c.paso === 1 && e.tienePdf && <><dt>Adjunto</dt><dd><a href={enlacePdf(e.id)} target="_blank" rel="noreferrer"><FileText size={14} /> Propuesta de locodea. para {e.empresa}.pdf <ExternalLink size={12} /></a></dd></>}
          {c.paso === 1 && !e.tienePdf && e.propuestaUrl && <><dt>Propuesta</dt><dd><a href={e.propuestaUrl} target="_blank" rel="noreferrer">Verla publicada <ExternalLink size={12} /></a></dd></>}
        </dl>
        <div className="mk-lectura-cuerpo">{comoLlega(c, e, campana.reglas.firma)}</div>
        {c.error && <p className="mk-nota mk-error">{c.error}</p>}
      </>}
      <div className="mk-acciones">
        {e.tienePdf && <a className="btn pequeno" href={enlacePdf(e.id)} target="_blank" rel="noreferrer"><FileText size={14} /> Ver su propuesta</a>}
        {!e.permisoFecha && <button className="btn pequeno" onClick={() => setRegistrando(true)}><ShieldCheck size={14} /> Ya me dijo que sí</button>}
        {e.mensajePermiso && <button className="btn pequeno" onClick={async () => { const ok = await copiar(e.mensajePermiso); avisar(ok ? 'Mensaje de LinkedIn copiado.' : 'No se pudo copiar: está en la ficha de la empresa.', ok ? 'ok' : 'error') }}><Copy size={14} /> Copiar para LinkedIn</button>}
        {e.telefono && <a className="btn pequeno" href={`tel:${e.telefono.replace(/\s/g, '')}`}>Llamar · {e.telefono}</a>}
      </div>
      {registrando && <ModalPermiso empresa={e} onCerrar={() => setRegistrando(false)} />}
    </div>
  )
}
