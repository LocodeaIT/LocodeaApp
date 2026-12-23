/**
 * Ficha de una empresa de campaña: datos, lo que dejó la investigación, el
 * desarrollo gratuito, el permiso y los tres correos con su revisión.
 */
import { useState } from 'react'
import { ArrowLeft, ExternalLink, MessageSquareReply, ShieldCheck, ShieldOff, Trash2 } from 'lucide-react'
import { Campo, confirmar } from '../../ui/basicos'
import { useMarketing } from '../store'
import type { CorreoCampana, EmpresaCampana, Fase } from '../types'
import { CATALOGO, ETIQUETA_CANAL, ETIQUETA_FASE, FASES, enlacePdf, nombrePaso } from '../types'
import { revisar } from '../revisor'
import { ChipCorreo, ChipFase, fechaHoraCorta } from './comunes'
import { ModalPermiso } from './PantallaMarketing'

export function FichaEmpresa({ empresa, onVolver }: { empresa: EmpresaCampana; onVolver: () => void }) {
  const m = useMarketing()
  const [e, setE] = useState(empresa)
  const [permiso, setPermiso] = useState(false)
  const [respuesta, setRespuesta] = useState('')
  const correos = m.correos.filter(c => c.empresaId === empresa.id).sort((a, b) => a.paso - b.paso)
  const cambiado = JSON.stringify(e) !== JSON.stringify({ ...empresa, fase: e.fase })
  const pon = <K extends keyof EmpresaCampana>(k: K, v: EmpresaCampana[K]) => setE(x => ({ ...x, [k]: v }))
  // la fase y el permiso se guardan al momento; el resto con «Guardar»
  const actual = m.empresas.find(x => x.id === empresa.id) ?? empresa

  const borrar = async () => {
    if (!(await confirmar(`¿Borrar ${empresa.empresa} de la campaña?`, { texto: 'Se borran también sus correos. No se puede deshacer.', aceptar: 'Borrar', peligro: true }))) return
    await m.borrarEmpresa(empresa.id)
    onVolver()
  }

  return (
    <div className="pagina mk-ficha">
      <button className="btn sutil volver" onClick={onVolver}><ArrowLeft size={15} /> Marketing</button>
      <div className="titulo-pagina">
        <div>
          <h1>{actual.empresa}</h1>
          <div className="sub">{[actual.sector, actual.municipio, actual.empleados ? `${actual.empleados} personas` : ''].filter(Boolean).join(' · ') || 'Sin datos todavía'}</div>
        </div>
        <div className="acciones">
          <ChipFase fase={actual.fase} />
          <select className="mk-select" value={actual.fase} onChange={ev => void m.cambiarFase(actual.id, ev.target.value as Fase)} aria-label="Fase">
            {FASES.map(f => <option key={f} value={f}>{ETIQUETA_FASE[f]}</option>)}
          </select>
          <button className="btn sutil" onClick={() => void borrar()} title="Borrar de la campaña"><Trash2 size={15} /></button>
        </div>
      </div>

      <div className="mk-dos">
        <div className="mk-columna">
          <section className="tarjeta padded">
            <div className="tarjeta-cabecera"><h3>Contacto</h3></div>
            <div className="mk-rejilla">
              <Campo label="Empresa"><input value={e.empresa} onChange={ev => pon('empresa', ev.target.value)} /></Campo>
              <Campo label="Web"><input value={e.web} onChange={ev => pon('web', ev.target.value)} /></Campo>
              <Campo label="Persona"><input value={e.contacto} onChange={ev => pon('contacto', ev.target.value)} /></Campo>
              <Campo label="Cargo"><input value={e.cargo} onChange={ev => pon('cargo', ev.target.value)} /></Campo>
              <Campo label="Correo"><input value={e.correo} onChange={ev => pon('correo', ev.target.value.trim())} /></Campo>
              <Campo label="Teléfono"><input value={e.telefono} onChange={ev => pon('telefono', ev.target.value)} /></Campo>
              <Campo label="LinkedIn"><input value={e.linkedin} onChange={ev => pon('linkedin', ev.target.value)} /></Campo>
              <Campo label="Sector"><input value={e.sector} onChange={ev => pon('sector', ev.target.value)} /></Campo>
            </div>
          </section>

          <section className="tarjeta padded">
            <div className="tarjeta-cabecera"><h3>Desarrollo gratuito</h3>{e.puntuacion !== null && <span className="sub">Puntuación {e.puntuacion}/100</span>}</div>
            <div className="mk-rejilla">
              <Campo label="Tipo">
                <select value={e.tipoPropuesta} onChange={ev => pon('tipoPropuesta', ev.target.value)}>
                  <option value="">Sin elegir</option>
                  {CATALOGO.map(c => <option key={c.codigo} value={c.codigo}>{c.nombre}</option>)}
                </select>
              </Campo>
              <Campo label="Título"><input value={e.tituloPropuesta} onChange={ev => pon('tituloPropuesta', ev.target.value)} /></Campo>
              <Campo label="Propuesta (enlace)"><input value={e.propuestaUrl} onChange={ev => pon('propuestaUrl', ev.target.value)} /></Campo>
              <Campo label="Maqueta (enlace)"><input value={e.maquetaUrl} onChange={ev => pon('maquetaUrl', ev.target.value)} /></Campo>
            </div>
            <div className="mk-enlaces">
              {e.tienePdf && <a href={enlacePdf(e.id)} target="_blank" rel="noreferrer"><ExternalLink size={13} /> Abrir la propuesta en PDF</a>}
              {e.propuestaUrl && <a href={e.propuestaUrl} target="_blank" rel="noreferrer"><ExternalLink size={13} /> Ver propuesta</a>}
              {e.maquetaUrl && <a href={e.maquetaUrl} target="_blank" rel="noreferrer"><ExternalLink size={13} /> Ver maqueta</a>}
            </div>
            <Campo label="Señales (lo que hemos visto)"><textarea value={e.senales} onChange={ev => pon('senales', ev.target.value)} /></Campo>
            <Campo label="Investigación"><textarea className="mk-largo" value={e.investigacion} onChange={ev => pon('investigacion', ev.target.value)} /></Campo>
          </section>

          <section className="tarjeta padded">
            <div className="tarjeta-cabecera"><h3>Pedir permiso</h3></div>
            <Campo label="Mensaje de LinkedIn"><textarea value={e.mensajePermiso} onChange={ev => pon('mensajePermiso', ev.target.value)} /></Campo>
            <Campo label="Guion de llamada o visita"><textarea value={e.guion} onChange={ev => pon('guion', ev.target.value)} /></Campo>
            <Campo label="Notas"><textarea value={e.notas} onChange={ev => pon('notas', ev.target.value)} /></Campo>
          </section>
          <div className="mk-guardar">
            <button className="btn primario" disabled={!cambiado} onClick={() => void m.guardarEmpresa({ ...e, fase: actual.fase, permisoCanal: actual.permisoCanal, permisoFecha: actual.permisoFecha, permisoNota: actual.permisoNota, respuesta: actual.respuesta, fechaRespuesta: actual.fechaRespuesta })}>Guardar cambios</button>
          </div>
        </div>

        <div className="mk-columna">
          <section className="tarjeta padded">
            <div className="tarjeta-cabecera"><h3>Permiso</h3></div>
            {actual.permisoFecha && actual.permisoCanal ? (
              <>
                <p className="mk-permiso-ok"><ShieldCheck size={16} /> Dijo que sí el {actual.permisoFecha.split('-').reverse().join('/')} por {ETIQUETA_CANAL[actual.permisoCanal]}.</p>
                {actual.permisoNota && <blockquote className="mk-mensaje">{actual.permisoNota}</blockquote>}
                <button className="btn sutil pequeno" onClick={async () => { if (await confirmar('¿Quitar el permiso?', { texto: 'Los correos programados vuelven a «esperando».' })) void m.quitarPermiso(actual.id) }}><ShieldOff size={14} /> Quitar permiso</button>
              </>
            ) : (
              <>
                <p className="mk-nota">Sin permiso no sale ningún correo. Pídelo por LinkedIn, teléfono o en persona.</p>
                <button className="btn primario" onClick={() => setPermiso(true)}><ShieldCheck size={15} /> Ha dicho que sí</button>
              </>
            )}
          </section>

          <section className="tarjeta padded">
            <div className="tarjeta-cabecera"><h3>Respuesta</h3>{actual.fechaRespuesta && <span className="sub">{fechaHoraCorta(actual.fechaRespuesta)}</span>}</div>
            {actual.respuesta ? <blockquote className="mk-mensaje">{actual.respuesta}</blockquote> : <p className="mk-nota">Si contesta a un correo, Power Automate lo apunta aquí y para la secuencia. Si contesta por otro lado, apúntalo tú.</p>}
            <Campo label="Apuntar respuesta"><textarea value={respuesta} onChange={ev => setRespuesta(ev.target.value)} placeholder="Lo que contestó" /></Campo>
            <div className="mk-acciones">
              {(['respondio', 'reunion', 'noInteresa', 'noContactar'] as Fase[]).map(f => (
                <button key={f} className="btn pequeno" disabled={!respuesta.trim()} onClick={() => { void m.marcarRespuesta(actual.id, respuesta.trim(), f); setRespuesta('') }}>
                  <MessageSquareReply size={13} /> {ETIQUETA_FASE[f]}
                </button>
              ))}
            </div>
          </section>

          <section className="tarjeta padded">
            <div className="tarjeta-cabecera"><h3>Correos</h3><span className="sub">La pregunta sale sola; la propuesta, cuando contestan que sí</span></div>
            {!correos.length ? (
              <>
                <p className="mk-nota">La skill propuestas-locodea los deja escritos. También puedes escribirlos aquí.</p>
                <button className="btn" onClick={() => void m.crearSecuencia(actual.id)}>Crear los 4 correos</button>
              </>
            ) : (
              <>
                {!correos.some(c => c.paso === 0) && !actual.permisoFecha && (
                  <p className="mk-nota">Falta la pregunta: sin ella, esta empresa solo recibe correos si apuntas su permiso. <button className="btn pequeno" onClick={() => void m.crearSecuencia(actual.id)}>Añadir la pregunta</button></p>
                )}
                {correos.map(c => <EditorCorreo key={c.id} correo={c} empresa={actual} />)}
              </>
            )}
          </section>
        </div>
      </div>
      {permiso && <ModalPermiso empresa={actual} onCerrar={() => setPermiso(false)} />}
    </div>
  )
}

