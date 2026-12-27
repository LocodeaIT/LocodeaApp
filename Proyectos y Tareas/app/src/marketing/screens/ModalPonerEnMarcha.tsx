/**
 * El botón «Poner en marcha»: enseña cuántos correos salen y cuándo, y pregunta
 * si se envían solos o se quedan en borradores para mandarlos a mano. Al
 * aceptar, cada correo recibe su hora y Power Automate los va sacando.
 */
import { useMemo, useState } from 'react'
import { FileEdit, Play, Send } from 'lucide-react'
import { useApp } from '../../store'
import { Modal } from '../../ui/basicos'
import { useMarketing } from '../store'
import type { Campana, CorreoCampana, EmpresaCampana, ModoSalida } from '../types'
import { grupoDe, siSePulsa } from '../preparados'
import { fechaHoraCorta } from './comunes'

const OPCIONES: { valor: ModoSalida; titulo: string; texto: string; icono: typeof Send }[] = [
  { valor: 'real', titulo: 'Enviar solos', texto: 'Cada correo sale a su hora desde info@ sin que tengas que hacer nada más.', icono: Send },
  { valor: 'borradores', titulo: 'Dejarlos en borradores', texto: 'A su hora aparece cada uno en los borradores de Outlook de admin@. Los lees y los envías tú.', icono: FileEdit },
]

export function ModalPonerEnMarcha({ campana, empresas, correos, onCerrar }: { campana: Campana; empresas: EmpresaCampana[]; correos: CorreoCampana[]; onCerrar: () => void }) {
  const m = useMarketing()
  const { avisar } = useApp()
  const [modo, setModo] = useState<ModoSalida>(campana.modo)
  const [guardando, setGuardando] = useState(false)
  const salida = useMemo(() => siSePulsa(campana, empresas, correos, new Date()), [campana, empresas, correos])
  const faltan = empresas.filter(e => grupoDe(e, correos) === 'faltan').length

  const poner = async () => {
    setGuardando(true)
    const n = await m.arrancar(campana.id, modo)
    avisar(n ? `En marcha: ${n} correos con su hora. El primero, ${fechaHoraCorta(salida.primera)}.` : 'En marcha, pero ahora mismo no hay ningún correo listo para salir.', n ? 'ok' : 'error')
    onCerrar()
  }

  return (
    <Modal titulo={`Poner en marcha «${campana.nombre}»`} onCerrar={guardando ? () => {} : onCerrar}
      pie={<>
        <button className="btn" disabled={guardando} onClick={onCerrar}>Cancelar</button>
        <button className="btn primario" disabled={guardando} onClick={() => void poner()}>
          <Play size={15} /> {guardando ? 'Preparando la cola…' : !salida.total ? 'Poner en marcha' : modo === 'real' ? `Enviar ${salida.total} correos` : `Preparar ${salida.total} borradores`}
        </button>
      </>}>
      <div className="mk-form">
        {salida.total ? (
          <div className="mk-salida">
            <div><b>{salida.total}</b><span>correos listos</span></div>
            <div><b>{fechaHoraCorta(salida.primera)}</b><span>sale el primero</span></div>
            <div><b>{fechaHoraCorta(salida.ultima)}</b><span>sale el último</span></div>
          </div>
        ) : <p className="mk-nota">No hay ningún correo listo. Mira en Correos preparados qué le falta a cada empresa.</p>}
        <div className="mk-modos" role="radiogroup" aria-label="Cómo salen">
          {OPCIONES.map(o => (
            <button key={o.valor} type="button" role="radio" aria-checked={modo === o.valor} disabled={guardando} className={modo === o.valor ? 'activo' : ''} onClick={() => setModo(o.valor)}>
              <o.icono size={18} /><span><b>{o.titulo}</b>{o.texto}</span>
            </button>
          ))}
        </div>
        <p className="mk-nota">
          Primero sale solo la pregunta: quiénes somos y si quieren ver su propuesta. {modo === 'real' ? 'Si contestan que sí, la propuesta en PDF sale sola.' : 'Si contestan que sí, la propuesta en PDF también queda en borradores.'} Van pocos al día para que no nos marquen como correo no deseado: {salida.primerDia || campana.reglas.rampa[0]} el primer día y más cada semana. Puedes pausarlo cuando quieras.
        </p>
        {!!faltan && <p className="mk-nota">{faltan === 1 ? 'A 1 empresa le falta algo y no se le escribe.' : `A ${faltan} empresas les falta algo y no se les escribe.`}</p>}
      </div>
    </Modal>
  )
}
