/**
 * Marketing: campañas de captación con permiso previo.
 *
 * Cuatro pestañas para una campaña:
 *  - Campaña: el play/pausa, el modo (borradores u envío real), el embudo y la cola de envíos.
 *  - Empresas: la lista por fases, la importación del CSV y la ficha de cada una.
 *  - Preparar el envío: lo que falta a cada empresa para que salga la pregunta (correo y propuesta
 *    publicada), lo que le llegará y, si ya dijo que sí por otro canal, apuntarlo.
 *  - Resultados: el % de acierto por tipo de desarrollo gratuito, sector y canal.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BarChart3, CheckCircle2, Clock, Copy, ExternalLink, Mail, MailCheck, Pause, Play, Plus, Search, ShieldCheck, Upload, Users,
} from 'lucide-react'
import { useApp } from '../../store'
import { Campo, Modal, Segmentado, Vacio, confirmar } from '../../ui/basicos'
import { hoy } from '../../domain/fechas'
import { useMarketing } from '../store'
import type { CanalPermiso, CorreoCampana, EmpresaCampana, Fase, ModoSalida } from '../types'
import { ETIQUETA_CANAL, ETIQUETA_FASE, FASES, enlacePdf, esLinkedin, nombrePaso, nombreTipo } from '../types'
import { embudo, porGrupo } from '../metricas'
import { faltaPara, tienePropuesta } from '../calendario'
import { importarEmpresas } from '../importar'
import { ChipCorreo, ChipFase, Kpi, copiar, fechaHoraCorta, porcentaje } from './comunes'
import { FichaEmpresa } from './FichaEmpresa'

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const nombreDias = (d: number[]) => { const o = [...d].sort(); const seguidos = o.every((x, i) => !i || x === o[i - 1] + 1); return o.length > 2 && seguidos ? `De ${DIAS[o[0]]} a ${DIAS[o[o.length - 1]]}` : o.map(x => DIAS[x]).join(', ').replace(/^./, c => c.toUpperCase()) }

export type Pestana = 'campana' | 'empresas' | 'permiso' | 'resultados'
const PREF_CAMPANA = 'locodea.marketing.campana'

export default function PantallaMarketing({ pestana = 'campana' }: { pestana?: Pestana }) {
  const m = useMarketing()
  const { avisar } = useApp()
  const [campanaId, setCampanaId] = useState<string | null>(() => { try { return localStorage.getItem(PREF_CAMPANA) } catch { return null } })
  const [abierta, setAbierta] = useState<string | null>(null)
  const [nueva, setNueva] = useState(false)

  useEffect(() => { if (!m.cargado && !m.cargando) void m.cargar() }, [m])

  // Las listas de LinkedIn van en su propio apartado: aquí solo las campañas de correo.
  const deCorreo = m.campanas.filter(c => !esLinkedin(c))
  const activas = deCorreo.filter(c => c.activa)
  const campana = deCorreo.find(c => c.id === campanaId) ?? activas[0] ?? deCorreo[0] ?? null
  const elegir = (id: string) => { setCampanaId(id); try { localStorage.setItem(PREF_CAMPANA, id) } catch { /* modo privado */ } }

  if (m.error) {
    return (
      <div className="pagina">
        <Cabecera />
        <Vacio icono={<Mail size={32} />} titulo="Marketing aún no está listo aquí"
          texto={`${m.error} Hay que crear las tablas con scripts/marketing-esquema.mjs y añadirlas como fuentes de datos de la app.`}
          accion={<button className="btn" onClick={() => void m.cargar()}>Reintentar</button>} />
      </div>
    )
  }
  if (!m.cargado) return <div className="carga"><div className="spinner" /></div>

  const empresaAbierta = abierta ? m.empresas.find(e => e.id === abierta) ?? null : null
  if (empresaAbierta) return <FichaEmpresa empresa={empresaAbierta} onVolver={() => setAbierta(null)} />

  if (!campana) {
    return (
      <div className="pagina">
        <Cabecera />
        <Vacio icono={<Mail size={32} />} titulo="Todavía no hay campañas"
          texto="Una campaña es una lista de empresas que quieres captar. Crea la primera y carga las empresas desde un CSV."
          accion={<button className="btn primario" onClick={() => setNueva(true)}><Plus size={15} /> Nueva campaña</button>} />
        {nueva && <ModalNuevaCampana onCerrar={() => setNueva(false)} onCreada={elegir} />}
      </div>
    )
  }

  const empresas = m.empresas.filter(e => e.campanaId === campana.id)
  const ids = new Set(empresas.map(e => e.id))
  const correos = m.correos.filter(c => ids.has(c.empresaId))
  const pendientesPermiso = empresas.filter(e => e.fase === 'propuesta' && faltaPara(e, correos).length).length

  const play = async () => {
    if (campana.modo === 'real' && !(await confirmar('¿Poner en marcha con envío real?', {
      texto: 'Saldrá sola la pregunta a las empresas con la propuesta guardada, por tandas pequeñas, y la propuesta a las que contesten que sí. Nadie lo revisa antes: sale desde el buzón de la campaña, a su hora.', aceptar: 'Poner en marcha',
    }))) return
    const n = await m.arrancar(campana.id)
    avisar(n ? `En marcha: ${n} correo(s) programado(s).` : 'En marcha, pero no hay nada que enviar: hace falta la propuesta guardada y el correo de la persona.')
  }

  return (
    <div className="pagina mk-pagina">
      <Cabecera>
        <select className="mk-select" value={campana.id} onChange={e => elegir(e.target.value)} aria-label="Campaña">
          {deCorreo.map(c => <option key={c.id} value={c.id}>{c.nombre}{c.activa ? '' : ' (cerrada)'}</option>)}
        </select>
        <button className="btn" onClick={() => setNueva(true)}><Plus size={15} /> Campaña</button>
        {campana.enMarcha
          ? <button className="btn mk-pausa" onClick={() => void m.pausar(campana.id)}><Pause size={15} /> Pausar</button>
          : <button className="btn primario" onClick={() => void play()}><Play size={15} /> Poner en marcha</button>}
      </Cabecera>

      <div className="mk-pestanas">
        <b className="mk-pestana-titulo">{{ campana: 'Campaña', empresas: `Empresas a captar (${empresas.length})`, permiso: `Preparar el envío${pendientesPermiso ? ` (${pendientesPermiso} por completar)` : ''}`, resultados: 'Resultados' }[pestana]}</b>
        <span className={`chip ${campana.enMarcha ? 'ok punto' : 'contorno'}`}>{campana.enMarcha ? 'En marcha' : 'En pausa'}</span>
        <span className={`chip ${campana.modo === 'real' ? 'error' : 'acento'}`}>{campana.modo === 'real' ? 'Envío real' : 'Borradores en Outlook'}</span>
      </div>

      {!campana.enMarcha && campana.reglas.pausa && (
        <p className="mk-nota mk-error">Power Automate paró la campaña: {campana.reglas.pausa}. Revisa las empresas en No contactar y los errores antes de volver a ponerla en marcha.</p>
      )}
      {pestana === 'campana' && <VistaCampana campanaId={campana.id} empresas={empresas} correos={correos} onAbrir={setAbierta} />}
      {pestana === 'empresas' && <VistaEmpresas campanaId={campana.id} empresas={empresas} onAbrir={setAbierta} />}
      {pestana === 'permiso' && <VistaPermiso empresas={empresas} correos={correos} onAbrir={setAbierta} />}
      {pestana === 'resultados' && <VistaResultados empresas={empresas} correos={correos} />}

      {nueva && <ModalNuevaCampana onCerrar={() => setNueva(false)} onCreada={elegir} />}
    </div>
  )
}

