/**
 * Marketing › LinkedIn: los mensajes para contactos con los que ya estás
 * conectado. Aquí no sale nada solo: copias el mensaje, abres el perfil, lo
 * pegas y lo mandas tú; después lo marcas como mandado. Va aparte de las
 * campañas de correo (ver ../linkedin.ts).
 */
import { useEffect, useState } from 'react'
import { CheckCircle2, Clock, Copy, ExternalLink, MessageSquareText, Plus, Reply, Send, Users, XCircle } from 'lucide-react'
import { useApp } from '../../store'
import { Modal, Segmentado, Vacio } from '../../ui/basicos'
import { hoy } from '../../domain/fechas'
import { useMarketing } from '../store'
import type { EmpresaCampana } from '../types'
import { esLinkedin } from '../types'
import {
  ETIQUETA_ESTADO_LINKEDIN, FRENOS_LINKEDIN, LIMITES_LINKEDIN, TIPOS_LINKEDIN, enHorario, estadoLinkedin, nombreTipoLinkedin, revisarLinkedin,
  tocaSeguimiento, diasDesde, type EstadoLinkedin,
} from '../linkedin'
import { ChipFase, Kpi, copiar } from './comunes'

type Filtro = EstadoLinkedin | 'todos'
const PREF = 'locodea.marketing.linkedin'

