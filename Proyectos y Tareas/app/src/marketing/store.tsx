/**
 * Estado de Marketing. Se carga la primera vez que se entra en la pantalla.
 *
 * El «play» de una campaña la pone en marcha y da hora a la pregunta (correo 0)
 * de las empresas con la propuesta publicada y a la secuencia de las que tienen
 * permiso (calendario.ts). Al registrar un permiso con la campaña
 * en marcha, sus correos se programan en ese momento. La pausa devuelve a
 * «esperando» lo que aún no ha salido. Power Automate envía lo programado y
 * escribe lo que pasa (enviado, respuesta, baja); al recargar se ve.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useApp } from '../store'
import { nuevoId } from '../data/repo'
import { ahoraIso } from '../domain/fechas'
import type { MarketingRepositorio } from './repo'
import type { Campana, CanalPermiso, CorreoCampana, EmpresaCampana, Fase, ModoSalida } from './types'
import { FASES_CERRADAS, campanaVacia, empresaVacia, esLinkedin } from './types'
import { planificar } from './calendario'
import { conPie, conPiePregunta } from './preparados'
import './marketing.css'

export interface MarketingCtx {
  campanas: Campana[]
  empresas: EmpresaCampana[]
  correos: CorreoCampana[]
  cargado: boolean
  cargando: boolean
  error: string | null
  cargar: () => Promise<void>
  /** `canal` «linkedin»: lista de mensajes que se mandan a mano, aparte del correo. */
  crearCampana: (nombre: string, canal?: 'correo' | 'linkedin') => Promise<Campana>
  guardarCampana: (c: Campana) => Promise<void>
  /** Play: pone la campaña en marcha (en el modo elegido) y da hora a lo que está listo. Devuelve cuántos correos programó. */
  arrancar: (campanaId: string, modo?: ModoSalida) => Promise<number>
  pausar: (campanaId: string) => Promise<void>
  anadirEmpresas: (campanaId: string, filas: Partial<EmpresaCampana>[]) => Promise<number>
  guardarEmpresa: (e: EmpresaCampana) => Promise<void>
  cambiarFase: (id: string, fase: Fase) => Promise<void>
  registrarPermiso: (id: string, canal: CanalPermiso, fecha: string, nota: string) => Promise<number>
  quitarPermiso: (id: string) => Promise<void>
  /** Respuesta apuntada a mano (Power Automate la apunta sola si contesta al correo). */
  marcarRespuesta: (id: string, texto: string, fase: Fase) => Promise<void>
  guardarCorreo: (c: CorreoCampana) => Promise<void>
  /** Crea los cuatro correos vacíos: la pregunta y la secuencia. */
  crearSecuencia: (empresaId: string) => Promise<void>
  borrarEmpresa: (id: string) => Promise<void>
}

const Contexto = createContext<MarketingCtx | null>(null)

/** Guarda en Dataverse de varios en varios: con cientos de correos, de uno en uno tarda más de un minuto. */
async function aLaVez<T>(cosas: Iterable<T>, fn: (x: T) => Promise<unknown>, cuantos = 8): Promise<void> {
  const cola = [...cosas]
  await Promise.all(Array.from({ length: Math.min(cuantos, cola.length) }, async () => {
    for (let x = cola.shift(); x !== undefined; x = cola.shift()) await fn(x)
  }))
}