function Cabecera({ children }: { children?: React.ReactNode }) {
  return (
    <div className="titulo-pagina">
      <div>
        <h1>Marketing.</h1>
        <div className="sub">De la lista de empresas al cliente: desarrollo gratuito, permiso y correos que salen solos.</div>
      </div>
      {children && <div className="acciones">{children}</div>}
    </div>
  )
}

// ─────────────────────────────────────────────── Campaña

function VistaCampana({ campanaId, empresas, correos, onAbrir }: { campanaId: string; empresas: EmpresaCampana[]; correos: ReturnType<typeof useMarketing>['correos']; onAbrir: (id: string) => void }) {
  const m = useMarketing()
  const campana = m.campanas.find(c => c.id === campanaId)!
  const e = embudo(empresas, correos)
  const nombre = new Map(empresas.map(x => [x.id, x.empresa]))
  const cola = correos.filter(c => c.estado === 'programado').sort((a, b) => (a.programadoPara ?? '').localeCompare(b.programadoPara ?? '')).slice(0, 12)
  const ultimos = correos.filter(c => c.enviadoEl).sort((a, b) => (b.enviadoEl ?? '').localeCompare(a.enviadoEl ?? '')).slice(0, 6)
  const errores = correos.filter(c => c.estado === 'error')

  const cambiarModo = async (modo: ModoSalida) => {
    if (modo === 'real' && !(await confirmar('¿Pasar a envío real?', {
      texto: 'Hasta ahora cada correo se quedaba como borrador en Outlook para revisarlo. En envío real salen solos. Hazlo cuando hayas revisado varios borradores.', aceptar: 'Pasar a envío real', peligro: true,
    }))) return
    await m.guardarCampana({ ...campana, modo })
  }

  return (
    <>
      <section className="mk-kpis">
        <Kpi icono={<Users size={16} />} etiqueta="Empresas" valor={String(e.cargadas)} pie={`${e.preparadas} con desarrollo gratuito`} />
        <Kpi icono={<ShieldCheck size={16} />} etiqueta="Con permiso" valor={String(e.conPermiso)} pie={`${porcentaje(e.tasaPermiso)} de las preparadas`} />
        <Kpi icono={<MailCheck size={16} />} etiqueta="Respondieron" valor={String(e.respondieron)} pie={`${porcentaje(e.tasaRespuesta)} de ${e.contactadas} contactadas`} destacado />
        <Kpi icono={<CheckCircle2 size={16} />} etiqueta="Reuniones" valor={String(e.reuniones)} pie={`${e.clientes} cliente(s) · ${e.bajas} baja(s)`} />
      </section>

      <div className="mk-dos">
        <div className="tarjeta padded">
          <div className="tarjeta-cabecera"><h3>Próximos envíos</h3><span className="sub">{campana.enMarcha ? 'Salen solos a su hora' : 'La campaña está en pausa'}</span></div>
          {!cola.length ? <p className="mk-nota">Nada en cola. Con la campaña en marcha se programa la pregunta de cada empresa con la propuesta guardada y correo, y la propuesta cuando dicen que sí.</p> : (
            <table className="tabla mk-tabla">
              <tbody>
                {cola.map(c => (
                  <tr key={c.id} onClick={() => onAbrir(c.empresaId)} className="mk-fila">
                    <td className="mk-hora"><Clock size={13} /> {fechaHoraCorta(c.programadoPara)}</td>
                    <td><b>{nombre.get(c.empresaId)}</b><div className="mk-tenue">{nombrePaso(c.paso)} · {c.asunto}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!!ultimos.length && <>
            <div className="tarjeta-cabecera mk-separa"><h3>Últimos enviados</h3></div>
            <table className="tabla mk-tabla"><tbody>
              {ultimos.map(c => (
                <tr key={c.id} onClick={() => onAbrir(c.empresaId)} className="mk-fila">
                  <td className="mk-hora">{fechaHoraCorta(c.enviadoEl)}</td>
                  <td><b>{nombre.get(c.empresaId)}</b><div className="mk-tenue">{nombrePaso(c.paso)}</div></td>
                  <td><ChipCorreo estado={c.estado} /></td>
                </tr>
              ))}
            </tbody></table>
          </>}
          {!!errores.length && <p className="mk-nota mk-error">{errores.length} correo(s) con error: ábrelos desde Empresas para ver qué pasó.</p>}
        </div>

        <div className="tarjeta padded mk-reglas">
          <div className="tarjeta-cabecera"><h3>Cómo sale</h3></div>
          <Campo label="Modo">
            <Segmentado valor={campana.modo} onCambio={v => void cambiarModo(v)} etiqueta="Modo" opciones={[{ valor: 'borradores', etiqueta: 'Borradores en Outlook' }, { valor: 'real', etiqueta: 'Envío real' }]} />
          </Campo>
          <p className="mk-nota">Sale como <b>{campana.remitente}</b> (lo envía admin@ con permiso «Enviar como»). {nombreDias(campana.reglas.dias)}, de {campana.reglas.ventanas.join(' y ')}.
            Por tandas: {campana.reglas.rampa.join(' → ')} correos al día, una semana cada tanda; {campana.reglas.esperaMin}–{campana.reglas.esperaMax} min entre correos; un primer correo al día por empresa; como mucho {campana.reglas.topePreguntas ?? 200} preguntas en la campaña.</p>
          <p className="mk-nota">Con la campaña en marcha no hace falta abrir la app. Power Automate manda la pregunta, lee las respuestas en {campana.remitente} y en admin@ y, si contestan con interés, apunta el permiso y manda la propuesta con dos seguimientos. Si dicen que no o escriben «baja», se para. Si en una semana hay 3 rebotes o bajas, o 3 errores en un día, pausa la campaña solo. No se mide la apertura (sin píxel).</p>
          <Campo label="Remitente">
            <input defaultValue={campana.remitente} onBlur={ev => { const v = ev.target.value.trim(); if (v && v !== campana.remitente) void m.guardarCampana({ ...campana, remitente: v }) }} />
          </Campo>
        </div>
      </div>
    </>
  )
}

// ─────────────────────────────────────────────── Empresas

function VistaEmpresas({ campanaId, empresas, onAbrir }: { campanaId: string; empresas: EmpresaCampana[]; onAbrir: (id: string) => void }) {
  const m = useMarketing()
  const { avisar } = useApp()
  const [fase, setFase] = useState<Fase | 'todas'>('todas')
  const [texto, setTexto] = useState('')
  const entrada = useRef<HTMLInputElement>(null)
  const q = texto.trim().toLowerCase()
  const visibles = useMemo(() => empresas
    .filter(e => fase === 'todas' || e.fase === fase)
    .filter(e => !q || `${e.empresa} ${e.contacto} ${e.sector} ${e.municipio}`.toLowerCase().includes(q))
    .sort((a, b) => FASES.indexOf(a.fase) - FASES.indexOf(b.fase) || (b.puntuacion ?? 0) - (a.puntuacion ?? 0) || a.empresa.localeCompare(b.empresa)),
  [empresas, fase, q])
  const cuenta = (f: Fase) => empresas.filter(e => e.fase === f).length

  const importar = async (archivo: File) => {
    const r = importarEmpresas(await archivo.text(), m.empresas.filter(e => e.campanaId === campanaId))
    if (!r.nuevas.length) { avisar(`No hay empresas nuevas en el archivo${r.repetidas ? ` (${r.repetidas} ya estaban)` : ''}. ¿Tiene una columna «Empresa»?`, 'error'); return }
    const n = await m.anadirEmpresas(campanaId, r.nuevas)
    avisar(`${n} empresa(s) cargada(s)${r.repetidas ? `, ${r.repetidas} repetida(s) saltada(s)` : ''}.`)
  }

  return (
    <>
      <div className="herramientas mk-herramientas">
        <div className="mk-fases">
          <button className={`chip ${fase === 'todas' ? 'activo' : ''}`} onClick={() => setFase('todas')}>Todas · {empresas.length}</button>
          {FASES.filter(f => cuenta(f)).map(f => (
            <button key={f} className={`chip ${fase === f ? 'activo' : ''}`} onClick={() => setFase(f)}>{ETIQUETA_FASE[f]} · {cuenta(f)}</button>
          ))}
        </div>
        <label className="buscar-ia"><Search size={16} /><input value={texto} onChange={ev => setTexto(ev.target.value)} placeholder="Buscar empresa, contacto, sector…" /></label>
        <input ref={entrada} type="file" accept=".csv,text/csv" hidden onChange={ev => { const f = ev.target.files?.[0]; ev.target.value = ''; if (f) void importar(f) }} />
        <button className="btn" onClick={() => entrada.current?.click()}><Upload size={15} /> Importar CSV</button>
      </div>

      {!empresas.length ? (
        <Vacio icono={<Upload size={32} />} titulo="Carga las empresas"
          texto="Un CSV con una fila por empresa. Columnas que se reconocen: Empresa, Web, Sector, Municipio, Empleados, Contacto, Cargo, Correo, Teléfono, LinkedIn y Notas."
          accion={<button className="btn primario" onClick={() => entrada.current?.click()}><Upload size={15} /> Importar CSV</button>} />
      ) : (
        <div className="tarjeta mk-lista">
          <table className="tabla mk-tabla">
            <thead><tr><th>Empresa</th><th>Fase</th><th>Desarrollo gratuito</th><th>Contacto</th><th>Municipio</th><th className="num">Puntos</th></tr></thead>
            <tbody>
              {visibles.map(e => (
                <tr key={e.id} className="mk-fila" onClick={() => onAbrir(e.id)}>
                  <td><b>{e.empresa}</b><div className="mk-tenue">{e.sector || '—'}{e.empleados ? ` · ${e.empleados} pers.` : ''}</div></td>
                  <td><ChipFase fase={e.fase} /></td>
                  <td className="mk-tenue">{e.tipoPropuesta ? nombreTipo(e.tipoPropuesta) : '—'}</td>
                  <td>{e.contacto || <span className="mk-tenue">—</span>}<div className="mk-tenue">{e.cargo}</div></td>
                  <td className="mk-tenue">{e.municipio || '—'}</td>
                  <td className="num">{e.puntuacion ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

// ─────────────────────────────────────────────── Preparar el envío

function VistaPermiso({ empresas, correos, onAbrir }: { empresas: EmpresaCampana[]; correos: CorreoCampana[]; onAbrir: (id: string) => void }) {
  const lista = empresas.filter(e => e.fase === 'propuesta')
    .sort((a, b) => faltaPara(b, correos).length - faltaPara(a, correos).length || (b.puntuacion ?? 0) - (a.puntuacion ?? 0))
  if (!lista.length) return <Vacio icono={<ShieldCheck size={32} />} titulo="No hay empresas por preparar" texto="Aquí salen las empresas con el desarrollo gratuito hecho. Primero pasa la skill propuestas-locodea por las empresas cargadas." />
  const listas = lista.filter(e => !faltaPara(e, correos).length).length
  return (
    <div className="mk-permisos">
      <div className="tarjeta padded mk-pasos-envio">
        <b>Qué tienes que hacer aquí</b>
        <ol>
          <li>Que cada empresa tenga <b>el correo de la persona</b> (escríbelo abajo si falta) y <b>su propuesta guardada</b> (en PDF o publicada).</li>
          <li>Pulsa <b>Poner en marcha</b>. La pregunta («os hemos preparado esto, ¿os lo mando?») sale sola por correo, por tandas: 10 al día la primera semana y hasta 40 después.</li>
          <li>Si contestan que sí, Power Automate les manda la propuesta y dos seguimientos. Si dicen que no o «baja», se para.</li>
        </ol>
        <p className="mk-nota">¿Ya te dijo que sí por LinkedIn, por teléfono o en persona? Pulsa <b>Ya me dijo que sí</b>: no se le pregunta y recibe directamente la propuesta.</p>
        <span className={`chip ${listas === lista.length ? 'ok' : 'acento'}`}>{listas} de {lista.length} listas para salir</span>
      </div>
      {lista.map(e => <TarjetaPermiso key={e.id} empresa={e} correos={correos} onAbrir={() => onAbrir(e.id)} />)}
    </div>
  )
}

function TarjetaPermiso({ empresa: e, correos, onAbrir }: { empresa: EmpresaCampana; correos: CorreoCampana[]; onAbrir: () => void }) {
  const m = useMarketing()
  const [registrando, setRegistrando] = useState(false)
  const [otroCanal, setOtroCanal] = useState(false)
  const [correo, setCorreo] = useState('')
  const [contacto, setContacto] = useState(e.contacto)
  const { avisar } = useApp()
  const falta = faltaPara(e, correos)
  const pregunta = correos.find(c => c.empresaId === e.id && c.paso === 0)
  const valido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo.trim())
  const guardarCorreo = async () => {
    await m.guardarEmpresa({ ...e, correo: correo.trim(), contacto: contacto.trim() })
    avisar('Correo guardado.', 'ok')
  }
  return (
    <div className="tarjeta padded mk-tarjeta-permiso">
      <div className="mk-tp-cabecera">
        <div>
          <button className="mk-enlace" onClick={onAbrir}><b>{e.empresa}</b></button>
          <div className="mk-tenue">{e.contacto || 'Sin contacto'}{e.cargo ? ` · ${e.cargo}` : ''}{e.municipio ? ` · ${e.municipio}` : ''}</div>
        </div>
        {falta.length
          ? <span className="chip acento pequeno">Le falta {falta.join(' y ')}</span>
          : <span className="chip ok pequeno"><CheckCircle2 size={12} /> Lista para salir</span>}
      </div>
      <ul className="mk-checklist">
        <li className={tienePropuesta(e) ? 'ok' : ''}>{tienePropuesta(e) ? <CheckCircle2 size={15} /> : <Clock size={15} />} {e.tienePdf ? 'Propuesta en PDF: se adjunta sola si contesta que sí' : 'Propuesta guardada'}
          {e.tienePdf && <a className="mk-enlace" href={enlacePdf(e.id)} target="_blank" rel="noreferrer"> · abrir el PDF <ExternalLink size={12} /></a>}
          {e.propuestaUrl && <a className="mk-enlace" href={e.propuestaUrl} target="_blank" rel="noreferrer"> · verla <ExternalLink size={12} /></a>}</li>
        <li className={e.correo ? 'ok' : ''}>{e.correo ? <CheckCircle2 size={15} /> : <Clock size={15} />} Correo de la persona{e.correo ? `: ${e.correo}` : ''}</li>
        <li className={pregunta ? 'ok' : ''}>{pregunta ? <CheckCircle2 size={15} /> : <Clock size={15} />} La pregunta escrita</li>
      </ul>
      {!e.correo && (
        <div className="mk-correo-rapido">
          <input placeholder="Nombre de la persona" value={contacto} onChange={ev => setContacto(ev.target.value)} />
          <input type="email" placeholder="correo@empresa.com" value={correo} onChange={ev => setCorreo(ev.target.value)} />
          <button className="btn primario pequeno" disabled={!valido} onClick={() => void guardarCorreo()}>Guardar correo</button>
        </div>
      )}
      {pregunta && <><div className="mk-tenue mk-etq">Lo que le llegará: «{pregunta.asunto}»</div><blockquote className="mk-mensaje">{pregunta.cuerpo}</blockquote></>}
      <div className="mk-acciones">
        <button className="btn pequeno" onClick={() => setOtroCanal(v => !v)}>{otroCanal ? 'Ocultar LinkedIn y teléfono' : 'Contactar por LinkedIn o teléfono'}</button>
        <button className="btn pequeno" onClick={() => setRegistrando(true)}><ShieldCheck size={14} /> Ya me dijo que sí</button>
      </div>
      {otroCanal && (
        <div className="mk-otro-canal">
          {e.mensajePermiso && <blockquote className="mk-mensaje">{e.mensajePermiso}</blockquote>}
          <div className="mk-acciones">
            {e.mensajePermiso && <button className="btn pequeno" onClick={async () => avisar((await copiar(e.mensajePermiso)) ? 'Mensaje copiado.' : 'No se pudo copiar: selecciónalo a mano.', 'ok')}><Copy size={14} /> Copiar mensaje</button>}
            {e.linkedin && <a className="btn pequeno" href={e.linkedin} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Abrir LinkedIn</a>}
            {e.telefono && <a className="btn pequeno" href={`tel:${e.telefono.replace(/\s/g, '')}`}>Llamar · {e.telefono}</a>}
          </div>
        </div>
      )}
      {registrando && <ModalPermiso empresa={e} onCerrar={() => setRegistrando(false)} />}
    </div>
  )
}

export function ModalPermiso({ empresa, onCerrar }: { empresa: EmpresaCampana; onCerrar: () => void }) {
  const m = useMarketing()
  const { avisar } = useApp()
  const [canal, setCanal] = useState<CanalPermiso>('linkedin')
  const [fecha, setFecha] = useState(hoy())
  const [nota, setNota] = useState('')
  const sinCorreo = !empresa.correo
  const guardar = async () => {
    const n = await m.registrarPermiso(empresa.id, canal, fecha, nota.trim())
    avisar(n ? `Permiso apuntado. ${n} correo(s) programado(s).` : 'Permiso apuntado. Sus correos saldrán cuando la campaña esté en marcha y tenga la secuencia escrita.')
    onCerrar()
  }
  return (
    <Modal titulo={`Permiso de ${empresa.empresa}`} onCerrar={onCerrar}
      pie={<><button className="btn" onClick={onCerrar}>Cancelar</button><button className="btn primario" disabled={!nota.trim() || sinCorreo} onClick={() => void guardar()}>Apuntar permiso</button></>}>
      <div className="mk-form">
        {sinCorreo && <p className="mk-nota mk-error">Falta el correo de {empresa.contacto || 'la persona'}: ponlo en la ficha antes de apuntar el permiso.</p>}
        <Campo label="¿Por dónde te dijo que sí?">
          <select value={canal} onChange={ev => setCanal(ev.target.value as CanalPermiso)}>
            {(Object.keys(ETIQUETA_CANAL) as CanalPermiso[]).map(c => <option key={c} value={c}>{ETIQUETA_CANAL[c]}</option>)}
          </select>
        </Campo>
        <Campo label="Fecha"><input type="date" value={fecha} onChange={ev => setFecha(ev.target.value)} /></Campo>
        <Campo label="Lo que dijo (tal cual, es la prueba del permiso)"><textarea value={nota} onChange={ev => setNota(ev.target.value)} placeholder="«Sí, mándamelo y lo vemos»" /></Campo>
      </div>
    </Modal>
  )
}

// ─────────────────────────────────────────────── Resultados

function VistaResultados({ empresas, correos }: { empresas: EmpresaCampana[]; correos: ReturnType<typeof useMarketing>['correos'] }) {
  const [por, setPor] = useState<'tipo' | 'sector' | 'canal'>('tipo')
  const filas = porGrupo(empresas, correos, por === 'tipo' ? e => nombreTipo(e.tipoPropuesta) : por === 'sector' ? e => e.sector : e => (e.permisoCanal ? ETIQUETA_CANAL[e.permisoCanal] : 'Sin permiso'))
  const total = embudo(empresas, correos)
  const pocas = total.contactadas < 20
  return (
    <>
      <div className="herramientas mk-herramientas">
        <Segmentado valor={por} onCambio={setPor} etiqueta="Agrupar por" opciones={[{ valor: 'tipo', etiqueta: 'Por desarrollo gratuito' }, { valor: 'sector', etiqueta: 'Por sector' }, { valor: 'canal', etiqueta: 'Por canal del permiso' }]} />
      </div>
      {pocas && <p className="mk-nota">Con menos de 20 empresas contactadas los porcentajes cambian mucho de una a otra: tómalos como pista, no como regla.</p>}
      <div className="tarjeta mk-lista">
        <table className="tabla mk-tabla mk-resultados">
          <thead><tr><th>{por === 'tipo' ? 'Desarrollo gratuito' : por === 'sector' ? 'Sector' : 'Canal'}</th><th className="num">Empresas</th><th className="num">% permiso</th><th className="num">Contactadas</th><th className="num">% respuesta</th><th className="num">% reunión</th><th className="num">Clientes</th></tr></thead>
          <tbody>
            {filas.map(f => (
              <tr key={f.clave}>
                <td><b>{f.clave}</b></td>
                <td className="num">{f.empresas}</td>
                <td className="num">{porcentaje(f.embudo.tasaPermiso)}</td>
                <td className="num">{f.embudo.contactadas}</td>
                <td className="num"><Barra v={f.embudo.tasaRespuesta} /></td>
                <td className="num"><Barra v={f.embudo.tasaReunion} /></td>
                <td className="num">{f.embudo.clientes}</td>
              </tr>
            ))}
            <tr className="mk-total"><td>Total</td><td className="num">{total.cargadas}</td><td className="num">{porcentaje(total.tasaPermiso)}</td><td className="num">{total.contactadas}</td>
              <td className="num"><Barra v={total.tasaRespuesta} /></td><td className="num"><Barra v={total.tasaReunion} /></td><td className="num">{total.clientes}</td></tr>
          </tbody>
        </table>
      </div>
      <p className="mk-nota"><BarChart3 size={13} /> % permiso: de las que tenían el desarrollo gratuito preparado. % respuesta y % reunión: de las que recibieron al menos un correo. Sin píxel de apertura: solo se cuentan respuestas reales.</p>
    </>
  )
}

function Barra({ v }: { v: number | null }) {
  return <span className="mk-barra"><i style={{ width: `${Math.min(100, v ?? 0)}%` }} /><span>{porcentaje(v)}</span></span>
}

// ─────────────────────────────────────────────── Nueva campaña

function ModalNuevaCampana({ onCerrar, onCreada }: { onCerrar: () => void; onCreada: (id: string) => void }) {
  const m = useMarketing()
  const [nombre, setNombre] = useState('')
  const crear = async () => { const c = await m.crearCampana(nombre.trim()); onCreada(c.id); onCerrar() }
  return (
    <Modal titulo="Nueva campaña" onCerrar={onCerrar}
      pie={<><button className="btn" onClick={onCerrar}>Cancelar</button><button className="btn primario" disabled={!nombre.trim()} onClick={() => void crear()}>Crear</button></>}>
      <div className="mk-form">
        <Campo label="Nombre"><input autoFocus value={nombre} onChange={ev => setNombre(ev.target.value)} placeholder="Corredor del Henares · enero" onKeyDown={ev => { if (ev.key === 'Enter' && nombre.trim()) void crear() }} /></Campo>
        <p className="mk-nota">Empieza en modo «Borradores en Outlook»: cada correo se queda como borrador para revisarlo. El envío real se activa después, en la pestaña Campaña.</p>
      </div>
    </Modal>
  )
}