export default function PantallaLinkedin() {
  const m = useMarketing()
  const { avisar } = useApp()
  const [listaId, setListaId] = useState<string | null>(() => { try { return localStorage.getItem(PREF) } catch { return null } })
  const [filtro, setFiltro] = useState<Filtro>('porMandar')
  const [tipo, setTipo] = useState<string>('')
  const [nueva, setNueva] = useState(false)

  useEffect(() => { if (!m.cargado && !m.cargando) void m.cargar() }, [m])

  const listas = m.campanas.filter(esLinkedin)
  const lista = listas.find(c => c.id === listaId) ?? listas.find(c => c.activa) ?? listas[0] ?? null
  const elegir = (id: string) => { setListaId(id); try { localStorage.setItem(PREF, id) } catch { /* modo privado */ } }

  const personas = lista ? m.empresas.filter(e => e.campanaId === lista.id) : []
  const dia = hoy()
  const mandadosHoy = personas.filter(e => estadoLinkedin(e.fase) !== 'porMandar' && e.permisoFecha === dia).length

  if (m.error) {
    return <div className="pagina"><Cabecera /><Vacio icono={<MessageSquareText size={32} />} titulo="Marketing aún no está listo aquí" texto={m.error}
      accion={<button className="btn" onClick={() => void m.cargar()}>Reintentar</button>} /></div>
  }
  if (!m.cargado) return <div className="carga"><div className="spinner" /></div>

  if (!lista) {
    return (
      <div className="pagina">
        <Cabecera />
        <Vacio icono={<MessageSquareText size={32} />} titulo="Todavía no hay listas de LinkedIn"
          texto="Una lista reúne a contactos con los que ya estás conectado y el mensaje para cada uno. Los mandas tú desde LinkedIn: aquí no sale nada solo."
          accion={<button className="btn primario" onClick={() => setNueva(true)}><Plus size={15} /> Nueva lista</button>} />
        {nueva && <ModalNuevaLista onCerrar={() => setNueva(false)} onCreada={elegir} />}
      </div>
    )
  }

  const cuenta = (f: Filtro) => personas.filter(e => f === 'todos' || estadoLinkedin(e.fase) === f).length
  const seguimientos = personas.filter(e => tocaSeguimiento(e, dia)).length
  const visibles = personas
    .filter(e => filtro === 'todos' || estadoLinkedin(e.fase) === filtro)
    .filter(e => !tipo || e.tipoPropuesta === tipo)
    .sort((a, b) => (b.puntuacion ?? 0) - (a.puntuacion ?? 0) || a.creadoEl.localeCompare(b.creadoEl))
  const horario = enHorario(new Date())
  const tope = mandadosHoy >= FRENOS_LINKEDIN.porDia

  return (
    <div className="pagina mk-pagina">
      <Cabecera>
        {listas.length > 1 && (
          <select className="mk-select" value={lista.id} onChange={e => elegir(e.target.value)} aria-label="Lista de LinkedIn">
            {listas.map(c => <option key={c.id} value={c.id}>{c.nombre}{c.activa ? '' : ' (cerrada)'}</option>)}
          </select>
        )}
        <button className="btn" onClick={() => setNueva(true)}><Plus size={15} /> Lista</button>
      </Cabecera>

      <div className="mk-pestanas">
        <b className="mk-pestana-titulo">{lista.nombre}</b>
        <span className="chip contorno">Lo mandas tú desde LinkedIn</span>
        <span className="chip contorno">Fuera del envío automático de correo</span>
      </div>
      {lista.descripcion && <p className="mk-nota">{lista.descripcion}</p>}

      <section className="mk-kpis">
        <Kpi icono={<Users size={16} />} etiqueta="Por mandar" valor={String(cuenta('porMandar'))} pie={`de ${personas.length} contactos`} />
        <Kpi icono={<Send size={16} />} etiqueta="Mandados hoy" valor={`${mandadosHoy} / ${FRENOS_LINKEDIN.porDia}`} pie="Como mucho 4 al día para cuidar la cuenta" destacado={tope} />
        <Kpi icono={<Clock size={16} />} etiqueta="Esperando respuesta" valor={String(cuenta('mandado'))} pie={seguimientos ? `${seguimientos} con el seguimiento pendiente` : 'Seguimiento a los 7 días'} />
        <Kpi icono={<CheckCircle2 size={16} />} etiqueta="Respondieron" valor={String(cuenta('respondio'))} pie={`${cuenta('cerrado')} cerrado(s)`} />
      </section>

      <p className={`mk-nota ${horario && !tope ? '' : 'mk-error'}`}>
        {tope ? `Hoy ya llevas ${mandadosHoy}: deja el resto para mañana.`
          : horario ? 'Buen momento para mandar: de lunes a viernes, de 9 a 14 o de 16 a 19.'
            : 'Ahora no es buen momento: manda de lunes a viernes, de 9 a 14 o de 16 a 19.'}
        {' '}Copia el mensaje, abre el perfil, pégalo y envíalo tú. Después, «Ya lo he mandado».
      </p>

      <div className="mk-herramientas mk-li-herr">
        <Segmentado<Filtro> valor={filtro} onCambio={setFiltro} etiqueta="Estado" opciones={[
          { valor: 'porMandar', etiqueta: `Por mandar (${cuenta('porMandar')})` },
          { valor: 'mandado', etiqueta: `Mandados (${cuenta('mandado')})` },
          { valor: 'respondio', etiqueta: `Respondieron (${cuenta('respondio')})` },
          { valor: 'cerrado', etiqueta: `Cerrados (${cuenta('cerrado')})` },
          { valor: 'todos', etiqueta: 'Todos' },
        ]} />
        <div className="mk-fases">
          <button className={`chip ${!tipo ? 'acento' : 'contorno'}`} onClick={() => setTipo('')}>Todos los tipos</button>
          {TIPOS_LINKEDIN.map(t => <button key={t.codigo} title={t.ayuda} className={`chip ${tipo === t.codigo ? 'acento' : 'contorno'}`} onClick={() => setTipo(t.codigo)}>{t.nombre}</button>)}
        </div>
      </div>

      {!visibles.length
        ? <p className="mk-nota">No hay nadie en este apartado.</p>
        : <div className="mk-permisos">{visibles.map(e => <TarjetaContacto key={e.id} persona={e} onAviso={avisar} />)}</div>}

      {nueva && <ModalNuevaLista onCerrar={() => setNueva(false)} onCreada={elegir} />}
    </div>
  )
}

function Cabecera({ children }: { children?: React.ReactNode }) {
  return (
    <div className="titulo-pagina">
      <div>
        <h1>LinkedIn.</h1>
        <div className="sub">Mensajes para tus contactos de LinkedIn. Los mandas tú, a mano; aquí se preparan, se revisan y se apunta qué pasó.</div>
      </div>
      {children && <div className="acciones">{children}</div>}
    </div>
  )
}

function Revision({ texto, nombre, respuesta }: { texto: string; nombre: string; respuesta: boolean }) {
  const r = revisarLinkedin(texto, { nombre, respuesta })
  const [a, b] = LIMITES_LINKEDIN.ideal
  const ok = !r.errores.length && !r.avisos.length
  return (
    <div className="mk-li-revision">
      <span className={`chip pequeno ${r.caracteres >= a && r.caracteres <= b ? 'ok' : r.caracteres > LIMITES_LINKEDIN.max ? 'error' : 'aviso'}`}>{r.caracteres} caracteres</span>
      {ok && <span className="chip pequeno ok">Revisado: cumple las reglas</span>}
      {(!!r.errores.length || !!r.avisos.length) && (
        <ul className="mk-revision">
          {r.errores.map(x => <li key={x} className="error">{x}</li>)}
          {r.avisos.map(x => <li key={x}>{x}</li>)}
        </ul>
      )}
    </div>
  )
}