export function MarketingProveedor({ repo, children }: { repo: MarketingRepositorio; children: ReactNode }) {
  const { avisar } = useApp()
  const [campanas, setCampanas] = useState<Campana[]>([])
  const [empresas, setEmpresas] = useState<EmpresaCampana[]>([])
  const [correos, setCorreos] = useState<CorreoCampana[]>([])
  const [cargado, setCargado] = useState(false)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // lo último, para encadenar cambios sin esperar al render
  const ref = useRef({ campanas, empresas, correos })

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      const d = await repo.cargar()
      setCampanas(d.campanas); setEmpresas(d.empresas); setCorreos(d.correos)
      ref.current = d
      setError(null)
      setCargado(true)
    } catch (e) {
      console.error(e)
      setError(e instanceof Error ? e.message : 'No se pudieron leer las tablas de Marketing.')
    } finally {
      setCargando(false)
    }
  }, [repo])

  /** Ejecuta un guardado; si falla, avisa y recarga lo que haya en Dataverse. */
  const intentar = useCallback(async <T,>(fn: () => Promise<T>, que: string): Promise<T | undefined> => {
    try { return await fn() } catch (e) {
      console.error(e)
      avisar(`No se pudo ${que}. ${e instanceof Error ? e.message : ''}`, 'error')
      void cargar()
      return undefined
    }
  }, [avisar, cargar])

  const fijarEmpresa = (id: string, cambios: Partial<EmpresaCampana>) => {
    const l = ref.current.empresas.map(e => (e.id === id ? { ...e, ...cambios } : e))
    ref.current = { ...ref.current, empresas: l }
    setEmpresas(l)
  }
  const fijarCorreos = (cambios: Map<string, Partial<CorreoCampana>>) => {
    const l = ref.current.correos.map(c => (cambios.has(c.id) ? { ...c, ...cambios.get(c.id) } : c))
    ref.current = { ...ref.current, correos: l }
    setCorreos(l)
  }
  const fijarCampana = (c: Campana) => {
    const l = ref.current.campanas.some(x => x.id === c.id) ? ref.current.campanas.map(x => (x.id === c.id ? c : x)) : [...ref.current.campanas, c]
    ref.current = { ...ref.current, campanas: l }
    setCampanas(l)
  }

  /** Da hora a lo pendiente de una campaña en marcha y lo guarda. */
  const programar = useCallback(async (campanaId: string): Promise<number> => {
    const campana = ref.current.campanas.find(c => c.id === campanaId)
    if (!campana?.enMarcha || esLinkedin(campana)) return 0
    const { horas, sinHueco, cancelar } = planificar(campana, ref.current.empresas, ref.current.correos, new Date())
    const cambios = new Map<string, Partial<CorreoCampana>>()
    const empresaDe = new Map(ref.current.empresas.map(e => [e.id, e]))
    for (const [id, hora] of horas) {
      const c = ref.current.correos.find(x => x.id === id)!
      const e = empresaDe.get(c.empresaId)!
      const cuerpo = c.paso === 0 ? conPiePregunta(c.cuerpo, campana.reglas.firma) : conPie(c.cuerpo, e, campana.reglas.firma)
      cambios.set(id, { estado: 'programado', programadoPara: hora, cuerpo, para: c.para || e.correo, nombrePara: c.nombrePara || e.contacto })
    }
    for (const id of cancelar) cambios.set(id, { estado: 'cancelado', error: 'Dio permiso por otro canal: no hace falta preguntar.' })
    fijarCorreos(cambios)
    const conSecuencia = new Set([...horas.keys()].map(id => ref.current.correos.find(c => c.id === id)!).filter(c => c.paso >= 1).map(c => c.empresaId))
    for (const id of conSecuencia) if (empresaDe.get(id)?.fase === 'permiso') fijarEmpresa(id, { fase: 'secuencia' })
    await intentar(async () => {
      await aLaVez(cambios, ([id, c]) => repo.actualizarCorreo(id, c))
      for (const id of conSecuencia) if (empresaDe.get(id)?.fase === 'permiso') await repo.actualizarEmpresa(id, { fase: 'secuencia' })
    }, 'programar los correos')
    if (sinHueco.length) avisar(`${sinHueco.length} correo(s) sin programar: les falta texto, tienen un hueco por rellenar ({{…}}) o no caben en las franjas.`, 'error')
    return horas.size
  }, [repo, intentar, avisar])

  // Al cargar: lo que Power Automate devolvió a la cola (iba con retraso o esperaba al anterior) recibe hora nueva.
  useEffect(() => {
    if (!cargado) return
    for (const c of ref.current.campanas) if (c.enMarcha) void programar(c.id)
  }, [cargado, programar])

  const crearCampana = useCallback(async (nombre: string, canal: 'correo' | 'linkedin' = 'correo') => {
    const base = campanaVacia()
    const c: Campana = { ...base, id: nuevoId(), nombre, reglas: canal === 'linkedin' ? { ...base.reglas, canal } : base.reglas }
    fijarCampana(c)
    await intentar(() => repo.guardarCampana(c), 'crear la campaña')
    return c
  }, [repo, intentar])

  const guardarCampana = useCallback(async (c: Campana) => {
    fijarCampana(c)
    await intentar(() => repo.guardarCampana(c), 'guardar la campaña')
  }, [repo, intentar])

  const arrancar = useCallback(async (campanaId: string, modo?: ModoSalida) => {
    const c = ref.current.campanas.find(x => x.id === campanaId)
    if (!c || esLinkedin(c)) return 0  // LinkedIn no se pone en marcha: lo manda Jesús a mano
    const enMarcha: Campana = { ...c, modo: modo ?? c.modo, enMarcha: true, reglas: { ...c.reglas, inicio: c.reglas.inicio ?? ahoraIso().slice(0, 10), pausa: undefined, reanudadaEl: new Date().toISOString() } }
    fijarCampana(enMarcha)
    await intentar(() => repo.guardarCampana(enMarcha), 'poner en marcha la campaña')
    return programar(campanaId)
  }, [repo, intentar, programar])

  const pausar = useCallback(async (campanaId: string) => {
    const c = ref.current.campanas.find(x => x.id === campanaId)
    if (!c) return
    const parada = { ...c, enMarcha: false }
    fijarCampana(parada)
    const cambios = new Map<string, Partial<CorreoCampana>>()
    for (const x of ref.current.correos) if (x.campanaId === campanaId && x.estado === 'programado') cambios.set(x.id, { estado: 'esperando', programadoPara: null })
    fijarCorreos(cambios)
    await intentar(async () => {
      await repo.guardarCampana(parada)
      await aLaVez(cambios, ([id, k]) => repo.actualizarCorreo(id, k))
    }, 'pausar la campaña')
  }, [repo, intentar])

  const anadirEmpresas = useCallback(async (campanaId: string, filas: Partial<EmpresaCampana>[]) => {
    const nuevas: EmpresaCampana[] = filas.map(f => ({ ...empresaVacia(), ...f, id: nuevoId(), campanaId, creadoEl: ahoraIso() }))
    const l = [...ref.current.empresas, ...nuevas]
    ref.current = { ...ref.current, empresas: l }
    setEmpresas(l)
    await intentar(async () => { for (const e of nuevas) await repo.guardarEmpresa(e) }, 'guardar las empresas')
    return nuevas.length
  }, [repo, intentar])

  const guardarEmpresa = useCallback(async (e: EmpresaCampana) => {
    // cada correo guarda a quién va: si cambia la dirección de la empresa, los que aún no han salido van a la nueva
    const antes = ref.current.empresas.find(x => x.id === e.id)?.correo.trim().toLowerCase() ?? ''
    const cambios = new Map<string, Partial<CorreoCampana>>()
    if (e.correo.trim().toLowerCase() !== antes) {
      for (const c of ref.current.correos) {
        const suyo = !c.para || c.para.trim().toLowerCase() === antes
        if (c.empresaId === e.id && suyo && (c.estado === 'esperando' || c.estado === 'programado')) cambios.set(c.id, { para: e.correo, nombrePara: e.contacto })
      }
    }
    fijarEmpresa(e.id, e)
    fijarCorreos(cambios)
    await intentar(async () => {
      await repo.guardarEmpresa(e)
      await aLaVez(cambios, ([id, k]) => repo.actualizarCorreo(id, k))
    }, 'guardar la empresa')
  }, [repo, intentar])

  /** Cancela lo que aún no ha salido (respondió, baja, no interesa…). */
  const cancelarPendientes = useCallback(async (empresaId: string) => {
    const cambios = new Map<string, Partial<CorreoCampana>>()
    for (const c of ref.current.correos) if (c.empresaId === empresaId && (c.estado === 'esperando' || c.estado === 'programado')) cambios.set(c.id, { estado: 'cancelado' })
    fijarCorreos(cambios)
    for (const [id, k] of cambios) await repo.actualizarCorreo(id, k)
  }, [repo])

  const cambiarFase = useCallback(async (id: string, fase: Fase) => {
    fijarEmpresa(id, { fase })
    await intentar(async () => {
      await repo.actualizarEmpresa(id, { fase })
      if (FASES_CERRADAS.includes(fase)) await cancelarPendientes(id)
    }, 'cambiar la fase')
  }, [repo, intentar, cancelarPendientes])

  const registrarPermiso = useCallback(async (id: string, canal: CanalPermiso, fecha: string, nota: string) => {
    const cambios: Partial<EmpresaCampana> = { permisoCanal: canal, permisoFecha: fecha, permisoNota: nota, fase: 'permiso' }
    fijarEmpresa(id, cambios)
    await intentar(() => repo.actualizarEmpresa(id, cambios), 'registrar el permiso')
    const e = ref.current.empresas.find(x => x.id === id)
    return e?.campanaId ? programar(e.campanaId) : 0
  }, [repo, intentar, programar])

  const quitarPermiso = useCallback(async (id: string) => {
    const cambios: Partial<EmpresaCampana> = { permisoCanal: null, permisoFecha: null, permisoNota: '', fase: 'propuesta' }
    fijarEmpresa(id, cambios)
    const vuelta = new Map<string, Partial<CorreoCampana>>()
    for (const c of ref.current.correos) if (c.empresaId === id && c.estado === 'programado') vuelta.set(c.id, { estado: 'esperando', programadoPara: null })
    fijarCorreos(vuelta)
    await intentar(async () => {
      await repo.actualizarEmpresa(id, cambios)
      for (const [cid, k] of vuelta) await repo.actualizarCorreo(cid, k)
    }, 'quitar el permiso')
  }, [repo, intentar])

  const marcarRespuesta = useCallback(async (id: string, texto: string, fase: Fase) => {
    const cambios: Partial<EmpresaCampana> = { respuesta: texto, fechaRespuesta: ahoraIso(), fase }
    fijarEmpresa(id, cambios)
    await intentar(async () => { await repo.actualizarEmpresa(id, cambios); await cancelarPendientes(id) }, 'apuntar la respuesta')
  }, [repo, intentar, cancelarPendientes])

  const guardarCorreo = useCallback(async (c: CorreoCampana) => {
    const l = ref.current.correos.some(x => x.id === c.id) ? ref.current.correos.map(x => (x.id === c.id ? c : x)) : [...ref.current.correos, c]
    ref.current = { ...ref.current, correos: l }
    setCorreos(l)
    await intentar(() => repo.guardarCorreo(c), 'guardar el correo')
  }, [repo, intentar])

  const crearSecuencia = useCallback(async (empresaId: string) => {
    const e = ref.current.empresas.find(x => x.id === empresaId)
    if (!e) return
    const ya = new Set(ref.current.correos.filter(c => c.empresaId === empresaId).map(c => c.paso))
    const nuevos: CorreoCampana[] = [0, 1, 2, 3].filter(p => !ya.has(p)).map(paso => ({
      id: nuevoId(), empresaId, campanaId: e.campanaId, paso, diasTras: paso <= 1 ? 0 : paso === 2 ? 3 : 5,
      asunto: paso <= 1 ? '' : 'RE: ', cuerpo: '', para: e.correo, nombrePara: e.contacto, estado: 'esperando',
      programadoPara: null, enviadoEl: null, conversacionId: '', error: '',
    }))
    const l = [...ref.current.correos, ...nuevos]
    ref.current = { ...ref.current, correos: l }
    setCorreos(l)
    await intentar(async () => { for (const c of nuevos) await repo.guardarCorreo(c) }, 'crear los correos')
  }, [repo, intentar])

  const borrarEmpresa = useCallback(async (id: string) => {
    const l = ref.current.empresas.filter(e => e.id !== id)
    ref.current = { ...ref.current, empresas: l, correos: ref.current.correos.filter(c => c.empresaId !== id) }
    setEmpresas(l); setCorreos(ref.current.correos)
    await intentar(() => repo.borrarEmpresa(id), 'borrar la empresa')
  }, [repo, intentar])

  const valor = useMemo<MarketingCtx>(() => ({
    campanas, empresas, correos, cargado, cargando, error, cargar, crearCampana, guardarCampana, arrancar, pausar, anadirEmpresas,
    guardarEmpresa, cambiarFase, registrarPermiso, quitarPermiso, marcarRespuesta, guardarCorreo, crearSecuencia, borrarEmpresa,
  }), [campanas, empresas, correos, cargado, cargando, error, cargar, crearCampana, guardarCampana, arrancar, pausar, anadirEmpresas,
    guardarEmpresa, cambiarFase, registrarPermiso, quitarPermiso, marcarRespuesta, guardarCorreo, crearSecuencia, borrarEmpresa])

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useMarketing(): MarketingCtx {
  const c = useContext(Contexto)
  if (!c) throw new Error('useMarketing fuera de MarketingProveedor')
  return c
}
