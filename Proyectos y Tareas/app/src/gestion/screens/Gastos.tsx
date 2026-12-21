/**
 * Gastos: tickets y facturas pequeñas que no pasan por un pedido de compra.
 * Se apuntan con foto del ticket, categoría y quién lo pagó (para reembolsos).
 * Los gastos fijos entran solos en la previsión de caja cada mes.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Camera, Check, ExternalLink, HandCoins, ImageOff, Plus, Receipt, RotateCcw, Search, Trash2, Repeat, Users, X } from 'lucide-react'
import { useApp } from '../../store'
import { useCrm } from '../../crm/contexto'
import { Avatar, Campo, Modal, SelectMiembro, SelectProyecto, Vacio, confirmar } from '../../ui/basicos'
import { Select, type Opcion } from '../../ui/Select'
import { eur, fecha, normalizar } from '../../crm/formato'
import { hoy } from '../../domain/fechas'
import { useGestion } from '../store'
import { useGestoria } from '../../gestoria/store'
import { baseDesdeTotal, cuotaIrpf, cuotaIva, totalDesdeBase } from '../calculos'
import { REPARTO_SOCIOS, repartirGasto, repartoTotal } from '../reparto'
import type { CategoriaGasto, EstadoGasto, Gasto, MetodoPagoGasto } from '../types'
import { CATEGORIA_GASTO, ESTADO_GASTO, METODO_PAGO_GASTO, TIPOS_IVA, TONO_ESTADO_GASTO, opcionesDe } from '../types'

type Filtro = 'todos' | 'pendientes' | 'reembolsos' | 'fijos' | 'pagados'
const FILTROS: { valor: Filtro; etiqueta: string }[] = [
  { valor: 'todos', etiqueta: 'Todos' },
  { valor: 'pendientes', etiqueta: 'Pendientes' },
  { valor: 'reembolsos', etiqueta: 'Reembolsos' },
  { valor: 'fijos', etiqueta: 'Fijos' },
  { valor: 'pagados', etiqueta: 'Pagados' },
]

const pasaFiltro = (g: Gasto, f: Filtro) =>
  f === 'todos' ? true
  : f === 'pendientes' ? g.estado === 'pendiente'
  : f === 'reembolsos' ? g.estado === 'reembolsar'
  : f === 'fijos' ? g.recurrente
  : g.estado === 'pagado' || g.estado === 'reembolsado'

export function Gastos() {
  const { datos, guardarGasto, borrar, cargarFoto } = useGestion()
  const { datos: crm } = useCrm()
  const { miembro, datos: app } = useApp()
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [periodo, setPeriodo] = useState<Periodo>('mes')
  /** Persona elegida en el reparto: la lista enseña solo sus gastos y lo que le toca de cada uno. */
  const [persona, setPersona] = useState<string | null>(null)
  const parteDe = (g: Gasto, id: string) => repartirGasto(g, app.miembros).find(p => p.miembroId === id)?.importe ?? 0
  const [categoria, setCategoria] = useState<CategoriaGasto | ''>('')
  const [texto, setTexto] = useState('')
  const [editando, setEditando] = useState<Gasto | Partial<Gasto> | null>(null)
  const [foto, setFoto] = useState<string | null>(null)

  const proveedor = (id: string | null) => crm.cuentas.find(a => a.id === id)?.nombre ?? ''

  const visibles = useMemo(() => {
    const q = normalizar(texto.trim())
    return datos.gastos
      .filter(g => pasaFiltro(g, filtro))
      .filter(g => !categoria || g.categoria === categoria)
      .filter(g => !q || normalizar(`${g.concepto} ${g.no} ${g.noFactura} ${proveedor(g.proveedorId)} ${g.notas}`).includes(q))
      .filter(g => !persona || parteDe(g, persona) > 0)
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.no.localeCompare(a.no))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos.gastos, filtro, categoria, texto, crm.cuentas, persona, app.miembros])

  const mes = hoy().slice(0, 7)
  const delMes = datos.gastos.filter(g => g.fecha.startsWith(mes))
  const suma = (l: Gasto[]) => l.reduce((s, g) => s + g.total, 0)
  const pendientes = datos.gastos.filter(g => g.estado === 'pendiente')
  const reembolsos = datos.gastos.filter(g => g.estado === 'reembolsar')
  const fijos = datos.gastos.filter(g => g.recurrente)
  const totalVisible = persona ? visibles.reduce((s, g) => s + parteDe(g, persona), 0) : suma(visibles)
  const anio = hoy().slice(0, 4)
  const delPeriodo = periodo === 'mes' ? delMes : periodo === 'fijos' ? fijosDelMes(datos.gastos) : periodo === 'anio' ? datos.gastos.filter(g => g.fecha.startsWith(anio)) : datos.gastos
  const reparto = repartoTotal(delPeriodo, app.miembros)
  const totalReparto = suma(delPeriodo)
  const elegida = persona ? app.miembros.find(m => m.id === persona) : undefined

  const opcCategoria: Opcion[] = [{ valor: '', etiqueta: 'Todas las categorías' }, ...opcionesDe(CATEGORIA_GASTO)]

  const cambiarEstado = async (g: Gasto, estado: EstadoGasto) => { await guardarGasto({ ...g, estado }) }
  const eliminar = async (g: Gasto) => {
    if (!(await confirmar(`¿Borrar el gasto ${g.no}?`, { texto: g.concepto, aceptar: 'Borrar', peligro: true }))) return
    await borrar('gastos', g.id)
    setEditando(null)
  }

  return (
    <div className="pagina">
      <div className="titulo-pagina">
        <div>
          <h1>Gastos.</h1>
          <div className="sub">Tickets, licencias y facturas pequeñas, con su foto. Lo que paga alguien de su bolsillo queda marcado para reembolsar.</div>
        </div>
        <div className="acciones">
          <button className="btn acento" onClick={() => setEditando({})}><Plus size={16} /> Apuntar gasto</button>
        </div>
      </div>

      <div className="kpis ges-kpis">
        <div className="tarjeta kpi ges-kpi anim-aparecer retraso-1">
          <div className="etiqueta"><span className="ico"><Receipt size={14} /></span>Este mes</div>
          <div className="valor">{eur(suma(delMes))}</div>
          <div className="pie">{delMes.length} {delMes.length === 1 ? 'gasto' : 'gastos'}</div>
        </div>
        <div className="tarjeta kpi ges-kpi anim-aparecer retraso-2">
          <div className="etiqueta"><span className="ico"><HandCoins size={14} /></span>Pendiente de pago</div>
          <div className="valor">{eur(suma(pendientes))}</div>
          <div className={`pie ${pendientes.length ? 'mal' : ''}`}>{pendientes.length ? `${pendientes.length} sin pagar` : 'Todo pagado'}</div>
        </div>
        <div className="tarjeta kpi ges-kpi anim-aparecer retraso-3">
          <div className="etiqueta"><span className="ico"><RotateCcw size={14} /></span>Por reembolsar</div>
          <div className="valor">{eur(suma(reembolsos))}</div>
          <div className={`pie ${reembolsos.length ? 'mal' : ''}`}>{reembolsos.length ? `${reembolsos.length} al equipo` : 'Nadie espera dinero'}</div>
        </div>
        <div className="tarjeta kpi ges-kpi anim-aparecer retraso-4">
          <div className="etiqueta"><span className="ico"><Repeat size={14} /></span>Fijos al mes</div>
          <div className="valor">{eur(suma(fijos))}</div>
          <div className="pie">{fijos.length} {fijos.length === 1 ? 'cargo recurrente' : 'cargos recurrentes'}</div>
        </div>
      </div>

      <div className="tarjeta ges-reparto anim-aparecer">
        <div className="ges-reparto-cab">
          <div>
            <h3><Users size={16} /> Lo que paga cada uno</h3>
            <div className="sub">Cada gasto se reparte {REPARTO_SOCIOS.map(s => `${s.nombre} ${String(s.porcentaje).replace('.', ',')} %`).join(' · ')}, salvo la parte que alguien paga él solo (la licencia de Juan Ángel). Pulsa una persona para ver sus gastos.</div>
          </div>
          <div className="btn-grupo" role="tablist" aria-label="Periodo del reparto">
            {PERIODOS.map(p => <button key={p.valor} className={periodo === p.valor ? 'activo' : ''} onClick={() => setPeriodo(p.valor)} role="tab" aria-selected={periodo === p.valor}>{p.etiqueta}</button>)}
          </div>
        </div>
        <div className="ges-reparto-filas">
          {reparto.map(r => {
            const m = r.miembroId ? app.miembros.find(x => x.id === r.miembroId) : undefined
            const pct = totalReparto ? r.importe / totalReparto * 100 : 0
            return (
              <button key={r.miembroId ?? r.nombre} className={`ges-reparto-fila ${persona && persona === r.miembroId ? 'activa' : ''}`} disabled={!r.miembroId}
                onClick={() => setPersona(p => (p === r.miembroId ? null : r.miembroId))} title={r.miembroId ? `Ver los gastos de ${r.nombre}` : 'No está dado de alta como miembro'}>
                {m ? <Avatar miembro={m} tamano="pequeno" /> : <Avatar miembro={null} tamano="pequeno" />}
                <span className="nombre">{r.nombre.split(' ')[0]}</span>
                <span className="barra"><span style={{ width: `${Math.min(100, pct)}%`, background: m?.color }} /></span>
                <span className="pct">{pct.toLocaleString('es-ES', { maximumFractionDigits: 1 })} %</span>
                <b className="ges-total">{eur(r.importe)}</b>
              </button>
            )
          })}
        </div>
        <div className="ges-reparto-pie">Total {PERIODOS.find(p => p.valor === periodo)!.etiqueta.toLowerCase()}: <b>{eur(totalReparto)}</b></div>
      </div>

      <div className="ges-herramientas">
        {elegida && <button className="chip ges-chip-persona" onClick={() => setPersona(null)} title="Quitar el filtro">Gastos de {elegida.nombre.split(' ')[0]} <X size={13} /></button>}
        <div className="btn-grupo" role="tablist" aria-label="Filtrar gastos">
          {FILTROS.map(f => <button key={f.valor} className={filtro === f.valor ? 'activo' : ''} onClick={() => setFiltro(f.valor)} role="tab" aria-selected={filtro === f.valor}>{f.etiqueta}</button>)}
        </div>
        <Select valor={categoria} opciones={opcCategoria} onCambio={v => setCategoria(v as CategoriaGasto | '')} pequeno ancho={220} />
        <label className="buscar"><Search size={15} /><input placeholder="Buscar concepto, nº de factura, proveedor…" value={texto} onChange={e => setTexto(e.target.value)} /></label>
      </div>

      <div className="tarjeta">
        {visibles.length === 0 ? (
          <Vacio icono={<Receipt size={36} />} titulo={datos.gastos.length ? 'Ningún gasto con estos filtros' : 'Todavía no hay gastos'} texto={datos.gastos.length ? undefined : 'Apunta el primero con la foto del ticket: base, IVA y total se calculan solos.'} />
        ) : (
          <div className="ges-tabla-wrap">
            <table className="tabla ges-tabla">
              <thead>
                <tr>
                  <th style={{ width: 46 }} />
                  <th>Concepto</th>
                  <th>Fecha</th>
                  <th>Categoría</th>
                  <th>Pagó</th>
                  <th>Reparto</th>
                  <th>Estado</th>
                  <th className="num">{elegida ? `Le toca a ${elegida.nombre.split(' ')[0]}` : 'Total'}</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map(g => {
                  const m = miembro(g.pagadorId)
                  return (
                    <tr key={g.id} className={`clicable ${g.estado === 'pendiente' && g.fecha < hoy() ? 'vencida' : ''}`} onClick={() => setEditando(g)}>
                      <td>
                        {g.foto
                          ? <img className="miniatura" src={g.foto} alt="" onClick={e => { e.stopPropagation(); setFoto(g.foto) }} />
                          : g.tieneFoto
                            ? <button className="sin-foto" title="Ver la foto del ticket" onClick={e => { e.stopPropagation(); void cargarFoto(g.id).then(f => f && setFoto(f)) }}><Camera size={14} /></button>
                            : <span className="sin-foto" title="Sin foto"><ImageOff size={14} /></span>}
                      </td>
                      <td className="concepto">
                        <b>{g.concepto}</b>
                        <small>{[g.no, proveedor(g.proveedorId), g.noFactura, g.recurrente ? `fijo · día ${g.diaCargo}` : '', g.deducible && g.facturaCompleta ? '' : 'IVA no deducible', g.deducibleIs ? '' : 'no deducible en Sociedades'].filter(Boolean).join(' · ')}</small>
                      </td>
                      <td>{fecha(g.fecha)}</td>
                      <td>{CATEGORIA_GASTO[g.categoria]}</td>
                      <td>{m ? <span className="crm-persona"><Avatar miembro={m} tamano="pequeno" />{m.nombre.split(' ')[0]}</span> : <span className="crm-apagado">Locodea</span>}</td>
                      <td><TextoReparto g={g} /></td>
                      <td><span className={`chip pequeno punto ${TONO_ESTADO_GASTO[g.estado]}`}>{ESTADO_GASTO[g.estado]}</span></td>
                      <td className="num ges-total">{elegida ? <>{eur(parteDe(g, elegida.id))}<small className="ges-de"> de {eur(g.total)}</small></> : eur(g.total)}</td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={7} style={{ color: 'var(--texto-3)', fontSize: 12.5 }}>{visibles.length} {visibles.length === 1 ? 'gasto' : 'gastos'}</td>
                  <td className="num ges-total"><b>{eur(totalVisible)}</b></td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {editando && <ModalGasto inicial={editando} onCerrar={() => setEditando(null)} onGuardar={async g => { await guardarGasto(g); setEditando(null) }} onBorrar={eliminar} onEstado={cambiarEstado} onVerFoto={setFoto} />}
      {foto && <Modal titulo="Ticket" onCerrar={() => setFoto(null)} ancho><img className="ges-foto-grande" src={foto} alt="Ticket" /></Modal>}
    </div>
  )
}

type Periodo = 'mes' | 'fijos' | 'anio' | 'todo'
const PERIODOS: { valor: Periodo; etiqueta: string }[] = [
  { valor: 'mes', etiqueta: 'Este mes' },
  { valor: 'fijos', etiqueta: 'Fijos al mes' },
  { valor: 'anio', etiqueta: 'Este año' },
  { valor: 'todo', etiqueta: 'Todo' },
]

/** Un cargo por cada gasto fijo: el último apuntado de cada concepto (cada mes se apunta uno nuevo). */
function fijosDelMes(gastos: Gasto[]): Gasto[] {
  const ultimo = new Map<string, Gasto>()
  for (const g of gastos.filter(x => x.recurrente)) {
    const clave = normalizar(g.concepto)
    const ya = ultimo.get(clave)
    if (!ya || g.fecha > ya.fecha) ultimo.set(clave, g)
  }
  return [...ultimo.values()]
}

/** «Socios» o «7,28 € Juan Ángel + socios» en la fila de la tabla. */
function TextoReparto({ g }: { g: Gasto }) {
  const { miembro } = useApp()
  if (!g.aCargoDeId) return <span className="crm-apagado">Socios</span>
  const m = miembro(g.aCargoDeId)
  const nombre = m?.nombre.split(' ')[0] ?? 'Miembro'
  const todo = !g.importeACargo || g.importeACargo >= g.total
  return (
    <span className="crm-persona" title={todo ? `Lo paga ${nombre} entero` : `${eur(g.importeACargo!)} los paga ${nombre}; el resto, los socios`}>
      {m && <Avatar miembro={m} tamano="pequeno" />}{todo ? `Solo ${nombre}` : `${eur(g.importeACargo!)} ${nombre} + socios`}
    </span>
  )
}

// ─────────────────────────────────────────────── formulario

const OPC_CATEGORIA = opcionesDe(CATEGORIA_GASTO)
const OPC_ESTADO = opcionesDe(ESTADO_GASTO)
const OPC_METODO = opcionesDe(METODO_PAGO_GASTO)
const OPC_IVA: Opcion[] = TIPOS_IVA.map(t => ({ valor: String(t), etiqueta: `${t} %` }))
const OPC_IRPF: Opcion[] = [0, 7, 15, 19].map(t => ({ valor: String(t), etiqueta: t ? `${t} %` : 'Sin retención' }))

/** Máximo de la columna loc_foto (1 MB de texto): la foto se comprime hasta caber con margen. */
const MAX_FOTO = 900_000

function nuevoGasto(yoId: string | null): Gasto {
  return {
    id: '', no: '', concepto: '', fecha: hoy(), base: 0, iva: 21, irpf: 0, total: 0, categoria: 'otros', estado: 'pagado', metodoPago: 'tarjeta',
    recurrente: false, diaCargo: 1, deducible: true, facturaCompleta: true, deducibleIs: true, noFactura: '', enlace: '', foto: '', tieneFoto: false, notas: '',
    proveedorId: null, proyectoId: null,
    pagadorId: yoId, facturaCompraId: null, creadoEl: '',
  }
}

/** Reduce la foto a ≤1200 px de lado y JPEG; baja la calidad hasta que quepa en la columna. */
async function comprimirFoto(archivo: File): Promise<string> {
  const bitmap = await createImageBitmap(archivo)
  const escala = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * escala)
  canvas.height = Math.round(bitmap.height * escala)
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  for (const calidad of [0.8, 0.7, 0.6, 0.5, 0.4, 0.3]) {
    const url = canvas.toDataURL('image/jpeg', calidad)
    if (url.length <= MAX_FOTO) return url
  }
  // aún grande: se reduce el tamaño a la mitad y se vuelve a intentar
  const mitad = document.createElement('canvas')
  mitad.width = Math.round(canvas.width / 2)
  mitad.height = Math.round(canvas.height / 2)
  mitad.getContext('2d')!.drawImage(canvas, 0, 0, mitad.width, mitad.height)
  return mitad.toDataURL('image/jpeg', 0.5)
}

function ModalGasto({ inicial, onCerrar, onGuardar, onBorrar, onEstado, onVerFoto }: {
  inicial: Gasto | Partial<Gasto>
  onCerrar: () => void
  onGuardar: (g: Gasto) => Promise<void>
  onBorrar: (g: Gasto) => Promise<void>
  onEstado: (g: Gasto, e: EstadoGasto) => Promise<void>
  onVerFoto: (url: string) => void
}) {
  const { yoId, cargarFoto } = useGestion()
  const { datos: crm } = useCrm()
  const { datos: app } = useApp()
  const gestoria = useGestoria()
  const [g, setG] = useState<Gasto>({ ...nuevoGasto(yoId), ...inicial } as Gasto)
  // periodo cerrado: si el 303 del trimestre del gasto ya está presentado, sus importes no se tocan
  const trimestreOriginal = inicial.fecha ? `${inicial.fecha.slice(0, 4)}-${Math.floor((Number(inicial.fecha.slice(5, 7)) - 1) / 3) + 1}T` : ''
  const cerrado = !!inicial.id && gestoria.datos.presentaciones.some(p => p.modelo === '303' && p.periodo === trimestreOriginal && ['presentada', 'pagada', 'domiciliada'].includes(p.estado))
  // la lista no trae las fotos: se descarga al abrir el gasto
  useEffect(() => {
    if (!g.id || g.foto || !g.tieneFoto) return
    let vivo = true
    void cargarFoto(g.id).then(foto => { if (vivo && foto) setG(x => (x.foto ? x : { ...x, foto })) })
    return () => { vivo = false }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.id])
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const archivo = useRef<HTMLInputElement>(null)
  const nuevo = !g.id
  const set = (cambio: Partial<Gasto>) => setG(x => ({ ...x, ...cambio }))

  // el total manda: es lo que pone el ticket. La base se deriva; si se toca la base, se deriva el total.
  const setTotal = (total: number) => set({ total, base: baseDesdeTotal(total, g.iva, g.irpf) })
  const setBase = (base: number) => set({ base, total: totalDesdeBase(base, g.iva, g.irpf) })
  const setIva = (iva: number) => set({ iva, base: baseDesdeTotal(g.total, iva, g.irpf) })
  const setIrpf = (irpf: number) => set({ irpf, base: baseDesdeTotal(g.total, g.iva, irpf) })

  const opcProveedor: Opcion[] = [
    { valor: '', etiqueta: 'Sin proveedor' },
    ...crm.cuentas.filter(a => a.tipo !== 'cliente').sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map(a => ({ valor: a.id, etiqueta: a.nombre, detalle: 'Proveedor' })),
    ...crm.cuentas.filter(a => a.tipo === 'cliente').sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map(a => ({ valor: a.id, etiqueta: a.nombre, detalle: 'Cliente' })),
  ]

  const elegirFoto = async (f: File | undefined) => {
    if (!f) return
    try { set({ foto: await comprimirFoto(f), tieneFoto: true }) } catch { setError('No se pudo leer la imagen.') }
  }

  const guardar = async () => {
    if (!g.concepto.trim()) { setError('Escribe el concepto.'); return }
    if (!g.fecha) { setError('Falta la fecha.'); return }
    if (!(g.total > 0)) { setError('El total tiene que ser mayor que cero.'); return }
    if (cerrado && (g.total !== inicial.total || g.iva !== inicial.iva || g.irpf !== inicial.irpf || g.fecha !== inicial.fecha || g.deducible !== inicial.deducible)) {
      setError('El trimestre de este gasto ya está presentado: no se pueden cambiar importes, fecha ni IVA. Corrígelo con un gasto nuevo en el periodo actual.'); return
    }
    setError(null); setGuardando(true)
    try { await onGuardar({ ...g, concepto: g.concepto.trim() }) } finally { setGuardando(false) }
  }

  const pie = (
    <>
      {!nuevo && <button className="btn sutil peligro" onClick={() => void onBorrar(g)} disabled={guardando}><Trash2 size={15} /> Borrar</button>}
      <span style={{ flex: 1 }} />
      {!nuevo && g.estado === 'pendiente' && <button className="btn" onClick={() => { void onEstado(g, 'pagado'); onCerrar() }} disabled={guardando}><Check size={15} /> Marcar pagado</button>}
      {!nuevo && g.estado === 'reembolsar' && <button className="btn" onClick={() => { void onEstado(g, 'reembolsado'); onCerrar() }} disabled={guardando}><Check size={15} /> Marcar reembolsado</button>}
      <button className="btn sutil" onClick={onCerrar} disabled={guardando}>Cancelar</button>
      <button className="btn acento" onClick={() => void guardar()} disabled={guardando}>{guardando ? 'Guardando…' : nuevo ? 'Apuntar' : 'Guardar'}</button>
    </>
  )

  return (
    <Modal titulo={nuevo ? 'Apuntar gasto' : g.no} onCerrar={onCerrar} pie={pie} ancho>
      <div className="formulario">
        <div className="ges-foto">
          {g.foto ? <img src={g.foto} alt="Ticket" onClick={() => onVerFoto(g.foto)} style={{ cursor: 'zoom-in' }} /> : <div className="marco"><Camera size={26} /></div>}
          <div className="acciones">
            <input ref={archivo} type="file" accept="image/*" capture="environment" hidden onChange={e => { void elegirFoto(e.target.files?.[0]); e.target.value = '' }} />
            <button className="btn pequeno" onClick={() => archivo.current?.click()}><Camera size={14} /> {g.foto ? 'Cambiar foto' : 'Foto del ticket'}</button>
            {g.foto && <button className="btn sutil pequeno" onClick={() => set({ foto: '', tieneFoto: false })}>Quitar foto</button>}
            <span style={{ fontSize: 12, color: 'var(--texto-3)', maxWidth: 260 }}>Desde el móvil abre la cámara. Se guarda comprimida junto al gasto.</span>
          </div>
        </div>

        {cerrado && <div className="ges-aviso">El 303 del {trimestreOriginal.slice(5)} {trimestreOriginal.slice(0, 4)} ya está presentado: importes, fecha e IVA quedan bloqueados.</div>}

        <Campo label="Concepto"><input autoFocus value={g.concepto} onChange={e => set({ concepto: e.target.value })} placeholder="Tren a Sevilla · cliente Panaderías Churros" /></Campo>

        <div className="fila-campos">
          <Campo label="Fecha"><input type="date" value={g.fecha} disabled={cerrado} onChange={e => set({ fecha: e.target.value })} /></Campo>
          <Campo label="Categoría"><Select valor={g.categoria} opciones={OPC_CATEGORIA} onCambio={v => set({ categoria: v as CategoriaGasto })} /></Campo>
          <Campo label="Proveedor"><Select valor={g.proveedorId ?? ''} opciones={opcProveedor} onCambio={v => set({ proveedorId: v || null })} /></Campo>
        </div>

        <fieldset className="ges-importes" disabled={cerrado} style={{ border: 0, padding: 0, margin: 0 }}>
          <Campo label="Total (con IVA)"><input type="number" min={0} step={0.01} value={g.total || ''} onChange={e => setTotal(Number(e.target.value) || 0)} placeholder="0,00" /></Campo>
          <Campo label="IVA"><Select valor={String(g.iva)} opciones={OPC_IVA} onCambio={v => setIva(Number(v))} /></Campo>
          <Campo label="Retención IRPF"><Select valor={String(g.irpf)} opciones={OPC_IRPF} onCambio={v => setIrpf(Number(v))} /></Campo>
          <Campo label="Base imponible"><input type="number" min={0} step={0.01} value={g.base || ''} onChange={e => setBase(Number(e.target.value) || 0)} placeholder="0,00" /></Campo>
          <div className="calculado">IVA <b>{eur(cuotaIva(g))}</b>{g.irpf > 0 && <> · IRPF <b>−{eur(cuotaIrpf(g))}</b></>}</div>
        </fieldset>

        <div className="fila-campos">
          <Campo label="Estado"><Select valor={g.estado} opciones={OPC_ESTADO} onCambio={v => set({ estado: v as EstadoGasto })} /></Campo>
          <Campo label="Método de pago"><Select valor={g.metodoPago} opciones={OPC_METODO} onCambio={v => set({ metodoPago: v as MetodoPagoGasto })} /></Campo>
          <Campo label="Lo pagó"><SelectMiembro valor={g.pagadorId} onCambio={id => set({ pagadorId: id })} textoNadie="Locodea (cuenta de empresa)" /></Campo>
          <Campo label="Proyecto"><SelectProyecto valor={g.proyectoId} onCambio={id => set({ proyectoId: id })} /></Campo>
        </div>

        <div className="fila-campos">
          <Campo label="A cargo de">
            <SelectMiembro valor={g.aCargoDeId ?? null} onCambio={id => set({ aCargoDeId: id, importeACargo: id ? g.importeACargo ?? null : null })} textoNadie="Socios (51 · 24,5 · 24,5 %)" />
          </Campo>
          {g.aCargoDeId && <Campo label="Importe que paga él">
            <input type="number" min={0} step={0.01} value={g.importeACargo ?? ''} onChange={e => set({ importeACargo: e.target.value === '' ? null : Math.max(0, Number(e.target.value) || 0) })} placeholder={`Todo (${eur(g.total)})`} />
          </Campo>}
        </div>
        {g.total > 0 && <div className="calculado ges-reparto-linea">Reparto: {repartirGasto(g, app.miembros).map(p => `${p.nombre.split(' ')[0]} ${eur(p.importe)}`).join(' · ')}</div>}

        <div className="fila-campos">
          <label className="ges-check"><input type="checkbox" checked={g.recurrente} onChange={e => set({ recurrente: e.target.checked })} /> Gasto fijo mensual</label>
          {g.recurrente && <Campo label="Día de cargo"><input type="number" min={1} max={28} value={g.diaCargo} onChange={e => set({ diaCargo: Math.min(28, Math.max(1, Number(e.target.value) || 1)) })} /></Campo>}
        </div>

        <div className="fila-campos">
          <label className="ges-check" title="Con el NIF de Locodea y el IVA desglosado. Un ticket o factura simplificada no permite deducir el IVA.">
            <input type="checkbox" checked={g.facturaCompleta} onChange={e => set({ facturaCompleta: e.target.checked, deducible: e.target.checked ? g.deducible : false })} /> Factura completa a nombre de Locodea
          </label>
          <label className="ges-check"><input type="checkbox" checked={g.deducible} disabled={!g.facturaCompleta} onChange={e => set({ deducible: e.target.checked })} /> IVA deducible (303)</label>
          <label className="ges-check"><input type="checkbox" checked={g.deducibleIs} onChange={e => set({ deducibleIs: e.target.checked })} /> Gasto deducible en Sociedades</label>
        </div>

        <div className="fila-campos">
          <Campo label="Nº de factura del proveedor"><input value={g.noFactura} onChange={e => set({ noFactura: e.target.value })} /></Campo>
          <Campo label="Enlace al PDF (SharePoint, OneDrive…)">
            <div style={{ display: 'flex', gap: 6 }}>
              <input value={g.enlace} onChange={e => set({ enlace: e.target.value })} placeholder="https://…" style={{ flex: 1 }} />
              {/^https?:\/\//.test(g.enlace) && <a className="btn icono" href={g.enlace} target="_blank" rel="noreferrer" title="Abrir"><ExternalLink size={15} /></a>}
            </div>
          </Campo>
        </div>

        <Campo label="Notas"><textarea value={g.notas} onChange={e => set({ notas: e.target.value })} rows={2} /></Campo>

        {error && <div className="error-formulario">{error}</div>}
      </div>
    </Modal>
  )
}