function TarjetaContacto({ persona: e, onAviso }: { persona: EmpresaCampana; onAviso: ReturnType<typeof useApp>['avisar'] }) {
  const m = useMarketing()
  const [mensaje, setMensaje] = useState(e.mensajePermiso)
  const [seguimiento, setSeguimiento] = useState(e.guion)
  const [notas, setNotas] = useState(e.notas)
  const [respuesta, setRespuesta] = useState(false)
  const [detalle, setDetalle] = useState(false)

  const estado = estadoLinkedin(e.fase)
  const esRespuesta = /contest|respond/i.test(e.senales)
  const dias = diasDesde(e.permisoFecha, hoy())
  const guardar = (cambios: Partial<EmpresaCampana>) => m.guardarEmpresa({ ...e, ...cambios })
  const copiarTexto = async (t: string, que: string) => onAviso((await copiar(t)) ? `${que} copiado. Pégalo en LinkedIn y envíalo tú.` : 'No se pudo copiar: selecciónalo a mano.', 'ok')
  const errores = revisarLinkedin(mensaje, { nombre: e.contacto, respuesta: esRespuesta }).errores.length

  return (
    <div className="tarjeta padded mk-li">
      <div className="mk-tp-cabecera">
        <div>
          <b className="mk-li-nombre">{e.contacto}</b>
          <div className="mk-tenue">{[e.cargo, e.empresa, e.municipio].filter(Boolean).join(' · ')}</div>
        </div>
        <div className="mk-acciones">
          <span className="chip pequeno contorno">{nombreTipoLinkedin(e.tipoPropuesta)}</span>
          {estado === 'porMandar' ? <span className="chip pequeno acento">{e.senales || 'Por mandar'}</span>
            : estado === 'mandado' ? <span className="chip pequeno aviso punto">{ETIQUETA_ESTADO_LINKEDIN.mandado}</span> : <ChipFase fase={e.fase} />}
        </div>
      </div>

      {e.tituloPropuesta && <p className="mk-nota"><b>Qué ofrecerle:</b> {e.tituloPropuesta}</p>}
      {e.investigacion && (
        <button className="mk-enlace mk-li-mas" onClick={() => setDetalle(!detalle)}>{detalle ? 'Ocultar por qué' : 'Por qué escribirle'}</button>
      )}
      {detalle && <p className="mk-nota">{e.investigacion}</p>}

      {estado === 'porMandar' && <>
        <div className="mk-tenue mk-etq">{esRespuesta ? 'Tu respuesta' : 'Primer mensaje'}</div>
        <textarea className="mk-cuerpo mk-li-texto" value={mensaje} onChange={ev => setMensaje(ev.target.value)}
          onBlur={() => { if (mensaje !== e.mensajePermiso) void guardar({ mensajePermiso: mensaje }) }} />
        <Revision texto={mensaje} nombre={e.contacto} respuesta={esRespuesta} />
        <div className="mk-acciones mk-li-acciones">
          <button className="btn primario pequeno" disabled={!!errores} title={errores ? 'Corrige los errores antes de mandarlo' : ''} onClick={() => void copiarTexto(mensaje, 'Mensaje')}><Copy size={14} /> Copiar mensaje</button>
          {e.linkedin && <a className="btn pequeno" href={e.linkedin} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Abrir perfil</a>}
          <button className="btn pequeno" onClick={() => void guardar({ fase: 'secuencia', permisoFecha: hoy(), mensajePermiso: mensaje })}><CheckCircle2 size={14} /> Ya lo he mandado</button>
        </div>
      </>}

      {estado === 'mandado' && <>
        <p className="mk-nota">Mandado {dias === 0 ? 'hoy' : dias === 1 ? 'ayer' : `hace ${dias} días`}{e.permisoFecha ? ` (${e.permisoFecha.split('-').reverse().join('/')})` : ''}.
          {tocaSeguimiento(e, hoy()) ? ' Ya toca el seguimiento.' : ' Si no contesta, el seguimiento a los 7 días.'}</p>
        <details className="mk-li-enviado"><summary>Lo que le mandaste</summary><blockquote className="mk-mensaje">{e.mensajePermiso}</blockquote></details>
        {!!seguimiento.trim() && <>
          <div className="mk-tenue mk-etq">Seguimiento</div>
          <textarea className="mk-cuerpo mk-li-texto corto" value={seguimiento} onChange={ev => setSeguimiento(ev.target.value)}
            onBlur={() => { if (seguimiento !== e.guion) void guardar({ guion: seguimiento }) }} />
        </>}
        <div className="mk-acciones mk-li-acciones">
          {!!seguimiento.trim() && <button className="btn pequeno" onClick={() => void copiarTexto(seguimiento, 'Seguimiento')}><Copy size={14} /> Copiar seguimiento</button>}
          {e.linkedin && <a className="btn pequeno" href={e.linkedin} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Abrir perfil</a>}
          <button className="btn primario pequeno" onClick={() => setRespuesta(true)}><Reply size={14} /> Ha contestado</button>
          <button className="btn pequeno" onClick={() => void m.cambiarFase(e.id, 'noInteresa')}><XCircle size={14} /> No le interesa</button>
          <button className="btn pequeno" onClick={() => void guardar({ fase: 'propuesta', permisoFecha: null })}>Deshacer</button>
        </div>
      </>}

      {(estado === 'respondio' || estado === 'cerrado') && <>
        {e.respuesta && <><div className="mk-tenue mk-etq">Lo que contestó</div><blockquote className="mk-mensaje">{e.respuesta}</blockquote></>}
        <div className="mk-acciones mk-li-acciones">
          {e.linkedin && <a className="btn pequeno" href={e.linkedin} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Abrir perfil</a>}
          {e.fase !== 'reunion' && estado === 'respondio' && <button className="btn pequeno" onClick={() => void m.cambiarFase(e.id, 'reunion')}>Hay reunión</button>}
          {e.fase !== 'cliente' && estado === 'respondio' && <button className="btn pequeno" onClick={() => void m.cambiarFase(e.id, 'cliente')}>Es cliente</button>}
          {estado === 'respondio' && <button className="btn pequeno" onClick={() => void m.cambiarFase(e.id, 'noInteresa')}>No le interesa</button>}
          <button className="btn pequeno" onClick={() => void m.cambiarFase(e.id, 'secuencia')}>Volver a «Mandado»</button>
        </div>
      </>}

      <input className="mk-li-notas" placeholder="Notas (qué te dijo, cuándo volver a escribir…)" value={notas} onChange={ev => setNotas(ev.target.value)}
        onBlur={() => { if (notas !== e.notas) void guardar({ notas }) }} />

      {respuesta && <ModalRespuesta persona={e} onCerrar={() => setRespuesta(false)} />}
    </div>
  )
}