function EditorCorreo({ correo, empresa }: { correo: CorreoCampana; empresa: EmpresaCampana }) {
  const m = useMarketing()
  const [c, setC] = useState(correo)
  const bloqueado = correo.estado === 'enviado' || correo.estado === 'borrador' || correo.estado === 'cancelado'
  const r = revisar({ asunto: c.asunto, cuerpo: c.cuerpo, paso: c.paso, empresa: empresa.empresa, conPermiso: !!empresa.permisoFecha, pie: 'contesta «baja»' })
  const cambiado = c.asunto !== correo.asunto || c.cuerpo !== correo.cuerpo || c.diasTras !== correo.diasTras
  return (
    <div className="mk-correo">
      <div className="mk-correo-cabecera">
        <b>{nombrePaso(c.paso)}</b>
        {c.paso > 1 && <span className="mk-tenue">{c.diasTras} día(s) hábiles después</span>}
        <ChipCorreo estado={correo.estado} />
        {correo.programadoPara && correo.estado === 'programado' && <span className="mk-tenue">{fechaHoraCorta(correo.programadoPara)}</span>}
        {correo.enviadoEl && <span className="mk-tenue">{fechaHoraCorta(correo.enviadoEl)}</span>}
        <span className={`chip pequeno ${r.errores.length ? 'error' : r.nota >= 80 ? 'ok' : 'aviso'}`}>Nota {r.nota}</span>
      </div>
      <input className="mk-asunto" value={c.asunto} disabled={bloqueado} onChange={ev => setC({ ...c, asunto: ev.target.value })} placeholder="Asunto" />
      <textarea className="mk-cuerpo" value={c.cuerpo} disabled={bloqueado} onChange={ev => setC({ ...c, cuerpo: ev.target.value })} placeholder={c.paso === 0 ? 'La pregunta: corta, sin enlaces; la firma y la forma de darse de baja se añaden solas' : 'Texto del correo (el pie legal con el permiso se añade solo)'} />
      {(!!r.errores.length || !!r.avisos.length) && !bloqueado && (
        <ul className="mk-revision">
          {r.errores.map(x => <li key={x} className="error">{x}</li>)}
          {r.avisos.map(x => <li key={x}>{x}</li>)}
        </ul>
      )}
      {correo.error && <p className="mk-nota mk-error">{correo.error}</p>}
      {!bloqueado && (
        <div className="mk-acciones">
          {c.paso > 1 && <label className="mk-dias">Días después <input type="number" min={1} max={20} value={c.diasTras} onChange={ev => setC({ ...c, diasTras: Number(ev.target.value) || 1 })} /></label>}
          <button className="btn pequeno primario" disabled={!cambiado} onClick={() => void m.guardarCorreo(c)}>Guardar correo</button>
        </div>
      )}
    </div>
  )
}