function ModalRespuesta({ persona, onCerrar }: { persona: EmpresaCampana; onCerrar: () => void }) {
  const m = useMarketing()
  const [texto, setTexto] = useState('')
  const [reunion, setReunion] = useState(false)
  return (
    <Modal titulo={`Qué contestó ${persona.contacto.split(' ')[0]}`} onCerrar={onCerrar}
      pie={<><button className="btn" onClick={onCerrar}>Cancelar</button>
        <button className="btn primario" onClick={async () => { await m.marcarRespuesta(persona.id, texto.trim(), reunion ? 'reunion' : 'respondio'); onCerrar() }}>Guardar</button></>}>
      <div className="mk-form">
        <textarea className="mk-cuerpo" placeholder="Pega aquí su respuesta o un resumen" value={texto} onChange={ev => setTexto(ev.target.value)} />
        <label className="mk-dias"><input type="checkbox" checked={reunion} onChange={ev => setReunion(ev.target.checked)} style={{ width: 'auto', height: 'auto' }} /> Ya hay reunión</label>
      </div>
    </Modal>
  )
}

function ModalNuevaLista({ onCerrar, onCreada }: { onCerrar: () => void; onCreada: (id: string) => void }) {
  const m = useMarketing()
  const [nombre, setNombre] = useState('')
  return (
    <Modal titulo="Nueva lista de LinkedIn" onCerrar={onCerrar}
      pie={<><button className="btn" onClick={onCerrar}>Cancelar</button>
        <button className="btn primario" disabled={!nombre.trim()} onClick={async () => { const c = await m.crearCampana(nombre.trim(), 'linkedin'); onCreada(c.id); onCerrar() }}>Crear</button></>}>
      <div className="mk-form">
        <input placeholder="Por ejemplo: Contactos de enero" value={nombre} onChange={ev => setNombre(ev.target.value)} autoFocus />
        <p className="mk-nota">La lista va aparte de las campañas de correo: no se pone en marcha ni sale nada sola. Las personas y sus mensajes los carga Claude con la skill de prospección.</p>
      </div>
    </Modal>
  )
}
